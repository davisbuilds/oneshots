import { CAMERA, HASH, NOISE, SEGMENT } from '../gl/common.js';
import { pass } from '../gl/passes.js';

const T = globalThis.THREE;
export const STAR_R = 60;
export const TRAIL = 14;

const FRAG = `
${CAMERA}
${HASH}
${NOISE}
${SEGMENT}
out vec4 o;
uniform vec3 uCam;
uniform float uInside;
uniform float uSteps;
uniform float uGold;
uniform float uCorona;
uniform float uGain;
uniform vec4 uTrail[${TRAIL}];
uniform int uTrailCount;
uniform vec4 uFlash[3];
uniform float uPulse;
uniform float uDensity;
uniform float uPoint;
const float R = ${STAR_R.toFixed(1)};

vec3 plasmaRamp(float x) {
  vec3 a = vec3(0.20, 0.010, 0.001), b = vec3(1.0, 0.115, 0.006), c = vec3(1.9, 0.62, 0.055), d = vec3(3.0, 2.0, 0.80);
  x = clamp(x, 0.0, 1.0);
  vec3 r = mix(a, b, smoothstep(0.0, 0.42, x));
  r = mix(r, c, smoothstep(0.38, 0.74, x));
  return mix(r, d, smoothstep(0.7, 1.0, x));
}

vec2 plasma(vec3 p) {
  float r = length(p);
  vec3 up = p / r;
  float alt = r - R;
  vec3 q = p * 0.0155 - up * uTime * 0.0035;
  vec4 w = n3(q * 0.7 + vec3(0.0, uTime * 0.003, 0.3));
  vec3 warp = vec3(w.r, w.a, w.g) - 0.5;
  vec4 A = n3(q + warp * 0.42);
  vec4 M = n3(q * 2.9 + warp * 1.05 + vec3(0.31, -uTime * 0.008, 0.17));
  vec4 C = n3(q * 8.3 + warp * 2.1 + vec3(0.7, 0.1, -uTime * 0.016));
  float sheet = clamp(1.0 - abs(A.r - 0.5 + (M.a - 0.5) * 0.20) * 9.5, 0.0, 1.0);
  float vein = clamp(1.0 - abs(M.r - 0.5 + (C.a - 0.5) * 0.24) * 8.5, 0.0, 1.0);
  float smoke = smoothstep(0.36, 0.66, A.a * 0.55 + M.a * 0.30 + C.r * 0.15);
  float deep = smoothstep(4.0, -46.0, alt);
  float heat = 0.13 + 0.66 * sheet * sheet * (0.35 + 0.9 * C.r) + 0.42 * vein * vein * vein * (0.25 + smoke) + 0.07 * deep + 0.30 * (C.r - 0.5);
  heat -= 0.10 * smoke * (1.0 - sheet);
  float dens = 0.16 + 1.9 * smoke + 1.5 * sheet * sheet + 0.7 * vein * vein;
  if (alt > -1.0) {
    float x = max(0.0, alt);
    dens *= exp(-x / 1.0) * mix(1.0, smoothstep(0.35, 0.7, M.r * 0.5 + C.r * 0.5), smoothstep(-0.5, 1.0, alt));
    heat += 0.10;
  }
  return vec2(dens, clamp(heat, 0.0, 1.05));
}

vec3 cells(vec3 p) {
  vec3 i = floor(p), f = p - i;
  float f1 = 9.0, f2 = 9.0, id = 0.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 g = vec3(x, y, z);
    vec3 h = hash33(i + g);
    vec3 c = 0.5 + 0.38 * sin(TAU * h + uTime * (0.35 + 0.5 * h.zxy));
    vec3 d = g + c - f;
    float m = dot(d, d);
    if (m < f1) { f2 = f1; f1 = m; id = h.x; } else if (m < f2) f2 = m;
  }
  return vec3(sqrt(f1), sqrt(f2), id);
}

vec3 granules(vec3 u, float detail) {
  vec3 p = u * R * 4.6;
  vec4 w = n3(p * 0.055 + vec3(0.0, uTime * 0.004, 0.0));
  p += (vec3(w.r, w.a, w.g) - 0.5) * 1.2;
  vec4 w2 = n3(p * 0.21 + vec3(uTime * 0.006, 0.3, 0.0));
  p += (vec3(w2.r, w2.a, w2.g) - 0.5) * 0.42;
  vec3 c = cells(p);
  float edge = c.y - c.x;
  float lane = smoothstep(-0.03, 0.30, edge + (n3(p * 0.7).a - 0.5) * 0.12);
  float dome = 1.0 - c.x * c.x * 0.62;
  float tex = n3(p * 0.42 + vec3(uTime * 0.014, 0.0, 0.0)).r - 0.5;
  float tex2 = n3(p * 1.3 - vec3(0.0, uTime * 0.02, 0.0)).a - 0.5;
  float cluster = n3(u * R * 0.16 + vec3(0.0, uTime * 0.002, 0.4)).a - 0.5;
  float height = 0.8 + 0.2 * lane;
  float heat = 0.58 + lane * 0.34 * dome * (0.72 + 0.50 * c.z) + (tex * 0.20 + tex2 * 0.12) * detail + cluster * 0.34;
  return vec3(height, heat, lane);
}

vec3 surfaceColor(float heat, float mu) {
  float q = 1.0 - mu;
  vec3 limb = 1.0 - vec3(0.34, 0.47, 0.68) * q - vec3(0.24, 0.24, 0.17) * q * q;
  vec3 gold = mix(plasmaRamp(0.34 + 0.66 * heat), vec3(3.2, 2.45, 1.45), smoothstep(0.45, 1.05, heat) * 0.62) * (0.42 + 1.35 * heat * heat);
  vec3 blue = vec3(1.55, 1.95, 3.0) * (0.45 + 0.95 * heat * heat);
  vec3 white = vec3(3.0, 2.75, 2.45) * (0.45 + 0.95 * heat * heat);
  vec3 c = uGold > 0.5 ? mix(white, gold, uGold * 2.0 - 1.0) : mix(blue, white, uGold * 2.0);
  return c * mix(limb, vec3(0.62, 0.66, 0.74) * (1.0 - 0.80 * q * q) + 0.38 * (1.0 - q) * vec3(1.0), 1.0 - uGold);
}

void main() {
  vec3 rd = rayDir();
  vec3 ro = uCam;
  float dist = length(ro);
  float dn = dither();
  vec3 col = vec3(0.0);
  float tr = 1.0;

  float bq = dot(ro, rd);
  float c0 = (dist - R) * (dist + R);
  float disc = bq * bq - c0;
  vec3 pn = ro - rd * bq;
  float impact = length(pn);
  float tSurf = 1e9;
  vec3 surf = vec3(0.0);
  float edgeAA = R * uPix / max(R, 1.0) * max(dist, 1.0) / R;

  if (dist > R * 0.985) {
    float relief = 0.05 * (1.0 - smoothstep(25.0, 110.0, dist - R));
    float Rt = R + relief;
    float dTop = bq * bq - (dist - Rt) * (dist + Rt);
    if (bq < 0.0 && dTop > 0.0) {
      float s = sqrt(dTop);
      float t0 = max(0.0, -bq - s);
      float t1 = disc > 0.0 ? -bq - sqrt(disc) : -bq + s;
      if (t1 < 0.0) t1 = -bq + s;
      float foot = max(t0, 0.1) * uPix;
      float detail = 1.0 - smoothstep(0.02, 0.20, foot);
      float cellFade = 1.0 - smoothstep(0.035, 0.14, foot);
      bool hit = false;
      float tHit = t1;
      vec3 g = vec3(0.6, 0.62, 1.0);
      if (relief > 0.02 && cellFade > 0.0) {
        float t = t0, last = t0;
        float dt = (t1 - t0) / 26.0;
        t += dt * dn;
        for (int i = 0; i < 26; i++) {
          vec3 p = ro + rd * t;
          float r = length(p);
          g = granules(p / r, detail);
          if (r - R < g.x * relief * 0.72) { hit = true; break; }
          last = t;
          t += dt;
        }
        if (hit) {
          float a = last, b = t;
          for (int k = 0; k < 4; k++) {
            float m = 0.5 * (a + b);
            vec3 p = ro + rd * m;
            float r = length(p);
            g = granules(p / r, detail);
            if (r - R < g.x * relief * 0.72) b = m; else a = m;
          }
          tHit = b;
        }
      }
      if (!hit && disc > 0.0) {
        hit = true;
        tHit = t1;
        if (cellFade > 0.0) g = granules(normalize(ro + rd * t1), detail);
      }
      if (hit) {
        vec3 p = ro + rd * tHit;
        vec3 n = normalize(p);
        float mu = clamp(-dot(n, rd), 0.0, 1.0);
        float big = n3(n * 1.7 + vec3(0.0, uTime * 0.002, 0.0)).r;
        float mid = n3(n * 6.0).a;
        float tiny = n3(n * 23.0 + vec3(0.0, 0.0, uTime * 0.004)).r;
        float heat = mix(0.74 + (mid - 0.5) * 0.30 + (tiny - 0.5) * 0.24 * smoothstep(0.9, 0.2, foot * 0.35), g.y, cellFade) + (big - 0.5) * 0.26;
        float haze = exp(-mu * 7.0) * (1.0 - smoothstep(60.0, 400.0, dist - R));
        surf = surfaceColor(clamp(heat, 0.0, 1.15), mu);
        surf += mix(vec3(0.6, 0.8, 1.3), vec3(1.7, 0.80, 0.26), uGold) * haze * 0.55;
        tSurf = tHit;
      }
    }
    if (dist > R * 40.0) {
      float ang = asin(min(1.0, R / dist));
      vec3 c = -ro / dist;
      float th = length(rd - c * dot(rd, c));
      surf = vec3(0.0);
      if (dot(rd, c) > 0.0) {
        float big = smoothstep(uPix * 1.4, uPix * 4.0, ang);
        float w = max(ang, uPix * 0.95);
        float cover = 1.0 - smoothstep(ang - uPix * 0.8, ang + uPix * 0.8, th);
        float core = mix(exp(-th * th / (w * w)), cover, big);
        vec2 q = vec2(dot(rd, uR) - dot(c, uR), dot(rd, uU) - dot(c, uU));
        float halo = 0.0022 / (1.0 + pow(th / 0.010, 2.0));
        float sp = glare(q, 0.034);
        surf = mix(vec3(0.62, 0.78, 1.28), vec3(1.5, 0.95, 0.45), uGold) * uPoint * (core + (halo + sp * 0.012) * (1.0 - 0.75 * big));
      }
      tSurf = 1e9;
    }
  }

  float hb = (bq < 0.0 ? impact : dist) - R;
  if (dist > R * 0.995 && uCorona > 0.0) {
    float seen = tSurf < 1e8 && dist < R * 40.0 ? 0.0 : 1.0;
    vec3 lp = normalize(bq < 0.0 ? pn : ro);
    float alt = max(hb, 0.0);
    float glow = 0.0;
    vec3 prom = vec3(0.0);
    float ahead = smoothstep(0.0, -max(4.0, 0.92 * sqrt(max(0.0, c0))), bq);
    if (dist < R * 30.0) {
      float f1 = n3(lp * 2.4 + vec3(0.0, alt * 0.012 - uTime * 0.005, 0.0)).a;
      float f2 = n3(lp * 9.0 + vec3(alt * 0.03, -uTime * 0.012, 0.1)).r;
      float fuzz = uPix * max(dist - R, 1.0);
      float f3 = n3l(lp * 30.0 + vec3(0.0, alt * 0.05 - uTime * 0.02, 0.0), log2(max(1.0, fuzz * 64.0))).a;
      float spic = exp(-alt / (0.16 + 0.75 * f3 * f3)) * (0.5 + 0.9 * f3);
      float tall = mix(0.45, 2.3, smoothstep(6.0, 45.0, dist - R));
      float loops = smoothstep(0.56, 0.78, f1 * 0.62 + f2 * 0.38 + 0.10 * exp(-alt)) * exp(-alt / tall);
      prom = vec3(1.0, 0.24, 0.10) * (spic * 2.4 + loops * 2.2 * (0.3 + 1.2 * f3)) * ahead * mix(0.18, 1.0, smoothstep(1.5, 8.0, dist - R));
      prom *= 1.0 - smoothstep(110.0, 420.0, dist - R);
      glow = (exp(-alt / (0.9 + fuzz * 2.0)) * 0.55 + 0.05 * exp(-alt / 5.0)) * ahead;
    }
    float far = 0.030 / (1.0 + pow(alt / (R * 0.22), 2.0)) * smoothstep(3.0, 30.0, dist - R);
    vec3 cor = mix(vec3(0.55, 0.72, 1.25), vec3(1.35, 0.72, 0.28), uGold);
    col += seen * uCorona * (prom * (0.35 + 0.65 * uGold) + cor * (glow + far * smoothstep(R * 400.0, R * 4.0, dist)));
  }

  float skin = smoothstep(-0.3, 1.1, dist - R);
  vec3 vol = vec3(0.0);
  float vt = 1.0;
  if (uInside > 0.002) {
    float tMax = min(mix(46.0, min(tSurf, 46.0), skin), 46.0);
    float shell = dist > R + 7.0 ? max(0.0, -bq - sqrt(max(0.0, bq * bq - (dist - R - 7.0) * (dist + R + 7.0)))) : 0.0;
    float t = shell + 0.05;
    int steps = int(uSteps);
    float k = pow((tMax + 1.2) / 1.2, 1.0 / float(steps));
    float prev = t;
    vec2 seg[${TRAIL}];
    for (int j = 0; j < uTrailCount - 1; j++) seg[j] = segmentClosest(ro, rd, uTrail[j].xyz, uTrail[j + 1].xyz);
    for (int i = 0; i < steps; i++) {
      float far = shell + 1.2 * (pow(k, float(i) + 1.0) - 1.0);
      float dt = far - prev;
      if (dt <= 0.0) { prev = far; continue; }
      t = prev + dt * dn;
      if (t > tMax) break;
      vec3 p = ro + rd * t;
      vec2 e = plasma(p);
      float sigma = e.x * 0.085 * uDensity * mix(0.10, 1.0, smoothstep(shell + 0.3, shell + 4.5, t)) * (1.0 - 0.94 * skin * smoothstep(8.0, 40.0, t));
      vec3 src = plasmaRamp(e.y) * (0.045 + 4.5 * pow(e.y, 3.7));
      if (uTrailCount > 0) {
        vec3 d = p - uTrail[0].xyz;
        float q = dot(d, d);
        src += vec3(0.75, 0.92, 1.35) * uPulse * (0.85 / (q + 0.55)) * (0.18 + 0.5 * e.x);
        for (int j = 0; j < 3; j++) {
          vec3 fd = p - uFlash[j].xyz;
          src += vec3(1.1, 0.9, 0.75) * uFlash[j].w * (1.5 / (dot(fd, fd) + 0.7)) * (0.25 + 0.5 * e.x);
        }
      }
      float a = exp(-sigma * dt);
      vol += vt * (1.0 - a) * src;
      vt *= a;
      prev = far;
      if (vt < 0.01) break;
    }
    for (int j = 0; j < uTrailCount - 1; j++) {
      if (seg[j].x >= tSurf) continue;
      vec3 q = ro + rd * seg[j].x;
      vec3 on = mix(uTrail[j].xyz, uTrail[j + 1].xyz, seg[j].y);
      float d = length(q - on);
      float age = mix(uTrail[j].w, uTrail[j + 1].w, seg[j].y);
      float w = 0.010 + seg[j].x * uPix * 0.75;
      float line = exp(-d * d / (w * w)) + 0.05 * exp(-d / (w * 6.0));
      float see = exp(-seg[j].x * 0.052 * uDensity);
      vol += vec3(0.82, 0.94, 1.2) * line * age * 6.0 * see * uPulse;
    }
    if (uTrailCount > 0) {
      vec3 h = uTrail[0].xyz - ro;
      float along = dot(h, rd);
      if (along > 0.0) {
        float d = length(h - rd * along);
        float w = 0.028 + along * uPix;
        vol += vec3(0.9, 0.98, 1.15) * uPulse * exp(-along * 0.04 * uDensity) * (30.0 * exp(-d * d / (w * w)) + 0.9 * exp(-d / (w * 7.0)));
      }
    }
  }

  bool solid = tSurf < 1e8 && dist < R * 40.0;
  if (solid) tr = 0.0;
  vec3 back = col + surf * skin;
  o = vec4((back * mix(1.0, vt, uInside) + vol * uInside) * uGain, tr * mix(1.0, vt, uInside));
}`;

export class StarWorld {
  constructor(shared) {
    const trail = Array.from({ length: TRAIL }, () => new T.Vector4());
    const flash = Array.from({ length: 3 }, () => new T.Vector4());
    this.uniforms = {
      ...shared,
      uCam: { value: new T.Vector3() }, uInside: { value: 1 }, uSteps: { value: 56 }, uGold: { value: 1 }, uCorona: { value: 1 }, uGain: { value: 1 },
      uTrail: { value: trail }, uTrailCount: { value: 0 }, uFlash: { value: flash }, uPulse: { value: 1 }, uDensity: { value: 1 }, uPoint: { value: 1 },
    };
    this.material = pass(FRAG, this.uniforms, { blend: 'over' });
  }

  update(s, quality) {
    const u = this.uniforms;
    u.uCam.value.fromArray(s.cam);
    u.uInside.value = s.inside;
    u.uGold.value = s.gold;
    u.uCorona.value = s.corona;
    u.uGain.value = s.gain;
    u.uPulse.value = s.pulse;
    u.uDensity.value = s.density;
    u.uPoint.value = s.point / s.gain;
    u.uSteps.value = quality.star;
    u.uTrailCount.value = s.trail.length;
    s.trail.forEach((p, i) => u.uTrail.value[i].set(...p));
    s.flashes.forEach((p, i) => u.uFlash.value[i].set(...p));
  }
}
