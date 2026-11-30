/**
 * S6 na tela: o vídeo importado ocupa o palco (sem botões da tela inicial
 * por cima) e o botão de sair devolve o app ao estado anterior.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { LoopOptions } from '../src/effect/loop'

const stopLoop = vi.fn()
const getUserMedia = vi.fn(async (constraints: MediaStreamConstraints) => {
  if (constraints.audio) {
    return {
      getAudioTracks: () => [{ readyState: 'live' }],
      getTracks: () => [],
    } as unknown as MediaStream
  }
  return { getTracks: () => [] } as unknown as MediaStream
})
const sources: Array<{
  element: HTMLVideoElement
  dispose: ReturnType<typeof vi.fn>
  play: ReturnType<typeof vi.fn>
}> = []
let mockLoopOptions: LoopOptions | null = null

vi.mock('../src/camera/cameraController', () => ({
  CameraController: class {
    current = { status: 'desligada' }
    subscribe = vi.fn((cb: (s: unknown) => void) => {
      cb(this.current)
      return () => {}
    })
    start = vi.fn(async () => {})
    stop = vi.fn()
    switchCamera = vi.fn(async () => {})
    retry = vi.fn(async () => {})
    currentDeviceId = vi.fn(() => null)
    setPreference = vi.fn()
  },
}))

vi.mock('../src/effect/pipeline', () => ({
  EffectPipeline: class {
    dispose(): void {}
  },
  WebGLNotSupportedError: class extends Error {},
}))

vi.mock('../src/effect/loop', () => ({
  startRenderLoop: vi.fn((opts: LoopOptions) => {
    mockLoopOptions = opts
    return {
      stop: stopLoop,
      setRecordingLock: vi.fn(),
      requestPhoto: vi.fn(async () => null),
    }
  }),
}))

vi.mock('../src/capture/recorder', () => ({
  recorderSupported: () => false,
  ClipRecorder: class {},
}))

vi.mock('../src/import/localVideo', () => ({
  LocalVideoSource: class {
    element = { readyState: 4 } as unknown as HTMLVideoElement
    dispose = vi.fn()
    play = vi.fn(async () => {})
    pause = vi.fn()
    load = vi.fn(async (file: File) => ({
      file,
      url: 'blob:teste',
      name: file.name,
      durationSec: 3,
      width: 640,
      height: 480,
    }))

    constructor() {
      sources.push(this)
    }
  },
}))

import CameraStage from '../src/components/CameraStage'

beforeEach(() => {
  sources.length = 0
  mockLoopOptions = null
  stopLoop.mockClear()
  getUserMedia.mockClear()
  window.history.replaceState({}, '', '/?demo=1')
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: {
      getUserMedia,
      enumerateDevices: vi.fn(async () => []),
    },
  })
  vi.stubGlobal('AudioContext', class {})
})

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('S6 na interface', () => {
  it('importa, esconde a tela inicial e sai voltando ao estado anterior', async () => {
    render(<CameraStage />)
    expect(screen.getByRole('button', { name: 'Abrir Lienzo' })).toBeTruthy()

    const input = document.querySelector('input[type="file"]') as HTMLInputElement
    expect(input.getAttribute('accept')).toBe('video/*')
    fireEvent.change(input, {
      target: { files: [new File(['x'], 'clipe.mp4', { type: 'video/mp4' })] },
    })

    await waitFor(() => {
      expect(screen.queryByRole('button', { name: 'Abrir Lienzo' })).toBeNull()
    })
    expect(screen.queryByText('demo')).toBeNull()
    expect(sources).toHaveLength(1)
    expect(sources[0]!.play).toHaveBeenCalledTimes(1)
    // A importação não pede mic: quem alimenta o efeito é o som do vídeo.
    expect(getUserMedia).not.toHaveBeenCalled()
    expect(mockLoopOptions?.getAudioVideo?.()).toBe(sources[0]!.element)
    // Escuta sobe no vídeo importado: com 0 a imagem ficaria parada.
    expect(mockLoopOptions?.getListenLevel?.()).toBe(100)
    expect(stopLoop).not.toHaveBeenCalled()
    // S8: o vídeo importado cabe inteiro na tela, sem cortar as bordas.
    expect((document.querySelector('canvas') as HTMLCanvasElement).style.objectFit).toBe('contain')

    fireEvent.click(screen.getByRole('button', { name: 'Sair do vídeo importado' }))
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Abrir Lienzo' })).toBeTruthy()
    })
    expect(sources[0]!.dispose).toHaveBeenCalledTimes(1)
    expect(mockLoopOptions?.getAudioVideo?.()).toBeNull()
    // Saiu do vídeo: Escuta volta ao que o usuário tinha (0) — visual aprovado.
    expect(mockLoopOptions?.getListenLevel?.()).toBe(0)
    expect((document.querySelector('canvas') as HTMLCanvasElement).style.objectFit).toBe('')
    expect(stopLoop).toHaveBeenCalledTimes(1)
  })

  it('devolve o Escuta que o usuário tinha antes de importar', async () => {
    render(<CameraStage />)
    fireEvent.click(screen.getByRole('button', { name: 'Abrir Lienzo' }))
    fireEvent.click(screen.getByRole('button', { name: 'Controles' }))
    const slider = screen.getByRole('slider', { name: 'Escuta' })
    // ParamSlider reage a setas do teclado (não é input type=range).
    fireEvent.keyDown(slider, { key: 'ArrowRight' })
    expect(mockLoopOptions?.getListenLevel?.()).toBe(1)

    // A tela inicial agora some quando o efeito roda: sair primeiro.
    fireEvent.click(screen.getByRole('button', { name: 'Sair do efeito' }))
    const input = document.querySelector('input[type="file"]') as HTMLInputElement
    fireEvent.change(input, {
      target: { files: [new File(['x'], 'clipe.mp4', { type: 'video/mp4' })] },
    })
    await waitFor(() => expect(mockLoopOptions?.getListenLevel?.()).toBe(100))

    fireEvent.click(screen.getByRole('button', { name: 'Sair do vídeo importado' }))
    await waitFor(() => expect(mockLoopOptions?.getListenLevel?.()).toBe(1))
  })
})
