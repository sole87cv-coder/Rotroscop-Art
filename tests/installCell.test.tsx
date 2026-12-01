/**
 * P1 — celular: iPhone e Android sem prompt nativo.
 *
 * Estes testes precisam de um módulo NOVO com userAgent de celular, por isso
 * importam o componente dinamicamente depois de ajustar o ambiente.
 */
import { act, fireEvent, render, screen } from '@testing-library/react'
import { createElement } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const IPHONE =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 Version/17.5 Mobile/15E148 Safari/604.1'
const ANDROID =
  'Mozilla/5.0 (Linux; Android 14; Realme C67) AppleWebKit/537.36 Chrome/130 Mobile Safari/537.36'

function definirUserAgent(ua: string): void {
  Object.defineProperty(navigator, 'userAgent', {
    configurable: true,
    value: ua,
  })
}

beforeEach(() => {
  vi.resetModules()
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('InstallAction no celular', () => {
  it('iPhone mostra a instrução do Safari (Compartilhar → Adicionar)', async () => {
    definirUserAgent(IPHONE)
    const { default: InstallAction } = await import(
      '../src/components/InstallAction'
    )
    render(createElement(InstallAction))

    fireEvent.click(screen.getByRole('button', { name: 'Instalar app' }))

    const ajuda = screen.getByRole('dialog', { name: 'Como instalar o app' })
    expect(ajuda).toHaveTextContent('Compartilhar')
    expect(ajuda).toHaveTextContent('Adicionar à Tela de Início')

    await act(async () => {
      fireEvent.click(screen.getByRole('button', { name: 'Entendi' }))
    })
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('Android sem prompt mostra o caminho do menu do Chrome', async () => {
    definirUserAgent(ANDROID)
    const { default: InstallAction } = await import(
      '../src/components/InstallAction'
    )
    render(createElement(InstallAction))

    fireEvent.click(screen.getByRole('button', { name: 'Instalar app' }))
    expect(screen.getByRole('dialog')).toHaveTextContent('Instalar app')
  })

  it('já instalado (standalone) não desenha nada', async () => {
    definirUserAgent(ANDROID)
    Object.defineProperty(window, 'matchMedia', {
      configurable: true,
      value: (consulta: string) =>
        ({
          matches: consulta.includes('standalone'),
          media: consulta,
          onchange: null,
          addEventListener: () => undefined,
          removeEventListener: () => undefined,
          addListener: () => undefined,
          removeListener: () => undefined,
          dispatchEvent: () => false,
        }) as MediaQueryList,
    })
    const { default: InstallAction } = await import(
      '../src/components/InstallAction'
    )
    render(createElement(InstallAction))
    expect(screen.queryByRole('button', { name: 'Instalar app' })).toBeNull()
  })
})
