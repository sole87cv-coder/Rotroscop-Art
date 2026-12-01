/**
 * Registro do service worker (P1).
 *
 * Só em produção: em `npm run dev` o service worker atrapalharia o
 * recarregamento a quente. Para TESTAR a instalação no laptop use
 * `npm run build && npm run preview` (localhost também é contexto seguro).
 *
 * Caminho e escopo saem de `import.meta.env.BASE_URL`, então funcionam
 * igual no laptop (`/Rotroscop-Art/`) e no Pages — nunca hardcode a URL.
 */

export interface RegistroSwOptions {
  /** Padrão: `import.meta.env.PROD`. */
  producao?: boolean
  /** Padrão: `import.meta.env.BASE_URL` (sempre termina com `/`). */
  baseUrl?: string
  /** Injetável para teste; padrão: `navigator.serviceWorker`. */
  container?: ServiceWorkerContainer | null
  aoRegistrar?: (registro: ServiceWorkerRegistration) => void
  aoFalhar?: (erro: unknown) => void
}

export function registrarServiceWorker(options: RegistroSwOptions = {}): void {
  const producao = options.producao ?? import.meta.env.PROD
  if (!producao) return

  const container =
    options.container ??
    (typeof navigator !== 'undefined' ? navigator.serviceWorker : undefined)
  if (!container) return

  const base = options.baseUrl ?? import.meta.env.BASE_URL
  const url = `${base}sw.js`

  const registrar = (): void => {
    container
      .register(url, { scope: base })
      .then((registro) => options.aoRegistrar?.(registro))
      .catch((erro: unknown) => options.aoFalhar?.(erro))
  }

  // Registrar depois do load não atrasa o primeiro quadro do efeito.
  if (document.readyState === 'complete') registrar()
  else window.addEventListener('load', registrar, { once: true })
}
