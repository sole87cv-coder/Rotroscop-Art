#version 300 es
// Passe 3 — Traço: Sobel sobre a luminância suavizada, smoothstep, e
// espessura/deslocamento irregulares por ruído (seed fixa).
// Controle: Intensidade do traço + Movimento das linhas (respiração do
// traço acontece AQUI; com movimento 0 e tempo congelado, o traço é
// idêntico quadro a quadro).
// Áudio: uAudioOnset, uAudioBands (S5)
precision highp float;

in vec2 vUv;
out vec4 outColor;

uniform sampler2D uSrc;      // imagem suavizada (blur)
uniform vec2 uTexel;
uniform float uIntensity;    // 0..1
uniform float uMotion;       // 0..1 (Movimento das linhas)
uniform float uTime;         // congelado quando movimento = 0
uniform float uSeed;
// Áudio (S5) — todos 0 quando Escuta = 0
uniform float uAudioOnset;
uniform vec4 uAudioBands;    // sub, low, mid, high

float hash(vec2 p) {
  p = fract(p * vec2(233.34, 851.73) + uSeed);
  p += dot(p, p + 23.45);
  return fract(p.x * p.y);
}
// ruído de valor com interpolação suave — 2 oitavas baratas
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash(i);
  float b = hash(i + vec2(1.0, 0.0));
  float c = hash(i + vec2(0.0, 1.0));
  float d = hash(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float luma(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }

void main() {
  // deslocamento irregular: o traço "habita" outro lugar a cada respiração
  vec2 wob = (vec2(vnoise(vUv * 14.0 + uTime), vnoise(vUv * 14.0 - uTime)) - 0.5)
             * uMotion * 2.5 * uTexel * 8.0;

  // Áudio modula wobble (onset) e espessura (bands.low)
  wob *= 1.0 + uAudioOnset * 2.0;
  float audioThickness = uAudioBands.y * 0.3; // low band

  vec2 uv = vUv + wob;

  float tl = luma(texture(uSrc, uv + vec2(-1.0, -1.0) * uTexel).rgb);
  float t  = luma(texture(uSrc, uv + vec2(0.0, -1.0) * uTexel).rgb);
  float tr = luma(texture(uSrc, uv + vec2(1.0, -1.0) * uTexel).rgb);
  float l  = luma(texture(uSrc, uv + vec2(-1.0, 0.0) * uTexel).rgb);
  float r  = luma(texture(uSrc, uv + vec2(1.0, 0.0) * uTexel).rgb);
  float bl = luma(texture(uSrc, uv + vec2(-1.0, 1.0) * uTexel).rgb);
  float b  = luma(texture(uSrc, uv + vec2(0.0, 1.0) * uTexel).rgb);
  float br = luma(texture(uSrc, uv + vec2(1.0, 1.0) * uTexel).rgb);

  float gx = (tr + 2.0 * r + br) - (tl + 2.0 * l + bl);
  float gy = (bl + 2.0 * b + br) - (tl + 2.0 * t + tr);
  float mag = sqrt(gx * gx + gy * gy);

  // espessura irregular: limiar respira com ruído de baixa frequência.
  // line = 1 NAS BORDAS (mag alto), 0 nas regiões planas — fórmula lida,
  // não invertida (inverter cobriria a cena inteira de tinta).
  float thick = vnoise(vUv * 9.0 + uSeed + uTime * 0.5);
  float lo = mix(0.16, 0.06, uIntensity) * (0.8 + 0.4 * thick);
  lo *= 1.0 - audioThickness; // onset/baixo reduz limiar = traço mais grosso
  float line = smoothstep(lo, lo + 0.10, mag);
  line *= uIntensity;
  outColor = vec4(vec3(line), 1.0);
}
