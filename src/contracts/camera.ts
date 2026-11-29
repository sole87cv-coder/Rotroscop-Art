/**
 * Contrato da câmera: estados explícitos, transições inválidas impedidas.
 * Motivos de erro exigidos pelo prompt mestre (regra: tratar com mensagem e ação).
 */

export type CameraFacing = 'user' | 'environment'

/**
 * Preferência de câmera: facingMode padrão OU deviceId exato (permite fixar
 * a webcam HD do laptop em desktop, evitando câmeras virtuais como EOS
 * Webcam Utility / NDI / OBS). Sem deviceId, comportamento antigo.
 */
export interface CameraPreference {
  facing?: CameraFacing
  deviceId?: string
}

export type CameraErrorCode =
  | 'permissao-negada'
  | 'sem-camera'
  | 'camera-ocupada'
  | 'restricao-impossivel'
  | 'interrompida'

export interface CameraError {
  code: CameraErrorCode
  /** Mensagem simples em pt-BR exibida ao usuário. */
  message: string
}

export type CameraStatus =
  | 'desligada'
  | 'pedindo-permissao'
  | 'ativa'
  | 'interrompida'
  | 'erro'

export type CameraState =
  | { status: 'desligada' }
  | { status: 'pedindo-permissao' }
  | {
      status: 'ativa'
      facing: CameraFacing
      /** Só a pré-visualização espelha; o arquivo sai sem espelho. */
      mirroredPreview: boolean
    }
  | { status: 'interrompida' }
  | { status: 'erro'; error: CameraError }

/**
 * Mapa de transições permitidas. ativa→ativa cobre a troca de câmera.
 * Qualquer par fora deste mapa é transição inválida (impedida por teste).
 */
export const CAMERA_TRANSITIONS: Record<
  CameraStatus,
  readonly CameraStatus[]
> = {
  desligada: ['pedindo-permissao'],
  'pedindo-permissao': ['ativa', 'erro', 'desligada'],
  ativa: ['ativa', 'interrompida', 'erro', 'desligada'],
  interrompida: ['ativa', 'erro', 'desligada'],
  erro: ['pedindo-permissao', 'desligada'],
}

export function canTransitionCamera(
  from: CameraStatus,
  to: CameraStatus,
): boolean {
  return CAMERA_TRANSITIONS[from].includes(to)
}
