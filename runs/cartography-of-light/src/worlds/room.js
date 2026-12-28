import { CAMERA, HASH, NOISE } from '../gl/common.js';
import { pass, target } from '../gl/passes.js';
import { GLASS } from '../physics/prism.js';
import { spectralSamples, xyzToLinearSrgb } from '../physics/spectrum.js';
import { whiteFromSamples } from '../physics/prism.js';
import { PRISM, MULLIONS, WALL_Z, SHUTTER_Z, SHUTTER_TOP, SHUTTER_DEPTH, OPENING, SLIT, NOTE, FAN } from './bench.js';
import { drawNotebook } from './notebook.js';

const T = globalThis.THREE;
const f = (x) => (Number.isInteger(x) ? x.toFixed(1) : String(x));
const CAUSTIC = { x: -10, z: -46, size: 92 };
const BATCH = 1 << 19;

const COMMON = `
const float WZ = ${f(WALL_Z)};
const float SZ = ${f(SHUTTER_Z)};
const float STOP = ${f(SHUTTER_TOP)};
const float SDEP = ${f(SHUTTER_DEPTH)};
const vec4 OPEN = vec4(${f(OPENING.x0)}, ${f(OPENING.x1)}, ${f(OPENING.y0)}, ${f(OPENING.y1)});
const vec2 MX = vec2(${MULLIONS.map(f).join(', ')});
const vec2 NC = vec2(${f(NOTE.x)}, ${f(NOTE.z)});
const vec2 NH = vec2(${f(NOTE.halfW)}, ${f(NOTE.halfD)});
const float NYC = ${f(Math.cos(NOTE.yaw))};
const float NYS = ${f(Math.sin(NOTE.yaw))};
const float PH = ${f(PRISM.height)};
uniform vec4 uPlanes[13];
uniform vec3 uSell[2];
uniform vec3 uSun;
uniform float uSlitX;
uniform float uSlit;
uniform sampler2D uSpectrum;
vec3 rgbOf(float nm) { return texture(uSpectrum, vec2((nm - 380.0) / 360.0, 0.5)).rgb; }
float index(float nm) {
  float l2 = nm * nm * 1e-6;
  vec3 q = uSell[0] * l2 / (l2 - uSell[1]);
  return sqrt(1.0 + q.x + q.y + q.z);
}
vec2 toPage(vec2 p) { p -= NC; return vec2(p.x * NYC - p.y * NYS, p.x * NYS + p.y * NYC); }
vec2 fromPageDir(vec2 p) { return vec2(p.x * NYC + p.y * NYS, -p.x * NYS + p.y * NYC); }
float pageH(vec2 q) {
  float u = abs(q.x);
  float h = 0.44 - 0.15 * exp(-u * u / 0.55) - 0.10 * exp(-u / 2.6);
  h += 0.05 * sin(u * 0.21) * (q.x > 0.0 ? 1.0 : 0.7);
  h -= 0.10 * smoothstep(9.0, 15.0, u);
  h += 0.012 * sin(q.x * 0.9 + q.y * 0.35) + 0.010 * sin(q.y * 0.8 - q.x * 0.3);
  return h;
}
bool onPage(vec2 q) { return abs(q.x) < NH.x && abs(q.y) < NH.y; }
bool convex(vec3 o, vec3 d, bool inside, out float t, out vec3 n) {
  float a = -1e9, b = 1e9;
  vec3 na = vec3(0.0), nb = vec3(0.0);
  for (int i = 0; i < 11; i++) {
    vec4 p = uPlanes[i];
    float de = dot(p.xyz, d);
    float di = p.w - dot(p.xyz, o);
    if (abs(de) < 1e-7) { if (di < 0.0) return false; continue; }
    float q = di / de;
    if (de < 0.0) { if (q > a) { a = q; na = p.xyz; } }
    else if (q < b) { b = q; nb = p.xyz; }
  }
  if (inside) { t = max(b, 0.0); n = nb; return b < 1e8; }
  t = a; n = na;
  return a < b && a > 1e-4;
}
float fresnelR(float ci, float n1, float n2) {
  float s = n1 / n2 * sqrt(max(0.0, 1.0 - ci * ci));
  if (s >= 1.0) return 1.0;
  float ct = sqrt(1.0 - s * s);
  float rs = (n1 * ci - n2 * ct) / (n1 * ci + n2 * ct);
  float rp = (n1 * ct - n2 * ci) / (n1 * ct + n2 * ci);
  return 0.5 * (rs * rs + rp * rp);
}
float bar(float x, float c, float h, float w) { return smoothstep(-h - w, -h + w, x - c) - smoothstep(h - w, h + w, x - c); }
`;

const PHOTON_VERT = `
precision highp int;
precision highp sampler2D;
in float position;
#define PI 3.14159265358979
${HASH}
${COMMON}
uniform float uBatch;
uniform vec4 uMap;
uniform float uPower;
uniform vec2 uSpan;
out vec3 vC;
void main() {
  int id = gl_VertexID;
  int w = id % 48;
  float k = float(id / 48) + uBatch * ${f(Math.floor(BATCH / 48))};
  vec2 r2 = fract(vec2(0.7548776662, 0.5698402910) * mod(k, 65536.0) + vec2(0.7548776662, 0.5698402910) * 65536.0 * floor(k / 65536.0));
  int g = id / 48;
  vec3 h1 = hash3i(ivec3(g, int(uBatch), 5));
  vec3 h2 = hash3i(ivec3(g, int(uBatch), 11));
  vec3 h3 = hash3i(ivec3(g, int(uBatch), 23));
  float nm = 380.0 + 360.0 * (float(w) + hash3i(ivec3(id, int(uBatch), 3)).x) / 48.0;
  float n = index(nm);
  vec3 sx = normalize(cross(vec3(0.0, 1.0, 0.0), uSun));
  vec3 sy = cross(uSun, sx);
  float rr = 0.00465 * sqrt(h1.y), an = 2.0 * PI * h1.z;
  vec3 d = -normalize(uSun + sx * rr * cos(an) + sy * rr * sin(an));
  vec3 sp = vec3(uSlitX + (r2.x * 2.0 - 1.0) * uSlit, 0.0, SZ);
  sp.y = uSpan.x + r2.y * uSpan.y;
  vec3 o = sp;
  gl_Position = vec4(9.0, 9.0, 0.0, 1.0);
  gl_PointSize = 1.0;
  vC = vec3(0.0);
  float t; vec3 nn;
  if (!convex(o, d, false, t, nn)) return;
  vec3 p = o + d * t;
  float ci = -dot(d, nn);
  bool inside = false;
  if (h2.x < fresnelR(ci, 1.0, n)) d = reflect(d, nn);
  else { d = refract(d, nn, 1.0 / n); inside = true; }
  vec4 roll = vec4(h2.y, h2.z, h3.x, h3.y);
  for (int i = 0; i < 6 && inside; i++) {
    if (!convex(p, d, true, t, nn)) return;
    p += d * t;
    float c = dot(d, nn);
    float R = fresnelR(c, n, 1.0);
    float u = i < 4 ? roll[i] : fract(h3.z * 7.13 + float(i) * 0.37);
    if (u < R) { d = reflect(d, nn); p -= nn * 1e-5; }
    else { d = refract(d, -nn, n); inside = false; }
  }
  if (inside || d.y >= -1e-3) return;
  float t0 = max(0.0, (0.62 - p.y) / d.y);
  vec3 q = p + d * t0;
  float t1 = -p.y / d.y;
  bool hit = false;
  if (p.y > 0.0) {
    float last = t0;
    for (int i = 1; i <= 14; i++) {
      float tt = mix(t0, t1, float(i) / 14.0);
      vec3 s = p + d * tt;
      vec2 pg = toPage(s.xz);
      if (onPage(pg) && s.y < pageH(pg)) {
        float a = last, b = tt;
        for (int j = 0; j < 5; j++) {
          float m = 0.5 * (a + b);
          vec3 e = p + d * m;
          vec2 ep = toPage(e.xz);
          if (onPage(ep) && e.y < pageH(ep)) b = m; else a = m;
        }
        q = p + d * b;
        hit = true;
        break;
      }
      last = tt;
    }
    if (!hit) q = p + d * t1;
  }
  vec2 uv = (q.xz - uMap.xy) / uMap.z;
  if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return;
  gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0);
  gl_PointSize = 1.0;
  vC = rgbOf(nm) * uPower;
}`;

const PHOTON_FRAG = `
in vec3 vC;
out vec4 o;
void main() { o = vec4(vC, 1.0); }`;

const LIGHT = `
uniform vec3 uSunE;
uniform vec3 uSkyLow;
uniform vec3 uSkyHigh;
uniform vec3 uAmb;
uniform vec4 uFanA[${FAN}];
uniform vec4 uFanB[${FAN}];
uniform vec4 uBeam;
uniform vec4 uBeamDir;
uniform float uTanEl;
uniform sampler2D uCaustic;
uniform vec4 uMap;
uniform float uCausticGain;
uniform float uSlitGain;
uniform sampler2D uPageTex;

float panes(vec3 p, out float below) {
  vec2 s = uSun.xy / uSun.z;
  float dz = WZ - p.z;
  vec2 w = p.xy + s * dz;
  float pen = 0.00465 * abs(dz) / abs(uSun.z) + 0.05;
  float v = bar(w.x, 0.5 * (OPEN.x + OPEN.y), 0.5 * (OPEN.y - OPEN.x), pen) * bar(w.y, 0.5 * (OPEN.z + OPEN.w), 0.5 * (OPEN.w - OPEN.z), pen);
  v *= 1.0 - bar(w.x, MX.x, 1.1, pen);
  v *= 1.0 - bar(w.x, MX.y, 1.1, pen);
  v *= 1.0 - bar(w.y, 50.0, 1.5, pen);
  v *= 1.0 - bar(w.y, 77.0, 1.0, pen);
  float ds = SZ - p.z;
  vec2 q = p.xy + s * ds;
  float pn = 0.00465 * abs(ds) / abs(uSun.z) + 0.03;
  below = p.z > SZ ? 1.0 - smoothstep(STOP - pn, STOP + pn, q.y) : 0.0;
  float slit = bar(q.x, uSlitX, uSlit, pn);
  return v * mix(1.0, slit * uSlitGain, below);
}
float shaft(vec3 p) { float b; return panes(p, b); }
float prismShadow(vec3 p) {
  vec2 rel = p.xz - uBeam.xy;
  float s = dot(rel, uBeamDir.xy);
  float w = dot(rel, uBeamDir.zw);
  float pen = 0.00465 * max(s, 0.0) + 0.02;
  float in1 = smoothstep(uBeam.z - pen, uBeam.z + pen, w) * (1.0 - smoothstep(uBeam.w - pen, uBeam.w + pen, w));
  float hh = 1.0 - smoothstep(-pen, pen, p.y - (PH - s * uTanEl));
  return 1.0 - in1 * hh * smoothstep(-1.4, 0.6, s);
}
vec3 fan(vec3 p, int stride) {
  vec3 c = vec3(0.0);
  if (p.y > PH) return c;
  for (int i = 0; i < ${FAN}; i += stride) {
    vec4 a = uFanA[i];
    vec4 b = uFanB[i];
    vec2 r = p.xz - a.xy;
    float s = dot(r, a.zw);
    if (s < 0.0) continue;
    float w = r.x * -a.w + r.y * a.z;
    float pen = 0.03 + 0.0052 * s;
    float m = smoothstep(-b.w - pen, -b.w + pen, w) * (1.0 - smoothstep(b.w - pen, b.w + pen, w));
    m *= 1.0 - smoothstep(-pen, pen, p.y - (PH - s * uTanEl));
    c += b.rgb * m;
  }
  return c * float(stride);
}
`;

const FRAG = `
${CAMERA}
${HASH}
${NOISE}
${COMMON}
${LIGHT}
out vec4 o;
uniform vec3 uCam;
uniform vec2 uLens;
uniform float uFocus;
uniform float uLambdas;
uniform float uVol;
uniform float uDust;
uniform float uStride;

struct Hit { float t; int id; vec3 n; vec3 q; };

bool box(vec3 ro, vec3 rd, vec3 c, vec3 h, inout Hit hit, int id) {
  vec3 m = 1.0 / rd;
  vec3 k = abs(m) * h;
  vec3 n = m * (ro - c);
  vec3 t1 = -n - k, t2 = -n + k;
  float a = max(max(t1.x, t1.y), t1.z), b = min(min(t2.x, t2.y), t2.z);
  if (a > b || a < 1e-3 || a > hit.t) return false;
  hit.t = a;
  hit.id = id;
  hit.n = -sign(rd) * step(t1.yzx, t1.xyz) * step(t1.zxy, t1.xyz);
  vec3 p = ro + rd * a - c;
  vec3 e = smoothstep(h - 0.32, h, abs(p)) * sign(p);
  hit.n = normalize(hit.n + e * 0.55 * (1.0 - abs(hit.n)));
  hit.q = p;
  return true;
}
bool rbox(vec3 ro, vec3 rd, vec3 c, float a, vec3 h, inout Hit hit, int id) {
  float cs = cos(a), sn = sin(a);
  vec3 o1 = ro - c;
  o1 = vec3(o1.x * cs - o1.z * sn, o1.y, o1.x * sn + o1.z * cs);
  vec3 d1 = vec3(rd.x * cs - rd.z * sn, rd.y, rd.x * sn + rd.z * cs);
  Hit g = hit;
  if (!box(o1, d1, vec3(0.0), h, g, id)) return false;
  hit = g;
  hit.n = vec3(g.n.x * cs + g.n.z * sn, g.n.y, -g.n.x * sn + g.n.z * cs);
  return true;
}
void capsule(vec3 ro, vec3 rd, vec3 a, vec3 b, float r, inout Hit hit, int id) {
  vec3 ba = b - a, oa = ro - a;
  float baba = dot(ba, ba), bard = dot(ba, rd), baoa = dot(ba, oa), rdoa = dot(rd, oa), oaoa = dot(oa, oa);
  float A = baba - bard * bard, B = baba * rdoa - baoa * bard, C = baba * oaoa - baoa * baoa - r * r * baba;
  float h = B * B - A * C;
  if (h < 0.0) return;
  float t = (-B - sqrt(h)) / A;
  float y = baoa + t * bard;
  if (y < 0.0 || y > baba || t < 1e-3 || t > hit.t) return;
  float f = y / baba;
  hit.t = t;
  hit.id = id;
  vec3 p = ro + rd * t;
  hit.n = (p - a - ba * f) / r;
  hit.q = vec3(f, 0.0, 0.0);
}

const vec3 PA = vec3(13.0, 0.36, 15.4);
const vec3 PB = vec3(30.5, 0.36, 13.2);

Hit hitRoom(vec3 ro, vec3 rd) {
  Hit h;
  h.t = 1e6; h.id = 0; h.n = vec3(0.0, 1.0, 0.0); h.q = vec3(0.0);
  if (ro.z < WZ - 4.0 && rd.z < 0.0) { h.id = -1; return h; }
  if (rd.y < 0.0) {
    float t = -ro.y / rd.y;
    vec3 p = ro + rd * t;
    if (t > 1e-3 && p.x > -92.0 && p.x < 128.0 && p.z > WZ + 1.0 && p.z < 74.0) { h.t = t; h.id = 1; h.q = p; }
    float tp = (0.62 - ro.y) / rd.y;
    vec3 a = ro + rd * max(tp, 0.0);
    vec2 pa = toPage(a.xz), pb = toPage(p.xz);
    if (min(pa.x, pb.x) < NH.x + 0.4 && max(pa.x, pb.x) > -NH.x - 0.4 && min(pa.y, pb.y) < NH.y + 0.4 && max(pa.y, pb.y) > -NH.y - 0.4) {
      vec2 o2 = toPage(ro.xz);
      vec2 iv = 1.0 / vec2(rd.x * NYC - rd.z * NYS, rd.x * NYS + rd.z * NYC);
      vec2 sa = (-NH - o2) * iv, sb = (NH - o2) * iv;
      float t0 = max(max(tp, 1e-3), max(min(sa.x, sb.x), min(sa.y, sb.y)) + 1e-4), last = t0;
      float t9 = min(t, min(max(sa.x, sb.x), max(sa.y, sb.y)) - 1e-4);
      if (t9 > t0) for (int i = 0; i <= 28; i++) {
        float tt = mix(t0, t9, float(i) / 28.0);
        vec3 s = ro + rd * tt;
        vec2 q = toPage(s.xz);
        bool in1 = onPage(q) && s.y < pageH(q);
        if (in1) {
          float lo = last, hi = tt;
          for (int j = 0; j < 7; j++) {
            float m = 0.5 * (lo + hi);
            vec3 e = ro + rd * m;
            vec2 eq = toPage(e.xz);
            if (onPage(eq) && e.y < pageH(eq)) hi = m; else lo = m;
          }
          vec3 e = ro + rd * hi;
          vec2 eq = toPage(e.xz);
          float gap = pageH(eq) - e.y;
          h.t = hi;
          h.q = vec3(eq.x, e.y, eq.y);
          vec2 d = NH - abs(eq);
          if (gap > 0.03 && min(d.x, d.y) < 0.05) {
            vec2 sn = d.x < d.y ? vec2(sign(eq.x), 0.0) : vec2(0.0, sign(eq.y));
            vec2 wn = fromPageDir(sn);
            h.n = vec3(wn.x, 0.0, wn.y);
            h.id = 3;
          } else {
            vec2 ep = vec2(0.03, 0.0);
            float dx = (pageH(eq + ep) - pageH(eq - ep)) / 0.06;
            float dz = (pageH(eq + ep.yx) - pageH(eq - ep.yx)) / 0.06;
            vec2 g = fromPageDir(vec2(-dx, -dz));
            h.n = normalize(vec3(g.x, 1.0, g.y));
            h.id = 2;
          }
          break;
        }
        last = tt;
      }
      vec2 cq = toPage((ro + rd * (0.13 - ro.y) / rd.y).xz);
      float tc = (0.13 - ro.y) / rd.y;
      if (tc > 1e-3 && tc < h.t && abs(cq.x) < NH.x + 0.42 && abs(cq.y) < NH.y + 0.42) { h.t = tc; h.id = 4; h.n = vec3(0.0, 1.0, 0.0); h.q = vec3(cq.x, 0.0, cq.y); }
    }
  }
  capsule(ro, rd, PA, PB, 0.36, h, 5);
  rbox(ro, rd, vec3(-49.0, 1.7, -27.0), 0.42, vec3(12.0, 1.7, 8.6), h, 6);
  rbox(ro, rd, vec3(-47.5, 4.9, -27.6), 0.18, vec3(10.4, 1.5, 7.6), h, 7);
  rbox(ro, rd, vec3(-48.6, 7.5, -26.6), 0.62, vec3(8.6, 1.1, 6.2), h, 8);
  if (rd.z < 0.0) {
    float cx = 0.5 * (OPEN.x + OPEN.y);
    float hw = 0.5 * (OPEN.y - OPEN.x);
    float cy = 0.5 * (OPEN.z + OPEN.w), hh = 0.5 * (OPEN.w - OPEN.z);
    float ts = (SZ + 2.0 - ro.z) / rd.z;
    if (ts > -20.0) {
      float sl = uSlitX - uSlit, sr = uSlitX + uSlit;
      float mid = 0.5 * (OPEN.z + STOP), sh = 0.5 * (STOP - OPEN.z);
      box(ro, rd, vec3(0.5 * (OPEN.x - 3.0 + sl), mid, SZ), vec3(0.5 * (sl - OPEN.x + 3.0), sh, SDEP * 0.5), h, 10);
      box(ro, rd, vec3(0.5 * (OPEN.y + 3.0 + sr), mid, SZ), vec3(0.5 * (OPEN.y + 3.0 - sr), sh, SDEP * 0.5), h, 10);
      box(ro, rd, vec3(MX.x, cy, WZ - 1.0), vec3(1.1, hh, 1.6), h, 11);
      box(ro, rd, vec3(MX.y, cy, WZ - 1.0), vec3(1.1, hh, 1.6), h, 11);
      box(ro, rd, vec3(cx, 50.0, WZ - 1.0), vec3(hw, 1.5, 1.8), h, 11);
      box(ro, rd, vec3(cx, 77.0, WZ - 1.0), vec3(hw, 1.0, 1.4), h, 11);
      box(ro, rd, vec3(cx, 0.6, WZ + 3.0), vec3(hw + 5.0, 0.6, 6.0), h, 11);
      box(ro, rd, vec3(OPEN.x - 2.5, cy, WZ), vec3(2.5, hh + 5.0, 3.4), h, 11);
      box(ro, rd, vec3(OPEN.y + 2.5, cy, WZ), vec3(2.5, hh + 5.0, 3.4), h, 11);
      box(ro, rd, vec3(cx, OPEN.w + 2.5, WZ), vec3(hw + 5.0, 2.5, 3.4), h, 11);
    }
    float t = (WZ - ro.z) / rd.z;
    vec3 p = ro + rd * t;
    if (t > 1e-3 && t < h.t) {
      if (p.x > OPEN.x && p.x < OPEN.y && p.y > OPEN.z && p.y < OPEN.w) { h.t = t; h.id = -1; h.q = p; }
      else { h.t = t; h.id = 12; h.n = vec3(0.0, 0.0, 1.0); h.q = p; }
    }
  }
  vec3 inv = 1.0 / rd;
  vec3 lo = vec3(-230.0, -75.0, -1e5), hi = vec3(270.0, 230.0, 330.0);
  vec3 tt = max((lo - ro) * inv, (hi - ro) * inv);
  float t = min(tt.x, min(tt.y, tt.z));
  if (ro.z < WZ && rd.z < 0.0) { if (h.id < 1) h.id = -1; }
  else if (t < h.t && t > 0.0) {
    h.t = t;
    h.id = 13;
    h.n = t == tt.x ? vec3(-sign(rd.x), 0.0, 0.0) : t == tt.y ? vec3(0.0, -sign(rd.y), 0.0) : vec3(0.0, 0.0, -1.0);
    h.q = ro + rd * t;
  }
  return h;
}

vec3 skyView(vec3 rd) {
  float m = smoothstep(-0.05, 0.55, rd.y);
  vec3 c = mix(uSkyLow, uSkyHigh, pow(m, 0.6));
  float cs = max(dot(rd, uSun), 0.0);
  return c * (rd.y < -0.01 ? 0.55 : 1.0) + uSunE * (0.10 * pow(cs, 60.0) + 14.0 * smoothstep(0.99996, 0.999985, cs));
}
vec3 skyFill(vec3 p, vec3 n) {
  vec3 c = vec3(-26.0, 76.0, WZ);
  vec3 d = c - p;
  float r2 = dot(d, d);
  d /= sqrt(r2);
  float up = max(dot(n, d) * 0.86 + 0.14, 0.0) * max(-d.z, 0.0) * 3700.0 / (r2 + 900.0);
  return mix(uSkyHigh, uSkyLow, 0.45) * up * 0.60;
}
float contact(vec3 p, vec3 n) {
  float ao = 1.0;
  vec2 e = abs(toPage(p.xz)) - NH;
  float d = length(max(e, 0.0));
  if (p.y < 0.1) ao *= 1.0 - 0.55 * exp(-d / 0.5) * step(0.001, max(e.x, e.y));
  float pr = length(p.xz);
  ao *= 1.0 - 0.45 * exp(-max(pr - 2.2, 0.0) / 0.9) * exp(-max(p.y, 0.0) / 2.0) * step(0.5, n.y);
  vec3 ba = PB - PA;
  float f = clamp(dot(p - PA, ba) / dot(ba, ba), 0.0, 1.0);
  float pd = length((p - PA - ba * f).xz);
  ao *= 1.0 - 0.6 * exp(-pd * pd / 0.35) * step(0.5, n.y);
  vec2 bk = p.xz - vec2(-49.0, -27.0);
  bk = vec2(bk.x * cos(0.42) - bk.y * sin(0.42), bk.x * sin(0.42) + bk.y * cos(0.42));
  float bd = length(max(abs(bk) - vec2(12.0, 8.6), 0.0));
  if (p.y < 0.1) ao *= 1.0 - 0.75 * exp(-bd / 1.8);
  float wd = p.z - SZ;
  if (p.y < 0.1) ao *= 1.0 - 0.5 * exp(-max(wd, 0.0) / 7.0);
  return ao;
}

vec3 oak(vec2 p, float foot, out float gloss, out vec2 bump) {
  float plank = floor((p.y + 61.0) / 15.5);
  float v = fract((p.y + 61.0) / 15.5);
  vec3 h = hash3i(ivec3(int(plank), 3, 8));
  vec2 g = vec2(p.x + h.x * 170.0, p.y * (h.y > 0.5 ? 1.0 : -1.0) + h.z * 60.0);
  vec4 w = n3(vec3(g.x * 0.0035, g.y * 0.021, h.x));
  float bow = (w.r - 0.5) * 9.0 + (n3(vec3(g.x * 0.011, g.y * 0.05, h.y)).a - 0.5) * 2.4;
  float ring = (g.y + bow) * (1.15 + 0.5 * h.z);
  float fr = fract(ring);
  float late = smoothstep(0.25, 0.92, fr) * (1.0 - smoothstep(0.92, 1.0, fr));
  float fade = smoothstep(0.55, 0.10, foot);
  late = mix(0.42, late, fade);
  float fine = n3(vec3(g.x * 0.018, g.y * 0.75, 0.3 + h.x)).r;
  float streak = n3(vec3(g.x * 0.006, g.y * 0.23, 0.6 + h.y)).a;
  float pore = 0.0;
  vec2 pc = vec2(g.x * 0.62 + 7.0 * hash3i(ivec3(int(floor(g.y * 19.0)), 4, int(plank))).x, g.y * 19.0);
  vec3 ph = hash3i(ivec3(ivec2(floor(pc)), int(plank)));
  vec2 pf = fract(pc) - vec2(0.5, 0.5);
  pore = step(0.60, ph.x) * smoothstep(0.5, 0.12 + 0.3 * ph.z, abs(pf.x)) * smoothstep(0.36, 0.08, abs(pf.y + (ph.y - 0.5) * 0.4)) * (1.0 - late * 0.8) * smoothstep(0.055, 0.018, foot);
  float ray = smoothstep(0.66, 0.80, n3(vec3(g.x * 0.055, g.y * 0.16, 0.12 + h.z)).b) * 0.4 * h.y;
  vec3 light = vec3(0.47, 0.285, 0.135), dark = vec3(0.225, 0.115, 0.047);
  vec3 c = mix(light, dark, late * 0.62 + (fine - 0.5) * 0.55 + (streak - 0.5) * 0.75);
  c *= 0.82 + 0.32 * h.z;
  c = mix(c, vec3(0.60, 0.40, 0.21), ray);
  c = mix(c, vec3(0.075, 0.036, 0.015), pore * 0.85);
  float seam = min(v, 1.0 - v) * 15.5;
  float s = smoothstep(max(0.055, foot), 0.02, seam);
  c *= 1.0 - 0.85 * s;
  gloss = clamp(0.75 - pore * 0.6 - s * 0.7 + (fine - 0.5) * 0.3, 0.05, 1.0);
  bump = vec2((fine - 0.5) * 0.008 + (w.g - 0.45) * 0.03, (late - 0.4) * 0.020 + (fine - 0.5) * 0.10 + pore * 0.05 + (0.5 - v) * s * 0.5);
  return c;
}

vec3 windowGloss(vec3 p, vec3 r, float rough) {
  if (r.z >= -1e-3) return vec3(0.0);
  float t = (WZ - p.z) / r.z;
  vec3 q = p + r * t;
  float w = 0.4 + rough * t;
  float a = bar(q.x, 0.5 * (OPEN.x + OPEN.y), 0.5 * (OPEN.y - OPEN.x), w) * bar(q.y, 0.5 * (STOP + OPEN.w), 0.5 * (OPEN.w - STOP), w);
  a *= 1.0 - 0.9 * bar(q.x, MX.x, 1.1, w) * clamp(1.6 / w, 0.0, 1.0);
  a *= 1.0 - 0.9 * bar(q.x, MX.y, 1.1, w) * clamp(1.6 / w, 0.0, 1.0);
  a *= 1.0 - 0.9 * bar(q.y, 50.0, 1.5, w) * clamp(1.6 / w, 0.0, 1.0);
  a *= 1.0 - 0.9 * bar(q.y, 77.0, 1.0, w) * clamp(1.6 / w, 0.0, 1.0);
  float slit = bar(q.x, uSlitX, uSlit, w * 0.6) * bar(q.y, 0.5 * (OPEN.z + STOP), 0.5 * (STOP - OPEN.z), w) * clamp(uSlit * 2.0 / w, 0.0, 1.0);
  return mix(uSkyLow, uSkyHigh, smoothstep(40.0, 110.0, q.y) * 0.8) * a + uSkyLow * 1.4 * slit;
}

vec3 caustic(vec2 p) {
  vec2 uv = (p - uMap.xy) / uMap.z;
  if (any(lessThan(uv, vec2(0.002))) || any(greaterThan(uv, vec2(0.998)))) return vec3(0.0);
  vec2 e = vec2(0.75 / float(textureSize(uCaustic, 0).x));
  vec3 c = texture(uCaustic, uv).rgb * 0.28;
  c += (texture(uCaustic, uv + e).rgb + texture(uCaustic, uv - e).rgb + texture(uCaustic, uv + vec2(e.x, -e.y)).rgb + texture(uCaustic, uv + vec2(-e.x, e.y)).rgb) * 0.11;
  vec2 e2 = e * 2.2;
  c += (texture(uCaustic, uv + vec2(e2.x, 0.0)).rgb + texture(uCaustic, uv - vec2(e2.x, 0.0)).rgb + texture(uCaustic, uv + vec2(0.0, e2.y)).rgb + texture(uCaustic, uv - vec2(0.0, e2.y)).rgb) * 0.07;
  return max(c, vec3(0.0)) * uCausticGain * uSunE;
}

vec3 surface(vec3 ro, vec3 rd, Hit h, bool detail) {
  vec3 p = ro + rd * h.t;
  vec3 n = h.n;
  float foot = h.t * uPix / max(0.12, abs(dot(n, rd)));
  if (h.id == -1) return skyView(rd);
  vec3 alb = vec3(0.5);
  float ks = 0.0, rough = 0.2;
  vec3 direct = vec3(0.0);
  vec3 spectral = vec3(0.0);
  float below;
  if (h.id == 1) {
    float gloss; vec2 bump;
    alb = oak(p.xz, foot, gloss, bump);
    n = normalize(vec3(bump.x, 1.0, bump.y));
    ks = 0.045 * gloss;
    rough = mix(0.16, 0.05, gloss);
    spectral = caustic(p.xz) * (1.0 + (n.x * 0.9 + n.z * 0.2) * 3.0);
  } else if (h.id == 2) {
    vec2 uv = (h.q.xz + NH) / (2.0 * NH);
    vec3 ink = texture(uPageTex, uv).rgb;
    float fib = n3(vec3(h.q.xz * 0.21, 0.2)).r - 0.5;
    float fib2 = n3(vec3(h.q.xz * vec2(0.9, 0.6), 0.7)).a - 0.5;
    alb = pow(ink, vec3(2.2)) * (0.96 + 0.10 * fib);
    float fd = smoothstep(0.12, 0.02, foot);
    n = normalize(n + vec3(fib * 0.030 + fib2 * 0.030 * fd, 0.0, fib2 * 0.030 * fd));
    ks = 0.012;
    rough = 0.4;
    spectral = caustic(p.xz) * clamp(1.0 + (n.x - h.n.x) * -6.0, 0.6, 1.5) + uAmb * PI * vec3(0.74, 0.62, 0.47);
  } else if (h.id == 3) {
    float leaf = 0.5 + 0.5 * sin(h.q.y * 150.0 + n3(vec3(h.q.xz * 0.05, h.q.y)).r * 8.0);
    alb = vec3(0.80, 0.72, 0.58) * mix(0.72, 1.0, mix(0.6, leaf, smoothstep(0.05, 0.01, foot)));
    spectral = fan(p, 1) * uSunE * max(dot(n, vec3(-0.995, 0.0, 0.05)), 0.0);
  } else if (h.id == 4) {
    alb = vec3(0.090, 0.034, 0.020);
    ks = 0.03;
    rough = 0.25;
    spectral = caustic(p.xz) * 0.8;
  } else if (h.id == 5) {
    float f1 = h.q.x;
    alb = f1 < 0.10 ? (f1 < 0.022 ? vec3(0.05) : vec3(0.62, 0.42, 0.24)) : f1 > 0.93 ? vec3(0.60, 0.46, 0.22) : vec3(0.33, 0.055, 0.030);
    ks = 0.05;
    rough = 0.08;
    vec3 ax = normalize(PB - PA);
    float hx = atan(dot(n, cross(ax, vec3(0.0, 1.0, 0.0))), n.y);
    float st = PI / 3.0;
    float hh = (floor(hx / st) + 0.5) * st;
    n = normalize(mix(n, cos(hh) * vec3(0.0, 1.0, 0.0) + sin(hh) * cross(ax, vec3(0.0, 1.0, 0.0)), 0.75));
    spectral = caustic(p.xz) * 0.5;
  } else if (h.id >= 6 && h.id <= 8) {
    alb = h.id == 6 ? vec3(0.055, 0.075, 0.095) : h.id == 7 ? vec3(0.20, 0.052, 0.032) : vec3(0.20, 0.15, 0.085);
    float edge = h.id == 6 ? 1.7 : h.id == 7 ? 1.5 : 1.1;
    if (abs(n.y) < 0.5 && abs(h.q.y) < edge - 0.28 && h.q.x > (h.id == 6 ? -11.5 : h.id == 7 ? -9.9 : -8.1)) alb = vec3(0.62, 0.52, 0.38) * (0.75 + 0.25 * sin(h.q.y * 60.0));
    ks = 0.03;
    rough = 0.25;
  } else if (h.id == 10) {
    float half1 = p.x < uSlitX ? 0.5 * (uSlitX - uSlit - OPEN.x + 3.0) : 0.5 * (OPEN.y + 3.0 - uSlitX - uSlit);
    float leafs = 2.0;
    float lx = fract((h.q.x + half1) / (2.0 * half1) * leafs);
    float wx = min(lx, 1.0 - lx) * 2.0 * half1 / leafs;
    float wy = min(p.y - OPEN.z, STOP - p.y);
    float panel = smoothstep(3.0, 3.25, wx) * smoothstep(4.0, 4.25, wy) * step(0.5, n.z);
    float v = fract(p.y / 2.9);
    alb = vec3(0.150, 0.135, 0.115) * (0.8 + 0.4 * n3(vec3(p.x * 0.12, p.y * 0.012, 0.4)).r);
    alb *= mix(1.0, 0.35 + 0.75 * smoothstep(0.0, 0.5, v), panel);
    alb *= 1.0 - 0.7 * smoothstep(0.35, 0.0, abs(wx - 3.0)) * step(0.5, n.z) - 0.6 * smoothstep(0.18, 0.0, wx) * step(0.5, n.z);
    spectral += (uSkyLow * (0.9 * smoothstep(0.86, 0.985, v) + 0.12 * smoothstep(0.45, 0.95, v)) * 9.0) * panel;
    ks = 0.025;
    rough = 0.3;
  } else if (h.id == 11) {
    alb = vec3(0.20, 0.185, 0.16) * (0.85 + 0.3 * n3(p * 0.06).r);
    ks = 0.03;
    rough = 0.2;
  } else if (h.id == 12) {
    float pl = n3(vec3(p.xy * 0.012, 0.3)).r * 0.6 + n3(vec3(p.xy * 0.06, 0.6)).a * 0.4;
    alb = vec3(0.30, 0.275, 0.235) * (0.75 + 0.5 * pl);
  } else if (h.id == 13) {
    alb = vec3(0.24, 0.215, 0.18);
    if (n.y > 0.5) alb = vec3(0.10, 0.055, 0.028);
  }
  float s = panes(p + n * 0.02, below);
  float nl = max(dot(n, uSun), 0.0);
  float sh = prismShadow(p);
  direct = uSunE * s * sh * nl;
  float ao = contact(p, h.n);
  vec3 amb = (skyFill(p, n) + uAmb * (0.7 + 0.3 * n.y)) * ao;
  vec3 col = alb / PI * (direct + spectral + amb * PI);
  if (ks > 0.0) {
    vec3 r = reflect(rd, n);
    float F = ks + (1.0 - ks) * pow(1.0 - max(dot(n, -rd), 0.0), 5.0) * (1.0 - rough) * 0.75;
    col += F * (windowGloss(p, r, rough) + uAmb * 0.6) * mix(0.5, 1.0, ao);
    vec3 hv = normalize(uSun - rd);
    float a2 = rough * rough * 0.5 + 0.0006;
    float nh = max(dot(n, hv), 0.0);
    float D = a2 / (PI * pow(nh * nh * (a2 - 1.0) + 1.0, 2.0));
    col += uSunE * s * sh * nl * D * F * 0.25 / max(0.15, dot(n, -rd) + nl);
  }
  return col;
}

vec3 radiance(vec3 ro, vec3 rd) {
  Hit h = hitRoom(ro, rd);
  return surface(ro, rd, h, false);
}

vec3 faceDust(vec3 p, vec3 n) {
  float d = n3(vec3(p.x + p.z, p.y, p.x - p.z) * 0.6).b;
  float g = smoothstep(0.62, 0.9, n3(p * 1.7).r) * 0.7 + 0.12 * d;
  vec3 e = uSunE * shaft(p) * max(dot(n, uSun), 0.0);
  return e * g * 0.010;
}

vec3 rounded(vec3 p, vec3 rd, vec3 n) {
  vec3 m = vec3(0.0);
  for (int i = 0; i < 11; i++) {
    vec4 q = uPlanes[i];
    m += q.xyz * exp(-abs(q.w - dot(q.xyz, p)) / 0.045);
  }
  m = normalize(m);
  return dot(m, rd) < -0.04 ? m : n;
}

vec3 glass(vec3 ro, vec3 rd, float t, vec3 face) {
  vec3 p = ro + rd * t;
  vec3 n = rounded(p, rd, face);
  float ci = -dot(rd, n);
  float R0 = fresnelR(ci, 1.0, index(560.0));
  vec3 col = R0 * radiance(p + n * 1e-3, reflect(rd, n));
  col += faceDust(p, face);
  float rim = 1.0 - smoothstep(0.90, 0.999, dot(n, face));
  vec3 hv = normalize(uSun - rd);
  col += uSunE * shaft(p) * (rim * 0.05 + 0.5 * pow(max(dot(n, hv), 0.0), 90.0)) * (0.05 + R0);
  col += rim * R0 * uSkyLow * 0.8;
  int L = int(uLambdas);
  float jitter = fract(uSeed * 0.61803398875);
  for (int i = 0; i < L; i++) {
    float nm = 400.0 + 290.0 * (float(i) + jitter) / float(L);
    float ni = index(nm);
    vec3 weight = rgbOf(nm) * 290.0 / 360.0;
    vec3 q = p;
    vec3 d = refract(rd, n, 1.0 / ni);
    float w = 1.0 - R0;
    vec3 sum = vec3(0.0);
    for (int b = 0; b < 5; b++) {
      float tt; vec3 nn;
      if (!convex(q, d, true, tt, nn)) break;
      q += d * tt;
      if (nn.y < -0.5) {
        vec3 a = oak(q.xz, 0.05, R0, R0 > 2.0 ? sumDummy() : gBump) * 0.0;
        sum += w * a;
        break;
      }
      float c = dot(d, nn);
      float R = fresnelR(c, ni, 1.0);
      if (R < 0.995) sum += w * (1.0 - R) * radiance(q + nn * 1e-3, refract(d, -nn, ni));
      w *= R;
      if (w < 0.03) break;
      d = reflect(d, nn);
      q -= nn * 1e-4;
    }
    col += weight * sum;
  }
  return max(col, vec3(0.0));
}

void main() {
  vec3 rd = rayDir();
  vec3 ro = uCam;
  if (uLens.x > 0.0) {
    float a = TAU * dither();
    float r = sqrt(fract(ign(floor(gl_FragCoord.yx) + 17.0) + uSeed * 0.75487766)) * uLens.x;
    vec3 fp = ro + rd * (uFocus / dot(rd, uF));
    ro += (uR * cos(a) + uU * sin(a)) * r;
    rd = normalize(fp - ro);
  }
  Hit h = hitRoom(ro, rd);
  float t; vec3 n;
  bool prism = convex(ro, rd, false, t, n) && t < h.t;
  vec3 col;
  float alpha = 0.0;
  float far = h.t;
  if (prism) { col = glass(ro, rd, t, n); far = t; }
  else if (h.id == -1) {
    float R = 0.03 + 0.6 * pow(1.0 - abs(rd.z), 5.0);
    col = uAmb * R;
    alpha = 1.0 - R;
  } else col = surface(ro, rd, h, true);

  if (uDust > 0.0) {
    float dn = dither();
    float cs = dot(rd, uSun);
    float ph = 0.72 * hg(cs, 0.72) + 0.28 * hg(cs, 0.0);
    float zEnd = rd.z < 0.0 ? min(far, (WZ - ro.z) / rd.z) : far;
    float tMax = min(max(zEnd, 0.0), 230.0);
    int N = int(uVol);
    vec3 vol = vec3(0.0);
    float dt = tMax / float(N);
    for (int i = 0; i < N; i++) {
      vec3 p = ro + rd * (float(i) + dn) * dt;
      if (p.y < 0.0 || p.z < WZ) continue;
      float haze = 0.55 + 0.9 * n3(p * 0.011 + vec3(uTime * 0.0025, -uTime * 0.0012, 0.0)).r;
      float below;
      float v = panes(p, below);
      if (p.z > SZ) v *= 1.0 - below;
      vol += uSunE * v * haze * dt;
    }
    vec2 rp = ro.xz - uBeam.xy;
    float w0 = dot(rp, uBeamDir.zw), wd = dot(rd.xz, uBeamDir.zw);
    float hw = uSlit * abs(uBeamDir.z);
    if (abs(wd) > 1e-5) {
      float a = (-hw - w0) / wd, b = (hw - w0) / wd;
      float lo = max(min(a, b), 0.0), hi = min(max(a, b), tMax);
      if (hi > lo) {
        vec3 acc = vec3(0.0);
        for (int i = 0; i < 4; i++) {
          vec3 p = ro + rd * mix(lo, hi, (float(i) + dn) / 4.0);
          if (p.z < SZ || p.y < 0.0) continue;
          vec2 q = p.xy + uSun.xy / uSun.z * (SZ - p.z);
          float v = (1.0 - smoothstep(STOP - 0.4, STOP + 0.4, q.y)) * smoothstep(OPEN.z - 0.2, OPEN.z + 0.2, q.y);
          float haze = 0.35 + 1.3 * n3(p * 0.030 + vec3(uTime * 0.006, -uTime * 0.003, 0.0)).r;
          acc += v * haze * prismShadow(p) * mix(7.0, 2.0, smoothstep(8.0, 40.0, p.y));
        }
        vol += uSunE * acc * uSlitGain * (hi - lo) * 0.25;
      }
    }
    vol *= ph;
    if (rd.y < -0.01 || ro.y < PH) {
      float a = rd.y < 0.0 ? max(0.0, (PH - ro.y) / rd.y) : 0.0;
      float b = min(far, rd.y < 0.0 ? -ro.y / rd.y : tMax);
      if (b > a) {
        int M = max(4, N / 2);
        float ds = (b - a) / float(M);
        vec3 vf = vec3(0.0);
        for (int i = 0; i < M; i++) {
          vec3 p = ro + rd * (a + (float(i) + dn) * ds);
          if (p.x < 0.0) continue;
          vf += fan(p, int(uStride)) * ds;
        }
        vol += uSunE * vf * (0.72 * hg(rd.x, 0.45) + 0.28 / (4.0 * PI)) * 2.4;
      }
    }
    col += max(vol, vec3(0.0)) * uDust;
    alpha *= exp(-tMax * uDust * 2.0);
  }
  o = vec4(col, alpha);
}`.replace(/        vec3 a = oak\(q\.xz[^\n]*\n        sum \+= w \* a;\n/, `        float gl0; vec2 bp;
        sum += w * oak(q.xz, 0.05, gl0, bp) / PI * (caustic(q.xz) + uAmb * 0.8);
`);

const MOTE_VERT = `
precision highp int;
precision highp sampler2D;
in vec3 position;
in vec4 seed;
#define PI 3.14159265358979
#define TAU 6.28318530717959
${COMMON}
${LIGHT}
uniform mat4 uViewProj;
uniform vec3 uCam;
uniform vec3 uF;
uniform vec2 uJit;
uniform float uTime;
uniform float uFocus;
uniform float uPxPerRad;
uniform float uAperture;
uniform float uMote;
out vec3 vC;
out float vSoft;
float hgv(float c, float g) { float g2 = g * g; return (1.0 - g2) / (4.0 * PI * pow(max(1e-4, 1.0 + g2 - 2.0 * g * c), 1.5)); }
void main() {
  vec3 p = position;
  float t = uTime;
  p += vec3(sin(t * 0.21 * seed.x + seed.y * TAU) * 1.6 + sin(t * 0.53 + seed.z * TAU) * 0.5, sin(t * 0.17 * seed.z + seed.x * TAU) * 1.3, cos(t * 0.19 * seed.y + seed.w * TAU) * 1.5);
  p.y += -0.18 * (t - 85.0) * (0.4 + seed.w);
  p.y = mod(p.y, 74.0) + 0.4;
  vec3 d = p - uCam;
  float z = dot(d, uF);
  gl_Position = uViewProj * vec4(d, 1.0);
  gl_Position.xy += uJit * gl_Position.w;
  vC = vec3(0.0);
  gl_PointSize = 1.0;
  vSoft = 0.0;
  if (z < 1.5 || p.z < WZ + 2.0) { gl_Position = vec4(9.0, 9.0, 0.0, 1.0); return; }
  float cs = dot(normalize(d), uSun);
  vec3 L = uSunE * shaft(p) * prismShadow(p) * (0.72 * hgv(cs, 0.72) + 0.28 * hgv(cs, 0.0));
  if (p.y < PH && p.x > 0.0) L += uSunE * max(fan(p, 1), vec3(0.0)) * 0.30;
  float coc = uAperture * abs(z - uFocus) / (z * uFocus) * uPxPerRad;
  float r = 0.012 * (0.5 + seed.w) / z * uPxPerRad;
  float size = max(1.0, 0.7 + r + coc);
  float tw = 0.45 + 0.55 * sin(t * (1.0 + 3.0 * seed.x) + seed.y * 40.0);
  gl_PointSize = min(size * 2.6, 44.0);
  vSoft = clamp(1.2 / size, 0.02, 1.0);
  float area = 0.012 * 0.012 * (0.5 + seed.w) / (z * z) * uPxPerRad * uPxPerRad;
  vC = L * uMote * tw * area / (size * size) / (1.0 + pow(size / 7.0, 2.0));
}`;

const MOTE_FRAG = `
in vec3 vC;
in float vSoft;
out vec4 o;
void main() {
  float r = length(gl_PointCoord * 2.0 - 1.0);
  float a = exp(-r * r * 3.6) * smoothstep(1.0, 0.8, r) * 1.7;
  o = vec4(vC * a, 1.0);
}`;

export class RoomWorld {
  constructor(shared, screen, sun) {
    this.screen = screen;
    const { texture } = drawNotebook(sun.az, sun.el);
    this.page = texture;
    const list = spectralSamples(360);
    const white = whiteFromSamples(list);
    const mean = list.reduce((s, q) => s + q.xyz[1], 0) / list.length;
    const spectrum = new Float32Array(360 * 4);
    list.forEach((q, i) => xyzToLinearSrgb(q.xyz).forEach((v, k) => { spectrum[i * 4 + k] = v / mean / white[k]; }));
    const st = new T.DataTexture(spectrum, 360, 1, T.RGBAFormat, T.FloatType);
    st.minFilter = T.LinearFilter;
    st.magFilter = T.LinearFilter;
    st.needsUpdate = true;
    const common = {
      uPlanes: { value: Array.from({ length: 13 }, () => new T.Vector4()) }, uSell: { value: [new T.Vector3(), new T.Vector3()] }, uSun: { value: new T.Vector3() },
      uSlitX: { value: 0 }, uSlit: { value: SLIT }, uSpectrum: { value: st },
    };
    const light = {
      uSunE: { value: new T.Vector3() }, uSkyLow: { value: new T.Vector3() }, uSkyHigh: { value: new T.Vector3() }, uAmb: { value: new T.Vector3() },
      uFanA: { value: Array.from({ length: FAN }, () => new T.Vector4()) }, uFanB: { value: Array.from({ length: FAN }, () => new T.Vector4()) },
      uBeam: { value: new T.Vector4() }, uBeamDir: { value: new T.Vector4() }, uTanEl: { value: 0.1 }, uCaustic: { value: null }, uMap: { value: new T.Vector4(CAUSTIC.x, CAUSTIC.z, CAUSTIC.size, 0) },
      uCausticGain: { value: 1 }, uSlitGain: { value: 1 }, uPageTex: { value: this.page },
    };
    this.uniforms = {
      ...shared, ...common, ...light, uCam: { value: new T.Vector3() }, uLens: { value: new T.Vector2() }, uFocus: { value: 50 }, uLambdas: { value: 6 }, uVol: { value: 16 }, uDust: { value: 0 }, uStride: { value: 2 },
    };
    this.material = pass(FRAG, this.uniforms, { blend: 'over' });

    this.size = 0;
    this.photonUniforms = { ...common, uMap: light.uMap, uBatch: { value: 0 }, uPower: { value: 1 }, uSpan: { value: new T.Vector2(6.6, 14.6) } };
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(new Uint8Array(BATCH), 1));
    g.boundingSphere = new T.Sphere(new T.Vector3(), 1e9);
    const points = new T.Points(g, pass(PHOTON_FRAG, this.photonUniforms, { blend: 'add', vertex: PHOTON_VERT }));
    points.frustumCulled = false;
    this.photonScene = new T.Scene();
    this.photonScene.add(points);
    this.key = '';
    this.batches = 0;

    const n = 5200;
    const pos = new Float32Array(n * 3);
    const seed = new Float32Array(n * 4);
    let a = 77;
    const r = () => { a = (Math.imul(a, 1664525) + 1013904223) >>> 0; return a / 4294967296; };
    for (let i = 0; i < n; i++) {
      const lane = i % 3;
      const z = -60 + 118 * r();
      const x = lane === 0 ? -24.5 + (z + 57) * 0.404 + (r() - 0.5) * 3.2 : -75 + 150 * r();
      pos.set([x, 74 * r(), z], i * 3);
      seed.set([r(), r(), r(), r()], i * 4);
    }
    const mg = new T.BufferGeometry();
    mg.setAttribute('position', new T.BufferAttribute(pos, 3));
    mg.setAttribute('seed', new T.BufferAttribute(seed, 4));
    this.moteUniforms = {
      ...common, ...light, uViewProj: { value: new T.Matrix4() }, uCam: this.uniforms.uCam, uF: shared.uF, uJit: shared.uJit, uTime: shared.uTime, uFocus: this.uniforms.uFocus,
      uPxPerRad: { value: 1000 }, uAperture: { value: 0 }, uMote: { value: 1 },
    };
    const motes = new T.Points(mg, pass(MOTE_FRAG, this.moteUniforms, { blend: 'add', vertex: MOTE_VERT }));
    motes.frustumCulled = false;
    this.motes = new T.Scene();
    this.motes.add(motes);
  }

  photons(b, wanted, perFrame, size) {
    const u = this.photonUniforms;
    if (this.size !== size) {
      this.map?.dispose();
      this.map = target(size, size, { type: T.FloatType });
      this.size = size;
      this.key = '';
    }
    if (this.key !== b.key) {
      this.key = b.key;
      this.batches = 0;
      this.screen.renderer.setRenderTarget(this.map);
      this.screen.renderer.setClearColor(0x000000, 0);
      this.screen.renderer.clear();
    }
    const todo = Math.min(perFrame, wanted - this.batches);
    for (let i = 0; i < todo; i++) {
      u.uBatch.value = this.batches;
      this.screen.renderer.setRenderTarget(this.map);
      this.screen.renderer.render(this.photonScene, this.screen.camera);
      this.batches += 1;
    }
    this.uniforms.uCaustic.value = this.map.texture;
  }

  update(s, quality, film) {
    const u = this.uniforms;
    const b = s.bench;
    b.prism.planes.forEach((p, i) => u.uPlanes.value[i].set(p.n[0], p.n[1], p.n[2], p.d));
    const g = GLASS[b.glass];
    u.uSell.value[0].fromArray(g.B);
    u.uSell.value[1].fromArray(g.C);
    u.uSun.value.fromArray(b.sun);
    u.uSlitX.value = b.slitX;
    u.uSunE.value.fromArray(s.sunE);
    u.uSkyLow.value.fromArray(s.skyLow);
    u.uSkyHigh.value.fromArray(s.skyHigh);
    u.uAmb.value.fromArray(s.ambient);
    b.fan.forEach((q, i) => {
      u.uFanA.value[i].set(q.e[0], q.e[1], q.d[0], q.d[1]);
      u.uFanB.value[i].set(...q.rgb.map((v) => v * q.lit * s.spectrum), q.half);
    });
    u.uBeam.value.set(b.through[0], b.through[1], b.silhouette[0], b.silhouette[1]);
    u.uBeamDir.value.set(b.flat[0], b.flat[1], b.perp[0], b.perp[1]);
    u.uTanEl.value = b.tanEl;
    u.uCam.value.fromArray(s.cam);
    u.uFocus.value = s.focus;
    u.uLens.value.set(quality.dof ? s.aperture : 0, 0);
    u.uLambdas.value = quality.room;
    u.uVol.value = quality.roomVol;
    u.uStride.value = quality.fan;
    u.uDust.value = s.dust;
    this.moteUniforms.uAperture.value = s.aperture;
    this.moteUniforms.uMote.value = s.motes;
    this.photonUniforms.uSpan.value.set(56 * b.tanEl - 0.4, PRISM.height + 10 * b.tanEl + 0.8);
    u.uSlitGain.value = s.beam;
    this.photons(b, quality.photons, film ? quality.photons : 1, quality.causticMap);
    const emitted = Math.max(1, this.batches) * BATCH;
    const area = 2 * SLIT * this.photonUniforms.uSpan.value.y * Math.abs(b.dir[2]);
    const texel = (CAUSTIC.size / this.size) ** 2;
    this.photonUniforms.uPower.value = 1;
    u.uCausticGain.value = s.spectrum * area / emitted / texel;
  }
}
