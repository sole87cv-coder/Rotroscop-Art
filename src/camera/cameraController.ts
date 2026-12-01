/**
 * Controle da câmera fora do React, com a máquina de estados do contrato.
 * Transições inválidas são recusadas (dev error visível, nunca UI muda).
 * Quem cria as tracks é este módulo; quem as libera também.
 * 
 * CELULAR = alvo real do app: usa facingMode ('user'/'environment') para
 * alternar frontal/traseira. Nada de rótulos ou deviceId fixos por aqui.
 *
 * LAPTOP = SÓ teste visual do efeito (não é o produto final). Ordem fixa:
 * - PRINCIPAL: "HD User Facing" (webcam integrada, facing 'user')
 * - SECUNDÁRIA: "EOS Webcam Utility" (Canon via USB, facing 'environment')
 * start() escolhe a principal; switchCamera() alterna principal ↔ secundária
 * por rótulo/deviceId (ou `?cam=`). Esse ramo nunca roda no celular.
 */

import type {
  CameraError,
  CameraFacing,
  CameraPreference,
  CameraState,
} from '../contracts'
import { canTransitionCamera } from '../contracts'

type Listener = (state: CameraState) => void

const PRIMARY_LABEL = 'hd user facing'
const SECONDARY_LABEL = 'eos webcam utility'

type CameraKind = 'front' | 'back'

function isDesktop(): boolean {
  return !/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)
}

function kindForLabel(label: string): CameraKind | null {
  const text = label.toLowerCase()
  if (text.includes(PRIMARY_LABEL)) return 'front'
  if (text.includes(SECONDARY_LABEL)) return 'back'
  return null
}

function facingForKind(kind: CameraKind): CameraFacing {
  return kind === 'front' ? 'user' : 'environment'
}

function mapError(err: unknown): CameraError {
  const name =
    typeof err === 'object' &&
    err !== null &&
    'name' in err &&
    typeof err.name === 'string'
      ? err.name
      : ''
  switch (name) {
    case 'NotAllowedError':
    case 'SecurityError':
      return { code: 'permissao-negada', message: 'Permissão da câmera negada. Toque em ajustar para permitir.' }
    case 'NotFoundError':
    case 'DevicesNotFoundError':
      return { code: 'sem-camera', message: 'Nenhuma câmera encontrada neste aparelho.' }
    case 'NotReadableError':
    case 'TrackStartError':
      return { code: 'camera-ocupada', message: 'A câmera está em uso por outro app. Feche-o e tente de novo.' }
    case 'OverconstrainedError':
      return { code: 'restricao-impossivel', message: 'Essa câmera não suporta o modo pedido.' }
    default:
      return { code: 'camera-ocupada', message: 'A câmera não respondeu. Tente novamente.' }
  }
}

function isCameraBusyError(err: unknown): boolean {
  return (
    typeof err === 'object' &&
    err !== null &&
    'name' in err &&
    (err.name === 'NotReadableError' || err.name === 'TrackStartError')
  )
}

interface KnownCamera {
  deviceId: string
  label: string
  kind: CameraKind
}

export class CameraController {
  private state: CameraState = { status: 'desligada' }
  private stream: MediaStream | null = null
  private listeners = new Set<Listener>()
  private facing: CameraFacing = 'user'
  /** deviceId explícito quando o usuário força uma câmera (via ?cam= ou UI). */
  private deviceId: string | null = null
  /** Câmeras conhecidas do setup do laptop. */
  private knownCameras: KnownCamera[] = []
  /** Se já tentou descobrir as câmeras conhecidas. */
  private discovered = false
  private switching = false

  setPreference(pref: CameraPreference): void {
    if (pref.facing) this.facing = pref.facing
    this.deviceId = pref.deviceId ?? null
  }

  get current(): CameraState {
    return this.state
  }

  /** deviceId da track ativa (null se desligada). */
  currentDeviceId(): string | null {
    const track = this.stream?.getVideoTracks()[0]
    return track ? (track.getSettings().deviceId ?? null) : null
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener)
    listener(this.state)
    return () => this.listeners.delete(listener)
  }

  private setState(next: CameraState): boolean {
    if (!canTransitionCamera(this.state.status, next.status)) {
      console.error(`[camera] transição inválida: ${this.state.status} -> ${next.status}`)
      return false
    }
    this.state = next
    for (const l of this.listeners) l(next)
    return true
  }

  /** Descobre as câmeras do setup. Só marca descoberto após sucesso com labels:
   *  a primeira chamada pode vir antes da permissão (labels ainda vazios). */
  private async discoverKnownCameras(): Promise<void> {
    if (this.discovered) return
    try {
      const devices = await navigator.mediaDevices.enumerateDevices()
      for (const d of devices) {
        if (d.kind !== 'videoinput' || !d.deviceId) continue
        const kind = kindForLabel(d.label)
        if (!kind) continue
        this.rememberCamera(kind, d.deviceId, d.label)
      }
      // Ordem fixa do laptop: principal (front) primeiro, secundária depois.
      this.knownCameras.sort(
        (a, b) => (a.kind === 'front' ? 0 : 1) - (b.kind === 'front' ? 0 : 1),
      )
      if (this.knownCameras.length > 0) this.discovered = true
      console.log(
        '[camera] Câmeras conhecidas:',
        this.knownCameras.map(c => `${c.kind}: ${c.label}`),
      )
    } catch (err) {
      console.warn('[camera] Falha ao descobrir câmeras conhecidas:', err)
    }
  }

  /** Registro centralizado: uma entrada por tipo (principal/secundária). */
  private rememberCamera(
    kind: CameraKind,
    deviceId: string,
    label: string,
  ): void {
    const existing = this.knownCameras.find(c => c.kind === kind)
    if (existing) {
      existing.deviceId = deviceId
      existing.label = label
    } else {
      this.knownCameras.push({ deviceId, label, kind })
    }
  }

  /** Obtém o deviceId da câmera pedida (front/back) se conhecida. */
  private getKnownDeviceId(kind: CameraKind): string | null {
    const cam = this.knownCameras.find(c => c.kind === kind)
    return cam?.deviceId ?? null
  }

  /** Liga a câmera por toque do usuário (exigência de gesture). */
  async start(facing: CameraFacing = 'user', video: HTMLVideoElement): Promise<void> {
    if (this.state.status === 'ativa' || this.state.status === 'pedindo-permissao') return
    this.facing = facing
    if (!navigator.mediaDevices?.getUserMedia) {
      this.setState({ status: 'erro', error: { code: 'sem-camera', message: 'Este navegador não expõe câmera (requer HTTPS).' } })
      return
    }
    this.setState({ status: 'pedindo-permissao' })

    const desktop = isDesktop()
    try {
      // PASSO 1: abre uma stream para obter permissão e liberar os labels.
      // No laptop o pedido inicial é 'user' (principal); o deviceId exato da
      // principal/secundária é aplicado no passo 2, depois de enumerateDevices.
      const permissionFacing: CameraFacing = desktop ? 'user' : facing
      const videoConstraint: MediaTrackConstraints = this.deviceId
        ? { deviceId: { exact: this.deviceId } }
        : { facingMode: permissionFacing }

      const stream = await navigator.mediaDevices.getUserMedia({
        video: videoConstraint,
        audio: false,
      })
      await this.attachStream(video, stream)

      const track = stream.getVideoTracks()[0]
      const actualId = track?.getSettings().deviceId
      const labelKind = kindForLabel(track?.label ?? '')
      if (labelKind && actualId) {
        this.rememberCamera(labelKind, actualId, track?.label ?? labelKind)
      }
      // ?cam= com EOS Webcam Utility: facing vira 'environment' (sem espelho)
      // para que o botão de troca traga a HD User Facing na próxima vez.
      const resolvedFacing = labelKind ? facingForKind(labelKind) : facing
      this.facing = resolvedFacing
      this.setState({
        status: 'ativa',
        facing: resolvedFacing,
        mirroredPreview: resolvedFacing === 'user',
      })

      // PASSO 2: no laptop, troca para o deviceId principal/secundário pedido.
      if (desktop && !this.deviceId) {
        await this.ensureCorrectCamera(video, facing)
      } else if (desktop) {
        // deviceId fixo (?cam=): registra a outra câmera para a próxima troca.
        await this.discoverKnownCameras()
      }
    } catch (err) {
      this.stopTracks()
      this.setState({ status: 'erro', error: mapError(err) })
    }
  }

  /** Após obter permissão, garante a principal (ou a secundária) no laptop. */
  private async ensureCorrectCamera(
    video: HTMLVideoElement,
    facing: CameraFacing,
  ): Promise<void> {
    if (this.state.status !== 'ativa') return

    const kind: CameraKind = facing === 'user' ? 'front' : 'back'
    try {
      await this.discoverKnownCameras()
      const knownId = this.getKnownDeviceId(kind)
      if (!knownId || this.currentDeviceId() === knownId) {
        this.rememberCurrentAs(kind)
        return
      }

      console.log(`[camera] Trocando para ${kind} conhecido: ${knownId}`)
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { deviceId: { exact: knownId } },
        audio: false,
      })
      await this.attachStream(video, stream)
      this.facing = facing
      this.setState({
        status: 'ativa',
        facing,
        mirroredPreview: facing === 'user',
      })
    } catch (err) {
      console.warn('[camera] Falha ao garantir câmera correta:', err)
      // deviceId velho (câmera trocada pelo sistema): mantém a stream atual.
      this.rememberCurrentAs(kind)
    }
  }

  /** Coloca a nova stream no visor antes de parar a anterior. */
  private async attachStream(
    video: HTMLVideoElement,
    stream: MediaStream,
  ): Promise<void> {
    video.srcObject = stream
    video.muted = true
    video.playsInline = true
    try {
      await video.play()
    } catch (err) {
      // S7: neste ponto `this.stream` ainda aponta para a CÂMERA ANTIGA.
      // Sem isto, cada troca que falha no play deixa a nova câmera ligada
      // (10 ciclos = 10 câmeras abertas). Devolve o visor para a que funciona.
      for (const track of stream.getTracks()) track.stop()
      video.srcObject = this.stream
      throw err
    }
    this.stopTracks()
    this.stream = stream
    stream.getVideoTracks()[0]?.addEventListener('ended', () => {
      if (this.stream === stream) this.setState({ status: 'interrompida' })
    })
  }

  /** Tipo da câmera ativa pelo rótulo ou pelo deviceId já conhecido. */
  private currentKind(): CameraKind | null {
    const track = this.stream?.getVideoTracks()[0]
    const labelKind = kindForLabel(track?.label ?? '')
    if (labelKind) return labelKind
    const id = track?.getSettings().deviceId
    return id
      ? (this.knownCameras.find(c => c.deviceId === id)?.kind ?? null)
      : null
  }

  /** Memoriza a stream atual como principal/secundária, sem trocar rótulo. */
  private rememberCurrentAs(kind: CameraKind): void {
    const track = this.stream?.getVideoTracks()[0]
    const id = track?.getSettings().deviceId
    if (!id) return
    const realKind = kindForLabel(track?.label ?? '') ?? this.currentKind()
    if (realKind && realKind !== kind) return
    this.rememberCamera(kind, id, track?.label ?? kind)
  }

  /** Troca principal ↔ secundária no laptop; frontal ↔ traseira no celular. */
  async switchCamera(video: HTMLVideoElement): Promise<void> {
    if (this.state.status !== 'ativa' || this.switching) return
    if (!navigator.mediaDevices?.getUserMedia) return

    this.switching = true
    const desktop = isDesktop()
    try {
      await this.discoverKnownCameras()
      // No laptop a troca é pelos deviceIds conhecidos, não por facingMode:
      // assim a EOS Webcam Utility não volta a ser escolhida como "front".
      const currentKind = desktop
        ? (this.currentKind() ?? (this.facing === 'user' ? 'front' : 'back'))
        : this.facing === 'user'
          ? 'front'
          : 'back'
      const nextKind: CameraKind = currentKind === 'front' ? 'back' : 'front'
      const nextFacing = facingForKind(nextKind)
      const knownId = desktop ? this.getKnownDeviceId(nextKind) : null
      const videoConstraint: MediaTrackConstraints = knownId
        ? { deviceId: { exact: knownId } }
        : { facingMode: nextFacing }

      let stream: MediaStream
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: videoConstraint,
          audio: false,
        })
      } catch (err) {
        if (!isCameraBusyError(err)) throw err

        // Alguns celulares não iniciam a câmera traseira enquanto a frontal
        // ainda está aberta. Libera a track atual e tenta a câmera solicitada
        // novamente; se falhar, tenta restaurar a câmera anterior.
        const previousFacing = this.facing
        this.stopTracks()
        video.srcObject = null
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: videoConstraint,
            audio: false,
          })
        } catch (retryError) {
          try {
            const restored = await navigator.mediaDevices.getUserMedia({
              video: { facingMode: previousFacing },
              audio: false,
            })
            await this.attachStream(video, restored)
            this.setState({
              status: 'ativa',
              facing: previousFacing,
              mirroredPreview: previousFacing === 'user',
            })
          } catch (restoreError) {
            this.stopTracks()
            video.srcObject = null
            this.setState({ status: 'erro', error: mapError(restoreError) })
          }
          console.warn('[camera] Falha ao trocar após liberar câmera:', retryError)
          return
        }
      }
      await this.attachStream(video, stream)

      const track = stream.getVideoTracks()[0]
      const actualId = track?.getSettings().deviceId
      const realKind = kindForLabel(track?.label ?? '') ?? nextKind
      if (actualId) {
        this.rememberCamera(realKind, actualId, track?.label ?? realKind)
      }
      const resolvedFacing = facingForKind(realKind)
      this.facing = resolvedFacing
      this.setState({
        status: 'ativa',
        facing: resolvedFacing,
        mirroredPreview: resolvedFacing === 'user',
      })
    } catch (err) {
      // Falhou: mantém a câmera original funcionando
      console.warn('[camera] Falha ao trocar câmera:', err)
      if (!this.stream) {
        this.setState({ status: 'erro', error: mapError(err) })
      }
    } finally {
      this.switching = false
    }
  }

  stop(): void {
    this.stopTracks()
    if (this.state.status !== 'desligada') this.setState({ status: 'desligada' })
  }

  /** Recupera de erro/interrompida tentando de novo. */
  async retry(video: HTMLVideoElement): Promise<void> {
    if (this.state.status === 'erro' || this.state.status === 'interrompida') {
      this.stopTracks()
      this.setState({ status: 'desligada' })
      await this.start(this.facing, video)
    }
  }

  private stopTracks(): void {
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop()
      }
      this.stream = null
    }
  }
}