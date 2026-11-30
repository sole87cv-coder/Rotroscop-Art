import { useRef, useState, type PointerEvent } from 'react'
import type { EffectNumericKey, EffectParams, PaletteId, AudioScene } from '../contracts'
import { EFFECT_LIMITS, DEFAULT_SCENES, LISTEN_LIMIT } from '../contracts'
import { paletteById, type PaletteDef } from '../effect/palettes'
import ParamSlider from './ParamSlider'
import PaletteList from './PaletteList'
import { IconChevronDown, IconRotateCcw, IconMusic } from './icons'
import styles from './ControlsSheet.module.css'

export interface ControlsSheetProps {
  params: EffectParams
  onNumeric: (key: EffectNumericKey, value: number) => void
  onPalette: (id: PaletteId) => void
  onReset: () => void
  /** Opcional: chamado quando o sheet abre/fecha. Usado para coordenar com gestos de Palco. */
  onOpenChange?: (open: boolean) => void
  /** S5: controle de Escuta (0–100) e cena de áudio */
  listen?: number
  onListenChange?: (value: number) => void
  audioScene?: AudioScene
  onAudioSceneChange?: (id: string) => void
  audioSupported?: boolean
  /** S5: mic negado — mostra dica discreta e botão de nova tentativa. */
  micDenied?: boolean
  onRetryMic?: () => void
}

type SheetView = 'controls' | 'palettes' | 'scenes'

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
 * Bottom sheet do S2/S5 — design travado no canvas rotroscop-art-ui.canvas:
 * abre SÓ pela alça (toque ou swipe vertical ≥ 40 px; quando fechado, swipe
 * ≥ 40 px para baixo fecha). Vista "Controles": seis sliders + Escuta + campo Paleta
 * + Cena de áudio + Restaurar look de fábrica. Vista "Paletas": substitui o corpo do mesmo
 * sheet. Vista "Cenas": seleciona cena de modulação de áudio. Laranja-Tinta aparece
 * apenas no slider em manipulação e na paleta/cena selecionada. Sem botão fechar, sem tab bar.
 */
export default function ControlsSheet({
  params,
  onNumeric,
  onPalette,
  onReset,
  onOpenChange,
  listen = 0,
  onListenChange,
  audioScene,
  onAudioSceneChange,
  audioSupported = false,
  micDenied = false,
  onRetryMic,
}: ControlsSheetProps) {
  const [open, setOpen] = useState(false)
  const [view, setView] = useState<SheetView>('controls')
  const [activeKey, setActiveKey] = useState<EffectNumericKey | null>(null)
  const [activeListen, setActiveListen] = useState(false)
  const startYRef = useRef<number | null>(null)
  const swipedRef = useRef(false)

  const selectedPalette = paletteById(params.palette)
  const selectedScene = audioScene ?? DEFAULT_SCENES[0]!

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

  function renderBody() {
    if (view === 'controls') {
      return (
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
            {/* S5: Escuta — só visível se áudio suportado */}
            {audioSupported && onListenChange && (
              <ParamSlider
                key="listen"
                label="Escuta"
                value={listen}
                min={LISTEN_LIMIT.min}
                max={LISTEN_LIMIT.max}
                active={activeListen}
                onChange={onListenChange}
                onActiveChange={setActiveListen}
              />
            )}
            {micDenied && audioSupported && onRetryMic && (
              <div className={styles.micHint} role="status">
                <span>Mic negado. Toque para tentar de novo.</span>
                <button type="button" className={styles.micRetry} onClick={onRetryMic}>
                  Tentar mic
                </button>
              </div>
            )}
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

          {/* S5: Campo Cena de Áudio */}
          {audioSupported && onAudioSceneChange && (
            <button
              type="button"
              className={styles.paletteField}
              onClick={() => setView('scenes')}
            >
              <span className={styles.fieldLabel}>
                <IconMusic className={styles.fieldIcon} /> Cena
              </span>
              <span className={styles.paletteRight}>
                <span className={styles.sceneName}>{selectedScene.name}</span>
                <IconChevronDown className={styles.chevron} />
              </span>
            </button>
          )}

          <button type="button" className={styles.resetBtn} onClick={onReset}>
            <IconRotateCcw />
            Restaurar look de fábrica
          </button>
        </>
      )
    }
    if (view === 'palettes') {
      return (
        <PaletteList
          selected={params.palette}
          onSelect={(id) => {
            onPalette(id)
            setView('controls')
          }}
          onBack={() => setView('controls')}
        />
      )
    }
    // view === 'scenes'
    return (
      <div className={styles.scenesView}>
        <h3 className={styles.scenesTitle}>Cenas de Áudio</h3>
        <div className={styles.scenesList}>
          {DEFAULT_SCENES.map((scene) => (
            <button
              key={scene.id}
              type="button"
              className={`${styles.sceneItem} ${selectedScene.id === scene.id ? styles.sceneActive : ''}`}
              onClick={() => {
                onAudioSceneChange?.(scene.id)
                setView('controls')
              }}
            >
              <span className={styles.sceneItemName}>{scene.name}</span>
              <div className={styles.sceneItemRoutes}>
                {scene.routes.map((r, i) => (
                  <span key={i} className={styles.routeChip}>
                    {r.source} → {r.target} ({Math.round(r.amount * 100)}%)
                  </span>
                ))}
              </div>
            </button>
          ))}
        </div>
        <button type="button" className={styles.backBtn} onClick={() => setView('controls')}>
          Voltar aos controles
        </button>
      </div>
    )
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
          {view === 'controls' ? 'Controles' : view === 'palettes' ? 'Paletas' : 'Cenas'}
        </span>
      </button>

      <div
        id="rotroscop-sheet-body"
        className={styles.body}
        aria-hidden={!open}
      >
        {renderBody()}
      </div>
    </section>
  )
}
