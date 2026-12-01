/**
 * Testes do fluxo do laptop: HD User Facing é a principal e EOS Webcam
 * Utility a secundária. Navegador é simulado (jsdom + mocks), então isto
 * valida a ESCOLHA das câmeras — não substitui o teste no aparelho.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

import { CameraController } from '../src/camera/cameraController'

interface FakeDevice {
  kind: MediaDeviceKind
  deviceId: string
  label: string
}

const HD: FakeDevice = {
  kind: 'videoinput',
  deviceId: 'hd-id',
  label: 'HD User Facing (integrada)',
}
const EOS: FakeDevice = {
  kind: 'videoinput',
  deviceId: 'eos-id',
  label: 'EOS Webcam Utility (Canon USB)',
}

let devices: FakeDevice[]
let getUserMedia: ReturnType<typeof vi.fn>

function fakeStream(device: FakeDevice): MediaStream {
  const track = {
    label: device.label,
    getSettings: () => ({ deviceId: device.deviceId }),
    addEventListener: vi.fn(),
    stop: vi.fn(),
  }
  return {
    getVideoTracks: () => [track],
    getTracks: () => [track],
  } as unknown as MediaStream
}

beforeEach(() => {
  devices = [HD, EOS]
  Object.defineProperty(HTMLMediaElement.prototype, 'play', {
    configurable: true,
    value: vi.fn(async () => undefined),
  })
  Object.defineProperty(navigator, 'userAgent', {
    configurable: true,
    value: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/130',
  })
  getUserMedia = vi.fn(async (constraints: MediaStreamConstraints) => {
    const video = constraints.video as MediaTrackConstraints
    const exact = video.deviceId
    if (exact && typeof exact === 'object' && 'exact' in exact) {
      const id = String(exact.exact)
      return fakeStream(
        devices.find((d) => d.deviceId === id) ?? {
          kind: 'videoinput',
          deviceId: id,
          label: '',
        },
      )
    }
    const facing = video.facingMode
    return fakeStream(facing === 'environment' ? EOS : HD)
  })
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: {
      getUserMedia,
      enumerateDevices: async () => devices as MediaDeviceInfo[],
    },
  })
})

describe('câmeras do laptop', () => {
  it('liga na HD User Facing por padrão (principal)', async () => {
    const controller = new CameraController()
    const video = document.createElement('video')

    await controller.start('user', video)

    expect(controller.current).toMatchObject({
      status: 'ativa',
      facing: 'user',
      mirroredPreview: true,
    })
    expect(controller.currentDeviceId()).toBe('hd-id')
    expect(getUserMedia.mock.calls[0]?.[0]).toEqual({
      video: { facingMode: 'user' },
      audio: false,
    })
  })

  it('troca para EOS Webcam Utility e volta para a HD', async () => {
    const controller = new CameraController()
    const video = document.createElement('video')
    await controller.start('user', video)

    await controller.switchCamera(video)

    expect(controller.current).toMatchObject({
      status: 'ativa',
      facing: 'environment',
      mirroredPreview: false,
    })
    expect(controller.currentDeviceId()).toBe('eos-id')
    expect(getUserMedia.mock.lastCall?.[0]).toEqual({
      video: { deviceId: { exact: 'eos-id' } },
      audio: false,
    })

    await controller.switchCamera(video)

    expect(controller.current).toMatchObject({
      status: 'ativa',
      facing: 'user',
      mirroredPreview: true,
    })
    expect(controller.currentDeviceId()).toBe('hd-id')
  })

  it('?cam=EOS abre a secundária sem espelho e a troca traz a HD', async () => {
    const controller = new CameraController()
    const video = document.createElement('video')
    controller.setPreference({ deviceId: 'eos-id' })

    await controller.start('user', video)

    expect(controller.current).toMatchObject({
      status: 'ativa',
      facing: 'environment',
      mirroredPreview: false,
    })
    expect(getUserMedia.mock.calls[0]?.[0]).toEqual({
      video: { deviceId: { exact: 'eos-id' } },
      audio: false,
    })

    await controller.switchCamera(video)
    expect(controller.currentDeviceId()).toBe('hd-id')
    expect(controller.current).toMatchObject({ facing: 'user' })
  })

  it('sem labels no enumerateDevices, mantém a stream obtida sem quebrar', async () => {
    devices = [
      { kind: 'videoinput', deviceId: '', label: '' },
      { kind: 'videoinput', deviceId: '', label: '' },
    ]
    const controller = new CameraController()
    const video = document.createElement('video')

    await controller.start('user', video)

    expect(controller.current.status).toBe('ativa')
    expect(controller.currentDeviceId()).toBe('hd-id')
  })

  it('no celular continua usando facingMode na troca', async () => {
    Object.defineProperty(navigator, 'userAgent', {
      configurable: true,
      value: 'Mozilla/5.0 (Linux; Android 14) Chrome/130 Mobile',
    })
    const controller = new CameraController()
    const video = document.createElement('video')
    await controller.start('user', video)

    await controller.switchCamera(video)

    expect(getUserMedia.mock.lastCall?.[0]).toEqual({
      video: { facingMode: 'environment' },
      audio: false,
    })
    expect(controller.current).toMatchObject({ facing: 'environment' })
  })

  it('no celular libera a câmera atual e repete a troca quando o dispositivo está ocupado', async () => {
    Object.defineProperty(navigator, 'userAgent', {
      configurable: true,
      value: 'Mozilla/5.0 (Linux; Android 14) Chrome/130 Mobile',
    })
    const controller = new CameraController()
    const video = document.createElement('video')
    await controller.start('user', video)

    const oldStream = (await getUserMedia.mock.results[0]?.value) as MediaStream
    const stopOld = vi.spyOn(oldStream.getVideoTracks()[0]!, 'stop')
    getUserMedia.mockImplementationOnce(async () => {
      throw new DOMException('camera busy', 'NotReadableError')
    })

    await controller.switchCamera(video)

    expect(stopOld).toHaveBeenCalledTimes(1)
    expect(getUserMedia).toHaveBeenCalledTimes(3)
    expect(getUserMedia.mock.lastCall?.[0]).toEqual({
      video: { facingMode: 'environment' },
      audio: false,
    })
    expect(controller.current).toMatchObject({
      status: 'ativa',
      facing: 'environment',
    })
  })

  it('restaura a câmera anterior se a nova lente continuar ocupada', async () => {
    Object.defineProperty(navigator, 'userAgent', {
      configurable: true,
      value: 'Mozilla/5.0 (Linux; Android 14) Chrome/130 Mobile',
    })
    const controller = new CameraController()
    const video = document.createElement('video')
    await controller.start('user', video)

    getUserMedia
      .mockImplementationOnce(async () => {
        throw new DOMException('camera busy', 'NotReadableError')
      })
      .mockImplementationOnce(async () => {
        throw new DOMException('camera busy', 'NotReadableError')
      })

    await controller.switchCamera(video)

    expect(controller.current).toMatchObject({
      status: 'ativa',
      facing: 'user',
      mirroredPreview: true,
    })
    expect(controller.currentDeviceId()).toBe('hd-id')
  })

  it('impede trocas concorrentes da câmera', async () => {
    Object.defineProperty(navigator, 'userAgent', {
      configurable: true,
      value: 'Mozilla/5.0 (Linux; Android 14) Chrome/130 Mobile',
    })
    const controller = new CameraController()
    const video = document.createElement('video')
    await controller.start('user', video)

    let resolveRequest!: (stream: MediaStream) => void
    let requestStarted!: () => void
    const started = new Promise<void>((resolve) => {
      requestStarted = resolve
    })
    getUserMedia.mockImplementationOnce(
      () => {
        requestStarted()
        return new Promise((resolve) => {
          resolveRequest = resolve
        })
      },
    )
    const firstSwitch = controller.switchCamera(video)
    const secondSwitch = controller.switchCamera(video)
    await started
    resolveRequest(fakeStream(EOS))

    await Promise.all([firstSwitch, secondSwitch])

    expect(getUserMedia).toHaveBeenCalledTimes(2)
    expect(controller.currentDeviceId()).toBe('eos-id')
  })
})

describe('S7 — estabilização: câmera não vaza em ciclos', () => {
  it('start com play bloqueado para a track recém-aberta', async () => {
    Object.defineProperty(HTMLMediaElement.prototype, 'play', {
      configurable: true,
      value: vi.fn(async () => {
        throw new Error('play bloqueado')
      }),
    })
    const controller = new CameraController()
    const video = document.createElement('video')
    const stream = fakeStream(HD)
    const track = stream.getVideoTracks()[0]!
    const stop = vi.spyOn(track, 'stop')
    getUserMedia.mockImplementationOnce(async () => stream)

    await controller.start('user', video)

    expect(stop).toHaveBeenCalledTimes(1)
    expect(controller.current.status).toBe('erro')
  })

  it('troca que falha no play mantém a câmera antiga e para a nova', async () => {
    const controller = new CameraController()
    const video = document.createElement('video')
    await controller.start('user', video)

    const oldStream = (await getUserMedia.mock.results[0]?.value) as MediaStream
    const oldTrack = oldStream.getVideoTracks()[0]!
    const stopOld = vi.spyOn(oldTrack, 'stop')
    const nextStream = fakeStream(EOS)
    const nextTrack = nextStream.getVideoTracks()[0]!
    const stopNext = vi.spyOn(nextTrack, 'stop')
    getUserMedia.mockImplementationOnce(async () => nextStream)
    Object.defineProperty(HTMLMediaElement.prototype, 'play', {
      configurable: true,
      value: vi.fn(async () => {
        throw new Error('play bloqueado')
      }),
    })

    await controller.switchCamera(video)

    expect(stopNext).toHaveBeenCalledTimes(1)
    expect(stopOld).not.toHaveBeenCalled()
    expect(controller.current.status).toBe('ativa')
    expect(controller.currentDeviceId()).toBe('hd-id')
    expect(video.srcObject).toBe(oldStream)
  })
})
