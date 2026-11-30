import type { PaletteId } from '../contracts'

/**
 * Paletas [proposta] do PLANO.md §5, em hex. São dados de efeito, não de UI:
 * o shader quantize recebe até 16 cores como uniform array.
 * paperTint = 1 usa papel tingido no acabamento (paletas escuras).
 */
export interface PaletteDef {
  id: PaletteId
  name: string
  /** Hex das cores; vazio = Vigília (cores da cena). */
  hex: readonly string[]
  paperTint: 0 | 1
}

export const PALETTES: readonly PaletteDef[] = [
  { id: 'vigilia', name: 'Vigília', hex: [], paperTint: 0 },
  {
    id: 'sonho-violeta',
    name: 'Sonho Violeta',
    hex: ['#1B1530', '#2E2450', '#5A4585', '#9B7FD4', '#C9BCEB', '#EFD9A7', '#F5F1E6', '#131318'],
    paperTint: 1,
  },
  {
    id: 'ambar-campo',
    name: 'Âmbar de Campo',
    hex: ['#241B10', '#4A3A22', '#8A6A3B', '#C99A54', '#EFD9A7', '#F5EFD9', '#F5F1E6', '#131318'],
    paperTint: 0,
  },
  {
    id: 'trem-noturno',
    name: 'Trem Noturno',
    hex: ['#0D1117', '#1C2635', '#33465C', '#556E85', '#8FA6B8', '#F25C3B', '#EFD9A7', '#F5F1E6'],
    paperTint: 1,
  },
  {
    id: 'tinta-e-giz',
    name: 'Tinta e Giz',
    hex: ['#131318', '#32323E', '#5B5B66', '#8B8B96', '#C9C4B8', '#F5F1E6', '#F25C3B'],
    paperTint: 0,
  },
]

export function paletteById(id: PaletteId): PaletteDef {
  const found = PALETTES.find((p) => p.id === id)
  // nunca lança: cair na Vigília é o retorno seguro
  return found ?? PALETTES[0]!
}

/** hex "#RRGGBB" → [r,g,b] em 0..1 */
export function hexToRgb(hex: string): [number, number, number] {
  const v = parseInt(hex.slice(1), 16)
  return [((v >> 16) & 255) / 255, ((v >> 8) & 255) / 255, (v & 255) / 255]
}

/**
 * Achata as cores da paleta para o uniform vec3 uPalette[16].
 * `out` opcional evita alocar 48 floats a cada quadro no pipeline.
 */
export function paletteUniform(def: PaletteDef, out = new Float32Array(48)): Float32Array<ArrayBuffer> {
  out.fill(0)
  let i = 0
  for (const hex of def.hex) {
    if (i >= 16) break
    const [r, g, b] = hexToRgb(hex)
    out[i * 3] = r
    out[i * 3 + 1] = g
    out[i * 3 + 2] = b
    i++
  }
  return out
}
