/**
 * S5 — Aceite "Escuta 0 não altera a imagem": o pipeline tem uniforms de
 * áudio, então o frame ocioso precisa chegar a ele quando Escuta está em 0.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { getAudioFrame, getIdleAudioFrame, initAudioAnalyzer, initVideoAudioAnalyzer, stopAudioAnalyzer } from '../src/audio/analyzer'
import type { AudioFrame, AudioScene, EffectParams } from '../src/contracts'
import { DEFAULT_EFFECT_PARAMS } from '../src/contracts'
import type { EffectPipeline } from '../src/effect/pipeline'
import { startRenderLoop, type LoopHandle } from '../src/effect/loop'

const initResults: boolean[] = []

vi.mock('../src/audio/analyzer', () => {
  const idle: AudioFrame = {
    rms: 0,
    peak: 0,
    bands: { sub: 0, low: 0, mid: 0, high: 0 },
    centroidHz: 0,
    onsetFlow: 0,
    phase: 'silencio',
    bpm: { value: null, locked: false, factor: 1 },
    timestampMs: 0,
  }
  const loud: AudioFrame = {
    ...idle,
    rms: 1,
    peak: 1,
    bands: { sub: 1, low: 1, mid: 1, high: 1 },
    phase: 'climax',
  }
  return {
    initAudioAnalyzer: vi.fn(async () => initResults.shift() ?? true),
    initVideoAudioAnalyzer: vi.fn(async () => initResults.shift() ?? true),
    stopAudioAnalyzer: vi.fn(),
    getAudioDiagnostic: vi.fn(() => ({})),
    isAudioActive: vi.fn(() => true),
    getAudioFrame: vi.fn(() => loud),
    getIdleAudioFrame: vi.fn(() => idle),
  }
})

const scene: AudioScene = {
  id: 'teste',
  name: 'Teste',
  routes: [
    {
      source: 'rms',
      target: 'water',
      amount: 0.5,
      direction: 1,
      curve: 'linear',
      attackMs: 0,
      releaseMs: 0,
      min: 0,
      max: 100,
    },
  ],
}

let frameCb: FrameRequestCallback | null = null
let loop: LoopHandle | null = null

beforeEach(() => {
  frameCb = null
  initResults.length = 0
  vi.mocked(initAudioAnalyzer).mockClear()
  vi.mocked(initVideoAudioAnalyzer).mockClear()
  vi.mocked(stopAudioAnalyzer).mockClear()
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    frameCb = cb
    return 1
  })
  vi.stubGlobal('cancelAnimationFrame', vi.fn())
})

afterEach(() => {
  loop?.stop()
  loop = null
  vi.unstubAllGlobals()
})

function makePipeline() {
  const renderFrame = vi.fn()
  const pipeline = {
    canvas: document.createElement('canvas'),
    isContextLost: false,
    setSize: vi.fn(),
    renderFrame,
    resetMemories: vi.fn(),
    dispose: vi.fn(),
  }
  return { pipeline: pipeline as unknown as EffectPipeline, renderFrame }
}

describe('loop × áudio', () => {
  it('Escuta 0: shaders recebem frame ocioso e parâmetros intactos', async () => {
    const { pipeline, renderFrame } = makePipeline()
    loop = startRenderLoop({
      pipeline,
      getSource: () => document.createElement('video'),
      getParams: () => ({ ...DEFAULT_EFFECT_PARAMS }),
      getLevelChoice: () => 'leve',
      getListenLevel: () => 0,
      getAudioScene: () => scene,
      audioStream: {} as MediaStream,
    })
    if (!frameCb) throw new Error('loop não agendou quadro')
    await frameCb(performance.now() + 16)

    const params = renderFrame.mock.calls[0]?.[1] as EffectParams
    const audio = renderFrame.mock.calls[0]![4] as AudioFrame
    expect(params).toEqual(DEFAULT_EFFECT_PARAMS)
    expect(audio).toEqual(getIdleAudioFrame())
    expect(audio.rms).toBe(0)
    // cor reativa desligada: o shader recebe 0 e mantém o visual aprovado
    expect(renderFrame.mock.calls[0]![5]).toBe(0)
  })

  it('Escuta 100: aplica modulação e entrega o frame real aos shaders', async () => {
    const { pipeline, renderFrame } = makePipeline()
    loop = startRenderLoop({
      pipeline,
      getSource: () => document.createElement('video'),
      getParams: () => ({ ...DEFAULT_EFFECT_PARAMS }),
      getLevelChoice: () => 'leve',
      getListenLevel: () => 100,
      getAudioScene: () => scene,
      audioStream: {} as MediaStream,
    })
    if (!frameCb) throw new Error('loop não agendou quadro')
    await frameCb(performance.now() + 16)

    const params = renderFrame.mock.calls[0]?.[1] as EffectParams
    const audio = renderFrame.mock.calls[0]![4] as AudioFrame
    expect(audio).toEqual(getAudioFrame())
    expect(audio.rms).toBe(1)
    expect(params.water).toBeGreaterThan(DEFAULT_EFFECT_PARAMS.water)
    // voz alta acende as manchas de cor com força suficiente para aparecer
    expect(renderFrame.mock.calls[0]![5]).toBeGreaterThan(0.5)
  })

  it('Escuta ajustada DEPOIS do início chega ao loop sem recriá-lo', async () => {
    const { pipeline, renderFrame } = makePipeline()
    let listen = 0
    loop = startRenderLoop({
      pipeline,
      getSource: () => document.createElement('video'),
      getParams: () => ({ ...DEFAULT_EFFECT_PARAMS }),
      getLevelChoice: () => 'leve',
      getListenLevel: () => listen,
      getAudioScene: () => scene,
      audioStream: {} as MediaStream,
    })
    if (!frameCb) throw new Error('loop não agendou quadro')
    await frameCb(performance.now() + 16)
    expect((renderFrame.mock.calls[0]![4] as AudioFrame).rms).toBe(0)

    listen = 80 // usuário subiu o slider com o app já rodando
    const next = frameCb
    if (!next) throw new Error('loop não reagendou quadro')
    await next(performance.now() + 32)

    expect((renderFrame.mock.calls[1]![4] as AudioFrame).rms).toBe(1)
    expect((renderFrame.mock.calls[1]![1] as EffectParams).water)
      .toBeGreaterThan(DEFAULT_EFFECT_PARAMS.water)
  })

  it('microfone concedido depois do início é aceito pelo mesmo loop', async () => {
    const { pipeline, renderFrame } = makePipeline()
    let stream: MediaStream | null = null
    loop = startRenderLoop({
      pipeline,
      getSource: () => document.createElement('video'),
      getParams: () => ({ ...DEFAULT_EFFECT_PARAMS }),
      getLevelChoice: () => 'leve',
      getListenLevel: () => 100,
      getAudioScene: () => scene,
      getAudioStream: () => stream,
    })
    if (!frameCb) throw new Error('loop não agendou quadro')
    await frameCb(performance.now() + 16)
    expect(initAudioAnalyzer).not.toHaveBeenCalled()
    expect((renderFrame.mock.calls[0]![4] as AudioFrame).rms).toBe(0)

    stream = {} as MediaStream
    const next = frameCb
    if (!next) throw new Error('loop não reagendou quadro')
    await next(performance.now() + 32)

    expect(initAudioAnalyzer).toHaveBeenCalledTimes(1)
    expect((renderFrame.mock.calls[1]![4] as AudioFrame).rms).toBe(1)
  })

  it('vídeo importado vira a fonte de som; sair dele volta ao mic', async () => {
    const { pipeline, renderFrame } = makePipeline()
    const video = { readyState: 4 } as unknown as HTMLVideoElement
    const stream = {} as MediaStream
    let imported: HTMLVideoElement | null = video
    loop = startRenderLoop({
      pipeline,
      getSource: () => document.createElement('video'),
      getParams: () => ({ ...DEFAULT_EFFECT_PARAMS }),
      getLevelChoice: () => 'leve',
      getListenLevel: () => 100,
      getAudioScene: () => scene,
      audioStream: stream,
      getAudioVideo: () => imported,
    })
    if (!frameCb) throw new Error('loop não agendou quadro')
    await frameCb(performance.now() + 16)

    expect(initVideoAudioAnalyzer).toHaveBeenCalledWith(video)
    expect(initAudioAnalyzer).not.toHaveBeenCalled()
    expect((renderFrame.mock.calls[0]![4] as AudioFrame).rms).toBe(1)

    imported = null // usuário tocou no X do vídeo importado
    const next = frameCb
    if (!next) throw new Error('loop não reagendou quadro')
    await next(performance.now() + 32)

    expect(stopAudioAnalyzer).toHaveBeenCalledTimes(1)
    expect(initAudioAnalyzer).toHaveBeenCalledWith(stream)
  })

  it('mic encerrado libera o analisador e tenta de novo depois', async () => {
    const { pipeline } = makePipeline()
    let trackState: MediaStreamTrackState = 'live'
    const track = { get readyState() { return trackState } } as MediaStreamTrack
    const stream = { getAudioTracks: () => [track] } as unknown as MediaStream
    loop = startRenderLoop({
      pipeline,
      getSource: () => document.createElement('video'),
      getParams: () => ({ ...DEFAULT_EFFECT_PARAMS }),
      getLevelChoice: () => 'leve',
      getListenLevel: () => 100,
      getAudioScene: () => scene,
      getAudioStream: () => stream,
    })
    if (!frameCb) throw new Error('loop não agendou quadro')
    await frameCb(performance.now() + 16)
    expect(initAudioAnalyzer).toHaveBeenCalledTimes(1)

    // Usuário revogou a permissão / mic desconectado.
    trackState = 'ended'
    initResults.push(false) // reinicialização na faixa de retry falha
    let next = frameCb
    if (!next) throw new Error('loop não reagendou quadro')
    await next(performance.now() + 32)
    expect(stopAudioAnalyzer).toHaveBeenCalledTimes(1)
    // Mic ainda encerrado neste quadro: solta o contexto, agenda retry e
    // NÃO reinicializa na mesma passagem.
    expect(initAudioAnalyzer).toHaveBeenCalledTimes(1)

    // Sem mic não insiste (evita flood de console no aparelho).
    next = frameCb
    if (!next) throw new Error('loop não reagendou quadro')
    await next(performance.now() + 500)
    expect(initAudioAnalyzer).toHaveBeenCalledTimes(1)

    // Mic volta: nova tentativa depois da janela de 1 s — e falha uma vez.
    trackState = 'live'
    initResults.push(false)
    next = frameCb
    if (!next) throw new Error('loop não reagendou quadro')
    await next(performance.now() + 1100)
    expect(initAudioAnalyzer).toHaveBeenCalledTimes(2)

    // Depois de mais 1 s, tenta de novo e agora dá certo.
    initResults.push(true)
    next = frameCb
    if (!next) throw new Error('loop não reagendou quadro')
    await next(performance.now() + 2200)
    expect(initAudioAnalyzer).toHaveBeenCalledTimes(3)
  })
})
