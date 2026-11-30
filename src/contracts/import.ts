/**
 * Contrato da importação (S6): o arquivo escolhido é só LIDO.
 * Nunca reencodeado, nunca sobrescrito, nunca enviado para a rede.
 * A URL de blob é temporária e revogada quando a fonte é trocada.
 */

export type ImportStatus = 'vazio' | 'carregando' | 'pronto' | 'erro'

export interface ImportedVideoMeta {
  /** O File original, intacto — o app não escreve nele. */
  file: File
  /** URL temporária (URL.createObjectURL), revogada ao sair. */
  url: string
  name: string
  durationSec: number
  width: number
  height: number
}

export type ImportState =
  | { status: 'vazio' }
  | { status: 'carregando'; name: string }
  | { status: 'pronto'; meta: ImportedVideoMeta }
  | { status: 'erro'; message: string }

export const VIDEO_ACCEPT = 'video/*'

/** No Android, às vezes o `type` vem vazio — a extensão também conta. */
export function isVideoFile(file: Pick<File, 'type' | 'name'>): boolean {
  if (file.type.startsWith('video/')) return true
  return /\.(mp4|webm|mov|m4v|3gp|ogv)$/i.test(file.name)
}
