/**
 * Gravação de clipe (S3) sobre a máquina de estados do contrato CaptureState.
 * - Fonte: canvas.captureStream(30) do visor com efeito.
 * - MIME: MP4 → WebM via isTypeSupported (pickRecorderMime do contrato).
 * - Limite: RECORDING_LIMIT_MS (60 s) com auto-stop.
 * - S5: as tracks cruas do microfone entram no arquivo sem passar pelo
 *   AnalyserNode (som gravado intacto); sem mic, hasAudio=false.
 * - Dependências injetáveis para teste sem navegador.
 */
import type { CaptureState } from '../contracts'
import {
  RECORDING_LIMIT_MS,
  RECORDER_MIME_PRIORITY,
  extensionForMime,
} from '../contracts'
import { buildCaptureFilename } from './filenames'

export interface RecorderDeps {
  createStream: (canvas: HTMLCanvasElement, fps: number) => MediaStream
  RecorderCtor: typeof MediaRecorder
  isTypeSupported: (mime: string) => boolean
}

const FPS = 30

function defaultDeps(): RecorderDeps {
  return {
    createStream: (canvas, fps) => canvas.captureStream(fps),
    RecorderCtor: MediaRecorder,
    isTypeSupported: (mime) => MediaRecorder.isTypeSupported(mime),
  }
}

/** Suporte real do aparelho/navegador (regra 2: esconder se não existir). */
export function recorderSupported(): boolean {
  if (typeof MediaRecorder === 'undefined') return false
  if (typeof HTMLCanvasElement.prototype.captureStream !== 'function') return false
  try {
    return RECORDER_MIME_PRIORITY.some((m) => MediaRecorder.isTypeSupported(m))
  } catch {
    return false
  }
}

/** Metadados do clipe pronto (mesmo shape do estado 'salva' do contrato). */
export interface SavedClip {
  filename: string
  mime: string
  bytes: number
}

export class ClipRecorder {
  private chunks: BlobPart[] = []
  private rec: MediaRecorder | null = null
  private timer = 0
  private mime = ''
  private stopWaiters: (() => void)[] = []
  private _state: CaptureState = { status: 'ociosa' }
  private canvas: HTMLCanvasElement
  private deps: RecorderDeps
  private onState?: (state: CaptureState) => void
  private onSaved?: (blob: Blob, meta: SavedClip) => void
  private audioStream: MediaStream | null
  // S7: a stream do canvas é resource NOSSO. Sem isto, cada clipe deixava uma
  // track de vídeo viva (10 gravações = 10 tracks capturando o canvas).
  private captureStream: MediaStream | null = null

  constructor(
    canvas: HTMLCanvasElement,
    deps?: RecorderDeps,
    onState?: (state: CaptureState) => void,
    onSaved?: (blob: Blob, meta: SavedClip) => void,
    audioStream: MediaStream | null = null,
  ) {
    this.canvas = canvas
    this.deps = deps ?? defaultDeps()
    this.onState = onState
    this.onSaved = onSaved
    this.audioStream = audioStream
  }

  get state(): CaptureState {
    return this._state
  }

  /**
   * Para SÓ as tracks de vídeo que criamos. As de áudio são emprestadas do
   * microfone (S5) ou do analisador do vídeo importado (S6) — pará-las aqui
   * cortaria o som do app. Chamar mais de uma vez é inofensivo.
   */
  private releaseCaptureStream(): void {
    const stream = this.captureStream
    if (!stream) return
    for (const track of stream.getVideoTracks()) track.stop()
    this.captureStream = null
  }

  private set(state: CaptureState): void {
    this._state = state
    this.onState?.(state)
  }

  /**
   * ociosa → preparando → gravando. Retorna false se nenhum formato funcionar.
   * Android real: alguns builds aceitam o MIME na listagem e recusam na
   * construção (ou no start com timeslice) — tentamos cada suportado, com
   * e sem timeslice, antes de declarar erro.
   */
  start(): boolean {
    const s = this._state.status
    if (s === 'gravando' || s === 'preparando' || s === 'finalizando') return false
    const candidates = RECORDER_MIME_PRIORITY.filter((m) => {
      try {
        return this.deps.isTypeSupported(m)
      } catch {
        return false
      }
    })
    if (candidates.length === 0) {
      this.set({ status: 'erro', message: 'Nenhum formato de gravação suportado' })
      return false
    }
    this.set({ status: 'preparando', kind: 'video' })

    let stream: MediaStream
    try {
      stream = this.deps.createStream(this.canvas, FPS)
      this.captureStream = stream
    } catch (err) {
      this.set({
        status: 'erro',
        message: err instanceof Error ? err.message : 'Erro ao capturar o visor',
      })
      return false
    }

    // S5: anexa a track original do microfone — sem processamento, sem eco.
    // A track não é parada aqui: o AnalyserNode continua usando a mesma stream.
    let addedAudio = 0
    for (const track of this.audioStream?.getAudioTracks() ?? []) {
      try {
        stream.addTrack(track)
        addedAudio++
      } catch {
        // stream sem suporte a áudio: o clipe segue só com vídeo
      }
    }

    let lastErr: unknown = null
    for (const mime of candidates) {
      let rec: MediaRecorder
      try {
        rec = new this.deps.RecorderCtor(stream, { mimeType: mime })
      } catch (err) {
        lastErr = err
        continue // próximo formato
      }
      this.chunks = []
      rec.ondataavailable = (e: BlobEvent) => {
        if (e.data.size > 0) this.chunks.push(e.data)
      }
      rec.onerror = () => {
        this.set({ status: 'erro', message: 'Falha no gravador de vídeo' })
        this.releaseCaptureStream()
      }
      rec.onstop = () => {
        const blob = new Blob(this.chunks, { type: this.mime })
        const filename = buildCaptureFilename(extensionForMime(this.mime))
        const meta: SavedClip = { filename, mime: this.mime, bytes: blob.size }
        this.set({ status: 'salva', kind: 'video', ...meta })
        this.rec = null
        this.releaseCaptureStream()
        // o blob fica guardado: o usuário toca no chip para compartilhar/salvar
        // (share e download exigem ativação de toque no Chrome do Android)
        this.onSaved?.(blob, meta)
        const waiters = this.stopWaiters
        this.stopWaiters = []
        for (const resolve of waiters) resolve()
      }
      try {
        rec.start(1000)
      } catch (errWithSlice) {
        lastErr = errWithSlice
        try {
          this.chunks = []
          rec.start()
        } catch (errNoSlice) {
          lastErr = errNoSlice
          continue // próximo formato
        }
      }
      this.mime = mime
      this.rec = rec
      this.timer = window.setTimeout(() => {
        void this.stop()
      }, RECORDING_LIMIT_MS)
      this.set({
        status: 'gravando',
        startedAtMs: Date.now(),
        limitMs: RECORDING_LIMIT_MS,
        hasAudio: addedAudio > 0,
      })
      return true
    }

    this.releaseCaptureStream()
    this.set({
      status: 'erro',
      message:
        lastErr instanceof Error ? lastErr.message : 'Gravador indisponível neste aparelho',
    })
    return false
  }

  /** gravando → finalizando → salva. Resolve quando o blob estiver pronto. */
  stop(): Promise<void> {
    window.clearTimeout(this.timer)
    const rec = this.rec
    if (!rec || rec.state === 'inactive') return Promise.resolve()
    this.set({ status: 'finalizando', kind: 'video' })
    return new Promise<void>((resolve) => {
      this.stopWaiters.push(resolve)
      rec.stop()
    })
  }

  /** Libera timer/recorder/tracks se o componente desmontar no meio. */
  dispose(): void {
    window.clearTimeout(this.timer)
    const rec = this.rec
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop()
      } catch {
        // melhor esforço
      }
    }
    this.rec = null
    this.releaseCaptureStream()
  }
}
