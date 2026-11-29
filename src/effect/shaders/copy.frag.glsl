#version 300 es
// Copia simples entre texturas. Usada para MIGRAR as memórias (temporal e
// úmida) quando o nível de desempenho muda o tamanho dos buffers — o modo
// adaptativo não pode apagar a memória do sonho.
precision highp float;

in vec2 vUv;
out vec4 outColor;

uniform sampler2D uSrc;

void main() {
  outColor = texture(uSrc, vUv);
}
