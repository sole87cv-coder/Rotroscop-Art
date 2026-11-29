#version 300 es
// Passe 2 — Quantização em OKLab (4..16 níveis) com dither contra o
// serrilhado, e mistura opcional com paleta fixa. Vigília = 0 cores de
// paleta (usa as cores da cena).
precision highp float;

in vec2 vUv;
out vec4 outColor;

uniform sampler2D uSrc;
uniform int uLevels;         // 4..16
uniform float uSeed;         // seed fixa
uniform vec2 uRes;
uniform int uPaletteCount;   // 0 = Vigília
uniform vec3 uPalette[16];

vec3 srgb2lin(vec3 c) {
  return mix(c / 12.92, pow((c + 0.055) / 1.055, vec3(2.4)), step(vec3(0.04045), c));
}
vec3 lin2srgb(vec3 c) {
  return mix(c * 12.92, 1.055 * pow(max(c, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055, step(vec3(0.0031308), c));
}
// OKLab de Björn Ottosson — matizes estáveis sob quantização.
vec3 rgb2oklab(vec3 c) {
  vec3 l = srgb2lin(c);
  float l_ = 0.4122214708 * l.r + 0.5363325363 * l.g + 0.0514459929 * l.b;
  float m_ = 0.2119034982 * l.r + 0.6806995451 * l.g + 0.1073969566 * l.b;
  float s_ = 0.0883024619 * l.r + 0.2817188376 * l.g + 0.6299787005 * l.b;
  l_ = pow(max(l_, 0.0), 1.0 / 3.0);
  m_ = pow(max(m_, 0.0), 1.0 / 3.0);
  s_ = pow(max(s_, 0.0), 1.0 / 3.0);
  return vec3(
    0.2104542553 * l_ + 0.7936177850 * m_ - 0.0040720468 * s_,
    1.9779984951 * l_ - 2.4285922050 * m_ + 0.4505937099 * s_,
    0.0259040371 * l_ + 0.7827717662 * m_ - 0.8086757660 * s_);
}
vec3 oklab2rgb(vec3 lab) {
  float l_ = lab.x + 0.3963377774 * lab.y + 0.2158037573 * lab.z;
  float m_ = lab.x - 0.1055613458 * lab.y - 0.0638541728 * lab.z;
  float s_ = lab.x - 0.0894841775 * lab.y - 1.2914855480 * lab.z;
  l_ = l_ * l_ * l_;
  m_ = m_ * m_ * m_;
  s_ = s_ * s_ * s_;
  vec3 lin = vec3(
     4.0767416621 * l_ - 3.3077115913 * m_ + 0.2309699292 * s_,
    -1.2684380046 * l_ + 2.6097574011 * m_ - 0.3413193965 * s_,
    -0.0041960863 * l_ - 0.7034186147 * m_ + 1.7076147010 * s_);
  return clamp(lin2srgb(lin), 0.0, 1.0);
}
float hash(vec2 p) {
  p = fract(p * vec2(233.34, 851.73) + uSeed);
  p += dot(p, p + 23.45);
  return fract(p.x * p.y);
}

void main() {
  vec3 rgb = texture(uSrc, vUv).rgb;
  vec3 lab = rgb2oklab(rgb);
  float n = (hash(floor(vUv * uRes)) - 0.5) / max(float(uLevels), 1.0);
  float lv = float(uLevels);
  lab.x = floor((lab.x + n) * lv) / lv;
  // croma vive em ±0.4; quantizar na sua própria escala (passo 0.8/lv)
  // preserva saturação — a escala da luminância a achatava em cinza
  lab.y = floor(((lab.y + 0.4) / 0.8 + n) * lv) / lv * 0.8 - 0.4;
  lab.z = floor(((lab.z + 0.4) / 0.8 + n) * lv) / lv * 0.8 - 0.4;
  vec3 outRgb = oklab2rgb(lab);
  if (uPaletteCount > 0) {
    float best = 1e9;
    vec3 chosen = outRgb;
    for (int i = 0; i < 16; i++) {
      if (i >= uPaletteCount) break;
      float d = distance(outRgb, uPalette[i]);
      if (d < best) {
        best = d;
        chosen = uPalette[i];
      }
    }
    outRgb = mix(outRgb, chosen, 0.75);
  }
  outColor = vec4(outRgb, 1.0);
}
