import { CAMERA, HASH, NOISE, BLACKBODY } from '../gl/common.js';
import { pass, target, volume } from '../gl/passes.js';
import { ATMOSPHERE as A } from '../physics/atmosphere.js';

const T = globalThis.THREE;
const f = (x) => (Number.isInteger(x) ? x.toFixed(1) : String(x));
const v3 = (a) => `vec3(${a.map(f).join(', ')})`;

const MEDIUM = `
const float RP = ${f(A.planetRadius)};
const float RT = ${f(A.topRadius)};
const vec3 BR = ${v3(A.rayleigh)};
const vec3 BO = ${v3(A.ozone)};
const float BMS = ${f(A.mieScattering)};
const float BME = ${f(A.mieExtinction)};
uniform float uTurbidity;
void medium(float h, out vec3 ray, out float mie, out vec3 ext) {
  h = max(h, 0.0);
  float dr = exp(-h / ${f(A.rayleighScale)});
  float dm = exp(-h / ${f(A.mieScale)}) * uTurbidity;
  float oz = max(0.0, 1.0 - abs(h - 25.0) / 15.0);
  ray = BR * dr;
  mie = BMS * dm;
  ext = ray + BME * dm + BO * oz;
}
`;

const TRANS = `
in vec2 vNdc;
out vec4 o;
${MEDIUM}
void main() {
  vec2 uv = vNdc * 0.5 + 0.5;
  float h = 100.0 * uv.y * uv.y;
  float r = RP + h;
  float horizon = -sqrt(max(0.0, 1.0 - (RP / r) * (RP / r)));
  float x = uv.x;
  float mu = x < 0.12 ? mix(horizon - 0.06, horizon, x / 0.12) : mix(horizon, 1.0, pow((x - 0.12) / 0.88, 2.0));
  float b = r * mu;
  float len = -b + sqrt(max(0.0, b * b - r * r + RT * RT));
  vec3 tau = vec3(0.0);
  const int K = 160;
  float dt = len / float(K);
  float lowest = 1e9;
  for (int i = 0; i < K; i++) {
    float t = (float(i) + 0.5) * dt;
    float hh = sqrt(r * r + t * t + 2.0 * b * t) - RP;
    lowest = min(lowest, hh);
    vec3 ray, ext; float mie;
    medium(max(hh, -0.5), ray, mie, ext);
    tau += ext * dt;
  }
  float below = smoothstep(-0.8, 0.8, lowest + 0.8);
  if (mu < horizon) tau += 9.0 * (horizon - mu) / 0.0046 * (1.0 - below + 0.25);
  o = vec4(exp(-tau), 1.0);
}`;

const LOOKUP = `
uniform sampler2D uTrans;
vec3 sunT(float h, float mu) {
  h = clamp(h, 0.0, 99.9);
  float r = RP + h;
  float horizon = -sqrt(max(0.0, 1.0 - (RP / r) * (RP / r)));
  float x = mu < horizon ? 0.12 * clamp((mu - horizon + 0.06) / 0.06, 0.0, 1.0) : 0.12 + 0.88 * sqrt(clamp((mu - horizon) / (1.0 - horizon), 0.0, 1.0));
  if (mu < horizon - 0.06) return vec3(0.0);
  return texture(uTrans, vec2(x, sqrt(h / 100.0))).rgb;
}
`;

const MULTI = `
in vec2 vNdc;
out vec4 o;
${MEDIUM}
${LOOKUP}
void main() {
  vec2 uv = vNdc * 0.5 + 0.5;
  float muS = uv.x * 2.0 - 1.0;
  float h = 100.0 * uv.y * uv.y;
  vec3 p0 = vec3(0.0, RP + h, 0.0);
  vec3 s = vec3(sqrt(max(0.0, 1.0 - muS * muS)), muS, 0.0);
  vec3 L2 = vec3(0.0), F = vec3(0.0);
  const int K = 8;
  for (int i = 0; i < K; i++) for (int j = 0; j < K; j++) {
    float z = 1.0 - 2.0 * (float(i) + 0.5) / float(K);
    float ph = TAU * (float(j) + 0.5) / float(K);
    vec3 d = vec3(sqrt(1.0 - z * z) * cos(ph), z, sqrt(1.0 - z * z) * sin(ph));
    float b = dot(p0, d);
    float cg = dot(p0, p0) - RP * RP;
    float dg = b * b - cg;
    float t1 = -b + sqrt(max(0.0, b * b - dot(p0, p0) + RT * RT));
    bool ground = dg > 0.0 && b < 0.0;
    if (ground) t1 = -b - sqrt(dg);
    vec3 th = vec3(1.0);
    float dt = t1 / 20.0;
    for (int k = 0; k < 20; k++) {
      vec3 p = p0 + d * (float(k) + 0.5) * dt;
      float r = length(p);
      vec3 ray, ext; float mie;
      medium(r - RP, ray, mie, ext);
      vec3 sc = ray + mie;
      vec3 st = exp(-ext * dt);
      vec3 I = sc * sunT(r - RP, dot(p, s) / r) / (4.0 * PI);
      L2 += th * (I - I * st) / ext;
      F += th * (sc - sc * st) / ext;
      th *= st;
    }
    if (ground) {
      vec3 n = normalize(p0 + d * t1);
      L2 += th * sunT(0.0, dot(n, s)) * max(0.0, dot(n, s)) * 0.22 / PI;
    }
  }
  L2 /= float(K * K);
  F /= float(K * K);
  o = vec4(L2 / (1.0 - min(F, vec3(0.98))), 1.0);
}`;

const CLOUD = `
uniform vec3 uAhead;
uniform float uCoverShift;
const mat3 M1 = mat3(0.36, 0.48, -0.80, -0.80, 0.60, 0.0, 0.48, 0.64, 0.60);
const mat3 M2 = mat3(0.7384, -0.5377, 0.4071, 0.6442, 0.7461, -0.1684, -0.2132, 0.3966, 0.8929);
const mat3 M3 = mat3(0.2113, -0.8317, 0.5134, 0.9366, 0.0156, -0.3500, 0.2831, 0.5549, 0.7823);
vec3 coverage(vec3 p) {
  vec3 w = (n3(M2 * p * 0.00055 + 0.6).rga - 0.45) * 0.9;
  float a = n3(M1 * p * 0.00031 + w * 0.35 + 0.2).r;
  float b = n3(M2 * p * 0.0011 + w).a;
  float c = n3(M3 * p * 0.0047 + w * 2.3 + 0.3).r;
  return vec3(a, b, c);
}
float cover(vec3 p) { return dot(coverage(p), vec3(0.36, 0.40, 0.24)); }
float corridor(vec3 p, out float along) {
  vec3 side = normalize(vec3(-uAhead.z, 0.0, uAhead.x));
  along = dot(p, uAhead);
  float x = dot(p, side) - 0.9 * sin(along * 0.16 + 0.5) + 0.25;
  return x;
}
float cloudField(vec3 p, float h) {
  float along;
  float x = corridor(p, along);
  float ax = abs(x);
  float c = cover(p) + uCoverShift;
  float wall = smoothstep(0.9, 2.6, ax) * (1.0 - smoothstep(6.0, 16.0, ax)) * smoothstep(60.0, 20.0, abs(along));
  float gap = 1.0 - smoothstep(0.5, 1.9, ax);
  float beyond = smoothstep(6.0, 14.0, along);
  float bank = smoothstep(5.0, 8.0, along) * smoothstep(19.0, 13.0, along) * smoothstep(0.35, 1.3, ax + 0.25);
  float cv = smoothstep(0.38, 0.62, c) * 0.50 + 0.66 * wall * (0.55 + 0.9 * n3(p * 0.043 + 0.4).a) + 0.35 * bank - 0.62 * gap * smoothstep(50.0, 16.0, abs(along)) * (1.0 - 0.4 * beyond);
  float top = 2.7 + 3.4 * wall * n3(p * 0.021 + 0.7).r * 1.6 + 1.2 * cv;
  float prof = smoothstep(1.05, 1.55, h) * (1.0 - smoothstep(top * 0.62, top, h));
  return clamp((cv - 0.12) * 1.62, 0.0, 1.0) * prof;
}
const float SPAN = 100.0;
const float KNEE = 13.0;
const float CLOUD_LO = 0.95;
const float CLOUD_HI = 7.25;
vec2 squeeze(vec2 x) { return x * (SPAN + KNEE) / (SPAN * (abs(x) + KNEE)); }
vec2 stretch(vec2 s) { return s * SPAN * KNEE / (SPAN + KNEE - SPAN * abs(s)); }
vec3 cloudCell(vec3 p, float h) {
  vec2 q = vec2(dot(p, vec3(-uAhead.z, 0.0, uAhead.x)), dot(p, uAhead));
  return vec3(squeeze(q) * 0.5 + 0.5, (h - CLOUD_LO) / (CLOUD_HI - CLOUD_LO));
}
float altitude(vec3 p) {
  float k = dot(p, p) + 2.0 * RP * p.y;
  return k / (sqrt(max(k + RP * RP, 0.0)) + RP);
}
`;

const CLOUD_DENSITY = `
uniform sampler3D uCloudVol;
float cloudDensity(vec3 p, bool fine, float lod) {
  float h = altitude(p);
  if (h < 1.0 || h > 7.2) return 0.0;
  float base = texture(uCloudVol, cloudCell(p, h)).r;
  if (base <= 0.002) return 0.0;
  vec3 q = p + uAhead * uTime * 0.010;
  vec4 a = n3(q * 0.052);
  vec4 b = n3(q * 0.17 + a.xyz * 0.06);
  float shape = a.g * 0.50 + b.g * 0.36 + a.r * 0.14;
  float d = remap(shape, 1.0 - base * 1.05, 1.0, 0.0, 1.0);
  if (d <= 0.0) return 0.0;
  if (fine) {
    vec4 c = n3l(q * 0.62 + b.xyz * 0.10, lod - 3.10);
    vec4 e = n3l(M2 * q * 1.9 + c.xyz * 0.12, lod - 1.48);
    vec4 w = n3l(M3 * q * 5.3 + e.xyz * 0.10, lod);
    float hh = smoothstep(1.2, 2.6, h);
    float er = (1.0 - c.b) * 0.30 + (1.0 - e.b) * 0.21 + (1.0 - w.b) * 0.10;
    float under = c.b * 0.22 + e.b * 0.16;
    d -= mix(under, er, 0.35 + 0.65 * hh) * (1.0 - d * 0.62);
  } else d -= 0.15 * (1.0 - d * 0.62);
  return clamp(d * 3.2, 0.0, 1.0) * smoothstep(0.0, 0.13, d);
}
`;

const CELL = `
in vec2 vNdc;
out vec4 o;
uniform float uSlice;
vec3 cellPoint() {
  vec2 q = stretch(clamp(vNdc, -0.9999, 0.9999));
  float h = mix(CLOUD_LO, CLOUD_HI, uSlice);
  vec3 side = normalize(vec3(-uAhead.z, 0.0, uAhead.x));
  vec3 p = side * q.x + uAhead * q.y;
  float r2 = dot(p, p);
  p.y = sqrt(max((RP + h) * (RP + h) - r2, 0.0)) - RP;
  return p;
}`;

const CLOUD_SHAPE = `
${NOISE}
const float RP = ${f(A.planetRadius)};
${CLOUD}
${CELL}
void main() {
  o = vec4(cloudField(cellPoint(), mix(CLOUD_LO, CLOUD_HI, uSlice)), 0.0, 0.0, 1.0);
}`;

const CLOUD_LIGHT = `
${NOISE}
const float RP = ${f(A.planetRadius)};
uniform vec3 uSun;
uniform float uTime;
${CLOUD}
${CLOUD_DENSITY}
${CELL}
void main() {
  vec3 p = cellPoint();
  float tau = 0.0, s = 0.0, ds = 0.10;
  for (int i = 0; i < 20; i++) {
    tau += cloudDensity(p + uSun * (s + ds * 0.5), false, 0.0) * ds;
    s += ds;
    ds *= 1.14;
  }
  o = vec4(texture(uCloudVol, cloudCell(p, altitude(p))).r, tau, 0.0, 1.0);
}`;

const FRAG = `
${CAMERA}
${HASH}
${NOISE}
${MEDIUM}
${LOOKUP}
out vec4 o;
uniform sampler2D uMulti;
uniform vec3 uCam;
uniform vec3 uSun;
uniform float uGain;
uniform float uSteps;
uniform float uCloudSteps;
uniform float uLightSteps;
uniform float uCloud;
uniform float uSunDisc;
uniform float uCirrus;
uniform float uFogIn;
uniform float uSpikes;

vec2 sphere(vec3 p, vec3 d, float h) {
  float b = dot(p, d) + RP * d.y;
  float c = dot(p, p) + 2.0 * RP * p.y - h * (2.0 * RP + h);
  float q = b * b - c;
  if (q < 0.0) return vec2(1e9, -1e9);
  q = sqrt(q);
  float a = b > 0.0 ? -b - q : -b + q;
  float t0 = c / a, t1 = a;
  return vec2(min(t0, t1), max(t0, t1));
}
vec3 upAt(vec3 p) { return normalize(p + vec3(0.0, RP, 0.0)); }
vec3 multi(float h, float mu) { return texture(uMulti, vec2(mu * 0.5 + 0.5, sqrt(clamp(h, 0.0, 100.0) / 100.0))).rgb * mix(0.12, 1.0, smoothstep(-0.10, 0.11, mu)); }
float phaseR(float c) { return 3.0 / (16.0 * PI) * (1.0 + c * c); }
float phaseM(float c) {
  const float g = ${f(A.mieG)};
  return 3.0 / (8.0 * PI) * ((1.0 - g * g) * (1.0 + c * c)) / ((2.0 + g * g) * pow(max(1e-4, 1.0 + g * g - 2.0 * g * c), 1.5));
}

${CLOUD}
${CLOUD_DENSITY}

float cloudShadow(vec3 p) {
  float h = altitude(p);
  if (h > 4.5 || uCloud <= 0.0) return 1.0;
  float s = max(uSun.y, 0.05);
  float d = 0.0;
  for (int i = 0; i < 2; i++) {
    float hh = i == 0 ? 2.1 : 3.4;
    if (hh > h) d += cloudDensity(p + uSun * (hh - h) / s, false, 0.0);
  }
  return exp(-d * 5.0 * uCloud);
}

void scatter(vec3 p, vec3 d, float t0, float t1, int N, float jitter, bool shafts, out vec3 L, out vec3 Th) {
  L = vec3(0.0);
  Th = vec3(1.0);
  float c = dot(d, uSun);
  float pr = phaseR(c), pm = phaseM(c);
  float last = t0;
  float span = t1 - t0;
  bool inside = t0 <= 0.0;
  for (int i = 0; i < N; i++) {
    float x = (float(i) + 1.0) / float(N);
    float t2 = t0 + span * (inside ? x * x : x);
    float dt = t2 - last;
    float t = last + dt * mix(0.5, jitter, 0.75);
    last = t2;
    vec3 q = p + d * t;
    float h = altitude(q);
    vec3 ray, ext; float mie;
    medium(h, ray, mie, ext);
    float mu = dot(upAt(q), uSun);
    vec3 sun = sunT(h, mu);
    if (shafts && h < 4.5) sun *= mix(1.0, cloudShadow(q), 0.85);
    vec3 S = sun * (ray * pr + mie * pm) + multi(h, mu) * (ray + mie);
    vec3 st = exp(-ext * dt);
    L += Th * (S - S * st) / ext;
    Th *= st;
  }
}

vec3 groundColor(vec3 p, vec3 d, float t) {
  vec3 q = p + d * t;
  vec3 n = upAt(q);
  float mu = dot(n, uSun);
  float land = smoothstep(0.545, 0.575, n3(n * 0.55 + 0.21).r * 0.62 + n3(n * 1.9 + 0.4).a * 0.38);
  float rough = n3(n * 9.0).r;
  float fine = n3(M3 * q * 0.030).a;
  vec3 alb = mix(vec3(0.008, 0.022, 0.050), mix(vec3(0.055, 0.075, 0.030), vec3(0.16, 0.12, 0.075), rough) * (0.5 + fine), land);
  vec3 sun = sunT(0.0, mu);
  vec3 L = alb / PI * (sun * max(mu, 0.0) + multi(0.0, mu) * PI * 1.4);
  vec3 hv = normalize(uSun - d);
  float wfoot = t * uPix;
  vec3 sw = normalize(cross(vec3(0.0, 1.0, 0.0), uSun));
  vec2 wv = vec2(dot(q, sw), dot(q, uAhead));
  vec2 bend = (n3(vec3(wv * 0.013, 0.17)).ra - 0.5) * vec2(9.0, 1.6);
  vec2 g1 = rot2(0.09) * (wv + bend) * vec2(0.071, 0.43);
  vec2 g2 = rot2(-0.13) * (wv + bend * 0.3) * vec2(0.29, 1.37);
  vec2 g3 = rot2(0.21) * (wv + bend * 0.1) * vec2(0.93, 4.1);
  float w1 = n3(vec3(g1, 0.31 + uTime * 0.004)).r - 0.5;
  float w2 = n3(vec3(g2.yx, 0.77 - uTime * 0.007)).a - 0.5;
  float w3 = n3(vec3(g3, 0.13 + uTime * 0.012)).r - 0.5;
  float r1 = smoothstep(0.9, 0.12, wfoot), r2 = smoothstep(0.22, 0.03, wfoot), r3 = smoothstep(0.07, 0.010, wfoot);
  vec3 wn = normalize(n + sw * (w1 * 0.22 * r1 + w2 * 0.26 * r2 + w3 * 0.30 * r3) + uAhead * (w2 * 0.16 * r2 + w3 * 0.24 * r3));
  float nh = max(dot(wn, hv), 0.0);
  float wind = 0.45 + 1.1 * n3(M2 * q * 0.006).r;
  float graze = max(dot(n, -d), 0.0);
  float m2 = 0.011 * wind * mix(0.22, 1.0, smoothstep(0.02, 0.40, graze));
  float tan2 = (1.0 - nh * nh) / max(nh * nh, 1e-4);
  float D = exp(-tan2 / m2) / (PI * m2 * pow(max(nh, 1e-3), 4.0));
  float F = 0.02 + 0.98 * pow(1.0 - max(dot(hv, -d), 0.0), 5.0);
  L += (1.0 - land) * sun * smoothstep(-0.02, 0.05, mu) * D * F * 0.25 * mix(0.35, 1.0, cloudShadow(q)) * mix(1.0, smoothstep(0.03, 0.26, graze), smoothstep(60.0, 400.0, t));
  float night = smoothstep(0.02, -0.12, mu);
  if (night > 0.0 && land > 0.0) {
    float c = smoothstep(0.62, 0.86, n3(n * 21.0).a) * smoothstep(0.55, 0.9, n3(n * 160.0).r);
    L += vec3(1.0, 0.62, 0.28) * c * land * night * 0.010;
  }
  return L;
}

vec3 swirl(vec3 n, vec3 c, float size, float turn, out float r) {
  r = length(n - c) / size;
  float a = turn * exp(-r * 1.15);
  return n * cos(a) + cross(c, n) * sin(a) + c * dot(c, n) * (1.0 - cos(a));
}
float weather(vec3 n) {
  vec3 side = normalize(vec3(-uAhead.z, 0.0, uAhead.x));
  float r1, r2;
  vec3 m = swirl(n, normalize(vec3(0.0, 1.0, 0.0) + uAhead * 0.115 + side * 0.105), 0.060, 5.2, r1);
  m = swirl(m, normalize(vec3(0.0, 1.0, 0.0) + uAhead * 0.30 - side * 0.30), 0.120, -4.4, r2);
  vec3 w = n3(m * 0.62 + 0.31).rga - 0.5;
  float broad = n3(m * 0.95 + w * 0.55 + 0.7).a;
  float f = n3(m * 2.3 + w * 1.1 + 0.12).r;
  float front = max(0.0, 1.0 - abs(f - 0.5) * 7.5);
  float wisps = n3(m * 6.5 + w * 2.0).a;
  float curd = n3(m * 21.0 + w * 5.0 + wisps * 0.4).r;
  float eye = exp(-r1 * r1 * 2.2) + 0.8 * exp(-r2 * r2 * 2.2);
  return smoothstep(0.36, 0.66, broad) * (0.34 + 0.62 * wisps) + front * (0.16 + 0.50 * wisps) + 0.34 * eye + (curd - 0.5) * 0.62 - 0.9 * exp(-r1 * r1 * 260.0);
}

vec4 deck(vec3 p, vec3 d, float t, float foot) {
  vec3 q = p + d * t;
  vec3 n = upAt(q);
  float mu = dot(n, uSun);
  float orbit = smoothstep(90.0, 420.0, altitude(p));
  float sys = orbit > 0.0 ? weather(n) : 0.0;
  float near = smoothstep(8.0, 1.0, foot);
  float mid = smoothstep(30.0, 5.0, foot);
  vec3 cv = coverage(q);
  float base = dot(cv, vec3(0.36, 0.40, 0.24));
  vec3 wq = q + (cv - 0.45) * 26.0;
  float e = mix(0.42, n3(M1 * wq * 0.021).g, mid);
  float e2 = mix(0.5, n3(M3 * wq * 0.077 + e).b, near);
  float detail = (e - 0.42) * 0.30 + (e2 - 0.5) * 0.13;
  float body = mix(base + detail, 0.365 + 0.33 * sys + detail * 0.45, orbit * 0.88);
  float dens = smoothstep(mix(0.435, 0.455, orbit), mix(0.60, 0.70, orbit), body);
  vec3 toward = normalize(uSun - n * mu);
  vec3 qs = wq + toward * mix(30.0, 9.0, mid);
  float ahead = dot(coverage(q + toward * 24.0), vec3(0.36, 0.40, 0.24)) + mix(0.0, (n3(M1 * qs * 0.021).g - 0.42) * 0.30, mid) + (e2 - 0.5) * 0.05 * near;
  ahead = mix(ahead, 0.365 + 0.33 * weather(normalize(n + toward * 0.0045)), orbit * 0.88);
  float self = clamp(0.62 + (body - ahead) * 5.0, 0.10, 1.35);
  vec3 sun = sunT(5.0, mu);
  float cb = dot(d, uSun);
  float fw = 0.75 + 1.6 * hg(cb, 0.55) * 2.0;
  vec3 L = sun * smoothstep(-0.03, 0.30, mu) * self * fw * 0.23 + multi(4.0, mu) * 1.7;
  L += sun * smoothstep(-0.05, 0.04, mu) * 0.030 * self;
  return vec4(L, dens * (0.55 + 0.42 * smoothstep(0.47, 0.70, body)));
}

void main() {
  vec3 rd = rayDir();
  vec3 ro = uCam;
  float dn = dither();
  float h0 = altitude(ro);
  vec2 top = sphere(ro, rd, RT - RP);
  float cs = dot(rd, uSun);
  float off = length(rd - uSun * cs);
  float wide = max(0.0048, uPix);
  vec2 sp = vec2(dot(rd - uSun * cs, uR), dot(rd - uSun * cs, uU));
  float spike = glare(sp, 0.036) * uSpikes;
  vec3 sunDisc = cs > 0.0 ? vec3(1.0, 0.95, 0.88) * uSunDisc * (60.0 * smoothstep(wide + uPix, wide - uPix, off) + 5.0 * exp(-off * off / 0.00007) + 0.7 * exp(-off / 0.0060) + 0.012 * exp(-off / 0.045) + 0.30 * spike) : vec3(0.0);
  if (top.y <= 0.0 || top.x > 1e8) { o = vec4(sunDisc * uGain, 1.0); return; }
  float t0 = max(0.0, top.x);
  vec2 g = sphere(ro, rd, 0.0);
  bool ground = g.x > 0.0 && g.x < 1e8 && g.y > 0.0;
  float t1 = ground ? g.x : top.y;
  vec3 L, Th;
  scatter(ro, rd, t0, t1, int(uSteps), dn, uCloud > 0.0 && h0 < 14.0, L, Th);
  vec3 back = vec3(0.0);
  float trans = 0.0;
  if (ground) back = groundColor(ro, rd, t1);
  else trans = 1.0;

  vec2 dk = sphere(ro, rd, 5.0);
  float td = h0 > 5.0 ? dk.x : dk.y;
  if (h0 > 5.0 && !(dk.x > 0.0 && dk.x < 1e8)) td = -1.0;
  if (td > 0.0 && td < 1e8 && (h0 > 5.0 || !ground)) {
    float w = uCloud > 0.0 ? smoothstep(45.0, 95.0, td) : 1.0;
    if (w > 0.0) {
      vec4 c = deck(ro, rd, td, td * uPix);
      float a = c.a * w * (h0 > 5.0 ? 1.0 : smoothstep(400.0, 90.0, td));
      back = mix(back, c.rgb, a);
      trans *= 1.0 - a;
    }
  }
  float space = smoothstep(80.0, 900.0, h0);
  vec3 graded = max(mix(vec3(dot(L, vec3(0.2126, 0.7152, 0.0722))), L, 1.45), vec3(0.0)) * vec3(0.72, 0.98, 1.30);
  vec3 col = back * Th + mix(L, graded, space);
  vec3 beyond = Th * trans;
  if (!ground) col += sunDisc * beyond;

  if (uCirrus > 0.0) {
    vec2 ci = sphere(ro, rd, 9.6);
    float tc = h0 > 9.6 ? ci.x : ci.y;
    if (tc > 0.0 && tc < 260.0 && (h0 > 9.6 || !ground)) {
      vec3 q = ro + rd * tc;
      vec3 s1 = vec3(q.x * 0.6 + q.z * 0.8, 0.0, q.z * 0.6 - q.x * 0.8);
      vec4 w = n3(s1 * vec3(0.006, 1.0, 0.012));
      float fib = n3(vec3(s1.x * 0.009 + w.r * 0.45, 0.3, s1.z * 0.050 + w.a * 0.9)).r * 0.62 + n3(vec3(s1.x * 0.026 + w.a * 0.3, 0.8, s1.z * 0.17 + w.r * 1.3)).r * 0.26 + n3(vec3(s1.x * 0.06, 0.1, s1.z * 0.55 + w.g * 1.7)).r * 0.12;
      float dens = pow(smoothstep(0.40, 0.86, fib + (w.g - 0.45) * 0.50), 1.5) * uCirrus;
      float slant = 1.0 / max(0.10, abs(dot(upAt(q), rd)));
      float a = (1.0 - exp(-dens * 0.11 * min(slant, 6.0))) * smoothstep(0.0, 3.0, tc) * smoothstep(260.0, 60.0, tc);
      vec3 st = sunT(9.6, dot(upAt(q), uSun));
      vec3 c = st * (0.030 + 0.62 * hg(cs, 0.72) + 0.10 * hg(cs, 0.2)) + multi(9.0, uSun.y) * 1.3;
      col = mix(col, c, a);
      beyond *= 1.0 - a;
    }
  }

  if (uCloud > 0.0) {
    vec2 hi = sphere(ro, rd, 7.2);
    vec2 lo = sphere(ro, rd, 1.0);
    bool loHit = lo.x > 0.0 && lo.x < 1e8;
    float a = 0.0, b = 0.0;
    if (h0 > 7.2) { a = hi.x; b = loHit ? lo.x : hi.y; if (hi.x > 1e8 || hi.x < 0.0) b = -1.0; }
    else if (h0 > 1.0) { a = 0.0; b = loHit ? lo.x : hi.y; }
    else { a = lo.y; b = hi.y; if (ground) b = -1.0; }
    b = min(b, 95.0);
    if (b > a) {
      int N = int(uCloudSteps);
      float ct = 1.0;
      vec3 cl = vec3(0.0);
      float depth = 0.0, wsum = 0.0;
      float ph = mix(hg(cs, 0.78) * 0.55 + hg(cs, 0.35) * 0.45, hg(cs, -0.25), 0.22);
      float ph2 = mix(hg(cs, 0.45), hg(cs, -0.15), 0.3);
      float ph3 = 1.0 / (4.0 * PI);
      vec3 amb1 = multi(3.5, uSun.y);
      vec3 sunc = sunT(3.0, uSun.y);
      float grow = 2.05 / float(N);
      float t = a + (0.05 + grow * a) * dn;
      bool dense = false;
      float entry = 0.0;
      for (int i = 0; i < N * 2; i++) {
        if (t > b) break;
        float dt = 0.045 + grow * t;
        float lod = max(0.0, log2(t * uPix * 678.0) - 0.9 + dn);
        vec3 p = ro + rd * t;
        if (!dense) {
          if (cloudDensity(p, false, 0.0) <= 0.0) { t += dt * 2.2; continue; }
          dense = true;
          entry = t;
          t = max(a, t - dt * 1.4);
          p = ro + rd * t;
        }
        float d = cloudDensity(p, true, lod) * (1.0 - smoothstep(50.0, 95.0, t)) * uCloud;
        d *= smoothstep(0.02, 0.35, t);
        float here = t;
        t += dt;
        if (d <= 0.003) { if (here > entry && cloudDensity(p, false, 0.0) <= 0.0) dense = false; continue; }
        float tau = 0.0;
        int LN = int(uLightSteps);
        float s = 0.0;
        float ds = 0.035;
        for (int j = 0; j < LN; j++) {
          s += ds;
          tau += cloudDensity(p + uSun * s, true, lod + 1.0) * ds;
          ds *= 2.15;
        }
        vec3 far = p + uSun * (s + ds * 0.3);
        tau += texture(uCloudVol, cloudCell(far, altitude(far))).g;
        float h = altitude(p);
        float sg = d * 6.5;
        float lt = tau * 6.5;
        float powder = 1.0 - exp(-sg * 0.55 - lt * 0.7);
        vec3 Ls = sunc * (exp(-lt) * ph * mix(0.55, 1.0, powder) + 0.52 * exp(-lt * 0.32) * ph2 + 0.30 * exp(-lt * 0.10) * ph3) * 3.0;
        float hf = smoothstep(1.0, 6.0, h);
        vec3 amb = amb1 * vec3(0.92, 1.08, 1.32) * mix(0.95, 2.3, hf) + sunc * vec3(0.020, 0.014, 0.010) * (1.0 - hf);
        vec3 S = (Ls + amb) * 0.99;
        float a1 = exp(-sg * dt);
        float w = ct * (1.0 - a1);
        cl += w * S;
        depth += w * here;
        wsum += w;
        ct *= a1;
        if (ct < 0.006) break;
      }
      if (wsum > 0.002) {
        depth /= wsum;
        vec3 Lf, Tf;
        scatter(ro, rd, 0.0, depth, 8, 0.5, false, Lf, Tf);
        col = cl * Tf + Lf * wsum + col * ct;
        beyond *= ct;
      }
    }
  }
  if (uFogIn > 0.0) {
    vec3 c = sunT(max(h0, 0.0), dot(upAt(ro), uSun)) * (0.05 + 0.75 * hg(cs, 0.6)) + multi(h0, uSun.y);
    float n = n3(vec3(gl_FragCoord.xy * uPix * 0.4, uTime * 0.9)).r;
    float a = clamp(uFogIn * (0.4 + 1.2 * n), 0.0, 0.96);
    col = mix(col, c, a);
    beyond *= 1.0 - a;
  }
  o = vec4(col * uGain, dot(beyond, vec3(0.2126, 0.7152, 0.0722)));
}`;

const CELLS = 256;
const SLICES = 48;

export class AirWorld {
  constructor(shared, screen) {
    this.screen = screen;
    this.trans = target(384, 96);
    this.multiple = target(48, 48);
    const turb = { value: 1 };
    this.turb = turb;
    this.m1 = pass(TRANS, { uTurbidity: turb });
    this.m2 = pass(MULTI, { uTurbidity: turb, uTrans: { value: this.trans.texture } });
    this.uniforms = {
      ...shared, uTurbidity: turb, uTrans: { value: this.trans.texture }, uMulti: { value: this.multiple.texture }, uCam: { value: new T.Vector3() }, uSun: { value: new T.Vector3() },
      uAhead: { value: new T.Vector3() }, uGain: { value: 1 }, uSteps: { value: 24 }, uCloudSteps: { value: 72 }, uLightSteps: { value: 6 }, uCloud: { value: 0 }, uSunDisc: { value: 1 },
      uCirrus: { value: 0 }, uFogIn: { value: 0 }, uCoverShift: { value: 0 }, uSpikes: { value: 0 },
    };
    const { uNoise } = shared;
    this.shape = volume(CELLS, CELLS, SLICES);
    this.lit = volume(CELLS, CELLS, SLICES);
    this.shapePass = pass(CLOUD_SHAPE, { uNoise, uSlice: { value: 0 }, uAhead: this.uniforms.uAhead, uCoverShift: this.uniforms.uCoverShift });
    this.litPass = pass(CLOUD_LIGHT, { uNoise, uSlice: { value: 0 }, uAhead: this.uniforms.uAhead, uCoverShift: this.uniforms.uCoverShift, uSun: this.uniforms.uSun, uTime: { value: 82 }, uCloudVol: { value: this.shape.texture } });
    this.uniforms.uCloudVol = { value: this.lit.texture };
    this.material = pass(FRAG, this.uniforms, { blend: 'over' });
    this.baked = -1;
    this.cloudKey = '';
  }

  update(s, quality) {
    if (this.baked !== s.turbidity) {
      this.baked = s.turbidity;
      this.turb.value = s.turbidity;
      this.screen.draw(this.m1, this.trans);
      this.screen.draw(this.m2, this.multiple);
    }
    const u = this.uniforms;
    u.uCam.value.fromArray(s.cam);
    u.uSun.value.fromArray(s.sun);
    u.uAhead.value.fromArray(s.ahead);
    u.uGain.value = s.gain;
    u.uSteps.value = quality.air;
    u.uCloudSteps.value = quality.cloud;
    u.uLightSteps.value = quality.cloudLight;
    u.uCloud.value = s.cloud;
    u.uSunDisc.value = s.disc;
    u.uCirrus.value = s.cirrus;
    u.uFogIn.value = s.fog;
    u.uCoverShift.value = s.cover;
    u.uSpikes.value = s.spikes;
    if (s.cloud > 0) this.bakeClouds(s);
  }

  bakeClouds(s) {
    const place = [...s.ahead, s.cover].map((v) => v.toFixed(4)).join();
    const key = `${place}|${s.sun.map((v) => v.toFixed(4)).join()}`;
    if (this.cloudKey === key) return;
    if (this.place !== place) {
      this.place = place;
      this.fill(this.shapePass, this.shape);
    }
    this.fill(this.litPass, this.lit);
    this.cloudKey = key;
  }

  fill(material, dest) {
    for (let i = 0; i < SLICES; i++) {
      material.uniforms.uSlice.value = (i + 0.5) / SLICES;
      this.screen.draw(material, dest, i);
    }
  }
}
