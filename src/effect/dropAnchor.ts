/**
 * Proposta 1 — a gota pousa sobre um contorno da imagem captada.
 *
 * Em linguagem simples: antes de soltar a gota, o app dá uma olhada rápida
 * numa versão minúscula (32x32) da cena e escolhe o ponto onde a cor muda
 * mais perto do lugar sorteado. É como pingar tinta em cima do risco do
 * lápis, em vez de pingar no meio do papel em branco.
 *
 * Regra de desempenho: isto roda UMA vez por nascimento de gota (no máximo
 * a cada 1,4 s), nunca por quadro. Não há readPixels na GPU. A imagem é
 * lida por um canvas 2D de 32x32 fora do pipeline WebGL.
 */

export interface DropAnchor {
  /** posição x em uv (0..1) */
  x: number
  /** posição y em uv, com 0 embaixo — mesma convenção do shader `wet` */
  y: number
  /** 0 = imagem chapada (não usar); quanto maior, mais forte a borda */
  strength: number
}

/** Raio de procura em uv: a gota pode se deslocar até perto da borda. */
const RAIO = 0.28
/** Abaixo disso a "borda" é só ruído — melhor manter o sorteio antigo. */
const LIMIAR = 0.12

/** Desempate fixo: duas cenas iguais escolhem o mesmo ponto. */
function jitter(col: number, row: number): number {
  const s = Math.sin(col * 127.1 + row * 311.7) * 43758.5453
  return s - Math.floor(s)
}

/**
 * Escolhe a borda mais forte perto de `(seedX, seedY)`.
 * `rgba` vem de `getImageData` de um canvas 32x32; `width`/`height` são 32.
 * Devolve `strength = 0` se a imagem não tem borda confiável por perto.
 */
export function findEdgeAnchor(
  rgba: Uint8ClampedArray,
  width: number,
  height: number,
  seedX: number,
  seedY: number,
): DropAnchor {
  const semBorda: DropAnchor = { x: seedX, y: seedY, strength: 0 }
  if (width < 2 || height < 2 || rgba.length < width * height * 4) return semBorda

  const luma = new Float32Array(width * height)
  for (let i = 0; i < width * height; i++) {
    const o = i * 4
    const r = rgba[o] ?? 0
    const g = rgba[o + 1] ?? 0
    const b = rgba[o + 2] ?? 0
    luma[i] = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255
  }

  let melhorScore = -1
  let melhorForca = 0
  let melhorX = seedX
  let melhorY = seedY

  for (let row = 0; row < height; row++) {
    const acima = Math.max(0, row - 1)
    const abaixo = Math.min(height - 1, row + 1)
    for (let col = 0; col < width; col++) {
      const esquerda = Math.max(0, col - 1)
      const direita = Math.min(width - 1, col + 1)
      const gx = (luma[row * width + direita] ?? 0) - (luma[row * width + esquerda] ?? 0)
      const gy = (luma[abaixo * width + col] ?? 0) - (luma[acima * width + col] ?? 0)
      const mag = Math.min(1, Math.hypot(gx, gy) * 2.2)
      if (mag <= 0) continue

      // O canvas tem y=0 no topo; o shader tem v=0 embaixo.
      const x = (col + 0.5) / width
      const y = 1 - (row + 0.5) / height
      const dx = x - seedX
      const dy = y - seedY
      const perto = Math.exp(-(dx * dx + dy * dy) / (2 * RAIO * RAIO))
      if (perto < 0.08) continue

      const score = mag * perto * (0.94 + 0.06 * jitter(col, row))
      if (score > melhorScore) {
        melhorScore = score
        melhorForca = mag * perto
        melhorX = x
        melhorY = y
      }
    }
  }

  if (melhorScore < LIMIAR) return semBorda
  return { x: melhorX, y: melhorY, strength: Math.min(1, melhorForca) }
}
