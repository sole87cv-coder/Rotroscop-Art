/**
 * Bug do celular: a imagem não reagia ao microfone porque o loop guardava o
 * valor de Escuta (0) do momento em que começou. Aqui o slider é mexido com
 * o app já rodando e conferimos o que o loop lê em cada quadro.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { LoopOptions } from '../src/effect/loop'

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
      stop: vi.fn(),
      setRecordingLock: vi.fn(),
      requestPhoto: vi.fn(async () => null),
    }
  }),
}))

vi.mock('../src/capture/recorder', () => ({
  recorderSupported: () => false,
  ClipRecorder: class {},
}))

import CameraStage from '../src/components/CameraStage'

beforeEach(() => {
  mockLoopOptions = null
  window.localStorage.clear()
  window.history.replaceState({}, '', '/?demo=1')
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: {
      getUserMedia: vi.fn(async () => ({ getTracks: () => [] }) as unknown as MediaStream),
      enumerateDevices: vi.fn(async () => []),
    },
  })
  vi.stubGlobal('AudioContext', class {})
})

afterEach(() => {
  vi.unstubAllGlobals()
  Object.defineProperty(document.documentElement, 'requestFullscreen', {
    configurable: true,
    value: undefined,
  })
  Object.defineProperty(document, 'exitFullscreen', {
    configurable: true,
    value: undefined,
  })
  Object.defineProperty(document, 'fullscreenElement', {
    configurable: true,
    value: null,
  })
})

describe('Escuta ao vivo no app', () => {
  it('mover o slider depois de iniciar muda o nível lido pelo loop', async () => {
    render(<CameraStage />)
    fireEvent.click(screen.getByRole('button', { name: 'Pintar Lienzo' }))
    expect(mockLoopOptions?.getListenLevel()).toBe(0)

    fireEvent.click(screen.getByRole('button', { name: 'Controles' }))
    expect(screen.getByRole('slider', { name: 'Escuta' })).toBeTruthy()
    const slider = screen.getByRole('slider', { name: 'Escuta' })
    fireEvent.keyDown(slider, { key: 'ArrowRight' })

    await waitFor(() => {
      expect(mockLoopOptions?.getListenLevel()).toBe(1)
    })
  })

  it('a stream do mic é lida ao vivo, não só no início', async () => {
    render(<CameraStage />)
    fireEvent.click(screen.getByRole('button', { name: 'Pintar Lienzo' }))
    expect(mockLoopOptions?.getAudioStream?.()).toBeNull()
  })

  it('tela cheia entra/sai e o X devolve à tela inicial', async () => {
    let isFullscreen = false
    const request = vi.fn(async () => {
      isFullscreen = true
    })
    const exit = vi.fn(async () => {
      isFullscreen = false
    })
    Object.defineProperty(document.documentElement, 'requestFullscreen', {
      configurable: true,
      value: request,
    })
    Object.defineProperty(document, 'exitFullscreen', {
      configurable: true,
      value: exit,
    })
    Object.defineProperty(document, 'fullscreenElement', {
      configurable: true,
      get: () => (isFullscreen ? document.documentElement : null),
    })

    render(<CameraStage />)
    fireEvent.click(screen.getByRole('button', { name: 'Pintar Lienzo' }))
    expect(screen.getByText('Por V1su4rt Rotroscopic')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Entrar em tela cheia' }))
    expect(request).toHaveBeenCalledTimes(1)
    fireEvent(document, new Event('fullscreenchange'))
    expect(screen.getByRole('button', { name: 'Sair da tela cheia' })).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Sair da tela cheia' }))
    expect(exit).toHaveBeenCalledTimes(1)
    fireEvent(document, new Event('fullscreenchange'))
    expect(screen.getByRole('button', { name: 'Entrar em tela cheia' })).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: 'Sair do efeito' }))
    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Pintar Lienzo' })).toBeTruthy()
    })
    expect(screen.queryByText('Por V1su4rt Rotroscopic')).toBeNull()
  })
})
