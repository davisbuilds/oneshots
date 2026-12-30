import { CAMERA, HASH, NOISE } from '../gl/common.js';
import { pass, target } from '../gl/passes.js';
import { mulberry32 } from '../physics/constants.js';
import { tailGrid } from '../physics/comet.js';

const T = globalThis.THREE;
export const TAIL_LENGTH = 1000;
const TAIL_METERS = 5.6e10;
const GRID_B = 40;
const GRID_A = 64;
const MAP_W = 768;
const MAP_H = 384;
const PHI0 = -0.10;
const PHI1 = 1.15;

const SPLAT_VERT = `
precision highp sampler2D;
in vec3 position;
uniform sampler2D uGrid;
uniform float uBetaMax;
uniform float uBetaMin;
uniform float uTail;
out float vW;
void main() {
  float b = position.x, a = position.y;
  float lb = log(uBetaMin / 0.02) / log(1.6 / 0.02);
  float hb = log(max(uBetaMax, uBetaMin * 1.05) / 0.02) / log(1.6 / 0.02);
  float u = mix(lb, hb, 1.0 - pow(1.0 - b, 1.35) * 0.98);
  vec2 g = vec2(u * ${(GRID_B - 1).toFixed(1)}, a * ${(GRID_A - 1).toFixed(1)});
  ivec2 i = min(ivec2(g), ivec2(${GRID_B - 2}, ${GRID_A - 2}));
  vec2 f = g - vec2(i);
  vec2 p = mix(mix(texelFetch(uGrid, i, 0).xy, texelFetch(uGrid, i + ivec2(1, 0), 0).xy, f.x),
    mix(texelFetch(uGrid, i + ivec2(0, 1), 0).xy, texelFetch(uGrid, i + ivec2(1, 1), 0).xy, f.x), f.y);
  float r = length(p) / uTail;
  float phi = atan(p.y, p.x) + (position.z - 0.5) * 0.050;
  vec2 q = vec2(sqrt(r), (phi - ${PHI0.toFixed(3)}) / ${(PHI1 - PHI0).toFixed(3)});
  gl_Position = vec4(q * 2.0 - 1.0, 0.0, 1.0);
  gl_PointSize = 5.0;
  float outburst = 0.72 + 0.5 * sin(a * 46.0) * sin(a * 19.0 + 1.0) + 0.35 * sin(a * 83.0 + 2.0);
  vW = max(0.05, outburst) * (1.0 - smoothstep(0.80, 1.0, a));
}`;

const SPLAT_FRAG = `
in float vW;
out vec4 o;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  o = vec4(vec3(vW * exp(-dot(q, q) * 2.2)), 1.0);
}`;

const FRAG = `
${CAMERA}
${HASH}
${NOISE}
out vec4 o;
uniform vec3 uCam;
uniform vec3 uSunDir;
uniform vec3 uTrailDir;
uniform vec3 uIon;
uniform float uSteps;
uniform sampler2D uDustMap;
uniform float uDustNorm;
uniform float uTail;
uniform float uGain;
uniform float uTails;
uniform float uVeil;
uniform float uSpin;
uniform float uJets;
uniform float uFlashAt;

mat3 spin() {
  float a = uSpin;
  float c = cos(a), s = sin(a);
  return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c) * mat3(0.92, 0.39, 0.0, -0.39, 0.92, 0.0, 0.0, 0.0, 1.0);
}
float smin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}
float bulk(vec3 p) {
  vec3 q = p + (n3(p * 0.21 + 0.3).xyz - 0.5) * 0.34;
  float a = (length((q - vec3(-0.48, -0.06, 0.0)) / vec3(0.98, 0.70, 0.80)) - 1.0) * 0.72;
  float b = (length((q - vec3(0.74, 0.22, 0.10)) / vec3(0.62, 0.54, 0.56)) - 1.0) * 0.54;
  return smin(a, b, 0.16);
}
float nucleus(vec3 p, float detail) {
  float d = bulk(p);
  if (d > 0.45) return d;
  vec4 a = n3(p * 0.42 + 0.17);
  vec4 b = n3(p * 1.15 + a.xyz * 0.12);
  float crag = abs(a.a - 0.5) * 2.0;
  float pits = smoothstep(0.62, 0.86, n3(p * 0.36 + 0.61).b);
  d += (crag - 0.32) * 0.20 + (b.r - 0.5) * 0.13 + pits * 0.10;
  if (detail > 0.5) {
    vec4 c = n3(p * 3.4 + b.xyz * 0.2);
    d += (abs(c.r - 0.5) - 0.12) * 0.036 + (c.b - 0.5) * 0.012;
  }
  if (detail > 1.5) {
    vec4 e = n3(p * 11.0);
    d += (e.a - 0.5) * 0.007;
  }
  return d * 0.72;
}

float dustDensity(vec3 p) {
  float x = -dot(p, uSunDir);
  float y = dot(p, uTrailDir);
  vec3 nrm = cross(uSunDir, uTrailDir);
  float z = dot(p, nrm);
  float r = length(vec2(x, y));
  float phi = atan(y, x);
  float v = (phi - ${PHI0.toFixed(3)}) / ${(PHI1 - PHI0).toFixed(3)};
  float u = sqrt(r / uTail);
  if (v <= 0.0 || v >= 1.0 || u >= 1.0) return 0.0;
  float thick = 0.6 + r * 0.075;
  float g = exp(-z * z / (thick * thick)) / thick;
  if (g < 1e-7) return 0.0;
  float m = texture(uDustMap, vec2(u, v)).r * uDustNorm;
  float edge = smoothstep(0.0, 0.03, v) * smoothstep(1.0, 0.9, v) * smoothstep(1.0, 0.70, u);
  float stria = n3(vec3(u * 3.1 + v * 0.9, v * 0.55, 0.37)).r * 0.6 + n3(vec3(u * 9.0 + v * 3.0, v * 1.3, 0.71)).a * 0.4;
  float fine = n3(vec3(u * 1.7 + 0.2, v * 5.5 + u * 1.4, 0.53)).a * 0.6 + n3(vec3(u * 3.9, v * 13.0 + u * 2.6, 0.19)).r * 0.4;
  float close = 1.0 - smoothstep(60.0, 320.0, r);
  m *= (0.45 + 1.1 * smoothstep(0.30, 0.72, stria)) * mix(1.0, 0.35 + 1.5 * smoothstep(0.38, 0.62, fine), 0.35 + 0.65 * close);
  float near = smoothstep(1.0, 26.0, r);
  return m * edge * g * near * (0.07 + 0.93 * smoothstep(5.0, 110.0, r)) / (2.0 * u * max(r, 4.0));
}

float threads(float c, float along, float seed) {
  c += (n3(vec3(c * 0.31, along, seed)).r - 0.5) * 0.30;
  float wide = 1.0 - abs(n3(vec3(c * 0.83, along * 0.8, seed + 0.31)).r - 0.5) * 6.0;
  float slim = 1.0 - abs(n3(vec3(c * 2.30, along * 1.4, seed + 0.57)).r - 0.5) * 6.0;
  float body = n3(vec3(c * 0.47, along * 0.5, seed + 0.73)).r;
  return (0.20 + 0.9 * smoothstep(0.34, 0.66, body)) * (0.55 + 1.5 * pow(max(wide, 0.0), 3.0) + 1.1 * pow(max(slim, 0.0), 3.0));
}

void main() {
  vec3 rd = rayDir();
  vec3 ro = uCam;
  float dist = length(ro);
  float dn = dither();
  vec3 col = vec3(0.0);
  float tr = 1.0;
  float tc = -dot(ro, rd);
  vec3 cp = ro + rd * tc;
  float b = length(cp);
  float mu = dot(rd, uSunDir);
  float tHit = 1e9;

  if (dist < 260.0 && b < 2.2 && tc > -2.2) {
    mat3 M = spin();
    vec3 o2 = ro * M, d2 = rd * M, s2 = uSunDir * M;
    float half_ = sqrt(max(0.0, 2.1 * 2.1 - b * b));
    float t = max(0.0, tc - half_);
    float tEnd = tc + half_;
    float px = uPix;
    for (int i = 0; i < 90; i++) {
      float d = nucleus(o2 + d2 * t, 1.0);
      if (d < px * t * 0.5 + 0.0004) { tHit = t; break; }
      t += d;
      if (t > tEnd) break;
    }
    if (tHit < 1e8) {
      vec3 p = o2 + d2 * tHit;
      float e = max(0.0045, px * tHit * 1.3);
      float lod = px * tHit < 0.02 ? 2.0 : 1.0;
      vec2 k = vec2(1.0, -1.0);
      vec3 n = normalize(k.xyy * nucleus(p + k.xyy * e, lod) + k.yyx * nucleus(p + k.yyx * e, lod) + k.yxy * nucleus(p + k.yxy * e, lod) + k.xxx * nucleus(p + k.xxx * e, lod));
      float nl = dot(n, s2);
      float sh = 1.0;
      if (nl > 0.0) {
        float q = 0.012;
        for (int i = 0; i < 26; i++) {
          float h = nucleus(p + n * 0.006 + s2 * q, 1.0);
          sh = min(sh, 7.0 * h / q);
          q += clamp(h, 0.012, 0.16);
          if (sh < 0.005 || q > 2.4) break;
        }
        sh = clamp(sh, 0.0, 1.0);
      }
      float nv = max(0.02, -dot(n, d2));
      vec4 tx = n3(p * 1.9);
      vec4 tx2 = n3(p * 8.0);
      float ice = smoothstep(0.66, 0.80, tx.r * 0.6 + tx2.a * 0.4);
      vec3 alb = mix(vec3(0.070, 0.058, 0.048), vec3(0.030, 0.027, 0.026), smoothstep(0.3, 0.7, tx.a)) * (0.7 + 0.6 * tx2.r);
      alb = mix(alb, vec3(0.42, 0.50, 0.58), ice * 0.55);
      float ls = max(nl, 0.0) / (max(nl, 0.0) + nv + 0.05);
      float occ = clamp(nucleus(p + n * 0.12, 1.0) / 0.086, 0.15, 1.0) * clamp(nucleus(p + n * 0.4, 1.0) / 0.29, 0.2, 1.0);
      vec3 sun = vec3(1.0, 0.94, 0.84) * 64.0 * ls * sh;
      vec3 sky = (vec3(0.20, 0.30, 0.34) + vec3(0.5, 0.40, 0.26) * (0.5 - 0.5 * dot(n, s2))) * 0.75 * occ;
      vec3 rim = vec3(0.6, 0.75, 0.8) * pow(1.0 - nv, 4.0) * 0.02;
      col += alb * (sun + sky) + rim * occ;
      tr = 0.0;
    }
  }

  float hgF = hg(mu, 0.72) * 4.0 * PI;
  float hgB = 0.55 + 0.45 * min(hgF, 9.0) * 0.4;
  float bb = max(b, 0.02);
  float s0 = tHit < 1e8 ? tHit - tc : 1e6;
  float inv = (atan(s0 / bb) + atan(tc / bb)) / bb;
  float asym = 1.0 + 0.25 * dot(normalize(cp + 1e-5), uSunDir);
  float reach = max(b, uPix * max(tc, 0.0) * 1.2);
  float column = (atan(s0 / reach) + atan(tc / reach)) / reach;
  float coma = column * exp(-reach / 34.0);
  vec3 comaCol = vec3(0.30, 0.88, 0.84) * 0.017 * coma * exp(-reach / 15.0) + vec3(1.0, 0.80, 0.54) * 0.014 * coma * hgB * asym;
  comaCol += vec3(0.75, 0.95, 1.0) * 0.012 * column * exp(-reach / 5.0);
  float inFront = 1.0;
  col += comaCol * inFront;

  if (uTails > 0.0) {
    vec3 axis = uIon;
    float ad = dot(axis, rd);
    float ao = dot(axis, ro);
    float den = 1.0 - ad * ad;
    float tI = den > 1e-4 ? (ad * ao - dot(rd, ro)) / den : tc;
    tI = clamp(tI, 0.0, 6000.0);
    float xI = ao + ad * tI;
    vec3 ex = normalize(cross(axis, vec3(0.2, 1.0, 0.1)));
    vec3 ey = cross(axis, ex);
    float acc = 0.0;
    float wide = 1.4 + 0.050 * max(xI, 0.0);
    float span = wide * 2.6 / sqrt(max(den, 0.02));
    const int KI = 18;
    for (int i = 0; i < KI; i++) {
      float t = tI + (float(i) + dn - 0.5 * float(KI)) / (0.5 * float(KI)) * span;
      if (t < 0.0 || t > tHit) continue;
      vec3 p = ro + rd * t;
      float x = dot(p, axis);
      if (x < -1.5) continue;
      vec2 q = vec2(dot(p, ex), dot(p, ey));
      float w = 1.3 + 0.046 * max(x, 0.0);
      q += (n3(vec3(x * 0.0021 - uTime * 0.010, 0.3, 0.7)).ra - 0.5) * w * 0.9 * smoothstep(20.0, 260.0, x);
      float rr = dot(q, q) / (w * w);
      if (rr > 7.0) continue;
      vec2 cq = q / w;
      float strands = n3(vec3(cq * 0.36, x * 0.0014 - uTime * 0.016)).r * 0.55 + n3(vec3(cq * 1.05, x * 0.0038 - uTime * 0.034 + 0.4)).a * 0.45;
      float thin = 1.0 - abs(n3(vec3(cq * 2.7, x * 0.0052 - uTime * 0.040 + 0.2)).r - 0.5) * 9.0;
      float ray_ = pow(smoothstep(0.42, 0.72, strands), 1.6) + 0.85 * pow(max(thin, 0.0), 2.0) * smoothstep(0.36, 0.60, strands);
      float knots = 0.7 + 0.6 * n3(vec3(0.2, 0.5, x * 0.006 - uTime * 0.045)).r;
      acc += exp(-rr * 1.5) * (0.10 + 1.7 * ray_) * knots / (w * (1.0 + 0.010 * max(x, 0.0))) * (0.30 * smoothstep(-1.0, 3.0, x) + 0.70 * smoothstep(2.0, 40.0, x)) * (1.0 - smoothstep(uTail * 0.7, uTail * 1.4, x)) * exp(-max(x, 0.0) / (uTail * 0.75));
    }
    float dtI = 2.0 * span / float(KI);
    float across = dot(ro, cross(axis, rd)) / sqrt(max(den, 1e-4)) / (1.3 + 0.046 * max(xI, 0.0));
    acc *= mix(1.0, threads(across, xI * 0.0016 - uTime * 0.013, 0.13) * (1.0 - 0.85 * smoothstep(0.9, 1.7, abs(across))), smoothstep(0.02, 0.2, den)) * (tHit < 1e8 ? 0.25 : 1.0);
    col += vec3(0.10, 0.70, 1.0) * acc * dtI * 0.34 * uTails * uVeil;

    vec3 nrm = cross(uSunDir, uTrailDir);
    float zo = dot(ro, nrm), zd = dot(rd, nrm);
    float sum = 0.0;
    if (dist < 48.0) {
      const int KN = 30;
      float reach = min(tHit, 620.0);
      for (int i = 0; i < KN; i++) {
        float x0 = float(i) / float(KN), x1 = float(i + 1) / float(KN);
        float ta = reach * x0 * x0, tb = reach * x1 * x1;
        sum += dustDensity(ro + rd * mix(ta, tb, dn)) * (tb - ta);
      }
    } else {
      float tp = abs(zd) > 1e-4 ? -zo / zd : 0.0;
      float rp = tp > 0.0 ? length(ro + rd * tp) : dist;
      float slab = (1.2 + 0.18 * min(rp, uTail)) / max(abs(zd), 0.05);
      float ta = max(0.0, tp - slab), tb = min(tHit, max(tp + slab, 0.0));
      if (tp <= 0.0) { ta = 0.0; tb = min(tHit, dist + slab); }
      const int KD = 22;
      float dt = (tb - ta) / float(KD);
      if (dt > 0.0) for (int i = 0; i < KD; i++) sum += dustDensity(ro + rd * (ta + (float(i) + dn) * dt)) * dt;
    }
    vec3 away = normalize(-uSunDir + rd * dot(uSunDir, rd));
    float turn = atan(dot(cp, cross(rd, away)), dot(cp, away));
    float streams = threads(turn * 2.6, log(1.0 + b) * 0.11 - uTime * 0.006, 0.41);
    sum *= mix(1.0, 0.22 + 1.45 * streams, (1.0 - smoothstep(60.0, 260.0, dist)) * smoothstep(0.4, 3.0, b) * smoothstep(0.12, 0.6, 1.0 - dot(uSunDir, rd) * dot(uSunDir, rd)));
    float lum = 1.0 - exp(-sum * hgB * uTails * uVeil * 1.15);
    col += mix(vec3(1.0, 0.58, 0.22), vec3(1.0, 0.76, 0.46), smoothstep(0.05, 0.9, lum)) * lum * 1.45;
  }

  if (uJets > 0.0 && dist < 120.0 && b < 9.0) {
    mat3 M = spin();
    vec3 v0 = M * normalize(vec3(0.35, 0.80, 0.30));
    float r0 = 9.0;
    float hh = sqrt(r0 * r0 - b * b);
    float ta = max(0.0, tc - hh), tb = min(tHit, tc + hh);
    int steps = int(uSteps);
    if (tb > ta) {
      float dt = (tb - ta) / float(steps);
      vec3 acc = vec3(0.0);
      vec3 vents[6];
      vents[0] = M * normalize(vec3(-0.30, 0.85, 0.40));
      vents[1] = M * normalize(vec3(0.55, 0.70, 0.45));
      vents[2] = M * normalize(vec3(-0.80, 0.30, 0.50));
      vents[3] = M * normalize(vec3(0.05, 0.10, 0.99));
      vents[4] = M * normalize(vec3(0.62, 0.05, -0.78));
      vents[5] = M * normalize(vec3(-0.35, 0.40, -0.85));
      for (int i = 0; i < steps; i++) {
        vec3 p = ro + rd * (ta + (float(i) + dn) * dt);
        float r = length(p);
        if (r > r0 || r < 0.45) continue;
        vec3 u = p / r;
        float shade = dot(p, uSunDir);
        float bs = length(p - uSunDir * shade);
        float lit = shade > 0.0 ? 1.0 : smoothstep(0.55, 1.05, bs);
        float dens = 0.0;
        for (int j = 0; j < 6; j++) {
          vec3 vd = normalize(vents[j] - uSunDir * 0.42 * smoothstep(1.0, 9.0, r));
          float act = smoothstep(-0.05, 0.75, dot(vents[j], uSunDir));
          if (act <= 0.0) continue;
          float c = dot(u, vd);
          if (c < 0.70) continue;
          float width = 0.0045 + 0.0035 * float(j % 3);
          float cone = exp(-(1.0 - c) / width);
          dens += act * cone;
        }
        vec4 nz = n3(vec3(u * 1.25 + r * 0.02) - vec3(0.0, uTime * 0.01, 0.0));
        float fil = n3(u * 3.4 + vec3(r * 0.05 - uTime * 0.10)).a;
        float shell = 0.034 * smoothstep(0.35, 0.75, nz.r);
        dens = (dens * (0.30 + 1.7 * smoothstep(0.35, 0.75, fil)) + shell) / (r * r + 0.12);
        acc += dens * lit * dt * (vec3(1.0, 0.90, 0.74) * hgB + vec3(0.10, 0.26, 0.26));
      }
      col += acc * 0.85 * uJets * smoothstep(120.0, 40.0, dist);
    }
  }
  float glint = uFlashAt * exp(-b * b / pow(uPix * max(tc, 1.0) * 1.6, 2.0));
  col += vec3(1.0, 0.96, 0.88) * glint * step(0.0, tc);
  o = vec4(col * uGain, tr);
}`;

const GRAIN_VERT = `
in vec3 position;
in vec4 aRand;
out vec4 vCol;
out float vSharp;
uniform mat4 uViewProj;
uniform vec3 uCam;
uniform vec3 uSunDir;
uniform vec3 uFocusDir;
uniform float uTime;
uniform float uBox;
uniform float uPxPerRad;
uniform float uFocus;
uniform float uAmount;
uniform vec2 uJit;
void main() {
  vec3 drift = -uSunDir * (0.22 + 0.5 * aRand.x) + (aRand.yzw - 0.5) * 0.24;
  vec3 p = position * uBox + drift * uTime - uCam;
  p = mod(p + uBox * 0.5, uBox) - uBox * 0.5;
  float z = length(p);
  float edge = smoothstep(uBox * 0.5, uBox * 0.34, z) * smoothstep(0.65, 1.9, z);
  vec3 dir = p / z;
  float mu = dot(dir, uSunDir);
  float hg = 0.4 + 2.4 / pow(1.0 + 0.55 - 1.483 * mu, 1.5) * 0.45;
  float rad = 0.0010 + 0.0027 * aRand.w * aRand.w * aRand.w;
  float core = rad / z * uPxPerRad;
  float coc = 0.0040 * abs(1.0 / z - 1.0 / uFocus) * uPxPerRad;
  float size = sqrt(core * core + coc * coc + 0.8);
  float tumble = uTime * (0.8 + 3.2 * aRand.y) + aRand.z * 40.0;
  float spec = pow(max(0.0, cos(tumble)), 60.0) * step(0.45, aRand.x);
  float lum = (0.8 * hg + 17.0 * spec) * core * core / (size * size) * edge;
  vec3 tint = mix(vec3(1.0, 0.84, 0.62), vec3(0.74, 0.92, 1.1), step(0.55, aRand.y));
  vCol = vec4(tint * lum * uAmount * 1.7, 1.0);
  vSharp = clamp(size, 1.0, 60.0);
  vec4 c = uViewProj * vec4(p, 1.0);
  c.xy -= uJit * c.w;
  gl_Position = c;
  gl_PointSize = clamp(size * 2.0 + 2.0, 2.0, 120.0);
}`;

const GRAIN_FRAG = `
in vec4 vCol;
in float vSharp;
out vec4 o;
void main() {
  float r = length(gl_PointCoord * 2.0 - 1.0) * (vSharp + 1.0) / vSharp;
  float soft = 1.6 / vSharp;
  float disc = 1.0 - smoothstep(1.0 - soft, 1.0 + soft * 0.4, r);
  float ring = 0.75 + 0.45 * smoothstep(0.55, 0.95, r);
  o = vec4(vCol.rgb * disc * mix(1.0, ring, smoothstep(3.0, 8.0, vSharp)), 1.0);
}`;

export class CometWorld {
  constructor(shared, screen) {
    this.screen = screen;
    this.map = target(MAP_W, MAP_H);
    const data = new Float32Array(GRID_B * GRID_A * 4);
    const grid = tailGrid({ betaMin: 0.02, betaMax: 1.6, maxAgeDays: 46, betaCount: GRID_B, ageCount: GRID_A });
    grid.forEach((row, j) => row.forEach((c, i) => data.set([c.x / TAIL_METERS * TAIL_LENGTH, -c.y / TAIL_METERS * TAIL_LENGTH, 0, 1], (j * GRID_B + i) * 4)));
    this.gridTexture = new T.DataTexture(data, GRID_B, GRID_A, T.RGBAFormat, T.FloatType);
    this.gridTexture.needsUpdate = true;

    const rng = mulberry32(77);
    const count = 260000;
    const pts = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) pts.set([rng(), Math.max(1e-4, rng() ** 0.8), (rng() + rng() + rng()) / 3], i * 3);
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pts, 3));
    this.splatUniforms = { uGrid: { value: this.gridTexture }, uBetaMax: { value: 0.8 }, uBetaMin: { value: 0.03 }, uTail: { value: TAIL_LENGTH } };
    const sm = pass(SPLAT_FRAG, this.splatUniforms, { blend: 'add', vertex: SPLAT_VERT });
    this.splat = new T.Scene();
    const cloud = new T.Points(g, sm);
    cloud.frustumCulled = false;
    this.splat.add(cloud);
    this.splatCount = count;

    this.uniforms = {
      ...shared, uCam: { value: new T.Vector3() }, uSunDir: { value: new T.Vector3() }, uTrailDir: { value: new T.Vector3() }, uIon: { value: new T.Vector3() },
      uSteps: { value: 44 }, uDustMap: { value: this.map.texture }, uDustNorm: { value: 1 }, uTail: { value: TAIL_LENGTH }, uGain: { value: 1 },
      uTails: { value: 1 }, uVeil: { value: 1 }, uSpin: { value: 0 }, uJets: { value: 1 }, uFlashAt: { value: 0 },
    };
    this.material = pass(FRAG, this.uniforms, { blend: 'over' });

    const n = 5200;
    const pos = new Float32Array(n * 3);
    const rand = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      pos.set([rng(), rng(), rng()], i * 3);
      rand.set([rng(), rng(), rng(), rng()], i * 4);
    }
    const gg = new T.BufferGeometry();
    gg.setAttribute('position', new T.BufferAttribute(pos, 3));
    gg.setAttribute('aRand', new T.BufferAttribute(rand, 4));
    this.grainUniforms = {
      uViewProj: { value: new T.Matrix4() }, uCam: this.uniforms.uCam, uSunDir: this.uniforms.uSunDir, uFocusDir: { value: new T.Vector3() }, uTime: shared.uTime,
      uBox: { value: 9 }, uPxPerRad: { value: 1000 }, uFocus: { value: 4 }, uAmount: { value: 0 }, uJit: shared.uJit,
    };
    const grains = new T.Points(gg, pass(GRAIN_FRAG, this.grainUniforms, { blend: 'add', vertex: GRAIN_VERT }));
    grains.frustumCulled = false;
    this.grains = new T.Scene();
    this.grains.add(grains);
    this.beta = -1;
  }

  bakeDust(beta) {
    if (beta === this.beta) return;
    this.beta = beta;
    this.splatUniforms.uBetaMax.value = beta;
    this.splatUniforms.uBetaMin.value = Math.max(0.021, beta * 0.045);
    const r = this.screen.renderer;
    r.setRenderTarget(this.map);
    r.setClearColor(0x000000, 0);
    r.clear();
    r.render(this.splat, this.screen.camera);
    this.uniforms.uDustNorm.value = 0.17 * (260000 / this.splatCount);
  }

  update(s, quality) {
    this.bakeDust(s.beta);
    const u = this.uniforms;
    u.uCam.value.fromArray(s.cam);
    u.uSunDir.value.fromArray(s.sun);
    u.uTrailDir.value.fromArray(s.trail);
    u.uIon.value.fromArray(s.ion);
    u.uSteps.value = quality.comet;
    u.uGain.value = s.gain;
    u.uTails.value = s.tails;
    u.uVeil.value = s.veil;
    u.uSpin.value = s.spin;
    u.uJets.value = s.jets;
    u.uFlashAt.value = s.glint;
    this.grainUniforms.uAmount.value = s.grains;
    this.grainUniforms.uFocus.value = s.focus;
  }
}
