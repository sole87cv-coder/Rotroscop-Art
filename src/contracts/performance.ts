/**
 * Contrato de desempenho: níveis, orçamento por quadro e as fórmulas do
 * PLANO.md §4. As funções abaixo são puras e testadas em tests/contracts.test.ts.
 * Todos os números são ESTIMATIVAS DE CUSTO calculadas, nunca medições.
 */

export type PerfLevelId = 'leve' | 'medio' | 'alto'

export interface PerfLevelSpec {
  readonly id: PerfLevelId
  /** Lado menor da resolução interna, em px. */
  readonly internalShortSide: number
  /** Leituras de textura por pixel somando todos os passes (aprox.). */
  readonly textureReadsPerPixel: number
}

export const PERF_LEVELS: Record<PerfLevelId, PerfLevelSpec> = {
  leve: { id: 'leve', internalShortSide: 512, textureReadsPerPixel: 28 },
  medio: { id: 'medio', internalShortSide: 600, textureReadsPerPixel: 34 },
  alto: { id: 'alto', internalShortSide: 720, textureReadsPerPixel: 40 },
}

export const PERF_LEVEL_ORDER: readonly PerfLevelId[] = [
  'leve',
  'medio',
  'alto',
]

export const TARGET_FPS = 24
/** Orçamento: no máximo 75% do tempo por quadro [proposta aprovada]. */
export const FRAME_BUDGET_FRACTION = 0.75

export function frameBudgetMs(fps: number = TARGET_FPS): number {
  return (1000 / fps) * FRAME_BUDGET_FRACTION
}

/** Memória de buffers em MB decimais: largura × altura × bytes/px × quantidade. */
export function bufferMemoryMb(
  width: number,
  height: number,
  bytesPerPixel: number,
  bufferCount: number,
): number {
  return (width * height * bytesPerPixel * bufferCount) / 1_000_000
}

/** Carga de GPU: pixels × leituras por pixel × fps (por segundo). */
export function gpuReadsPerSecond(
  width: number,
  height: number,
  readsPerPixel: number,
  fps: number,
): number {
  return width * height * readsPerPixel * fps
}

/** Tamanho de gravação em MB: bitrate (Mbps) × segundos ÷ 8. */
export function recordingSizeMb(bitrateMbps: number, seconds: number): number {
  return (bitrateMbps * seconds) / 8
}

/** Nº de buffers offscreen considerados no orçamento (PLANO.md §4). */
export const BUDGET_BUFFER_COUNT = 8
export const RGBA8_BYTES_PER_PIXEL = 4
export const RGBA16F_BYTES_PER_PIXEL = 8

/**
 * Modo adaptativo: abaixo de 24 fps por 2 s, simplifique nesta ordem;
 * recupere com histerese, sem apagar a memória.
 */
export const ADAPTIVE_RULES = {
  degradeBelowFps: 24,
  degradeAfterMs: 2000,
  recoverHysteresisFps: 3,
  degradeOrder: ['diffusion', 'internalResolution', 'otherPasses'] as const,
} as const

export interface PerfSample {
  /** fps medido por intervalo entre quadros (não é tempo de CPU). */
  fps: number
  p95FrameMs: number
  level: PerfLevelId
  internalWidth: number
  internalHeight: number
  estimatedMemoryMb: number
  /** false quando algo não pôde ser medido — reportar como não medido. */
  measured: boolean
}
