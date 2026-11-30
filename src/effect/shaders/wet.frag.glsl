#version 300 es
// Passe 6 — Camada úmida da aquarela (meia resolução, ping-pong).
// O pigmento é arrastado e difundido por ruído lento: movimento dissolve e
// sangra; quietude assenta e seca. A luminância da cor atual é preservada
// para rostos continuarem reconhecíveis. Água = 0 => o pipeline pula este
// passe (sem aquarela).
// Áudio: uAudioRms, uAudioOnset, uAudioBands, uAudioCentroid (S5).
// S9 — aquarela japonesa: A) borda fibrosa com recuo e halo de água limpa,
// B) gota que cai, espalha e seca deixando a linha de maré, C) lobos que
// esticam na direção do contorno da imagem, D) secagem desigual do papel.
// Cor reativa: uPaletteMix = 0 (Escuta 0) NÃO MUDA NADA da imagem aprovada.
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
// S9 — x = idade (s), y = x da queda, z = altura do pouso, w = energia
uniform vec4 uDrop;
// S9.1-1: 0 = gota grande e calma (cai devagar, espalha largo, maré forte);
//          1 = pequena e nervosa (cai rápido, dedos finos, seca quase com a
//          maré).
uniform float uDropT;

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
float lumOf(vec3 c) {
  return dot(c, vec3(0.2126, 0.7152, 0.0722));
}

void main() {
  vec2 t = vec2(uTime * 0.05, uTime * 0.04);
  // fluxo lento: o papel "molha" em direções que mudam devagar
  vec2 flow = vec2(vnoise(vUv * 6.0 + t), vnoise(vUv * 6.0 - t + 31.7)) - 0.5;

  // Áudio modula fluxo e difusão (S5). Só quando há cor reativa:
  // Escuta 0 => uPaletteMix = 0 => fluxo e difusão exatamente como no S5.
  flow *= 1.0 + uAudioRms * uPaletteMix * 0.5;
  float audioDiffusion = uAudioBands.x * 0.3 * uPaletteMix; // sub-bass difunde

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
  float dissolve = clamp(uWater * uDt * 3.0 + uAudioOnset * uPaletteMix * 0.2, 0.0, 1.0);
  wet.rgb = mix(wet.rgb, cur.rgb, 0.10 + 0.35 * dissolve);

  // S5/S9 — poças e gota reativa. O som decide tamanho, cor e presença.
  // A memória úmida difunde o rastro; Escuta 0 => uPaletteMix = 0 => nada.
  float energy = clamp(uPaletteMix * 2.1 + uAudioOnset * uPaletteMix * 0.5, 0.0, 1.0);
  if (energy <= 0.0) {
    wet.a = 0.0;
  } else {
    // C — a tinta "percebe" o desenho: o gradiente de luminância aponta
    // para a borda do rosto/objeto. Quatro leituras, uma vez por pixel.
    vec2 fine = uTexel * 0.5; // texel da imagem cheia (a memória é full-res)
    float gx = lumOf(texture(uColor, vUv + vec2(fine.x, 0.0)).rgb)
             - lumOf(texture(uColor, vUv - vec2(fine.x, 0.0)).rgb);
    float gy = lumOf(texture(uColor, vUv + vec2(0.0, fine.y)).rgb)
             - lumOf(texture(uColor, vUv - vec2(0.0, fine.y)).rgb);
    vec2 shapeDir = normalize(vec2(gx, gy) + vec2(0.0001));
    float shape = clamp(length(vec2(gx, gy)) * 5.0, 0.0, 1.0);

    vec3 baseTinta = clamp(wet.rgb, vec3(0.05), vec3(0.95));
    float edgeNoise = vnoise(vUv * 13.0 + vec2(uTime * 0.03, -uTime * 0.04));
    vec2 aspect = vec2(uTexel.y / uTexel.x, 1.0);
    vec3 tintedSum = vec3(0.0);
    float mask = 0.0;
    float total = 0.0;
    float haloSum = 0.0;
    float lum = lumOf(wet.rgb);

    for (int k = 0; k < 4; k++) {
      float fk = float(k);
      vec2 center = 0.10 + 0.80 * vec2(
        hash(vec2(fk + 1.0, 7.0)),
        hash(vec2(fk + 1.0, 19.0)));
      center += 0.035 * vec2(sin(uTime * 0.13 + fk * 2.1), cos(uTime * 0.11 - fk));
      float band = k == 0 ? uAudioBands.x : (k == 1 ? uAudioBands.y : uAudioBands.z);
      float radius = 0.065 + 0.09 * energy + 0.035 * band;
      vec2 rel = (vUv - center) * aspect;

      // A — borda de papel: macro (contorno), micro (dente) e fibra longa.
      // Nada de onda senoidal perfeita: o pigmento corre pelas fibras.
      float macro = vnoise(vUv * 9.0 + vec2(uTime * 0.02, -uTime * 0.015) + fk * 3.7);
      float micro = vnoise(vUv * vec2(26.0, 64.0) + vec2(-uTime * 0.03, uTime * 0.02) + fk * 11.0);
      float fibra = vnoise(vUv * vec2(8.0, 48.0) + fk * 5.0);
      float ang = atan(rel.y, rel.x + 0.00001);
      // C — o lobo se estica para onde a imagem muda de tom (contorno).
      float radial = dot(normalize(rel + vec2(0.0001)), shapeDir);
      float lobos = 0.11 * sin(3.0 * ang + fk * 2.3 + uTime * 0.05)
                  + 0.06 * sin(6.0 * ang - fk * 1.8 - uTime * 0.03)
                  + 0.03 * sin(11.0 * ang + fk * 4.0)
                  + shape * 0.24 * radial;
      float rimShift = 0.05 * (macro - 0.5);
      float d = length(rel) / (radius * (1.0 + lobos));
      d += (edgeNoise - 0.5) * 0.14 + (macro - 0.5) * 0.18
         + (micro - 0.5) * 0.07 + (fibra - 0.5) * 0.05;

      // Escorrimento curto: um fio fino desce da poça, sem virar chuva.
      float down = max(0.0, -rel.y / radius);
      float fio = smoothstep(0.55, 1.0, down) * (1.0 - smoothstep(1.5, 2.2, down));
      fio *= 1.0 - smoothstep(0.13, 0.34, abs(rel.x) / radius);
      fio *= 0.85 + 0.3 * fibra;
      d = min(d, mix(d, 0.78 + 0.16 * down, fio));

      float body = 1.0 - smoothstep(0.40, 1.0, d);
      float rim = smoothstep(0.70 + rimShift, 0.90 + rimShift, d)
                * (1.0 - smoothstep(0.96 + rimShift, 1.10 + rimShift, d));
      // A — backrun: logo após a borda, a água limpa empurra o pigmento.
      float halo = smoothstep(1.00 + rimShift, 1.07 + rimShift, d)
                 * (1.0 - smoothstep(1.15 + rimShift, 1.30 + rimShift, d));
      float local = (body + rim * (1.05 + 0.35 * shape)) * energy;
      if (local <= 0.001) continue;
      haloSum += halo * energy;

      vec3 pigment;
      if (uPaletteCount > 0) {
        int idx = int(mod(floor((uAudioCentroid + 0.17 * fk) * float(uPaletteCount)) + fk, float(uPaletteCount)));
        pigment = uPalette[idx];
      } else {
        // Vigília: quatro deslocamentos da PRÓPRIA tinta, sem hex inventado.
        if (k == 0) pigment = baseTinta * vec3(1.45, 0.80, 0.55);
        else if (k == 1) pigment = baseTinta * vec3(0.62, 1.02, 1.45);
        else if (k == 2) pigment = baseTinta * vec3(1.25, 0.65, 1.25);
        else pigment = baseTinta * vec3(0.95, 1.35, 0.60);
        pigment = clamp(pigment, 0.0, 1.0);
      }
      float pigLum = lumOf(pigment);
      vec3 tinted = clamp(pigment * (lum / max(pigLum, 0.02)), 0.0, 1.0);
      tintedSum += tinted * local;
      mask = max(mask, local);
      total += local;
    }

    vec3 tinta = total > 0.001 ? tintedSum / total : baseTinta;

    // B — a gota cai do topo, bate no papel, abre dedos capilares e seca
    // deixando a linha de maré. uDrop vem do relógio real do pipeline.
    // S9.1-1: o temperamento (uDropT) variia tamanho, queda e vida — grave
    // forte gera a gota grande; agudo, a pequena. A sombra usa o MESMO
    // ciclo com energia menor: o papel lembra a chuva anterior.
    if (uDrop.w > 0.01 && uDrop.x < 4.2) {
      float calma = 1.0 - uDropT;
      float fallDur = mix(0.36, 0.22, uDropT);          // nervosa cai rápido
      float fallT = clamp(uDrop.x / fallDur, 0.0, 1.0);
      vec2 pouso = vec2(uDrop.y, uDrop.z);
      vec2 queda = vec2(uDrop.y + 0.010 * sin(uDrop.y * 23.0),
                        mix(1.08, pouso.y, fallT * fallT));
      vec2 dr = (vUv - queda) * aspect;
      float r0 = (0.012 + 0.014 * uDrop.w) * mix(1.15, 0.72, uDropT);
      float tear = length(dr * vec2(1.0, 0.70 - 0.12 * fallT)) / r0;
      float caindo = 1.0 - step(fallDur, uDrop.x);
      float gota = (1.0 - smoothstep(0.65, 1.0, tear)) * caindo;

      float spreadT = clamp((uDrop.x - fallDur) / mix(1.25, 0.85, uDropT), 0.0, 1.0);
      float pousou = step(fallDur, uDrop.x);
      vec2 sr = (vUv - pouso) * aspect;
      float sang = atan(sr.y, sr.x + 0.00001);
      float dedos = vnoise(vec2(cos(sang), sin(sang)) * mix(7.0, 11.0, uDropT) + vec2(uDrop.y * 13.0, uTime * 0.02));
      float alvo = dot(normalize(sr + vec2(0.0001)), shapeDir);
      float srad = r0 * mix(0.8 + 3.8 * spreadT, 0.7 + 2.6 * spreadT, uDropT)
                 * (0.82 + mix(0.42, 0.28, uDropT) * dedos + shape * 0.18 * alvo);
      float sd = length(sr) / max(srad, 0.001);
      float mancha = (1.0 - smoothstep(0.42, 1.0, sd)) * pousou;
      float mare = smoothstep(0.80, 0.97, sd)
                 * (1.0 - smoothstep(1.02, mix(1.18, 1.06, uDropT), sd)) * pousou;
      // S9.1-2: a secagem é do CENTRO para fora — a poça se desfaz onde a
      // água era mais funda primeiro e deixa um anel fantasma por ~2 s:
      // a memória de onde a água esteve (ma, o intervalo do sumi-e).
      float tSeca = smoothstep(mix(1.35, 1.05, uDropT), mix(3.6, 2.6, uDropT), uDrop.x);
      float centro = clamp(1.0 - sd, 0.0, 1.0);
      float fantasma = smoothstep(tSeca * 0.55, tSeca, uDrop.x / mix(3.6, 2.6, uDropT) * 0.5);
      mancha *= 1.0 - tSeca * (0.55 + 0.45 * centro);
      fantasma *= (1.0 - tSeca) * step(0.5, tSeca) * 0.55 * (1.0 - uDropT * 0.5);
      float gotaLocal = clamp(gota * 1.25 + mancha * (1.0 - 0.45 * tSeca)
                        + mare * (0.40 + 0.70 * tSeca) + fantasma * mare
                        * (1.0 - smoothstep(0.5, 1.0, tSeca)), 0.0, 1.4) * uDrop.w;
      tintedSum += tinta * gotaLocal;
      total += gotaLocal;
      mask = max(mask, clamp(gotaLocal, 0.0, 1.0));
      haloSum += (1.0 - smoothstep(1.02, mix(1.12, 1.06, uDropT), sd)) * 0.08 * pousou * uDrop.w;
    }

    vec3 tintaFinal = total > 0.001 ? tintedSum / total : baseTinta;
    // A + S9.1-3 — o halo é tinta limpa com gradação sumi: em vez de voltar
    // de uma vez ao papel, passa por dois passos (papel → meio-tom → papel),
    // criando a "borda de respiração" que separa a mancha do papel. O
    // meio-tom é a própria tinta clareada — sem cor inventada.
    float haloForca = clamp(haloSum * 0.35, 0.0, 0.35);
    vec3 meioTom = mix(wet.rgb, tintaFinal, 0.45);
    tintaFinal = mix(tintaFinal, meioTom, haloForca * 0.6);
    tintaFinal = mix(tintaFinal, wet.rgb, haloForca * 0.4);
    wet.rgb = mix(wet.rgb, tintaFinal, clamp(mask * 1.15, 0.0, 0.86));

    // D — o papel japonês seca desigual: a fibra bebeágua em ritmos diferentes.
    float fibraSeca = vnoise(vUv * vec2(14.0, 46.0) + 5.0);
    float secagem = 0.26 + 0.20 * fibraSeca;
    wet.a = max(wet.a * max(1.0 - uDt * secagem, 0.0), clamp(mask, 0.0, 1.0));
  }

  // preserva a luminância da cor atual (rostos reconhecíveis)
  float keepL = lumOf(cur.rgb);
  float wetL = lumOf(wet.rgb);
  wet.rgb *= mix(1.0, keepL / max(wetL, 0.001), 0.35);
  outColor = vec4(wet.rgb, wet.a);
}
