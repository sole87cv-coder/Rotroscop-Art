/**
 * Testes do S3 — Captura.
 * Aceite coberto: extensão real do formato, limite de 60 s, estados do
 * contrato, share/download. MediaRecorder é injetado (sem navegador).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { RECORDING_LIMIT_MS } from '../src/contracts'
import { ClipRecorder, recorderSupported, type RecorderDeps } from '../src/capture/recorder'
import { buildCaptureFilename, formatBytes } from '../src/capture/filenames'
import { saveCapture } from '../src/capture/saveFile'

class FakeRecorder {
  static last: FakeRecorder | null = null
  static throwOnCtor: (mime: string) => boolean = () => false
  static throwOnStartWithSlice = false
  static reset(): void {
    FakeRecorder.last = null
    FakeRecorder.throwOnCtor = () => false
    FakeRecorder.throwOnStartWithSlice = false
  }
  state: 'inactive' | 'recording' | 'stopped' = 'inactive'
  ondataavailable: ((e: { data: Blob }) => void) | null = null
  onerror: (() => void) | null = null
  onstop: (() => void) | null = null
  timeslice = 0
  stream: unknown
  options: { mimeType: string }

  constructor(stream: unknown, options: { mimeType: string }) {
    if (FakeRecorder.throwOnCtor(options.mimeType)) {
      throw new DOMException('NotSupported', 'NotSupportedError')
    }
    this.stream = stream
    this.options = options
    FakeRecorder.last = this
  }

  start(timeslice?: number): void {
    if (timeslice !== undefined && FakeRecorder.throwOnStartWithSlice) {
      throw new DOMException('General Protection Fault')
    }
    this.timeslice = timeslice ?? 0
    this.state = 'recording'
  }

  stop(): void {
    this.state = 'inactive'
    this.ondataavailable?.({ data: new Blob(['x'.repeat(100)]) })
    this.onstop?.()
  }
}

beforeEach(() => {
  FakeRecorder.reset()
})

function makeDeps(supportedMimes: readonly string[]): RecorderDeps {
  return {
    createStream: () => ({
      getTracks: () => [],
      getVideoTracks: () => [],
    }) as unknown as MediaStream,
    RecorderCtor: FakeRecorder as unknown as typeof MediaRecorder,
    isTypeSupported: (m) => supportedMimes.includes(m),
  }
}

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('buildCaptureFilename / formatBytes', () => {
  it('data local AAAAMMDD-HHMMSS com a extensão pedida', () => {
    const d = new Date(2026, 10, 29, 20, 5, 9)
    expect(buildCaptureFilename('png', d)).toBe('rotroscop-20261129-200509.png')
    expect(buildCaptureFilename('mp4', d)).toBe('rotroscop-20261129-200509.mp4')
    expect(buildCaptureFilename('webm', d)).toBe('rotroscop-20261129-200509.webm')
  })

  it('formata tamanhos', () => {
    expect(formatBytes(500)).toBe('500 B')
    expect(formatBytes(2048)).toBe('2 KB')
    expect(formatBytes(3_145_728)).toBe('3.0 MB')
  })
})

describe('ClipRecorder (máquina de estados do contrato)', () => {
  it('ociosa → preparando → gravando → finalizando → salva, com extensão real', async () => {
    const states: string[] = []
    const rec = new ClipRecorder(
      document.createElement('canvas'),
      makeDeps(['video/webm']),
      (s) => states.push(s.status),
    )
    expect(rec.start()).toBe(true)
    expect(states).toEqual(['preparando', 'gravando'])
    const g = rec.state
    if (g.status !== 'gravando') throw new Error('esperava gravando')
    expect(g.hasAudio).toBe(false)
    expect(FakeRecorder.last?.timeslice).toBe(1000)

    await rec.stop()
    expect(states).toEqual(['preparando', 'gravando', 'finalizando', 'salva'])
    const s = rec.state
    if (s.status !== 'salva') throw new Error('esperava salva')
    expect(s.mime).toBe('video/webm')
    expect(s.filename.endsWith('.webm')).toBe(true)
    expect(s.bytes).toBe(100)
  })

  it('S5: anexa a track crua do microfone ao clipe e declara hasAudio', () => {
    const audioTrack = { kind: 'audio', stop: vi.fn() } as unknown as MediaStreamTrack
    const mic = {
      getAudioTracks: () => [audioTrack],
    } as unknown as MediaStream
    const added: MediaStreamTrack[] = []
    const canvasStream = {
      getTracks: () => [],
      getAudioTracks: () => added,
      addTrack: (track: MediaStreamTrack) => {
        added.push(track)
      },
    } as unknown as MediaStream
    const deps: RecorderDeps = {
      ...makeDeps(['video/webm']),
      createStream: () => canvasStream,
    }

    const rec = new ClipRecorder(
      document.createElement('canvas'),
      deps,
      undefined,
      undefined,
      mic,
    )
    expect(rec.start()).toBe(true)
    // Mesma track, sem passar pelo AnalyserNode: som gravado intacto.
    expect(added).toEqual([audioTrack])
    expect(FakeRecorder.last?.stream).toBe(canvasStream)
    const g = rec.state
    if (g.status !== 'gravando') throw new Error('esperava gravando')
    expect(g.hasAudio).toBe(true)
  })

  it('sem formato suportado: start=false e estado erro', () => {
    const states: string[] = []
    const rec = new ClipRecorder(
      document.createElement('canvas'),
      makeDeps([]),
      (s) => states.push(s.status),
    )
    expect(rec.start()).toBe(false)
    expect(states).toEqual(['erro'])
  })

  it('auto-stop no limite de 60 s do contrato', async () => {
    vi.useFakeTimers()
    const rec = new ClipRecorder(document.createElement('canvas'), makeDeps(['video/mp4']))
    expect(rec.start()).toBe(true)
    vi.advanceTimersByTime(RECORDING_LIMIT_MS + 10)
    await Promise.resolve()
    const s = rec.state
    if (s.status !== 'salva') throw new Error(`esperava salva, veio ${s.status}`)
    expect(s.filename.endsWith('.mp4')).toBe(true)
  })

  it('entrega o blob real ao callback onSaved (bug pego no QA: blob era descartado)', async () => {
    const saved: { size: number; name: string; mime: string }[] = []
    const rec = new ClipRecorder(
      document.createElement('canvas'),
      makeDeps(['video/webm']),
      undefined,
      (blob, meta) => saved.push({ size: blob.size, name: meta.filename, mime: meta.mime }),
    )
    rec.start()
    await rec.stop()
    expect(saved).toHaveLength(1)
    expect(saved[0]!.size).toBe(100)
    expect(saved[0]!.name.endsWith('.webm')).toBe(true)
    expect(saved[0]!.mime).toBe('video/webm')
  })

  it('mp4 tem prioridade sobre webm quando ambos suportados', () => {
    const rec = new ClipRecorder(
      document.createElement('canvas'),
      makeDeps(['video/mp4', 'video/webm']),
    )
    rec.start()
    expect(FakeRecorder.last?.options.mimeType).toBe('video/mp4')
  })

  it('cais para o próximo formato quando o construtor do mp4 explode (Android real)', () => {
    FakeRecorder.throwOnCtor = (mime) => mime.startsWith('video/mp4')
    const rec = new ClipRecorder(
      document.createElement('canvas'),
      makeDeps(['video/mp4', 'video/webm']),
    )
    expect(rec.start()).toBe(true)
    expect(FakeRecorder.last?.options.mimeType).toBe('video/webm')
  })

  it('start com timeslice explode: tenta start puro e grava mesmo assim', () => {
    FakeRecorder.throwOnStartWithSlice = true
    const rec = new ClipRecorder(
      document.createElement('canvas'),
      makeDeps(['video/mp4']),
    )
    expect(rec.start()).toBe(true)
    expect(FakeRecorder.last?.timeslice).toBe(0)
    expect(rec.state.status).toBe('gravando')
  })

  it('recorderSupported é false onde MediaRecorder não existe (jsdom)', () => {
    expect(recorderSupported()).toBe(false)
  })
})

describe('S7 — estabilização: tracks não vazam entre clipes', () => {
  function makeCanvasStream() {
    const videoTrack = { kind: 'video', stop: vi.fn() } as unknown as MediaStreamTrack
    const audioTrack = { kind: 'audio', stop: vi.fn() } as unknown as MediaStreamTrack
    const stream = {
      getVideoTracks: () => [videoTrack],
      getAudioTracks: () => [audioTrack],
      addTrack: vi.fn(),
    } as unknown as MediaStream
    return { stream, videoTrack, audioTrack }
  }

  it('ao salvar, para a track do canvas mas NÃO a do microfone', async () => {
    const { stream, videoTrack, audioTrack } = makeCanvasStream()
    const deps: RecorderDeps = {
      ...makeDeps(['video/webm']),
      createStream: () => stream,
    }
    const mic = { getAudioTracks: () => [audioTrack] } as unknown as MediaStream
    const rec = new ClipRecorder(document.createElement('canvas'), deps, undefined, undefined, mic)

    rec.start()
    await rec.stop()
    expect(videoTrack.stop).toHaveBeenCalledTimes(1)
    // A track do mic é emprestada: pará-la cortaria o som do app.
    expect(audioTrack.stop).not.toHaveBeenCalled()
  })

  it('10 ciclos de gravação deixam 0 tracks vivas', async () => {
    const tracks: MediaStreamTrack[] = []
    const deps: RecorderDeps = {
      ...makeDeps(['video/webm']),
      createStream: () => {
        const { stream, videoTrack } = makeCanvasStream()
        tracks.push(videoTrack)
        return stream
      },
    }
    for (let i = 0; i < 10; i++) {
      const rec = new ClipRecorder(document.createElement('canvas'), deps)
      expect(rec.start()).toBe(true)
      await rec.stop()
    }
    expect(tracks).toHaveLength(10)
    expect(tracks.every((t) => (t.stop as ReturnType<typeof vi.fn>).mock.calls.length === 1)).toBe(true)
  })

  it('formato recusado também libera a track criada', () => {
    FakeRecorder.throwOnCtor = () => true
    const { stream, videoTrack } = makeCanvasStream()
    const deps: RecorderDeps = {
      ...makeDeps(['video/mp4']),
      createStream: () => stream,
    }
    const rec = new ClipRecorder(document.createElement('canvas'), deps)
    expect(rec.start()).toBe(false)
    expect(videoTrack.stop).toHaveBeenCalledTimes(1)
  })

  it('desmontar no meio da gravação libera a track', () => {
    const { stream, videoTrack } = makeCanvasStream()
    const deps: RecorderDeps = {
      ...makeDeps(['video/webm']),
      createStream: () => stream,
    }
    const rec = new ClipRecorder(document.createElement('canvas'), deps)
    rec.start()
    rec.dispose()
    expect(videoTrack.stop).toHaveBeenCalledTimes(1)
  })
})

describe('saveCapture', () => {
  it('baixa quando share não existe', async () => {
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x')
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {})
    const method = await saveCapture(new Blob(['abc']), 'x.png', 'image/png')
    expect(method).toBe('download')
    expect(clickSpy).toHaveBeenCalledTimes(1)
    const anchor = clickSpy.mock.instances[0] as unknown as HTMLAnchorElement
    expect(anchor.download).toBe('x.png')
  })

  it('compartilha quando canShare aceita arquivos', async () => {
    const share = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(window.navigator, 'share', { value: share, configurable: true })
    Object.defineProperty(window.navigator, 'canShare', {
      value: (d: ShareData) => Array.isArray(d.files) && d.files.length > 0,
      configurable: true,
    })
    const method = await saveCapture(new Blob(['abc']), 'y.mp4', 'video/mp4')
    expect(method).toBe('share')
    expect(share).toHaveBeenCalledTimes(1)
    const data = share.mock.calls[0]?.[0] as ShareData
    const file = data.files?.[0]
    expect(file?.name).toBe('y.mp4')
    expect(file?.type).toBe('video/mp4')
  })

  it('share cancelado cai para download sem perder o arquivo', async () => {
    Object.defineProperty(window.navigator, 'share', {
      value: vi.fn().mockRejectedValue(new DOMException('cancelado', 'AbortError')),
      configurable: true,
    })
    Object.defineProperty(window.navigator, 'canShare', {
      value: () => true,
      configurable: true,
    })
    vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x')
    vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
    const clickSpy = vi
      .spyOn(HTMLAnchorElement.prototype, 'click')
      .mockImplementation(() => {})
    const method = await saveCapture(new Blob(['abc']), 'z.webm', 'video/webm')
    expect(method).toBe('download')
    expect(clickSpy).toHaveBeenCalledTimes(1)
  })
})
