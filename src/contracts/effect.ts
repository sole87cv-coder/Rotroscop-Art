/**
 * Contrato do efeito de rotoscopia.
 *
 * Faixas e padrões vêm do PLANO.md §5 (valores [proposta] aprovados na Fase 1).
 * O pipeline real (S1) lê estes parâmetros por um objeto compartilhado — o loop
 * de renderização vive fora do estado do React.
 */

export type PaletteId =
  | 'vigilia'
  | 'sonho-violeta'
  | 'ambar-campo'
  | 'trem-noturno'
  | 'tinta-e-giz'

export interface Limit {
  readonly min: number
  readonly max: number
}

/** Chaves numéricas de EffectParams e suas faixas válidas. */
export const EFFECT_LIMITS = {
  traceIntensity: { min: 0, max: 100 },
  colorLevels: { min: 4, max: 16 },
  abstraction: { min: 0, max: 100 },
  lineMotion: { min: 0, max: 100 },
  water: { min: 0, max: 100 },
  dreamTime: { min: 0, max: 100 },
} as const satisfies Record<string, Limit>

export type EffectNumericKey = keyof typeof EFFECT_LIMITS

export const PALETTE_IDS: readonly PaletteId[] = [
  'vigilia',
  'sonho-violeta',
  'ambar-campo',
  'trem-noturno',
  'tinta-e-giz',
]

export interface EffectParams {
  /** Intensidade do traço (0–100). */
  traceIntensity: number
  /** Níveis de cor em OKLab (4–16). */
  colorLevels: number
  /** Abstração: força da suavização que preserva bordas (0–100). */
  abstraction: number
  /** Movimento das linhas: respiração/distorção (0–100; 0 congela). */
  lineMotion: number
  /** Água: camada úmida de aquarela (0–100; 0 = sem aquarela). */
  water: number
  /** Tempo de sonho: memória de cor (0–100; 0 = sem memória). */
  dreamTime: number
  palette: PaletteId
  /** Seed fixa do ruído: garante determinismo com imagem parada. */
  seed: number
}

export const DEFAULT_EFFECT_PARAMS: EffectParams = {
  traceIntensity: 65,
  colorLevels: 8,
  abstraction: 55,
  lineMotion: 35,
  water: 35,
  dreamTime: 40,
  palette: 'vigilia',
  seed: 0x5f3a9c2e,
}

function isFiniteInRange(value: unknown, limit: Limit): boolean {
  return (
    typeof value === 'number' &&
    Number.isFinite(value) &&
    value >= limit.min &&
    value <= limit.max
  )
}

export function isEffectParams(value: unknown): value is EffectParams {
  if (typeof value !== 'object' || value === null) return false
  const v = value as Record<string, unknown>
  for (const key of Object.keys(EFFECT_LIMITS) as EffectNumericKey[]) {
    if (!isFiniteInRange(v[key], EFFECT_LIMITS[key])) return false
  }
  return (
    typeof v.palette === 'string' &&
    PALETTE_IDS.includes(v.palette as PaletteId) &&
    typeof v.seed === 'number' &&
    Number.isFinite(v.seed)
  )
}

/** Restringe valores ao intervalo válido; fora do tipo → padrão do campo. */
export function clampEffectParams(value: unknown): EffectParams {
  if (isEffectParams(value)) return value
  const v = (typeof value === 'object' && value !== null
    ? value
    : {}) as Record<string, unknown>
  const out: EffectParams = { ...DEFAULT_EFFECT_PARAMS }
  for (const key of Object.keys(EFFECT_LIMITS) as EffectNumericKey[]) {
    const raw = v[key]
    if (typeof raw === 'number' && Number.isFinite(raw)) {
      const { min, max } = EFFECT_LIMITS[key]
      out[key] = Math.min(max, Math.max(min, raw))
    }
  }
  if (
    typeof v.palette === 'string' &&
    PALETTE_IDS.includes(v.palette as PaletteId)
  ) {
    out.palette = v.palette as PaletteId
  }
  if (typeof v.seed === 'number' && Number.isFinite(v.seed)) {
    out.seed = v.seed
  }
  return out
}
