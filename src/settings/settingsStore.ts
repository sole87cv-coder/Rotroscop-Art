/**
 * Persistência dos ajustes (S2) sobre o contrato Settings v1.
 * Leitura: parseSettings garante retorno seguro se o dado estiver corrompido
 * ou de versão antiga. Escrita: debounce de 250 ms — arrastar um slider não
 * grava no disco a cada pixel. Falha de storage nunca derruba o app.
 */
import type { EffectParams, Settings } from '../contracts'
import {
  DEFAULT_SETTINGS,
  parseSettings,
  serializeSettings,
} from '../contracts'

export const SETTINGS_STORAGE_KEY = 'rotroscop.settings.v1'
const SAVE_DEBOUNCE_MS = 250

function defaults(): Settings {
  return { ...DEFAULT_SETTINGS, effect: { ...DEFAULT_SETTINGS.effect } }
}

export function loadSettings(): Settings {
  try {
    const raw = window.localStorage.getItem(SETTINGS_STORAGE_KEY)
    if (!raw) return defaults()
    return parseSettings(raw)
  } catch {
    return defaults()
  }
}

let timer: ReturnType<typeof setTimeout> | null = null

/** Agenda a gravação dos parâmetros do efeito (mescla com o resto das Settings). */
export function saveEffectSettings(effect: EffectParams): void {
  const merged: Settings = { ...loadSettings(), effect: { ...effect } }
  if (timer !== null) clearTimeout(timer)
  timer = setTimeout(() => {
    timer = null
    try {
      window.localStorage.setItem(SETTINGS_STORAGE_KEY, serializeSettings(merged))
    } catch {
      // storage cheio/bloqueado (ex.: modo privado): o app segue em memória
    }
  }, SAVE_DEBOUNCE_MS)
}

/** Grava imediatamente (fim de edição, saída da página, testes). */
export function flushEffectSettings(effect: EffectParams): void {
  if (timer !== null) {
    clearTimeout(timer)
    timer = null
  }
  try {
    const merged: Settings = { ...loadSettings(), effect: { ...effect } }
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, serializeSettings(merged))
  } catch {
    // idem: silencioso por design
  }
}
