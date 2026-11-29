/**
 * Contrato das configurações salvas: versão, validação e retorno seguro aos
 * padrões. Nada aqui toca em storage — quem persiste é o módulo de ajustes
 * (S2); este arquivo só garante que dados corrompidos nunca entrem no app.
 */

import type { CameraFacing } from './camera'
import type { EffectParams } from './effect'
import { clampEffectParams, DEFAULT_EFFECT_PARAMS } from './effect'
import type { PerfLevelId } from './performance'
import { PERF_LEVELS } from './performance'
import { DEFAULT_LISTEN, LISTEN_LIMIT } from './audio'

export const SETTINGS_VERSION = 1 as const

export interface Settings {
  version: typeof SETTINGS_VERSION
  effect: EffectParams
  /** Escuta (áudio reativo): 0–100, padrão 0. */
  listen: number
  sceneId: string
  perfLevel: 'auto' | PerfLevelId
  cameraFacing: CameraFacing
}

export const DEFAULT_SETTINGS: Settings = {
  version: SETTINGS_VERSION,
  effect: DEFAULT_EFFECT_PARAMS,
  listen: DEFAULT_LISTEN,
  sceneId: 'sonho-sutil',
  perfLevel: 'auto',
  cameraFacing: 'environment',
}

const PERF_CHOICES: readonly string[] = [
  'auto',
  ...Object.keys(PERF_LEVELS),
]
const FACINGS: readonly string[] = ['user', 'environment']

function clampNumber(value: unknown, min: number, max: number): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null
  return Math.min(max, Math.max(min, value))
}

/**
 * Aceita string JSON ou objeto já parseado. Qualquer dado inválido, de versão
 * antiga ou corrompido produz um resultado seguro (padrões + clamps parciais).
 */
export function parseSettings(raw: unknown): Settings {
  let data: unknown = raw
  if (typeof raw === 'string') {
    try {
      data = JSON.parse(raw) as unknown
    } catch {
      return { ...DEFAULT_SETTINGS, effect: { ...DEFAULT_EFFECT_PARAMS } }
    }
  }
  if (typeof data !== 'object' || data === null) {
    return { ...DEFAULT_SETTINGS, effect: { ...DEFAULT_EFFECT_PARAMS } }
  }
  const v = data as Record<string, unknown>
  if (v.version !== SETTINGS_VERSION) {
    // Versão diferente: retorno seguro aos padrões (sem migração em S0).
    return { ...DEFAULT_SETTINGS, effect: { ...DEFAULT_EFFECT_PARAMS } }
  }
  const listen = clampNumber(v.listen, LISTEN_LIMIT.min, LISTEN_LIMIT.max)
  const perfLevel =
    typeof v.perfLevel === 'string' && PERF_CHOICES.includes(v.perfLevel)
      ? (v.perfLevel as 'auto' | PerfLevelId)
      : DEFAULT_SETTINGS.perfLevel
  const cameraFacing =
    typeof v.cameraFacing === 'string' && FACINGS.includes(v.cameraFacing)
      ? (v.cameraFacing as CameraFacing)
      : DEFAULT_SETTINGS.cameraFacing
  return {
    version: SETTINGS_VERSION,
    effect: clampEffectParams(v.effect),
    listen: listen ?? DEFAULT_SETTINGS.listen,
    sceneId: typeof v.sceneId === 'string' ? v.sceneId : DEFAULT_SETTINGS.sceneId,
    perfLevel,
    cameraFacing,
  }
}

export function serializeSettings(settings: Settings): string {
  return JSON.stringify(settings)
}
