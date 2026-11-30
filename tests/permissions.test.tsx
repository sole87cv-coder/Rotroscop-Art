/**
 * Erro "This site can't ask for your permission" (Chrome Android).
 * Causa: pedir getUserMedia({audio:true}) na MONTAGEM, fora de um gesto.
 * Estes testes travam o contrato: nada é pedido ao abrir a página, e no
 * toque a câmera vem antes do microfone.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const events: string[] = []
const getUserMedia = vi.fn(async (constraints: MediaStreamConstraints) => {
  events.push(constraints.audio ? 'mic' : 'camera')
  return {
    getAudioTracks: () => [],
    getVideoTracks: () => [],
    getTracks: () => [],
  } as unknown as MediaStream
})

vi.mock('../src/camera/cameraController', () => ({
  CameraController: class {
    current = { status: 'desligada' }
    subscribe = vi.fn((cb: (s: unknown) => void) => {
      cb(this.current)
      return () => {}
    })
    start = vi.fn(async () => {
      events.push('camera')
    })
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
  startRenderLoop: vi.fn(() => ({
    stop: vi.fn(),
    setRecordingLock: vi.fn(),
    requestPhoto: vi.fn(async () => null),
  })),
}))

vi.mock('../src/capture/recorder', () => ({
  recorderSupported: () => false,
  ClipRecorder: class {},
}))

import CameraStage from '../src/components/CameraStage'

beforeEach(() => {
  events.length = 0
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

describe('permissão de câmera no celular', () => {
  it('abrir a página NÃO pede câmera nem microfone', () => {
    render(<CameraStage />)
    expect(getUserMedia).not.toHaveBeenCalled()
    expect(events).toEqual([])
  })

  it('ao tocar em Iniciar câmera, pede câmera primeiro e mic depois', async () => {
    render(<CameraStage />)
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar câmera' }))

    await waitFor(() => {
      expect(events).toContain('camera')
    })
    expect(events).toEqual(['camera', 'mic'])
  })

  it('mic negado mantém o controle de Escuta visível e tenta de novo', async () => {
    getUserMedia.mockImplementationOnce(async () => {
      events.push('mic-negado')
      throw new DOMException('negado', 'NotAllowedError')
    })

    render(<CameraStage />)
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar câmera' }))
    await waitFor(() => expect(events).toContain('mic-negado'))

    fireEvent.click(screen.getByRole('button', { name: 'Controles' }))
    expect(screen.getByRole('slider', { name: 'Escuta' })).toBeTruthy()
    expect(screen.getByText(/Mic negado/)).toBeTruthy()

    getUserMedia.mockImplementationOnce(async (constraints: MediaStreamConstraints) => {
      if (constraints.audio) events.push('mic-retry')
      return {
        getAudioTracks: () => [{ readyState: 'live' }],
        getTracks: () => [],
      } as unknown as MediaStream
    })
    fireEvent.click(screen.getByRole('button', { name: 'Tentar mic' }))
    await waitFor(() => expect(events).toContain('mic-retry'))
  })

  it('mic negado não derruba a câmera', async () => {
    // A câmera vem do controller (mock), então a 1ª chamada de getUserMedia
    // já é a do microfone. Negar o mic não pode impedir o início do visor.
    getUserMedia.mockImplementationOnce(async () => {
      events.push('mic-negado')
      throw new DOMException('negado', 'NotAllowedError')
    })

    render(<CameraStage />)
    fireEvent.click(screen.getByRole('button', { name: 'Iniciar câmera' }))

    await waitFor(() => {
      expect(events).toContain('mic-negado')
    })
    expect(events).toEqual(['camera', 'mic-negado'])
  })
})
