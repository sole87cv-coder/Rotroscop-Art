#version 300 es
// Passe 6 — Camada úmida da aquarela (meia resolução, ping-pong).
// O pigmento é arrastado e difundido por ruído lento: movimento dissolve e
// sangra; quietude assenta e seca. A luminância da cor atual é preservada
// para rostos continuarem reconhecíveis. Água = 0 => o pipeline pula este
// passe (sem aquarela).
// Áudio: uAudioRms, uAudioOnset, uAudioBands, uAudioCentroid (S5).
// Cor reativa: pingos de pigmento dentro desta mesma camada úmida. O alpha
// carrega o rastro das gotas (aquarela difunde e seca). uPaletteMix = 0
// (Escuta 0) não muda NADA da imagem aprovada.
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
  // movimento dissolve e sangra; quietude assenta e seca.
  // Só o RGB vem da cor atual: o alpha guarda o rastro dos pingos reativos.
  float dissolve = clamp(uWater * uDt * 3.0 + uAudioOnset * 0.2, 0.0, 1.0);
  wet.rgb = mix(wet.rgb, cur.rgb, 0.10 + 0.35 * dissolve);

  // S5 — pingos de aquarela: quatro gotas irregulares com borda de pigmento.
  // O som decide o tamanho, a cor e a presença de cada gota. A memória úmida
  // difunde o rastro; Escuta 0 => uPaletteMix = 0 => nenhuma gota.
  float energy = clamp(uPaletteMix * 2.1 + uAudioOnset * 0.5, 0.0, 1.0);
  if (energy <= 0.0) {
    wet.a = 0.0;
  } else {
    float edgeNoise = vnoise(vUv * 13.0 + vec2(uTime * 0.03, -uTime * 0.04));
    vec2 aspect = vec2(uTexel.y / uTexel.x, 1.0);
    vec3 tintedSum = vec3(0.0);
    float mask = 0.0;
    float total = 0.0;
    float lum = dot(wet.rgb, vec3(0.2126, 0.7152, 0.0722));

    for (int k = 0; k < 4; k++) {
      float fk = float(k);
      vec2 center = 0.10 + 0.80 * vec2(
        hash(vec2(fk + 1.0, 7.0)),
        hash(vec2(fk + 1.0, 19.0)));
      center += 0.035 * vec2(sin(uTime * 0.13 + fk * 2.1), cos(uTime * 0.11 - fk));
      float band = k == 0 ? uAudioBands.x : (k == 1 ? uAudioBands.y : uAudioBands.z);
      float radius = 0.065 + 0.09 * energy + 0.035 * band;
      float d = length((vUv - center) * aspect) / radius;
      d += (edgeNoise - 0.5) * 0.22;

      float body = 1.0 - smoothstep(0.35, 1.0, d);
      float rim = smoothstep(0.65, 0.90, d) * (1.0 - smoothstep(0.95, 1.10, d));
      float local = (body + rim * 1.1) * energy;
      if (local <= 0.001) continue;

      vec3 pigment;
      if (uPaletteCount > 0) {
        int idx = int(mod(floor((uAudioCentroid + 0.17 * fk) * float(uPaletteCount)) + fk, float(uPaletteCount)));
        pigment = uPalette[idx];
      } else {
        // Vigília: três deslocamentos da PRÓPRIA tinta, sem hex inventado.
        vec3 base = clamp(wet.rgb, vec3(0.05), vec3(0.95));
        if (k == 0) pigment = base * vec3(1.45, 0.80, 0.55);
        else if (k == 1) pigment = base * vec3(0.62, 1.02, 1.45);
        else if (k == 2) pigment = base * vec3(1.25, 0.65, 1.25);
        else pigment = base * vec3(0.95, 1.35, 0.60);
        pigment = clamp(pigment, 0.0, 1.0);
      }
      float pigLum = dot(pigment, vec3(0.2126, 0.7152, 0.0722));
      vec3 tinted = clamp(pigment * (lum / max(pigLum, 0.02)), 0.0, 1.0);
      tintedSum += tinted * local;
      mask = max(mask, local);
      total += local;
    }

    vec3 tinta = tintedSum / max(total, 0.001);
    wet.rgb = mix(wet.rgb, tinta, clamp(mask * 1.15, 0.0, 0.86));
    // Rastro viaja no alpha da memória úmida e seca devagar.
    wet.a = max(wet.a * max(1.0 - uDt * 0.35, 0.0), clamp(mask, 0.0, 1.0));
  }

  // preserva a luminância da cor atual (rostos reconhecíveis)
  float keepL = dot(cur.rgb, vec3(0.2126, 0.7152, 0.0722));
  float wetL = dot(wet.rgb, vec3(0.2126, 0.7152, 0.0722));
  wet.rgb *= mix(1.0, keepL / max(wetL, 0.001), 0.35);
  outColor = vec4(wet.rgb, wet.a);
}
