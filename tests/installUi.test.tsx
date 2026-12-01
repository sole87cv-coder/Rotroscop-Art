/**
 * P1 — botão "Instalar app" na tela inicial (integração com o store real).
 * Laptop = teste visual; aqui o padrão do jsdom é desktop sem prompt, então
 * o botão some — exatamente o esperado fora do celular.
 */
import { act, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import InstallAction from '../src/components/InstallAction'

function eventoAntesDeInstalar(outcome: 'accepted' | 'dismissed') {
  const evento = new Event('beforeinstallprompt')
  const prompt = vi.fn(async () => undefined)
  Object.assign(evento, { prompt, userChoice: Promise.resolve({ outcome }) })
  return { evento, prompt }
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('InstallAction', () => {
  it('não aparece no laptop sem prompt (nada muda no visual)', () => {
    render(<InstallAction />)
    expect(screen.queryByRole('button', { name: 'Instalar app' })).toBeNull()
  })

  it('aparece quando o navegador oferece o prompt e instala ao tocar', async () => {
    const { evento, prompt } = eventoAntesDeInstalar('accepted')
    const { unmount } = render(<InstallAction />)

    act(() => {
      window.dispatchEvent(evento)
    })

    const botao = screen.getByRole('button', { name: 'Instalar app' })
    await act(async () => {
      fireEvent.click(botao)
    })

    expect(prompt).toHaveBeenCalledTimes(1)
    // aceito: o prompt some (o app "instalado" só muda após appinstalled)
    expect(screen.queryByRole('button', { name: 'Instalar app' })).toBeNull()
    unmount()
  })
})
