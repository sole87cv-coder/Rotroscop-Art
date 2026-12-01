/**
 * Injeta a lista de arquivos do build dentro de dist/sw.js.
 *
 * Roda DEPOIS do `vite build` (ver script "build" no package.json). O
 * service worker precisa conhecer os nomes com hash (ex.: assets/index-ABC.js)
 * para deixar o app inteiro disponível offline na primeira instalação.
 *
 * Não é um plugin do Vite de propósito: um passo explícito é mais fácil de
 * depurar e não adiciona dependência nova.
 */
import { readFile, readdir, stat, writeFile } from 'node:fs/promises'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const dist = join(root, 'dist')
const swPath = join(dist, 'sw.js')
const marker = 'const BUILD_ASSETS = []'

async function existe(caminho) {
  try {
    await stat(caminho)
    return true
  } catch {
    return false
  }
}

if (!(await existe(swPath))) {
  console.error('dist/sw.js não existe — rode `npm run build` primeiro.')
  process.exit(1)
}

const arquivos = []
for (const pasta of ['assets', 'fonts', 'icons']) {
  const caminho = join(dist, pasta)
  if (!(await existe(caminho))) continue
  for (const nome of await readdir(caminho)) {
    const info = await stat(join(caminho, nome))
    if (!info.isFile()) continue
    // ícones entram no cache sob demanda (instalação); o resto é precache
    if (pasta === 'icons') continue
    // só o que o app consome de verdade (licenças .txt ficam de fora)
    if (!/\.(js|css|woff2|ttf)$/i.test(nome)) continue
    arquivos.push(`./${pasta}/${nome}`)
  }
}

arquivos.sort()

const sw = await readFile(swPath, 'utf8')
if (!sw.includes(marker)) {
  console.error('Marcador de precache não encontrado em dist/sw.js.')
  process.exit(1)
}

await writeFile(
  swPath,
  sw.replace(marker, `const BUILD_ASSETS = ${JSON.stringify(arquivos, null, 2)}`),
)
console.log(`sw.js: ${arquivos.length} arquivo(s) no pré-cache`)
for (const arquivo of arquivos) console.log(`  ${arquivo}`)
