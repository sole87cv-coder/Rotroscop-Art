/**
 * Loop de renderização fora do React.
 * - Usa requestVideoFrameCallback quando existir (Chrome/Android);
 *   senão requestAnimationFrame (Safari/iOS).
 * - dt vem do tempo decorrido real; o tempo do efeito congela quando
 *   Movimento=0 e Água=0 (determinismo com entrada fixa).
 * - Pausa com document.hidden ou contexto WebGL perdido.
 * - Nada é criado por quadro aqui.
 */
import type { EffectParams, PerfLevelId, PerfSample } from '../contracts'
import { PERF_LEVELS, RGBA8_BYTES_PER_PIXEL, BUDGET_BUFFER_COUNT, bufferMemoryMb } from '../contracts'
import { AdaptiveController, FpsMeter } from '../performance/fpsMeter'
import type { EffectPipeline } from './pipeline'

export interface LoopHandle {
  stop(): void
}

export interface LoopOptions {
  pipeline: EffectPipeline
  /** Fonte do quadro (vídeo da câmera ou canvas de demo). */
  getSource: () => TexImageSource | null
  getParams: () => EffectParams
  getLevelChoice: () => 'auto' | PerfLevelId
  /** Chamado 10–15x por segundo com métricas (throttle interno). */
  onSample?: (sample: PerfSample) => void
}

type RvfcWindow = Window & {
  requestVideoFrameCallback?: (cb: (now: number, meta: unknown) => void) => number
  cancelVideoFrameCallback?: (handle: number) => void
}

export function startRenderLoop(opts: LoopOptions): LoopHandle {
  const { pipeline, getSource, getParams, getLevelChoice } = opts
  const meter = new FpsMeter()
  const adaptive = new AdaptiveController('leve')
  let effectTime = 0
  let lastReal = performance.now()
  let raf = 0
  let rvfcHandle = 0
  const win = window as RvfcWindow
  const hasRvfc = typeof win.requestVideoFrameCallback === 'function'
  let stopped = false
  let currentLevel: PerfLevelId = 'leve'

  const frame = (now: number): void => {
    if (stopped) return
    const dtMs = Math.min(now - lastReal, 100)
    lastReal = now
    meter.frame(now)

    if (!document.hidden && !pipeline.isContextLost) {
      const params = getParams()
      const source = getSource()
      if (source && dtMs > 0) {
        // garante buffers no primeiro quadro (setSize é no-op depois)
        const s = source as { videoWidth?: number; videoHeight?: number; width?: number; height?: number }
        const vw = s.videoWidth ?? s.width ?? 0
        const vh = s.videoHeight ?? s.height ?? 0
        if (vw > 0 && vh > 0) {
          pipeline.setSize(PERF_LEVELS[currentLevel], vw / vh)
        }
        const dtSec = dtMs / 1000
        const frozen = params.lineMotion === 0 && params.water === 0
        if (!frozen) effectTime += dtSec
        // com frozen, effectTime não avança: linhas e água congelam (determinismo)
        pipeline.renderFrame(source, params, dtSec, effectTime)
      }
    }

    schedule()
  }

  const schedule = (): void => {
    if (stopped) return
    if (hasRvfc && win.requestVideoFrameCallback) {
      rvfcHandle = win.requestVideoFrameCallback(frame)
    } else {
      raf = requestAnimationFrame(frame)
    }
  }

  // calibração/amostragem: 12x por segundo
  const sampler = window.setInterval(() => {
    if (stopped) return
    const fps = meter.fps()
    const p95 = meter.p95FrameMs()
    if (fps === null || p95 === null) return

    let level: PerfLevelId
    const choice = getLevelChoice()
    if (choice === 'auto') {
      const decision = adaptive.update(fps, performance.now())
      level = decision ? decision.level : currentLevel
      if (decision?.changed) currentLevel = level
    } else {
      level = choice
      currentLevel = choice
    }

    const spec = PERF_LEVELS[level]
    const short = spec.internalShortSide
    // proporção aproximada do vídeo quando disponível
    const src = getSource() as { videoWidth?: number; videoHeight?: number; width?: number; height?: number } | null
    const wpx = src?.videoWidth ?? src?.width ?? short
    const hpx = src?.videoHeight ?? src?.height ?? short * 2
    const aspect = hpx > 0 ? wpx / hpx : 0.5
    const long = Math.round(short / Math.min(aspect, 1 / aspect))
    const iw = aspect >= 1 ? long : short
    const ih = aspect >= 1 ? short : long
    const mem = bufferMemoryMb(iw, ih, RGBA8_BYTES_PER_PIXEL, BUDGET_BUFFER_COUNT)

    // aplica o nível escolhido nos buffers (setSize é no-op se o tamanho não mudou)
    pipeline.setSize(PERF_LEVELS[currentLevel], aspect)

    opts.onSample?.({
      fps: Math.round(fps * 10) / 10,
      p95FrameMs: Math.round(p95 * 100) / 100,
      level: currentLevel,
      internalWidth: iw,
      internalHeight: ih,
      estimatedMemoryMb: Math.round(mem * 10) / 10,
      measured: true,
    })
  }, 83)

  schedule()

  return {
    stop() {
      stopped = true
      window.clearInterval(sampler)
      if (rvfcHandle && win.cancelVideoFrameCallback) win.cancelVideoFrameCallback(rvfcHandle)
      cancelAnimationFrame(raf)
    },
  }
}
