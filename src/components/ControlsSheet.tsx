import { useRef, useState, type PointerEvent } from 'react'
import type { EffectNumericKey, EffectParams, PaletteId } from '../contracts'
import { EFFECT_LIMITS } from '../contracts'
import { paletteById, type PaletteDef } from '../effect/palettes'
import ParamSlider from './ParamSlider'
import PaletteList from './PaletteList'
import { IconChevronDown, IconRotateCcw } from './icons'
import styles from './ControlsSheet.module.css'

export interface ControlsSheetProps {
  params: EffectParams
  onNumeric: (key: EffectNumericKey, value: number) => void
  onPalette: (id: PaletteId) => void
  onReset: () => void
  /** Opcional: chamado quando o sheet abre/fecha. Usado para coordenar com gestos de Palco. */
  onOpenChange?: (open: boolean) => void
}

type SheetView = 'controls' | 'palettes'

const SLIDERS: readonly { key: EffectNumericKey; label: string }[] = [
  { key: 'traceIntensity', label: 'Intensidade do traço' },
  { key: 'colorLevels', label: 'Cores' },
  { key: 'abstraction', label: 'Abstração' },
  { key: 'lineMotion', label: 'Movimento das linhas' },
  { key: 'water', label: 'Água' },
  { key: 'dreamTime', label: 'Tempo de sonho' },
]

const SWIPE_THRESHOLD_PX = 40

/** Amostra do campo Paleta: hex reais; Vigília usa os tokens da cena. */
function swatchHexes(def: PaletteDef): readonly string[] {
  if (def.hex.length === 0) {
    return [
      'var(--branco-giz)',
      'var(--cinza)',
      'var(--violeta-sonho)',
      'var(--ambar-campo)',
      'var(--laranja-tinta)',
    ]
  }
  return def.hex.slice(0, 5)
}

/**
 * Bottom sheet do S2 — design travado no canvas rotroscop-art-ui.canvas:
 * abre SÓ pela alça (toque ou swipe vertical ≥ 40 px; quando fechado, swipe
 * ≥ 40 px para baixo fecha). Vista "Controles": seis sliders + campo Paleta
 * + Restaurar look de fábrica. Vista "Paletas": substitui o corpo do mesmo
 * sheet. Laranja-Tinta aparece apenas no slider em manipulação e na paleta
 * selecionada. Sem botão fechar, sem tab bar.
 */
export default function ControlsSheet({
  params,
  onNumeric,
  onPalette,
  onReset,
  onOpenChange,
}: ControlsSheetProps) {
  const [open, setOpen] = useState(false)
  const [view, setView] = useState<SheetView>('controls')
  const [activeKey, setActiveKey] = useState<EffectNumericKey | null>(null)
  const startYRef = useRef<number | null>(null)
  const swipedRef = useRef(false)

  const selectedPalette = paletteById(params.palette)

  const setOpenState = (nextOpen: boolean | ((prev: boolean) => boolean)) => {
    setOpen((prev) => {
      const next = typeof nextOpen === 'function' ? nextOpen(prev) : nextOpen
      onOpenChange?.(next)
      return next
    })
  }

  const handleGrabberPointerDown = (e: PointerEvent<HTMLButtonElement>): void => {
    startYRef.current = e.clientY
    swipedRef.current = false
  }

  const handleGrabberPointerUp = (e: PointerEvent<HTMLButtonElement>): void => {
    const start = startYRef.current
    startYRef.current = null
    if (start === null) return
    const dy = e.clientY - start
    if (dy <= -SWIPE_THRESHOLD_PX) {
      setOpenState(true)
      swipedRef.current = true
    } else if (dy >= SWIPE_THRESHOLD_PX) {
      setOpenState(false)
      swipedRef.current = true
    }
  }

  const toggleOpen = (): void => {
    // um swipe já decidiu o estado; o clique que o segue não reabre
    if (swipedRef.current) {
      swipedRef.current = false
      return
    }
    setOpenState((o) => !o)
  }

  return (
    <section
      className={open ? `${styles.sheet} ${styles.open}` : `${styles.sheet} ${styles.closed}`}
      aria-label="Controles do efeito"
    >
      <button
        type="button"
        className={styles.grabberZone}
        aria-expanded={open}
        aria-controls="rotroscop-sheet-body"
        onPointerDown={handleGrabberPointerDown}
        onPointerUp={handleGrabberPointerUp}
        onClick={toggleOpen}
      >
        <span className={styles.grabber} aria-hidden="true" />
        <span className={styles.sheetTitle}>
          {view === 'controls' ? 'Controles' : 'Paletas'}
        </span>
      </button>

      <div
        id="rotroscop-sheet-body"
        className={styles.body}
        aria-hidden={!open}
      >
        {view === 'controls' ? (
          <>
            <div className={styles.rows}>
              {SLIDERS.map((spec) => (
                <ParamSlider
                  key={spec.key}
                  label={spec.label}
                  value={params[spec.key]}
                  min={EFFECT_LIMITS[spec.key].min}
                  max={EFFECT_LIMITS[spec.key].max}
                  active={activeKey === spec.key}
                  onChange={(v) => onNumeric(spec.key, v)}
                  onActiveChange={(a) =>
                    setActiveKey((cur) =>
                      a ? spec.key : cur === spec.key ? null : cur,
                    )
                  }
                />
              ))}
            </div>

            <button
              type="button"
              className={styles.paletteField}
              onClick={() => setView('palettes')}
            >
              <span className={styles.fieldLabel}>Paleta</span>
              <span className={styles.paletteRight}>
                <span className={styles.swatches} aria-hidden="true">
                  {swatchHexes(selectedPalette).map((hex, i) => (
                    <span key={i} className={styles.swatch} style={{ background: hex }} />
                  ))}
                </span>
                <span className={styles.paletteName}>{selectedPalette.name}</span>
                <IconChevronDown className={styles.chevron} />
              </span>
            </button>

            <button type="button" className={styles.resetBtn} onClick={onReset}>
              <IconRotateCcw />
              Restaurar look de fábrica
            </button>
          </>
        ) : (
          <PaletteList
            selected={params.palette}
            onSelect={(id) => {
              onPalette(id)
              setView('controls')
            }}
            onBack={() => setView('controls')}
          />
        )}
      </div>
    </section>
  )
}
