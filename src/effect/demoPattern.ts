/**
 * Fonte procedural para `?demo=1`: padrão FIXO (não animado) com formas,
 * bordas e cores variadas. Serve para desenvolver o pipeline sem câmera e
 * para o teste de determinismo: com Movimento=0 e Água=0, dois quadros
 * consecutivos renderizados a partir desta imagem devem ser idênticos.
 */
export function createDemoPattern(width = 512, height = 910): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('canvas 2d indisponível')

  // fundo em gradiente suave (regiões de cor grandes para a quantização)
  const bg = ctx.createLinearGradient(0, 0, width, height)
  bg.addColorStop(0, '#3a3550')
  bg.addColorStop(0.5, '#6e5a4a')
  bg.addColorStop(1, '#20242e')
  ctx.fillStyle = bg
  ctx.fillRect(0, 0, width, height)

  // "rosto" simples: oval + olhos (luminância deve continuar reconhecível)
  ctx.fillStyle = '#d8b48f'
  ctx.beginPath()
  ctx.ellipse(width * 0.5, height * 0.38, width * 0.22, height * 0.14, 0, 0, Math.PI * 2)
  ctx.fill()
  ctx.fillStyle = '#2b2436'
  for (const ex of [0.43, 0.57]) {
    ctx.beginPath()
    ctx.ellipse(width * ex, height * 0.36, 10, 6, 0, 0, Math.PI * 2)
    ctx.fill()
  }

  // formas com bordas fortes (o traço precisa ter o que morder)
  ctx.fillStyle = '#efd9a7'
  ctx.fillRect(width * 0.1, height * 0.62, width * 0.3, height * 0.1)
  ctx.fillStyle = '#9b7fd4'
  ctx.beginPath()
  ctx.arc(width * 0.72, height * 0.7, width * 0.16, 0, Math.PI * 2)
  ctx.fill()
  ctx.strokeStyle = '#f5f1e6'
  ctx.lineWidth = 6
  ctx.beginPath()
  ctx.moveTo(width * 0.15, height * 0.85)
  ctx.bezierCurveTo(width * 0.4, height * 0.75, width * 0.6, height * 0.95, width * 0.85, height * 0.85)
  ctx.stroke()

  return canvas
}
