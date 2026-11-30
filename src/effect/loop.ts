/**
 * Loop de renderização fora do React.
 * - Usa requestVideoFrameCallback quando existir (Chrome/Android);
 *   senão requestAnimationFrame (Safari/iOS).
 * - dt vem do tempo decorrido real; o tempo do efeito congela quando
 *   Movimento=0 e Água=0 (determinismo com entrada fixa).
 * - Pausa com document.hidden ou contexto WebGL perdido.
 * - Nada é criado por quadro aqui.
 * - S5: Áudio reativo — inicializa AnalyserNode, aplica modulação a cada quadro.
 */
import type { EffectParams, PerfLevelId, PerfSample, AudioFrame, AudioScene } from '../contracts'
import { PERF_LEVELS, RGBA8_BYTES_PER_PIXEL, BUDGET_BUFFER_COUNT, bufferMemoryMb } from '../contracts'
import { AdaptiveController, FpsMeter } from '../performance/fpsMeter'
import type { EffectPipeline } from './pipeline'
import { initAudioAnalyzer, initVideoAudioAnalyzer, stopAudioAnalyzer, isAudioActive, getAudioFrame, getIdleAudioFrame } from '../audio/analyzer'
import { applyModulation, clearModulationState, getColorReaction } from '../audio/modulation'

export interface LoopHandle {
  stop(): void
  /** Copia o próximo quadro renderizado como PNG (foto S3). */
  requestPhoto(): Promise<Blob | null>
  /** Gravação ativa: trava nível/resolução (contrato: canvas não muda). */
  setRecordingLock(locked: boolean): void
}

export interface LoopOptions {
  pipeline: EffectPipeline
  /** Fonte do quadro (vídeo da câmera ou canvas de demo). */
  getSource: () => TexImageSource | null
  getParams: () => EffectParams
  getLevelChoice: () => 'auto' | PerfLevelId
  /** Chamado 10–15x por segundo com métricas (throttle interno). */
  onSample?: (sample: PerfSample) => void
  /** Stream de áudio do microfone (opcional). Se fornecido, inicializa análise. */
  audioStream?: MediaStream | null
  /** Leitura ao vivo da stream — permite mic concedido depois do loop começar. */
  getAudioStream?: () => MediaStream | null
  /** S6: vídeo importado — o som dele substitui o mic enquanto estiver ativo. */
  getAudioVideo?: () => HTMLVideoElement | null
  /** Nível de Escuta 0–100 (do Settings). */
  getListenLevel: () => number
  /** Cena de áudio ativa. */
  getAudioScene: () => AudioScene
}

type RvfcWindow = Window & {
  requestVideoFrameCallback?: (cb: (now: number, meta: unknown) => void) => number
  cancelVideoFrameCallback?: (handle: number) => void
}

export function startRenderLoop(opts: LoopOptions): LoopHandle {
  const { pipeline, getSource, getParams, getLevelChoice, audioStream, getAudioStream, getAudioVideo, getListenLevel, getAudioScene } = opts
  const meter = new FpsMeter()
  const adaptive = new AdaptiveController('leve')
  let effectTime = 0
  let lastReal = performance.now()
  let raf = 0
  let rvfcHandle = 0
  const win = window as RvfcWindow
  const hasRvfc = typeof win.requestVideoFrameCallback === 'function'
  let stopped = false
  let currentLevel: PerfLevelId = 'leve'
  let recordingLocked = false
  let photoCb: ((blob: Blob | null) => void) | null = null
  let copyCanvas: HTMLCanvasElement | null = null
  let audioInitialized = false
  let audioInitializing = false
  let audioSourceKind: 'mic' | 'video' | null = null
  // Tentativas falhas não podem virar um loop de console.warn por quadro.
  let audioRetryAt = 0

  // Snapshot no MESMO task do renderFrame: com preserveDrawingBuffer=false
  // o buffer só é limpo na composição — drawImage aqui é seguro e barato.
  const snapshot = (cb: (blob: Blob | null) => void): void => {
    const src = pipeline.canvas
    if (!copyCanvas) copyCanvas = document.createElement('canvas')
    if (copyCanvas.width !== src.width || copyCanvas.height !== src.height) {
      copyCanvas.width = src.width
      copyCanvas.height = src.height
    }
    const ctx = copyCanvas.getContext('2d')
    if (!ctx) {
      cb(null)
      return
    }
    ctx.drawImage(src, 0, 0)
    // marca d'água discreta queimada na foto: crédito @V1suart
    const wm = Math.max(11, Math.round(copyCanvas.width / 40))
    ctx.font = `600 ${wm}px Inter, system-ui, sans-serif`
    ctx.textAlign = 'right'
    ctx.textBaseline = 'bottom'
    ctx.shadowColor = 'rgba(19, 19, 24, 0.75)'
    ctx.shadowBlur = wm / 3
    ctx.fillStyle = 'rgba(245, 241, 230, 0.55)'
    ctx.fillText('@V1suart', copyCanvas.width - wm, copyCanvas.height - wm)
    ctx.shadowBlur = 0
    copyCanvas.toBlob((b) => cb(b), 'image/png')
  }

  const frame = async (now: number): Promise<void> => {
    if (stopped) return
    const dtMs = Math.min(now - lastReal, 100)
    lastReal = now
    meter.frame(now)

    if (!document.hidden && !pipeline.isContextLost) {
      const params = getParams()
      const source = getSource()
      if (source && dtMs > 0) {
        // garante buffers no primeiro quadro (setSize é no-op depois)
        const s = source as { videoWidth?: number; videoHeight?: number; width?: number; height?: number }
        const vw = s.videoWidth ?? s.width ?? 0
        const vh = s.videoHeight ?? s.height ?? 0
        if (vw > 0 && vh > 0 && !recordingLocked) {
          pipeline.setSize(PERF_LEVELS[currentLevel], vw / vh)
        }
        const dtSec = dtMs / 1000
        const frozen = params.lineMotion === 0 && params.water === 0
        if (!frozen) effectTime += dtSec
        // com frozen, effectTime não avança: linhas e água congelam (determinismo)

        // S5: Escuta 0 = áudio NUNCA entra nem nos parâmetros nem nos shaders.
        // O pipeline tem uniforms de áudio (traço/água/grão), então com
        // Escuta 0 ele precisa receber o frame ocioso — não o som capturado.
        const listenLevel = getListenLevel()
        const scene = getAudioScene()
        let audioFrame: AudioFrame = getIdleAudioFrame()
        let modulatedParams = params

        if (listenLevel > 0) {
          // S6: o vídeo importado é a fonte de som enquanto estiver na tela;
          // fora dele, volta ao microfone. Trocar de fonte fecha o contexto
          // antigo para não deixar nó de áudio pendurado.
          const video = getAudioVideo?.() ?? null
          const wanted: 'mic' | 'video' = video ? 'video' : 'mic'
          if (audioInitialized && wanted !== audioSourceKind) {
            stopAudioAnalyzer()
            audioInitialized = false
            audioSourceKind = null
            audioRetryAt = 0 // troca de fonte não precisa esperar o retry
          }

          // O stream é lido no getter: o mic pode ser concedido depois do
          // loop começar. No vídeo, o analisador é lido do próprio <video>.
          const stream = getAudioStream?.() ?? audioStream
          const tracks = stream?.getAudioTracks?.() ?? []
          const micEnded = wanted === 'mic' && tracks.length > 0 &&
            tracks.every((t) => t.readyState === 'ended')
          if (micEnded && audioInitialized) {
            // Permissão revogada ou mic desconectado: solta o contexto e
            // tenta de novo depois, sem deixar o efeito preso em som velho.
            stopAudioAnalyzer()
            audioInitialized = false
            audioSourceKind = null
            audioRetryAt = now + 1000
          }
          const canStart = wanted === 'video' ? !!video : !!stream && !micEnded
          if (canStart && !audioInitialized && !audioInitializing && now >= audioRetryAt) {
            audioInitializing = true
            try {
              const ok = wanted === 'video'
                ? await initVideoAudioAnalyzer(video!)
                : await initAudioAnalyzer(stream!)
              if (ok) {
                audioInitialized = true
                audioSourceKind = wanted
                audioRetryAt = 0
              } else {
                audioRetryAt = now + 1000
              }
            } finally {
              audioInitializing = false
            }
          }
          if (audioInitialized && isAudioActive()) {
            audioFrame = getAudioFrame()
          }
          modulatedParams = applyModulation(
            params,
            audioFrame,
            scene,
            listenLevel,
            dtMs,
          )
        }

        // S5: cor reativa vai como valor extra; Escuta 0 manda 0 (imagem igual).
        const colorMix = getColorReaction(audioFrame, listenLevel)
        pipeline.renderFrame(source, modulatedParams, dtSec, effectTime, audioFrame, colorMix)
        if (photoCb) {
          const cb = photoCb
          photoCb = null
          snapshot(cb)
        }
      }
    }

    schedule()
  }

  const schedule = (): void => {
    if (stopped) return
    if (hasRvfc && win.requestVideoFrameCallback) {
      rvfcHandle = win.requestVideoFrameCallback(frame)
    } else {
      raf = requestAnimationFrame(frame)
    }
  }

  // calibração/amostragem: 12x por segundo
  const sampler = window.setInterval(() => {
    if (stopped) return
    const fps = meter.fps()
    const p95 = meter.p95FrameMs()
    if (fps === null || p95 === null) return

    let level: PerfLevelId
    if (recordingLocked) {
      // gravação em curso: nível congelado — o arquivo não pode trocar de
      // resolução no meio (contrato de captura)
      level = currentLevel
    } else {
      const choice = getLevelChoice()
      if (choice === 'auto') {
        const decision = adaptive.update(fps, performance.now())
        level = decision ? decision.level : currentLevel
        if (decision?.changed) currentLevel = level
      } else {
        level = choice
        currentLevel = choice
      }
    }

    const spec = PERF_LEVELS[level]
    const short = spec.internalShortSide
    // proporção aproximada do vídeo quando disponível
    const src = getSource() as { videoWidth?: number; videoHeight?: number; width?: number; height?: number } | null
    const wpx = src?.videoWidth ?? src?.width ?? short
    const hpx = src?.videoHeight ?? src?.height ?? short * 2
    const aspect = hpx > 0 ? wpx / hpx : 0.5
    const long = Math.round(short / Math.min(aspect, 1 / aspect))
    const iw = aspect >= 1 ? long : short
    const ih = aspect >= 1 ? short : long
    const mem = bufferMemoryMb(iw, ih, RGBA8_BYTES_PER_PIXEL, BUDGET_BUFFER_COUNT)

    // aplica o nível escolhido nos buffers (setSize é no-op se o tamanho não mudou)
    if (!recordingLocked) pipeline.setSize(PERF_LEVELS[currentLevel], aspect)

    opts.onSample?.({
      fps: Math.round(fps * 10) / 10,
      p95FrameMs: Math.round(p95 * 100) / 100,
      level: currentLevel,
      internalWidth: iw,
      internalHeight: ih,
      estimatedMemoryMb: Math.round(mem * 10) / 10,
      measured: true,
    })
  }, 83)

  schedule()

  return {
    stop() {
      stopped = true
      window.clearInterval(sampler)
      if (rvfcHandle && win.cancelVideoFrameCallback) win.cancelVideoFrameCallback(rvfcHandle)
      cancelAnimationFrame(raf)
      // S5: para áudio e limpa estado de modulação
      stopAudioAnalyzer()
      clearModulationState()
      audioInitialized = false
      audioSourceKind = null
    },
    requestPhoto() {
      if (stopped) return Promise.reject(new Error('Loop de renderização parado'))
      return new Promise<Blob | null>((resolve) => {
        photoCb = resolve
      })
    },
    setRecordingLock(locked: boolean) {
      recordingLocked = locked
    },
  }
}
