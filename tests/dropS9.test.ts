/**
 * S9 — o ciclo da gota é guiado pelo tempo real e por batidas fortes.
 * Escuta 0 (sem cor reativa) não pode criar gota: é a regra do visual aprovado.
 */
import { describe, expect, it } from 'vitest'

import { IDLE_AUDIO_FRAME } from '../src/contracts'
import { advanceDropState, createDropState } from '../src/effect/pipeline'

describe('S9 — gota que cai e seca', () => {
  it('Escuta 0 nunca cria gota: o estado só envelhece', () => {
    const drop = createDropState()
    const x = drop.x
    const landY = drop.landY

    for (let i = 1; i <= 10; i++) {
      advanceDropState(drop, 0.016, i * 0.016, 0, IDLE_AUDIO_FRAME.onsetFlow, 0, IDLE_AUDIO_FRAME.bands)
    }

    expect(drop.age).toBeGreaterThan(99)
    expect(drop.energy).toBe(0)
    expect(drop.x).toBe(x)
    expect(drop.landY).toBe(landY)
    expect(drop.nextAt).toBe(0)
  })

  it('uma batida forte com cor reativa faz nascer a gota', () => {
    const drop = createDropState()
    advanceDropState(drop, 0.016, 2.5, 0.8, 0.5, 0.7, { sub: 0.4, low: 0.6, mid: 0.2, high: 0.1 })

    expect(drop.age).toBe(0)
    expect(drop.energy).toBeGreaterThan(0)
    expect(drop.energy).toBeLessThanOrEqual(1)
    expect(drop.x).toBeGreaterThanOrEqual(0.12)
    expect(drop.x).toBeLessThanOrEqual(0.88)
    expect(drop.landY).toBeGreaterThanOrEqual(0.2)
    expect(drop.landY).toBeLessThanOrEqual(0.78)
    expect(drop.nextAt).toBeCloseTo(3.9)
  })

  it('batidas seguidas não reiniciam a gota antes do intervalo', () => {
    const drop = createDropState()
    advanceDropState(drop, 0.016, 2.5, 0.8, 0.5, 0.7, IDLE_AUDIO_FRAME.bands)
    const x = drop.x
    const landY = drop.landY

    advanceDropState(drop, 0.016, 2.6, 0.8, 0.6, 0.8, IDLE_AUDIO_FRAME.bands)

    expect(drop.age).toBeCloseTo(0.016)
    expect(drop.x).toBe(x)
    expect(drop.landY).toBe(landY)
  })

  it('a gota seca com o tempo sem precisar de mais som', () => {
    const drop = createDropState()
    advanceDropState(drop, 0.016, 2.5, 0.8, 0.5, 0.7, IDLE_AUDIO_FRAME.bands)

    for (let i = 1; i <= 100; i++) {
      advanceDropState(drop, 0.016, 2.5 + i * 0.016, 0.8, 0, 0, IDLE_AUDIO_FRAME.bands)
    }

    expect(drop.age).toBeGreaterThan(1.6)
    expect(drop.age).toBeLessThan(4.2)
  })
})
