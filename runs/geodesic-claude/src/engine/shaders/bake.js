import { HASH, HEADER } from './common.js';

/** One slice of a tileable 3-D noise volume: R gradient fbm, G ridged fbm, B cellular, A a second fbm. */
export const NOISE_SLICE = /* glsl */ `${HEADER}${HASH}
in vec2 vUv;
out vec4 outColor;
uniform float uSlice;

float gradientNoise(vec3 p, int period, int seed) {
  ivec3 i = ivec3(floor(p));
  vec3 f = p - vec3(i);
  vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float corner[8];
  for (int k = 0; k < 8; k++) {
    ivec3 o = ivec3(k & 1, (k >> 1) & 1, k >> 2);
    ivec3 c = (i + o) % period;
    vec3 g = normalize(hash3(c + ivec3(seed * 131, seed * 17, seed)) * 2.0 - 1.0 + 1e-4);
    corner[k] = dot(g, f - vec3(o));
  }
  vec4 x = mix(vec4(corner[0], corner[2], corner[4], corner[6]), vec4(corner[1], corner[3], corner[5], corner[7]), u.x);
  vec2 y = mix(x.xz, x.yw, u.y);
  return mix(y.x, y.y, u.z) * 1.55;
}

float cellular(vec3 p, int period, int seed) {
  ivec3 i = ivec3(floor(p));
  vec3 f = p - vec3(i);
  float best = 8.0;
  for (int z = -1; z <= 1; z++) for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
    ivec3 o = ivec3(x, y, z);
    vec3 q = vec3(o) + hash3((i + o + period) % period + seed * 71) - f;
    best = min(best, dot(q, q));
  }
  return sqrt(best);
}

void main() {
  vec3 p = vec3(vUv, uSlice);
  float a = 0.0, b = 0.0, c = 0.0, amp = 0.5;
  int period = 4;
  for (int o = 0; o < 5; o++) {
    vec3 q = p * float(period);
    a += amp * gradientNoise(q, period, 1 + o);
    c += amp * gradientNoise(q, period, 21 + o);
    float r = 1.0 - abs(gradientNoise(q, period, 41 + o));
    b += amp * r * r;
    amp *= 0.5;
    period *= 2;
  }
  float w = 0.65 * cellular(p * 6.0, 6, 3) + 0.35 * cellular(p * 13.0, 13, 5);
  outColor = vec4(0.5 + 0.5 * a, b, w, 0.5 + 0.5 * c);
}`;

/**
 * The sky at infinity, seen from inside a model galaxy: starlight integrated
 * through dust sheets at increasing distance. RGB is unresolved light, A is
 * the dust transmittance that also dims the procedural stars.
 */
export const GALAXY_FACE = /* glsl */ `${HEADER}
in vec2 vUv;
out vec4 outColor;
uniform int uFace;
uniform int uSheets;
uniform sampler3D uNoise;

vec3 faceDirection(vec2 uv, int face) {
  vec2 p = uv * 2.0 - 1.0;
  vec3 d;
  if (face == 0) d = vec3(1.0, -p.y, -p.x);
  else if (face == 1) d = vec3(-1.0, -p.y, p.x);
  else if (face == 2) d = vec3(p.x, 1.0, p.y);
  else if (face == 3) d = vec3(p.x, -1.0, -p.y);
  else if (face == 4) d = vec3(p.x, -p.y, 1.0);
  else d = vec3(-p.x, -p.y, -1.0);
  return normalize(d);
}
vec4 noise(vec3 p) { return textureLod(uNoise, p, 0.0); }

float nebula(vec3 d, vec3 centre, float size, float seed) {
  vec3 q = (d - centre) / size;
  float fall = exp(-dot(q, q) * 1.6);
  if (fall < 0.004) return 0.0;
  vec3 w = q * 0.21 + seed;
  vec3 warp = noise(w).rgb - 0.5;
  float n = noise(w * 1.7 + warp * 0.35).g * 0.6 + noise(w * 5.1 + warp * 0.8).g * 0.3 + noise(w * 14.0).g * 0.14;
  return fall * pow(smoothstep(0.40, 1.0, n), 1.4);
}

void main() {
  vec3 d = faceDirection(vUv, uFace);
  const vec3 observer = vec3(-7.6, 0.0, 0.03);
  vec3 light = vec3(0.0);
  vec3 through = vec3(1.0);
  float ratio = pow(15.0 / 0.22, 1.0 / float(uSheets - 1));
  float t = 0.22;
  for (int i = 0; i < uSheets; i++) {
    float dt = t * (ratio - 1.0);
    vec3 p = observer + d * t;
    float R = length(p.xy);
    float height = abs(p.z);
    float glow = 0.0, detail = 0.5;
    vec3 emission = vec3(0.0);
    if (height < 3.0) {
      vec4 broad = noise(p * vec3(0.071, 0.071, 0.19) + 0.13);
      float arms = 0.55 + 0.45 * cos(2.0 * atan(p.y, p.x) + 4.4 * log(max(R, 0.4)) + 5.0 * (broad.r - 0.5));
      float bulge = 4.6 * exp(-length(p * vec3(1.0, 1.0, 1.55)) / 0.52) + 0.30 * exp(-length(p * vec3(1.0, 1.0, 1.9)) / 1.5);
      float young = exp(-R / 4.8) * exp(-height / 0.10) * pow(arms, 2.0);
      float disk = 0.24 * exp(-R / 3.0) * exp(-height / 0.20) * (0.25 + 1.2 * arms);
      emission = bulge * vec3(1.0, 0.80, 0.58) + disk * vec3(0.96, 0.92, 0.86);
      if (height < 0.75) {
        float scale = 0.9 / (0.35 + 0.35 * t);
        vec3 w = p * vec3(0.62, 0.62, 1.25) * scale + float(i) * 0.137;
        vec4 n0 = noise(w * 0.45);
        vec4 n1 = noise(w + (n0.rga - 0.5) * 0.42);
        vec4 n2 = noise(w * 2.7 + (n1.rga - 0.5) * 0.55);
        vec4 n3 = noise(w * 7.1 + (n2.rga - 0.5) * 0.60);
        vec4 n4 = noise(w * 19.0 + (n3.rga - 0.5) * 0.50);
        float fine = 0.36 * n1.g + 0.29 * n2.g + 0.21 * n3.g + 0.14 * n4.g;
        float lane = exp(-pow((height + 0.05 * (n0.a - 0.5)) / (0.06 + 0.20 * n0.r), 2.0));
        float cloud = lane * smoothstep(0.52, 0.80, fine + 0.55 * (n0.b - 0.5));
        float column = cloud * (0.35 + 1.9 * smoothstep(0.60, 0.86, fine)) * exp(-abs(R - 5.2) / 5.5) * 1.25;
        emission += young * vec3(0.50, 0.70, 1.20) * 0.30 * smoothstep(0.42, 0.75, n2.g * 0.6 + n1.r * 0.4);
        float hii = lane * pow(smoothstep(0.66, 0.90, n2.g * 0.55 + n3.g * 0.45), 2.0) * arms;
        emission += hii * vec3(0.95, 0.15, 0.22) * 0.55 * exp(-R / 6.0);
        vec3 tau = column * vec3(0.74, 1.0, 1.36);
        emission += (bulge * vec3(1.0, 0.84, 0.66) + disk * 2.0 * vec3(0.90, 0.95, 1.05)) * lane * (0.35 * smoothstep(0.50, 0.95, n4.a * 0.5 + n3.a * 0.5) + 0.9 * pow(n2.a, 3.0));
        light += through * emission * dt * exp(-0.5 * tau);
        light += through * (1.0 - exp(-tau)) * vec3(0.0075, 0.0046, 0.0034);
        through *= exp(-tau);
        emission = vec3(0.0);
      }
    }
    light += through * emission * dt;
    t *= ratio;
  }
  vec3 gas = vec3(0.0);
  gas += nebula(d, normalize(vec3(0.62, 0.70, 0.22)), 0.34, 0.17) * vec3(0.110, 0.030, 0.036);
  gas += nebula(d, normalize(vec3(0.58, 0.74, 0.18)), 0.26, 0.61) * vec3(0.012, 0.034, 0.042);
  gas += nebula(d, normalize(vec3(0.30, -0.78, -0.42)), 0.42, 0.83) * vec3(0.022, 0.036, 0.070);
  gas += nebula(d, normalize(vec3(-0.72, 0.20, 0.16)), 0.36, 0.37) * vec3(0.080, 0.028, 0.040);
  light = light * 0.62 + gas * through + vec3(0.0010, 0.0012, 0.0018);
  float luma = dot(light, vec3(0.2126, 0.7152, 0.0722));
  light = mix(vec3(luma), light, 0.80) * clamp(pow(luma / 0.17, 0.55), 0.0, 2.4);
  outColor = vec4(light, dot(through, vec3(0.3, 0.5, 0.2)));
}`;

/**
 * One ζ layer of the plasma at a given moment, on a grid of azimuth and ln r.
 * Turbulence is carried by the exact orbital rate Ω(r) = 1 / (r^1.5 + a). Two
 * copies half a lifetime apart are cross-faded so the winding stays finite.
 * R is a unit-variance filament field, G a second field, B a slow density wave.
 */
export const PLASMA_LAYER = /* glsl */ `${HEADER}
in vec2 vUv;
out vec4 outColor;
uniform sampler3D uNoise;
uniform float uLayer;
uniform float uSpin;
uniform float uTime;
uniform vec2 uDiskRadii;
uniform vec2 uGrid;

const float LIFE = 52.0;
const float TAU = 6.28318530717959;

/** Noise at a frequency per turn and per e-fold of radius, blurred just enough for the grid it is baked on. */
vec4 strand(float turn, float lr, float z, vec2 frequency, vec2 bend) {
  float span = log(uDiskRadii.y / uDiskRadii.x);
  float cell = max(frequency.x / uGrid.x, frequency.y * span / uGrid.y) * 128.0;
  return textureLod(uNoise, vec3(turn * frequency.x, lr * frequency.y, z) + vec3(bend, 0.0), max(log2(cell) + 0.35, 0.0));
}

void main() {
  float lr = mix(log(uDiskRadii.x), log(uDiskRadii.y), vUv.y);
  float r = exp(lr);
  float omega = 1.0 / (r * sqrt(r) + uSpin);
  float cycle = uTime / LIFE;
  vec3 sum = vec3(0.0);
  float power = 0.0;
  for (int i = 0; i < 2; i++) {
    float c = cycle + 0.5 * float(i);
    float age = fract(c);
    float seed = mod(floor(c) * 2.0 + float(i), 61.0);
    float weight = 1.0 - abs(2.0 * age - 1.0);
    float turn = vUv.x - (omega * (age - 0.2) * LIFE - 2.4 * lr) / TAU;
    float z = uLayer * 0.05 + seed * 0.371 + age * 0.06;
    vec4 big = strand(turn, lr, z, vec2(1.0, 0.34), vec2(0.0, seed * 0.17));
    vec2 bend = (big.ra - 0.5) * vec2(0.30, 0.34);
    vec4 arms = strand(turn, lr, z * 1.3 + 0.3, vec2(1.0, 1.15), bend);
    vec2 curl = bend + (arms.ra - 0.5) * vec2(0.22, 0.30);
    vec4 mid = strand(turn, lr, z * 1.9 + 0.6, vec2(3.0, 3.1), curl);
    vec2 fold = curl * 1.7 + (mid.ra - 0.5) * vec2(0.16, 0.26);
    vec4 fine = strand(turn, lr, z * 3.1 + 0.1, vec2(3.0, 10.5), fold);
    vec4 thin = strand(turn, lr, z * 5.0 + 0.5, vec2(4.0, 31.0), fold * 1.6);
    float patchy = smoothstep(0.34, 0.66, mid.a);
    float ridge = 0.95 * (arms.g - 0.586) + 0.42 * (mid.g - 0.586) + (0.16 + 0.42 * patchy) * (0.35 * (fine.g - 0.586) + 1.1 * (fine.r - 0.5)) + (0.10 + 0.34 * (1.0 - patchy)) * (0.25 * (thin.g - 0.586) + 1.2 * (thin.a - 0.5));
    float body = 0.95 * (big.a - 0.5) + 0.40 * (arms.a - 0.5);
    sum += weight * vec3((ridge + body) * 8.0, (0.8 * (mid.r - 0.5) + 1.1 * (fine.a - 0.5) + 0.9 * (thin.r - 0.5)) * 7.0, (big.r - 0.5) * 12.0);
    power += weight * weight;
  }
  outColor = vec4(sum / sqrt(power), 1.0);
}`;
