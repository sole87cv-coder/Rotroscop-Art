import { useCallback, useRef, type KeyboardEvent, type PointerEvent } from 'react'
import styles from './ParamSlider.module.css'

export interface ParamSliderProps {
  label: string
  value: number
  min: number
  max: number
  /** Passo do teclado/arraste (1 na maior parte; Cores também 1). */
  step?: number
  /** Laranja-Tinta só enquanto este slider está em manipulação. */
  active: boolean
  onChange: (value: number) => void
  onActiveChange: (active: boolean) => void
}

/**
 * Slider customizado do bottom sheet (design travado no canvas):
 * linha de 64 px — nome + valor em cima, trilho de 3 px com alvo de toque
 * de 48 px embaixo. Acessível: role=slider, setas ±1, PageUp/Down ±10,
 * Home/End nos extremos.
 */
export default function ParamSlider({
  label,
  value,
  min,
  max,
  step = 1,
  active,
  onChange,
  onActiveChange,
}: ParamSliderProps) {
  const railRef = useRef<HTMLDivElement>(null)
  const draggingRef = useRef(false)

  const valueFromClientX = useCallback(
    (clientX: number): number => {
      const rail = railRef.current
      if (!rail) return value
      const rect = rail.getBoundingClientRect()
      if (rect.width === 0) return value
      const t = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width))
      const raw = min + t * (max - min)
      return Math.min(max, Math.max(min, Math.round(raw / step) * step))
    },
    [value, min, max, step],
  )

  const handlePointerDown = (e: PointerEvent<HTMLDivElement>): void => {
    draggingRef.current = true
    e.currentTarget.setPointerCapture?.(e.pointerId)
    onActiveChange(true)
    onChange(valueFromClientX(e.clientX))
  }

  const handlePointerMove = (e: PointerEvent<HTMLDivElement>): void => {
    if (draggingRef.current) onChange(valueFromClientX(e.clientX))
  }

  const endDrag = (): void => {
    if (!draggingRef.current) return
    draggingRef.current = false
    onActiveChange(false)
  }

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>): void => {
    const big = 10 * step
    let next: number | null = null
    switch (e.key) {
      case 'ArrowRight':
      case 'ArrowUp':
        next = value + step
        break
      case 'ArrowLeft':
      case 'ArrowDown':
        next = value - step
        break
      case 'PageUp':
        next = value + big
        break
      case 'PageDown':
        next = value - big
        break
      case 'Home':
        next = min
        break
      case 'End':
        next = max
        break
    }
    if (next === null) return
    e.preventDefault()
    onActiveChange(true)
    onChange(Math.min(max, Math.max(min, next)))
  }

  const pct = ((value - min) / (max - min)) * 100

  return (
    <div className={active ? `${styles.row} ${styles.active}` : styles.row}>
      <div className={styles.top}>
        <span className={styles.name}>{label}</span>
        <span className={styles.value}>{value}</span>
      </div>
      <div
        className={styles.slider}
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onKeyDown={handleKeyDown}
        onBlur={() => onActiveChange(false)}
      >
        <div className={styles.rail} ref={railRef}>
          <div className={styles.fill} style={{ width: `${pct}%` }} />
          <div className={styles.thumb} style={{ left: `${pct}%` }} />
        </div>
      </div>
    </div>
  )
}
