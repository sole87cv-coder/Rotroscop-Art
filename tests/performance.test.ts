/**
 * Testes do medidor e do modo adaptativo (S1). As regras vêm de
 * contracts/performance.ts: degradar abaixo de 24 fps por 2 s, recuperar com
 * histerese. Números aqui são SIMULAÇÕES determinísticas, não medições reais.
 */
import { describe, expect, it } from 'vitest'

import { AdaptiveController, FpsMeter } from '../src/performance/fpsMeter'
import { hexToRgb, paletteById, paletteUniform } from '../src/effect/palettes'

describe('FpsMeter', () => {
  it('precisa de 12 amostras antes de reportar', () => {
    const m = new FpsMeter()
    for (let i = 0; i < 10; i++) m.frame(i * 40)
    expect(m.fps()).toBeNull()
    expect(m.p95FrameMs()).toBeNull()
  })

  it('fps ≈ 25 com intervalos de 40 ms', () => {
    const m = new FpsMeter()
    for (let i = 0; i < 60; i++) m.frame(i * 40)
    expect(m.fps()).toBeCloseTo(25, 0)
    expect(m.p95FrameMs()).toBeCloseTo(40, 0)
  })

  it('janela deslizante esquece o passado', () => {
    const m = new FpsMeter()
    for (let i = 0; i < 200; i++) m.frame(i * 10) // 100 fps no início
    for (let i = 0; i < 130; i++) m.frame(2000 + i * 50) // depois 20 fps
    expect(m.fps()).toBeLessThan(25)
  })
})

describe('AdaptiveController', () => {
  it('degrada após 2 s abaixo de 24 fps', () => {
    const a = new AdaptiveController('alto')
    expect(a.update(20, 0)?.changed).toBe(false)
    expect(a.update(20, 1000)?.changed).toBe(false)
    const d = a.update(20, 2100)
    expect(d?.changed).toBe(true)
    expect(d?.level).toBe('medio')
  })

  it('não degrada abaixo de leve', () => {
    const a = new AdaptiveController('leve')
    a.update(10, 0)
    expect(a.update(10, 3000)?.level).toBe('leve')
  })

  it('zona morta (24–27 fps) não muda nada', () => {
    const a = new AdaptiveController('medio')
    a.update(25, 100)
    expect(a.update(25, 5000)?.changed).toBe(false)
    expect(a.update(25, 9000)?.changed).toBe(false)
  })

  it('recupera só com folga de histerese (27+ fps por 4 s)', () => {
    const a = new AdaptiveController('leve')
    a.update(30, 100) // marca o início da folga
    expect(a.update(30, 2000)?.changed).toBe(false)
    const up = a.update(30, 4200) // 4100 ms de folga
    expect(up?.changed).toBe(true)
    expect(up?.level).toBe('medio')
  })
})

describe('paletas', () => {
  it('hexToRgb converte Laranja-Tinta', () => {
    const [r, g, b] = hexToRgb('#F25C3B')
    expect(r).toBeCloseTo(0.949, 2)
    expect(g).toBeCloseTo(0.361, 2)
    expect(b).toBeCloseTo(0.231, 2)
  })

  it('Vigília tem 0 cores de paleta; as outras, 7–8', () => {
    expect(paletteById('vigilia').hex).toHaveLength(0)
    expect(paletteById('sonho-violeta').hex.length).toBeGreaterThanOrEqual(7)
    expect(paletteUniform(paletteById('tinta-e-giz')).length).toBe(48)
  })

  it('paletteUniform reaproveita o buffer (nada é alocado por quadro)', () => {
    const buf = new Float32Array(48)
    expect(paletteUniform(paletteById('tinta-e-giz'), buf)).toBe(buf)
    expect(buf[0]).toBeCloseTo(0.075, 2) // #13 → 19/255
  })

  it('id desconhecido cai na Vigília (retorno seguro)', () => {
    // @ts-expect-error teste de robustez em dado externo
    expect(paletteById('neon').id).toBe('vigilia')
  })
})
