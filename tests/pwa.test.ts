/**
 * P1 — instalação no dispositivo (PWA), parte sem React.
 * Cobre a decisão (laptop x celular x iOS x instalado), o registro do
 * service worker e o prompt nativo.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  ehCelular,
  ehIos,
  resolverOferta,
  type InstallEnvironment,
} from '../src/pwa/install'
import { registrarServiceWorker } from '../src/pwa/register'

const ANDROID =
  'Mozilla/5.0 (Linux; Android 14; Realme C67) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36'
const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Version/17.5 Mobile/15E148 Safari/604.1'
const IPAD_DISFARCADO =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.5 Safari/605.1.15'
const LAPTOP =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130 Safari/537.36'

function ambiente(parcial: Partial<InstallEnvironment> = {}): InstallEnvironment {
  return {
    userAgent: LAPTOP,
    standalone: false,
    canPrompt: false,
    maxTouchPoints: 0,
    ...parcial,
  }
}

beforeEach(() => {
  vi.resetModules()
})

afterEach(() => {
  vi.restoreAllMocks()
  Object.defineProperty(document, 'readyState', {
    configurable: true,
    get: () => 'complete',
  })
})

describe('decisão de instalação', () => {
  it('celular Android com prompt nativo = pronto', () => {
    expect(resolverOferta(ambiente({ userAgent: ANDROID, canPrompt: true }))).toBe('pronto')
  })

  it('celular Android sem prompt ainda oferece instrução manual', () => {
    expect(resolverOferta(ambiente({ userAgent: ANDROID }))).toBe('manual')
  })

  it('iPhone sem prompt = instrução do Safari', () => {
    expect(resolverOferta(ambiente({ userAgent: IPHONE }))).toBe('ios-manual')
  })

  it('iPadOS disfarçado de Macintosh é reconhecido pelos toques', () => {
    expect(ehIos(IPAD_DISFARCADO, 5)).toBe(true)
    expect(resolverOferta(ambiente({ userAgent: IPAD_DISFARCADO, maxTouchPoints: 5 }))).toBe(
      'ios-manual',
    )
  })

  it('laptop sem prompt não mostra nada (só teste visual)', () => {
    expect(ehCelular(LAPTOP)).toBe(false)
    expect(resolverOferta(ambiente())).toBe('indisponivel')
  })

  it('instalado (standalone) vence qualquer outra oferta', () => {
    expect(
      resolverOferta(ambiente({ userAgent: ANDROID, canPrompt: true, standalone: true })),
    ).toBe('instalado')
    expect(
      resolverOferta(ambiente({ userAgent: IPHONE, standalone: true })),
    ).toBe('instalado')
  })
})

describe('registro do service worker', () => {
  it('registra em produção com o escopo da BASE_URL', () => {
    Object.defineProperty(document, 'readyState', {
      configurable: true,
      get: () => 'complete',
    })
    const register = vi.fn(async () => ({}) as ServiceWorkerRegistration)
    const container = { register } as unknown as ServiceWorkerContainer

    registrarServiceWorker({
      producao: true,
      baseUrl: '/Rotroscop-Art/',
      container,
    })

    expect(register).toHaveBeenCalledWith('/Rotroscop-Art/sw.js', {
      scope: '/Rotroscop-Art/',
    })
  })

  it('não registra no dev server', () => {
    const register = vi.fn()
    const container = { register } as unknown as ServiceWorkerContainer

    registrarServiceWorker({ producao: false, container })
    expect(register).not.toHaveBeenCalled()
  })

  it('sem service worker no navegador, não quebra', () => {
    expect(() =>
      registrarServiceWorker({ producao: true, container: null }),
    ).not.toThrow()
  })
})

describe('prompt nativo (beforeinstallprompt)', () => {
  function eventoDePrompt(outcome: 'accepted' | 'dismissed') {
    const evento = new Event('beforeinstallprompt')
    const prompt = vi.fn(async () => undefined)
    Object.assign(evento, {
      prompt,
      userChoice: Promise.resolve({ outcome }),
    })
    return { evento, prompt }
  }

  it('guarda o evento, resolve o resultado e descarta o prompt usado', async () => {
    const install = await import('../src/pwa/install')
    const { evento, prompt } = eventoDePrompt('accepted')

    window.dispatchEvent(evento)
    expect(install.getInstallSnapshot().offer).toBe('pronto')

    await expect(install.solicitarInstalacao()).resolves.toBe('aceito')
    expect(prompt).toHaveBeenCalledTimes(1)
    // prompt só pode ser usado uma vez: volta a não ter oferta no laptop
    expect(install.getInstallSnapshot().offer).toBe('indisponivel')
    await expect(install.solicitarInstalacao()).resolves.toBe('indisponivel')
  })

  it('toque recusado devolve recusado', async () => {
    const install = await import('../src/pwa/install')
    const { evento } = eventoDePrompt('dismissed')

    window.dispatchEvent(evento)
    await expect(install.solicitarInstalacao()).resolves.toBe('recusado')
  })
})
