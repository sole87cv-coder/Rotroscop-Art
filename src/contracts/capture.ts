/**
 * Contrato de captura (vídeo, foto, salvamento).
 * Regras: canvas de saída não muda de tamanho durante gravação;
 * limite de 60 s [proposta]; formato escolhido por isTypeSupported.
 */

export type CaptureKind = 'video' | 'photo'

export type CaptureStatus =
  | 'ociosa'
  | 'preparando'
  | 'gravando'
  | 'finalizando'
  | 'salva'
  | 'erro'

export type CaptureState =
  | { status: 'ociosa' }
  | { status: 'preparando'; kind: CaptureKind }
  | {
      status: 'gravando'
      startedAtMs: number
      limitMs: number
      /** false quando microfone negado: grava sem som e avisa. */
      hasAudio: boolean
    }
  | { status: 'finalizando'; kind: CaptureKind }
  | {
      status: 'salva'
      kind: CaptureKind
      filename: string
      mime: string
      bytes: number
    }
  | { status: 'erro'; message: string }

/** [proposta] aprovado no plano: 60 s por clipe. */
export const RECORDING_LIMIT_MS = 60_000

/**
 * Ordem de escolha de MIME do MediaRecorder: MP4 primeiro, depois WebM.
 * A extensão do arquivo vem do formato realmente escolhido.
 */
export const RECORDER_MIME_PRIORITY: readonly string[] = [
  'video/mp4;codecs=avc1.42E01E',
  'video/mp4',
  'video/webm;codecs=vp9',
  'video/webm',
]

export function extensionForMime(mime: string): 'mp4' | 'webm' {
  return mime.startsWith('video/mp4') ? 'mp4' : 'webm'
}

/**
 * Escolhe o primeiro MIME suportado. `isSupported` é injetado para permitir
 * teste sem navegador (inversão de dependência simples).
 */
export function pickRecorderMime(
  isSupported: (mime: string) => boolean,
): string | null {
  for (const mime of RECORDER_MIME_PRIORITY) {
    if (isSupported(mime)) return mime
  }
  return null
}
