import { useCallback, useEffect, useRef, useState } from 'react'

import type { CameraState, EffectParams, PerfLevelId, PerfSample } from '../contracts'
import { CameraController } from '../camera/cameraController'
import { EffectPipeline, WebGLNotSupportedError } from '../effect/pipeline'
import { startRenderLoop, type LoopHandle } from '../effect/loop'
import { createDemoPattern } from '../effect/demoPattern'
import { loadSettings } from '../settings/settingsStore'
import { useEffectControls } from '../hooks/useEffectControls'
import ControlsSheet from './ControlsSheet'
import { IconSwitchCamera } from './icons'
import styles from './CameraStage.module.css'

type UiState =
  | { kind: 'webgl2-nao-suportado' }
  | { kind: 'camera2d-fallback' }

/**
 * Tela principal S1: visor com efeito ao vivo.
 * O pipeline e o loop vivem em refs — fora do estado do React.
 * `?demo=1` usa um padrão procedural fixo (permite testar determinismo
 * sem câmera). Fallback sem WebGL2: Canvas2D simplificado (sem aquarela,
 * memória ou áudio — controles correspondentes ficam invisíveis).
 */
export default function CameraStage() {
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const fallbackCanvasRef = useRef<HTMLCanvasElement>(null)
  const controllerRef = useRef<CameraController | null>(null)
  const pipelineRef = useRef<EffectPipeline | null>(null)
  const loopRef = useRef<LoopHandle | null>(null)
  // S2: abre com os ajustes persistidos (contrato Settings v1); sem dado
  // válido, os padrões do contrato.
  const paramsRef = useRef<EffectParams>({ ...loadSettings().effect })
  const levelRef = useRef<'auto' | PerfLevelId>('auto')
  const demoSourceRef = useRef<HTMLCanvasElement | null>(null)

  const [camera, setCamera] = useState<CameraState>({ status: 'desligada' })
  const [sample, setSample] = useState<PerfSample | null>(null)
  const [ui, setUi] = useState<UiState | null>(null)
  const [running, setRunning] = useState(false)
  // S2: espelho React dos parâmetros; escreve no objeto do loop em tempo real.
  const controls = useEffectControls(paramsRef)
  const query = new URLSearchParams(window.location.search)
  const demo = query.get('demo') === '1'
  // ?cam=HD User Facing → fixa webcam por rótulo (desktop; só tem label após
  // a permissão). Smartphones não usam: lá facingMode resolve frontal/traseira.
  const camLabel = query.get('cam')

  // Depois de ativar, se ?cam= casa com outra câmera, reinicia nela.
  const reconcileCamera = useCallback(
    async (video: HTMLVideoElement) => {
      if (!camLabel || !controllerRef.current) return
      const list = await navigator.mediaDevices.enumerateDevices()
      const match = list.find(
        (d) =>
          d.kind === 'videoinput' &&
          d.label.toLowerCase().includes(camLabel.toLowerCase()),
      )
      if (!match?.deviceId) return
      if (controllerRef.current.current.status !== 'ativa') return
      // já está na câmera certa: nada a fazer (evita reinício em toda sessão)
      if (controllerRef.current.currentDeviceId() === match.deviceId) return
      controllerRef.current.setPreference({ deviceId: match.deviceId })
      controllerRef.current.stop()
      await controllerRef.current.start('environment', video)
    },
    [camLabel],
  )

  const getSource = useCallback((): TexImageSource | null => {
    if (demo) {
      if (!demoSourceRef.current) demoSourceRef.current = createDemoPattern()
      return demoSourceRef.current
    }
    const v = videoRef.current
    return v && v.readyState >= 2 ? v : null
  }, [demo])

  // montagem/desmontagem idempotente (StrictMode monta duas vezes)
  useEffect(() => {
    const controller = new CameraController()
    controllerRef.current = controller
    const unsub = controller.subscribe(setCamera)

    // Gancho de diagnóstico: expõe o MESMO objeto mutável que a UI e o loop
    // usam — permite ajustar parâmetros no console sem rebuild.
    const w = window as unknown as Record<string, unknown>
    w.__rotroscopParams = paramsRef.current

    return () => {
      unsub()
      loopRef.current?.stop()
      loopRef.current = null
      controller.stop()
      pipelineRef.current?.dispose()
      pipelineRef.current = null
      controllerRef.current = null
      delete w.__rotroscopParams
    }
  }, [])

  const startLoop = useCallback(() => {
    const canvas = canvasRef.current
    if (!canvas || loopRef.current) return
    if (!pipelineRef.current) {
      try {
        pipelineRef.current = new EffectPipeline(canvas)
      } catch (err) {
        if (err instanceof WebGLNotSupportedError) {
          setUi({ kind: 'webgl2-nao-suportado' })
          return
        }
        throw err
      }
    }
    const pipeline = pipelineRef.current
    if (!pipeline) return
    loopRef.current = startRenderLoop({
      pipeline,
      getSource,
      getParams: () => paramsRef.current,
      getLevelChoice: () => levelRef.current,
      onSample: setSample,
    })
  }, [getSource])

  const handleStart = useCallback(async () => {
    if (demo) {
      startLoop()
      setRunning(true)
      return
    }
    const video = videoRef.current
    if (!video) return
    await controllerRef.current?.start('environment', video)
    startLoop()
    setRunning(true)
    // desktop com ?cam=: troca para a webcam nomeada assim que houver labels
    await reconcileCamera(video)
  }, [demo, startLoop, reconcileCamera])

  const handleSwitch = useCallback(async () => {
    const video = videoRef.current
    if (video) await controllerRef.current?.switchCamera(video)
  }, [])

  const handleRetry = useCallback(async () => {
    const video = videoRef.current
    if (video) await controllerRef.current?.retry(video)
    startLoop()
    setRunning(true)
  }, [startLoop])

  // fallback Canvas2D quando não há WebGL2: desenho direto com filtro simples
  useEffect(() => {
    if (ui?.kind !== 'camera2d-fallback') return
    let raf = 0
    const tick = (): void => {
      const c = fallbackCanvasRef.current
      const v = videoRef.current
      if (c && v && v.readyState >= 2) {
        const ctx = c.getContext('2d')
        if (ctx) {
          ctx.filter = 'saturate(1.35) contrast(1.15)'
          ctx.drawImage(v, 0, 0, c.width, c.height)
        }
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [ui])

  const mirrored = camera.status === 'ativa' && camera.mirroredPreview

  if (ui?.kind === 'webgl2-nao-suportado') {
    return (
      <div className={styles.center}>
        <p className={styles.message}>
          Este navegador não tem WebGL2. Você pode tirar fotos com efeito
          simplificado.
        </p>
        <button type="button" className={styles.primary} onClick={() => setUi({ kind: 'camera2d-fallback' })}>
          Continuar com modo simplificado
        </button>
      </div>
    )
  }

  return (
    <div className={styles.stage}>
      <video ref={videoRef} className={styles.hiddenVideo} playsInline muted />

      {ui?.kind === 'camera2d-fallback' ? (
        <canvas ref={fallbackCanvasRef} width={512} height={910} className={styles.canvas} />
      ) : (
        <canvas
          ref={canvasRef}
          className={styles.canvas}
          style={mirrored ? { transform: 'scaleX(-1)' } : undefined}
        />
      )}

      {camera.status === 'desligada' && (
        <div className={styles.overlay}>
          <button type="button" className={styles.primary} onClick={handleStart}>
            {demo ? 'Rodar demo' : 'Iniciar câmera'}
          </button>
          <p className={styles.hint}>O processamento acontece no aparelho.</p>
        </div>
      )}

      {camera.status === 'pedindo-permissao' && (
        <div className={styles.overlay}>
          <p className={styles.hint}>Pedindo permissão da câmera…</p>
        </div>
      )}

      {camera.status === 'interrompida' && (
        <div className={styles.overlay}>
          <p className={styles.message}>A câmera foi interrompida pelo sistema.</p>
          <button type="button" className={styles.primary} onClick={handleRetry}>
            Retomar
          </button>
        </div>
      )}

      {camera.status === 'erro' && (
        <div className={styles.overlay}>
          <p className={styles.message}>{camera.error.message}</p>
          <button type="button" className={styles.primary} onClick={handleRetry}>
            Tentar de novo
          </button>
        </div>
      )}

      {(camera.status === 'ativa' || demo) && (
        <div className={styles.topBar}>
          {demo && <span className={styles.badge}>demo</span>}
          {camera.status === 'ativa' && (
            <button
              type="button"
              className={styles.btnSquare}
              onClick={handleSwitch}
              aria-label="Trocar câmera"
            >
              <IconSwitchCamera size={20} />
            </button>
          )}
        </div>
      )}

      {/* S2: sheet de controles — só com o loop rodando (câmera ativa ou demo) */}
      {running && (
        <ControlsSheet
          params={controls.params}
          onNumeric={controls.setNumeric}
          onPalette={controls.setPalette}
          onReset={controls.resetToFactory}
        />
      )}

      {sample && (
        <div className={styles.metrics} aria-live="off">
          {sample.fps} fps · p95 {sample.p95FrameMs} ms · {sample.level} ·{' '}
          {sample.internalWidth}×{sample.internalHeight} · ~{sample.estimatedMemoryMb} MB
        </div>
      )}
    </div>
  )
}
