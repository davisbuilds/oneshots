export const FULLSCREEN_VERT = `
precision highp float;
in vec3 position;
out vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

export const GEODESIC_FRAG = `
precision highp float;

in vec2 vUv;
out vec4 fragColor;

uniform vec2 uResolution;
uniform float uFovTan;
uniform float uSpin;
uniform float uTime;
uniform float uDiskTemp;
uniform float uDiskTurb;
uniform float uDiskIntensity;
uniform float uDiskOpacity;
uniform float uDiskRadiusFrac;
uniform float uStepScale;
uniform int uMaxSteps;
uniform int uSuperSample;
uniform float uNear;
uniform float uFar;
uniform float uPlungeFade;
uniform float uSkyBoost;
uniform float uBgDim;
uniform vec3 uCamPosKerr;
uniform vec4 uTetrad0;
uniform vec4 uTetrad1;
uniform vec4 uTetrad2;
uniform vec4 uTetrad3;
uniform sampler2D uFgColor;
uniform sampler2D uFgDepth;

float kerrRadius(vec3 p, float a) {
  float a2 = a * a;
  float rho2 = dot(p, p);
  float u = rho2 - a2;
  float r2 = 0.5 * (u + sqrt(u * u + 4.0 * a2 * p.z * p.z));
  return sqrt(max(r2, 1e-8));
}

float kerrHorizon(float a) {
  return 1.0 + sqrt(max(0.0, 1.0 - a * a));
}

float kerrIsco(float a) {
  float om = max(0.0, 1.0 - a * a);
  float z1 = 1.0 + pow(max(1e-6, om), 1.0 / 3.0) * (pow(1.0 + a, 1.0 / 3.0) + pow(max(1e-6, 1.0 - a), 1.0 / 3.0));
  float z2 = sqrt(3.0 * a * a + z1 * z1);
  return 3.0 + z2 - sqrt(max(0.0, (3.0 - z1) * (3.0 + z1 + 2.0 * z2)));
}

void kerrMetric(vec3 p, float a, out float r, out float H, out vec3 l) {
  r = kerrRadius(p, a);
  float r2 = r * r;
  float a2 = a * a;
  float D = r2 + a2;
  float S = r2 * r2 + a2 * p.z * p.z;
  H = (r2 * r) / S;
  l = vec3((r * p.x + a * p.y) / D, (r * p.y - a * p.x) / D, p.z / r);
}

void kerrRhs(vec3 pos, vec4 p, float a, out vec3 dPos, out vec3 dP) {
  float r = kerrRadius(pos, a);
  float r2 = r * r;
  float a2 = a * a;
  float D = r2 + a2;
  float S = r2 * r2 + a2 * pos.z * pos.z;
  float H = (r2 * r) / S;
  vec3 l = vec3((r * pos.x + a * pos.y) / D, (r * pos.y - a * pos.x) / D, pos.z / r);
  float L = -p.x + dot(l, p.yzw);
  float twoHL = 2.0 * H * L;

  dPos = -(p.yzw - twoHL * l);

  float rOverS = r / S;
  vec3 dr = rOverS * vec3(r2 * pos.x, r2 * pos.y, D * pos.z);
  float r2OverS2 = r2 / (S * S);
  float hCoeff = 3.0 * a2 * pos.z * pos.z - r2 * r2;
  vec3 dH = r2OverS2 * (hCoeff * dr - vec3(0.0, 0.0, 2.0 * a2 * r * pos.z));

  float Cr = (p.y * (pos.x - 2.0 * r * l.x) + p.z * (pos.y - 2.0 * r * l.y)) / D - (p.w * l.z) / r;
  vec3 Q = vec3((r * p.y - a * p.z) / D, (a * p.y + r * p.z) / D, p.w / r) + Cr * dr;

  dP = -(L * L) * dH - twoHL * Q;
}

vec3 planckRGB(float tempK) {
  float T = clamp(tempK, 850.0, 38000.0);
  const float c2 = 1.438776877e7;
  const float lam[8] = float[8](420.0, 455.0, 490.0, 525.0, 560.0, 595.0, 630.0, 665.0);
  const float cx[8] = float[8](0.1344, 0.3187, 0.0320, 0.1096, 0.5945, 1.0567, 0.6424, 0.1152);
  const float cy[8] = float[8](0.0040, 0.0480, 0.2080, 0.7932, 0.9950, 0.6949, 0.2650, 0.0416);
  const float cz[8] = float[8](0.6456, 1.6692, 0.4652, 0.0573, 0.0039, 0.0010, 0.0000, 0.0000);
  vec3 xyz = vec3(0.0);
  for (int i = 0; i < 8; i++) {
    float l = lam[i] * 1e-3;
    float l5 = l * l * l * l * l;
    float ex = min(55.0, c2 / (lam[i] * T));
    float B = 1.0 / (l5 * (exp(ex) - 1.0));
    xyz += B * vec3(cx[i], cy[i], cz[i]);
  }
  vec3 rgb = vec3(
    3.2406 * xyz.x - 1.5372 * xyz.y - 0.4986 * xyz.z,
    -0.9689 * xyz.x + 1.8758 * xyz.y + 0.0415 * xyz.z,
    0.0557 * xyz.x - 0.2040 * xyz.y + 1.0570 * xyz.z
  );
  rgb = max(rgb, vec3(0.0));
  return rgb / max(1e-6, max(rgb.r, max(rgb.g, rgb.b)));
}

float hash31(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.yzx + 33.33);
  return fract((p.x + p.y) * p.z);
}

vec3 hash33(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}

float noise3(vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  vec3 u = f * f * (3.0 - 2.0 * f);
  float n000 = hash31(i + vec3(0.0, 0.0, 0.0));
  float n100 = hash31(i + vec3(1.0, 0.0, 0.0));
  float n010 = hash31(i + vec3(0.0, 1.0, 0.0));
  float n110 = hash31(i + vec3(1.0, 1.0, 0.0));
  float n001 = hash31(i + vec3(0.0, 0.0, 1.0));
  float n101 = hash31(i + vec3(1.0, 0.0, 1.0));
  float n011 = hash31(i + vec3(0.0, 1.0, 1.0));
  float n111 = hash31(i + vec3(1.0, 1.0, 1.0));
  float nx00 = mix(n000, n100, u.x);
  float nx10 = mix(n010, n110, u.x);
  float nx01 = mix(n001, n101, u.x);
  float nx11 = mix(n011, n111, u.x);
  return mix(mix(nx00, nx10, u.y), mix(nx01, nx11, u.y), u.z);
}

float fbm3(vec3 p) {
  float v = 0.0;
  float a = 0.5;
  mat3 rot = mat3(
    0.80, 0.60, 0.00,
    -0.60, 0.80, 0.00,
    0.00, 0.00, 1.00
  );
  for (int i = 0; i < 4; i++) {
    v += a * noise3(p);
    p = rot * p * 2.07 + vec3(17.1, 31.7, 11.3);
    a *= 0.5;
  }
  return v;
}

vec3 starTier(vec3 d, float scale, float threshold, float baseBoost, float pixelFootprint) {
  vec3 sp = d * scale;
  vec3 cell = floor(sp);
  vec3 f = fract(sp);
  vec3 h = hash33(cell + scale * 0.17);
  if (h.x <= threshold) return vec3(0.0);
  vec3 center = 0.20 + 0.60 * hash33(cell + 19.7 + scale * 0.31);
  float dist = length(f - center);
  float sigma = max(0.055, min(0.24, pixelFootprint * scale * 0.65));
  float mag = smoothstep(threshold, 1.0, h.x);
  float flux = (0.18 + 3.4 * mag * mag * mag) * baseBoost;
  float areaComp = clamp(0.085 / sigma, 0.35, 2.2);
  float core = exp(-(dist * dist) / (2.0 * sigma * sigma));
  float temp = mix(3400.0, 18500.0, h.y);
  return planckRGB(temp) * core * flux * areaComp;
}

vec3 sampleCosmos(vec3 dir, float skyRedshift, float pixelFootprint) {
  vec3 d = normalize(dir);
  vec3 galN = normalize(vec3(-0.32, 0.16, 0.933));
  vec3 galU = normalize(cross(vec3(0.0, 0.0, 1.0), galN));
  vec3 galV = cross(galN, galU);

  float lat = dot(d, galN);
  float lon = atan(dot(d, galV), dot(d, galU));
  vec3 gCoord = vec3(dot(d, galU), dot(d, galV), lat * 5.2);

  float bandWide = exp(-lat * lat * 16.0);
  float bandCore = exp(-lat * lat * 72.0);
  float bulge = exp(-lat * lat * 24.0) * pow(max(1e-4, 0.5 + 0.5 * cos(lon - 0.55)), 3.2);

  float cloud1 = fbm3(gCoord * 5.2 + vec3(1.2, 4.7, 0.3));
  float cloud2 = fbm3(gCoord * 13.5 + vec3(cloud1 * 1.4, -2.3, 1.8));
  float fineDust = fbm3(gCoord * 24.0 + vec3(-4.2, 3.1, 1.4));
  float dustRift = smoothstep(0.38, 0.68, fbm3(gCoord * 9.5 + vec3(-3.1, 2.5, 0.9)) * 0.65 + fineDust * 0.35);

  vec3 mwWarm = vec3(0.24, 0.175, 0.115) * bulge * (0.55 + 0.85 * cloud1);
  vec3 mwArm = vec3(0.042, 0.056, 0.092) * bandWide * smoothstep(0.26, 0.86, cloud1);
  vec3 mwRidge = vec3(0.22, 0.195, 0.165) * bandCore * smoothstep(0.30, 0.88, cloud2);
  float unresolvedStars = bandCore * (1.0 - 0.84 * dustRift) * smoothstep(0.45, 0.90, fineDust);
  vec3 milkyWay = (mwWarm + mwArm + mwRidge) * (1.0 - 0.88 * dustRift * bandCore)
                + unresolvedStars * vec3(0.18, 0.165, 0.145);

  float nebA = smoothstep(0.62, 0.92, fbm3(d * 4.5 + vec3(4.1, -1.7, 2.9)));
  float nebB = smoothstep(0.66, 0.94, fbm3(d * 6.2 + vec3(-2.4, 3.8, -1.2)));
  vec3 nebula = nebA * vec3(0.014, 0.032, 0.058) * (0.35 + 0.65 * bandWide)
              + nebB * vec3(0.055, 0.020, 0.028) * bandWide;

  vec3 stars = starTier(d, 56.0, 0.935, 1.45, pixelFootprint)
             + starTier(d, 138.0, 0.905, 0.85, pixelFootprint)
             + starTier(d, 275.0, 0.865, 0.40, pixelFootprint);
  stars *= (1.0 + bandCore * (1.0 - 0.80 * dustRift) * 1.9);

  vec3 baseSpace = vec3(0.00028, 0.00042, 0.00085);
  vec3 col = baseSpace + (milkyWay + nebula) * uSkyBoost + stars;

  float g = clamp(skyRedshift, 0.25, 6.0);
  if (abs(g - 1.0) > 0.03) {
    vec3 shiftTint = planckRGB(6200.0 * g);
    float boost = pow(max(0.1, g), 2.5);
    col = mix(col, col * shiftTint * boost, clamp(abs(g - 1.0) * 0.95, 0.0, 1.0));
  }
  return col;
}

float fbm2(vec3 p) {
  float v = 0.5 * noise3(p);
  p = mat3(0.80, 0.60, 0.0, -0.60, 0.80, 0.0, 0.0, 0.0, 1.0) * p * 2.07 + vec3(17.1, 31.7, 11.3);
  return v + 0.25 * noise3(p);
}

float diskFilamentPattern(vec3 pos, float r, float rIsco, float a, float t, float turb, bool fastVol) {
  float phi = atan(pos.y, pos.x);
  float logR = log(max(1.05, r));
  float om = 1.0 / (pow(max(r, 1.15), 1.5) + a);

  float cycleSpeed = 0.075;
  float ph0 = fract(t * cycleSpeed);
  float ph1 = fract(t * cycleSpeed + 0.5);
  float w0 = 1.0 - abs(2.0 * ph0 - 1.0);
  float w1 = 1.0 - abs(2.0 * ph1 - 1.0);

  float twist0 = phi - om * ph0 * 24.0 + logR * (3.8 + 1.4 * a);
  float twist1 = phi - om * ph1 * 24.0 + logR * (3.8 + 1.4 * a);

  vec3 q0 = vec3(cos(twist0) * 1.9, sin(twist0) * 1.9, logR * 5.6 + pos.z * 2.4);
  vec3 q1 = vec3(cos(twist1) * 1.9, sin(twist1) * 1.9, logR * 5.6 + pos.z * 2.4);

  if (fastVol) {
    float b0 = fbm2(q0);
    float b1 = fbm2(q1);
    float b = b0 * w0 + b1 * w1;
    return mix(0.62, 0.22 + 1.15 * smoothstep(0.18, 0.72, b), turb);
  }

  float n0 = fbm3(q0);
  float n1 = fbm3(q1);
  float base = n0 * w0 + n1 * w1;

  float fine0 = fbm3(q0 * 2.45 + vec3(base * 1.7, -base * 1.2, logR * 3.4));
  float fine1 = fbm3(q1 * 2.45 + vec3(base * 1.7, -base * 1.2, logR * 3.4));
  float fine = fine0 * w0 + fine1 * w1;

  float lane0 = fbm2(q0 * 1.55 + vec3(0.0, 0.0, logR * 8.0));
  float lane1 = fbm2(q1 * 1.55 + vec3(0.0, 0.0, logR * 8.0));
  float darkLane = smoothstep(0.22, 0.52, lane0 * w0 + lane1 * w1);

  float strands = smoothstep(0.26, 0.84, base * 0.52 + fine * 0.56);
  float ridges = 1.0 - abs(2.0 * fine - 1.0);
  ridges = pow(clamp(ridges, 1e-4, 1.0), 2.8);

  return mix(0.65, 0.14 + 1.05 * strands * (0.40 + 0.80 * darkLane) + 0.85 * ridges, turb);
}

vec4 diskFourVel(vec3 pos, float r, float rIsco, float rPlus, float a, float H, vec3 l) {
  float om = 1.0 / (pow(max(r, 1.05), 1.5) + a);
  if (r >= rIsco * 0.97) {
    vec4 uRaw = vec4(1.0, -om * pos.y, om * pos.x, 0.0);
    float lu = uRaw.x + dot(l, uRaw.yzw);
    float n2 = -uRaw.x * uRaw.x + dot(uRaw.yzw, uRaw.yzw) + 2.0 * H * lu * lu;
    if (n2 < -1e-5) return uRaw * inversesqrt(-n2);
  }
  float beta = sqrt(2.0 * H);
  float alpha = 1.0 / (1.0 + beta) + beta;
  float plungeFrac = clamp((rIsco - r) / max(0.18, rIsco - rPlus), 0.0, 1.0);
  float swirl = (1.0 - 0.55 * plungeFrac) * om;
  vec4 uRaw = vec4(
    alpha,
    -beta * l.x * plungeFrac - swirl * pos.y,
    -beta * l.y * plungeFrac + swirl * pos.x,
    -beta * l.z * plungeFrac
  );
  float lu = uRaw.x + dot(l, uRaw.yzw);
  float n2 = -uRaw.x * uRaw.x + dot(uRaw.yzw, uRaw.yzw) + 2.0 * H * lu * lu;
  if (n2 < -1e-5) return uRaw * inversesqrt(-n2);
  return vec4(alpha, -beta * l);
}

void evaluateDiskEmission(
  vec3 pos,
  vec4 pCov,
  float r,
  float rIsco,
  float rPlus,
  float a,
  float H,
  vec3 l,
  bool fastVol,
  out vec3 emission,
  out float density,
  out float isPlunging
) {
  float rOuter = mix(rIsco + 1.4, 14.5, uDiskRadiusFrac);
  float rFadeStart = mix(rIsco + 0.5, 9.2, uDiskRadiusFrac);
  float innerSoft = smoothstep(rPlus * 1.05, rIsco * 1.03, r);
  float iscoJump = smoothstep(rIsco * 0.94, rIsco * 1.08, r);
  float outerFade = 1.0 - smoothstep(rFadeStart, rOuter, r);
  float radialEnv = (0.12 * innerSoft + 0.88 * iscoJump) * outerFade * uDiskOpacity;
  isPlunging = 1.0 - iscoJump;

  float pattern = diskFilamentPattern(pos, r, rIsco, a, uTime, uDiskTurb, fastVol);
  vec4 uDisk = diskFourVel(pos, r, rIsco, rPlus, a, H, l);
  float g = clamp(1.0 / max(1e-4, -dot(pCov, uDisk)), 0.12, 4.5);

  float ratio = rIsco / max(rIsco * 1.001, r);
  float ntProfile = pow(max(1e-4, ratio), 0.78) * pow(max(0.06, 1.0 - sqrt(min(0.99, ratio * 0.95))), 0.25);
  float tempEmit = (uDiskTemp * 0.56) * (0.28 + 1.75 * ntProfile) * (0.68 + 0.52 * pattern);
  float tempObs = tempEmit * g;
  vec3 bb = planckRGB(tempObs);

  float beam = pow(max(0.1, g), 4.0);
  float innerBoost = 1.0 + 0.95 * exp(-pow((r - rIsco * 1.14) / max(0.38, rIsco * 0.26), 2.0));

  density = radialEnv * (0.30 + 0.70 * pattern);
  emission = bb * beam * radialEnv * pattern * innerBoost * uDiskIntensity * 0.52;
}

float linearizeDepth(float depth) {
  float z = depth * 2.0 - 1.0;
  return (2.0 * uNear * uFar) / max(1e-5, uFar + uNear - z * (uFar - uNear));
}

float ign(vec2 fragCoord) {
  return fract(52.9829189 * fract(dot(fragCoord, vec2(0.06711056, 0.00583715))));
}

struct TraceResult {
  vec3 color;
  vec3 escapeDir;
  float skyRedshift;
  float transmittance;
  float rMin;
  bool escaped;
  bool captured;
};

TraceResult traceRay(vec2 uvSample, float fgRayDist, vec4 fgSample, bool hasFg, bool hasFgAlpha, float jitterVal) {
  vec2 ndc = uvSample * 2.0 - 1.0;
  float aspect = uResolution.x / max(1.0, uResolution.y);
  vec3 dirLocal = normalize(vec3(ndc.x * aspect * uFovTan, ndc.y * uFovTan, 1.0));

  vec4 kContra = uTetrad0 - dirLocal.x * uTetrad1 - dirLocal.y * uTetrad2 - dirLocal.z * uTetrad3;
  float r0, H0;
  vec3 l0;
  kerrMetric(uCamPosKerr, uSpin, r0, H0, l0);
  float lk0 = kContra.x + dot(l0, kContra.yzw);
  vec4 p = vec4(-kContra.x + 2.0 * H0 * lk0, kContra.yzw + 2.0 * H0 * lk0 * l0);
  vec3 pos = uCamPosKerr;

  float rPlus = kerrHorizon(uSpin);
  float rIsco = kerrIsco(uSpin);
  bool plungingInside = r0 <= rPlus * 1.06;
  float rCap = plungingInside ? max(0.32, min(rPlus * 0.74, r0 * 0.76)) : rPlus * 1.04;
  float escapeR = max(85.0, r0 * 1.75);
  float diskMaxR = mix(rIsco + 1.4, 14.5, uDiskRadiusFrac);

  vec3 accum = vec3(0.0);
  float transmittance = 1.0;
  bool captured = false;
  bool escaped = false;
  bool fgDone = !hasFg;
  float marchDist = 0.0;
  float rMin = r0;

  for (int i = 0; i < 640; i++) {
    if (i >= uMaxSteps) break;
    float r = kerrRadius(pos, uSpin);
    rMin = min(rMin, r);
    if (r <= rCap) {
      captured = true;
      break;
    }
    if (r >= escapeR) {
      escaped = true;
      break;
    }

    float pMag = length(p.yzw);
    if ((pMag > 140.0 && r < rPlus * 1.65) || pMag > 2e4) {
      captured = true;
      break;
    }

    vec3 k1x, k1p, k2x, k2p, k3x, k3p, k4x, k4p;
    kerrRhs(pos, p, uSpin, k1x, k1p);

    float distH = max(0.012, abs(r - rPlus));
    float velMag = max(1e-3, length(k1x));
    float forceMag = max(1e-4, length(k1p));
    float diskHNow = 0.042 + 0.026 * pow(max(1e-4, r - rIsco * 0.85), 0.78);
    float maxDx = min(uStepScale * r, 0.30 * distH + 0.022);
    if (uDiskOpacity > 0.002 && r < diskMaxR + 0.3 && abs(pos.z) < diskHNow * 2.5) {
      maxDx = min(maxDx, diskHNow * 0.68);
    }
    float hPos = maxDx / velMag;
    float hMom = (0.17 * max(1e-3, pMag)) / forceMag;
    float h = clamp(min(hPos, hMom), 0.0012, 320.0);
    if (i == 0) h *= (0.95 + 0.08 * jitterVal);

    vec3 prevPos = pos;
    vec4 prevP = p;

    vec3 pos2 = pos + 0.5 * h * k1x;
    if (kerrRadius(pos2, uSpin) <= rCap) { captured = true; break; }
    kerrRhs(pos2, vec4(p.x, p.yzw + 0.5 * h * k1p), uSpin, k2x, k2p);

    vec3 pos3 = pos + 0.5 * h * k2x;
    if (kerrRadius(pos3, uSpin) <= rCap) { captured = true; break; }
    kerrRhs(pos3, vec4(p.x, p.yzw + 0.5 * h * k2p), uSpin, k3x, k3p);

    vec3 pos4 = pos + h * k3x;
    if (kerrRadius(pos4, uSpin) <= rCap) { captured = true; break; }
    kerrRhs(pos4, vec4(p.x, p.yzw + h * k3p), uSpin, k4x, k4p);

    pos += (h / 6.0) * (k1x + 2.0 * k2x + 2.0 * k3x + k4x);
    p.yzw += (h / 6.0) * (k1p + 2.0 * k2p + 2.0 * k3p + k4p);

    float rNew = kerrRadius(pos, uSpin);
    rMin = min(rMin, rNew);
    if (rNew <= rCap || (!plungingInside && rNew < rPlus * 1.04)) {
      captured = true;
      break;
    }
    if (!plungingInside && rNew < rPlus * 1.45) {
      float rmCheck, HmCheck;
      vec3 lmCheck;
      kerrMetric(pos, uSpin, rmCheck, HmCheck, lmCheck);
      float LCheck = -p.x + dot(lmCheck, p.yzw);
      float nullErr = abs(0.5 * (-p.x * p.x + dot(p.yzw, p.yzw)) - HmCheck * LCheck * LCheck);
      if (nullErr > 0.15) {
        captured = true;
        break;
      }
    }

    float stepDist = length(pos - prevPos);
    if (!fgDone && marchDist + stepDist >= fgRayDist) {
      accum += transmittance * fgSample.rgb;
      transmittance *= (1.0 - clamp(fgSample.a, 0.0, 1.0));
      fgDone = true;
      if (transmittance < 0.008) break;
    }
    marchDist += stepDist;

    if (uDiskOpacity > 0.002 && uDiskIntensity > 0.001) {
      vec3 midPos = 0.5 * (prevPos + pos);
      float rMid = kerrRadius(midPos, uSpin);
      float diskH = 0.042 + 0.026 * pow(max(1e-4, rMid - rIsco * 0.85), 0.78);

      if (rMid > rPlus * 1.05 && rMid < diskMaxR && abs(midPos.z) < diskH * 2.2) {
        float zNorm = midPos.z / diskH;
        float vertProfile = exp(-zNorm * zNorm * 1.85);
        if (vertProfile > 0.02) {
          float rm, Hm;
          vec3 lm;
          kerrMetric(midPos, uSpin, rm, Hm, lm);
          vec3 emit;
          float dens, isPlunging;
          evaluateDiskEmission(midPos, 0.5 * (prevP + p), rm, rIsco, rPlus, uSpin, Hm, lm, true, emit, dens, isPlunging);
          float ds = min(stepDist, diskH * 1.4);
          float absScale = mix(2.4, 0.45, isPlunging);
          float tau = dens * vertProfile * ds * absScale;
          accum += transmittance * emit * vertProfile * ds * 0.72;
          transmittance *= exp(-tau);
        }
      }

      if ((prevPos.z > 0.0 && pos.z <= 0.0) || (prevPos.z < 0.0 && pos.z >= 0.0)) {
        float f = prevPos.z / (prevPos.z - pos.z);
        vec3 crossPos = mix(prevPos, pos, f);
        float rc = kerrRadius(crossPos, uSpin);
        if (rc > rPlus * 1.05 && rc < diskMaxR) {
          vec4 cp = mix(prevP, p, f);
          float rm, Hm;
          vec3 lm;
          kerrMetric(crossPos, uSpin, rm, Hm, lm);
          vec3 emit;
          float dens, isPlunging;
          evaluateDiskEmission(crossPos, cp, rm, rIsco, rPlus, uSpin, Hm, lm, false, emit, dens, isPlunging);
          float absStrength = mix(9.0, 0.42, isPlunging);
          accum += transmittance * emit;
          transmittance *= exp(-dens * absStrength);
        }
      }
    }

    if (transmittance < 0.004) break;
  }

  TraceResult res;
  res.color = accum;
  res.transmittance = transmittance;
  res.rMin = rMin;
  res.escaped = escaped;
  res.captured = captured;
  res.escapeDir = vec3(0.0, 1.0, 0.0);
  res.skyRedshift = 1.0;

  if (escaped && !captured) {
    vec3 kdx, kdp;
    kerrRhs(pos, p, uSpin, kdx, kdp);
    res.escapeDir = normalize(kdx);
    res.skyRedshift = 1.0 / max(0.08, -p.x);
  }
  if (!hasFg && hasFgAlpha && !captured) {
    res.color += res.transmittance * fgSample.rgb;
  }
  return res;
}

void main() {
  vec4 fgSample = texture(uFgColor, vUv);
  float fgRawDepth = texture(uFgDepth, vUv).r;
  bool hasFg = fgRawDepth < 0.9999;
  bool hasFgAlpha = !hasFg && (fgSample.a > 0.004 || max(fgSample.r, max(fgSample.g, fgSample.b)) > 0.004);
  vec2 ndc = vUv * 2.0 - 1.0;
  float aspect = uResolution.x / max(1.0, uResolution.y);
  vec3 dir0 = normalize(vec3(ndc.x * aspect * uFovTan, ndc.y * uFovTan, 1.0));
  float fgRayDist = hasFg ? linearizeDepth(fgRawDepth) / max(0.2, dir0.z) : 1e9;
  float jitter = ign(gl_FragCoord.xy);

  TraceResult primary = traceRay(vUv, fgRayDist, fgSample, hasFg, hasFgAlpha, jitter);
  float foot = length(fwidth(primary.escapeDir));
  float pixelFootprint = clamp(foot, 0.0008, 0.025);

  vec3 col = primary.color;
  if (primary.escaped && !primary.captured && primary.transmittance > 0.003) {
    col += primary.transmittance * sampleCosmos(primary.escapeDir, primary.skyRedshift, pixelFootprint);
  }

  float rPlus = kerrHorizon(uSpin);
  bool nearCritical = primary.rMin < rPlus * 2.65 && (!primary.captured || primary.rMin > rPlus * 1.02);
  if (uSuperSample > 1 && nearCritical && !hasFg) {
    vec2 px = 1.0 / max(vec2(1.0), uResolution);
    const vec2 offsets[3] = vec2[3](
      vec2(-0.375, 0.125),
      vec2(0.375, -0.125),
      vec2(0.125, 0.375)
    );
    vec3 sum = col;
    for (int s = 0; s < 3; s++) {
      TraceResult sub = traceRay(vUv + offsets[s] * px, 1e9, vec4(0.0), false, false, jitter);
      vec3 sc = sub.color;
      if (sub.escaped && !sub.captured && sub.transmittance > 0.003) {
        sc += sub.transmittance * sampleCosmos(sub.escapeDir, sub.skyRedshift, pixelFootprint);
      }
      sum += sc;
    }
    col = sum * 0.25;
  }

  if (uBgDim < 0.99 && !hasFg) {
    col *= uBgDim;
  }

  col *= (1.0 - uPlungeFade);
  fragColor = vec4(max(col, vec3(0.0)), 1.0);
}
`;

export const BLOOM_PREFILTER_FRAG = `
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uTex;
uniform float uThreshold;
uniform float uKnee;

void main() {
  vec3 c = texture(uTex, vUv).rgb;
  float br = max(c.r, max(c.g, c.b));
  float soft = clamp(br - uThreshold + uKnee, 0.0, 2.0 * uKnee);
  soft = (soft * soft) / max(1e-5, 4.0 * uKnee);
  float contrib = max(soft, br - uThreshold) / max(1e-5, br);
  fragColor = vec4(c * contrib, 1.0);
}
`;

export const BLOOM_DOWNSAMPLE_FRAG = `
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uTex;
uniform vec2 uTexelSize;

void main() {
  vec2 d = uTexelSize;
  vec3 a = texture(uTex, vUv + vec2(-d.x, -d.y)).rgb;
  vec3 b = texture(uTex, vUv + vec2( d.x, -d.y)).rgb;
  vec3 c = texture(uTex, vUv + vec2(-d.x,  d.y)).rgb;
  vec3 e = texture(uTex, vUv + vec2( d.x,  d.y)).rgb;
  vec3 m = texture(uTex, vUv).rgb;
  vec3 n = texture(uTex, vUv + vec2(0.0, -2.0 * d.y)).rgb;
  vec3 s = texture(uTex, vUv + vec2(0.0,  2.0 * d.y)).rgb;
  vec3 w = texture(uTex, vUv + vec2(-2.0 * d.x, 0.0)).rgb;
  vec3 r = texture(uTex, vUv + vec2( 2.0 * d.x, 0.0)).rgb;
  vec3 col = m * 0.25 + (a + b + c + e) * 0.125 + (n + s + w + r) * 0.0625;
  fragColor = vec4(col, 1.0);
}
`;

export const BLOOM_UPSAMPLE_FRAG = `
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uTex;
uniform sampler2D uBaseTex;
uniform vec2 uTexelSize;
uniform float uStretchX;
uniform float uWeight;

void main() {
  vec2 d = vec2(uTexelSize.x * uStretchX, uTexelSize.y);
  vec3 sum = texture(uTex, vUv).rgb * 4.0;
  sum += texture(uTex, vUv + vec2(-d.x, 0.0)).rgb * 2.0;
  sum += texture(uTex, vUv + vec2( d.x, 0.0)).rgb * 2.0;
  sum += texture(uTex, vUv + vec2(0.0, -d.y)).rgb * 2.0;
  sum += texture(uTex, vUv + vec2(0.0,  d.y)).rgb * 2.0;
  sum += texture(uTex, vUv + vec2(-d.x, -d.y)).rgb;
  sum += texture(uTex, vUv + vec2( d.x, -d.y)).rgb;
  sum += texture(uTex, vUv + vec2(-d.x,  d.y)).rgb;
  sum += texture(uTex, vUv + vec2( d.x,  d.y)).rgb;
  vec3 blurred = sum / 16.0;
  vec3 base = texture(uBaseTex, vUv).rgb;
  fragColor = vec4(base + blurred * uWeight, 1.0);
}
`;

export const COMPOSITE_FRAG = `
precision highp float;
in vec2 vUv;
out vec4 fragColor;
uniform sampler2D uScene;
uniform sampler2D uBloomTight;
uniform sampler2D uBloomWide;
uniform float uExposure;
uniform float uBloomStrength;

vec3 acesFitted(vec3 x) {
  const mat3 acesIn = mat3(
    0.59719, 0.07600, 0.02840,
    0.35458, 0.90834, 0.13383,
    0.04823, 0.01566, 0.83777
  );
  const mat3 acesOut = mat3(
     1.60475, -0.10208, -0.00327,
    -0.53108,  1.10813, -0.07276,
    -0.07367, -0.00605,  1.07602
  );
  vec3 v = acesIn * x;
  vec3 a = v * (v + 0.0245786) - 0.000090537;
  vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
  return clamp(acesOut * (a / b), 0.0, 1.0);
}

float ign(vec2 p) {
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}

void main() {
  vec2 centered = vUv - 0.5;
  float r2 = dot(centered, centered);
  vec2 caShift = centered * (0.0018 * r2);

  float scR = texture(uScene, vUv + caShift).r;
  float scG = texture(uScene, vUv).g;
  float scB = texture(uScene, vUv - caShift).b;
  vec3 hdr = vec3(scR, scG, scB);

  vec3 bloomTight = texture(uBloomTight, vUv).rgb;
  vec3 bloomWide = texture(uBloomWide, vUv).rgb;
  hdr += (bloomTight * 0.58 + bloomWide * 0.42) * uBloomStrength;

  float vig = 1.0 - smoothstep(0.30, 0.96, r2 * 1.45) * 0.22;
  hdr *= uExposure * vig;

  vec3 mapped = acesFitted(hdr);
  vec3 srgb = mix(
    mapped * 12.92,
    1.055 * pow(max(mapped, vec3(0.0)), vec3(1.0 / 2.4)) - 0.055,
    step(vec3(0.0031308), mapped)
  );

  float d1 = ign(gl_FragCoord.xy);
  float d2 = ign(gl_FragCoord.xy + vec2(17.0, 31.0));
  float triDither = (d1 + d2 - 1.0) / 255.0;
  fragColor = vec4(clamp(srgb + triDither, 0.0, 1.0), 1.0);
}
`;
