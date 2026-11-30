#version 300 es
// Passe 6 — Camada úmida da aquarela (meia resolução, ping-pong).
// O pigmento é arrastado e difundido por ruído lento: movimento dissolve e
// sangra; quietude assenta e seca. A luminância da cor atual é preservada
// para rostos continuarem reconhecíveis. Água = 0 => o pipeline pula este
// passe (sem aquarela).
// Áudio: uAudioRms, uAudioOnset, uAudioBands, uAudioCentroid (S5).
// Cor reativa: manchas de pigmento dentro desta mesma camada úmida —
// uPaletteMix = 0 (Escuta 0) não muda NADA da imagem aprovada.
precision highp float;

in vec2 vUv;
out vec4 outColor;

uniform sampler2D uWetPrev;  // memória úmida (quadro anterior)
uniform sampler2D uColor;    // cor atual (com atraso do tempo onírico)
uniform vec2 uTexel;         // 1 / resolução meia (destino)
uniform float uDt;
uniform float uTime;         // congelado se movimento 0
uniform float uWater;        // 0..1 (controle Água)
uniform float uSeed;
// Áudio (S5) — todos 0 quando Escuta = 0
uniform float uAudioRms;
uniform float uAudioOnset;
uniform vec4 uAudioBands;    // sub, low, mid, high
uniform float uAudioCentroid; // 0..1
uniform int uPaletteCount;   // 0 = Vigília (sem cores fixas)
uniform vec3 uPalette[16];   // as mesmas cores da paleta escolhida
uniform float uPaletteMix;   // 0..1 (força da mancha de cor)

float hash(vec2 p) {
  p = fract(p * vec2(233.34, 851.73) + uSeed);
  p += dot(p, p + 23.45);
  return fract(p.x * p.y);
}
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

void main() {
  vec2 t = vec2(uTime * 0.05, uTime * 0.04);
  // fluxo lento: o papel "molha" em direções que mudam devagar
  vec2 flow = vec2(vnoise(vUv * 6.0 + t), vnoise(vUv * 6.0 - t + 31.7)) - 0.5;

  // Áudio modula fluxo e difusão (S5)
  flow *= 1.0 + uAudioRms * 0.5;
  float audioDiffusion = uAudioBands.x * 0.3; // sub-bass aumenta difusão

  vec2 uv = vUv + flow * uWater * 0.012;

  vec4 adv = texture(uWetPrev, uv);
  // difusão: média dos vizinhos, mais forte quanto mais água
  vec2 tx = uTexel;
  vec4 dif = (
    texture(uWetPrev, uv + vec2(-1.0, 0.0) * tx) +
    texture(uWetPrev, uv + vec2(1.0, 0.0) * tx) +
    texture(uWetPrev, uv + vec2(0.0, -1.0) * tx) +
    texture(uWetPrev, uv + vec2(0.0, 1.0) * tx)
  ) * 0.25;

  // Áudio aumenta difusão
  float diffusion = clamp(uWater * uDt * 6.0 + audioDiffusion, 0.0, 1.0);
  vec4 wet = mix(adv, dif, diffusion);

  vec4 cur = texture(uColor, vUv);
  // movimento dissolve e sangra; quietude assenta e seca
  float dissolve = clamp(uWater * uDt * 3.0 + uAudioOnset * 0.2, 0.0, 1.0);
  wet = mix(wet, cur, 0.10 + 0.35 * dissolve);

  // S5 — manchas de cor: o som escolhe o pigmento e o ruído lento desenha
  // a mancha, que depois difunde como a própria aquarela. Sem som, nada.
  float stainNoise = vnoise(vUv * 7.0 + vec2(uTime * 0.02, -uTime * 0.02));
  // O passe já só roda com Água > 0; não multiplicar por uWater de novo,
  // senão a mancha fica fina demais para aparecer no aparelho.
  float stain = smoothstep(0.42, 0.80, stainNoise) * uPaletteMix;
  if (stain > 0.0) {
    vec3 pigment;
    if (uPaletteCount > 0) {
      // Voz aguda puxa uma cor mais clara da MESMA paleta; o ruído varia
      // a posição da mancha sem inventar hex novo.
      float tone = clamp(uAudioCentroid + uAudioOnset * 0.25, 0.0, 0.999);
      int idx = int(mod(floor(tone * float(uPaletteCount)) + floor(stainNoise * 3.0), float(uPaletteCount)));
      pigment = uPalette[idx];
    } else {
      // Vigília: o pigmento é a própria tinta, com o matiz deslocado pelas
      // bandas — a paleta continua a cores da cena.
      pigment = clamp(wet.rgb * (vec3(1.0) + 0.7 * vec3(
        uAudioBands.z - uAudioBands.x,
        uAudioBands.y - uAudioBands.z,
        uAudioBands.x - uAudioBands.y)), 0.0, 1.0);
    }
    float lum = dot(wet.rgb, vec3(0.2126, 0.7152, 0.0722));
    float pigLum = dot(pigment, vec3(0.2126, 0.7152, 0.0722));
    vec3 tinted = clamp(pigment * (lum / max(pigLum, 0.001)), 0.0, 1.0);
    wet.rgb = mix(wet.rgb, tinted, clamp(stain * 1.1, 0.0, 0.6));
  }
  // preserva a luminância da cor atual (rostos reconhecíveis)
  float keepL = dot(cur.rgb, vec3(0.2126, 0.7152, 0.0722));
  float wetL = dot(wet.rgb, vec3(0.2126, 0.7152, 0.0722));
  wet.rgb *= mix(1.0, keepL / max(wetL, 0.001), 0.35);
  outColor = vec4(wet.rgb, 1.0);
}
