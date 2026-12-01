import { useState } from 'react'

import { useInstallPrompt } from '../hooks/useInstallPrompt'
import styles from './InstallAction.module.css'

/**
 * P1 — botão "Instalar app" da tela inicial.
 *
 * CELULAR é o alvo final: no Android o botão abre o prompt nativo; no
 * iPhone mostra a instrução do Safari (que não tem prompt). No LAPTOP o
 * botão só aparece quando o Chrome oferece o prompt — é teste visual.
 * Quando já está instalado (standalone), nada é desenhado.
 */
export default function InstallAction() {
  const { offer, canPrompt, pedirInstalacao } = useInstallPrompt()
  const [ajudaAberta, setAjudaAberta] = useState(false)

  if (offer === 'instalado' || offer === 'indisponivel') return null

  const aoTocar = async (): Promise<void> => {
    if (canPrompt) {
      await pedirInstalacao()
      return
    }
    setAjudaAberta(true)
  }

  return (
    <>
      <button type="button" className={styles.instalar} onClick={() => void aoTocar()}>
        Instalar app
      </button>
      {ajudaAberta && (
        <div className={styles.ajuda} role="dialog" aria-label="Como instalar o app">
          <p className={styles.texto}>{textoAjuda(offer)}</p>
          <button
            type="button"
            className={styles.entendi}
            onClick={() => setAjudaAberta(false)}
          >
            Entendi
          </button>
        </div>
      )}
    </>
  )
}

function textoAjuda(offer: 'pronto' | 'ios-manual' | 'manual'): string {
  if (offer === 'ios-manual') {
    return 'No iPhone ou iPad: toque em Compartilhar (o quadrado com a seta) e escolha “Adicionar à Tela de Início”. O app abre em tela cheia, como um app instalado.'
  }
  return 'No Chrome do celular: toque no menu ⋮ (três pontinhos) e escolha “Instalar app” ou “Adicionar à tela inicial”.'
}
