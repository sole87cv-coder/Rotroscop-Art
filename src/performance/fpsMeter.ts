/**
 * Medidor de desempenho por INTERVALO ENTRE QUADROS (tempo de CPU não
 * representa a GPU — restrição do prompt). Puro e testável.
 */

import type { PerfLevelId } from '../contracts'
import { ADAPTIVE_RULES, PERF_LEVEL_ORDER } from '../contracts'

const WINDOW_SIZE = 120

export class FpsMeter {
  private intervals: number[] = []
  private lastTs = 0

  /** Chame com o timestamp do rAF/rVFC a cada quadro. */
  frame(timestampMs: number): void {
    if (this.lastTs > 0) {
      const dt = timestampMs - this.lastTs
      if (dt > 0) {
        this.intervals.push(dt)
        if (this.intervals.length > WINDOW_SIZE) this.intervals.shift()
      }
    }
    this.lastTs = timestampMs
  }

  reset(): void {
    this.intervals = []
    this.lastTs = 0
  }

  get samples(): number {
    return this.intervals.length
  }

  /** fps médio na janela; null até haver amostras suficientes. */
  fps(): number | null {
    if (this.intervals.length < 12) return null
    const mean = this.intervals.reduce((a, b) => a + b, 0) / this.intervals.length
    return 1000 / mean
  }

  /** p95 do intervalo de quadro em ms. */
  p95FrameMs(): number | null {
    if (this.intervals.length < 12) return null
    const sorted = [...this.intervals].sort((a, b) => a - b)
    const index = Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))
    return sorted[index] ?? null
  }
}

/**
 * Decisão do modo adaptativo. Recebe o nível atual e o fps medido; devolve o
 * novo nível ou null se não houver mudança. Degrada abaixo de 24 fps por 2 s;
 * recupera só com folga de histerese (sem apagar a memória — quem preserva é
 * o pipeline; aqui só muda o alvo).
 */
export class AdaptiveController {
  // null = "ainda não cronometrando"; 0 é um timestamp válido e não serve
  private belowSince: number | null = null
  private aboveSince: number | null = null
  private level: PerfLevelId

  constructor(level: PerfLevelId = 'leve') {
    this.level = level
  }

  get current(): PerfLevelId {
    return this.level
  }

  /** true quando o nível interno atual deve mudar; atualiza o estado. */
  update(fps: number | null, nowMs: number): { level: PerfLevelId; changed: boolean } | null {
    if (fps === null) return null
    let changed = false
    if (fps < ADAPTIVE_RULES.degradeBelowFps) {
      this.aboveSince = null
      if (this.belowSince === null) this.belowSince = nowMs
      if (nowMs - this.belowSince >= ADAPTIVE_RULES.degradeAfterMs) {
        const idx = PERF_LEVEL_ORDER.indexOf(this.level)
        if (idx > 0) {
          this.level = PERF_LEVEL_ORDER[idx - 1] ?? this.level
          changed = true
        }
        this.belowSince = null
      }
    } else if (fps >= ADAPTIVE_RULES.degradeBelowFps + ADAPTIVE_RULES.recoverHysteresisFps) {
      this.belowSince = null
      if (this.aboveSince === null) this.aboveSince = nowMs
      if (nowMs - this.aboveSince >= ADAPTIVE_RULES.degradeAfterMs * 2) {
        const idx = PERF_LEVEL_ORDER.indexOf(this.level)
        if (idx < PERF_LEVEL_ORDER.length - 1) {
          this.level = PERF_LEVEL_ORDER[idx + 1] ?? this.level
          changed = true
        }
        this.aboveSince = null
      }
    } else {
      // zona morta entre 24 e 27 fps: nenhuma decisão
      this.belowSince = null
      this.aboveSince = null
    }
    return { level: this.level, changed }
  }
}
