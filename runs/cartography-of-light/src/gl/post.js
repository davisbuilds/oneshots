import { pass, target } from './passes.js';

const T = globalThis.THREE;
const LEVELS = 7;

const DOWN = `
in vec2 vNdc;
out vec4 o;
uniform sampler2D uSrc;
uniform vec2 uTexel;
uniform float uFirst;
vec3 s(vec2 uv, vec2 d) { return min(texture(uSrc, uv + d * uTexel).rgb, vec3(4000.0)); }
float w(vec3 c) { return mix(1.0, 1.0 / (1.0 + max(c.r, max(c.g, c.b)) * 0.25), uFirst); }
void main() {
  vec2 uv = vNdc * 0.5 + 0.5;
  vec3 a = s(uv, vec2(-2, 2)), b = s(uv, vec2(0, 2)), c = s(uv, vec2(2, 2));
  vec3 d = s(uv, vec2(-2, 0)), e = s(uv, vec2(0)), f = s(uv, vec2(2, 0));
  vec3 g = s(uv, vec2(-2, -2)), h = s(uv, vec2(0, -2)), i = s(uv, vec2(2, -2));
  vec3 j = s(uv, vec2(-1, 1)), k = s(uv, vec2(1, 1)), l = s(uv, vec2(-1, -1)), m = s(uv, vec2(1, -1));
  vec3 g0 = (j + k + l + m) * 0.25, g1 = (a + b + d + e) * 0.25, g2 = (b + c + e + f) * 0.25, g3 = (d + e + g + h) * 0.25, g4 = (e + f + h + i) * 0.25;
  float w0 = 0.5 * w(g0), w1 = 0.125 * w(g1), w2 = 0.125 * w(g2), w3 = 0.125 * w(g3), w4 = 0.125 * w(g4);
  o = vec4((g0 * w0 + g1 * w1 + g2 * w2 + g3 * w3 + g4 * w4) / (w0 + w1 + w2 + w3 + w4), 1.0);
}`;

const UP = `
in vec2 vNdc;
out vec4 o;
uniform sampler2D uSrc;
uniform sampler2D uPrev;
uniform vec2 uTexel;
uniform float uWeight;
uniform float uPrevWeight;
void main() {
  vec2 uv = vNdc * 0.5 + 0.5;
  vec3 c = texture(uPrev, uv).rgb * 4.0;
  for (int i = 0; i < 8; i++) {
    float a = float(i) * 0.785398163;
    c += 2.0 * texture(uPrev, uv + vec2(cos(a), sin(a)) * uTexel).rgb;
    c += texture(uPrev, uv + vec2(cos(a + 0.3927), sin(a + 0.3927)) * 2.0 * uTexel).rgb;
  }
  c /= 28.0;
  o = vec4(texture(uSrc, uv).rgb * uWeight + c * uPrevWeight, 1.0);
}`;

const COMPOSITE = `
in vec2 vNdc;
out vec4 o;
uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform sampler2D uVeil;
uniform float uExposure;
uniform float uTight;
uniform float uWide;
uniform float uVignette;
uniform float uGrain;
uniform float uFrame;
uniform float uFade;
uniform float uAspect;
uniform vec2 uSceneTexel;
uniform float uSharpUpscale;

const mat3 ACES_IN = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
const mat3 ACES_OUT = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
vec3 aces(vec3 c) {
  c = ACES_IN * c;
  c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081);
  return clamp(ACES_OUT * c, 0.0, 1.0);
}
vec3 oetf(vec3 c) { return mix(12.92 * c, 1.055 * pow(max(c, vec3(1e-6)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
uvec3 pcg(uvec3 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return v;
}
vec3 bicubic(vec2 uv) {
  vec2 res = 1.0 / uSceneTexel;
  vec2 p = uv * res - 0.5;
  vec2 f = fract(p);
  vec2 i = floor(p);
  vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f));
  vec2 w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
  vec2 w2 = f * (0.5 + f * (2.0 - 1.5 * f));
  vec2 w3 = f * f * (-0.5 + 0.5 * f);
  vec2 w12 = w1 + w2;
  vec2 t0 = (i - 0.5) * uSceneTexel;
  vec2 t3 = (i + 2.5) * uSceneTexel;
  vec2 t12 = (i + 0.5 + w2 / w12) * uSceneTexel;
  vec3 c = texture(uScene, vec2(t12.x, t0.y)).rgb * w12.x * w0.y
    + texture(uScene, vec2(t0.x, t12.y)).rgb * w0.x * w12.y
    + texture(uScene, vec2(t12.x, t12.y)).rgb * w12.x * w12.y
    + texture(uScene, vec2(t3.x, t12.y)).rgb * w3.x * w12.y
    + texture(uScene, vec2(t12.x, t3.y)).rgb * w12.x * w3.y;
  float w = w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y;
  return max(c / w, vec3(0.0));
}
void main() {
  vec2 uv = vNdc * 0.5 + 0.5;
  vec3 c = uSharpUpscale > 0.5 ? bicubic(uv) : texture(uScene, uv).rgb;
  vec3 tight = texture(uBloom, uv).rgb;
  vec3 veil = texture(uVeil, uv).rgb;
  c = mix(c, tight, uTight) + veil * uWide;
  vec2 q = vNdc * vec2(1.0, 1.0 / uAspect * 1.6);
  float r2 = dot(q, q);
  c *= mix(1.0, 1.0 / ((1.0 + 0.32 * r2) * (1.0 + 0.32 * r2)), uVignette);
  c = aces(c * uExposure) * uFade;
  vec3 d = oetf(c);
  uvec3 h = pcg(uvec3(uvec2(gl_FragCoord.xy), uint(uFrame)));
  vec3 u1 = vec3(h) / 4294967295.0;
  uvec3 h2 = pcg(h + 77u);
  vec3 u2 = vec3(h2) / 4294967295.0;
  vec3 tri = u1 + u2 - 1.0;
  float lum = dot(d, vec3(0.299, 0.587, 0.114));
  float grain = tri.x * uGrain * (0.35 + 0.65 * smoothstep(0.0, 0.25, lum)) * (1.0 - 0.6 * lum);
  o = vec4(d + (tri + grain) / 255.0, 1.0);
}`;

const ACCUM = `
in vec2 vNdc;
out vec4 o;
uniform sampler2D uPrev;
uniform sampler2D uCur;
uniform float uMix;
uniform float uSoft;
float lum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec3 fold(vec3 c) { return c / (1.0 + uSoft * lum(c)); }
vec3 unfold(vec3 c) { return c / max(1e-3, 1.0 - uSoft * lum(c)); }
void main() {
  vec2 uv = vNdc * 0.5 + 0.5;
  vec3 c = max(texture(uCur, uv).rgb, vec3(0.0));
  if (any(isnan(c)) || any(isinf(c))) c = vec3(0.0);
  c = min(c, vec3(6000.0));
  o = vec4(uMix >= 1.0 ? c : unfold(mix(fold(texture(uPrev, uv).rgb), fold(c), uMix)), 1.0);
}`;

const RESOLVE = `
in vec2 vNdc;
out vec4 o;
uniform sampler2D uPrev;
uniform sampler2D uCur;
uniform vec2 uTexel;
uniform mat3 uToPrev;
uniform vec2 uTan;
uniform vec2 uPrevTan;
uniform float uKeep;
float lum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec3 fold(vec3 c) { return c / (1.0 + lum(c)); }
vec3 unfold(vec3 c) { return c / max(1e-3, 1.0 - lum(c)); }
vec3 cur(vec2 uv) {
  vec3 c = clamp(texture(uCur, uv).rgb, 0.0, 6000.0);
  if (any(isnan(c))) c = vec3(0.0);
  return fold(c);
}
void main() {
  vec2 uv = vNdc * 0.5 + 0.5;
  vec3 c = cur(uv);
  vec3 q = uToPrev * vec3(vNdc * uTan, 1.0);
  vec2 was = q.xy / (q.z * uPrevTan);
  if (uKeep <= 0.0 || q.z <= 0.0 || max(abs(was.x), abs(was.y)) > 1.0) { o = vec4(unfold(c), 1.0); return; }
  vec3 m = c, m2 = c * c;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) {
    if (x == 0 && y == 0) continue;
    vec3 n = cur(uv + vec2(x, y) * uTexel);
    m += n; m2 += n * n;
  }
  m /= 9.0; m2 /= 9.0;
  vec3 dev = sqrt(max(m2 - m * m, vec3(0.0))) * 1.5 + 0.002;
  vec3 h = clamp(fold(texture(uPrev, was * 0.5 + 0.5).rgb), m - dev, m + dev);
  o = vec4(unfold(mix(c, h, uKeep)), 1.0);
}`;

export class Post {
  constructor(screen) {
    this.screen = screen;
    this.down = pass(DOWN, { uSrc: { value: null }, uTexel: { value: new T.Vector2() }, uFirst: { value: 0 } });
    this.up = pass(UP, { uSrc: { value: null }, uPrev: { value: null }, uTexel: { value: new T.Vector2() }, uWeight: { value: 1 }, uPrevWeight: { value: 1 } });
    this.accumulate = pass(ACCUM, { uPrev: { value: null }, uCur: { value: null }, uMix: { value: 1 }, uSoft: { value: 0 } });
    this.blend = pass(RESOLVE, {
      uPrev: { value: null }, uCur: { value: null }, uTexel: { value: new T.Vector2() }, uToPrev: { value: new T.Matrix3() },
      uTan: { value: new T.Vector2() }, uPrevTan: { value: new T.Vector2() }, uKeep: { value: 0 },
    });
    this.composite = pass(COMPOSITE, {
      uScene: { value: null }, uBloom: { value: null }, uVeil: { value: null }, uExposure: { value: 1 }, uTight: { value: 0.1 }, uWide: { value: 0.03 },
      uVignette: { value: 1 }, uGrain: { value: 1.2 }, uFrame: { value: 0 }, uFade: { value: 1 }, uAspect: { value: 1 }, uSceneTexel: { value: new T.Vector2() }, uSharpUpscale: { value: 0 },
    });
  }

  resize(w, h) {
    this.accum?.forEach((t) => t.dispose());
    this.mips?.forEach((t) => t.dispose());
    this.ups?.forEach((t) => t.dispose());
    this.accum = [target(w, h, { type: T.FloatType }), target(w, h, { type: T.FloatType })];
    this.mips = [];
    this.ups = [];
    let mw = w;
    let mh = h;
    for (let i = 0; i < LEVELS; i++) {
      mw = Math.max(2, mw >> 1);
      mh = Math.max(2, mh >> 1);
      this.mips.push(target(mw, mh));
      this.ups.push(target(mw, mh));
    }
    this.w = w;
    this.h = h;
  }

  add(source, n, soft = 0) {
    const u = this.accumulate.uniforms;
    u.uPrev.value = this.accum[0].texture;
    u.uCur.value = source.texture;
    u.uMix.value = 1 / n;
    u.uSoft.value = soft;
    this.screen.draw(this.accumulate, this.accum[1]);
    this.accum.reverse();
  }

  resolve(source, view, last, keep) {
    const u = this.blend.uniforms;
    u.uPrev.value = this.accum[0].texture;
    u.uCur.value = source.texture;
    u.uTexel.value.set(1 / this.w, 1 / this.h);
    u.uKeep.value = last ? keep : 0;
    if (last) {
      const d = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
      u.uToPrev.value.set(
        d(last.R, view.R), d(last.R, view.U), d(last.R, view.F),
        d(last.U, view.R), d(last.U, view.U), d(last.U, view.F),
        d(last.F, view.R), d(last.F, view.U), d(last.F, view.F),
      );
      u.uTan.value.fromArray(view.tan);
      u.uPrevTan.value.fromArray(last.tan);
    }
    this.screen.draw(this.blend, this.accum[1]);
    this.accum.reverse();
  }

  bloom() {
    const d = this.down.uniforms;
    let src = this.accum[0];
    this.mips.forEach((m, i) => {
      d.uSrc.value = src.texture;
      d.uTexel.value.set(1 / src.width, 1 / src.height);
      d.uFirst.value = i === 0 ? 1 : 0;
      this.screen.draw(this.down, m);
      src = m;
    });
    const u = this.up.uniforms;
    const chain = (from, to, weights) => {
      let prev = this.mips[from];
      for (let i = from - 1; i >= to; i--) {
        u.uSrc.value = this.mips[i].texture;
        u.uPrev.value = prev.texture;
        u.uTexel.value.set(1 / prev.width, 1 / prev.height);
        u.uWeight.value = weights(i);
        u.uPrevWeight.value = 1 - weights(i);
        this.screen.draw(this.up, this.ups[i]);
        prev = this.ups[i];
      }
      return prev.texture;
    };
    const veil = chain(6, 3, () => 0.4);
    const tight = chain(2, 0, () => 0.55);
    return { tight, veil };
  }

  finish(target, look) {
    const { tight, veil } = this.bloom();
    const u = this.composite.uniforms;
    u.uScene.value = this.accum[0].texture;
    u.uBloom.value = tight;
    u.uVeil.value = veil;
    u.uExposure.value = look.exposure;
    u.uTight.value = look.tight;
    u.uWide.value = look.veil;
    u.uVignette.value = look.vignette;
    u.uGrain.value = look.grain;
    u.uFrame.value = look.frame;
    u.uFade.value = look.fade;
    u.uAspect.value = look.aspect;
    u.uSceneTexel.value.set(1 / this.w, 1 / this.h);
    u.uSharpUpscale.value = look.upscale ? 1 : 0;
    this.screen.draw(this.composite, target);
  }
}
