import { useCallback, useRef, useState } from 'react'
import type { StageGestureConfig, StageMode } from '../contracts'

interface UseStageGesturesOptions {
  config?: Partial<StageGestureConfig>
  onEnterPalco: () => void
  onExitPalco: () => void
  enabled: boolean
  /** Se verdadeiro, o bottom sheet está aberto — gestos de Palco não devem conflitar. */
  sheetOpen: boolean
}

interface TouchPoint {
  x: number
  y: number
  time: number
}

/**
 * Hook para detectar gestos de entrada/saída do Modo Palco.
 *
 * Regras (conforme PLANO.md §8, risco 5):
 * - Entrada: toque longo ≥ 300 ms (configurável)
 * - Saída: toque longo ≥ 500 ms OU swipe ≥ 60 px
 * - Ignora toques nas bordas do sistema (safe areas: 32 px)
 * - Não conflita com bottom sheet (se sheet aberto, gestos desabilitados)
 * - Funciona durante gravação
 */
export function useStageGestures({
  config,
  onEnterPalco,
  onExitPalco,
  enabled,
  sheetOpen,
}: UseStageGesturesOptions) {
  const mergedConfig: StageGestureConfig = {
    enterLongPressMs: 300,
    exitLongPressMs: 500,
    exitSwipePx: 60,
    safeAreaInsetPx: 32,
    ...config,
  }

  const touchRef = useRef<TouchPoint | null>(null)
  const timerRef = useRef<number | null>(null)
  const [currentMode, setCurrentMode] = useState<StageMode>('visor')

  const clearTimer = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current)
      timerRef.current = null
    }
  }, [])

  const isInSafeArea = useCallback(
    (x: number, y: number) => {
      const inset = mergedConfig.safeAreaInsetPx
      const w = window.innerWidth
      const h = window.innerHeight
      return x < inset || x > w - inset || y < inset || y > h - inset
    },
    [mergedConfig.safeAreaInsetPx]
  )

  const handleTouchStart = useCallback(
    (e: React.TouchEvent<HTMLDivElement>) => {
      if (!enabled || sheetOpen) return
      const touch = e.touches[0]
      if (!touch) return
      if (isInSafeArea(touch.clientX, touch.clientY)) return

      touchRef.current = {
        x: touch.clientX,
        y: touch.clientY,
        time: Date.now(),
      }

      const longPressMs =
        currentMode === 'visor'
          ? mergedConfig.enterLongPressMs
          : mergedConfig.exitLongPressMs

      timerRef.current = window.setTimeout(() => {
        if (currentMode === 'visor') {
          onEnterPalco()
        } else {
          onExitPalco()
        }
        touchRef.current = null
      }, longPressMs)
    },
    [
      enabled,
      sheetOpen,
      currentMode,
      mergedConfig.enterLongPressMs,
      mergedConfig.exitLongPressMs,
      isInSafeArea,
      onEnterPalco,
      onExitPalco,
    ]
  )

  const handleTouchMove = useCallback(
    (e: React.TouchEvent<HTMLDivElement>) => {
      if (!enabled || sheetOpen || !touchRef.current) return
      const touch = e.touches[0]
      if (!touch) return

      const dx = touch.clientX - touchRef.current.x
      const dy = touch.clientY - touchRef.current.y
      const distance = Math.hypot(dx, dy)

      // Swipe para sair do Palco
      if (
        currentMode === 'palco' &&
        distance >= mergedConfig.exitSwipePx
      ) {
        clearTimer()
        onExitPalco()
        touchRef.current = null
      }

      // Se moveu muito, cancela long press (arraste do sheet, etc.)
      if (distance > 10) {
        clearTimer()
        touchRef.current = null
      }
    },
    [
      enabled,
      sheetOpen,
      currentMode,
      mergedConfig.exitSwipePx,
      clearTimer,
      onExitPalco,
    ]
  )

  const handleTouchEnd = useCallback(() => {
    clearTimer()
    touchRef.current = null
  }, [clearTimer])

  const handleTouchCancel = useCallback(() => {
    clearTimer()
    touchRef.current = null
  }, [clearTimer])

  // Expõe função para mudar modo programaticamente (ex.: botão no futuro)
  const setMode = useCallback((mode: StageMode) => {
    setCurrentMode(mode)
    if (mode === 'palco') onEnterPalco()
    else onExitPalco()
  }, [onEnterPalco, onExitPalco])

  return {
    currentMode,
    setMode,
    handlers: {
      onTouchStart: handleTouchStart,
      onTouchMove: handleTouchMove,
      onTouchEnd: handleTouchEnd,
      onTouchCancel: handleTouchCancel,
    },
  }
}