import { CAMERA, HASH, NOISE, BLACKBODY } from '../gl/common.js';
import { pass } from '../gl/passes.js';
import { mulberry32 } from '../physics/constants.js';

const T = globalThis.THREE;
export const SUBLENSES = 9;
export const GALAXIES = 15;

export const STARFIELD = `
vec2 faceUv(vec3 d, out float face) {
  vec3 a = abs(d);
  if (a.z >= a.x && a.z >= a.y) { face = d.z > 0.0 ? 0.0 : 1.0; return d.xy / a.z; }
  if (a.x >= a.y) { face = d.x > 0.0 ? 2.0 : 3.0; return d.yz / a.x; }
  face = d.y > 0.0 ? 4.0 : 5.0;
  return d.xz / a.y;
}
vec3 starLayer(vec3 d, float cellsPerFace, float sigma, float pixel, float bright, float layer) {
  float face;
  vec2 uv = (faceUv(d, face) * 0.5 + 0.5) * cellsPerFace;
  vec2 c = floor(uv);
  vec3 h = hash3i(ivec3(int(c.x), int(c.y), int(face * 7.0 + layer * 61.0)));
  vec3 h2 = hash3i(ivec3(int(c.x) + 911, int(c.y) + 377, int(face * 7.0 + layer * 61.0)));
  vec2 off = 0.22 + 0.56 * h.xy;
  float cell = 1.35 / cellsPerFace;
  vec2 q = (uv - c - off) * cell;
  float s = max(sigma, pixel);
  float flux = bright * 0.06 * pow(1.0 - h.z * 0.992, -0.92);
  flux = min(flux, bright * 7.0);
  float gain = (pixel * pixel) / (s * s);
  float g = exp(-dot(q, q) / (s * s));
  vec3 tint = blackbody(3000.0 + 15000.0 * h2.x * h2.x * h2.x + 2600.0 * h2.y);
  return tint * flux * g * gain * step(h2.z, 0.86);
}
vec3 starfield(vec3 d, float sigma, float pixel) {
  vec3 c = starLayer(d, 26.0, sigma, pixel, 1.5, 1.0);
  c += starLayer(d, 61.0, sigma, pixel, 0.55, 2.0);
  c += starLayer(d, 127.0, sigma, pixel, 0.24, 3.0);
  c += starLayer(d, 240.0, sigma, pixel, 0.10, 4.0);
  return c;
}
`;

const FRAG = `
${CAMERA}
${HASH}
${NOISE}
${BLACKBODY}
${STARFIELD}
out vec4 o;
uniform vec3 uLens;
uniform float uThetaE;
uniform vec2 uSub[${SUBLENSES}];
uniform float uSubE;
uniform float uShadow;
uniform float uShimmer;
uniform vec4 uGal[${GALAXIES}];
uniform vec4 uGalShape[${GALAXIES}];
uniform float uGalGain;
uniform vec4 uHost;
uniform vec4 uHostShape;
uniform float uStars;
uniform float uHaze;
uniform sampler2D uNeb;
uniform vec3 uNebF, uNebR, uNebU;
uniform vec2 uNebTan;
uniform float uNebGain;
uniform vec3 uSrc;
uniform vec3 uSrcParam;
uniform vec3 uSun;
uniform vec3 uSunParam;
uniform float uGain;

vec3 galaxy(vec3 d, vec4 g, vec4 s, float foot) {
  float c = dot(d, g.xyz);
  if (c < cos(min(1.4, g.w * 4.0))) return vec3(0.0);
  vec3 e1 = normalize(cross(g.xyz, vec3(0.13, 0.97, 0.21)));
  vec3 e2 = cross(g.xyz, e1);
  vec2 q = vec2(dot(d, e1), dot(d, e2)) / g.w;
  q = rot2(s.x) * q;
  float ell = length(q * vec2(1.0, 1.25));
  float bulge = exp(-pow(length(q * vec2(1.0, 1.0 / mix(1.0, s.y, 0.55))) * 9.0, 0.62)) * 3.4;
  vec3 gold = vec3(1.0, 0.66, 0.34);
  if (s.z < 0.5) return gold * (exp(-pow(ell * 6.0, 0.55)) * 4.2) * smoothstep(3.8, 1.6, ell) * s.w;
  vec2 k = q / vec2(1.0, s.y);
  float r = length(k);
  float ph = atan(k.y, k.x);
  float arm = 0.5 + 0.5 * cos(2.0 * ph + 7.2 * log(r + 0.045) + s.x * 3.0);
  vec4 nz = n3(vec3(k * 0.55, s.x));
  float clump = 0.45 + 1.4 * smoothstep(0.35, 0.8, nz.r * 0.55 + nz.a * 0.45);
  float smoothArm = mix(pow(arm, 2.4), 0.42, smoothstep(0.02, 0.16, foot / g.w));
  float disk = exp(-r * 3.1) * smoothstep(1.7, 0.9, r);
  float lane = 1.0 - 0.55 * smoothstep(0.35, 0.0, abs(arm - 0.42)) * smoothstep(0.06, 0.25, r);
  vec3 blue = mix(vec3(0.52, 0.68, 1.25), vec3(1.0, 0.72, 0.48), exp(-r * 4.5));
  vec3 hii = vec3(1.0, 0.30, 0.34) * smoothstep(0.66, 0.86, nz.a) * smoothArm * 0.9;
  return ((blue * (0.16 + 1.55 * smoothArm * clump) + hii) * disk * lane * 1.7 + gold * bulge) * s.w;
}

vec3 host(vec3 d, vec4 g, vec4 s, float foot) {
  float c = dot(d, g.xyz);
  if (c < 0.05) return vec3(0.0);
  vec3 e1 = normalize(cross(g.xyz, vec3(0.13, 0.97, 0.21)));
  vec3 e2 = cross(g.xyz, e1);
  vec2 k = rot2(s.x) * (vec2(dot(d, e1), dot(d, e2)) / c / g.w);
  k.y /= s.y;
  float r = length(k);
  if (r > 1.6) return vec3(0.0);
  float lod = foot / g.w * 128.0;
  vec4 a = n3l(vec3(k * 0.55, 0.31), log2(max(1.0, lod * 0.55)));
  vec4 b = n3l(vec3(k * 1.7 + a.ra * 0.12, 0.62), log2(max(1.0, lod * 1.7)));
  vec4 e = n3l(vec3(k * 5.3 + b.ra * 0.10, 0.17), log2(max(1.0, lod * 5.3)));
  float phase = 2.0 * atan(k.y, k.x) + 6.4 * log(r + 0.05) + s.x * 3.0 + (a.r - 0.5) * 2.4 + (b.a - 0.5) * 1.1;
  float arm = 0.5 + 0.5 * cos(phase);
  float inner = 0.5 + 0.5 * cos(phase + 0.95);
  float disk = exp(-r * 2.7) * smoothstep(1.5, 0.7, r + (a.a - 0.5) * 0.5);
  float cloud = 0.25 + 1.9 * smoothstep(0.35, 0.75, b.r * 0.55 + e.a * 0.45);
  float dust = smoothstep(0.55, 0.95, inner + (b.a - 0.5) * 0.7 + (e.r - 0.5) * 0.5) * smoothstep(0.05, 0.22, r);
  vec3 young = vec3(0.50, 0.68, 1.30) * pow(arm, 2.2) * cloud;
  vec3 old = vec3(1.0, 0.70, 0.42) * (0.20 + 0.25 * b.r);
  vec3 knots = vec3(1.25, 0.32, 0.36) * smoothstep(0.70, 0.88, e.r) * pow(arm, 1.5) * 1.8;
  vec3 col = (young + old + knots) * disk * 1.5;
  col *= mix(vec3(1.0), vec3(0.34, 0.24, 0.17), dust * 0.85);
  col += vec3(1.0, 0.68, 0.36) * exp(-pow(length(k * vec2(1.0, mix(1.0, s.y, 0.6))) * 11.0, 0.72)) * 3.0;
  return col * s.w;
}

vec3 background(vec3 d, float foot) {
  vec3 c = starfield(d, max(foot, uPix * 0.72), uPix * 0.72) * uStars;
  if (uHaze > 1.02) {
    float plane = exp(-pow(dot(d, normalize(vec3(0.32, 0.88, -0.18))) * 3.2, 2.0));
    if (plane > 0.02) c += (starfield(d.zxy, max(foot, uPix * 0.72), uPix * 0.72) + starfield(d.yzx, max(foot, uPix * 0.72), uPix * 0.72)) * plane * min(1.0, (uHaze - 1.0) * 2.0);
  }
  if (uHaze > 0.0) {
    vec4 h = n3(d * 0.45 + 0.21);
    vec4 h2 = n3(d * 1.3 + h.xyz * 0.4);
    float band = exp(-pow(dot(d, normalize(vec3(0.32, 0.88, -0.18))) * 2.6, 2.0));
    float wisp = smoothstep(0.42, 0.85, h.r * 0.6 + h2.a * 0.4);
    c += (vec3(0.055, 0.050, 0.075) * band * (0.35 + wisp) + vec3(0.030, 0.012, 0.016) * wisp * h2.r) * uHaze;
  }
  if (uGalGain > 0.0) for (int i = 0; i < ${GALAXIES}; i++) c += galaxy(d, uGal[i], uGalShape[i], foot) * uGalGain;
  if (uHostShape.w > 0.0) c += host(d, uHost, uHostShape, foot);
  if (uNebGain > 0.0) {
    float z = dot(d, uNebF);
    if (z > 0.0) {
      vec2 q = vec2(dot(d, uNebR), dot(d, uNebU)) / z / uNebTan;
      vec2 e = smoothstep(vec2(1.0), vec2(0.97), abs(q));
      if (e.x * e.y > 0.0) {
        vec4 n = texture(uNeb, q * 0.5 + 0.5);
        c = mix(c, c * n.a + n.rgb, e.x * e.y * uNebGain);
      }
    }
  }
  if (uSrcParam.y > 0.0) {
    float th = length(d - uSrc * dot(d, uSrc));
    if (dot(d, uSrc) > 0.0) {
      float w = max(uSrcParam.x, foot);
      float base = max(uSrcParam.x, uPix * 0.95);
      float norm = base * base / (w * w);
      vec2 q = vec2(dot(d, uR) - dot(uSrc, uR), dot(d, uU) - dot(uSrc, uU));
      float sp = glare(q, 0.034);
      c += vec3(0.62, 0.78, 1.28) * uSrcParam.y * (exp(-th * th / (w * w)) * norm + 0.0022 / (1.0 + pow(th / 0.010, 2.0)) + sp * 0.012 * uSrcParam.z);
    }
  }
  return c;
}

void main() {
  vec3 rd = rayDir();
  vec3 d = rd;
  float foot = uPix * 0.6;
  float shade = 1.0;
  float shimmer = 0.0;
  float ct = clamp(dot(rd, uLens), -1.0, 1.0);
  float taper = smoothstep(-0.55, 0.35, ct);
  if (uThetaE > 1e-5 && taper > 0.0) {
    vec3 e = rd - uLens * ct;
    float sl = length(e);
    float th = atan(sl, ct);
    vec3 ex = normalize(cross(vec3(0.0, 1.0, 0.0), uLens));
    vec3 ey = cross(uLens, ex);
    vec2 v = sl > 1e-7 ? th * vec2(dot(e, ex), dot(e, ey)) / sl : vec2(1e-6, 0.0);
    float v2 = max(dot(v, v), 1e-9);
    float E2 = uThetaE * uThetaE * taper;
    vec2 beta = v - E2 * v / v2;
    vec4 J = vec4(1.0, 0.0, 0.0, 1.0);
    float q = E2 / (v2 * v2);
    J -= q * vec4(v.y * v.y - v.x * v.x, -2.0 * v.x * v.y, -2.0 * v.x * v.y, v.x * v.x - v.y * v.y);
    for (int i = 0; i < ${SUBLENSES}; i++) {
      vec2 w = v - uSub[i];
      float w2 = dot(w, w) + 2e-6;
      beta -= uSubE * uSubE * taper * w / w2;
      float k = uSubE * uSubE * taper / (w2 * w2);
      J -= k * vec4(w.y * w.y - w.x * w.x, -2.0 * w.x * w.y, -2.0 * w.x * w.y, w.x * w.x - w.y * w.y);
    }
    float b = length(beta);
    float bb = min(b, 3.0);
    vec2 bn = beta / max(b, 1e-9);
    d = normalize(uLens * cos(bb) + (ex * bn.x + ey * bn.y) * sin(bb));
    float norm = sqrt(max(dot(J.xy, J.xy), dot(J.zw, J.zw)));
    foot = clamp(uPix * 0.6 * norm, uPix * 0.04, 0.08);
    float det = abs(J.x * J.w - J.y * J.z);
    float mag = 1.0 / max(det, 0.02);
    float aa = max(uPix * 1.2, uShadow * 0.03);
    shade = smoothstep(uShadow - aa, uShadow + aa, th);
    float halo = exp(-pow((th - uThetaE) / (uThetaE * 0.42), 2.0));
    vec4 s = n3(vec3(v * 3.1 / max(uThetaE, 0.02) * 0.16, uTime * 0.012));
    shimmer = uShimmer * halo * (0.35 * smoothstep(1.0, 14.0, mag) + 0.10 * smoothstep(0.5, 0.8, s.r));
  }
  vec3 c = background(d, foot);
  c += vec3(0.42, 0.56, 1.0) * shimmer * 0.10;
  c *= shade;
  if (uSunParam.y > 0.0) {
    float cs = dot(rd, uSun);
    float th = length(rd - uSun * cs);
    if (cs > 0.0) {
      float w = max(uSunParam.x, uPix);
      c += vec3(1.0, 0.95, 0.86) * uSunParam.y * (exp(-pow(th / w, 4.0)) + uSunParam.z * (0.010 / (1.0 + pow(th / 0.02, 2.0)) + 0.0035 / (1.0 + pow(th / 0.12, 2.0))));
    }
  }
  o = vec4(c * uGain, 1.0);
}`;

export function makeGalaxies(sourceDir) {
  const rng = mulberry32(90210);
  const list = [];
  const norm = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
  const e1 = norm([sourceDir[2], 0, -sourceDir[0]]);
  const e2 = [sourceDir[1] * e1[2] - sourceDir[2] * e1[1], sourceDir[2] * e1[0] - sourceDir[0] * e1[2], sourceDir[0] * e1[1] - sourceDir[1] * e1[0]];
  const near = (x, y, size, pa, incl, spiral, gain) => {
    const d = norm([0, 1, 2].map((k) => sourceDir[k] + e1[k] * x + e2[k] * y));
    list.push({ d, size, pa, incl, spiral, gain });
  };
  near(0.235, 0.050, 0.030, 0.6, 0.55, 1, 1.25);
  near(-0.300, 0.115, 0.040, 2.2, 0.42, 1, 0.95);
  near(0.430, 0.150, 0.046, 1.1, 0.70, 1, 0.85);
  near(-0.160, -0.180, 0.020, 0.2, 0.80, 0, 0.90);
  near(0.090, 0.200, 0.016, 2.9, 0.60, 0, 0.90);
  near(-0.560, -0.070, 0.050, 0.9, 0.30, 1, 0.80);
  near(0.690, 0.150, 0.042, 1.9, 0.55, 1, 0.90);
  near(0.930, -0.060, 0.060, 2.6, 0.45, 1, 0.90);
  near(1.350, 0.120, 0.050, 0.4, 0.65, 1, 0.80);
  near(-0.420, 0.270, 0.018, 0.4, 0.7, 0, 0.80);
  while (list.length < GALAXIES) {
    const z = 0.7 * (2 * rng() - 1);
    const f = 2 * Math.PI * rng();
    const q = Math.sqrt(1 - z * z);
    list.push({ d: [q * Math.cos(f), z, q * Math.sin(f)], size: 0.012 + 0.02 * rng(), pa: 6 * rng(), incl: 0.3 + 0.6 * rng(), spiral: rng() > 0.4 ? 1 : 0, gain: 0.55 });
  }
  return list;
}

export class SkyWorld {
  constructor(shared, sourceDir) {
    const gal = makeGalaxies(sourceDir);
    this.uniforms = {
      ...shared,
      uLens: { value: new T.Vector3(0, 0, -1) }, uThetaE: { value: 0 }, uSubE: { value: 0 },
      uSub: { value: Array.from({ length: SUBLENSES }, () => new T.Vector2(9, 9)) },
      uShadow: { value: 0 }, uShimmer: { value: 0 },
      uGal: { value: gal.map((g) => new T.Vector4(...g.d, g.size)) },
      uGalShape: { value: gal.map((g) => new T.Vector4(g.pa, g.incl, g.spiral, g.gain)) },
      uGalGain: { value: 1 }, uHost: { value: new T.Vector4(0, 0, 1, 1) }, uHostShape: { value: new T.Vector4(2.4, 0.62, 1, 0) }, uStars: { value: 1 }, uHaze: { value: 1 },
      uNeb: { value: null }, uNebF: { value: new T.Vector3() }, uNebR: { value: new T.Vector3() }, uNebU: { value: new T.Vector3() },
      uNebTan: { value: new T.Vector2(1, 1) }, uNebGain: { value: 0 },
      uSrc: { value: new T.Vector3() }, uSrcParam: { value: new T.Vector3() },
      uSun: { value: new T.Vector3() }, uSunParam: { value: new T.Vector3() }, uGain: { value: 1 },
    };
    this.material = pass(FRAG, this.uniforms, { blend: 'none' });
  }

  update(s) {
    const u = this.uniforms;
    u.uLens.value.fromArray(s.lens.dir);
    u.uThetaE.value = s.lens.thetaE;
    u.uSubE.value = s.lens.subE;
    s.lens.sub.forEach((p, i) => u.uSub.value[i].set(p[0], p[1]));
    u.uShadow.value = s.lens.shadow;
    u.uShimmer.value = s.lens.shimmer;
    u.uGalGain.value = s.galaxies;
    u.uHostShape.value.w = s.host.gain;
    if (s.host.gain > 0) u.uHost.value.set(...s.host.dir, s.host.size);
    u.uStars.value = s.stars;
    u.uHaze.value = s.haze;
    u.uNebGain.value = s.nebula ? 1 : 0;
    if (s.nebula) {
      u.uNebF.value.fromArray(s.nebula.F);
      u.uNebR.value.fromArray(s.nebula.R);
      u.uNebU.value.fromArray(s.nebula.U);
      u.uNebTan.value.set(...s.nebula.tan);
    }
    u.uSrc.value.fromArray(s.source.dir);
    u.uSrcParam.value.set(s.source.ang, s.source.power, s.source.spikes);
    u.uSun.value.fromArray(s.sun.dir);
    u.uSunParam.value.set(s.sun.ang, s.sun.power, s.sun.glow);
    u.uGain.value = s.gain;
  }
}
