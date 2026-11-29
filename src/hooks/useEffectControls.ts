import { useCallback, useState, type MutableRefObject } from 'react'
import type { EffectNumericKey, EffectParams, PaletteId } from '../contracts'
import { DEFAULT_EFFECT_PARAMS, EFFECT_LIMITS } from '../contracts'
import { saveEffectSettings } from '../settings/settingsStore'

export interface EffectControls {
  /** Espelho React para a UI (nunca é lido pelo loop). */
  params: EffectParams
  setNumeric: (key: EffectNumericKey, raw: number) => void
  setPalette: (id: PaletteId) => void
  resetToFactory: () => void
}

/**
 * Cola S2 entre a UI e o loop fora do React.
 * O objeto compartilhado (ref do CameraStage, lido pelo loop a cada quadro)
 * é MUTADO no lugar — identidade estável para o loop e para o gancho de
 * diagnóstico. Resposta em tempo real vem dessa mutação; a persistência é
 * debounced pelo settingsStore.
 */
export function useEffectControls(
  targetRef: MutableRefObject<EffectParams>,
): EffectControls {
  // Leitura intencional no primeiro render: o espelho React nasce do objeto
  // compartilhado (já hidratado pelo settingsStore) — identidade estável.
  // oxlint-disable-next-line react/refs
  const [params, setParams] = useState<EffectParams>(() => ({
    ...targetRef.current,
  }))

  const apply = useCallback(
    (next: EffectParams) => {
      Object.assign(targetRef.current, next)
      setParams({ ...targetRef.current })
      saveEffectSettings(targetRef.current)
    },
    [targetRef],
  )

  const setNumeric = useCallback(
    (key: EffectNumericKey, raw: number) => {
      const { min, max } = EFFECT_LIMITS[key]
      const value = Math.min(max, Math.max(min, Math.round(raw)))
      const next: EffectParams = { ...targetRef.current }
      next[key] = value
      apply(next)
    },
    [targetRef, apply],
  )

  const setPalette = useCallback(
    (id: PaletteId) => {
      apply({ ...targetRef.current, palette: id })
    },
    [targetRef, apply],
  )

  const resetToFactory = useCallback(() => {
    apply({ ...DEFAULT_EFFECT_PARAMS })
  }, [apply])

  return { params, setNumeric, setPalette, resetToFactory }
}
