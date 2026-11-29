#version 300 es
// Triângulo de tela cheia compartilhado por todos os passes.
// Atributo 0 = posição em espaço de corte (-1..3).
in vec2 aPos;
out vec2 vUv;

void main() {
  vUv = aPos * 0.5 + 0.5;
  gl_Position = vec4(aPos, 0.0, 1.0);
}
