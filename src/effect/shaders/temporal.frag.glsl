#version 300 es
// Passe 5/7 — Coerência temporal + Tempo onírico: a cor nova se infiltra
// com atraso; o pigmento antigo desaparece aos poucos. Persistência tau
// calculada pelo tempo decorrido: a = 1 - exp(-dt/tau), irregular por
// região. O TRAÇO nunca passa por aqui (continua no presente).
precision highp float;

in vec2 vUv;
out vec4 outColor;

uniform sampler2D uNew;   // cor quantizada deste quadro
uniform sampler2D uMem;   // memória do quadro anterior
uniform float uDt;        // segundos desde o último quadro
uniform float uTau;       // persistência 0.2..2.5 s (Tempo de sonho)
uniform float uSeed;

float hash(vec2 p) {
  p = fract(p * vec2(233.34, 851.73) + uSeed);
  p += dot(p, p + 23.45);
  return fract(p.x * p.y);
}

void main() {
  vec4 n = texture(uNew, vUv);
  vec4 m = texture(uMem, vUv);
  // região respira em ciclos lentos: atraso irregular como lembrança
  float region = 0.6 + 0.8 * hash(floor(vUv * 90.0) + floor(uSeed));
  float a = 1.0 - exp(-uDt / max(uTau * region, 0.001));
  outColor = vec4(mix(m.rgb, n.rgb, a), 1.0);
}
