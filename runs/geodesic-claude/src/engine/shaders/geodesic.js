import { HASH, HEADER, LETTERS } from './common.js';

export const GEODESIC = /* glsl */ `${HEADER}${HASH}${LETTERS}
out vec4 outColor;

uniform vec2 uResolution;
uniform vec2 uJitter;
uniform bool uScatter;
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
uniform vec2 uFront;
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
uniform vec3 uTurn;
uniform vec4 uPan;
uniform vec4 uTitle;
uniform mat3 uTitleFrame;

uniform bool uHasForeground;
uniform sampler2D uForeColor;
uniform sampler2D uForeDepth;
uniform sampler2D uForeGlow;
uniform float uForeDefaultDepth;
uniform bool uForeAveraged;
uniform bool uForeDiagram;

uniform int uDebug;
uniform float uWeight;
uniform float uExposure;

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

/** Rate of the part of an outgoing ray's arrival time that diverges far away: t → r + 2 ln r, with r = 1/u. */
float farRate(float u, float w) { return u > 3.2e-4 ? -w * (1.0 + 2.0 * u) / (u * u) : 0.0; }
float farTime(float u, float from) { return 1.0 / u - 1.0 / from + 2.0 * log(from / u); }

vec3 planck(float temperature) {
  float x = clamp(log(temperature / LUT_MIN_T) / LUT_LOG_RANGE, 0.0, 1.0);
  return textureLod(uPlanck, vec2(x * (255.0 / 256.0) + 0.5 / 256.0, 0.5), 0.0).rgb;
}

vec3 rotateZ(vec3 p, float angle) {
  float c = cos(angle), s = sin(angle);
  return vec3(c * p.x - s * p.y, s * p.x + c * p.y, p.z);
}

/**
 * Filament field (x), secondary field (y) and slow wave (z) from the plasma volume, turned by Ω dt to the emission time.
 * Brightness is exponential in x, so what the filter removes in variance it returns in the mean.
 * The finest layers are read at fineLr, the log radius where this ray meets the bright layer, so a grazing ray does not average them away.
 */
vec3 plasma(float r, float fineLr, float phi, float zeta, float omega, float lag, float footprint, float layersPerE) {
  vec3 q = vec3((phi - omega * lag) / (2.0 * PI), log(r / uDiskRadii.x) * uDiskLogScale, zeta / 6.0 + 0.5);
  float blur = max(log2(footprint * layersPerE) - 1.0, 0.0);
  vec3 field = textureLod(uPlasma, q, blur).xyz;
  field.x += 0.36 * smoothstep(0.0, 3.0, blur);
  if (uDiskDetail > 0.0 && footprint < 0.035) {
    float fade = uDiskDetail * smoothstep(0.035, 0.008, footprint);
    vec3 p = vec3(q.x * 9.0 + field.y * 0.03, fineLr * 31.0 + field.x * 0.05, zeta * 0.16 + 0.4);
    vec4 grain = textureLod(uNoise, p + vec3(2.4 * fineLr * 1.4, 0.0, 0.0), max(log2(footprint * 2200.0), 0.0));
    field.x += fade * ((grain.a - 0.5) * 5.2 + (grain.g - 0.586) * 0.9);
    if (footprint < 0.012) {
      float close = uDiskDetail * smoothstep(0.012, 0.003, footprint);
      vec4 thread = textureLod(uNoise, vec3(q.x * 21.0 + grain.r * 0.09, fineLr * 118.0 + grain.a * 0.12, zeta * 0.33 + 0.1), max(log2(footprint * 8000.0), 0.0));
      field.x += close * ((thread.a - 0.5) * 4.4 + (thread.g - 0.586) * 0.7);
      field.y += close * (thread.r - 0.5) * 3.0;
      if (footprint < 0.0025) {
        float closest = uDiskDetail * smoothstep(0.0025, 0.0006, footprint);
        vec4 hair = textureLod(uNoise, vec3(q.x * 47.0 + thread.r * 0.10, fineLr * 390.0 + thread.a * 0.16, zeta * 0.5 + 0.7), max(log2(footprint * 26000.0), 0.0));
        field.x += closest * (hair.a - 0.5) * 3.6;
        field.y += closest * (hair.r - 0.5) * 2.4;
      }
    }
  }
  return field;
}

float edgeStep(float x) { return 0.5 + 0.5 * tanh(clamp(0.85 * x, -12.0, 12.0)); }

/**
 * One layer of stars on a cube grid. J = (dx, dy) maps pixels to sky directions,
 * so stars keep a point spread of fixed size on screen and gain the lens's
 * magnification. motion is the star's path across the sample's exposure, in
 * pixels; the point spread is integrated along it, which conserves its light.
 */
vec3 starLayer(vec3 d, vec3 dx, vec3 dy, vec2 motion, float cells, float richness, int seed, float blur, float shift, float dust) {
  float xx = dot(dx, dx), xy = dot(dx, dy), yy = dot(dy, dy);
  float det = max(xx * yy - xy * xy, 1e-18);
  float magnify = min(uPixelAngle * uPixelAngle / sqrt(det), 14.0);
  float run = length(motion);
  vec2 along = run > 1e-3 ? motion / run : vec2(1.0, 0.0);
  float cellPixels = 1.4 / (cells * sqrt(max(xx, yy)));
  int walks = run < 0.7 ? 0 : min(int(run / max(cellPixels, 1.0)) + 1, 5);
  float resolved = smoothstep(1.4, 4.5, cellPixels);
  float crowded = sqrt(sqrt(det)) / 0.005;
  vec3 sum = planck(5300.0 * shift) * ((1.0 - resolved) * 0.09 / (1.0 + crowded * crowded * crowded) * uPixelAngle * uPixelAngle * cells * cells * min(richness, 1.0) * dust);
  if (resolved <= 0.0) return sum;
  ivec3 last = ivec3(-9);
  for (int k = 0; k <= walks; k++) {
    float at01 = walks == 0 ? 0.0 : float(k) / float(walks) - 0.5;
    vec3 e = d + (dx * motion.x + dy * motion.y) * at01;
    vec3 m = abs(e);
    int axis = m.x > m.y && m.x > m.z ? 0 : (m.y > m.z ? 1 : 2);
    vec3 q = axis == 0 ? e.yzx : (axis == 1 ? e.zxy : e);
    vec2 g = (q.xy / abs(q.z) * 0.5 + 0.5) * cells;
    ivec2 cell = ivec2(floor(g));
    int face = axis * 2 + (q.z > 0.0 ? 1 : 0);
    ivec3 key = ivec3(cell, face * 977 + seed);
    if (key == last) continue;
    last = key;
    vec3 h = hash3(key);
    vec3 h2 = hash3(key + ivec3(311, 73, 5009));
    if (h2.z > richness) continue;
    vec2 at = (vec2(cell) + 0.18 + 0.64 * h.xy) / cells * 2.0 - 1.0;
    vec3 s = normalize(vec3(at, sign(q.z)));
    s = axis == 0 ? s.zxy : (axis == 1 ? s.yzx : s);
    vec3 delta = s - d;
    vec2 rhs = vec2(dot(dx, delta), dot(dy, delta));
    vec2 offset = vec2(yy * rhs.x - xy * rhs.y, xx * rhs.y - xy * rhs.x) / det;
    vec2 edge = min(fract(g), 1.0 - fract(g));
    float window = walks > 0 ? 1.0 : smoothstep(0.0, 0.10, min(edge.x, edge.y));
    float flux = 0.030 * pow(max(1.0 - h.z, 1.5e-4), -0.98);
    float sigma2 = blur * (1.0 + 0.16 * log2(1.0 + flux * 1.2));
    float sigma = sqrt(sigma2);
    float across = offset.x * along.y - offset.y * along.x;
    float ahead = dot(offset, along);
    float psf = run < 0.35
      ? exp(-0.5 * dot(offset, offset) / sigma2)
      : exp(-0.5 * across * across / sigma2) * 2.5066 * sigma / run * (edgeStep((ahead + 0.5 * run) / sigma) - edgeStep((ahead - 0.5 * run) / sigma));
    float kelvin = 5300.0 * exp(0.95 * (h2.x - 0.5) * abs(h2.x - 0.5) * 4.0 * (h2.x > 0.5 ? 1.25 : 0.75));
    float extinction = pow(dust, 0.15 + 2.4 * h2.y);
    vec3 tint = mix(vec3(1.0), planck(kelvin * shift), 0.8);
    sum += tint * (flux * psf / sigma2 * magnify * window * extinction * resolved);
  }
  return sum;
}

/** How far a fixed star crosses the picture while this sample's shutter is open, in pixels. */
vec2 starMotion(vec3 world, vec3 dx, vec3 dy, vec2 screen) {
  vec3 swing = cross(uTurn, world);
  float xx = dot(dx, dx), xy = dot(dx, dy), yy = dot(dy, dy);
  float det = max(xx * yy - xy * xy, 1e-18);
  vec2 rhs = vec2(dot(dx, swing), dot(dy, swing));
  vec2 orbit = vec2(yy * rhs.x - xy * rhs.y, xx * rhs.y - xy * rhs.x) / det;
  vec3 v = vec3(screen, 1.0);
  vec3 spin = -cross(uPan.xyz, v);
  vec2 pan = (spin.xy - screen * spin.z - screen * uPan.w) * 0.5 * uResolution.y / uTanHalfFov;
  vec2 m = pan - orbit;
  float l = length(m);
  return m * min(1.0, 60.0 / max(l, 1e-4));
}

vec3 sky(vec3 world, vec3 dx, vec3 dy, vec2 screen, float shift, bool clean) {
  vec3 d = uSkyFrame * world;
  vec3 gx = uSkyFrame * dx, gy = uSkyFrame * dy;
  float size = float(textureSize(uGalaxy, 0).x);
  float spread = sqrt(max(length(cross(gx, gy)), 1e-14));
  float lod = clamp(log2(spread * size * 0.6), 0.0, 9.0);
  vec4 galaxy = textureLod(uGalaxy, d, lod);
  float s4 = shift * shift; s4 *= s4;
  vec3 tint = planck(5600.0 * shift) / planck(5600.0);
  vec3 light = galaxy.rgb * tint * uSkyGain;
  float crisp = smoothstep(0.09, 0.05, spread);
  if (clean && crisp > 0.0) {
    vec2 motion = starMotion(world, dx, dy, screen);
    float crowd = smoothstep(0.02, 0.55, dot(galaxy.rgb, vec3(0.3, 0.5, 0.2)));
    float rich = 0.10 + 0.9 * crowd;
    vec3 stars = starLayer(d, gx, gy, motion, 11.0, 0.16, 7, 0.60, shift, galaxy.a) * 6.0;
    float packed = smoothstep(0.004, 0.014, spread);
    if (packed > 0.0) stars += starLayer(d, gx, gy, motion, 21.0, 0.34, 9, 0.46, shift, galaxy.a) * 2.6 * packed;
    stars += starLayer(d, gx, gy, motion, 31.0, 0.05 + 0.10 * crowd, 1, 0.55, shift, galaxy.a) * 3.4;
    stars += starLayer(d, gx, gy, motion, 83.0, 0.09 + 0.40 * crowd, 2, 0.46, shift, galaxy.a) * 1.1;
    stars += starLayer(d, gx, gy, motion, 171.0, 0.26 + 0.6 * crowd, 3, 0.42, shift, galaxy.a) * 0.42;
    stars += starLayer(d, gx, gy, motion, 263.0, 0.40 + 0.6 * crowd, 4, 0.40, shift, galaxy.a) * 0.24;
    light += stars * uStarGain * crisp;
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

/** Sub-pixel offset of this sample. Scattering differs per 2x2 block, which turns moire into fine grain and keeps derivatives valid. */
vec2 subpixel() {
  if (!uScatter) return uJitter;
  ivec2 block = ivec2(gl_FragCoord.xy) >> 1;
  vec2 turn = vec2(texelFetch(uDither, block & 63, 0).r, texelFetch(uDither, (block + ivec2(37, 17)) & 63, 0).r);
  return fract(uJitter + 0.5 + turn) - 0.5;
}

void main() {
  vec2 pixel = gl_FragCoord.xy + subpixel();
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
    foreDepth = texelFetch(uForeDepth, at, 0).r;
    if (uForeAveraged) foreDepth /= max(fore.a, 1e-4);
    else fore.rgb += texelFetch(uForeGlow, at, 0).rgb;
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
  float phase = 0.0;
  float width = 0.0, spreading = 1.0;
  float layersPerE = uDiskLogScale * float(textureSize(uPlasma, 0).y);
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
    float dm = yn.z - y.z, du = yn.w - y.w;
    float muReach = muMax + 0.16 * (abs(h * v.z - dm) + abs(h * vn.z - dm));
    float uSlack = 0.16 * (abs(h * v.w - du) + abs(h * vn.w - du));
    vec2 uReach = uDisk + vec2(-uSlack, uSlack);
    bool nearDisk = (min(abs(y.z), abs(yn.z)) < muReach || y.z * yn.z < 0.0)
      && max(y.w, yn.w) > uReach.x && min(y.w, yn.w) < uReach.y;
    vec4 ym = y + h * (0.5 * v + (h / 96.0) * (7.0 * k1 + 6.0 * k2 - k3));
    float wm = v.w + (h / 24.0) * (5.0 * k1.w + 8.0 * k2.w - k3.w);
    vec2 rateEnd = dragRates(yn, vn.w);
    dragStep = (h / 6.0) * (rateStart + 4.0 * dragRates(ym, wm) + rateEnd);
    rateStart = rateEnd;
    bool leaving = v.w < 0.0 && vn.w < 0.0;
    if (leaving) dragStep.y -= (h / 6.0) * (farRate(y.w, v.w) + 4.0 * farRate(ym.w, wm) + farRate(yn.w, vn.w));
    float widthStart = width;
    float travel = 0.5 * h * (1.0 / (y.w * max(yn.w, 1e-4)) + uSpin * uSpin * y.z * yn.z);
    float sigmaMid = 1.0 / (ym.w * ym.w) + uSpin * uSpin * ym.z * ym.z;
    width += travel * spreading;
    spreading += h * 3.0 * gC * width / (sigmaMid * sqrt(sigmaMid));
    width += travel * spreading;

    if (nearDisk && uDiskGain > 0.0 && through > 0.004) {
      float s0 = 0.0, s1 = 1.0;
      if (abs(dm) > 1e-5) {
        float p = (-muReach - y.z) / dm, q = (muReach - y.z) / dm;
        s0 = clamp(min(p, q), 0.0, 1.0);
        s1 = clamp(max(p, q), 0.0, 1.0);
      }
      if (abs(du) > 1e-6) {
        float p = (uReach.x - y.w) / du, q = (uReach.y - y.w) / du;
        s0 = max(s0, clamp(min(p, q), 0.0, 1.0));
        s1 = min(s1, clamp(max(p, q), 0.0, 1.0));
      }
      if (s1 > s0) {
        vec4 hv0 = h * v, hv1 = h * vn;
        float span = s1 - s0;
        float reach = min(span * (abs(dm) / uDiskHeight + (h * length(v.xyz) + abs(du) / max(y.w, yn.w)) * 22.0) * uDiskSampling, 95.0);
        float ds = span / max(reach, 1e-4);
        float first = ceil(phase - dither);
        int count = min(int(floor(phase + reach - dither) - first) + 1, 96);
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
          float lag = uTime - uPlasmaTime - (delay + dragStep.y * s + (leaving ? farTime(at.w, y.w) : 0.0) - r0);
          float fall = mix(v.z, vn.z, s);
          float lean = -mix(v.w, vn.w, s) * thick / (at.w * (abs(fall) + 1e-5));
          float fineLr = log(r) + (1.5 + zeta * sign(fall)) * -clamp(lean, -0.05, 0.05);
          float slant = min(abs(lean) / thick, 40.0);
          float bundle = mix(widthStart, width, s * yn.w / at.w);
          float footprint = (uScatter ? 0.6 : 1.0) * uPixelAngle * bundle / r * sqrt(1.0 + slant * slant);
          vec3 field = plasma(r, fineLr, phi, zeta, omega, lag, footprint, layersPerE);
          float x = field.x * uDiskTurbulence;

          float rim = smoothstep(uDiskRadii.y, uDiskRadii.y * 0.45, r - 0.9 * field.z - 0.6 * field.x) * smoothstep(uDiskRadii.y, uDiskRadii.y * 0.86, r);
          float flare = 0.0;
          if (uFront.x > 0.0) {
            float front = uFront.x * (1.0 + 0.16 * cos(phi - 0.4 * uFront.x) + 0.035 * field.z);
            rim *= smoothstep(front * 1.12, front * 0.82, r);
            flare = uFront.y * exp(-abs(r / front - 0.95) * 9.0);
          }
          float column = (exp(-0.5 * zeta * zeta) + 0.05 * exp(-abs(zeta))) * smoothstep(3.0, 1.7, abs(zeta));
          float sigma = r * r + a * a * mu * mu;
          float path = emitted * sigma * h * ds;
          float kappa = uDiskOpacity * rim * column * exp(clamp(1.5 * x + 0.25 * field.z, -1.7, 2.5)) / (thick * r * 2.6);
          float alpha = 1.0 - exp(-kappa * path);

          vec2 state = texture(uFlux, vec2(inner, 0.5)).rg;
          float churn = exp(1.5 * x / (1.0 + 0.10 * abs(x)) - 0.4 + 0.42 * uDiskTurbulence * field.y) * (0.12 + 0.88 * rim) * (1.0 + flare);
          float t4 = state.r * churn;
          float temperature = uDiskT * state.g * pow(churn, 0.66);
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
    delay += dragStep.y + (leaving ? farTime(max(yn.w, 1e-6), y.w) : 0.0);

    if (escaped) {
      exitDir = rotateZ(normalize(yn.xyz), drag + uCamera.w);
      break;
    }
    if (vn.w > 0.0 && yn.w > uCaptureU) {
      captured = true;
      if (forePending && (uForeDiagram || distance(yn.xyz / yn.w, eye) > foreDepth)) {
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
    light += through * sky(exitDir, dx, dy, screen, min(1.0 / gE, 24.0), broken == 0.0);
  }
  if (uDebug == 2) {
    outColor = vec4(steps / 60.0, captured ? 1.0 : 0.0, escaped ? 1.0 : 0.0, 1.0);
    return;
  }
  light = clamp(light, 0.0, 6.0e4);
  float peak = max(light.r, max(light.g, light.b));
  outColor = vec4(light, 1.0) * (uWeight / (1.0 + uExposure * peak));
}`;
