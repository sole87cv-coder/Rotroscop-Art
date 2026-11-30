/**
 * Matriz de modulação: aplica fontes de áudio aos alvos do efeito.
 * Interpola valores com attack/release, curva, limites.
 */

import type {
  EffectParams,
  AudioFrame,
  ModSource,
  ModTarget,
  AudioScene,
} from '../contracts'
import { EFFECT_LIMITS } from '../contracts'

// Estado interno de cada rota (para attack/release)
interface RouteState {
  currentValue: number
  targetValue: number
  lastUpdateMs: number
}

const routeStates = new Map<string, RouteState>()

/**
 * Obtém o valor de uma fonte do AudioFrame (normalizado 0-1).
 */
function getSourceValue(frame: AudioFrame, source: ModSource): number {
  switch (source) {
    case 'rms':
      return frame.rms
    case 'peak':
      return frame.peak
    case 'sub':
      return frame.bands.sub
    case 'low':
      return frame.bands.low
    case 'mid':
      return frame.bands.mid
    case 'high':
      return frame.bands.high
    case 'centroid':
      // Normalizar centroid (0-20k Hz → 0-1)
      return Math.min(1, frame.centroidHz / 20000)
    case 'onset':
      return frame.onsetFlow
    case 'phase':
      // Mapear fase para 0-1
      switch (frame.phase) {
        case 'silencio': return 0
        case 'crescendo': return 0.33
        case 'climax': return 0.66
        case 'queda': return 1
      }
    case 'bpm':
      // Normalizar BPM (60-180 → 0-1)
      if (!frame.bpm.value) return 0
      return Math.min(1, (frame.bpm.value - 60) / 120)
    default:
      return 0
  }
}

/**
 * Aplica curva de resposta.
 */
function applyCurve(value: number, curve: 'linear' | 'quadratic' | 'smooth'): number {
  switch (curve) {
    case 'linear':
      return value
    case 'quadratic':
      return value * value
    case 'smooth':
      // Smoothstep
      return value * value * (3 - 2 * value)
    default:
      return value
  }
}

/**
 * Interpola com attack/release.
 */
function lerpWithAttackRelease(
  current: number,
  target: number,
  attackMs: number,
  releaseMs: number,
  dtMs: number
): number {
  if (target > current) {
    // Attack
    const rate = attackMs > 0 ? 1 - Math.exp(-dtMs / attackMs) : 1
    return current + (target - current) * rate
  } else {
    // Release
    const rate = releaseMs > 0 ? 1 - Math.exp(-dtMs / releaseMs) : 1
    return current + (target - current) * rate
  }
}

/**
 * Obtém o limite do alvo (min/max do EffectParams).
 */
function getTargetLimit(target: ModTarget): { min: number; max: number } {
  switch (target) {
    case 'water':
      return EFFECT_LIMITS.water
    case 'dreamTime':
      return EFFECT_LIMITS.dreamTime
    case 'lineMotion':
      return EFFECT_LIMITS.lineMotion
    case 'traceThickness':
      return EFFECT_LIMITS.traceIntensity // traceThickness mapeia para traceIntensity
    case 'drops':
      return EFFECT_LIMITS.traceIntensity
    case 'flow':
      return EFFECT_LIMITS.lineMotion
    case 'drying':
      return EFFECT_LIMITS.water
    case 'paletteMix':
      return { min: 0, max: 1 } // especial: 0-1
    case 'grain':
      return EFFECT_LIMITS.traceIntensity
    default:
      return { min: 0, max: 100 }
  }
}

/**
 * Mapeia ModTarget para chave de EffectParams.
 */
function targetToEffectKey(target: ModTarget): keyof EffectParams | null {
  switch (target) {
    case 'water': return 'water'
    case 'dreamTime': return 'dreamTime'
    case 'lineMotion': return 'lineMotion'
    case 'traceThickness': return 'traceIntensity'
    case 'drops': return 'traceIntensity'
    case 'flow': return 'lineMotion'
    case 'drying': return 'water'
    case 'paletteMix': return null // especial
    case 'grain': return 'traceIntensity'
    default: return null
  }
}

// Chaves numéricas de EffectParams (exclui palette e seed)
type EffectNumericKey = 'traceIntensity' | 'colorLevels' | 'abstraction' | 'lineMotion' | 'water' | 'dreamTime'

function isEffectNumericKey(key: keyof EffectParams): key is EffectNumericKey {
  return key !== 'palette' && key !== 'seed'
}

/**
 * Aplica todas as rotas de uma cena ao EffectParams.
 * Retorna novo objeto EffectParams com modulações aplicadas.
 * listenLevel: 0-100 (0 = sem modulação)
 * dtMs: tempo decorrido desde última chamada (para attack/release)
 */
export function applyModulation(
  baseParams: EffectParams,
  frame: AudioFrame,
  scene: AudioScene,
  listenLevel: number,
  dtMs: number
): EffectParams {
  if (listenLevel <= 0) return baseParams

  const listenNorm = listenLevel / 100
  const out = { ...baseParams }
  const now = performance.now()

  for (const route of scene.routes) {
    const sourceValue = getSourceValue(frame, route.source)
    const curvedValue = applyCurve(sourceValue, route.curve)
    const scaledValue = curvedValue * route.amount * route.direction * listenNorm

    // Limites absolutos da rota
    const { min: routeMin, max: routeMax } = route
    const clampedValue = Math.max(routeMin, Math.min(routeMax, scaledValue))

    // Estado da rota para interpolação temporal
    const routeKey = `${route.source}→${route.target}`
    let state = routeStates.get(routeKey)
    if (!state) {
      state = { currentValue: 0, targetValue: 0, lastUpdateMs: now }
      routeStates.set(routeKey, state)
    }

    state.targetValue = clampedValue
    state.currentValue = lerpWithAttackRelease(
      state.currentValue,
      state.targetValue,
      route.attackMs,
      route.releaseMs,
      dtMs
    )
    state.lastUpdateMs = now

    // Aplica ao parâmetro alvo
    const effectKey = targetToEffectKey(route.target)
    if (effectKey && isEffectNumericKey(effectKey)) {
      const { min, max } = getTargetLimit(route.target)
      const baseValue = out[effectKey] as number
      const modulatedValue = baseValue + state.currentValue
      out[effectKey] = Math.max(min, Math.min(max, modulatedValue))
    }
    // paletteMix e outros especiais seriam tratados no pipeline/shader
  }

  return out
}

/**
 * S5: quanto de cor reativa mandar para a camada de aquarela (0..1).
 * Vale para QUALQUER cena: a voz move a cor mesmo na cena padrão. A rota
 * `paletteMix` das cenas (ex.: Voz) soma por cima, sem criar nova cor.
 * Escuta 0 devolve 0 — é o contrato do visual aprovado.
 */
export function getColorReaction(frame: AudioFrame, listenLevel: number): number {
  if (listenLevel <= 0) return 0
  const listenNorm = listenLevel / 100
  const centroidNorm = Math.min(1, frame.centroidHz / 20000)
  // Curva que satura sem "estourar" no topo: voz fraca ainda acende um pouco,
  // voz cheia chega perto de 1 sem deixar a rota da cena sem espaço.
  const energy = frame.rms * 1.8 + frame.onsetFlow * 1.2 + centroidNorm * 0.5
  const generic = 1 - Math.exp(-energy)
  const routed = getModulationValue('paletteMix')
  return Math.max(0, Math.min(1, generic * listenNorm + routed))
}

/**
 * Limpa estados de rotas antigas (chamar ao trocar cena).
 */
export function clearModulationState(): void {
  routeStates.clear()
}

/**
 * Obtém valor de modulação atual para um alvo (para debug/visualização).
 */
export function getModulationValue(target: ModTarget): number {
  let sum = 0
  for (const [key, state] of routeStates) {
    if (key.endsWith(`→${target}`)) {
      sum += state.currentValue
    }
  }
  return sum
}