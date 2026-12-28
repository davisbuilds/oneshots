import { CAMERA, HASH, NOISE, SEGMENT } from '../gl/common.js';
import { pass, volume } from '../gl/passes.js';
import { extinctionRgb } from '../physics/nebula.js';
import { mulberry32 } from '../physics/constants.js';
import { blackbodyRgb } from '../physics/spectrum.js';

const T = globalThis.THREE;
export const NEBULA_BOX = 1.7;
const N = 176;

const SHAPE = `
in vec2 vNdc;
out vec4 o;
uniform float uSlice;
uniform mat3 uBasis;
${NOISE}
const float B = ${NEBULA_BOX.toFixed(2)};
float pillar(vec3 p, vec3 dir, float tip, float girth, float bend, float seed, out float along) {
  vec3 side = normalize(cross(dir, vec3(0.31, 0.77, 0.55)));
  vec3 other = cross(dir, side);
  float r = dot(p, dir);
  along = r;
  vec4 w = n3(p * 0.55 + seed);
  vec3 q = p - side * bend * (r - tip) * (r - tip) - (vec3(w.r, w.a, w.g) - 0.5) * 0.10;
  float d = length(q - dir * dot(q, dir));
  float wide = girth * (0.55 + 2.1 * smoothstep(tip, 1.5, r)) + 0.03 * smoothstep(tip + 0.05, tip + 0.6, r);
  float knob = length(q - dir * (tip + girth * 0.55)) - girth * 0.85;
  float body = max(d - wide, tip + girth * 0.4 - dot(q, dir));
  float f = min(body, knob);
  f += (n3(p * 1.9 + seed * 1.7).r - 0.5) * 0.11 + (n3(p * 4.7 + seed).a - 0.5) * 0.05;
  return f;
}
void main() {
  vec3 p = (vec3(vNdc * 0.5 + 0.5, uSlice) * 2.0 - 1.0) * B;
  vec3 v = p * uBasis;
  float r = length(p);
  vec3 dir = p / max(r, 1e-4);
  vec4 w = n3(p * 0.31 + 0.13);
  vec3 warp = vec3(w.r, w.a, w.g) - 0.5;
  float lump = n3(dir * 0.42 + 0.41).r;
  float lump2 = n3(dir * 0.95 + 0.77).a;
  float open = smoothstep(0.45, 0.93, dot(dir, uBasis * normalize(vec3(0.10, 0.16, -1.0))));
  float rc = 0.56 + 0.62 * (lump - 0.5) + 0.34 * (lump2 - 0.5) + 0.50 * open;
  float s = r - rc;
  float fil = n3(p * 0.62 + warp * 0.55).r;
  float fil2 = n3(p * 1.55 + warp * 0.9 + 0.3).a;
  float wall = smoothstep(-0.08, 0.07, s) * exp(-max(s, 0.0) / 0.26);
  float cloud = smoothstep(0.36, 0.70, fil * 0.62 + fil2 * 0.38);
  float gas = wall * (0.10 + 1.55 * cloud) * (1.0 - 0.80 * open);
  float cavity = 1.0 - smoothstep(-0.22, 0.02, s);
  gas += cavity * 0.13 * smoothstep(0.05, 0.40, r) * (0.35 + 1.3 * cloud);
  float veil = smoothstep(0.02, 0.30, s) * smoothstep(0.47, 0.64, n3(p * 0.42 + warp * 0.9 + 0.6).r + 0.12 * (fil2 - 0.5));
  float dust = veil * 1.15 * (1.0 - 0.9 * open) + wall * smoothstep(0.03, 0.2, s) * smoothstep(0.50, 0.72, fil2 * 0.6 + fil * 0.4) * 0.9 * (1.0 - 0.9 * open);

  float a1, a2, a3, a4, a5, a6;
  float f1 = pillar(p, uBasis * normalize(vec3(-0.50, -0.70, -0.22)), 0.25, 0.082, 0.16, 0.11, a1);
  float f2 = pillar(p, uBasis * normalize(vec3(-0.06, -0.93, 0.30)), 0.36, 0.068, -0.14, 0.43, a2);
  float f3 = pillar(p, uBasis * normalize(vec3(0.80, -0.50, -0.05)), 0.34, 0.085, 0.20, 0.71, a3);
  float f4 = pillar(p, uBasis * normalize(vec3(0.78, 0.50, 0.40)), 0.46, 0.066, -0.2, 0.27, a4);
  float f5 = pillar(p, uBasis * normalize(vec3(-0.90, 0.34, 0.10)), 0.42, 0.078, 0.16, 0.93, a5);
  float f6 = pillar(p, uBasis * normalize(vec3(0.30, -0.50, 0.80)), 0.44, 0.070, 0.10, 0.59, a6);
  float f = min(min(min(f1, f2), min(f3, f4)), min(f5, f6));
  float solid = smoothstep(0.028, -0.030, f);
  float skin = smoothstep(0.055, 0.0, f) * (1.0 - solid * 0.5);
  float evap = smoothstep(0.17, 0.0, f) * 0.22;
  dust = max(dust, solid * 13.0);
  gas = gas * (1.0 - solid * 0.9) + skin * 2.1 + evap;
  float edge = smoothstep(B, B * 0.72, max(max(abs(p.x), abs(p.y)), abs(p.z))) * smoothstep(B * 1.05, B * 0.70, r);
  o = vec4(gas * edge, dust * edge, 1.0, solid * edge);
}`;

const LIGHT = `
in vec2 vNdc;
out vec4 o;
uniform float uSlice;
uniform sampler3D uShape;
const float B = ${NEBULA_BOX.toFixed(2)};
void main() {
  vec3 uvw = vec3(vNdc * 0.5 + 0.5, uSlice);
  vec3 p = (uvw * 2.0 - 1.0) * B;
  vec4 s = texture(uShape, uvw);
  float r = length(p);
  const int K = 72;
  float tau = 0.0;
  for (int i = 0; i < K; i++) {
    vec3 q = p * (float(i) + 0.5) / float(K);
    vec4 m = texture(uShape, q / B * 0.5 + 0.5);
    tau += (m.g * 1.15 + m.r * 0.32) * r / float(K);
  }
  o = vec4(s.r, s.g, exp(-tau * 1.6), exp(-tau * 0.45));
}`;

const MARCH = `
${CAMERA}
${HASH}
${NOISE}
${SEGMENT}
out vec4 o;
uniform sampler3D uVol;
uniform vec3 uCam;
uniform float uSteps;
uniform float uFront;
uniform vec3 uKappa;
uniform float uG;
uniform float uDust;
uniform float uGain;
uniform vec4 uStar;
uniform vec3 uPulseA, uPulseB;
uniform float uPulse;
uniform float uHard;
const float B = ${NEBULA_BOX.toFixed(2)};
const vec3 HA = vec3(1.0, 0.155, 0.060);
const vec3 S2 = vec3(0.95, 0.34, 0.10);
const vec3 O3 = vec3(0.012, 0.60, 0.68);
const vec3 HB = vec3(0.12, 0.34, 0.95);
void main() {
  vec3 rd = rayDir();
  vec3 ro = uCam;
  vec3 inv = 1.0 / rd;
  vec3 a = (-B - ro) * inv, b = (B - ro) * inv;
  vec3 mn = min(a, b), mx = max(a, b);
  float t0 = max(max(mn.x, mn.y), max(mn.z, 0.0));
  float t1 = min(mx.x, min(mx.y, mx.z));
  vec3 col = vec3(0.0);
  vec3 tau = vec3(0.0);
  vec3 starT = vec3(1.0);
  float ts = max(0.0, -dot(ro, rd));
  bool passed = ts < t0;
  vec2 seg = segmentClosest(ro, rd, uPulseA, uPulseB);
  vec3 segT = vec3(1.0);
  bool segDone = seg.x < t0;
  if (t1 > t0) {
    int steps = int(uSteps);
    float len = t1 - t0;
    float base = len / float(steps);
    float dn = dither();
    float t = t0 + base * dn * 0.7;
    for (int i = 0; i < steps * 2; i++) {
      if (t > t1) break;
      vec3 p = ro + rd * t;
      vec3 uvw = p / B * 0.5 + 0.5;
      vec4 v = texture(uVol, uvw);
      float busy = v.r + v.g;
      float dt = base * (busy > 0.05 ? 0.62 : 1.5);
      if (busy > 0.004) {
        vec4 w1 = n3(p * 0.95 + vec3(0.0, uTime * 0.0010, 0.0));
        vec3 wq = w1.xyz - 0.5;
        vec4 d1 = n3(p * 2.1 + wq * 0.75);
        vec4 d2 = n3(p * 6.4 + wq * 1.9 + d1.xyz * 0.35);
        float sheet = clamp(1.0 - abs(d1.r - 0.5 + (d2.a - 0.5) * 0.22) * 8.0, 0.0, 1.0);
        float vein = clamp(1.0 - abs(d2.r - 0.5 + (d1.a - 0.5) * 0.35) * 6.0, 0.0, 1.0);
        float det = d1.a * 0.6 + d2.a * 0.4;
        float gas = v.r * (0.16 + 1.9 * sheet * sheet + 0.75 * vein * vein * vein + 0.55 * smoothstep(0.45, 0.75, det));
        float dust = max(0.0, v.g * (0.55 + 0.9 * smoothstep(0.35, 0.65, det)) - 0.22 * (1.0 - sheet)) * uDust;
        float r2 = dot(p, p);
        float r = sqrt(r2);
        float front = 1.0 - smoothstep(uFront - 0.10, uFront, r);
        float flash = 1.0 + 2.2 * exp(-pow((uFront - r - 0.06) / 0.09, 2.0));
        float flux = 0.115 / (r2 + 0.045);
        float ex = v.b * front * flash * flux;
        float dense = smoothstep(0.55, 1.7, v.r);
        float o3 = smoothstep(0.92 * uHard, 0.40 * uHard, r + 0.35 * dense) ;
        float g2 = gas * sqrt(gas);
        vec3 em = HA * g2 * ex * 1.65 * (1.0 - 0.80 * o3);
        em += S2 * g2 * front * flux * smoothstep(0.80, 0.22, v.b) * smoothstep(0.03, 0.30, v.b) * 1.9;
        em += (O3 + HB * 0.12) * (g2 * 0.95 + 0.055 * v.r) * ex * o3 * 1.55;
        float mu = dot(rd, p) / max(r, 1e-4);
        vec3 sc = vec3(0.42, 0.62, 1.0) * dust * v.b * front * flux * hg(-mu, uG) * 1.9;
        vec3 amb = vec3(0.10, 0.030, 0.018) * dust * 0.035 * front;
        vec3 sig = uKappa * (dust * 5.6 + gas * 0.16);
        vec3 src = em * 3.3 + sc + amb;
        if (uPulse > 0.0) {
          vec3 q = p - uPulseB;
          src += vec3(1.0, 0.95, 0.88) * uPulse * (gas * 0.5 + dust) * 0.0030 / (dot(q, q) + 0.0010);
        }
        vec3 T0 = exp(-tau);
        vec3 dT = 1.0 - exp(-sig * dt);
        col += T0 * src * dT / max(sig, vec3(1e-3));
        tau += sig * dt;
      }
      t += dt;
      if (!passed && t > ts) { passed = true; starT = exp(-tau); }
      if (!segDone && t > seg.x) { segDone = true; segT = exp(-tau); }
      if (tau.r > 6.5) break;
    }
    if (!passed) starT = exp(-tau);
    if (!segDone) segT = exp(-tau);
  }
  if (uStar.w > 0.0) {
    vec3 c = normalize(-ro);
    float th = length(rd - c * dot(rd, c));
    if (dot(rd, c) > 0.0) {
      float w = max(uStar.x, uPix * 0.95);
      float core = exp(-th * th / (w * w));
      vec2 q = vec2(dot(rd, uR) - dot(c, uR), dot(rd, uU) - dot(c, uU));
      float halo = 0.0022 / (1.0 + pow(th / 0.010, 2.0));
      float sp = exp(-abs(q.x) / 0.034) * exp(-abs(q.y) / (uPix * 0.9)) + exp(-abs(q.y) / 0.034) * exp(-abs(q.x) / (uPix * 0.9));
      col += vec3(0.62, 0.78, 1.28) * starT * uStar.w * (core + halo + sp * 0.012);
    }
  }
  if (uPulse > 0.0) {
    vec3 q = ro + rd * seg.x;
    vec3 on = mix(uPulseA, uPulseB, seg.y);
    float d = length(q - on);
    float w = 0.00022 + seg.x * uPix * 0.8;
    col += vec3(1.0, 0.97, 0.90) * segT * uPulse * (pow(seg.y, 3.0) * 1.6 * exp(-d * d / (w * w)) + pow(seg.y, 16.0) * (7.0 * exp(-d * d / (w * w * 2.0)) + 0.16 * exp(-d / (w * 7.0))));
  }
  o = vec4(col * uGain, dot(exp(-tau), vec3(0.2126, 0.7152, 0.0722)));
}`;

const STAR_VERT = `
precision highp sampler3D;
in vec3 position;
in vec4 aColor;
out vec4 vCol;
uniform mat4 uViewProj;
uniform vec3 uCam;
uniform vec3 uKappa;
uniform sampler3D uVol;
uniform float uPxScale;
uniform float uDust;
uniform vec2 uJit;
uniform float uGain;
const float B = ${NEBULA_BOX.toFixed(2)};
void main() {
  vec3 d = position - uCam;
  float len = length(d);
  float tau = 0.0;
  const int K = 40;
  float reach = min(len, 5.0);
  for (int i = 0; i < K; i++) {
    vec3 p = uCam + d / len * reach * (float(i) + 0.5) / float(K);
    vec3 q = p / B;
    if (max(abs(q.x), max(abs(q.y), abs(q.z))) < 1.0) {
      vec4 v = texture(uVol, q * 0.5 + 0.5);
      tau += (v.g * 0.75 * uDust * 5.2 + v.r * 0.35) * reach / float(K);
    }
  }
  vec4 clip = uViewProj * vec4(d, 1.0);
  clip.xy -= uJit * clip.w;
  gl_Position = clip;
  float size = 3.2 + 3.2 * clamp(aColor.a * 0.25, 0.0, 1.0);
  gl_PointSize = size * uPxScale;
  vCol = vec4(aColor.rgb * exp(-tau * uKappa) * aColor.a * uGain, size);
}`;

const STAR_FRAG = `
in vec4 vCol;
out vec4 o;
void main() {
  vec2 q = (gl_PointCoord * 2.0 - 1.0) * vCol.a * 0.5;
  float g = exp(-dot(q, q) * 1.35) - 0.02;
  if (g <= 0.0) discard;
  o = vec4(vCol.rgb * g, 1.0);
}`;

export class NebulaWorld {
  constructor(shared, screen, noise, basis) {
    const b = { value: basis };
    const shape = volume(N, N, N);
    const lit = volume(N, N, N);
    const m1 = pass(SHAPE, { uSlice: { value: 0 }, uNoise: { value: noise }, uBasis: b });
    const m2 = pass(LIGHT, { uSlice: { value: 0 }, uShape: { value: shape.texture } });
    for (let i = 0; i < N; i++) {
      m1.uniforms.uSlice.value = (i + 0.5) / N;
      screen.draw(m1, shape, i);
    }
    for (let i = 0; i < N; i++) {
      m2.uniforms.uSlice.value = (i + 0.5) / N;
      screen.draw(m2, lit, i);
    }
    shape.dispose();
    m1.dispose();
    m2.dispose();
    this.volume = lit;
    const kappa = { value: new T.Vector3(...extinctionRgb(3.1)) };
    this.uniforms = {
      ...shared, uVol: { value: lit.texture }, uCam: { value: new T.Vector3() }, uSteps: { value: 72 }, uFront: { value: 9 }, uKappa: kappa,
      uG: { value: 0.6 }, uDust: { value: 1 }, uGain: { value: 1 }, uStar: { value: new T.Vector4() },
      uPulseA: { value: new T.Vector3() }, uPulseB: { value: new T.Vector3() }, uPulse: { value: 0 }, uHard: { value: 1 },
    };
    this.material = pass(MARCH, this.uniforms, { blend: 'over' });
    this.probeMaterial = pass(MARCH, this.uniforms);

    const rng = mulberry32(4242);
    const count = 1500;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      const cluster = i < 260;
      const r = cluster ? 0.12 + 0.5 * rng() ** 1.5 : 0.5 + 3.6 * rng() ** 0.7;
      const z = 2 * rng() - 1;
      const f = 2 * Math.PI * rng();
      const q = Math.sqrt(1 - z * z);
      pos.set([r * q * Math.cos(f), r * z * 0.8, r * q * Math.sin(f)], i * 3);
      const mag = Math.min(9, 0.16 * (1 - rng() * 0.985) ** -0.95);
      const temp = cluster ? 9000 + 20000 * rng() : 3200 + 14000 * rng() ** 2;
      col.set([...blackbodyRgb(temp), mag], i * 4);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3));
    g.setAttribute('aColor', new T.BufferAttribute(col, 4));
    this.starUniforms = {
      uViewProj: { value: new T.Matrix4() }, uCam: this.uniforms.uCam, uKappa: kappa, uVol: this.uniforms.uVol,
      uPxScale: { value: 1 }, uDust: this.uniforms.uDust, uJit: shared.uJit, uGain: { value: 1 },
    };
    const sm = pass(STAR_FRAG, this.starUniforms, { blend: 'add', vertex: STAR_VERT });
    this.points = new T.Points(g, sm);
    this.points.frustumCulled = false;
    this.scene = new T.Scene();
    this.scene.add(this.points);
  }

  update(s, quality) {
    const u = this.uniforms;
    u.uCam.value.fromArray(s.cam);
    u.uSteps.value = quality.nebula;
    u.uFront.value = s.front;
    u.uG.value = s.g;
    u.uDust.value = s.dust;
    u.uGain.value = s.gain;
    u.uHard.value = s.hardness;
    u.uStar.value.set(s.star.ang, 0, 0, s.star.power);
    u.uPulse.value = s.pulse.power;
    u.uPulseA.value.fromArray(s.pulse.a);
    u.uPulseB.value.fromArray(s.pulse.b);
    u.uKappa.value.set(...extinctionRgb(s.rv));
    this.starUniforms.uGain.value = s.stars;
  }
}
