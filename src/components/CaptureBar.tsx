import { useEffect, useState } from 'react'
import type { CaptureState } from '../contracts'
import { formatBytes } from '../capture/filenames'
import { IconCamera, IconDownload, IconRecord, IconStop } from './icons'
import styles from './CaptureBar.module.css'

export interface CaptureBarProps {
  state: CaptureState
  /** regra 2: sem MediaRecorder/captureStream/formato → botão invisível */
  recorderSupported: boolean
  onPhoto: () => void
  onToggleRecord: () => void
  /**
   * Tocado PELO USUÁRIO: compartilha/salva o último arquivo guardado.
   * Chrome do Android bloqueia share/download disparados fora de um gesto
   * — por isso o app segura o blob e espera este toque.
   */
  onSaveLast: () => void
}

/**
 * Barra de captura S3 (foto PNG + clipe ≤ 60 s). Vive no centro da linha de
 * ações do visor, na mesma linguagem dos botões quadrados de 48 px.
 * Gravando: botão vira parar, Laranja-Tinta (estado ativo) + cronômetro.
 * Salva/erro: status curto e honesto (nome real do arquivo + tamanho real).
 */
export default function CaptureBar({
  state,
  recorderSupported,
  onPhoto,
  onToggleRecord,
  onSaveLast,
}: CaptureBarProps) {
  const recording = state.status === 'gravando'
  const [elapsed, setElapsed] = useState(0)

  // o cronômetro só sincroniza por intervalo (callback de evento externo);
  // o reset a 0 acontece no clique que inicia a gravação, sem setState
  // síncrono em effect
  useEffect(() => {
    if (state.status !== 'gravando') return
    const started = state.startedAtMs
    const id = window.setInterval(() => {
      setElapsed(Math.floor((Date.now() - started) / 1000))
    }, 500)
    return () => window.clearInterval(id)
  }, [state])

  const handleToggleRecord = (): void => {
    if (!recording) setElapsed(0)
    onToggleRecord()
  }

  let saved: { filename: string; bytes: number } | null = null
  if (state.status === 'salva') {
    saved = { filename: state.filename, bytes: state.bytes }
  }
  const errorText = state.status === 'erro' ? state.message : null

  return (
    <div className={styles.bar}>
      <button
        type="button"
        className={styles.btn}
        onClick={onPhoto}
        aria-label="Foto PNG"
        disabled={state.status === 'preparando'}
      >
        <IconCamera size={20} />
      </button>

      {recorderSupported && (
        <button
          type="button"
          className={recording ? `${styles.btn} ${styles.recording}` : styles.btn}
          onClick={handleToggleRecord}
          aria-label={recording ? 'Parar gravação' : 'Gravar clipe (até 60 s)'}
          aria-pressed={recording}
          disabled={state.status === 'finalizando'}
        >
          {recording ? <IconStop size={20} /> : <IconRecord size={20} />}
        </button>
      )}

      {recording && (
        <span className={styles.timer}>
          {elapsed}s / {Math.round(state.limitMs / 1000)}s
        </span>
      )}

      {recording && !state.hasAudio && (
        <span className={styles.status} role="status">
          sem som
        </span>
      )}

      {saved && (
        <button
          type="button"
          className={styles.saveChip}
          onClick={onSaveLast}
          aria-label={`Salvar ${saved.filename}`}
        >
          <IconDownload size={14} />
          <span className={styles.saveName}>{saved.filename}</span>
          <span className={styles.saveSize}>{formatBytes(saved.bytes)}</span>
        </button>
      )}

      {errorText && (
        <span className={styles.status} role="status">
          {errorText}
        </span>
      )}
    </div>
  )
}
