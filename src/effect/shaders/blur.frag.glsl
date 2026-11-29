#version 300 es
// Passe 1 — Suavização que preserva bordas (bilateral 5x5).
// Controle: Abstração. O plano recomenda bilateral sobre Kuwahara:
// custo previsível e bordas preservadas; o chapado "pintado" já vem da
// quantização OKLab + camada úmida.
precision highp float;

in vec2 vUv;
out vec4 outColor;

uniform sampler2D uSrc;
uniform vec2 uTexel;   // 1 / resolução do destino
uniform float uSigma;  // alcance espacial em px (1.2..3.5)
uniform float uRange;  // sigma de cor (0.05..0.35)

void main() {
  vec4 c = texture(uSrc, vUv);
  vec4 sum = c;
  float wsum = 1.0;
  for (int y = -2; y <= 2; y++) {
    for (int x = -2; x <= 2; x++) {
      if (x == 0 && y == 0) continue;
      vec2 o = vec2(float(x), float(y));
      vec4 s = texture(uSrc, vUv + o * uTexel);
      float spatial = exp(-dot(o, o) / (2.0 * uSigma * uSigma));
      vec3 d = s.rgb - c.rgb;
      float range = exp(-dot(d, d) / (2.0 * uRange * uRange));
      float w = spatial * range;
      sum += s * w;
      wsum += w;
    }
  }
  outColor = sum / wsum;
}
