/**
 * S5 — Áudio reativo: analisador (4 bandas, centroide, fluxo) e matriz
 * fonte→destino. Web Audio é simulado; isto valida os números, não o som
 * capturado no microfone (esse teste é feito no aparelho).
 */
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  getAudioDiagnostic,
  getAudioFrame,
  getIdleAudioFrame,
  getAudioOutputStream,
  initAudioAnalyzer,
  initVideoAudioAnalyzer,
  isAudioActive,
  stopAudioAnalyzer,
} from '../src/audio/analyzer'
import {
  applyModulation,
  clearModulationState,
  getColorReaction,
  getModulationValue,
} from '../src/audio/modulation'
import {
  DEFAULT_EFFECT_PARAMS,
  DEFAULT_SCENES,
  IDLE_AUDIO_FRAME,
  type AudioFrame,
  type AudioScene,
  type EffectParams,
  type ModSource,
  type ModTarget,
} from '../src/contracts'

class FakeAnalyser {
  fftSize = 1024
  frequencyBinCount = 512
  smoothingTimeConstant = 0
  connect = vi.fn()
  disconnect = vi.fn()
  private freq = new Uint8Array(512)
  private time = new Uint8Array(1024).fill(128)

  setFrame(freq: Uint8Array, time: Uint8Array): void {
    this.freq.set(freq)
    this.time.set(time)
  }

  getByteFrequencyData(arr: Uint8Array): void {
    arr.set(this.freq)
  }

  getByteTimeDomainData(arr: Uint8Array): void {
    arr.set(this.time)
  }
}

class FakeAudioContext {
  sampleRate = 48000
  state: AudioContextState = 'running'
  destination = { kind: 'speakers' } as unknown as AudioDestinationNode
  resume = vi.fn(async () => {
    this.state = 'running'
  })

  constructor(_options?: AudioContextOptions) {
    // No Android o contexto pode nascer suspenso; o analyser deve retomar.
    if (constructorOptionsSuspended) this.state = 'suspended'
  }

  createAnalyser(): AnalyserNode {
    return analyser as unknown as AnalyserNode
  }

  createMediaStreamSource(): MediaStreamAudioSourceNode {
    return { connect: vi.fn(), disconnect: vi.fn() } as unknown as MediaStreamAudioSourceNode
  }

  createMediaElementSource(): MediaElementAudioSourceNode {
    elementSourceCount++
    const node = { connect: vi.fn(), disconnect: vi.fn() }
    elementSources.push(node)
    return node as unknown as MediaElementAudioSourceNode
  }

  createGain(): GainNode {
    const node = { connect: vi.fn(), disconnect: vi.fn() }
    gainNodes.push(node)
    return node as unknown as GainNode
  }

  createMediaStreamDestination(): MediaStreamAudioDestinationNode {
    const node = {
      connect: vi.fn(),
      disconnect: vi.fn(),
      stream: {
        getAudioTracks: () => [],
        getTracks: () => [{ stop: vi.fn() }] as unknown as MediaStreamTrack[],
      } as unknown as MediaStream,
    }
    destinations.push(node)
    return node as unknown as MediaStreamAudioDestinationNode
  }

  close(): Promise<void> {
    return Promise.resolve()
  }
}

let analyser: FakeAnalyser
let constructorOptionsSuspended = false
let elementSourceCount = 0
let elementSources: Array<{ connect: ReturnType<typeof vi.fn>; disconnect: ReturnType<typeof vi.fn> }> = []
let gainNodes: Array<{ connect: ReturnType<typeof vi.fn>; disconnect: ReturnType<typeof vi.fn> }> = []
let destinations: Array<{
  connect: ReturnType<typeof vi.fn>
  disconnect: ReturnType<typeof vi.fn>
  stream: MediaStream
}> = []

afterEach(() => {
  constructorOptionsSuspended = false
  elementSourceCount = 0
  elementSources = []
  gainNodes = []
  destinations = []
  stopAudioAnalyzer()
  clearModulationState()
  vi.unstubAllGlobals()
})

function strongFrame(): AudioFrame {
  return {
    ...IDLE_AUDIO_FRAME,
    rms: 1,
    peak: 1,
    bands: { sub: 1, low: 1, mid: 1, high: 1 },
    centroidHz: 20000,
    onsetFlow: 1,
    phase: 'climax',
    bpm: { value: 120, locked: true, factor: 1 },
  }
}

function sceneFor(source: ModSource, target: ModTarget): AudioScene {
  return {
    id: 'teste',
    name: 'Teste',
    routes: [
      {
        source,
        target,
        amount: 0.5,
        direction: 1,
        curve: 'linear',
        attackMs: 0,
        releaseMs: 0,
        min: 0,
        max: 1,
      },
    ],
  }
}

describe('AnalyserNode', () => {
  it('separa 4 bandas, calcula centroide e RMS', async () => {
    analyser = new FakeAnalyser()
    vi.stubGlobal('AudioContext', FakeAudioContext)
    const freq = new Uint8Array(512)
    freq[21] = 255 // bin 21 ≈ 984 Hz @ 48 kHz / 1024
    analyser.setFrame(freq, new Uint8Array(1024).fill(160))

    expect(await initAudioAnalyzer({} as MediaStream)).toBe(true)
    expect(isAudioActive()).toBe(true)
    const frame = getAudioFrame()

    expect(frame.bands.mid).toBeGreaterThan(0)
    expect(frame.bands.sub).toBe(0)
    expect(frame.bands.low).toBe(0)
    expect(frame.bands.high).toBe(0)
    expect(frame.centroidHz).toBeGreaterThan(800)
    expect(frame.centroidHz).toBeLessThan(1100)
    expect(frame.rms).toBeCloseTo(0.25, 2)
  })

  it('fluxo espectral responde ao ataque e zera quando repete o quadro', async () => {
    analyser = new FakeAnalyser()
    vi.stubGlobal('AudioContext', FakeAudioContext)
    const freq = new Uint8Array(512)
    freq[21] = 255
    analyser.setFrame(freq, new Uint8Array(1024).fill(128))

    await initAudioAnalyzer({} as MediaStream)
    const attack = getAudioFrame().onsetFlow
    const repeat = getAudioFrame().onsetFlow

    expect(attack).toBeGreaterThan(0)
    expect(repeat).toBe(0)
  })

  it('contexto suspenso no Android é retomado antes de analisar', async () => {
    analyser = new FakeAnalyser()
    constructorOptionsSuspended = true
    vi.stubGlobal('AudioContext', FakeAudioContext)

    expect(await initAudioAnalyzer({} as MediaStream)).toBe(true)
    expect(isAudioActive()).toBe(true)
    expect(getAudioDiagnostic().contextState).toBe('running')
  })

  it('falha ao abrir contexto limpa o estado e não deixa análisis morto', async () => {
    constructorOptionsSuspended = false
    vi.stubGlobal('AudioContext', class {
      constructor() {
        throw new Error('sampleRate recusado')
      }
    })
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    expect(await initAudioAnalyzer({} as MediaStream)).toBe(false)
    expect(isAudioActive()).toBe(false)
    expect(getAudioDiagnostic().active).toBe(false)
    warn.mockRestore()
  })

  it('diagnóstico mostra o último RMS calculado', async () => {
    analyser = new FakeAnalyser()
    vi.stubGlobal('AudioContext', FakeAudioContext)
    analyser.setFrame(new Uint8Array(512), new Uint8Array(1024).fill(160))
    await initAudioAnalyzer({} as MediaStream)
    getAudioFrame()

    const diag = getAudioDiagnostic()
    expect(diag.active).toBe(true)
    expect(diag.sampleRate).toBe(48000)
    expect(diag.lastRms).toBeCloseTo(0.25, 2)
    expect(diag.lastFrameMs).toBeGreaterThan(0)
  })

  it('sem microfone devolve frame ocioso', () => {
    const frame = getIdleAudioFrame()
    expect(frame.rms).toBe(0)
    expect(frame.peak).toBe(0)
    expect(frame.bands).toEqual(IDLE_AUDIO_FRAME.bands)
    expect(frame.phase).toBe('silencio')
    expect(frame.bpm).toEqual(IDLE_AUDIO_FRAME.bpm)
    expect(isAudioActive()).toBe(false)
  })
})

describe('S6 — som do vídeo importado', () => {
  it('liga o áudio às caixas e ao gravador, e mostra a fonte no painel', async () => {
    analyser = new FakeAnalyser()
    vi.stubGlobal('AudioContext', FakeAudioContext)
    const video = {} as HTMLVideoElement

    expect(await initVideoAudioAnalyzer(video)).toBe(true)
    expect(getAudioDiagnostic().source).toBe('video')
    expect(elementSourceCount).toBe(1)
    expect(gainNodes.at(-1)!.connect).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'speakers' }),
    )
    expect(gainNodes.at(-1)!.connect).toHaveBeenCalledWith(destinations.at(-1))
    expect(getAudioOutputStream()).toBe(destinations.at(-1)!.stream)
  })

  it('chamar de novo no MESMO vídeo reaproveita o nó (sem InvalidStateError)', async () => {
    analyser = new FakeAnalyser()
    vi.stubGlobal('AudioContext', FakeAudioContext)
    const video = {} as HTMLVideoElement

    await initVideoAudioAnalyzer(video)
    await initVideoAudioAnalyzer(video)
    expect(elementSourceCount).toBe(1)
    expect(getAudioDiagnostic().source).toBe('video')
  })

  it('voltando ao mic, o nó do vídeo é solto e o gravador usa a track crua', async () => {
    analyser = new FakeAnalyser()
    vi.stubGlobal('AudioContext', FakeAudioContext)

    await initVideoAudioAnalyzer({} as HTMLVideoElement)
    const noVideo = elementSources[0]!
    await initAudioAnalyzer({} as MediaStream)

    expect(noVideo.disconnect).toHaveBeenCalledTimes(1)
    expect(getAudioDiagnostic().source).toBe('mic')
    expect(getAudioOutputStream()).toBeNull()
  })

  it('falha ao criar o nó deixa o analisador limpo', async () => {
    vi.stubGlobal('AudioContext', class {
      createAnalyser = vi.fn(() => ({}) as unknown as AnalyserNode)
      createMediaElementSource = vi.fn(() => {
        throw new Error('elemento já conectado')
      })
      close = vi.fn(async () => {})
    })
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {})

    expect(await initVideoAudioAnalyzer({} as HTMLVideoElement)).toBe(false)
    expect(isAudioActive()).toBe(false)
    expect(getAudioOutputStream()).toBeNull()
    warn.mockRestore()
  })
})

describe('matriz fonte → destino (S5)', () => {
  it('Escuta 0 devolve os parâmetros originais, sem modulação', () => {
    const out = applyModulation(
      DEFAULT_EFFECT_PARAMS,
      strongFrame(),
      DEFAULT_SCENES[0]!,
      0,
      16,
    )
    expect(out).toBe(DEFAULT_EFFECT_PARAMS)
  })

  it('todas as 10 fontes movem um alvo', () => {
    const sources: ModSource[] = [
      'rms',
      'peak',
      'sub',
      'low',
      'mid',
      'high',
      'centroid',
      'onset',
      'phase',
      'bpm',
    ]
    for (const source of sources) {
      clearModulationState()
      const out = applyModulation(
        DEFAULT_EFFECT_PARAMS,
        strongFrame(),
        sceneFor(source, 'water'),
        100,
        16,
      )
      expect(out.water, `fonte ${source}`).toBeGreaterThan(
        DEFAULT_EFFECT_PARAMS.water,
      )
    }
  })

  it('todos os alvos da matriz caem no parâmetro correto', () => {
    const targets: Array<{ target: ModTarget; key: keyof EffectParams | null }> = [
      { target: 'water', key: 'water' },
      { target: 'dreamTime', key: 'dreamTime' },
      { target: 'lineMotion', key: 'lineMotion' },
      { target: 'traceThickness', key: 'traceIntensity' },
      { target: 'drops', key: 'traceIntensity' },
      { target: 'flow', key: 'lineMotion' },
      { target: 'drying', key: 'water' },
      { target: 'grain', key: 'traceIntensity' },
      { target: 'paletteMix', key: null },
    ]
    const base: EffectParams = {
      ...DEFAULT_EFFECT_PARAMS,
      water: 0,
      dreamTime: 0,
      lineMotion: 0,
      traceIntensity: 0,
    }
    for (const { target, key } of targets) {
      clearModulationState()
      const out = applyModulation(base, strongFrame(), sceneFor('rms', target), 100, 16)
      if (key) {
        expect(out[key], `alvo ${target}`).toBeGreaterThan(0)
      } else {
        // paletteMix não tem parâmetro em EffectParams (reservado ao pipeline)
        expect(out, `alvo ${target}`).toEqual(base)
      }
    }
  })

  it('respeita min/max da rota e dos limites do efeito', () => {
    const scene: AudioScene = {
      id: 'limite',
      name: 'Limite',
      routes: [
        {
          ...sceneFor('rms', 'water').routes[0]!,
          amount: 1,
          min: 0,
          max: 5,
        },
      ],
    }
    const out = applyModulation(
      { ...DEFAULT_EFFECT_PARAMS, water: 90 },
      strongFrame(),
      scene,
      100,
      16,
    )
    expect(out.water).toBeGreaterThan(90)
    expect(out.water).toBeLessThanOrEqual(95)
    expect(out.water).toBeLessThanOrEqual(100)
  })

  it('cor reativa: Escuta 0 zera; voz move a cor em qualquer cena', () => {
    const frame: AudioFrame = {
      ...strongFrame(),
      centroidHz: 12000,
      onsetFlow: 0.5,
    }
    expect(getColorReaction(frame, 0)).toBe(0)

    const semRota = getColorReaction(frame, 100)
    // Voz cheia precisa acender de verdade (não só "um fio de cor").
    expect(semRota).toBeGreaterThan(0.85)
    expect(getColorReaction(frame, 80)).toBeGreaterThan(0.7)
    expect(semRota).toBeLessThanOrEqual(1)

    // A cena Voz já tem a rota centroid → paletteMix: soma por cima.
    const voz = DEFAULT_SCENES.find((s) => s.id === 'voz')!
    applyModulation(DEFAULT_EFFECT_PARAMS, frame, voz, 100, 16)
    expect(getColorReaction(frame, 100)).toBeGreaterThan(semRota)
  })

  it('trocar cena limpa o attack/release das rotas', () => {
    applyModulation(DEFAULT_EFFECT_PARAMS, strongFrame(), sceneFor('rms', 'water'), 100, 16)
    expect(getModulationValue('water')).toBeGreaterThan(0)
    clearModulationState()
    expect(getModulationValue('water')).toBe(0)
  })
})
