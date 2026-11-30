/**
 * S6 — Importação: o vídeo local entra no mesmo pipeline, mas o arquivo do
 * usuário é só apontado por uma URL de blob. Estes testes provam que nada é
 * lido/copiado/reencodeado e que a URL temporária é liberada.
 */
import { describe, expect, it, vi } from 'vitest'

import { isVideoFile } from '../src/contracts'
import { LocalVideoSource } from '../src/import/localVideo'

class FakeVideo {
  preload = ''
  muted = false
  playsInline = false
  loop = false
  src = ''
  duration = 12.5
  videoWidth = 1920
  videoHeight = 1080
  readyState = 0
  private listeners = new Map<string, Set<() => void>>()

  play = vi.fn(async () => {})
  pause = vi.fn()
  load = vi.fn(() => {})
  removeAttribute = vi.fn((name: string) => {
    if (name === 'src') this.src = ''
  })

  addEventListener(type: string, cb: () => void): void {
    const set = this.listeners.get(type) ?? new Set()
    set.add(cb)
    this.listeners.set(type, set)
  }

  removeEventListener(type: string, cb: () => void): void {
    this.listeners.get(type)?.delete(cb)
  }

  emit(type: string): void {
    for (const cb of this.listeners.get(type) ?? []) cb()
  }
}

function makeFile(overrides: Partial<File> = {}): File {
  const file = {
    type: 'video/mp4',
    name: 'clipe.mp4',
    // Se o app lesse o arquivo, algum destes seria chamado.
    arrayBuffer: vi.fn(),
    stream: vi.fn(),
    slice: vi.fn(),
    text: vi.fn(),
    ...overrides,
  }
  return file as unknown as File
}

function harness() {
  const video = new FakeVideo()
  const createObjectURL = vi.fn(() => 'blob:local')
  const revokeObjectURL = vi.fn()
  const loader = new LocalVideoSource({
    createObjectURL,
    revokeObjectURL,
    createVideo: () => video as unknown as HTMLVideoElement,
  })
  return { video, createObjectURL, revokeObjectURL, loader }
}

describe('isVideoFile', () => {
  it('aceita tipo video e extensões comuns; rejeita imagem', () => {
    expect(isVideoFile(makeFile())).toBe(true)
    expect(isVideoFile(makeFile({ type: '', name: 'cena.MOV' }))).toBe(true)
    expect(isVideoFile(makeFile({ type: 'image/png', name: 'foto.png' }))).toBe(false)
  })
})

describe('LocalVideoSource (S6)', () => {
  it('aponta a URL para o vídeo e devolve metadados sem tocar no arquivo', async () => {
    const { video, createObjectURL, loader } = harness()
    const file = makeFile()
    const pending = loader.load(file)
    video.emit('loadedmetadata')

    const meta = await pending
    expect(createObjectURL).toHaveBeenCalledWith(file)
    expect(video.src).toBe('blob:local')
    expect(video.loop).toBe(true)
    expect(video.muted).toBe(true)
    expect(meta.file).toBe(file)
    expect(meta.url).toBe('blob:local')
    expect(meta.width).toBe(1920)
    expect(meta.height).toBe(1080)
    expect(meta.durationSec).toBe(12.5)
    expect(file.slice).not.toHaveBeenCalled()
    expect(file.arrayBuffer).not.toHaveBeenCalled()
    expect(file.stream).not.toHaveBeenCalled()
  })

  it('não cria URL para arquivo que não é vídeo', async () => {
    const { createObjectURL, loader } = harness()
    await expect(loader.load(makeFile({ type: 'image/png', name: 'foto.png' })))
      .rejects.toThrow('Escolha um arquivo de vídeo.')
    expect(createObjectURL).not.toHaveBeenCalled()
  })

  it('se o navegador não abrir, libera a URL e não guarda a fonte', async () => {
    const { video, revokeObjectURL, loader } = harness()
    const pending = loader.load(makeFile())
    video.emit('error')

    await expect(pending).rejects.toThrow('Não foi possível abrir este vídeo.')
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:local')
    expect(loader.element).toBeNull()
  })

  it('dispose pausa, solta o src e revoga a URL uma vez', async () => {
    const { video, revokeObjectURL, loader } = harness()
    const pending = loader.load(makeFile())
    video.emit('loadedmetadata')
    await pending

    loader.dispose()
    expect(video.pause).toHaveBeenCalledTimes(1)
    expect(video.src).toBe('')
    expect(revokeObjectURL).toHaveBeenCalledTimes(1)
    expect(loader.element).toBeNull()
  })

  it('play reproduz o vídeo carregado com som (muted=false)', async () => {
    const { video, loader } = harness()
    const pending = loader.load(makeFile())
    video.emit('loadedmetadata')
    await pending
    expect(video.muted).toBe(true) // começa mudo só para garantir o autoplay

    await loader.play()
    expect(video.muted).toBe(false)
    expect(video.play).toHaveBeenCalledTimes(1)
  })

  it('autoplay bloqueado com som cai para mudo, sem perder a imagem', async () => {
    const { video, loader } = harness()
    const pending = loader.load(makeFile())
    video.emit('loadedmetadata')
    await pending
    video.play.mockRejectedValueOnce(new Error('NotAllowedError'))

    await loader.play()
    expect(video.muted).toBe(true)
    expect(video.play).toHaveBeenCalledTimes(2)
  })
})
