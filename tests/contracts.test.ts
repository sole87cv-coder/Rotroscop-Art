/**
 * Testes exigidos pelo prompt mestre: cálculos, contratos, estados e
 * configurações. Os números esperados são os mesmos do PLANO.md §4
 * (estimativas calculadas — medições reais virão no S1).
 */
import { describe, expect, it } from 'vitest'

import {
  DEFAULT_SCENES,
  IDLE_AUDIO_FRAME,
  clampEffectParams,
  DEFAULT_EFFECT_PARAMS,
  EFFECT_LIMITS,
  canTransitionCamera,
  isEffectParams,
  extensionForMime,
  pickRecorderMime,
  ADAPTIVE_RULES,
  BUDGET_BUFFER_COUNT,
  PERF_LEVELS,
  RGBA16F_BYTES_PER_PIXEL,
  RGBA8_BYTES_PER_PIXEL,
  bufferMemoryMb,
  frameBudgetMs,
  gpuReadsPerSecond,
  recordingSizeMb,
  DEFAULT_SETTINGS,
  SETTINGS_VERSION,
  parseSettings,
  serializeSettings,
  DEFAULT_STAGE_GESTURE_CONFIG,
  isStageMode,
  clampStageMode,
} from '../src/contracts'

describe('efeito: faixas e padrões', () => {
  it('todos os padrões estão dentro das faixas', () => {
    for (const key of Object.keys(EFFECT_LIMITS)) {
      const limit = EFFECT_LIMITS[key as keyof typeof EFFECT_LIMITS]
      const value = DEFAULT_EFFECT_PARAMS[key as keyof typeof DEFAULT_EFFECT_PARAMS]
      expect(typeof value).toBe('number')
      expect(value as number).toBeGreaterThanOrEqual(limit.min)
      expect(value as number).toBeLessThanOrEqual(limit.max)
    }
  })

  it('clampEffectParams restringe valores fora da faixa', () => {
    const out = clampEffectParams({
      ...DEFAULT_EFFECT_PARAMS,
      traceIntensity: 200,
      colorLevels: 2,
    })
    expect(out.traceIntensity).toBe(100)
    expect(out.colorLevels).toBe(4)
  })

  it('isEffectParams rejeita lixo e aceita o padrão', () => {
    expect(isEffectParams(DEFAULT_EFFECT_PARAMS)).toBe(true)
    expect(isEffectParams(null)).toBe(false)
    expect(isEffectParams({ ...DEFAULT_EFFECT_PARAMS, palette: 'neon' })).toBe(
      false,
    )
    expect(
      isEffectParams({ ...DEFAULT_EFFECT_PARAMS, water: Number.NaN }),
    ).toBe(false)
  })

  it('seed é fixa no padrão (determinismo)', () => {
    expect(DEFAULT_EFFECT_PARAMS.seed).toBe(
      clampEffectParams({}).seed,
    )
  })
})

describe('câmera: máquina de estados', () => {
  it('permite transições válidas', () => {
    expect(canTransitionCamera('desligada', 'pedindo-permissao')).toBe(true)
    expect(canTransitionCamera('pedindo-permissao', 'ativa')).toBe(true)
    expect(canTransitionCamera('ativa', 'ativa')).toBe(true) // troca de câmera
    expect(canTransitionCamera('ativa', 'interrompida')).toBe(true)
    expect(canTransitionCamera('interrompida', 'ativa')).toBe(true)
    expect(canTransitionCamera('erro', 'pedindo-permissao')).toBe(true)
  })

  it('impede transições inválidas', () => {
    expect(canTransitionCamera('desligada', 'ativa')).toBe(false)
    expect(canTransitionCamera('ativa', 'pedindo-permissao')).toBe(false)
    expect(canTransitionCamera('erro', 'ativa')).toBe(false)
    expect(canTransitionCamera('pedindo-permissao', 'interrompida')).toBe(false)
  })
})

describe('desempenho: fórmulas do plano', () => {
  it('orçamento de quadro: 24 fps → 31,25 ms; 30 fps → 25 ms', () => {
    expect(frameBudgetMs(24)).toBeCloseTo(31.25, 2)
    expect(frameBudgetMs(30)).toBeCloseTo(25, 2)
  })

  it('memória: 720×1280 RGBA8 = 3,69 MB/buffer; 8 buffers = 29,5 MB', () => {
    expect(
      bufferMemoryMb(720, 1280, RGBA8_BYTES_PER_PIXEL, 1),
    ).toBeCloseTo(3.69, 2)
    expect(
      bufferMemoryMb(720, 1280, RGBA8_BYTES_PER_PIXEL, BUDGET_BUFFER_COUNT),
    ).toBeCloseTo(29.5, 1)
    expect(
      bufferMemoryMb(720, 1280, RGBA16F_BYTES_PER_PIXEL, BUDGET_BUFFER_COUNT),
    ).toBeCloseTo(59, 1)
  })

  it('carga de GPU: 720×1280×40×24 ≈ 885 milhões/s', () => {
    expect(
      gpuReadsPerSecond(720, 1280, PERF_LEVELS.alto.textureReadsPerPixel, 24),
    ).toBeCloseTo(884_736_000, -3)
  })

  it('gravação: 8 Mbps × 60 s = 60 MB', () => {
    expect(recordingSizeMb(8, 60)).toBe(60)
  })

  it('regras adaptativas: degrada abaixo de 24 fps por 2 s', () => {
    expect(ADAPTIVE_RULES.degradeBelowFps).toBe(24)
    expect(ADAPTIVE_RULES.degradeAfterMs).toBe(2000)
    expect(ADAPTIVE_RULES.degradeOrder[0]).toBe('diffusion')
  })
})

describe('captura: escolha de formato', () => {
  it('prefere MP4 quando suportado', () => {
    const mime = pickRecorderMime((m) => m.startsWith('video/mp4'))
    expect(mime).toBe('video/mp4;codecs=avc1.42E01E')
    expect(extensionForMime(mime!)).toBe('mp4')
  })

  it('cai para WebM e depois null', () => {
    expect(pickRecorderMime((m) => m.startsWith('video/webm'))).toBe(
      'video/webm;codecs=vp9',
    )
    expect(pickRecorderMime(() => false)).toBeNull()
  })
})

describe('configurações: versão, validação, retorno seguro', () => {
  it('round-trip preserva valores', () => {
    const text = serializeSettings(DEFAULT_SETTINGS)
    expect(parseSettings(text)).toEqual(DEFAULT_SETTINGS)
  })

  it('JSON corrompido → padrões', () => {
    expect(parseSettings('{isso não é json')).toEqual(DEFAULT_SETTINGS)
    expect(parseSettings(null)).toEqual(DEFAULT_SETTINGS)
    expect(parseSettings(42)).toEqual(DEFAULT_SETTINGS)
  })

  it('versão diferente → padrões', () => {
    const old = { ...DEFAULT_SETTINGS, version: 99 }
    expect(parseSettings(old)).toEqual(DEFAULT_SETTINGS)
    expect(SETTINGS_VERSION).toBe(1)
  })

  it('campos inválidos são clampados, não descartados', () => {
    const out = parseSettings({
      version: SETTINGS_VERSION,
      effect: { ...DEFAULT_EFFECT_PARAMS, water: 150 },
      listen: 500,
      perfLevel: 'ultra',
      cameraFacing: 'frontal',
    })
    expect(out.effect.water).toBe(100)
    expect(out.listen).toBe(100)
    expect(out.perfLevel).toBe('auto')
    expect(out.cameraFacing).toBe('environment')
  })
})

describe('áudio: cenas e quadro ocioso', () => {
  it('Sonho Sutil varia no máximo 20%', () => {
    const sutil = DEFAULT_SCENES.find((s) => s.id === 'sonho-sutil')
    expect(sutil).toBeDefined()
    for (const route of sutil!.routes) {
      expect(route.amount).toBeLessThanOrEqual(0.2)
    }
  })

  it('todas as 5 cenas propostas existem com rotas válidas', () => {
    expect(DEFAULT_SCENES.map((s) => s.id)).toEqual([
      'sonho-sutil',
      'concerto',
      'pista',
      'voz',
      'performance',
    ])
    for (const scene of DEFAULT_SCENES) {
      for (const route of scene.routes) {
        expect(route.amount).toBeGreaterThanOrEqual(0)
        expect(route.amount).toBeLessThanOrEqual(1)
        expect(route.min).toBeLessThan(route.max)
      }
    }
  })

  it('Escuta 0: quadro ocioso é neutro (não altera imagem)', () => {
    expect(IDLE_AUDIO_FRAME.rms).toBe(0)
    expect(IDLE_AUDIO_FRAME.onsetFlow).toBe(0)
    expect(IDLE_AUDIO_FRAME.phase).toBe('silencio')
  })
})

describe('palco: modos e gestos', () => {
  it('configuração padrão de gestos bate com o plano', () => {
    expect(DEFAULT_STAGE_GESTURE_CONFIG.enterLongPressMs).toBe(300)
    expect(DEFAULT_STAGE_GESTURE_CONFIG.exitLongPressMs).toBe(500)
    expect(DEFAULT_STAGE_GESTURE_CONFIG.exitSwipePx).toBe(60)
    expect(DEFAULT_STAGE_GESTURE_CONFIG.safeAreaInsetPx).toBe(32)
  })

  it('isStageMode aceita apenas visor e palco', () => {
    expect(isStageMode('visor')).toBe(true)
    expect(isStageMode('palco')).toBe(true)
    expect(isStageMode('outro')).toBe(false)
    expect(isStageMode(null)).toBe(false)
  })

  it('clampStageMode retorna padrão para valores inválidos', () => {
    expect(clampStageMode('visor')).toBe('visor')
    expect(clampStageMode('palco')).toBe('palco')
    expect(clampStageMode('invalido')).toBe('visor')
    expect(clampStageMode(123)).toBe('visor')
  })
})
