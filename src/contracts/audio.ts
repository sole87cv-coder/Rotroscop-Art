/**
 * Contrato do áudio reativo (S5 implementa; aqui só o contrato).
 * O som toca água, tempo, traço e cor existentes — nunca cria efeitos novos.
 */

export interface AudioBands {
  /** Normalizadas 0–1. Faixas ajustáveis; estes são campos fixos. */
  sub: number
  low: number
  mid: number
  high: number
}

export type DynamicPhase = 'silencio' | 'crescendo' | 'climax' | 'queda'

export interface BpmEstimate {
  /** Só estimativa; null até haver batida suficiente. */
  value: number | null
  locked: boolean
  /** Dobrar/dividir a batida travada. */
  factor: 0.5 | 1 | 2
}

export interface AudioFrame {
  /** RMS e pico normalizados 0–1. */
  rms: number
  peak: number
  bands: AudioBands
  centroidHz: number
  /** Fluxo espectral adaptativo: grandeza de ataque, >= 0. */
  onsetFlow: number
  phase: DynamicPhase
  bpm: BpmEstimate
  timestampMs: number
}

export const IDLE_AUDIO_FRAME: AudioFrame = {
  rms: 0,
  peak: 0,
  bands: { sub: 0, low: 0, mid: 0, high: 0 },
  centroidHz: 0,
  onsetFlow: 0,
  phase: 'silencio',
  bpm: { value: null, locked: false, factor: 1 },
  timestampMs: 0,
}

export type ModSource =
  | 'rms'
  | 'peak'
  | 'sub'
  | 'low'
  | 'mid'
  | 'high'
  | 'centroid'
  | 'onset'
  | 'phase'
  | 'bpm'

export type ModTarget =
  | 'water'
  | 'dreamTime'
  | 'lineMotion'
  | 'traceThickness'
  | 'drops'
  | 'flow'
  | 'drying'
  | 'paletteMix'
  | 'grain'

export type ModCurve = 'linear' | 'quadratic' | 'smooth'

export interface ModRoute {
  source: ModSource
  target: ModTarget
  /** 0–1 dentro dos limites do alvo. */
  amount: number
  direction: 1 | -1
  curve: ModCurve
  attackMs: number
  releaseMs: number
  /** Limites absolutos do destino durante a modulação. */
  min: number
  max: number
}

export interface AudioScene {
  id: string
  name: string
  routes: readonly ModRoute[]
}

/** Escuta: 0–100, padrão 0 (0 não altera a imagem — aceite S5). */
export const LISTEN_LIMIT = { min: 0, max: 100 } as const
export const DEFAULT_LISTEN = 0

/** Cenas [proposta]: Sonho Sutil limita variação a 20%. */
export const DEFAULT_SCENES: readonly AudioScene[] = [
  {
    id: 'sonho-sutil',
    name: 'Sonho Sutil',
    routes: [
      { source: 'rms', target: 'water', amount: 0.2, direction: 1, curve: 'smooth', attackMs: 300, releaseMs: 900, min: 0, max: 100 },
      { source: 'low', target: 'dreamTime', amount: 0.15, direction: 1, curve: 'smooth', attackMs: 400, releaseMs: 1200, min: 0, max: 100 },
    ],
  },
  {
    id: 'concerto',
    name: 'Concerto',
    routes: [
      { source: 'onset', target: 'traceThickness', amount: 0.5, direction: 1, curve: 'quadratic', attackMs: 60, releaseMs: 300, min: 0, max: 100 },
      { source: 'mid', target: 'flow', amount: 0.4, direction: 1, curve: 'smooth', attackMs: 120, releaseMs: 400, min: 0, max: 100 },
    ],
  },
  {
    id: 'pista',
    name: 'Pista',
    routes: [
      { source: 'sub', target: 'water', amount: 0.7, direction: 1, curve: 'linear', attackMs: 40, releaseMs: 160, min: 0, max: 100 },
      { source: 'bpm', target: 'lineMotion', amount: 0.6, direction: 1, curve: 'smooth', attackMs: 80, releaseMs: 200, min: 0, max: 100 },
    ],
  },
  {
    id: 'voz',
    name: 'Voz',
    routes: [
      { source: 'centroid', target: 'paletteMix', amount: 0.35, direction: 1, curve: 'smooth', attackMs: 200, releaseMs: 600, min: 0, max: 1 },
      { source: 'rms', target: 'dreamTime', amount: 0.3, direction: 1, curve: 'quadratic', attackMs: 150, releaseMs: 500, min: 0, max: 100 },
    ],
  },
  {
    id: 'performance',
    name: 'Performance',
    routes: [
      { source: 'peak', target: 'drops', amount: 0.8, direction: 1, curve: 'linear', attackMs: 30, releaseMs: 120, min: 0, max: 100 },
      { source: 'phase', target: 'drying', amount: 0.5, direction: -1, curve: 'smooth', attackMs: 500, releaseMs: 1500, min: 0, max: 100 },
    ],
  },
]

export function findScene(id: string): AudioScene | undefined {
  return DEFAULT_SCENES.find((s) => s.id === id)
}
