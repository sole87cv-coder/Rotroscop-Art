/**
 * Gravação de clipe (S3) sobre a máquina de estados do contrato CaptureState.
 * - Fonte: canvas.captureStream(30) do visor com efeito.
 * - MIME: MP4 → WebM via isTypeSupported (pickRecorderMime do contrato).
 * - Limite: RECORDING_LIMIT_MS (60 s) com auto-stop.
 * - Sem microfone no S3 (áudio é S5): hasAudio=false declarado no estado.
 * - Dependências injetáveis para teste sem navegador.
 */
import type { CaptureState } from '../contracts'
import {
  RECORDING_LIMIT_MS,
  extensionForMime,
  pickRecorderMime,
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
    return pickRecorderMime((m) => MediaRecorder.isTypeSupported(m)) !== null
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

  constructor(
    canvas: HTMLCanvasElement,
    deps?: RecorderDeps,
    onState?: (state: CaptureState) => void,
    onSaved?: (blob: Blob, meta: SavedClip) => void,
  ) {
    this.canvas = canvas
    this.deps = deps ?? defaultDeps()
    this.onState = onState
    this.onSaved = onSaved
  }

  get state(): CaptureState {
    return this._state
  }

  private set(state: CaptureState): void {
    this._state = state
    this.onState?.(state)
  }

  /** ociosa → preparando → gravando. Retorna false se não houver formato. */
  start(): boolean {
    const s = this._state.status
    if (s === 'gravando' || s === 'preparando' || s === 'finalizando') return false
    const mime = pickRecorderMime(this.deps.isTypeSupported)
    if (!mime) {
      this.set({ status: 'erro', message: 'Nenhum formato de gravação suportado' })
      return false
    }
    this.mime = mime
    this.set({ status: 'preparando', kind: 'video' })
    try {
      const stream = this.deps.createStream(this.canvas, FPS)
      const rec = new this.deps.RecorderCtor(stream, { mimeType: mime })
      this.chunks = []
      rec.ondataavailable = (e: BlobEvent) => {
        if (e.data.size > 0) this.chunks.push(e.data)
      }
      rec.onerror = () => {
        this.set({ status: 'erro', message: 'Falha no gravador de vídeo' })
      }
      rec.onstop = () => {
        const blob = new Blob(this.chunks, { type: this.mime })
        const filename = buildCaptureFilename(extensionForMime(this.mime))
        const meta: SavedClip = { filename, mime: this.mime, bytes: blob.size }
        this.set({ status: 'salva', kind: 'video', ...meta })
        this.rec = null
        // o blob tem destino: share/download (inclusive no auto-stop dos 60 s)
        this.onSaved?.(blob, meta)
        const waiters = this.stopWaiters
        this.stopWaiters = []
        for (const resolve of waiters) resolve()
      }
      rec.start(1000)
      this.rec = rec
      this.timer = window.setTimeout(() => {
        void this.stop()
      }, RECORDING_LIMIT_MS)
      this.set({
        status: 'gravando',
        startedAtMs: Date.now(),
        limitMs: RECORDING_LIMIT_MS,
        hasAudio: false,
      })
      return true
    } catch (err) {
      this.set({
        status: 'erro',
        message: err instanceof Error ? err.message : 'Erro ao iniciar gravação',
      })
      return false
    }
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

  /** Libera timer/recorder se o componente desmontar no meio. */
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
  }
}
