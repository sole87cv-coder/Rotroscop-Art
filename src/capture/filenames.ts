/**
 * Nomes de arquivo de captura: `rotroscop-AAAAMMDD-HHMMSS.<ext>`.
 * Extensão vem SEMPRE do formato realmente escolhido (contrato de captura).
 */

export type CaptureExt = 'png' | 'mp4' | 'webm'

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

export function buildCaptureFilename(ext: CaptureExt, date = new Date()): string {
  const dia = `${date.getFullYear()}${pad(date.getMonth() + 1)}${pad(date.getDate())}`
  const hora = `${pad(date.getHours())}${pad(date.getMinutes())}${pad(date.getSeconds())}`
  return `rotroscop-${dia}-${hora}.${ext}`
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`
  if (bytes < 1_048_576) return `${(bytes / 1024).toFixed(0)} KB`
  return `${(bytes / 1_048_576).toFixed(1)} MB`
}
