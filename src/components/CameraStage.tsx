import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

import type {
  CameraState,
  CaptureState,
  EffectParams,
  ImportState,
  PerfLevelId,
  PerfSample,
  StageMode,
} from '../contracts'
import { DEFAULT_SCENES, VIDEO_ACCEPT } from '../contracts'
import { CameraController } from '../camera/cameraController'
import { EffectPipeline, WebGLNotSupportedError } from '../effect/pipeline'
import { startRenderLoop, type LoopHandle } from '../effect/loop'
import { createDemoPattern } from '../effect/demoPattern'
import { loadSettings } from '../settings/settingsStore'
import { useEffectControls } from '../hooks/useEffectControls'
import { ClipRecorder, recorderSupported } from '../capture/recorder'
import { buildCaptureFilename } from '../capture/filenames'
import { clearModulationState } from '../audio/modulation'
import { getAudioDiagnostic, getAudioOutputStream } from '../audio/analyzer'
import { saveCapture } from '../capture/saveFile'
import { LocalVideoSource } from '../import/localVideo'
import { useStageGestures } from '../hooks/useStageGestures'
import ControlsSheet from './ControlsSheet'
import CaptureBar from './CaptureBar'
import InstallAction from './InstallAction'
import { IconClose, IconExpand, IconMinimize, IconSwitchCamera } from './icons'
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
 *
 * CÂMERAS — duas realidades distintas, não misturar:
 * - CELULAR (alvo real do app): frontal/traseira por `facingMode`. É aqui
 *   que o app tem de funcionar. Permissão é pedida só no toque em "Iniciar".
 * - LAPTOP (só teste visual): HD User Facing = principal, EOS Webcam
 *   Utility = secundária, escolhidas por rótulo/deviceId (ou `?cam=`).
 *   Servem para conferir o efeito no desktop; não são o produto final.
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
  // S4: modo Palco (visor | palco)
  const [stageMode, setStageMode] = useState<StageMode>('visor')
  // S4: sheet aberto desliga os gestos de Palco; declarado aqui para o
  // botão Sair também poder fechar o sheet ao voltar à tela inicial.
  const [sheetOpen, setSheetOpen] = useState(false)
  // S2: espelho React dos parâmetros; escreve no objeto do loop em tempo real.
  const controls = useEffectControls(paramsRef)
  // S3: captura
  const recorderRef = useRef<ClipRecorder | null>(null)
  const [capture, setCapture] = useState<CaptureState>({ status: 'ociosa' })
  const recSupported = useMemo(() => recorderSupported(), [])
  // O último arquivo fica guardado até o usuário TOCAR no chip: share e
  // download exigem ativação de gesto no Chrome do Android (sem isso, o
  // celular bloqueia silenciosamente o salvamento automático pós-gravação).
  const lastFileRef = useRef<{ blob: Blob; filename: string; mime: string } | null>(null)

  // S6: vídeo local — o arquivo original nunca é tocado; só a URL de blob
  // temporária é usada como fonte do mesmo pipeline do efeito.
  const importedRef = useRef<LocalVideoSource | null>(null)
  // de onde viemos antes do vídeo: demo, câmera ou tela inicial.
  const previousModeRef = useRef<'demo' | 'camera' | null>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)
  const [importState, setImportState] = useState<ImportState>({ status: 'vazio' })
  // ?diag=1 mostra um painel discreto com o estado real do áudio no aparelho.
  // Fora dessa URL nada muda no visual aprovado.
  const [audioDiag, setAudioDiag] = useState(() => getAudioDiagnostic())
  const diag = new URLSearchParams(window.location.search).get('diag') === '1'

  // S5: áudio — stream fica só no ref: ela é lida pelo loop e pelo clipe,
  // sem precisar re-renderizar (e sem pedir permissão na montagem).
  const audioStreamRef = useRef<MediaStream | null>(null)
  // Capacidade (não permissão!) calculada na inicialização — sem pedir
  // getUserMedia fora do toque, sem setState dentro de effect.
  const [audioSupported] = useState(
    () => !!navigator.mediaDevices?.getUserMedia && typeof AudioContext !== 'undefined',
  )
  // Permissão negada NÃO é falta de suporte: o slider continua visível e o
  // app tenta de novo no próximo toque/registro, sem sumir com o controle.
  const [micDenied, setMicDenied] = useState(false)
  const [listen, setListen] = useState(0)
  // S6: vídeo importado entra reativo (Escuta 0 congela o visual por contrato).
  // Guardamos o valor do usuário e devolvemos ao sair com X — câmera/demo e o
  // visual aprovado continuam com o padrão 0.
  const listenBeforeImportRef = useRef<number | null>(null)
  const IMPORT_LISTEN = 100
  const [audioSceneId, setAudioSceneId] = useState(DEFAULT_SCENES[0]!.id)
  const audioScene = DEFAULT_SCENES.find((s) => s.id === audioSceneId) ?? DEFAULT_SCENES[0]!
  // O loop é criado UMA vez. Se ele guardasse `listen`/`audioScene` do render
  // da criação, mexer no slider depois não chegaria ao efeito (Bug: imagem
  // muda com a câmera, mas não reage ao microfone). Refs = leitura ao vivo.
  const listenRef = useRef(listen)
  const audioSceneRef = useRef(audioScene)
  useEffect(() => {
    listenRef.current = listen
  }, [listen])
  useEffect(() => {
    audioSceneRef.current = audioScene
  }, [audioScene])

  // Escuta 0 precisa devolver o visual exatamente ao estado original. Além
  // do frame ocioso por quadro, limpa o attack/release das rotas na volta a 0.
  const prevListenRef = useRef(listen)
  useEffect(() => {
    if (prevListenRef.current > 0 && listen === 0) clearModulationState()
    prevListenRef.current = listen
  }, [listen])

  // Painel escondido: atualiza 2x por segundo só quando ?diag=1 está ativo.
  useEffect(() => {
    if (!diag) return
    const id = window.setInterval(() => setAudioDiag(getAudioDiagnostic()), 500)
    return () => window.clearInterval(id)
  }, [diag])

  // Tela cheia: o estado espelha o navegador (Esc também sai). O botão só
  // aparece onde a API existe — no iPhone ela não funciona e não é oferecida.
  const [fullscreen, setFullscreen] = useState(false)
  const fullscreenSupported =
    typeof document.documentElement.requestFullscreen === 'function'
  useEffect(() => {
    const sync = () => setFullscreen(document.fullscreenElement !== null)
    document.addEventListener('fullscreenchange', sync)
    return () => document.removeEventListener('fullscreenchange', sync)
  }, [])
  const toggleFullscreen = useCallback(() => {
    try {
      if (document.fullscreenElement) {
        const exit = document.exitFullscreen?.()
        if (exit) void exit.catch(() => {})
      } else {
        const request = document.documentElement.requestFullscreen?.()
        if (request) void request.catch(() => {})
      }
    } catch {
      // navegador negou (gesto fora de âncora de usuário): sem estrago
    }
  }, [])

  // Pedir o mic sempre dentro de um gesto do usuário. Nunca desliga o slider
  // por permissão negada — o Chrome do Android guarda a decisão por site e
  // uma nova tentativa depende de novo toque (ou ajuste nas permissões).
  const ensureMic = useCallback(async (): Promise<boolean> => {
    if (!audioSupported) return false
    if (audioStreamRef.current) {
      const tracks = audioStreamRef.current.getAudioTracks()
      if (tracks.some((t) => t.readyState === 'live')) {
        setMicDenied(false)
        return true
      }
      audioStreamRef.current = null
    }
    try {
      audioStreamRef.current = await navigator.mediaDevices.getUserMedia({ audio: true })
      setMicDenied(false)
      return true
    } catch {
      setMicDenied(true)
      return false
    }
  }, [audioSupported])

  const handleAudioSceneChange = (id: string) => {
    // Rotas da cena anterior não podem vazar attack/release para a nova.
    clearModulationState()
    setAudioSceneId(id)
  }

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
       await controllerRef.current.start('user', video)
    },
    [camLabel],
  )

  // A fonte do loop segue a ESCOLHA DO USUÁRIO, não a URL: com ?demo=1 é
  // possível iniciar a câmera real; a partir daí o visor (e a gravação)
  // mostram a câmera, não o padrão sintético. S6 acrescenta o vídeo local.
  const modeRef = useRef<'demo' | 'camera' | 'import' | null>(null)
  const getSource = useCallback((): TexImageSource | null => {
    if (modeRef.current === 'camera') {
      const v = videoRef.current
      return v && v.readyState >= 2 ? v : null
    }
    if (modeRef.current === 'import') {
      const v = importedRef.current?.element
      return v && v.readyState >= 2 ? v : null
    }
    if (modeRef.current === 'demo') {
      if (!demoSourceRef.current) demoSourceRef.current = createDemoPattern()
      return demoSourceRef.current
    }
    return null
  }, [])

  // S6: o som do vídeo importado substitui o mic no analisador enquanto o
  // vídeo estiver na tela. Lido no ref: o loop não é recriado na importação.
  const getAudioVideo = useCallback((): HTMLVideoElement | null => {
    return modeRef.current === 'import' ? importedRef.current?.element ?? null : null
  }, [])

  // montagem/desmontagem idempotente (StrictMode monta duas vezes)
  useEffect(() => {
    const controller = new CameraController()
    controllerRef.current = controller
    const unsub = controller.subscribe(setCamera)

    // Gancho de diagnóstico: expõe o MESMO objeto mutável que a UI e o loop
    // usam — permite ajustar parâmetros no console sem rebuild.
    const w = window as unknown as Record<string, unknown>
    w.__rotroscopParams = paramsRef.current

    // S5: nenhum pedido de permissão aqui. Pedir getUserMedia({audio:true})
    // na montagem (fora de um toque) é o que faz o Chrome do celular mostrar
    // "This site can't ask for your permission" e travar a câmera. O pedido
    // real acontece em handleStart, dentro do gesto do usuário.

    return () => {
      unsub()
      recorderRef.current?.dispose()
      recorderRef.current = null
      loopRef.current?.stop()
      loopRef.current = null
      controller.stop()
      // S5: a stream do microfone também é resource nosso — liberar na saída.
      audioStreamRef.current?.getTracks().forEach((track) => track.stop())
      audioStreamRef.current = null
      // S6: revoga só a URL temporária; o arquivo escolhido fica intacto.
      importedRef.current?.dispose()
      importedRef.current = null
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
      // S5: tudo lido no ref a cada quadro — o loop não é recriado quando
      // Escuta/cena mudam, e o mic pode chegar depois da criação.
      audioStream: audioStreamRef.current,
      getAudioStream: () => audioStreamRef.current,
      getAudioVideo,
      getListenLevel: () => listenRef.current,
      getAudioScene: () => audioSceneRef.current,
    })
  }, [getSource, getAudioVideo])

  const handleStart = useCallback(async (mode: 'demo' | 'camera') => {
    modeRef.current = mode
    if (mode === 'demo') {
      startLoop()
      setRunning(true)
      return
    }
    const video = videoRef.current
    if (!video) return

    // CÂMERA PRIMEIRO, dentro do toque do usuário.
    // No celular este é o único pedido de câmera (facingMode frontal/traseira).
    // No laptop os rótulos HD User Facing / EOS Webcam Utility servem SÓ para
    // teste visual — a ordem real do app é a do aparelho.
    await controllerRef.current?.start('user', video)

    // MIC DEPOIS, ainda no mesmo gesto. Negado = app segue em visor sem
    // áudio, mas o controle permanece visível para nova tentativa.
    await ensureMic()

    startLoop()
    setRunning(true)
    // laptop com ?cam=: troca para a webcam nomeada assim que houver labels
    await reconcileCamera(video)
  }, [startLoop, reconcileCamera, ensureMic])

  // S6: importar vídeo local. O arquivo original é só apontado por uma URL
  // de blob — nada é reencodeado nem sobrescrito.
  const handleImportFile = useCallback(
    async (file: File | undefined) => {
      if (!file) return
      const loader = importedRef.current ?? new LocalVideoSource()
      importedRef.current = loader
      setImportState({ status: 'carregando', name: file.name })
      try {
        const meta = await loader.load(file)
        // S6: não pedimos mic na importação — quem alimenta o efeito e o
        // clipe é o som do próprio vídeo. A importação não mexe no arquivo.
        // Escuta 0 deixaria o vídeo com a imagem parada; aqui ela sobe só
        // enquanto o vídeo estiver na tela (decisão do V1su4rt em 2026-11-30).
        if (listenBeforeImportRef.current === null) {
          listenBeforeImportRef.current = listenRef.current
          listenRef.current = IMPORT_LISTEN
          setListen(IMPORT_LISTEN)
        }
        setImportState({ status: 'pronto', meta })
        // Trocar de arquivo dentro do modo import não pode apagar a origem.
        if (modeRef.current !== 'import') previousModeRef.current = modeRef.current
        modeRef.current = 'import'
        startLoop()
        setRunning(true)
        await loader.play()
      } catch (err) {
        // Importação falhou: devolve o Escuta que o usuário tinha antes.
        if (listenBeforeImportRef.current !== null) {
          listenRef.current = listenBeforeImportRef.current
          setListen(listenBeforeImportRef.current)
          listenBeforeImportRef.current = null
        }
        setImportState({
          status: 'erro',
          message: err instanceof Error ? err.message : 'Falha ao abrir o vídeo',
        })
      }
    },
    [startLoop],
  )

  const handleExitImport = useCallback(() => {
    importedRef.current?.dispose()
    importedRef.current = null
    setImportState({ status: 'vazio' })
    // Devolve o Escuta anterior: o vídeo sai, a imagem volta ao visual aprovado.
    if (listenBeforeImportRef.current !== null) {
      listenRef.current = listenBeforeImportRef.current
      setListen(listenBeforeImportRef.current)
      listenBeforeImportRef.current = null
    }
    // Volta exatamente para onde estava: demo, câmera ou tela inicial.
    modeRef.current = previousModeRef.current
    previousModeRef.current = null
    if (modeRef.current === null) {
      loopRef.current?.stop()
      loopRef.current = null
      setRunning(false)
    } else {
      setRunning(true)
    }
  }, [])

  // Saída visível: um toque volta à tela inicial e libera câmera, mic e
  // gravador. No vídeo importado o X continua devolvendo à tela anterior.
  const handleExit = useCallback(() => {
    if (importState.status === 'pronto') {
      handleExitImport()
      return
    }
    if (document.fullscreenElement) toggleFullscreen()
    loopRef.current?.stop()
    loopRef.current = null
    controllerRef.current?.stop()
    for (const track of audioStreamRef.current?.getTracks() ?? []) track.stop()
    audioStreamRef.current = null
    recorderRef.current?.dispose()
    recorderRef.current = null
    importedRef.current?.dispose()
    importedRef.current = null
    if (listenBeforeImportRef.current !== null) {
      listenRef.current = listenBeforeImportRef.current
      setListen(listenBeforeImportRef.current)
      listenBeforeImportRef.current = null
    }
    modeRef.current = null
    previousModeRef.current = null
    setCapture({ status: 'ociosa' })
    setSheetOpen(false)
    setStageMode('visor')
    setRunning(false)
  }, [importState.status, handleExitImport, toggleFullscreen])

  const handleSwitch = useCallback(async () => {
    const video = videoRef.current
    if (video) await controllerRef.current?.switchCamera(video)
  }, [])

  const handleRetry = useCallback(async () => {
    modeRef.current = 'camera'
    const video = videoRef.current
    if (video) await controllerRef.current?.retry(video)
    await ensureMic()
    startLoop()
    setRunning(true)
  }, [startLoop, ensureMic])

  // S3: foto — lê o próximo quadro do loop e guarda o PNG para o chip
  const handlePhoto = useCallback(async () => {
    const loop = loopRef.current
    if (!loop) return
    setCapture({ status: 'preparando', kind: 'photo' })
    try {
      const blob = await loop.requestPhoto()
      if (!blob) {
        setCapture({ status: 'erro', message: 'Não foi possível ler o quadro' })
        return
      }
      const filename = buildCaptureFilename('png')
      lastFileRef.current = { blob, filename, mime: 'image/png' }
      setCapture({
        status: 'salva',
        kind: 'photo',
        filename,
        mime: 'image/png',
        bytes: blob.size,
      })
    } catch (err) {
      setCapture({
        status: 'erro',
        message: err instanceof Error ? err.message : 'Erro na foto',
      })
    }
  }, [])

  // chip tocado pelo usuário → share (celular) ou download com ativação válida
  const handleSaveLast = useCallback(async () => {
    const last = lastFileRef.current
    if (!last) return
    try {
      await saveCapture(last.blob, last.filename, last.mime)
    } catch {
      // share cancelado: o blob continua guardado, dá para tentar de novo
    }
  }, [])

  // S3: clipe — grava do canvas com nível travado; troca de câmera bloqueia
  const handleToggleRecord = useCallback(async () => {
    const canvas = canvasRef.current
    if (!canvas) return
    const rec = recorderRef.current
    if (rec) {
      loopRef.current?.setRecordingLock(false)
      await rec.stop()
      recorderRef.current = null
      return
    }
    const next = new ClipRecorder(
      canvas,
      undefined,
      setCapture,
      (blob, meta) => {
        // guarda o clipe; o salvamento acontece no toque do chip (ativação real)
        lastFileRef.current = { blob, filename: meta.filename, mime: meta.mime }
      },
      // S6: no vídeo importado o clipe leva o som do próprio arquivo; na
      // câmera continua a track crua do mic, como no S5.
      modeRef.current === 'import' ? getAudioOutputStream() : audioStreamRef.current,
    )
    if (next.start()) {
      recorderRef.current = next
      loopRef.current?.setRecordingLock(true)
    } else {
      setCapture(next.state)
    }
  }, [])

  const recording =
    capture.status === 'gravando' || capture.status === 'finalizando'

  // S4: hook de gestos para entrar/sair do Modo Palco
  const { handlers: stageGestureHandlers } = useStageGestures({
    onEnterPalco: () => setStageMode('palco'),
    onExitPalco: () => setStageMode('visor'),
    enabled: running && (camera.status === 'ativa' || demo),
    sheetOpen,
  })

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
    <div
      className={styles.stage}
      {...stageGestureHandlers}
    >
      <video ref={videoRef} className={styles.hiddenVideo} playsInline muted />

      {ui?.kind === 'camera2d-fallback' ? (
        <canvas ref={fallbackCanvasRef} width={512} height={910} className={styles.canvas} />
      ) : (
        <canvas
          ref={canvasRef}
          className={styles.canvas}
          style={{
            transform: mirrored ? 'scaleX(-1)' : undefined,
            // S8: no vídeo importado o quadro inteiro cabe na tela (barras da
            // cor do palco quando a proporção não bate). Câmera/demo seguem
            // preenchendo como antes — o visual aprovado não muda.
            objectFit: importState.status === 'pronto' ? 'contain' : undefined,
          }}
        />
      )}

      {!running && camera.status === 'desligada' && importState.status !== 'pronto' && (
        <div
          className={styles.overlay}
          style={{
            // Arte da tela inicial: manchas de aquarela estilo Japão antigo
            // (public/hero.svg, gerada por scripts/make-hero-art.mjs).
            backgroundImage: 'url(hero.svg)',
            backgroundSize: 'cover',
            backgroundPosition: 'center',
          }}
        >
          <h1
            className={styles.title}
            style={{
              // Garantia contra font boosting/cascade: o título da tela
              // inicial tem de caber em 390 px com qualquer fonte carregada.
              fontSize: 'min(19px, 5vw)',
            }}
          >
            Rotroscop<span className={styles.titleSep}>-</span>
            <br className={styles.titleBr} />Art
          </h1>
          <p className={styles.subtitle}>
            A câmera pinta o mundo em aquarela viva
          </p>
          {demo ? (
            <>
              <button type="button" className={styles.primary} onClick={() => handleStart('demo')}>
                Abrir Lienzo
              </button>
              <button type="button" className={styles.secondary} onClick={() => handleStart('camera')}>
                Iniciar câmera
              </button>
            </>
          ) : (
            <button type="button" className={styles.primary} onClick={() => handleStart('camera')}>
              Iniciar câmera
            </button>
          )}
          <input
            ref={fileInputRef}
            type="file"
            accept={VIDEO_ACCEPT}
            hidden
            aria-label="Escolher vídeo do aparelho"
            onChange={(e) => {
              void handleImportFile(e.target.files?.[0])
              e.target.value = ''
            }}
          />
          <button
            type="button"
            className={styles.secondary}
            onClick={() => fileInputRef.current?.click()}
          >
            Importar vídeo
          </button>
          {/* P1: instalação. Celular = alvo final; no laptop só teste visual. */}
          <InstallAction />
          {importState.status === 'carregando' && (
            <p className={styles.hint} role="status">Abrindo {importState.name}…</p>
          )}
          {importState.status === 'erro' && (
            <p className={styles.message} role="alert">{importState.message}</p>
          )}
          {demo && (
            <p className={styles.hint}>
              Lienzo é uma tela já desenhada: o efeito roda sem câmera nem microfone.
            </p>
          )}
          <p className={styles.hint}>O processamento acontece no aparelho.</p>
          <p className={styles.credit}>@V1su4rt</p>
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

      {running && stageMode === 'visor' && (
        <div className={styles.topBar}>
          <span className={styles.signature}>Por V1su4rt Rotroscopic</span>
          {running && ui?.kind !== 'camera2d-fallback' && (
            <CaptureBar
              state={capture}
              recorderSupported={recSupported}
              onPhoto={handlePhoto}
              onToggleRecord={handleToggleRecord}
              onSaveLast={handleSaveLast}
            />
          )}
          <div className={styles.topActions}>
            {fullscreenSupported && (
              <button
                type="button"
                className={styles.btnSquare}
                onClick={toggleFullscreen}
                aria-label={fullscreen ? 'Sair da tela cheia' : 'Entrar em tela cheia'}
                title={fullscreen ? 'Sair da tela cheia' : 'Entrar em tela cheia'}
              >
                {fullscreen ? <IconMinimize size={20} /> : <IconExpand size={20} />}
              </button>
            )}
            {camera.status === 'ativa' && (
              <button
                type="button"
                className={styles.btnSquare}
                onClick={handleSwitch}
                aria-label="Trocar câmera"
                disabled={recording}
                title={recording ? 'Indisponível durante a gravação' : 'Trocar câmera'}
              >
                <IconSwitchCamera size={20} />
              </button>
            )}
            <button
              type="button"
              className={styles.btnSquare}
              onClick={handleExit}
              aria-label={importState.status === 'pronto' ? 'Sair do vídeo importado' : 'Sair do efeito'}
              title={importState.status === 'pronto' ? 'Sair do vídeo importado' : 'Sair do efeito'}
            >
              <IconClose size={20} />
            </button>
          </div>
        </div>
      )}

      {/* S2: sheet de controles — só com o loop rodando (câmera ativa ou demo) e fora do Palco */}
      {running && stageMode === 'visor' && (
        <ControlsSheet
          params={controls.params}
          onNumeric={controls.setNumeric}
          onPalette={controls.setPalette}
          onReset={controls.resetToFactory}
          onOpenChange={setSheetOpen}
          listen={listen}
          onListenChange={setListen}
          audioScene={audioScene}
          onAudioSceneChange={handleAudioSceneChange}
          audioSupported={audioSupported}
          micDenied={micDenied}
          onRetryMic={() => { void ensureMic() }}
        />
      )}

      {sample && stageMode === 'visor' && (
        <div className={styles.metrics} aria-live="off">
          {sample.fps} fps · p95 {sample.p95FrameMs} ms · {sample.level} ·{' '}
          {sample.internalWidth}×{sample.internalHeight} · ~{sample.estimatedMemoryMb} MB
        </div>
      )}

      {running && stageMode === 'visor' && (
        <span className={styles.creditLive} aria-hidden="true">
          @V1su4rt
        </span>
      )}

      {diag && (
        <pre className={styles.audioDiag} aria-label="Diagnóstico de áudio">
          {`áudio escuta=${listen} ctx=${audioDiag.contextState ?? '—'} fonte=${audioDiag.source ?? '—'} rms=${audioDiag.lastRms.toFixed(3)} hz=${audioDiag.sampleRate ?? '—'} quadro=${Math.round(audioDiag.lastFrameMs)}ms`}
        </pre>
      )}
    </div>
  )
}
