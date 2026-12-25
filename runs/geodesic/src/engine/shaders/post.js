import { HASH, HEADER, LETTERS, NUMERALS } from './common.js';

/** Geodesic and accumulation targets hold c / (1 + peak/4) so that averaging samples stays clean at very bright edges. */
export const RESOLVE = /* glsl */ `${HEADER}
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uSource;
uniform float uExposure;
void main() {
  vec3 c = texture(uSource, vUv).rgb;
  float peak = max(c.r, max(c.g, c.b));
  outColor = vec4(c / max(1.0 - 0.25 * peak, 2e-4) * uExposure, 1.0);
}`;

export const COPY = /* glsl */ `${HEADER}
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uSource;
uniform float uWeight;
void main() { outColor = texture(uSource, vUv) * uWeight; }`;

export const DOWNSAMPLE = /* glsl */ `${HEADER}
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uSource;
uniform vec2 uTexel;
uniform bool uFirst;
vec3 tap(vec2 o) { return max(texture(uSource, vUv + o * uTexel).rgb, 0.0); }
vec3 calm(vec3 c) { return c / (1.0 + 0.02 * max(c.r, max(c.g, c.b))); }
void main() {
  vec3 a = tap(vec2(-2, 2)), b = tap(vec2(0, 2)), c = tap(vec2(2, 2));
  vec3 d = tap(vec2(-2, 0)), e = tap(vec2(0, 0)), f = tap(vec2(2, 0));
  vec3 g = tap(vec2(-2, -2)), h = tap(vec2(0, -2)), i = tap(vec2(2, -2));
  vec3 j = tap(vec2(-1, 1)), k = tap(vec2(1, 1)), l = tap(vec2(-1, -1)), m = tap(vec2(1, -1));
  if (uFirst) {
    a = calm(a); b = calm(b); c = calm(c); d = calm(d); e = calm(e); f = calm(f); g = calm(g);
    h = calm(h); i = calm(i); j = calm(j); k = calm(k); l = calm(l); m = calm(m);
  }
  vec3 s = e * 0.125 + (a + c + g + i) * 0.03125 + (b + d + f + h) * 0.0625 + (j + k + l + m) * 0.125;
  outColor = vec4(s, 1.0);
}`;

export const UPSAMPLE = /* glsl */ `${HEADER}
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uSource;
uniform sampler2D uBase;
uniform vec2 uTexel;
uniform float uSpread;
uniform float uBaseWeight;
void main() {
  vec3 s = texture(uSource, vUv).rgb * 4.0;
  s += (texture(uSource, vUv + uTexel * vec2(-1, 0)).rgb + texture(uSource, vUv + uTexel * vec2(1, 0)).rgb
      + texture(uSource, vUv + uTexel * vec2(0, -1)).rgb + texture(uSource, vUv + uTexel * vec2(0, 1)).rgb) * 2.0;
  s += texture(uSource, vUv + uTexel * vec2(-1, -1)).rgb + texture(uSource, vUv + uTexel * vec2(1, -1)).rgb
      + texture(uSource, vUv + uTexel * vec2(-1, 1)).rgb + texture(uSource, vUv + uTexel * vec2(1, 1)).rgb;
  outColor = vec4(texture(uBase, vUv).rgb * uBaseWeight + s / 16.0 * uSpread, 1.0);
}`;

/** Long horizontal blur of highlights for a restrained anamorphic streak. */
export const STREAK = /* glsl */ `${HEADER}
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uSource;
uniform float uReach;
void main() {
  vec3 s = vec3(0.0);
  float total = 0.0;
  for (int i = -16; i <= 16; i++) {
    float x = float(i) / 16.0;
    float w = exp(-5.0 * abs(x));
    vec3 c = texture(uSource, vUv + vec2(x * uReach, 0.0)).rgb;
    float peak = max(c.r, max(c.g, c.b));
    s += w * c * smoothstep(1.2, 5.0, peak);
    total += w;
  }
  outColor = vec4(s / total, 1.0);
}`;

export const FINISH = /* glsl */ `${HEADER}${HASH}${LETTERS}${NUMERALS}
in vec2 vUv;
out vec4 outColor;
uniform sampler2D uScene;
uniform sampler2D uTight;
uniform sampler2D uWide;
uniform sampler2D uStreak;
uniform vec2 uResolution;
uniform vec4 uBloom;
uniform float uFringe;
uniform float uVignette;
uniform float uGrain;
uniform float uFade;
uniform float uFlash;
uniform float uSaturation;
uniform float uHueKeep;
uniform float uFrame;
uniform vec4 uCard;
uniform vec4 uReadout;
uniform float uSpin;

vec3 aces(vec3 v) {
  const mat3 inM = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
  const mat3 outM = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
  v = inM * v;
  vec3 a = v * (v + 0.0245786) - 0.000090537;
  vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
  return clamp(outM * (a / b), 0.0, 1.0);
}
vec3 filmic(vec3 c) {
  float peak = max(max(c.r, max(c.g, c.b)), 1e-5);
  vec3 kept = c / peak * aces(vec3(peak));
  return mix(aces(c), kept, uHueKeep * smoothstep(9.0, 0.4, peak));
}
vec3 encode(vec3 c) {
  return mix(12.92 * c, 1.055 * pow(max(c, 1e-7), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c));
}
void main() {
  vec2 c = vUv - 0.5;
  float aspect = uResolution.x / uResolution.y;
  float r2 = dot(c * vec2(aspect, 1.0), c * vec2(aspect, 1.0)) / (0.25 * (aspect * aspect + 1.0));
  vec2 shift = c * r2 * uFringe;
  vec3 scene;
  scene.r = texture(uScene, vUv - shift).r;
  scene.g = texture(uScene, vUv).g;
  scene.b = texture(uScene, vUv + shift).b;
  vec3 veil = texture(uWide, vUv).rgb;
  veil = mix(vec3(dot(veil, vec3(0.2126, 0.7152, 0.0722))), veil, 0.45);
  vec3 glow = texture(uTight, vUv).rgb;
  glow = mix(vec3(dot(glow, vec3(0.2126, 0.7152, 0.0722))), glow, 0.6);
  vec3 colour = scene * uBloom.w + glow * uBloom.x + veil * uBloom.y
    + texture(uStreak, vUv).rgb * vec3(0.80, 0.92, 1.12) * uBloom.z;
  colour = max(mix(vec3(dot(colour, vec3(0.2126, 0.7152, 0.0722))), colour, uSaturation), 0.0);
  colour *= 1.0 - uVignette * smoothstep(0.25, 1.1, r2);
  colour = colour * uFade + vec3(1.0, 0.97, 0.94) * uFlash;
  if (uCard.x > 0.0) {
    vec2 p = (gl_FragCoord.xy - 0.5 * uResolution) / uResolution.y;
    float line = titleD((p - vec2(0.0, uCard.z)) / uCard.y);
    float soft = 0.75 / (uResolution.y * uCard.y);
    float ink = smoothstep(uCard.w + soft, uCard.w - soft, line);
    colour += (ink * 0.95 + exp(-line * 10.0) * 0.012) * vec3(1.0, 0.965, 0.91) * uCard.x;
  }
  if (uReadout.x > 0.0) {
    vec2 p = (gl_FragCoord.xy - 0.5 * uResolution - uReadout.zw) / (uReadout.y * uResolution.y);
    if (abs(p.x) < 4.0 && abs(p.y) < 1.0) {
      float soft = 0.75 / (uResolution.y * uReadout.y);
      float line = readoutD(p, int(uSpin * 1000.0 + 0.5));
      colour += smoothstep(0.032 + soft, 0.032 - soft, line) * vec3(1.0, 0.93, 0.82) * 0.42 * uReadout.x;
    }
  }
  vec3 mapped = encode(filmic(colour));
  vec3 n1 = hash3(ivec3(gl_FragCoord.xy, int(uFrame) * 2));
  vec3 n2 = hash3(ivec3(gl_FragCoord.xy, int(uFrame) * 2 + 1));
  vec3 tri = n1 + n2 - 1.0;
  float luma = dot(mapped, vec3(0.3, 0.55, 0.15));
  mapped += tri.x * uGrain * (0.35 + 0.65 * sqrt(max(luma * (1.0 - luma), 0.0)) * 2.0);
  outColor = vec4(mapped + tri / 255.0, 1.0);
}`;
