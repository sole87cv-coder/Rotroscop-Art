/**
 * Pipeline de rotoscopia em WebGL2 puro. Vive fora do React.
 * Passes (na ordem do prompt mestre):
 *   1 blur (bilateral) → 2 quantize (OKLab) → 3 trace (Sobel + respiração)
 *   → 5 temporal/memória → 6 wet (camada úmida, meia resolução)
 *   → 8 finish (veladura, grão, vinheta, paleta).
 * (O "passe 4" de respiração está dentro do trace; o 7 dentro do temporal.)
 *
 * Regras respeitadas: nada é criado por quadro (buffers reutilizados),
 * sem readPixels/getError no loop, RGBA8 + dithering (iOS-safe), seed fixa.
 * S5: Áudio reativo — uAudioRms, uAudioBands, uAudioOnset, uAudioCentroid
 */
import type { EffectParams, PerfLevelSpec, AudioFrame, AudioBands } from '../contracts'
import { bindTexture, createFbo, createFullscreenTriangle, createProgram, disposeFbo, drawTo, type Fbo } from './glUtils'
import { paletteById, paletteUniform } from './palettes'
import { findEdgeAnchor, type DropAnchor } from './dropAnchor'

import vertSrc from './shaders/common.vert.glsl?raw'
import blurSrc from './shaders/blur.frag.glsl?raw'
import quantizeSrc from './shaders/quantize.frag.glsl?raw'
import traceSrc from './shaders/trace.frag.glsl?raw'
import temporalSrc from './shaders/temporal.frag.glsl?raw'
import wetSrc from './shaders/wet.frag.glsl?raw'
import finishSrc from './shaders/finish.frag.glsl?raw'
import copySrc from './shaders/copy.frag.glsl?raw'

interface Programs {
  blur: WebGLProgram
  quantize: WebGLProgram
  trace: WebGLProgram
  temporal: WebGLProgram
  wet: WebGLProgram
  finish: WebGLProgram
  copy: WebGLProgram
}

export class WebGLNotSupportedError extends Error {
  constructor() {
    super('WebGL2 indisponível')
    this.name = 'WebGLNotSupportedError'
  }
}

type Loc = WebGLUniformLocation | null

interface ProgramUniforms {
  blur: { uSrc: Loc; uTexel: Loc; uSigma: Loc; uRange: Loc }
  quantize: { uSrc: Loc; uLevels: Loc; uSeed: Loc; uRes: Loc; uPaletteCount: Loc; uPalette: Loc }
  trace: { uSrc: Loc; uTexel: Loc; uIntensity: Loc; uMotion: Loc; uTime: Loc; uSeed: Loc; uAudioOnset: Loc; uAudioBands: Loc }
  temporal: { uNew: Loc; uMem: Loc; uDt: Loc; uTau: Loc; uSeed: Loc }
  wet: { uWetPrev: Loc; uColor: Loc; uTexel: Loc; uDt: Loc; uTime: Loc; uWater: Loc; uSeed: Loc; uAudioRms: Loc; uAudioOnset: Loc; uAudioBands: Loc; uAudioCentroid: Loc; uPaletteCount: Loc; uPalette: Loc; uPaletteMix: Loc; uDrop: Loc; uDropT: Loc }
  finish: { uColor: Loc; uTrace: Loc; uWet: Loc; uWater: Loc; uPaperTint: Loc; uSeed: Loc; uRes: Loc; uAudioRms: Loc; uAudioBands: Loc; uAudioOnset: Loc; uAudioCentroid: Loc; uPaletteMix: Loc }
  copy: { uSrc: Loc }
}

/**
 * S9 — ciclo da gota que cai. Estado mutável e sem alocação por quadro:
 * o relógio é o tempo real acumulado, nunca uma contagem de frames.
 */
export interface DropState {
  /** Segundos desde o nascimento; 99 = sem gota ativa. */
  age: number
  /** Onde a gota cai (x e altura, 0..1) e quanta tinta ela traz (0..1). */
  x: number
  landY: number
  energy: number
  /** Próximo instante permitido para nascer outra gota (s). */
  nextAt: number
  /** S9.1-1: 0 = gota grande e calma, 1 = pequena e nervosa. */
  temperamento: 0 | 1
  /** S9.1-1: a sombra (reecoeco com 30% de energia) já nasceu neste ciclo. */
  sombraFeita: boolean
}

export function createDropState(): DropState {
  return { age: 99, x: 0.5, landY: 0.45, energy: 0, nextAt: 0, temperamento: 0, sombraFeita: false }
}

function dropHash(v: number): number {
  const s = Math.sin(v * 127.1 + 78.233) * 43758.5453
  return s - Math.floor(s)
}

function clamp01(v: number, lo: number, hi: number): number {
  return Math.max(lo, Math.min(hi, v))
}

/**
 * Proposta 1 — troca o ponto sorteado pelo contorno encontrado na cena.
 * A deriva é pequena: a gota pousa NA borda, mas não sempre no mesmo pixel.
 * Sem borda confiável (`strength` baixa) nada muda em relação ao S9.1.
 */
export function applyDropAnchor(
  state: DropState,
  anchor: DropAnchor,
  kind: 'gota' | 'sombra',
  seed: number,
): void {
  if (anchor.strength < 0.12) return
  const driftX = (dropHash(seed * 11.3 + 3.1) - 0.5) * 0.026
  const driftY = (dropHash(seed * 17.7 + 9.7) - 0.5) * 0.026
  if (kind === 'gota') {
    state.x = clamp01(anchor.x + driftX, 0.12, 0.88)
    state.landY = clamp01(anchor.y + driftY, 0.20, 0.78)
  } else {
    state.x = clamp01(anchor.x + driftX, 0.06, 0.94)
    state.landY = clamp01(anchor.y + driftY, 0.12, 0.88)
  }
}

/** O que aconteceu neste quadro: nasceu gota, nasceu sombra, ou nada. */
export type DropBirth = 'gota' | 'sombra' | null

/**
 * Uma batida forte faz nascer uma gota; entre batidas ela envelhece e seca.
 * Escuta 0 (mix 0) nunca cria gota — o visual aprovado fica intacto.
 * S9.1-1: a batida escolhe o temperamento — grave forte (low > 0.5) gera a
 * gota grande e calma; agudo, a pequena e nervosa (o shader lê uDrop.y alto
 * baixo para variar queda, espalhamento e maré). Depois da gota principal,
 * uma SOMBRA de ~30% da energia nasce logo em seguida, sem som próprio:
 * memória da chuva no papel. A sombra é a MESMA gota reencenada com menos
 * energia: o shader não precisa de um segundo uniforme.
 */
export function advanceDropState(
  state: DropState,
  dtSec: number,
  clockSec: number,
  colorMix: number,
  onset: number,
  rms: number,
  bands: AudioBands,
  anchor: DropAnchor | null = null,
): DropBirth {
  const mix = Math.max(0, Math.min(1, colorMix))
  const bateu = mix > 0 && onset > 0.26 && clockSec >= state.nextAt
  // S9.1-1: a sombra nasce UMA vez, 2.1 s depois do nascimento da gota
  // principal, sem precisar de som novo — o papel lembra a chuva anterior.
  const nascimento = state.nextAt - 1.4
  const horaDaSombra = !state.sombraFeita && state.energy > 0 && clockSec - nascimento >= 2.1
  if (bateu) {
    state.age = 0
    state.x = 0.12 + 0.76 * dropHash(clockSec * 3.7 + onset * 11.0)
    state.landY = 0.20 + 0.58 * dropHash(clockSec * 7.3 + bands.low * 5.0)
    state.energy = Math.min(1, mix * 0.8 + rms * 0.35 + onset * 0.25)
    // S9.1-1: grave → grande e calma (0); agudo → pequena e nervosa (1).
    state.temperamento = bands.low > 0.5 ? 0 : 1
    state.nextAt = clockSec + 1.4
    state.sombraFeita = false
    // Proposta 1: o chamador manda a borda encontrada na imagem atual.
    // Sem esse argumento (testes antigos) o comportamento é o do S9.1.
    if (anchor) applyDropAnchor(state, anchor, 'gota', clockSec)
    return 'gota'
  } else if (horaDaSombra) {
    state.age = 0
    state.energy = Math.min(state.energy * 0.3, 0.4)
    state.x = Math.max(0.06, Math.min(0.94, state.x + (dropHash(clockSec * 5.1) - 0.5) * 0.18))
    state.landY = Math.max(0.12, Math.min(0.88, state.landY + (dropHash(clockSec * 9.7) - 0.5) * 0.14))
    state.sombraFeita = true
    if (anchor) applyDropAnchor(state, anchor, 'sombra', clockSec + 7.3)
    return 'sombra'
  } else {
    state.age += dtSec
  }
  return null
}

export class EffectPipeline {
  readonly gl: WebGL2RenderingContext
  /** exposto para o snapshot de foto (S3): drawImage no mesmo task do render */
  readonly canvas: HTMLCanvasElement
  private vao: WebGLVertexArrayObject
  private programs!: Programs
  private u!: ProgramUniforms
  private srcTex!: WebGLTexture
  private blurFbo!: Fbo
  private quantFbo!: Fbo
  private traceFbo!: Fbo
  private memFbo: [Fbo, Fbo] | null = null
  private wetFbo: [Fbo, Fbo] | null = null
  private memIndex = 0
  private wetIndex = 0
  private dropState = createDropState()
  private dropClock = 0
  /** Proposta 1: miniatura 32x32 da cena, criada só quando nasce uma gota. */
  private anchorCanvas: HTMLCanvasElement | null = null
  private anchorCtx: CanvasRenderingContext2D | null = null
  private paletteBuf = new Float32Array(48)
  private disposed = false
  private contextLost = false

  constructor(canvas: HTMLCanvasElement) {
    const gl = canvas.getContext('webgl2', {
      antialias: false,
      alpha: false,
      preserveDrawingBuffer: false,
      powerPreference: 'high-performance',
    })
    if (!gl) throw new WebGLNotSupportedError()
    this.gl = gl
    this.canvas = canvas
    this.vao = createFullscreenTriangle(gl)
    this.initPrograms()
    canvas.addEventListener('webglcontextlost', this.onLost)
    canvas.addEventListener('webglcontextrestored', this.onRestored)
  }

  get isContextLost(): boolean {
    return this.contextLost
  }

  private onLost = (e: Event): void => {
    e.preventDefault() // permite o evento restored
    this.contextLost = true
  }

  private onRestored = (): void => {
    // Reconstrói tudo que vivia no contexto; memórias recomeçam vazias
    // (aceitável: prompt pede preservar memória no ADAPTATIVO, não aqui).
    this.contextLost = false
    this.vao = createFullscreenTriangle(this.gl)
    this.initPrograms()
    this.allocateTextures()
    this.memFbo = null
    this.wetFbo = null
  }

  private initPrograms(): void {
    const gl = this.gl
    const mk = (frag: string, name: string) => createProgram(gl, vertSrc, frag, name)
    this.programs = {
      blur: mk(blurSrc, 'blur'),
      quantize: mk(quantizeSrc, 'quantize'),
      trace: mk(traceSrc, 'trace'),
      temporal: mk(temporalSrc, 'temporal'),
      wet: mk(wetSrc, 'wet'),
      finish: mk(finishSrc, 'finish'),
      copy: mk(copySrc, 'copy'),
    }
    const U = (p: WebGLProgram) => (n: string): Loc => gl.getUniformLocation(p, n)
    const bu = U(this.programs.blur)
    const qu = U(this.programs.quantize)
    const tu = U(this.programs.trace)
    const pu = U(this.programs.temporal)
    const wu = U(this.programs.wet)
    const fu = U(this.programs.finish)
    const cu = U(this.programs.copy)
    this.u = {
      blur: { uSrc: bu('uSrc'), uTexel: bu('uTexel'), uSigma: bu('uSigma'), uRange: bu('uRange') },
      quantize: { uSrc: qu('uSrc'), uLevels: qu('uLevels'), uSeed: qu('uSeed'), uRes: qu('uRes'), uPaletteCount: qu('uPaletteCount'), uPalette: qu('uPalette') },
      trace: { uSrc: tu('uSrc'), uTexel: tu('uTexel'), uIntensity: tu('uIntensity'), uMotion: tu('uMotion'), uTime: tu('uTime'), uSeed: tu('uSeed'), uAudioOnset: tu('uAudioOnset'), uAudioBands: tu('uAudioBands') },
      temporal: { uNew: pu('uNew'), uMem: pu('uMem'), uDt: pu('uDt'), uTau: pu('uTau'), uSeed: pu('uSeed') },
      wet: { uWetPrev: wu('uWetPrev'), uColor: wu('uColor'), uTexel: wu('uTexel'), uDt: wu('uDt'), uTime: wu('uTime'), uWater: wu('uWater'), uSeed: wu('uSeed'), uAudioRms: wu('uAudioRms'), uAudioOnset: wu('uAudioOnset'), uAudioBands: wu('uAudioBands'), uAudioCentroid: wu('uAudioCentroid'), uPaletteCount: wu('uPaletteCount'), uPalette: wu('uPalette'), uPaletteMix: wu('uPaletteMix'), uDrop: wu('uDrop'), uDropT: wu('uDropT') },
      finish: { uColor: fu('uColor'), uTrace: fu('uTrace'), uWet: fu('uWet'), uWater: fu('uWater'), uPaperTint: fu('uPaperTint'), uSeed: fu('uSeed'), uRes: fu('uRes'), uAudioRms: fu('uAudioRms'), uAudioBands: fu('uAudioBands'), uAudioOnset: fu('uAudioOnset'), uAudioCentroid: fu('uAudioCentroid'), uPaletteMix: fu('uPaletteMix') },
      copy: { uSrc: cu('uSrc') },
    }
    this.allocateTextures()
  }

  private allocateTextures(): void {
    const gl = this.gl
    const tex = gl.createTexture()
    if (!tex) throw new Error('falha ao criar textura de origem')
    gl.bindTexture(gl.TEXTURE_2D, tex)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
    this.srcTex = tex
  }

  /**
   * Dimensiona os buffers internos. Chamado quando o nível muda ou a
   * proporção do vídeo muda. Recria FBOs apenas quando o tamanho muda
   * (por quadro, NUNCA — regra de vazamento).
   */
  setSize(level: PerfLevelSpec, aspectH: number): void {
    const gl = this.gl
    const short = level.internalShortSide
    let w: number
    let h: number
    if (aspectH >= 1) {
      h = short
      w = Math.round(short * aspectH)
    } else {
      w = short
      h = Math.round(short / aspectH)
    }
    // par para evitar amostragem ímpar em meia resolução
    w = Math.max(2, w - (w % 2))
    h = Math.max(2, h - (h % 2))
    if (this.blurFbo?.width === w && this.blurFbo.height === h) return

    // guarda as memórias atuais para MIGRAR — o modo adaptativo não apaga
    // o sonho (regra explícita do prompt mestre)
    const oldMem = this.memFbo ? this.memFbo[this.memIndex] : null
    const oldWet = this.wetFbo ? this.wetFbo[this.wetIndex] : null

    for (const f of [this.blurFbo, this.quantFbo, this.traceFbo]) {
      if (f) disposeFbo(gl, f)
    }
    // NÃO destruir oldMem/oldWet aqui; elas são a fonte da migração
    if (this.memFbo) {
      for (const f of this.memFbo) if (f !== oldMem) disposeFbo(gl, f)
    }
    if (this.wetFbo) {
      for (const f of this.wetFbo) if (f !== oldWet) disposeFbo(gl, f)
    }
    this.canvas.width = w
    this.canvas.height = h
    this.blurFbo = createFbo(gl, w, h)
    this.quantFbo = createFbo(gl, w, h)
    this.traceFbo = createFbo(gl, w, h)
    this.memFbo = [createFbo(gl, w, h), createFbo(gl, w, h)]
    this.wetFbo = [createFbo(gl, w / 2, h / 2), createFbo(gl, w / 2, h / 2)]

    if (oldMem || oldWet) {
      gl.useProgram(this.programs.copy)
      gl.uniform1i(this.u.copy.uSrc, 0)
      if (oldMem) {
        bindTexture(gl, 0, oldMem.texture)
        drawTo(gl, this.vao, this.memFbo[0])
        drawTo(gl, this.vao, this.memFbo[1])
        disposeFbo(gl, oldMem)
      }
      if (oldWet) {
        bindTexture(gl, 0, oldWet.texture)
        drawTo(gl, this.vao, this.wetFbo[0])
        drawTo(gl, this.vao, this.wetFbo[1])
        disposeFbo(gl, oldWet)
      }
    } else {
      // primeira alocação: memórias começam com a cor do palco (não preto
      // puro). O alpha da memória úmida começa em 0: é onde vivem os pingos.
      gl.clearColor(0.075, 0.075, 0.094, 1)
      for (const f of this.memFbo) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, f.framebuffer)
        gl.clear(gl.COLOR_BUFFER_BIT)
      }
      gl.clearColor(0, 0, 0, 0)
      for (const f of this.wetFbo) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, f.framebuffer)
        gl.clear(gl.COLOR_BUFFER_BIT)
      }
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null)
    this.memIndex = 0
    this.wetIndex = 0
  }

  /** Carrega a origem (vídeo ou canvas) para a GPU. */
  private uploadSource(source: TexImageSource): void {
    const gl = this.gl
    gl.bindTexture(gl.TEXTURE_2D, this.srcTex)
    // imagem de tela tem v=0 no topo; a convenção do shader é v=0 embaixo
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true)
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source)
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false)
  }

  /**
   * Proposta 1 — onde a gota vai pousar. Lê UMA miniatura 32x32 da cena no
   * instante do nascimento; não é por quadro e não usa readPixels na GPU.
   * Se a fonte ainda não tem quadro (vídeo) ou é de outra origem, devolve
   * null e a gota cai no ponto sorteado do S9.1 — nunca quebra o efeito.
   */
  private sampleEdgeAnchor(source: TexImageSource): DropAnchor | null {
    if (typeof document === 'undefined') return null
    if (!this.anchorCanvas) {
      this.anchorCanvas = document.createElement('canvas')
      this.anchorCanvas.width = 32
      this.anchorCanvas.height = 32
      this.anchorCtx = this.anchorCanvas.getContext('2d', { willReadFrequently: true })
    }
    const ctx = this.anchorCtx
    if (!ctx) return null
    try {
      ctx.drawImage(source as unknown as CanvasImageSource, 0, 0, 32, 32)
      const rgba = ctx.getImageData(0, 0, 32, 32).data
      // O ponto sorteado já está em `dropState` (y com 0 embaixo).
      return findEdgeAnchor(rgba, 32, 32, this.dropState.x, this.dropState.landY)
    } catch {
      return null
    }
  }

  /**
   * Renderiza um quadro. `timeSec` deve ser congelado pelo CHAMADOR quando
   * movimento=0 e água=0 (determinismo). `dtSec` vem do tempo decorrido real
   * (nunca de contagem de quadros).
   * `audioFrame` — frame de áudio (S5); se não suportado/ouvindo=0, passa IDLE.
   * `colorMix` — intensidade da mancha de cor reativa (0..1; 0 = visual original).
   */
  renderFrame(source: TexImageSource, params: EffectParams, dtSec: number, timeSec: number, audioFrame?: AudioFrame, colorMix = 0): void {
    if (this.disposed || this.contextLost || !this.memFbo || !this.wetFbo) return
    const gl = this.gl
    const seedNorm = (params.seed % 1000) / 1000 + 0.137
    const w = this.blurFbo.width
    const h = this.blurFbo.height
    const tx = 1 / w
    const ty = 1 / h

    // Áudio defaults (Escuta = 0 → todos zero)
    const aRms = audioFrame?.rms ?? 0
    const aOnset = audioFrame?.onsetFlow ?? 0
    const aBands = audioFrame?.bands ?? { sub: 0, low: 0, mid: 0, high: 0 }
    const aCentroid = audioFrame?.centroidHz ?? 0
    const mixLevel = Math.max(0, Math.min(1, colorMix))
    const water = params.water / 100
    // S9: a gota nasce de batidas fortes e seca com o tempo real. Sem cor
    // reativa (Escuta 0) o estado só envelhece — nada é desenhado no shader.
    this.dropClock += dtSec
    const birth = advanceDropState(this.dropState, dtSec, this.dropClock, mixLevel, aOnset, aRms, aBands)
    // Proposta 1: só quando a gota nasce (ou a sombra reencena) a imagem é
    // olhada em miniatura para escolher um contorno. Escuta 0/Água 0 nem chega
    // aqui — o visual aprovado continua byte a byte igual.
    if (birth && mixLevel > 0 && water > 0) {
      const anchor = this.sampleEdgeAnchor(source)
      if (anchor) applyDropAnchor(this.dropState, anchor, birth, this.dropClock)
    }

    this.uploadSource(source)

    // 1 — bilateral (abstração)
    gl.useProgram(this.programs.blur)
    gl.uniform1i(this.u.blur.uSrc, 0)
    bindTexture(gl, 0, this.srcTex)
    gl.uniform2f(this.u.blur.uTexel, tx, ty)
    const ab = params.abstraction / 100
    gl.uniform1f(this.u.blur.uSigma, 1.2 + ab * 2.3)
    gl.uniform1f(this.u.blur.uRange, 0.05 + ab * 0.3)
    drawTo(gl, this.vao, this.blurFbo)

    // 2 — quantização OKLab + paleta
    const pal = paletteById(params.palette)
    gl.useProgram(this.programs.quantize)
    gl.uniform1i(this.u.quantize.uSrc, 0)
    bindTexture(gl, 0, this.blurFbo.texture)
    gl.uniform1i(this.u.quantize.uLevels, params.colorLevels)
    gl.uniform1f(this.u.quantize.uSeed, seedNorm)
    gl.uniform2f(this.u.quantize.uRes, w, h)
    gl.uniform1i(this.u.quantize.uPaletteCount, pal.hex.length)
    if (pal.hex.length > 0) {
      // Preenche o buffer já alocado: nada é criado por quadro.
      paletteUniform(pal, this.paletteBuf)
      gl.uniform3fv(this.u.quantize.uPalette, this.paletteBuf)
    }
    drawTo(gl, this.vao, this.quantFbo)

    // 3 — traço com respiração (movimento congela se 0)
    gl.useProgram(this.programs.trace)
    gl.uniform1i(this.u.trace.uSrc, 0)
    bindTexture(gl, 0, this.blurFbo.texture)
    gl.uniform2f(this.u.trace.uTexel, tx, ty)
    gl.uniform1f(this.u.trace.uIntensity, params.traceIntensity / 100)
    gl.uniform1f(this.u.trace.uMotion, params.lineMotion / 100)
    gl.uniform1f(this.u.trace.uTime, timeSec)
    gl.uniform1f(this.u.trace.uSeed, seedNorm)
    // Áudio (S5)
    gl.uniform1f(this.u.trace.uAudioOnset, aOnset)
    gl.uniform4f(this.u.trace.uAudioBands, aBands.sub, aBands.low, aBands.mid, aBands.high)
    drawTo(gl, this.vao, this.traceFbo)

    // 5 — tempo onírico: memória de cor (dreamTime 0 → tau mínimo ≈ cópia)
    const memRead = this.memFbo[this.memIndex]!
    const memWrite = this.memFbo[1 - this.memIndex]!
    gl.useProgram(this.programs.temporal)
    gl.uniform1i(this.u.temporal.uNew, 0)
    gl.uniform1i(this.u.temporal.uMem, 1)
    bindTexture(gl, 0, this.quantFbo.texture)
    bindTexture(gl, 1, memRead.texture)
    gl.uniform1f(this.u.temporal.uDt, dtSec)
    const dream = params.dreamTime / 100
    gl.uniform1f(this.u.temporal.uTau, dream === 0 ? 0.001 : 0.2 + dream * 2.3)
    gl.uniform1f(this.u.temporal.uSeed, seedNorm)
    drawTo(gl, this.vao, memWrite)
    this.memIndex = 1 - this.memIndex

    // 6 — camada úmida (meia resolução); água 0 → usa a própria memória
    let wetTex = memWrite.texture
    if (water > 0) {
      const wetRead = this.wetFbo[this.wetIndex]!
      const wetWrite = this.wetFbo[1 - this.wetIndex]!
      gl.useProgram(this.programs.wet)
      gl.uniform1i(this.u.wet.uWetPrev, 0)
      gl.uniform1i(this.u.wet.uColor, 1)
      bindTexture(gl, 0, wetRead.texture)
      bindTexture(gl, 1, memWrite.texture)
      gl.uniform2f(this.u.wet.uTexel, 2 / w, 2 / h)
      gl.uniform1f(this.u.wet.uDt, dtSec)
      gl.uniform1f(this.u.wet.uTime, timeSec)
      gl.uniform1f(this.u.wet.uWater, water)
      gl.uniform1f(this.u.wet.uSeed, seedNorm)
      // Áudio (S5): manchas de cor na própria aquarela, com as cores da
      // paleta escolhida (ou o matiz da tinta na Vigília).
      gl.uniform1f(this.u.wet.uAudioRms, aRms)
      gl.uniform1f(this.u.wet.uAudioOnset, aOnset)
      gl.uniform4f(this.u.wet.uAudioBands, aBands.sub, aBands.low, aBands.mid, aBands.high)
      gl.uniform1f(this.u.wet.uAudioCentroid, Math.min(1, aCentroid / 20000))
      gl.uniform1i(this.u.wet.uPaletteCount, pal.hex.length)
      if (pal.hex.length > 0) gl.uniform3fv(this.u.wet.uPalette, this.paletteBuf)
      gl.uniform1f(this.u.wet.uPaletteMix, mixLevel)
      gl.uniform4f(this.u.wet.uDrop, this.dropState.age, this.dropState.x, this.dropState.landY, this.dropState.energy)
      // S9.1-1: temperamento da gota (0 = grande e calma, 1 = pequena e nervosa).
      gl.uniform1f(this.u.wet.uDropT, this.dropState.temperamento)
      drawTo(gl, this.vao, wetWrite)
      this.wetIndex = 1 - this.wetIndex
      wetTex = wetWrite.texture
    }

    // 8 — acabamento na tela
    gl.useProgram(this.programs.finish)
    gl.uniform1i(this.u.finish.uColor, 0)
    gl.uniform1i(this.u.finish.uTrace, 1)
    gl.uniform1i(this.u.finish.uWet, 2)
    bindTexture(gl, 0, memWrite.texture)
    bindTexture(gl, 1, this.traceFbo.texture)
    bindTexture(gl, 2, wetTex)
    gl.uniform1f(this.u.finish.uWater, water)
    gl.uniform1f(this.u.finish.uPaperTint, pal.paperTint)
    gl.uniform1f(this.u.finish.uSeed, seedNorm)
    gl.uniform2f(this.u.finish.uRes, w, h)
    // Áudio (S5)
    gl.uniform1f(this.u.finish.uAudioRms, aRms)
    gl.uniform4f(this.u.finish.uAudioBands, aBands.sub, aBands.low, aBands.mid, aBands.high)
    gl.uniform1f(this.u.finish.uAudioOnset, aOnset)
    gl.uniform1f(this.u.finish.uAudioCentroid, Math.min(1, aCentroid / 20000))
    gl.uniform1f(this.u.finish.uPaletteMix, water > 0 ? mixLevel : 0)
    // último passe vai para a tela: viewport volta ao tamanho do canvas
    drawTo(gl, this.vao, null, [this.canvas.width, this.canvas.height])
  }

  /** Troca de câmera: a imagem anterior se dissolve na nova (memória fica). */
  resetMemories(): void {
    // não apaga: o prompt quer DISSOLUÇÃO na troca. Mantém memórias.
  }

  dispose(): void {
    if (this.disposed) return
    this.disposed = true
    const gl = this.gl
    this.canvas.removeEventListener('webglcontextlost', this.onLost)
    this.canvas.removeEventListener('webglcontextrestored', this.onRestored)
    for (const f of [this.blurFbo, this.quantFbo, this.traceFbo]) {
      if (f) disposeFbo(gl, f)
    }
    for (const pair of [this.memFbo, this.wetFbo]) {
      if (pair) for (const f of pair) disposeFbo(gl, f)
    }
    gl.deleteTexture(this.srcTex)
    gl.deleteVertexArray(this.vao)
    for (const p of Object.values(this.programs)) gl.deleteProgram(p)
  }
}