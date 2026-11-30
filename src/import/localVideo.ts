/**
 * Fonte de vídeo local (S6). Só aponta o <video> para uma URL de blob;
 * o arquivo do usuário não é lido em memória, copiado, reencodeado nem
 * sobrescrito. Dependências injetáveis para teste sem navegador real.
 */

import type { ImportedVideoMeta } from '../contracts'
import { isVideoFile } from '../contracts'

export interface LocalVideoDeps {
  createObjectURL: (blob: Blob) => string
  revokeObjectURL: (url: string) => void
  createVideo: () => HTMLVideoElement
}

function defaultDeps(): LocalVideoDeps {
  return {
    createObjectURL: (blob) => URL.createObjectURL(blob),
    revokeObjectURL: (url) => URL.revokeObjectURL(url),
    createVideo: () => document.createElement('video'),
  }
}

export class LocalVideoSource {
  private video: HTMLVideoElement | null = null
  private url: string | null = null
  private deps: LocalVideoDeps

  constructor(deps?: Partial<LocalVideoDeps>) {
    this.deps = { ...defaultDeps(), ...deps }
  }

  get element(): HTMLVideoElement | null {
    return this.video
  }

  /** Abre o arquivo escolhido e espera os metadados (dimensão/duração). */
  async load(file: File): Promise<ImportedVideoMeta> {
    this.dispose()
    if (!isVideoFile(file)) {
      throw new Error('Escolha um arquivo de vídeo.')
    }

    const url = this.deps.createObjectURL(file)
    const video = this.deps.createVideo()
    video.preload = 'auto'
    video.muted = true
    video.playsInline = true
    video.loop = true
    video.src = url

    try {
      await new Promise<void>((resolve, reject) => {
        const done = (): void => {
          video.removeEventListener('loadedmetadata', done)
          video.removeEventListener('error', fail)
          resolve()
        }
        const fail = (): void => {
          video.removeEventListener('loadedmetadata', done)
          video.removeEventListener('error', fail)
          reject(new Error('Não foi possível abrir este vídeo.'))
        }
        video.addEventListener('loadedmetadata', done)
        video.addEventListener('error', fail)
        video.load()
      })
    } catch (err) {
      this.deps.revokeObjectURL(url)
      video.removeAttribute('src')
      video.load()
      throw err
    }

    this.video = video
    this.url = url
    return {
      file,
      url,
      name: file.name,
      durationSec: Number.isFinite(video.duration) ? video.duration : 0,
      width: video.videoWidth,
      height: video.videoHeight,
    }
  }

  async play(): Promise<void> {
    if (!this.video) return
    try {
      // S6: o som do arquivo precisa tocar E alimentar o efeito. Com
      // muted=true o Web Audio recebe silêncio, então ligamos o som antes
      // de dar o play (a escolha do arquivo é um gesto do usuário).
      this.video.muted = false
      await this.video.play()
    } catch {
      // Autoplay com som bloqueado: ao menos a imagem roda. Sem som, sem
      // reação — o painel ?diag=1 mostrará rms=0 para este caso.
      this.video.muted = true
      try {
        await this.video.play()
      } catch {
        // nada mais a fazer: o vídeo fica pronto para um novo toque
      }
    }
  }

  pause(): void {
    this.video?.pause()
  }

  /** Libera só a URL temporária. O File original permanece intacto. */
  dispose(): void {
    if (this.video) {
      this.video.pause()
      this.video.removeAttribute('src')
      this.video.load()
      this.video = null
    }
    if (this.url) {
      this.deps.revokeObjectURL(this.url)
      this.url = null
    }
  }
}
