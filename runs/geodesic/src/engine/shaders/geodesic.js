import { HASH, HEADER, LETTERS } from './common.js';

export const GEODESIC = /* glsl */ `${HEADER}${HASH}${LETTERS}
out vec4 outColor;

uniform vec2 uResolution;
uniform vec2 uJitter;
uniform float uStratum;
uniform sampler2D uDither;
uniform float uTanHalfFov;
uniform vec4 uE0, uRight, uUp, uForward;
uniform vec4 uCamera;
uniform float uSpin;
uniform float uCaptureU;
uniform float uStepQuality;
uniform int uMaxSteps;
uniform bool uInside;

uniform float uTime;
uniform float uDiskGain;
uniform float uDiskT;
uniform float uDiskOpacity;
uniform float uDiskHeight;
uniform float uDiskTurbulence;
uniform vec2 uDiskRadii;
uniform float uDiskSampling;
uniform float uDiskDetail;
uniform float uPixelAngle;
uniform sampler2D uFlux;
uniform sampler2D uPlanck;
uniform sampler3D uNoise;
uniform sampler3D uPlasma;
uniform float uDiskLogScale;
uniform float uPlasmaTime;

uniform samplerCube uGalaxy;
uniform mat3 uSkyFrame;
uniform float uSkyGain;
uniform float uStarGain;
uniform vec4 uTitle;
uniform mat3 uTitleFrame;

uniform bool uHasForeground;
uniform sampler2D uForeColor;
uniform sampler2D uForeDepth;
uniform sampler2D uForeGlow;
uniform float uForeDefaultDepth;

uniform int uDebug;
uniform float uWeight;

const float PI = 3.14159265358979;
const float STEP_FAR = 0.34;
const float STEP_NEAR = 0.13;
const float LUT_MIN_T = 800.0;
const float LUT_LOG_RANGE = 4.31748811;

float gK, gE, gL, gC, gQ, gAE2, gBend, gQuartic;

vec4 force(vec4 y) {
  vec4 f = -(gK + 2.0 * gAE2 * y.z * y.z) * y;
  f.z += gAE2 * y.z;
  f.w = y.w * (gBend + y.w * (3.0 * gC - gQuartic * y.w));
  return f;
}

vec2 dragRates(vec4 y, float w) {
  float u2 = y.w * y.w;
  float a2u2 = uSpin * uSpin * u2;
  float hat = gE * (1.0 + a2u2) - uSpin * gL * u2;
  float D = 1.0 - 2.0 * y.w + a2u2;
  float phi = w < 0.0 ? gC * u2 / (hat - w) : (hat + w) / D;
  float time = u2 > 1e-7 ? (1.0 + a2u2) * hat / (D * u2) + uSpin * (gL - uSpin * gE * (1.0 - y.z * y.z)) : 0.0;
  return vec2(uSpin * (gE - phi), time);
}

vec3 planck(float temperature) {
  float x = clamp(log(temperature / LUT_MIN_T) / LUT_LOG_RANGE, 0.0, 1.0);
  return textureLod(uPlanck, vec2(x * (255.0 / 256.0) + 0.5 / 256.0, 0.5), 0.0).rgb;
}

vec3 rotateZ(vec3 p, float angle) {
  float c = cos(angle), s = sin(angle);
  return vec3(c * p.x - s * p.y, s * p.x + c * p.y, p.z);
}

/** Filament field (x), secondary field (y) and slow wave (z) from the plasma volume, turned by Ω dt to the emission time. */
vec3 plasma(float r, float phi, float zeta, float omega, float lag, float footprint) {
  vec3 q = vec3((phi - omega * lag) / (2.0 * PI), log(r / uDiskRadii.x) * uDiskLogScale, zeta / 6.0 + 0.5);
  vec3 field = texture(uPlasma, q).xyz;
  if (uDiskDetail > 0.0 && footprint < 0.035) {
    float fade = uDiskDetail * smoothstep(0.035, 0.008, footprint);
    vec3 p = vec3(q.x * 24.0 + field.y * 0.02, log(r) * 31.0 + field.x * 0.05, zeta * 0.16 + 0.4);
    vec4 grain = textureLod(uNoise, p + vec3(2.4 * log(r) * 3.8, 0.0, 0.0), 0.0);
    field.x += fade * (grain.g - 0.586) * 4.2;
  }
  return field;
}

vec3 starLayer(vec3 d, vec3 dx, vec3 dy, float cells, float richness, int seed, float blur, float shift, float dust) {
  vec3 m = abs(d);
  int axis = m.x > m.y && m.x > m.z ? 0 : (m.y > m.z ? 1 : 2);
  vec3 q = axis == 0 ? d.yzx : (axis == 1 ? d.zxy : d);
  vec2 uv = q.xy / abs(q.z);
  vec2 g = (uv * 0.5 + 0.5) * cells;
  ivec2 cell = ivec2(floor(g));
  int face = axis * 2 + (q.z > 0.0 ? 1 : 0);
  ivec3 key = ivec3(cell, face * 977 + seed);
  vec3 h = hash3(key);
  vec3 h2 = hash3(key + ivec3(311, 73, 5009));
  if (h2.z > richness) return vec3(0.0);
  vec2 at = (vec2(cell) + 0.18 + 0.64 * h.xy) / cells * 2.0 - 1.0;
  vec3 s = normalize(vec3(at, sign(q.z)));
  s = axis == 0 ? s.zxy : (axis == 1 ? s.yzx : s);
  vec3 delta = s - d;
  float xx = dot(dx, dx), xy = dot(dx, dy), yy = dot(dy, dy);
  float det = max(xx * yy - xy * xy, 1e-18);
  vec2 rhs = vec2(dot(dx, delta), dot(dy, delta));
  vec2 offset = vec2(yy * rhs.x - xy * rhs.y, xx * rhs.y - xy * rhs.x) / det;
  float magnify = min(uPixelAngle * uPixelAngle / sqrt(det), 14.0);
  vec2 edge = min(fract(g), 1.0 - fract(g));
  float window = smoothstep(0.0, 0.10, min(edge.x, edge.y));
  float flux = 0.034 * pow(max(1.0 - h.z, 2e-4), -0.92);
  float sigma2 = blur * (1.0 + 0.22 * log2(1.0 + flux * 1.2));
  float psf = exp(-0.5 * dot(offset, offset) / sigma2) / sigma2;
  float temperature = 3500.0 + 15000.0 * pow(h2.x, 2.6);
  float extinction = mix(1.0, dust, 0.55 + 0.45 * h2.y);
  return planck(temperature * shift) * (flux * psf * magnify * window * extinction);
}

vec3 sky(vec3 world, vec3 dx, vec3 dy, float shift, bool clean) {
  vec3 d = uSkyFrame * world;
  vec3 gx = uSkyFrame * dx, gy = uSkyFrame * dy;
  float size = float(textureSize(uGalaxy, 0).x);
  float spread = sqrt(max(length(cross(gx, gy)), 1e-14));
  float lod = clamp(log2(spread * size * 0.6), 0.0, 9.0);
  vec4 galaxy = textureLod(uGalaxy, d, lod);
  float s4 = shift * shift; s4 *= s4;
  vec3 tint = planck(5600.0 * shift) / planck(5600.0);
  vec3 light = galaxy.rgb * tint * uSkyGain;
  if (clean && spread < 0.02) {
    float band = exp(-abs(d.z) * 5.5);
    float core = exp(-dot(d - vec3(1.0, 0.0, 0.0), d - vec3(1.0, 0.0, 0.0)) * 3.0);
    float rich = 0.16 + 0.55 * band + 0.6 * core * band;
    vec3 stars = starLayer(d, gx, gy, 34.0, rich * 0.34, 1, 0.52, shift, galaxy.a) * 2.6;
    stars += starLayer(d, gx, gy, 83.0, rich * 0.45, 2, 0.46, shift, galaxy.a);
    stars += starLayer(d, gx, gy, 171.0, rich * 0.7, 3, 0.42, shift, galaxy.a) * 0.42;
    stars += starLayer(d, gx, gy, 263.0, rich * 0.85, 4, 0.40, shift, galaxy.a) * 0.26;
    light += stars * uStarGain;
  }
  if (uTitle.x > 0.0) {
    vec3 t = uTitleFrame * world;
    if (t.x > 0.0) {
      vec2 p = t.yz / t.x / uTitle.y;
      if (abs(p.y) < 0.9 && abs(p.x) < 6.6) {
        float soft = clamp(1.1 * max(length(dx), length(dy)) / uTitle.y, 0.0015, 0.3);
        float line = titleD(p);
        float ink = smoothstep(uTitle.z + soft, uTitle.z - soft, line) + uTitle.w * exp(-line * 9.0);
        light = mix(light, vec3(1.0, 0.95, 0.88) * 2.3, clamp(ink * uTitle.x, 0.0, 1.0));
      }
    }
  }
  return light * s4;
}

void main() {
  vec2 pixel = gl_FragCoord.xy + uJitter;
  vec2 screen = (pixel - 0.5 * uResolution) / (0.5 * uResolution.y) * uTanHalfFov;
  vec3 view = normalize(vec3(screen, 1.0));
  vec4 k = uE0 - (view.x * uRight + view.y * uUp + view.z * uForward);

  float r0 = uCamera.x, sinT = uCamera.y, cosT = uCamera.z;
  float a = uSpin;
  float w = sqrt(r0 * r0 + a * a);
  float rho = sqrt(r0 * r0 + a * a * cosT * cosT);
  float root = sqrt(2.0 * r0);
  float b = root / rho;
  gE = k.x - b * k.y;
  float pth = rho * k.z;
  float lOverSin = w * k.w - b * a * sinT * k.y;
  gL = sinT * lOverSin;
  gAE2 = a * a * gE * gE;
  gK = pth * pth + lOverSin * lOverSin - gAE2 * cosT * cosT;
  gQ = gK - gL * gL;
  gC = (gL - a * gE) * (gL - a * gE) + gQ;
  gBend = gAE2 - gK;
  gQuartic = 2.0 * a * a * gQ;
  float dr = (r0 * r0 - 2.0 * r0 + a * a) * k.y * rho / w - gE * root * w + gL * a * root / w;

  vec4 y = vec4(sinT, 0.0, cosT, 1.0 / r0);
  vec4 v = vec4(-pth * cosT, -lOverSin, pth * sinT, dr / (r0 * r0));
  vec3 eye = y.xyz * r0;

  float scale = uStepQuality / sqrt(gK + 9.0 * gE * gE);
  float muMax = 3.0 * uDiskHeight;
  vec2 uDisk = 1.0 / uDiskRadii.yx;
  float dither = fract(texelFetch(uDither, ivec2(gl_FragCoord.xy) & 63, 0).r + uStratum);

  vec4 fore = vec4(0.0);
  float foreDepth = 1e9;
  bool forePending = false;
  if (uHasForeground) {
    ivec2 at = ivec2(gl_FragCoord.xy);
    fore = texelFetch(uForeColor, at, 0);
    fore.rgb += texelFetch(uForeGlow, at, 0).rgb;
    foreDepth = texelFetch(uForeDepth, at, 0).r;
    if (foreDepth <= 0.0) foreDepth = uForeDefaultDepth;
    forePending = fore.a > 0.0 || dot(fore.rgb, vec3(1.0)) > 0.0;
  }

  vec3 light = vec3(0.0);
  float through = 1.0;
  float drag = 0.0, delay = 0.0;
  bool escaped = false;
  bool captured = false;
  vec3 exitDir = vec3(0.0, 0.0, 1.0);
  float steps = 0.0;
  float turns = 0.0;
  float phase = 0.0;
  vec2 rateStart = dragRates(y, v.w);

  for (int i = 0; i < uMaxSteps; i++) {
    float near = clamp((y.w - 0.02) / 0.18, 0.0, 1.0);
    float h = scale * mix(STEP_FAR, STEP_NEAR, near * near * (3.0 - 2.0 * near));
    vec4 k1 = force(y);
    vec4 k2 = force(y + h * (0.5 * v + 0.125 * h * k1));
    vec4 k3 = force(y + h * (v + 0.5 * h * k2));
    vec4 yn = y + h * (v + (h / 6.0) * (k1 + 2.0 * k2));
    vec4 vn = v + (h / 6.0) * (k1 + 4.0 * k2 + k3);
    if (yn.w <= 0.0) {
      float cut = h * y.w / (y.w - yn.w);
      for (int n = 0; n < 3; n++) {
        float s = cut / h;
        float value = y.w + cut * v.w + cut * cut * (0.5 * k1.w + s * (4.0 * k2.w - 3.0 * k1.w - k3.w) / 6.0);
        cut -= value / vn.w;
      }
      h = cut;
      k2 = force(y + h * (0.5 * v + 0.125 * h * k1));
      k3 = force(y + h * (v + 0.5 * h * k2));
      yn = y + h * (v + (h / 6.0) * (k1 + 2.0 * k2));
      vn = v + (h / 6.0) * (k1 + 4.0 * k2 + k3);
      escaped = true;
    }
    steps += 1.0;

    vec2 dragStep = vec2(0.0);
    bool nearDisk = (min(abs(y.z), abs(yn.z)) < muMax || y.z * yn.z < 0.0)
      && max(y.w, yn.w) > uDisk.x && min(y.w, yn.w) < uDisk.y;
    vec4 ym = y + h * (0.5 * v + (h / 96.0) * (7.0 * k1 + 6.0 * k2 - k3));
    float wm = v.w + (h / 24.0) * (5.0 * k1.w + 8.0 * k2.w - k3.w);
    vec2 rateEnd = dragRates(yn, vn.w);
    dragStep = (h / 6.0) * (rateStart + 4.0 * dragRates(ym, wm) + rateEnd);
    rateStart = rateEnd;

    if (nearDisk && uDiskGain > 0.0 && through > 0.004) {
      float dm = yn.z - y.z;
      float s0 = 0.0, s1 = 1.0;
      if (abs(dm) > 1e-5) {
        float p = (-muMax - y.z) / dm, q = (muMax - y.z) / dm;
        s0 = clamp(min(p, q), 0.0, 1.0);
        s1 = clamp(max(p, q), 0.0, 1.0);
      }
      float du = yn.w - y.w;
      if (abs(du) > 1e-6) {
        float p = (uDisk.x - y.w) / du, q = (uDisk.y - y.w) / du;
        s0 = max(s0, clamp(min(p, q), 0.0, 1.0));
        s1 = min(s1, clamp(max(p, q), 0.0, 1.0));
      }
      if (s1 > s0) {
        vec4 hv0 = h * v, hv1 = h * vn;
        float span = s1 - s0;
        float reach = span * (abs(dm) / uDiskHeight + h * length(v.xyz) * 7.0 + abs(du) / max(y.w, yn.w) * 7.0) * uDiskSampling;
        float ds = span / max(reach, 1e-4);
        float first = ceil(phase - dither);
        int count = min(int(floor(phase + reach - dither) - first) + 1, 24);
        for (int j = 0; j < count; j++) {
          float s = s0 + (first + float(j) + dither - phase) * ds;
          float s2 = s * s, s3 = s2 * s;
          vec4 at = y + hv0 * s + (yn - y) * (3.0 * s2 - 2.0 * s3) + hv0 * (s3 - 2.0 * s2) + hv1 * (s3 - s2);
          float r = 1.0 / at.w;
          if (r <= uDiskRadii.x || r >= uDiskRadii.y) continue;
          float mu = at.z;
          float inner = uDiskRadii.x / r;
          float thick = uDiskHeight * (1.0 - 0.55 * inner * inner);
          float zeta = mu / thick;
          if (abs(zeta) > 3.0) continue;

          vec3 here = at.xyz * r;
          float far = distance(here, eye);
          if (forePending && far > foreDepth) {
            light += through * fore.rgb;
            through *= 1.0 - fore.a;
            forePending = false;
          }

          float x15 = r * sqrt(r);
          float omega = 1.0 / (x15 + a);
          float ut = (1.0 + a / x15) / sqrt(max(1.0 - 3.0 / r + 2.0 * a / x15, 1e-4));
          float emitted = ut * (gE - omega * gL);
          if (emitted <= 0.0) continue;
          float g = 1.0 / emitted;

          float phi = atan(at.y, at.x) + uCamera.w + drag + dragStep.x * s;
          float lag = uTime - uPlasmaTime - (delay + dragStep.y * s - r0);
          vec3 field = plasma(r, phi, zeta, omega, lag, uPixelAngle * (far + 9.0 * turns * r) / r);
          float x = field.x * uDiskTurbulence;

          float rim = smoothstep(uDiskRadii.y, uDiskRadii.y * 0.45, r - 0.9 * field.z - 0.6 * field.x);
          float column = exp(-0.5 * zeta * zeta) + 0.05 * exp(-abs(zeta));
          float sigma = r * r + a * a * mu * mu;
          float path = emitted * sigma * h * ds;
          float kappa = uDiskOpacity * rim * column * exp(clamp(1.5 * x + 0.25 * field.z, -2.4, 2.5)) / (thick * r * 2.6);
          float alpha = 1.0 - exp(-kappa * path);

          vec2 state = texture(uFlux, vec2(inner, 0.5)).rg;
          float churn = exp(clamp(1.45 * x + 0.35 * uDiskTurbulence * field.y, -3.5, 2.4)) * (0.12 + 0.88 * rim);
          float t4 = state.r * churn;
          float temperature = uDiskT * state.g * sqrt(sqrt(churn));
          float g2 = g * g;
          vec3 source = planck(temperature * g) * (t4 * g2 * g2 * uDiskGain);
          light += through * alpha * source;
          through *= 1.0 - alpha;
          if (through < 0.004) break;
        }
        phase += reach;
      }
    }
    drag += dragStep.x;
    delay += dragStep.y;
    if (y.z * yn.z < 0.0) turns += 1.0;

    if (escaped) {
      exitDir = rotateZ(normalize(yn.xyz), drag + uCamera.w);
      break;
    }
    if (vn.w > 0.0 && yn.w > uCaptureU) {
      captured = true;
      if (forePending && distance(yn.xyz / yn.w, eye) > foreDepth) {
        light += through * fore.rgb;
        through *= 1.0 - fore.a;
      }
      forePending = false;
      break;
    }
    y = yn;
    v = vn;
  }

  vec3 dx = dFdx(exitDir), dy = dFdy(exitDir);
  float broken = fwidth(escaped ? 1.0 : 0.0);
  if (uDebug == 1) {
    outColor = vec4(exitDir, escaped ? 1.0 : 0.0);
    return;
  }
  if (forePending) {
    light += through * fore.rgb;
    through *= 1.0 - fore.a;
  }
  if (escaped && gE > 0.0 && through > 0.002) {
    float cap = 0.6;
    dx *= min(1.0, cap / max(length(dx), 1e-9));
    dy *= min(1.0, cap / max(length(dy), 1e-9));
    light += through * sky(exitDir, dx, dy, min(1.0 / gE, 24.0), broken == 0.0);
  }
  if (uDebug == 2) {
    outColor = vec4(steps / 60.0, captured ? 1.0 : 0.0, escaped ? 1.0 : 0.0, 1.0);
    return;
  }
  light = clamp(light, 0.0, 6.0e4);
  float peak = max(light.r, max(light.g, light.b));
  outColor = vec4(light / (1.0 + 0.25 * peak), 1.0) * uWeight;
}`;
