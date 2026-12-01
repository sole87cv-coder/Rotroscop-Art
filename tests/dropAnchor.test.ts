/**
 * Proposta 1 — a gota pousa sobre o contorno da imagem captada.
 * Regras provadas aqui: imagem chapada não move a gota; borda perto do
 * sorteio atrai a gota; Escuta 0 continua sem gota mesmo com uma borda.
 */
import { describe, expect, it } from 'vitest'

import { IDLE_AUDIO_FRAME } from '../src/contracts'
import { findEdgeAnchor } from '../src/effect/dropAnchor'
import { advanceDropState, applyDropAnchor, createDropState } from '../src/effect/pipeline'

const TAM = 32

function imagem(pintar: (col: number, row: number) => number): Uint8ClampedArray {
  const rgba = new Uint8ClampedArray(TAM * TAM * 4)
  for (let row = 0; row < TAM; row++) {
    for (let col = 0; col < TAM; col++) {
      const o = (row * TAM + col) * 4
      const v = Math.round(pintar(col, row) * 255)
      rgba[o] = v
      rgba[o + 1] = v
      rgba[o + 2] = v
      rgba[o + 3] = 255
    }
  }
  return rgba
}

const chapada = imagem(() => 0.5)
const comBorda = imagem((col) => (col >= 20 ? 0.9 : 0.1))
const bordaLonge = imagem((col) => (col >= 31 ? 0.9 : 0.1))

describe('proposta 1 — âncora da gota no contorno', () => {
  it('imagem chapada não atrai a gota (mantém o ponto sorteado)', () => {
    const anchor = findEdgeAnchor(chapada, TAM, TAM, 0.42, 0.63)
    expect(anchor.strength).toBe(0)
    expect(anchor.x).toBe(0.42)
    expect(anchor.y).toBe(0.63)
  })

  it('borda vertical perto do sorteio atrai a gota para a linha de cor', () => {
    const anchor = findEdgeAnchor(comBorda, TAM, TAM, 0.5, 0.5)
    expect(anchor.strength).toBeGreaterThan(0.12)
    // a transição está entre as colunas 19 e 20 de 32
    expect(anchor.x).toBeGreaterThan(0.58)
    expect(anchor.x).toBeLessThan(0.67)
    expect(Math.abs(anchor.y - 0.5)).toBeLessThan(0.04)
  })

  it('borda distante demais não puxa a gota para longe da cena', () => {
    const anchor = findEdgeAnchor(bordaLonge, TAM, TAM, 0.05, 0.5)
    expect(anchor.strength).toBe(0)
  })

  it('mesma imagem escolhe a mesma borda (sem sorteado escondido)', () => {
    const a = findEdgeAnchor(comBorda, TAM, TAM, 0.5, 0.5)
    const b = findEdgeAnchor(comBorda, TAM, TAM, 0.5, 0.5)
    expect(b).toEqual(a)
  })

  it('a âncora forte troca o ponto da gota; a fraca deixa o sorteio', () => {
    const forte = findEdgeAnchor(comBorda, TAM, TAM, 0.5, 0.5)
    const fraco = findEdgeAnchor(chapada, TAM, TAM, 0.5, 0.5)

    const gotaForte = createDropState()
    applyDropAnchor(gotaForte, forte, 'gota', 2.5)
    expect(gotaForte.x).toBeGreaterThan(0.58)
    expect(gotaForte.x).toBeLessThan(0.67)
    expect(gotaForte.landY).toBeGreaterThanOrEqual(0.2)
    expect(gotaForte.landY).toBeLessThanOrEqual(0.78)

    const gotaFraca = createDropState()
    applyDropAnchor(gotaFraca, fraco, 'gota', 2.5)
    expect(gotaFraca.x).toBe(0.5)
    expect(gotaFraca.landY).toBe(0.45)
  })

  it('a batida com âncora nasce na borda sem mudar energia, som ou intervalo', () => {
    const gota = createDropState()
    const anchor = findEdgeAnchor(comBorda, TAM, TAM, 0.5, 0.5)
    const birth = advanceDropState(
      gota,
      0.016,
      2.5,
      0.8,
      0.5,
      0.7,
      { sub: 0.4, low: 0.6, mid: 0.2, high: 0.1 },
      anchor,
    )

    expect(birth).toBe('gota')
    expect(gota.x).toBeGreaterThan(0.58)
    expect(gota.x).toBeLessThan(0.67)
    expect(gota.energy).toBeGreaterThan(0)
    expect(gota.temperamento).toBe(0)
    expect(gota.nextAt).toBeCloseTo(3.9)
  })

  it('Escuta 0 não cria gota nem consome a borda encontrada', () => {
    const gota = createDropState()
    const anchor = findEdgeAnchor(comBorda, TAM, TAM, 0.5, 0.5)
    for (let i = 1; i <= 10; i++) {
      const birth = advanceDropState(
        gota,
        0.016,
        i * 0.016,
        0,
        IDLE_AUDIO_FRAME.onsetFlow,
        0,
        IDLE_AUDIO_FRAME.bands,
        anchor,
      )
      expect(birth).toBeNull()
    }
    expect(gota.energy).toBe(0)
    expect(gota.x).toBe(0.5)
    expect(gota.landY).toBe(0.45)
    expect(gota.nextAt).toBe(0)
  })
})
