/**
 * Gera os ícones PNG do app (PWA) a partir dos SVGs em public/icons/.
 *
 * Ferramenta de máquina de desenvolvimento — NÃO roda no build. Os PNGs
 * gerados são versionados; rode este script só quando o desenho mudar:
 *
 *   node scripts/make-icons.mjs
 *
 * Usa o Chrome já instalado, em modo headless (sem baixar nada).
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

/** Trabalhos: SVG de origem -> arquivos PNG. */
const jobs = [
  { svg: 'icon.svg', out: 'icon-192.png', size: 192 },
  { svg: 'icon.svg', out: 'icon-512.png', size: 512 },
  { svg: 'icon.svg', out: 'apple-touch-icon.png', size: 180 },
  { svg: 'icon-maskable.svg', out: 'icon-maskable-512.png', size: 512 },
]

mkdirSync(iconsDir, { recursive: true })

for (const job of jobs) {
  const svgPath = join(iconsDir, job.svg)
  const pngPath = join(iconsDir, job.out)
  const htmlPath = join(tmpdir(), `rotroscop-icon-${job.size}.html`)
  const svgUrl = new URL(`file:///${svgPath.replace(/\\/g, '/')}`).href

  writeFileSync(
    htmlPath,
    `<!doctype html><html><head><meta charset="utf-8"><style>
      html,body{margin:0;padding:0;background:transparent;overflow:hidden}
      img{display:block;width:${job.size}px;height:${job.size}px}
    </style></head><body><img src="${svgUrl}" alt=""></body></html>`,
  )

  await run(chrome, [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    '--force-device-scale-factor=1',
    '--default-background-color=00000000',
    '--virtual-time-budget=3000',
    `--window-size=${job.size},${job.size}`,
    `--screenshot=${pngPath}`,
    htmlPath,
  ])

  const png = readFileSync(pngPath)
  const width = png.readUInt32BE(16)
  const height = png.readUInt32BE(20)
  if (width !== job.size || height !== job.size) {
    throw new Error(`${job.out}: esperado ${job.size}x${job.size}, veio ${width}x${height}`)
  }
  console.log(`${job.out}: ${width}x${height}, ${(png.length / 1024).toFixed(1)} KB`)
}
