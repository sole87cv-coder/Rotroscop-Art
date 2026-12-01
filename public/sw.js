/**
 * Service worker do Rotroscop-Art (P1 — instalação no dispositivo).
 *
 * REGRA DO PROJETO: toda mudança de runtime sobe o CACHE_VERSION abaixo.
 * O número aparece no README (§11.4) e serve para o navegador trocar o
 * cache antigo pelo novo. v1 = primeiro PWA publicado; v2 = gota ancorada
 * ao contorno da imagem (proposta 1); v3 = logo Tsuki-Tsuru + assinatura S0le;
 * v4 = arte da tela inicial (hero.svg) + proposta 1 aprovada.
 *
 * Estratégia (simples de propósito, sem dependência nova):
 * - instalação: pré-cache do app shell + arquivos com hash (injetados no build);
 * - navegação: rede primeiro, cache do index.html quando offline;
 * - demais arquivos do app: cache primeiro, atualização em segundo plano.
 * Nada de vídeo, câmera ou blob passa por aqui — o app é 100% local.
 */
const CACHE_VERSION = 'v4'
const CACHE_PREFIX = 'rotroscop-art-'
const CACHE_NAME = CACHE_PREFIX + CACHE_VERSION

// Preenchido por scripts/inject-sw-assets.mjs depois do `vite build`.
const BUILD_ASSETS = []

// O que sempre deve existir offline (caminhos relativos ao sw.js).
const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './favicon.png',
  './hero.svg',
]

const PRECACHE = [...SHELL, ...BUILD_ASSETS]
const SCOPE_PATH = new URL('./', self.location).pathname
const SW_PATH = self.location.pathname

self.addEventListener('install', (event) => {
  event.waitUntil(precache().then(() => self.skipWaiting()))
})

self.addEventListener('activate', (event) => {
  event.waitUntil(limparCachesAntigos().then(() => self.clients.claim()))
})

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting()
})

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET') return
  if (request.headers.has('range')) return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (!url.pathname.startsWith(SCOPE_PATH)) return
  if (url.pathname === SW_PATH) return

  if (request.mode === 'navigate') {
    event.respondWith(navegacao(request))
    return
  }
  event.respondWith(arquivo(event))
})

/** Pré-cache tolerante: um 404 não derruba a instalação inteira. */
async function precache() {
  const cache = await caches.open(CACHE_NAME)
  await Promise.all(
    PRECACHE.map(async (url) => {
      try {
        await cache.add(url)
      } catch {
        // arquivo opcional ausente (ex.: fonte trocada): segue sem ele
      }
    }),
  )
}

async function limparCachesAntigos() {
  const nomes = await caches.keys()
  await Promise.all(
    nomes
      .filter((nome) => nome.startsWith(CACHE_PREFIX) && nome !== CACHE_NAME)
      .map((nome) => caches.delete(nome)),
  )
}

/** Navegação: sempre tenta a rede; offline cai no index.html em cache. */
async function navegacao(request) {
  const cache = await caches.open(CACHE_NAME)
  try {
    const resposta = await fetch(request)
    if (resposta && resposta.ok) {
      await cache.put('./index.html', resposta.clone())
    }
    return resposta
  } catch {
    // ignoreVary: o servidor manda `Vary: Origin`; sem isso o cache "erra"
    // o casamento e o app não abre offline.
    const offline =
      (await cache.match('./index.html', { ignoreVary: true })) ||
      (await cache.match('./', { ignoreVary: true }))
    return offline || Response.error()
  }
}

/** Arquivo do app: cache primeiro (rápido), rede atualiza em segundo plano. */
async function arquivo(event) {
  const request = event.request
  const cache = await caches.open(CACHE_NAME)
  // ignoreVary pelo mesmo motivo da navegação (Vary: Origin no servidor).
  const emCache = await cache.match(request, { ignoreVary: true })

  const daRede = fetch(request)
    .then(async (resposta) => {
      if (resposta && resposta.ok && resposta.type === 'basic') {
        await cache.put(request, resposta.clone())
      }
      return resposta
    })
    .catch(() => null)

  if (emCache) {
    event.waitUntil(daRede)
    return emCache
  }
  return (await daRede) || Response.error()
}
