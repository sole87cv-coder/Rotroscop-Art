/**
 * Salvar uma captura: Web Share (arquivos) quando existe e aceita;
 * senão download direto. Nada é enviado para fora do aparelho — share é
 * escolha do usuário e download fica local. (regra: 100% local)
 */

export type SaveMethod = 'share' | 'download'

export async function saveCapture(
  blob: Blob,
  filename: string,
  mime: string,
): Promise<SaveMethod> {
  if (typeof navigator.share === 'function') {
    const file = new File([blob], filename, { type: mime })
    try {
      if (navigator.canShare({ files: [file] })) {
        await navigator.share({ files: [file], title: 'Rotroscop-Art' })
        return 'share'
      }
    } catch {
      // cancelado ou indisponível: segue para download
    }
  }

  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000)
  return 'download'
}
