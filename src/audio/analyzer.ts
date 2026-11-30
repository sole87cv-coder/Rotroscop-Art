/**
 * Análise de áudio em tempo real via Web Audio API.
 * Produz AudioFrame a cada quadro (rms, peak, 4 bandas, centroid, onset, phase, bpm).
 * Sem dependências externas — só APIs nativas.
 */

import type {
  AudioFrame,
  AudioBands,
  DynamicPhase,
  BpmEstimate,
} from '../contracts'
import { IDLE_AUDIO_FRAME } from '../contracts'

// Configuração das bandas de frequência (Hz)
const BAND_RANGES: Array<{ name: keyof AudioBands; minHz: number; maxHz: number }> = [
  { name: 'sub', minHz: 20, maxHz: 80 },
  { name: 'low', minHz: 80, maxHz: 250 },
  { name: 'mid', minHz: 250, maxHz: 4000 },
  { name: 'high', minHz: 4000, maxHz: 20000 },
]

// FFT size (precisa ser potência de 2). 1024 dá resolução ~43 Hz @ 48kHz
const FFT_SIZE = 1024
const SMOOTHING_TIME_CONSTANT = 0.8

// Histórico para onset detection e BPM
const ONSET_HISTORY_SIZE = 43 // ~1s @ 43 fps
const BPM_HISTORY_SIZE = 100 // ~2.3s

interface AudioAnalyzerState {
  audioContext: AudioContext | null
  analyser: AnalyserNode | null
  mediaStreamSource: MediaStreamAudioSourceNode | null
  frequencyData: Uint8Array
  timeDomainData: Uint8Array
  prevFrequencyData: Uint8Array
  // Histórico para onset flow
  onsetHistory: number[]
  // Histórico para BPM
  peakTimestamps: number[]
  lastPeakTime: number
  // Phase detection
  prevRms: number
  rmsHistory: number[]
  // Último quadro calculado — usado só pelo painel de diagnóstico (?diag=1).
  lastFrame: AudioFrame | null
}

let state: AudioAnalyzerState = {
  audioContext: null,
  analyser: null,
  mediaStreamSource: null,
  frequencyData: new Uint8Array(FFT_SIZE / 2),
  timeDomainData: new Uint8Array(FFT_SIZE),
  prevFrequencyData: new Uint8Array(FFT_SIZE / 2),
  onsetHistory: [],
  peakTimestamps: [],
  lastPeakTime: 0,
  prevRms: 0,
  rmsHistory: [],
  lastFrame: null,
}

/**
 * Inicializa o analisador com o stream do microfone.
 * Retorna true se suportado e iniciado.
 */
export async function initAudioAnalyzer(stream: MediaStream): Promise<boolean> {
  // Começa do zero: desconecta o source antigo e fecha o contexto anterior.
  stopAudioAnalyzer()
  try {
    // Sem `sampleRate` fixo: alguns aparelhos Android recusam 48 kHz e
    // jogam a exceção aqui — o efeito ficava mudo sem aviso.
    const audioContext = new AudioContext({ latencyHint: 'interactive' })
    state.audioContext = audioContext

    const analyser = audioContext.createAnalyser()
    analyser.fftSize = FFT_SIZE
    analyser.smoothingTimeConstant = SMOOTHING_TIME_CONSTANT
    state.analyser = analyser

    const source = audioContext.createMediaStreamSource(stream)
    source.connect(analyser)
    state.mediaStreamSource = source

    // Reset buffers
    state.frequencyData = new Uint8Array(analyser.frequencyBinCount)
    state.timeDomainData = new Uint8Array(analyser.fftSize)
    state.prevFrequencyData = new Uint8Array(analyser.frequencyBinCount)
    state.onsetHistory = []
    state.peakTimestamps = []
    state.lastPeakTime = 0
    state.prevRms = 0
    state.rmsHistory = []
    state.lastFrame = null

    // No Chrome do celular o contexto pode nascer "suspenso" mesmo depois do
    // gesto do usuário. Sem isto o AnalyserNode devolve zero para sempre.
    if (audioContext.state === 'suspended') {
      await audioContext.resume()
    }

    return true
  } catch (err) {
    console.warn('[Audio] Falha ao inicializar:', err)
    stopAudioAnalyzer()
    return false
  }
}

/**
 * Para o analisador e libera recursos.
 */
export function stopAudioAnalyzer(): void {
  if (state.mediaStreamSource) {
    state.mediaStreamSource.disconnect()
    state.mediaStreamSource = null
  }
  if (state.audioContext) {
    state.audioContext.close().catch(() => {})
    state.audioContext = null
  }
  state.analyser = null
  state.lastFrame = null
  state.onsetHistory = []
  state.peakTimestamps = []
  state.rmsHistory = []
}

/**
 * Verifica se o áudio está ativo.
 */
export function isAudioActive(): boolean {
  return state.analyser !== null && state.audioContext !== null
}

/**
 * Calcula a energia média (RMS) do time domain data.
 */
function computeRms(data: Uint8Array): number {
  if (!data) return 0
  const d = data
  let sum = 0
  for (let i = 0; i < d.length; i++) {
    // @ts-ignore - data is always defined here
    const v = (d[i] - 128) / 128 // -1 a 1
    sum += v * v
  }
  return Math.sqrt(sum / d.length)
}

/**
 * Calcula o pico (max absoluto) do time domain data.
 */
function computePeak(data: Uint8Array): number {
  if (!data) return 0
  const d = data
  let peak = 0
  for (let i = 0; i < d.length; i++) {
    // @ts-ignore - data is always defined here
    const v = Math.abs((d[i] - 128) / 128)
    if (v > peak) peak = v
  }
  return peak
}

/**
 * Calcula as 4 bandas de frequência a partir do frequency data.
 */
function computeBands(freqData: Uint8Array, sampleRate: number): AudioBands {
  if (!freqData) return { sub: 0, low: 0, mid: 0, high: 0 }
  const d = freqData
  const binHz = sampleRate / FFT_SIZE
  const bands: AudioBands = { sub: 0, low: 0, mid: 0, high: 0 }

  for (const { name, minHz, maxHz } of BAND_RANGES) {
    const minBin = Math.max(0, Math.floor(minHz / binHz))
    const maxBin = Math.min(d.length - 1, Math.floor(maxHz / binHz))
    let sum = 0
    let count = 0
    for (let i = minBin; i <= maxBin; i++) {
      // @ts-ignore - freqData is always defined here
      sum += d[i] / 255
      count++
    }
    bands[name] = count > 0 ? sum / count : 0
  }

  return bands
}

/**
 * Calcula o centroide espectral (em Hz).
 */
function computeCentroid(freqData: Uint8Array, sampleRate: number): number {
  if (!freqData) return 0
  const d = freqData
  const binHz = sampleRate / FFT_SIZE
  let weightedSum = 0
  let magnitudeSum = 0

  for (let i = 0; i < d.length; i++) {
    // @ts-ignore - freqData is always defined here
    const mag = d[i] / 255
    weightedSum += i * binHz * mag
    magnitudeSum += mag
  }

  return magnitudeSum > 0 ? weightedSum / magnitudeSum : 0
}

/**
 * Calcula o fluxo espectral (onset detection).
 * Diferença L2 entre frame atual e anterior, normalizada.
 */
function computeOnsetFlow(
  currFreq: Uint8Array,
  prevFreq: Uint8Array,
  history: number[]
): number {
  if (!currFreq || !prevFreq) return 0
  const c = currFreq
  const p = prevFreq
  let diffSum = 0
  for (let i = 0; i < c.length; i++) {
    // @ts-ignore - currFreq and prevFreq are always defined here
    const diff = (c[i] - p[i]) / 255
    if (diff > 0) diffSum += diff * diff // só aumentos de energia
  }
  const flow = Math.sqrt(diffSum / c.length)

  history.push(flow)
  if (history.length > ONSET_HISTORY_SIZE) history.shift()

  // Normaliza pelo máximo recente (com floor)
  const recentMax = Math.max(0.001, ...history)
  return Math.min(1, flow / recentMax * 3) // ganho para sensibilidade
}

/**
 * Detecta fase dinâmica baseada em RMS e onset.
 */
function detectPhase(rms: number, onset: number, rmsHistory: number[]): DynamicPhase {
  rmsHistory.push(rms)
  if (rmsHistory.length > 20) rmsHistory.shift()

  const avgRms = rmsHistory.reduce((a, b) => a + b, 0) / rmsHistory.length
  const rmsDelta = rms - avgRms

  if (rms < 0.02) return 'silencio'
  if (onset > 0.3 || rmsDelta > 0.05) return 'crescendo'
  if (onset > 0.15 || rmsDelta > 0.02) return 'climax'
  return 'queda'
}

/**
 * Estima BPM via detecção de picos no onset flow.
 */
function estimateBpm(
  onsetFlow: number,
  timestampMs: number,
  peakTimestamps: number[],
  lastPeakTime: number
): BpmEstimate {
  const now = timestampMs
  const MIN_PEAK_INTERVAL = 200 // ms (300 bpm max)
  const MAX_PEAK_INTERVAL = 2000 // ms (30 bpm min)
  const pts = peakTimestamps

  if (!pts) return { value: null, locked: false, factor: 1 }

  // Detecta pico de onset
  if (onsetFlow > 0.4 && now - lastPeakTime > MIN_PEAK_INTERVAL) {
    pts.push(now)
    if (pts.length > BPM_HISTORY_SIZE) pts.shift()
    lastPeakTime = now
  }

  if (pts.length < 3) {
    return { value: null, locked: false, factor: 1 }
  }

  // Calcula intervalos entre picos
  const intervals: number[] = []
  for (let i = 1; i < pts.length; i++) {
    // @ts-ignore - peakTimestamps is always defined here
    const interval = pts[i] - pts[i - 1]
    if (interval >= MIN_PEAK_INTERVAL && interval <= MAX_PEAK_INTERVAL) {
      intervals.push(interval)
    }
  }

  if (intervals.length < 2) {
    return { value: null, locked: false, factor: 1 }
  }

  // Mediana dos intervalos (robusta)
  const sorted = [...intervals].sort((a, b) => a - b)
  const medianIndex = Math.floor(sorted.length / 2)
  const medianInterval = sorted[medianIndex] ?? 0
  const bpm = medianInterval > 0 ? 60000 / medianInterval : 0

  // Trava se estável (variação < 5%)
  const avgInterval = intervals.reduce((a, b) => a + b, 0) / intervals.length
  const variance = intervals.reduce((sum, iv) => sum + Math.pow(iv - avgInterval, 2), 0) / intervals.length
  const cv = Math.sqrt(variance) / avgInterval // coef. variação
  const locked = cv < 0.05 && pts.length >= 6

  return {
    value: Math.round(bpm),
    locked,
    factor: 1,
  }
}

/**
 * Gera o AudioFrame atual.
 * Deve ser chamado uma vez por quadro de renderização.
 */
export function getAudioFrame(): AudioFrame {
  if (!state.analyser || !state.audioContext) {
    return { ...IDLE_AUDIO_FRAME, timestampMs: performance.now() }
  }

  const analyser = state.analyser
  const audioContext = state.audioContext
  const timestampMs = performance.now()

  // Pega dados - cast para evitar erro de Uint8Array<ArrayBufferLike>
  analyser.getByteTimeDomainData(state.timeDomainData as Uint8Array<ArrayBuffer>)
  analyser.getByteFrequencyData(state.frequencyData as Uint8Array<ArrayBuffer>)

  // Calcula métricas
  const rms = computeRms(state.timeDomainData!)
  const peak = computePeak(state.timeDomainData!)
  const bands = computeBands(state.frequencyData!, audioContext.sampleRate)
  const centroidHz = computeCentroid(state.frequencyData!, audioContext.sampleRate)
  const onsetFlow = computeOnsetFlow(
    state.frequencyData!,
    state.prevFrequencyData!,
    state.onsetHistory
  )
  const phase = detectPhase(rms, onsetFlow, state.rmsHistory)
  const bpm = estimateBpm(onsetFlow, timestampMs, state.peakTimestamps, state.lastPeakTime)

  // Atualiza estado
  state.prevFrequencyData.set(state.frequencyData!)
  state.prevRms = rms
  state.lastPeakTime = bpm.value && bpm.locked ? timestampMs : state.lastPeakTime

  const frame: AudioFrame = {
    rms,
    peak,
    bands,
    centroidHz,
    onsetFlow,
    phase,
    bpm,
    timestampMs,
  }
  state.lastFrame = frame
  return frame
}

/**
 * Leitura indicativa para o painel de diagnóstico no celular (?diag=1).
 * Não consome o FFT de novo — só devolve o último quadro já calculado.
 */
export interface AudioDiagnostic {
  contextState: string | null
  active: boolean
  sampleRate: number | null
  lastRms: number
  lastFrameMs: number
}

export function getAudioDiagnostic(): AudioDiagnostic {
  return {
    contextState: state.audioContext?.state ?? null,
    active: isAudioActive(),
    sampleRate: state.audioContext?.sampleRate ?? null,
    lastRms: state.lastFrame?.rms ?? 0,
    lastFrameMs: state.lastFrame?.timestampMs ?? 0,
  }
}

/**
 * Retorna o estado ocioso (sem microfone).
 */
export function getIdleAudioFrame(): AudioFrame {
  return { ...IDLE_AUDIO_FRAME, timestampMs: performance.now() }
}