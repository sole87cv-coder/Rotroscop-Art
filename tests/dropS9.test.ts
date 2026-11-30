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

  // S9.1-1 — o temperamento vem do grave: grave forte = gota grande e
  // calma (0); agudo = pequena e nervosa (1).
  it('grave forte gera gota grande e calma (temperamento 0)', () => {
    const drop = createDropState()
    advanceDropState(drop, 0.016, 2.5, 0.8, 0.5, 0.7, { sub: 0.7, low: 0.8, mid: 0.3, high: 0.1 })
    expect(drop.temperamento).toBe(0)
  })

  it('batida aguda gera gota pequena e nervosa (temperamento 1)', () => {
    const drop = createDropState()
    advanceDropState(drop, 0.016, 2.5, 0.8, 0.5, 0.7, { sub: 0.1, low: 0.2, mid: 0.5, high: 0.7 })
    expect(drop.temperamento).toBe(1)
  })

  it('a sombra nasce sozinha 2.1 s depois da gota, com ~30% da energia', () => {
    const drop = createDropState()
    advanceDropState(drop, 0.016, 2.5, 0.8, 0.5, 0.7, { sub: 0.1, low: 0.2, mid: 0.5, high: 0.7 })
    const energia = drop.energy

    // avança além da hora da sombra (nascimento + 2.1 s), sem som novo
    let clock = 2.5
    for (let i = 1; i <= 200; i++) {
      clock += 0.016
      advanceDropState(drop, 0.016, clock, 0.8, 0, 0, IDLE_AUDIO_FRAME.bands)
    }

    // a sombra reencenou o ciclo: flag marcado e energia reduzida a ~30%
    expect(drop.sombraFeita).toBe(true)
    expect(drop.energy).toBeGreaterThan(0)
    expect(drop.energy).toBeLessThanOrEqual(energia * 0.35 + 0.001)
    expect(drop.x).toBeGreaterThanOrEqual(0.06)
    expect(drop.x).toBeLessThanOrEqual(0.94)
  })

  it('a sombra nasce UMA vez por ciclo: não repete enquanto a gota vive', () => {
    const drop = createDropState()
    advanceDropState(drop, 0.016, 2.5, 0.8, 0.5, 0.7, { sub: 0.1, low: 0.2, mid: 0.5, high: 0.7 })
    let clock = 2.5
    for (let i = 1; i <= 400; i++) {
      clock += 0.016
      advanceDropState(drop, 0.016, clock, 0.8, 0, 0, IDLE_AUDIO_FRAME.bands)
    }
    // se repetisse a cada 2.1 s, a energia cairia a zero em cascata
    expect(drop.sombraFeita).toBe(true)
    expect(drop.energy).toBeGreaterThan(0)
  })

  it('Escuta 0 não gera sombra nem temperamento: o estado só envelhece', () => {
    const drop = createDropState()
    for (let i = 1; i <= 150; i++) {
      advanceDropState(drop, 0.016, i * 0.016, 0, IDLE_AUDIO_FRAME.onsetFlow, 0, IDLE_AUDIO_FRAME.bands)
    }
    expect(drop.energy).toBe(0)
    expect(drop.age).toBeGreaterThan(100)
    expect(drop.temperamento).toBe(0)
  })
})
