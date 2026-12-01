/**
 * Gera os ícones PNG do app (PWA) a partir do logo 2_Tsuki-Tsuru.png.
 *
 * Ferramenta de máquina de desenvolvimento — NÃO roda no build:
 *
 *   node scripts/make-icons-from-logo.mjs
 *
 * Usa o Chrome já instalado, em modo headless (sem baixar nada).
 * O logo é o desenho do V1su4rt; o "S0le" é assinatura discreta do
 * sole87cv, integrada ao estilo aquarela (tinta que sangra do papel).
 */
import { execFile } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { promisify } from 'node:util'

const run = promisify(execFile)
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const iconsDir = join(root, 'public', 'icons')
const designDir = join(root, 'design')
const chromeCandidates = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
]

const chrome = chromeCandidates.find((p) => existsSync(p))
if (!chrome) {
  console.error('Chrome/Edge não encontrado. Instale um navegador Chromium.')
  process.exit(1)
}

/** Logo de origem (desenho do V1su4rt) e destinos no manifest. */
const jobs = [
  { out: 'icon-192.png', size: 192 },
  { out: 'icon-512.png', size: 512 },
  { out: 'apple-touch-icon.png', size: 180 },
  { out: 'icon-maskable-512.png', size: 512, maskable: true },
]

// Logo já vem quadrado; a lua fica no centro-superior.
// Maskable: encolhe para caber na zona segura (círculo central de 80%).
function svgJob(size, maskable) {
  // Logo quadrado com moldura branca embutida: preencho o fundo com o tom
  // do papel do logo e amplio a imagem ~18% para a moldura sair do quadro.
  // Maskable também precisa ampliar: em 68% a moldura branca embutida no
  // PNG reaparece. Em ~96% ela sai do quadro e o guincho segue na zona
  // segura (círculo central de 80%).
  const logoSize = maskable ? 112 : 118 // % da tela
  const offset = (100 - logoSize) / 2
  // Assinatura "S0le" discreta: tinta que sangra, discreta, coerente com aquarela.
  const signSize = maskable ? 4.5 : 6 // % da tela
  const signOffset = maskable ? 21 : 6 // % da tela, do canto inferior direito
  return `<!doctype html><html><head><meta charset="utf-8"><style>
  html,body{margin:0;padding:0;background:transparent;overflow:hidden}
  .root{display:block;width:${size}px;height:${size}px;position:relative;background:#b7c1d6}
  img{display:block;position:absolute;left:${offset}%;top:${offset}%;width:${logoSize}%;height:${logoSize}%;object-fit:cover}
  .sole{
    position:absolute;right:${signOffset}%;bottom:${signOffset}%;
    font-family:'Syne',sans-serif;font-weight:800;
    font-size:${(signSize / 100) * size}px;
    letter-spacing:0.06em;
    color:rgba(43,33,69,0.38);
    line-height:1;
  }
</style></head><body><div class="root">
<img src="./logo-src.png" alt="">
<div class="sole">S0le</div>
</div></body></html>`
}

mkdirSync(iconsDir, { recursive: true })

// Copia o logo para perto do HTML temporário (mesma pasta do tmp) para
// garantir carregamento pelo file:// sem CORS.
const logoSrc = readFileSync(join(designDir, '2_Tsuki-Tsuru.png'))

for (const job of jobs) {
  const htmlPath = join(
    tmpdir(),
    `rotroscop-icon-${job.size}${job.maskable ? '-mask' : ''}.html`,
  )
  const logoTmp = join(tmpdir(), 'logo-src.png')
  writeFileSync(logoTmp, logoSrc)
  writeFileSync(htmlPath, svgJob(job.size, job.maskable))

  await run(chrome, [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    '--force-device-scale-factor=1',
    '--default-background-color=00000000',
    '--allow-file-access-from-files',
    '--virtual-time-budget=3000',
    `--window-size=${job.size},${job.size}`,
    `--screenshot=${join(iconsDir, job.out)}`,
    htmlPath,
  ])

  const png = readFileSync(join(iconsDir, job.out))
  const width = png.readUInt32BE(16)
  const height = png.readUInt32BE(20)
  if (width !== job.size || height !== job.size) {
    throw new Error(
      `${job.out}: esperado ${job.size}x${job.size}, veio ${width}x${height}`,
    )
  }
  console.log(
    `${job.out}: ${width}x${height}, ${(png.length / 1024).toFixed(1)} KB`,
  )
}

console.log(
  'Ícones gerados a partir de design/2_Tsuki-Tsuru.png com assinatura S0le.',
)
