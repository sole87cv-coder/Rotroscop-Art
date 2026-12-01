/**
 * Gera a arte da tela inicial (public/hero.svg) — manchas de aquarela estilo
 * Japão antigo, coerentes com o efeito do app (borda pigmentada, halo de
 * água, granulação) e com o logo Tsuki-Tsuru.
 *
 * Ferramenta de máquina de desenvolvimento — NÃO roda no build:
 *
 *   node scripts/make-hero-art.mjs
 *
 * Gera SVG puro (sem dependência), hospedado no app (regra 5).
 */
import { writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const out = join(root, 'public', 'hero.svg')

/** PRNG determinístico (mulberry32) — mesma arte em toda regeneração. */
function mulberry32(seed) {
  return function () {
    let t = (seed += 0x6d2b79f5)
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}
const rnd = mulberry32(20261201)
const r = (a, b) => a + rnd() * (b - a)

/** Cor de tinta aquarelada em oklch-like: matiz, saturação, luminosidade. */
function tinta(h, s, l, a = 0.5) {
  return `hsla(${h.toFixed(0)}, ${s.toFixed(0)}%, ${l.toFixed(0)}%, ${a})`
}

/** Mancha orgânica: blob multi-lobo com dente de papel. */
function blob(cx, cy, raio, lobos, cor, suavidade = 0.9) {
  let d = ''
  const pts = []
  for (let i = 0; i < lobos; i++) {
    const ang = (i / lobos) * Math.PI * 2
    const rr = raio * r(0.62, 1.38)
    pts.push([cx + Math.cos(ang) * rr, cy + Math.sin(ang) * rr])
  }
  // curva fechada suave pelos pontos
  d = `M ${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`
  for (let i = 1; i <= lobos; i++) {
    const p = pts[i % lobos]
    const prev = pts[(i - 1) % lobos]
    const mx = (prev[0] + p[0]) / 2 + r(-suavidade, suavidade) * raio * 0.12
    const my = (prev[1] + p[1]) / 2 + r(-suavidade, suavidade) * raio * 1.1
    d += ` Q ${mx.toFixed(1)} ${my.toFixed(1)} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`
  }
  d += ' Z'
  return `<path d="${d}" fill="${cor}" />`
}

const W = 720
const H = 1280
const defs = []
const body = []

// ---- Papel japonês: tom papel-com-idade, com fibra sutil
defs.push(`<radialGradient id="papel" cx="50%" cy="30%" r="90%">
  <stop offset="0" stop-color="#efe7d8"/>
  <stop offset="0.55" stop-color="#e2d6c2"/>
  <stop offset="1" stop-color="#cfc0a8"/>
</radialGradient>`)
body.push(`<rect width="${W}" height="${H}" fill="url(#papel)"/>`)

// fibra vertical sutil (linhas finíssimas de papel washi)
for (let i = 0; i < 46; i++) {
  const x = rnd() * W
  const y1 = rnd() * H
  const len = r(80, 420)
  body.push(
    `<line x1="${x.toFixed(1)}" y1="${y1.toFixed(1)}" x2="${(x + r(-6, 6)).toFixed(1)}" y2="${(y1 + len).toFixed(1)}" stroke="#00000012" stroke-width="${r(0.5, 1.4).toFixed(2)}"/>`,
  )
}

// granulação: pontos de tinta espalhados (grão do papel)
for (let i = 0; i < 340; i++) {
  const x = rnd() * W
  const y = rnd() * H
  const rr = r(0.4, 2.2)
  const op = r(0.02, 0.07)
  body.push(
    `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="${rr.toFixed(2)}" fill="#4a3b28" fill-opacity="${op.toFixed(3)}"/>`,
  )
}

// ---- Filtro de borda pigmentada + halo de água (coerência com o efeito)
defs.push(`<filter id="poça" x="-40%" y="-40%" width="180%" height="180%">
  <feGaussianBlur in="SourceAlpha" stdDeviation="10" result="bl"/>
  <feFlood flood-color="#000" flood-opacity="0.18" result="sombra"/>
  <feComposite in="sombra" in2="bl" operator="in" result="sh"/>
  <feOffset in="sh" dx="0" dy="6" result="sh2"/>
  <feMerge>
    <feMergeNode in="sh2"/>
    <feMergeNode in="SourceGraphic"/>
  </feMerge>
</filter>`)

// ---- Paleta: indigo aizuri, vermelhão shu, âmbar, verde-musgo, sumi
// (opacidades baixas: manchas se sobrepõem como veladuras de aquarela)
const cores = [
  { h: 218, s: 44, l: 52, a: 0.2 }, // indigo aizuri
  { h: 14, s: 56, l: 56, a: 0.18 }, // vermelhão shu
  { h: 42, s: 52, l: 62, a: 0.18 }, // âmbar ou-do
  { h: 152, s: 30, l: 52, a: 0.16 }, // verde musgo
  { h: 262, s: 32, l: 62, a: 0.14 }, // violeta sonho (paleta do app)
]

// ---- Manchas grandes: composição assimétrica, tipo biombo
// (uma poça maior por região, com halo de água ao redor)
function pocas(n, yMin, yMax, raioMin, raioMax, alphaMul) {
  for (let i = 0; i < n; i++) {
    const cx = r(60, W - 60)
    const cy = r(yMin, yMax)
    const raio = r(raioMin, raioMax)
    const c = cores[Math.floor(rnd() * cores.length)]
    const cor = tinta(c.h, c.s, c.l, c.a * alphaMul)

    // halo de água limpa (backrun): blob maior, quase transparente
    body.push(
      `<g filter="url(#poça)">${blob(cx, cy, raio * 1.5, 9, tinta(c.h, c.s * 0.4, 88, 0.16 * alphaMul))}</g>`,
    )
    // poça principal: três veladuras concêntricas (o centro ganha densidade
    // e a borda fica com o pigmento sedimentado — sem stroke duro)
    body.push(`<g filter="url(#poça)" style="mix-blend-mode:multiply">`)
    body.push(
      blob(
        cx,
        cy,
        raio * 1.08,
        10,
        tinta(c.h, c.s * 0.5, 78, c.a * 0.45 * alphaMul),
      ),
    )
    body.push(
      blob(cx, cy, raio, 10, tinta(c.h, c.s, c.l + 12, c.a * 0.75 * alphaMul)),
    )
    body.push(blob(cx, cy, raio * 0.62, 8, cor))
    // fio escorrendo (drip curto)
    if (rnd() > 0.45) {
      const dx = cx + r(-raio, raio)
      body.push(
        `<path d="M ${dx.toFixed(1)} ${(cy + raio * 0.7).toFixed(1)} q ${r(-4, 4).toFixed(1)} ${r(10, 26).toFixed(1)} ${r(-3, 3).toFixed(1)} ${r(24, 52).toFixed(1)}" stroke="${tinta(c.h, c.s, c.l - 4, 0.4 * alphaMul)}" stroke-width="${r(1.5, 3).toFixed(1)}" fill="none" stroke-linecap="round"/>`,
      )
    }
    body.push(`</g>`)
  }
}

// composição em 3 faixas (tipo biombo de estação): topo claro, meio denso, base densa
pocas(3, 80, 380, 60, 110, 0.8) // topo: leve
pocas(5, 360, 820, 80, 150, 1.0) // meio: denso
pocas(4, 840, 1220, 70, 130, 0.9) // base: denso

// ---- Poças pequenas (salpicos de tinta)
for (let i = 0; i < 16; i++) {
  const cx = r(40, W - 40)
  const cy = r(80, H - 80)
  const rr = r(3, 12)
  const c = cores[Math.floor(rnd() * cores.length)]
  body.push(
    `<g filter="url(#poça)">${blob(cx, cy, rr, 6, tinta(c.h, c.s, c.l, c.a * 0.9))}</g>`,
  )
}

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice">
<defs>${defs.join('\n')}</defs>
${body.join('\n')}
</svg>`

writeFileSync(out, svg)
console.log(`hero.svg gerado: ${(svg.length / 1024).toFixed(1)} KB`)
