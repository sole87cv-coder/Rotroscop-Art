/**
 * Controle da câmera fora do React, com a máquina de estados do contrato.
 * Transições inválidas são recusadas (dev error visível, nunca UI muda).
 * Quem cria as tracks é este módulo; quem as libera também.
 */

import type { CameraError, CameraFacing, CameraState } from '../contracts'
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
  private facing: CameraFacing = 'environment'

  get current(): CameraState {
    return this.state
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
  async start(facing: CameraFacing = 'environment', video: HTMLVideoElement): Promise<void> {
    if (this.state.status === 'ativa' || this.state.status === 'pedindo-permissao') return
    this.facing = facing
    if (!navigator.mediaDevices?.getUserMedia) {
      this.setState({ status: 'erro', error: { code: 'sem-camera', message: 'Este navegador não expõe câmera (requer HTTPS).' } })
      return
    }
    this.setState({ status: 'pedindo-permissao' })
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: facing },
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
    } catch (err) {
      this.stopTracks()
      this.setState({ status: 'erro', error: mapError(err) })
    }
  }

  /** Troca frontal/traseira mantendo o contrato ativa→ativa. */
  async switchCamera(video: HTMLVideoElement): Promise<void> {
    if (this.state.status !== 'ativa') return
    const next: CameraFacing = this.facing === 'user' ? 'environment' : 'user'
    this.stopTracks()
    await this.start(next, video)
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
