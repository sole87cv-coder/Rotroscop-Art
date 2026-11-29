/**
 * Utilitários WebGL2: compilação, FBOs e ping-pong.
 * Regras do prompt: nada é criado por quadro (buffers reutilizados),
 * sem getError no loop, recursos liberados por dispose().
 */

export interface Fbo {
  framebuffer: WebGLFramebuffer
  texture: WebGLTexture
  width: number
  height: number
}

export function compileShader(
  gl: WebGL2RenderingContext,
  type: number,
  source: string,
  name: string,
): WebGLShader {
  const shader = gl.createShader(type)
  if (!shader) throw new Error(`falha ao criar shader: ${name}`)
  gl.shaderSource(shader, source)
  gl.compileShader(shader)
  if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(shader) ?? 'sem log'
    gl.deleteShader(shader)
    // Lançar aqui é intencional: shader quebrado é erro de build, não de runtime.
    throw new Error(`shader "${name}": ${log}`)
  }
  return shader
}

export function createProgram(
  gl: WebGL2RenderingContext,
  vertexSource: string,
  fragmentSource: string,
  name: string,
): WebGLProgram {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vertexSource, `${name}.vert`)
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fragmentSource, `${name}.frag`)
  const program = gl.createProgram()
  if (!program) throw new Error(`falha ao criar programa: ${name}`)
  gl.attachShader(program, vs)
  gl.attachShader(program, fs)
  gl.linkProgram(program)
  gl.deleteShader(vs)
  gl.deleteShader(fs)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(program) ?? 'sem log'
    gl.deleteProgram(program)
    throw new Error(`link "${name}": ${log}`)
  }
  return program
}

/** Triângulo que cobre a tela inteira; criado uma única vez por contexto. */
export function createFullscreenTriangle(gl: WebGL2RenderingContext): WebGLVertexArrayObject {
  const vao = gl.createVertexArray()
  if (!vao) throw new Error('falha ao criar VAO')
  gl.bindVertexArray(vao)
  const buffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  gl.bindVertexArray(null)
  return vao
}

export function createFbo(gl: WebGL2RenderingContext, width: number, height: number): Fbo {
  const texture = gl.createTexture()
  if (!texture) throw new Error('falha ao criar textura')
  gl.bindTexture(gl.TEXTURE_2D, texture)
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null)
  // RGBA8 + LINEAR: escolha consciente (iOS não renderiza float; ver PLANO.md §6)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  const framebuffer = gl.createFramebuffer()
  if (!framebuffer) throw new Error('falha ao criar framebuffer')
  gl.bindFramebuffer(gl.FRAMEBUFFER, framebuffer)
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0)
  gl.bindFramebuffer(gl.FRAMEBUFFER, null)
  gl.bindTexture(gl.TEXTURE_2D, null)
  return { framebuffer, texture, width, height }
}

export function disposeFbo(gl: WebGL2RenderingContext, fbo: Fbo): void {
  gl.deleteFramebuffer(fbo.framebuffer)
  gl.deleteTexture(fbo.texture)
}

/**
 * Desenha o triângulo de tela cheia no FBO destino (ou na tela se null).
 * Ao desenhar na tela, o viewport volta para o tamanho do canvas —
 * esquecer isso desenha só num canto (bug clássico de ping-pong).
 */
export function drawTo(
  gl: WebGL2RenderingContext,
  vao: WebGLVertexArrayObject,
  target: Fbo | null,
  screenSize?: [number, number],
): void {
  gl.bindFramebuffer(gl.FRAMEBUFFER, target ? target.framebuffer : null)
  if (target) {
    gl.viewport(0, 0, target.width, target.height)
  } else if (screenSize) {
    gl.viewport(0, 0, screenSize[0], screenSize[1])
  }
  gl.bindVertexArray(vao)
  gl.drawArrays(gl.TRIANGLES, 0, 3)
  gl.bindVertexArray(null)
}

export function bindTexture(gl: WebGL2RenderingContext, unit: number, texture: WebGLTexture): void {
  gl.activeTexture(gl.TEXTURE0 + unit)
  gl.bindTexture(gl.TEXTURE_2D, texture)
}
