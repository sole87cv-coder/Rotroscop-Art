/**
 * P1 — instalação no dispositivo (PWA).
 *
 * Regra do projeto: CELULAR é o alvo final; LAPTOP é só teste visual.
 * A oferta abaixo não escolhe dispositivo — ela apenas descreve o que o
 * navegador permite naquele aparelho:
 *
 * - `pronto`      → o navegador entregou o prompt nativo (Android/desktop);
 * - `ios-manual`  → iPhone/iPad: instrução "Compartilhar → Adicionar…";
 * - `manual`      → celular sem prompt: instrução do menu do navegador;
 * - `instalado`   → já aberto como app (standalone);
 * - `indisponivel`→ desktop sem prompt: nada a mostrar (teste visual).
 *
 * O estado é guardado fora do React (o evento `beforeinstallprompt` pode
 * chegar antes do React montar) e lido com `useSyncExternalStore`.
 */

export type InstallOffer =
  | 'instalado'
  | 'pronto'
  | 'ios-manual'
  | 'manual'
  | 'indisponivel'

export interface InstallSnapshot {
  offer: InstallOffer
  /** true quando há um prompt nativo guardado para usar. */
  canPrompt: boolean
}

export interface InstallEnvironment {
  userAgent: string
  /** Já roda como app instalado (display-mode standalone / iOS). */
  standalone: boolean
  /** O navegador entregou `beforeinstallprompt`. */
  canPrompt: boolean
  /** iPadOS se passa por Macintosh; toques > 1 revelam o tablet. */
  maxTouchPoints?: number
}

/** iPhone/iPad (inclui iPadOS, que se anuncia como Macintosh). */
export function ehIos(userAgent: string, maxTouchPoints = 0): boolean {
  if (/iphone|ipad|ipod/i.test(userAgent)) return true
  return /macintosh/i.test(userAgent) && maxTouchPoints > 1
}

/** Celular/tablet — o alvo final do app. */
export function ehCelular(userAgent: string): boolean {
  return /android|iphone|ipad|ipod|mobile|silk/i.test(userAgent)
}

/** Decisão pura: o que oferecer na tela inicial. */
export function resolverOferta(ambiente: InstallEnvironment): InstallOffer {
  if (ambiente.standalone) return 'instalado'
  if (ambiente.canPrompt) return 'pronto'
  if (ehIos(ambiente.userAgent, ambiente.maxTouchPoints)) return 'ios-manual'
  if (ehCelular(ambiente.userAgent)) return 'manual'
  return 'indisponivel'
}

/** Evento não tipado no DOM lib do TypeScript. */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform?: string }>
}

type Ouvinte = () => void

let promptGuardado: BeforeInstallPromptEvent | null = null
let listenersLigados = false
const ouvintes = new Set<Ouvinte>()
let snapshot: InstallSnapshot = { offer: 'indisponivel', canPrompt: false }

function modoApp(): boolean {
  if (typeof window === 'undefined') return false
  const iosStandalone =
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  let displayStandalone = false
  try {
    displayStandalone =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(display-mode: standalone)').matches
  } catch {
    // navegador sem matchMedia: segue pelo flag do iOS
  }
  return iosStandalone || displayStandalone
}

function calcularSnapshot(): InstallSnapshot {
  return {
    canPrompt: promptGuardado !== null,
    offer: resolverOferta({
      userAgent: navigator.userAgent,
      standalone: modoApp(),
      canPrompt: promptGuardado !== null,
      maxTouchPoints: navigator.maxTouchPoints,
    }),
  }
}

function atualizar(): void {
  const novo = calcularSnapshot()
  const mudou =
    novo.offer !== snapshot.offer || novo.canPrompt !== snapshot.canPrompt
  snapshot = novo
  if (mudou) for (const ouvinte of ouvintes) ouvinte()
}

/**
 * Liga os eventos uma única vez. Chamado no import do módulo (o prompt pode
 * chegar antes do React montar) e é idempotente.
 */
export function ligarEventosDeInstalacao(): void {
  if (listenersLigados || typeof window === 'undefined') return
  listenersLigados = true

  window.addEventListener('beforeinstallprompt', (evento) => {
    // Sem preventDefault, o Chrome mostra a faixa dele; queremos o botão nosso.
    evento.preventDefault()
    promptGuardado = evento as BeforeInstallPromptEvent
    atualizar()
  })

  window.addEventListener('appinstalled', () => {
    promptGuardado = null
    atualizar()
  })

  try {
    const mq = window.matchMedia?.('(display-mode: standalone)')
    mq?.addEventListener?.('change', atualizar)
  } catch {
    // sem matchMedia: sem escuta de mudança, sem estrago
  }

  atualizar()
}

ligarEventosDeInstalacao()

export function getInstallSnapshot(): InstallSnapshot {
  return snapshot
}

export function subscribeInstall(ouvinte: Ouvinte): () => void {
  ouvintes.add(ouvinte)
  return () => {
    ouvintes.delete(ouvinte)
  }
}

export type ResultadoInstalacao = 'aceito' | 'recusado' | 'indisponivel'

/** Abre o prompt nativo. Sem prompt guardado, devolve `indisponivel`. */
export async function solicitarInstalacao(): Promise<ResultadoInstalacao> {
  const evento = promptGuardado
  if (!evento) return 'indisponivel'

  // O evento só pode ser usado uma vez: solta antes de abrir.
  promptGuardado = null
  try {
    await evento.prompt()
    const escolha = await evento.userChoice
    atualizar()
    return escolha.outcome === 'accepted' ? 'aceito' : 'recusado'
  } catch {
    atualizar()
    return 'indisponivel'
  }
}
