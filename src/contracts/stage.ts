/**
 * Contrato do Modo Palco (S4).
 *
 * O Modo Palco exibe apenas o quadro do efeito, sem nenhuma interface.
 * Entrada/saída por gestos: toque longo (300 ms entrar, 500 ms sair) e
 * swipe ≥ 60 px, ignorando safe areas do sistema.
 */

export type StageMode = 'visor' | 'palco'

export interface StageGestureConfig {
  /** Tempo mínimo de toque longo para entrar no Palco (ms). */
  readonly enterLongPressMs: number
  /** Tempo mínimo de toque longo para sair do Palco (ms). */
  readonly exitLongPressMs: number
  /** Distância mínima de swipe para sair do Palco (px). */
  readonly exitSwipePx: number
  /** Margem das safe areas do sistema a ignorar (px). */
  readonly safeAreaInsetPx: number
}

export const DEFAULT_STAGE_GESTURE_CONFIG: StageGestureConfig = {
  enterLongPressMs: 300,
  exitLongPressMs: 500,
  exitSwipePx: 60,
  safeAreaInsetPx: 32,
}

export interface StageState {
  readonly mode: StageMode
  readonly isTransitioning: boolean
}

export function isStageMode(value: unknown): value is StageMode {
  return value === 'visor' || value === 'palco'
}

export function clampStageMode(value: unknown): StageMode {
  return isStageMode(value) ? value : 'visor'
}