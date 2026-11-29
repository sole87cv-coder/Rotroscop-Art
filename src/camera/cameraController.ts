/**
 * Controle da câmera fora do React, com a máquina de estados do contrato.
 * Transições inválidas são recusadas (dev error visível, nunca UI muda).
 * Quem cria as tracks é este módulo; quem as libera também.
 */

import type {
  CameraError,
  CameraFacing,
  CameraPreference,
  CameraState,
} from '../contracts'
import { canTransitionCamera } from '../contracts'

type Listener = (state: CameraState) => void

function mapError(err: unknown): CameraError {
  const name = err instanceof DOMException ? err.name : ''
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

export class CameraController {
  private state: CameraState = { status: 'desligada' }
  private stream: MediaStream | null = null
  private listeners = new Set<Listener>()
  private facing: CameraFacing = 'user'
  /** deviceId exato quando o usuário escolhe uma câmera específica (S2 UI). */
  private deviceId: string | null = null

  setPreference(pref: CameraPreference): void {
    if (pref.facing) this.facing = pref.facing
    this.deviceId = pref.deviceId ?? null
  }

  get current(): CameraState {
    return this.state
  }

  /** deviceId da track ativa (null se desligada). Serve para não reiniciar
   *  a câmera quando ela já é a escolhida. */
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

  /** Liga a câmera por toque do usuário (exigência de gesture). */
  async start(facing: CameraFacing = 'user', video: HTMLVideoElement): Promise<void> {
    if (this.state.status === 'ativa' || this.state.status === 'pedindo-permissao') return
    this.facing = facing
    if (!navigator.mediaDevices?.getUserMedia) {
      this.setState({ status: 'erro', error: { code: 'sem-camera', message: 'Este navegador não expõe câmera (requer HTTPS).' } })
      return
    }
    this.setState({ status: 'pedindo-permissao' })
    
    const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)
    
    try {
      // Com deviceId exato (escolha do usuário / desktop), ele manda; senão,
      // facingMode. Assim o laptop usa a webcam HD em vez de câmera virtual.
      let videoConstraint: MediaTrackConstraints
      
      if (this.deviceId) {
        // Device ID explícito (escolha do usuário via ?cam= ou UI)
        videoConstraint = { deviceId: { exact: this.deviceId } }
      } else if (facing === 'user') {
        // Desktop: primeiro usa facingMode para obter permissão,
        // depois troca para deviceId exato do "HD User Facing" quando labels estiverem disponíveis
        // Mobile: usa facingMode 'user' (frontal)
        videoConstraint = { facingMode: 'user' }
      } else {
        videoConstraint = { facingMode: facing }
      }
      
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: videoConstraint,
        // Áudio NÃO é pedido aqui: microfone só quando Escuta sair de 0 (S5).
        audio: false,
      })
      video.srcObject = this.stream
      video.muted = true
      video.playsInline = true
      await video.play()
      const track = this.stream.getVideoTracks()[0]
      track?.addEventListener('ended', () => {
        // Câmera interrompida pelo sistema (ex.: chamada).
        this.setState({ status: 'interrompida' })
      })
      this.setState({
        status: 'ativa',
        facing,
        mirroredPreview: facing === 'user',
      })
      
      // Desktop: após obter permissão, labels ficam disponíveis.
      // Tenta trocar para "HD User Facing" exato se não for já essa câmera.
      if (!isMobile && facing === 'user' && !this.deviceId) {
        this.ensureHDUserFacing(video)
      }
    } catch (err) {
      this.stopTracks()
      this.setState({ status: 'erro', error: mapError(err) })
    }
  }

  /** Garante que a câmera ativa seja "HD User Facing" no desktop.
   *  Chama após start() quando labels já estão disponíveis. */
  private async ensureHDUserFacing(video: HTMLVideoElement): Promise<void> {
    if (this.state.status !== 'ativa' || this.facing !== 'user') return
    try {
      const devices = await navigator.mediaDevices.enumerateDevices()
      const hdUserFacing = devices.find(
        (d) => d.kind === 'videoinput' && d.label.toLowerCase().includes('hd user facing')
      )
      if (!hdUserFacing?.deviceId) return
      
      const currentDeviceId = this.currentDeviceId()
      if (currentDeviceId === hdUserFacing.deviceId) return // já é a certa
      
      // Troca para HD User Facing exato
      const newStream = await navigator.mediaDevices.getUserMedia({
        video: { deviceId: { exact: hdUserFacing.deviceId } },
        audio: false,
      })
      video.srcObject = newStream
      video.muted = true
      video.playsInline = true
      await video.play()
      
      this.stopTracks()
      this.stream = newStream
      this.deviceId = hdUserFacing.deviceId // memoriza para não trocar de novo
      
      const newTrack = newStream.getVideoTracks()[0]
      newTrack?.addEventListener('ended', () => {
        this.setState({ status: 'interrompida' })
      })
    } catch (err) {
      console.warn('[camera] Falha ao garantir HD User Facing:', err)
      // Mantém a câmera atual funcionando
    }
  }

  /** Troca frontal/traseira mantendo o contrato ativa→ativa. */
  async switchCamera(video: HTMLVideoElement): Promise<void> {
    if (this.state.status !== 'ativa') return
    const next: CameraFacing = this.facing === 'user' ? 'environment' : 'user'
    const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)
    
    // Pega a nova stream ANTES de parar a antiga (evita ficar sem câmera no mobile)
    if (!navigator.mediaDevices?.getUserMedia) return
    try {
      let videoConstraint: MediaTrackConstraints
      
      if (next === 'user' && !isMobile && !this.deviceId) {
        // Desktop trocando para frontal: usa facingMode primeiro
        videoConstraint = { facingMode: 'user' }
      } else if (this.deviceId) {
        videoConstraint = { deviceId: { exact: this.deviceId } }
      } else {
        videoConstraint = { facingMode: next }
      }
      
      const newStream = await navigator.mediaDevices.getUserMedia({
        video: videoConstraint,
        audio: false,
      })
      // Sucesso: troca a stream no video element
      video.srcObject = newStream
      video.muted = true
      video.playsInline = true
      await video.play()
      
      // Para a stream antiga DEPOIS da nova estar rodando
      this.stopTracks()
      this.stream = newStream
      
      const track = newStream.getVideoTracks()[0]
      track?.addEventListener('ended', () => {
        this.setState({ status: 'interrompida' })
      })
      
      this.facing = next
      this.setState({
        status: 'ativa',
        facing: next,
        mirroredPreview: next === 'user',
      })
      
      // Desktop: se trocou para frontal, garante HD User Facing
      if (!isMobile && next === 'user' && !this.deviceId) {
        this.ensureHDUserFacing(video)
      }
    } catch (err) {
      // Falhou: mantém a câmera original funcionando
      console.warn('[camera] Falha ao trocar câmera:', err)
      // Não muda o estado - continua com a câmera atual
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
