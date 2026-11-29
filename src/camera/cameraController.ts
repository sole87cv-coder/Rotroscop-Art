/**
 * Controle da câmera fora do React, com a máquina de estados do contrato.
 * Transições inválidas são recusadas (dev error visível, nunca UI muda).
 * Quem cria as tracks é este módulo; quem as libera também.
 * 
 * Setup do laptop:
 * - Frontal (user): "HD User Facing" (webcam integrada)
 * - Traseira (environment): "EOS Webcam Utility" (Canon via USB)
 * switchCamera() alterna entre esses dois deviceIds específicos.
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

interface KnownCamera {
  deviceId: string
  label: string
  kind: 'front' | 'back'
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

  /** Descobre as câmeras do setup: HD User Facing (front) e EOS Webcam Utility (back). */
  private async discoverKnownCameras(): Promise<void> {
    if (this.discovered) return
    this.discovered = true
    try {
      const devices = await navigator.mediaDevices.enumerateDevices()
      const videoDevices = devices.filter((d) => d.kind === 'videoinput')
      
      for (const d of videoDevices) {
        const label = d.label.toLowerCase()
        if (label.includes('hd user facing')) {
          this.knownCameras.push({ deviceId: d.deviceId, label: d.label, kind: 'front' })
        } else if (label.includes('eos webcam utility')) {
          this.knownCameras.push({ deviceId: d.deviceId, label: d.label, kind: 'back' })
        }
      }
      console.log('[camera] Câmeras conhecidas:', this.knownCameras.map(c => `${c.kind}: ${c.label}`))
    } catch (err) {
      console.warn('[camera] Falha ao descobrir câmeras conhecidas:', err)
    }
  }

  /** Obtém o deviceId da câmera pedida (front/back) se conhecida. */
  private getKnownDeviceId(kind: 'front' | 'back'): string | null {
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

    const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)
    
    try {
      // Descobre câmeras conhecidas (labels podem estar vazios na primeira vez)
      await this.discoverKnownCameras()

      let videoConstraint: MediaTrackConstraints
      
      if (this.deviceId) {
        // Device ID explícito (escolha do usuário via ?cam= ou UI)
        videoConstraint = { deviceId: { exact: this.deviceId } }
      } else if (!isMobile) {
        // Desktop: usa deviceId conhecido se disponível, senão facingMode
        const kind = facing === 'user' ? 'front' : 'back'
        const knownId = this.getKnownDeviceId(kind)
        if (knownId) {
          videoConstraint = { deviceId: { exact: knownId } }
        } else {
          videoConstraint = { facingMode: facing }
        }
      } else {
        // Mobile: usa facingMode diretamente
        videoConstraint = { facingMode: facing }
      }
      
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: videoConstraint,
        audio: false,
      })
      video.srcObject = this.stream
      video.muted = true
      video.playsInline = true
      await video.play()
      
      const track = this.stream.getVideoTracks()[0]
      track?.addEventListener('ended', () => {
        this.setState({ status: 'interrompida' })
      })
      
      // Se usou facingMode e é desktop, memoriza o deviceId real para trocas futuras
      if (!this.deviceId && !isMobile) {
        const actualDeviceId = track?.getSettings().deviceId
        if (actualDeviceId) {
          const kind = facing === 'user' ? 'front' : 'back'
          // Atualiza ou adiciona na lista conhecida
          const existing = this.knownCameras.find(c => c.kind === kind)
          if (existing) {
            existing.deviceId = actualDeviceId
          } else {
            this.knownCameras.push({ deviceId: actualDeviceId, label: track.label || kind, kind })
          }
        }
      }
      
      this.setState({
        status: 'ativa',
        facing,
        mirroredPreview: facing === 'user',
      })
    } catch (err) {
      this.stopTracks()
      this.setState({ status: 'erro', error: mapError(err) })
    }
  }

  /** Troca entre HD User Facing (front) e EOS Webcam Utility (back). */
  async switchCamera(video: HTMLVideoElement): Promise<void> {
    if (this.state.status !== 'ativa') return
    
    const isMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent)
    const nextFacing: CameraFacing = this.facing === 'user' ? 'environment' : 'user'
    const nextKind = nextFacing === 'user' ? 'front' : 'back'
    
    if (!navigator.mediaDevices?.getUserMedia) return
    
    try {
      // Garante que conhece as câmeras
      await this.discoverKnownCameras()
      
      // Tenta usar deviceId conhecido da câmera alvo
      let videoConstraint: MediaTrackConstraints
      const knownId = this.getKnownDeviceId(nextKind)
      
      if (knownId) {
        videoConstraint = { deviceId: { exact: knownId } }
      } else if (!isMobile) {
        // Fallback: facingMode (pode pegar a errada, mas tenta)
        videoConstraint = { facingMode: nextFacing }
      } else {
        videoConstraint = { facingMode: nextFacing }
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
      
      // Memoriza deviceId real para próximas trocas
      const actualDeviceId = track?.getSettings().deviceId
      if (actualDeviceId && !this.deviceId) {
        const existing = this.knownCameras.find(c => c.kind === nextKind)
        if (existing) {
          existing.deviceId = actualDeviceId
        } else {
          this.knownCameras.push({ deviceId: actualDeviceId, label: track.label || nextKind, kind: nextKind })
        }
      }
      
      this.facing = nextFacing
      this.setState({
        status: 'ativa',
        facing: nextFacing,
        mirroredPreview: nextFacing === 'user',
      })
    } catch (err) {
      // Falhou: mantém a câmera original funcionando
      console.warn('[camera] Falha ao trocar câmera:', err)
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