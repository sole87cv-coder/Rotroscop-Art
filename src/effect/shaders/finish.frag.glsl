#version 300 es
// Passe 8 — Acabamento: veladura multiplicativa sobre papel (tingido para
// paletas escuras), sangramento da camada úmida nas bordas do traço, traço
// legível por cima, granulação e grão ESTÁTICOS (seed fixa; com movimento 0
// nada aqui depende de tempo), contraste suave e vinheta discreta.
// Áudio: uAudioRms, uAudioBands, uAudioOnset, uAudioCentroid (S5)
// S9: backrun (água limpa no fim da mancha) e fibra de papel japonês — só
// quando há cor reativa; Escuta 0 mantém o acabamento aprovado.
precision highp float;

in vec2 vUv;
out vec4 outColor;

uniform sampler2D uColor;  // memória temporal (cor com atraso)
uniform sampler2D uTrace;  // máscara do traço
uniform sampler2D uWet;    // camada úmida (ou uColor quando Água = 0)
uniform float uWater;      // 0..1
uniform float uPaperTint;  // 0 = papel giz, 1 = papel tingido (paleta escura)
uniform float uSeed;
uniform vec2 uRes;
// Áudio (S5) — todos 0 quando Escuta = 0
uniform float uAudioRms;
uniform vec4 uAudioBands;  // sub, low, mid, high
uniform float uAudioOnset;
uniform float uAudioCentroid;
uniform float uPaletteMix;   // 0 = visual aprovado; >0 = pingos reativos

float hash(vec2 p) {
  p = fract(p * vec2(233.34, 851.73) + uSeed);
  p += dot(p, p + 23.45);
  return fract(p.x * p.y);
}

void main() {
  vec3 color = texture(uColor, vUv).rgb;
  vec3 wet = texture(uWet, vUv).rgb;
  float line = texture(uTrace, vUv).r;

  // papel: giz claro, ou tingido quando a paleta é escura
  vec3 paper = mix(vec3(0.961, 0.945, 0.902), vec3(0.149, 0.145, 0.188), uPaperTint);

  // veladura multiplicativa: tinta transparente sobre papel
  vec3 glaze = color * mix(paper, vec3(1.0), 0.35) + paper * 0.10;

  // sangra só de leve, e mais onde o traço marca borda (áreas úmidas)
  vec3 painted = mix(glaze, wet * mix(paper, vec3(1.0), 0.4), uWater * (0.25 + 0.5 * line));

  // Pingos reativos: o rastro guardado no alpha da aquarela ganha uma
  // passagem direta até a imagem. Escuta 0 => uPaletteMix = 0 => nada muda.
  float stain = uPaletteMix > 0.0 ? texture(uWet, vUv).a : 0.0;
  painted = mix(painted, wet, clamp(stain * uPaletteMix * 1.1, 0.0, 0.72));

  // S9/A — backrun: onde a poça termina, água limpa afasta o pigmento e
  // devolve o papel. Só com cor reativa ligada; Escuta 0 não entra aqui.
  if (uPaletteMix > 0.0) {
    float haloViz = texture(uWet, vUv + vec2(2.0 / uRes.x, 0.0)).a;
    haloViz = max(haloViz, texture(uWet, vUv - vec2(2.0 / uRes.x, 0.0)).a);
    haloViz = max(haloViz, texture(uWet, vUv + vec2(0.0, 2.0 / uRes.y)).a);
    haloViz = max(haloViz, texture(uWet, vUv - vec2(0.0, 2.0 / uRes.y)).a);
    float halo = clamp(haloViz - stain, 0.0, 1.0) * (1.0 - stain);
    painted = mix(painted, paper, halo * 0.32 * uPaletteMix);
  }

  // traço por cima, legível: giz escuro sobre claro, claro sobre escuro
  float inkMix = mix(0.85, 0.7, uPaperTint);
  vec3 ink = mix(painted, vec3(mix(0.07, 0.93, uPaperTint)), line * inkMix);

  // granulação da aquarela + grão de papel: hash ESTÁTICO (não depende de t)
  float grain = (hash(floor(vUv * uRes)) - 0.5) * 0.05;
  float granulation = (hash(floor(vUv * uRes * 0.25) * 1.7) - 0.5) * 0.06 * (0.4 + uWater);

  // Áudio modula grão e granulação (S5)
  grain *= 1.0 + uAudioRms * 0.5;
  granulation *= 1.0 + uAudioOnset * 0.3;

  ink += grain + granulation;

  // S9/D — papel japonês: fibra longa em duas direções e pigmento que
  // assenta no "dente" da mancha úmida. Escuta 0 mantém o grão aprovado.
  if (uPaletteMix > 0.0) {
    vec2 f1 = floor(vUv * vec2(uRes.x * 0.7, uRes.y * 0.09));
    vec2 f2 = floor(vUv * vec2(uRes.x * 0.11, uRes.y * 0.62) + 19.0);
    float fibra = (hash(f1) - 0.5) * 0.042 + (hash(f2) - 0.5) * 0.022;
    float dente = (hash(floor(vUv * uRes * 0.5 + 7.0)) - 0.5) * 0.028 * stain;
    ink += (fibra * (0.6 + 0.4 * uWater) + dente) * uPaletteMix;
  }

  // contraste suave em direção ao meio
  ink = (ink - 0.5) * 1.06 + 0.5;

  // vinheta sutil
  vec2 q = vUv - 0.5;
  float vig = 1.0 - dot(q, q) * 0.55;
  outColor = vec4(clamp(ink * vig, 0.0, 1.0), 1.0);
}
