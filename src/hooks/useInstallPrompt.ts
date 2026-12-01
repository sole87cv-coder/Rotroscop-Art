/**
 * Hook que espelha a oferta de instalação do PWA (P1).
 * Estado vive em `src/pwa/install.ts` (fora do React) porque o evento
 * `beforeinstallprompt` pode chegar antes da montagem.
 */
import { useSyncExternalStore } from 'react'

import {
  getInstallSnapshot,
  solicitarInstalacao,
  subscribeInstall,
  type InstallSnapshot,
  type ResultadoInstalacao,
} from '../pwa/install'

export interface InstallPrompt extends InstallSnapshot {
  pedirInstalacao: () => Promise<ResultadoInstalacao>
}

export function useInstallPrompt(): InstallPrompt {
  const snapshot = useSyncExternalStore(
    subscribeInstall,
    getInstallSnapshot,
    getInstallSnapshot,
  )
  return { ...snapshot, pedirInstalacao: solicitarInstalacao }
}
