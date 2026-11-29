import type { PaletteId } from '../contracts'
import { PALETTES } from '../effect/palettes'
import { IconCheck, IconChevronLeft } from './icons'
import styles from './PaletteList.module.css'

export interface PaletteListProps {
  selected: PaletteId
  onSelect: (id: PaletteId) => void
  onBack: () => void
}

/**
 * Segunda vista do sheet (design travado no canvas): as paletas SUBSTITUEM
 * o corpo — nada de painel empilhado. Linha selecionada = borda laranja +
 * check. Vigília não tem hex fixo: tira "cores da cena".
 */
export default function PaletteList({ selected, onSelect, onBack }: PaletteListProps) {
  return (
    <div className={styles.list}>
      <button type="button" className={styles.back} onClick={onBack}>
        <IconChevronLeft />
        Voltar
      </button>
      <ul className={styles.rows}>
        {PALETTES.map((def) => {
          const isSelected = def.id === selected
          return (
            <li key={def.id}>
              <button
                type="button"
                className={isSelected ? `${styles.row} ${styles.selected}` : styles.row}
                aria-pressed={isSelected}
                onClick={() => onSelect(def.id)}
              >
                <span className={styles.rowName}>{def.name}</span>
                <span className={styles.rowRight}>
                  {def.hex.length > 0 ? (
                    <span className={styles.swatches} aria-hidden="true">
                      {def.hex.slice(0, 8).map((hex, i) => (
                        <span key={i} className={styles.swatch} style={{ background: hex }} />
                      ))}
                    </span>
                  ) : (
                    <span className={styles.sceneStrip} aria-hidden="true" />
                  )}
                  {isSelected && <IconCheck className={styles.check} />}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </div>
  )
}
