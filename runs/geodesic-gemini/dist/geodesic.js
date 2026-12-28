(function (globalScope) {

'use strict';

const THREE = globalScope.THREE;

function worldToKerr(v) {
  return [v[0], -v[2], v[1]];
}

function kerrToWorld(k) {
  return [k[0], k[2], -k[1]];
}

function sphericalToKerrSchild(r, theta, phi, a) {
  const sinT = Math.sin(theta);
  const cosT = Math.cos(theta);
  const rho = Math.sqrt(r * r + a * a);
  return [rho * sinT * Math.cos(phi), rho * sinT * Math.sin(phi), r * cosT];
}

function clampSpin(a) {
  return Math.max(0, Math.min(0.998, a));
}

function kerrHorizonRadius(a) {
  const s = clampSpin(a);
  return 1 + Math.sqrt(Math.max(0, 1 - s * s));
}

function kerrInnerHorizonRadius(a) {
  const s = clampSpin(a);
  return 1 - Math.sqrt(Math.max(0, 1 - s * s));
}

function kerrIscoRadius(a, prograde = true) {
  const s = clampSpin(a);
  const oneMinusA2 = Math.max(0, 1 - s * s);
  const z1 = 1 + Math.cbrt(oneMinusA2) * (Math.cbrt(1 + s) + Math.cbrt(1 - s));
  const z2 = Math.sqrt(3 * s * s + z1 * z1);
  const term = Math.sqrt(Math.max(0, (3 - z1) * (3 + z1 + 2 * z2)));
  return prograde ? 3 + z2 - term : 3 + z2 + term;
}

function kerrPhotonOrbitRadius(a, prograde = true) {
  const s = clampSpin(a);
  const sign = prograde ? -1 : 1;
  return 2 * (1 + Math.cos((2 / 3) * Math.acos(sign * s)));
}

function kerrRadius(x, y, z, a) {
  const a2 = a * a;
  const rho2 = x * x + y * y + z * z;
  const u = rho2 - a2;
  const r2 = 0.5 * (u + Math.sqrt(u * u + 4 * a2 * z * z));
  return Math.sqrt(Math.max(r2, 1e-12));
}

function kerrMetric(x, y, z, a) {
  const r = kerrRadius(x, y, z, a);
  const r2 = r * r;
  const a2 = a * a;
  const D = r2 + a2;
  const S = r2 * r2 + a2 * z * z;
  const H = (r2 * r) / S;
  const lx = (r * x + a * y) / D;
  const ly = (r * y - a * x) / D;
  const lz = z / r;
  return { r, r2, D, S, H, lx, ly, lz };
}

function metricDot(u, v, m) {
  const lu = u[0] + m.lx * u[1] + m.ly * u[2] + m.lz * u[3];
  const lv = v[0] + m.lx * v[1] + m.ly * v[2] + m.lz * v[3];
  return -u[0] * v[0] + u[1] * v[1] + u[2] * v[2] + u[3] * v[3] + 2 * m.H * lu * lv;
}

function lowerIndex(u, m) {
  const lu = u[0] + m.lx * u[1] + m.ly * u[2] + m.lz * u[3];
  const h2 = 2 * m.H * lu;
  return [
    -u[0] + h2,
    u[1] + h2 * m.lx,
    u[2] + h2 * m.ly,
    u[3] + h2 * m.lz,
  ];
}

function kerrHamiltonian(pos, p, a) {
  const m = kerrMetric(pos[0], pos[1], pos[2], a);
  const L = -p[0] + m.lx * p[1] + m.ly * p[2] + m.lz * p[3];
  return 0.5 * (-p[0] * p[0] + p[1] * p[1] + p[2] * p[2] + p[3] * p[3]) - m.H * L * L;
}

function kerrGeodesicRhs(pos, p, a) {
  const x = pos[0];
  const y = pos[1];
  const z = pos[2];
  const m = kerrMetric(x, y, z, a);
  const { r, r2, D, S, H, lx, ly, lz } = m;
  const a2 = a * a;
  const L = -p[0] + lx * p[1] + ly * p[2] + lz * p[3];
  const twoHL = 2 * H * L;

  const dPos = [
    -(p[1] - twoHL * lx),
    -(p[2] - twoHL * ly),
    -(p[3] - twoHL * lz),
  ];

  const rOverS = r / S;
  const drdx = rOverS * r2 * x;
  const drdy = rOverS * r2 * y;
  const drdz = rOverS * (r2 + a2) * z;

  const r2OverS2 = (r2) / (S * S);
  const hCoeff = 3 * a2 * z * z - r2 * r2;
  const dHdx = r2OverS2 * hCoeff * drdx;
  const dHdy = r2OverS2 * hCoeff * drdy;
  const dHdz = r2OverS2 * (hCoeff * drdz - 2 * a2 * r * z);

  const Cr = (p[1] * (x - 2 * r * lx) + p[2] * (y - 2 * r * ly)) / D - (p[3] * lz) / r;
  const Qx = (r * p[1] - a * p[2]) / D + Cr * drdx;
  const Qy = (a * p[1] + r * p[2]) / D + Cr * drdy;
  const Qz = p[3] / r + Cr * drdz;

  const L2 = L * L;
  const dP = [
    -L2 * dHdx - twoHL * Qx,
    -L2 * dHdy - twoHL * Qy,
    -L2 * dHdz - twoHL * Qz,
  ];
  return { dPos, dP, r, H };
}

function observerFourVelocity(pos, a, infallBlend = 0) {
  const m = kerrMetric(pos[0], pos[1], pos[2], a);
  const { r, r2, H, lx, ly, lz } = m;
  const a2 = a * a;
  const rPlus = kerrHorizonRadius(a);

  const beta = Math.sqrt(2 * H);
  const alpha = 1 / (1 + beta) + beta;
  const uPlunge = [alpha, -beta * lx, -beta * ly, -beta * lz];

  if (r <= rPlus + 0.002 || infallBlend >= 0.999) {
    return uPlunge;
  }

  const cosTheta = Math.max(-1, Math.min(1, pos[2] / r));
  const sin2Theta = Math.max(0, 1 - cosTheta * cosTheta);
  const delta = Math.max(1e-5, r2 - 2 * r + a2);
  const denom = (r2 + a2) * (r2 + a2) - a2 * delta * sin2Theta;
  const omega = (2 * a * r) / Math.max(1e-6, denom);

  const uZamoRaw = [1, -omega * pos[1], omega * pos[0], 0];
  const normZ = metricDot(uZamoRaw, uZamoRaw, m);
  if (normZ >= -1e-6) {
    return uPlunge;
  }
  const invZ = 1 / Math.sqrt(-normZ);
  const uZamo = [uZamoRaw[0] * invZ, uZamoRaw[1] * invZ, uZamoRaw[2] * invZ, 0];

  const t = Math.max(0, Math.min(1, infallBlend));
  if (t <= 1e-6) return uZamo;

  const blend = [
    uZamo[0] * (1 - t) + uPlunge[0] * t,
    uZamo[1] * (1 - t) + uPlunge[1] * t,
    uZamo[2] * (1 - t) + uPlunge[2] * t,
    uZamo[3] * (1 - t) + uPlunge[3] * t,
  ];
  const n2 = metricDot(blend, blend, m);
  if (n2 >= -1e-6) return uPlunge;
  const invB = 1 / Math.sqrt(-n2);
  return [blend[0] * invB, blend[1] * invB, blend[2] * invB, blend[3] * invB];
}

function buildCameraTetrad(pos, right, up, fwd, uObs, a) {
  const m = kerrMetric(pos[0], pos[1], pos[2], a);
  const e0 = [...uObs];

  const lift = (v) => [0, v[0], v[1], v[2]];
  const sub = (u, v, s) => [u[0] - s * v[0], u[1] - s * v[1], u[2] - s * v[2], u[3] - s * v[3]];
  const normalizeSpace = (v) => {
    const n2 = metricDot(v, v, m);
    const inv = 1 / Math.sqrt(Math.max(1e-12, n2));
    return [v[0] * inv, v[1] * inv, v[2] * inv, v[3] * inv];
  };

  let v3 = lift(fwd);
  v3 = sub(v3, e0, -metricDot(v3, e0, m));
  const e3 = normalizeSpace(v3);

  let v1 = lift(right);
  v1 = sub(v1, e0, -metricDot(v1, e0, m));
  v1 = sub(v1, e3, metricDot(v1, e3, m));
  const e1 = normalizeSpace(v1);

  let v2 = lift(up);
  v2 = sub(v2, e0, -metricDot(v2, e0, m));
  v2 = sub(v2, e3, metricDot(v2, e3, m));
  v2 = sub(v2, e1, metricDot(v2, e1, m));
  const e2 = normalizeSpace(v2);

  return [e0, e1, e2, e3];
}

function initializePhoton(pos, dirLocal, tetrad, a) {
  const [e0, e1, e2, e3] = tetrad;
  const nx = dirLocal[0];
  const ny = dirLocal[1];
  const nz = dirLocal[2];
  const kContra = [
    e0[0] - nx * e1[0] - ny * e2[0] - nz * e3[0],
    e0[1] - nx * e1[1] - ny * e2[1] - nz * e3[1],
    e0[2] - nx * e1[2] - ny * e2[2] - nz * e3[2],
    e0[3] - nx * e1[3] - ny * e2[3] - nz * e3[3],
  ];
  const m = kerrMetric(pos[0], pos[1], pos[2], a);
  const p = lowerIndex(kContra, m);
  return { pos: [pos[0], pos[1], pos[2]], p };
}

function diskFourVelocity(pos, a) {
  const m = kerrMetric(pos[0], pos[1], pos[2], a);
  const r = m.r;
  const rIsco = kerrIscoRadius(a, true);
  const omega = 1 / (Math.pow(r, 1.5) + a);

  if (r >= rIsco * 0.98) {
    const uRaw = [1, -omega * pos[1], omega * pos[0], 0];
    const n2 = metricDot(uRaw, uRaw, m);
    if (n2 < -1e-6) {
      const inv = 1 / Math.sqrt(-n2);
      return [uRaw[0] * inv, uRaw[1] * inv, uRaw[2] * inv, 0];
    }
  }

  const beta = Math.sqrt(2 * m.H);
  const alpha = 1 / (1 + beta) + beta;
  const plungeFrac = Math.max(0, Math.min(1, (rIsco - r) / Math.max(0.2, rIsco - kerrHorizonRadius(a))));
  const swirl = (1 - 0.55 * plungeFrac) * omega;
  const uRaw = [
    alpha,
    -beta * m.lx * plungeFrac - swirl * pos[1],
    -beta * m.ly * plungeFrac + swirl * pos[0],
    -beta * m.lz * plungeFrac,
  ];
  const n2 = metricDot(uRaw, uRaw, m);
  if (n2 < -1e-6) {
    const inv = 1 / Math.sqrt(-n2);
    return [uRaw[0] * inv, uRaw[1] * inv, uRaw[2] * inv, uRaw[3] * inv];
  }
  return [alpha, -beta * m.lx, -beta * m.ly, -beta * m.lz];
}

function computeRedshiftFactor(pCov, uEmit, uObs = null) {
  const eObs = uObs
    ? -(pCov[0] * uObs[0] + pCov[1] * uObs[1] + pCov[2] * uObs[2] + pCov[3] * uObs[3])
    : 1.0;
  const eEmit = -(pCov[0] * uEmit[0] + pCov[1] * uEmit[1] + pCov[2] * uEmit[2] + pCov[3] * uEmit[3]);
  if (eEmit <= 1e-6) return 0.05;
  return Math.max(0.05, Math.min(8.0, eObs / eEmit));
}

function traceGeodesic(camPos, dirLocal, tetrad, a, opts = {}) {
  const maxSteps = opts.maxSteps ?? 900;
  const stepScale = opts.stepScale ?? 0.05;
  const escapeRadius = opts.escapeRadius ?? Math.max(80, Math.hypot(camPos[0], camPos[1], camPos[2]) * 1.6);
  const recordTrail = opts.recordTrail ?? false;
  const trailStride = opts.trailStride ?? 1;
  const rPlus = kerrHorizonRadius(a);
  const startR = kerrRadius(camPos[0], camPos[1], camPos[2], a);
  const rCap = startR > rPlus * 1.03 ? rPlus * (opts.horizonPad ?? 1.015) : Math.max(0.35, Math.min(rPlus * 0.72, startR * 0.78));
  const diskOuter = opts.diskOuter ?? 24.0;
  const diskInner = kerrIscoRadius(a, true);

  const init = initializePhoton(camPos, dirLocal, tetrad, a);
  const pos = init.pos;
  const p = init.p;
  let rMin = startR;
  let maxNullDrift = Math.abs(kerrHamiltonian(pos, p, a));
  const diskCrossings = [];
  const trail = recordTrail ? [[pos[0], pos[1], pos[2]]] : [];

  for (let step = 0; step < maxSteps; step++) {
    const r = kerrRadius(pos[0], pos[1], pos[2], a);
    if (r < rMin) rMin = r;
    if (r <= rCap) {
      return { status: 'captured', steps: step, rMin, finalPos: pos, finalP: p, maxNullDrift, diskCrossings, trail };
    }
    if (r >= escapeRadius) {
      return { status: 'escaped', steps: step, rMin, finalPos: pos, finalP: p, maxNullDrift, diskCrossings, trail };
    }

    const pMag = Math.hypot(p[1], p[2], p[3]);
    if (!Number.isFinite(pMag) || pMag > 1e5) {
      return { status: 'captured', steps: step, rMin, finalPos: pos, finalP: p, maxNullDrift, diskCrossings, trail };
    }

    const distToHorizon = Math.max(0.025, Math.abs(r - rPlus));
    const h = Math.min(1.5, Math.max(0.002, stepScale * Math.min(r, 2.2 * distToHorizon + 0.15))) / Math.max(1.0, pMag * 0.25);

    const prevX = pos[0];
    const prevY = pos[1];
    const prevZ = pos[2];
    const prevP = [p[0], p[1], p[2], p[3]];

    const k1 = kerrGeodesicRhs(pos, p, a);
    const pos2 = [pos[0] + 0.5 * h * k1.dPos[0], pos[1] + 0.5 * h * k1.dPos[1], pos[2] + 0.5 * h * k1.dPos[2]];
    const p2 = [p[0], p[1] + 0.5 * h * k1.dP[0], p[2] + 0.5 * h * k1.dP[1], p[3] + 0.5 * h * k1.dP[2]];
    const k2 = kerrGeodesicRhs(pos2, p2, a);

    const pos3 = [pos[0] + 0.5 * h * k2.dPos[0], pos[1] + 0.5 * h * k2.dPos[1], pos[2] + 0.5 * h * k2.dPos[2]];
    const p3 = [p[0], p[1] + 0.5 * h * k2.dP[0], p[2] + 0.5 * h * k2.dP[1], p[3] + 0.5 * h * k2.dP[2]];
    const k3 = kerrGeodesicRhs(pos3, p3, a);

    const pos4 = [pos[0] + h * k3.dPos[0], pos[1] + h * k3.dPos[1], pos[2] + h * k3.dPos[2]];
    const p4 = [p[0], p[1] + h * k3.dP[0], p[2] + h * k3.dP[1], p[3] + h * k3.dP[2]];
    const k4 = kerrGeodesicRhs(pos4, p4, a);

    pos[0] += (h / 6) * (k1.dPos[0] + 2 * k2.dPos[0] + 2 * k3.dPos[0] + k4.dPos[0]);
    pos[1] += (h / 6) * (k1.dPos[1] + 2 * k2.dPos[1] + 2 * k3.dPos[1] + k4.dPos[1]);
    pos[2] += (h / 6) * (k1.dPos[2] + 2 * k2.dPos[2] + 2 * k3.dPos[2] + k4.dPos[2]);
    p[1] += (h / 6) * (k1.dP[0] + 2 * k2.dP[0] + 2 * k3.dP[0] + k4.dP[0]);
    p[2] += (h / 6) * (k1.dP[1] + 2 * k2.dP[1] + 2 * k3.dP[1] + k4.dP[1]);
    p[3] += (h / 6) * (k1.dP[2] + 2 * k2.dP[2] + 2 * k3.dP[2] + k4.dP[2]);

    const nullErr = Math.abs(kerrHamiltonian(pos, p, a));
    if (nullErr > maxNullDrift) maxNullDrift = nullErr;

    if ((prevZ > 0 && pos[2] <= 0) || (prevZ < 0 && pos[2] >= 0)) {
      const f = prevZ / (prevZ - pos[2]);
      const cx = prevX + f * (pos[0] - prevX);
      const cy = prevY + f * (pos[1] - prevY);
      const rc = kerrRadius(cx, cy, 0, a);
      if (rc >= diskInner * 0.9 && rc <= diskOuter) {
        const cp = [
          p[0],
          prevP[1] + f * (p[1] - prevP[1]),
          prevP[2] + f * (p[2] - prevP[2]),
          prevP[3] + f * (p[3] - prevP[3]),
        ];
        const uDisk = diskFourVelocity([cx, cy, 0], a);
        const g = computeRedshiftFactor(cp, uDisk);
        diskCrossings.push({ pos: [cx, cy, 0], r: rc, phi: Math.atan2(cy, cx), p: cp, g });
      }
    }

    if (recordTrail && step % trailStride === 0) {
      trail.push([pos[0], pos[1], pos[2]]);
    }
  }

  return { status: 'max_steps', steps: maxSteps, rMin, finalPos: pos, finalP: p, maxNullDrift, diskCrossings, trail };
}

function bardeenCriticalCurve(a, inclinationRad = Math.PI / 2, samples = 256) {
  const s = clampSpin(a);
  const sinI = Math.max(1e-5, Math.sin(inclinationRad));
  const cosI = Math.cos(inclinationRad);
  if (s < 1e-4) {
    const b = 3 * Math.sqrt(3);
    const pts = [];
    for (let i = 0; i < samples; i++) {
      const ang = (2 * Math.PI * i) / samples;
      pts.push({ alpha: b * Math.cos(ang), beta: b * Math.sin(ang) });
    }
    return pts;
  }

  const r1 = kerrPhotonOrbitRadius(s, true);
  const r2 = kerrPhotonOrbitRadius(s, false);
  const upper = [];
  const lower = [];
  const half = Math.max(16, Math.floor(samples / 2));
  for (let i = 0; i <= half; i++) {
    const t = i / half;
    const r0 = r1 + (r2 - r1) * t;
    const denom = s * (r0 - 1);
    if (Math.abs(denom) < 1e-8) continue;
    const xi = (r0 * r0 * (3 - r0) - s * s * (r0 + 1)) / denom;
    const eta = (r0 * r0 * r0 * (4 * s * s - r0 * (r0 - 3) * (r0 - 3))) / (denom * denom);
    const alpha = -xi / sinI;
    const beta2 = eta + s * s * cosI * cosI - (xi * xi * cosI * cosI) / (sinI * sinI);
    if (beta2 >= 0) {
      const beta = Math.sqrt(beta2);
      upper.push({ alpha, beta });
      lower.push({ alpha, beta: -beta });
    }
  }
  lower.reverse();
  return upper.concat(lower);
}

function novikovThorneTemperature(r, a, baseTemp = 6500) {
  const rIn = kerrIscoRadius(a, true);
  if (r <= rIn * 0.85) return baseTemp * 0.25;
  const ratio = rIn / Math.max(rIn * 1.001, r);
  const edge = Math.pow(Math.max(0.02, 1 - Math.sqrt(Math.min(0.995, ratio))), 0.25);
  const radial = Math.pow(ratio, 0.75);
  return baseTemp * radial * edge * 2.15;
}

const PLANCK_WAVELENGTHS_NM = [420, 455, 490, 525, 560, 595, 630, 665];
const CIE_X = [0.1344, 0.3187, 0.0320, 0.1096, 0.5945, 1.0567, 0.6424, 0.1152];
const CIE_Y = [0.0040, 0.0480, 0.2080, 0.7932, 0.9950, 0.6949, 0.2650, 0.0416];
const CIE_Z = [0.6456, 1.6692, 0.4652, 0.0573, 0.0039, 0.0010, 0.0000, 0.0000];

function planckBlackbodyLinearRGB(tempKelvin) {
  const T = Math.max(800, Math.min(40000, tempKelvin));
  const c2 = 1.438776877e7;
  let X = 0;
  let Y = 0;
  let Z = 0;
  for (let i = 0; i < 8; i++) {
    const lam = PLANCK_WAVELENGTHS_NM[i];
    const lam5 = Math.pow(lam * 1e-3, 5);
    const expo = Math.min(60, c2 / (lam * T));
    const B = 1 / (lam5 * (Math.exp(expo) - 1));
    X += B * CIE_X[i];
    Y += B * CIE_Y[i];
    Z += B * CIE_Z[i];
  }
  const r = Math.max(0, 3.2406 * X - 1.5372 * Y - 0.4986 * Z);
  const g = Math.max(0, -0.9689 * X + 1.8758 * Y + 0.0415 * Z);
  const b = Math.max(0, 0.0557 * X - 0.2040 * Y + 1.0570 * Z);
  const maxC = Math.max(1e-12, r, g, b);
  return [r / maxC, g / maxC, b / maxC];
}

function computeTelemetry(camPosWorld, a, infallBlend = 0) {
  const s = clampSpin(a);
  const posK = worldToKerr(camPosWorld);
  const m = kerrMetric(posK[0], posK[1], posK[2], s);
  const r = m.r;
  const rHorizon = kerrHorizonRadius(s);
  const rIsco = kerrIscoRadius(s, true);
  const uObs = observerFourVelocity(posK, s, infallBlend);
  const timeDilation = 1 / Math.max(1, uObs[0]);
  const redshiftZ = Math.max(0, uObs[0] - 1);

  const omegaKepler = 1 / (Math.pow(Math.max(r, rHorizon * 1.01), 1.5) + s);
  const delta = Math.max(1e-4, r * r - 2 * r + s * s);
  const vOrbitalRaw = (r * r - 2 * s * Math.sqrt(Math.max(0.01, r)) + s * s) / (Math.sqrt(delta) * (Math.pow(Math.max(r, 0.1), 1.5) + s));
  const vOrbital = Math.max(0, Math.min(0.999, Math.abs(vOrbitalRaw)));
  const vInfall = Math.min(0.999, Math.sqrt(Math.min(0.999, 2 * m.H)));
  const vOverC = vOrbital * (1 - infallBlend) + vInfall * infallBlend;

  return {
    r,
    rOverRs: r / 2,
    a: s,
    rHorizon,
    rIsco,
    omegaKepler,
    vOverC,
    redshiftZ,
    timeDilation,
  };
}

const FULLSCREEN_VERT = `
precision highp float;
in vec3 position;
out vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const GEODESIC_FRAG = `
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

const BLOOM_PREFILTER_FRAG = `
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

const BLOOM_DOWNSAMPLE_FRAG = `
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

const BLOOM_UPSAMPLE_FRAG = `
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

const COMPOSITE_FRAG = `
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

const FILM_DURATION = 84.0;
const ORBIT_TIME_SCALE = 1.8;

const FILM_ACTS = [
  { id: 1, name: 'Act I', subtitle: 'Quiet Approach & Lensing', start: 0.0, end: 20.0 },
  { id: 2, name: 'Act II', subtitle: 'Scale & Velocity', start: 20.0, end: 44.0 },
  { id: 3, name: 'Act III', subtitle: 'Frame Dragging & Photon Ring', start: 44.0, end: 65.0 },
  { id: 4, name: 'Act IV', subtitle: 'The Plunge', start: 65.0, end: 84.0 },
];

const CAMERA_PRESETS = {
  'deep-field': {
    label: 'Deep Field',
    r: 25.0,
    theta: 1.44,
    phi: -1.62,
    fov: 38,
    spin: 0.0,
    infallBlend: 0.0,
    diskIntensity: 0.95,
    diskOpacity: 1.0,
    skyBoost: 1.35,
  },
  'disk-plane': {
    label: 'Disk Plane',
    r: 13.0,
    theta: 1.49,
    phi: -1.15,
    fov: 46,
    spin: 0.65,
    infallBlend: 0.0,
    diskIntensity: 1.05,
    diskOpacity: 1.0,
    skyBoost: 1.0,
  },
  polar: {
    label: 'Polar View',
    r: 22.0,
    theta: 0.28,
    phi: -1.57,
    fov: 44,
    spin: 0.96,
    infallBlend: 0.0,
    diskIntensity: 1.05,
    diskOpacity: 1.0,
    skyBoost: 1.0,
  },
  'photon-skim': {
    label: 'Photon Skim',
    r: 4.5,
    theta: 1.38,
    phi: -1.52,
    fov: 54,
    spin: 0.998,
    infallBlend: 0.0,
    diskIntensity: 1.0,
    diskOpacity: 1.0,
    skyBoost: 1.05,
  },
  plunge: {
    label: 'Plunge',
    r: 1.32,
    theta: 1.36,
    phi: -1.42,
    fov: 90,
    spin: 0.998,
    infallBlend: 0.08,
    diskIntensity: 0.65,
    diskOpacity: 0.82,
    skyBoost: 1.45,
  },
};

function clamp01(x) {
  return Math.max(0, Math.min(1, x));
}

function smootherstep(a, b, x) {
  const t = clamp01((x - a) / Math.max(1e-6, b - a));
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function sampleSpline(keys, t) {
  if (t <= keys[0][0]) return keys[0][1];
  const last = keys.length - 1;
  if (t >= keys[last][0]) return keys[last][1];
  let i = 0;
  while (i < last - 1 && t > keys[i + 1][0]) i++;

  const t0 = keys[i][0];
  const t1 = keys[i + 1][0];
  const p0 = keys[i][1];
  const p1 = keys[i + 1][1];
  const dt = t1 - t0;
  const u = (t - t0) / dt;

  const m0 = i === 0
    ? (p1 - p0) / dt
    : (keys[i + 1][1] - keys[i - 1][1]) / (keys[i + 1][0] - keys[i - 1][0]);
  const m1 = i + 1 === last
    ? (p1 - p0) / dt
    : (keys[i + 2][1] - keys[i][1]) / (keys[i + 2][0] - keys[i][0]);

  const u2 = u * u;
  const u3 = u2 * u;
  const h00 = 2 * u3 - 3 * u2 + 1;
  const h10 = u3 - 2 * u2 + u;
  const h01 = -2 * u3 + 3 * u2;
  const h11 = u3 - u2;
  return h00 * p0 + h10 * dt * m0 + h01 * p1 + h11 * dt * m1;
}

function getProbeWorldPosition(time, spin) {
  const r = 11.4;
  const om = 1 / (Math.pow(r, 1.5) + spin);
  const phi = 0.62 + time * om * ORBIT_TIME_SCALE;
  const inc = 0.13;
  return [
    r * Math.cos(phi),
    r * Math.sin(inc) * Math.sin(phi) + 0.42,
    r * Math.sin(phi),
  ];
}

function getMoonWorldPosition(time, spin) {
  const r = 14.2;
  const om = 1 / (Math.pow(r, 1.5) + spin);
  const phi = 0.34 + time * om * ORBIT_TIME_SCALE;
  const inc = -0.10;
  return [
    r * Math.cos(phi),
    r * Math.sin(inc) * Math.sin(phi) - 0.38,
    r * Math.sin(phi),
  ];
}

function getActForTime(t) {
  for (const act of FILM_ACTS) {
    if (t >= act.start && t < act.end) return act;
  }
  return FILM_ACTS[FILM_ACTS.length - 1];
}

const KEY_R = [
  [0, 29.0],
  [5, 25.4],
  [12, 20.6],
  [20, 16.0],
  [25, 13.4],
  [30, 12.6],
  [38, 10.6],
  [44, 11.6],
  [51, 13.2],
  [57, 26.8],
  [61, 11.8],
  [65, 4.4],
  [69, 2.7],
  [73, 1.56],
  [76.4, 1.13],
  [78.5, 1.115],
  [84, 1.115],
];

const KEY_THETA = [
  [0, 1.44],
  [6, 1.40],
  [14, 1.36],
  [20, 1.40],
  [27, 1.44],
  [36, 1.495],
  [44, 1.43],
  [51, 1.38],
  [57, 0.28],
  [62, 1.24],
  [65, 1.39],
  [71, 1.36],
  [77, 1.34],
  [84, 1.34],
];

const KEY_PHI = [
  [0, -1.96],
  [5, -1.72],
  [12, -1.42],
  [20, -1.06],
  [27, -0.68],
  [36, -0.18],
  [44, 0.26],
  [51, 0.56],
  [57, 0.96],
  [62, 1.36],
  [65, 1.62],
  [72, 2.02],
  [78, 2.38],
  [84, 2.52],
];

const KEY_FOV = [
  [0, 35],
  [8, 39],
  [20, 44],
  [30, 46],
  [40, 50],
  [48, 45],
  [57, 44],
  [65, 56],
  [71, 68],
  [76.8, 96],
  [79, 104],
  [84, 104],
];

const KEY_SPIN = [
  [0, 0.0],
  [18, 0.04],
  [36, 0.16],
  [44, 0.20],
  [51.5, 0.998],
  [65, 0.998],
  [84, 0.998],
];

const KEY_ROLL = [
  [0, -0.04],
  [10, 0.02],
  [20, 0.06],
  [27, 0.12],
  [37, -0.18],
  [44, -0.06],
  [51, 0.04],
  [57, 0.08],
  [65, -0.07],
  [72, 0.06],
  [78, 0.16],
  [84, 0.16],
];

const KEY_YAW = [
  [0, -0.06],
  [8, -0.03],
  [20, 0.05],
  [26, 0.09],
  [35, -0.06],
  [44, 0.04],
  [51, 0.05],
  [57, 0.0],
  [65, 0.11],
  [69.0, 0.14],
  [73.5, Math.PI - 0.16],
  [77.2, Math.PI - 0.16],
  [84, Math.PI - 0.16],
];

const KEY_PITCH = [
  [0, 0.02],
  [12, 0.0],
  [26, -0.02],
  [38, -0.04],
  [51, 0.0],
  [57, 0.0],
  [65, -0.03],
  [70, 0.02],
  [73.5, 0.10],
  [77.2, 0.12],
  [84, 0.12],
];

const KEY_EXPOSURE = [
  [0, 1.18],
  [8, 1.08],
  [20, 1.04],
  [38, 0.86],
  [46, 0.98],
  [57, 1.04],
  [65, 0.92],
  [72, 0.98],
  [76.8, 1.16],
  [84, 1.16],
];

function normalize3(v) {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / len, v[1] / len, v[2] / len];
}

function cross3(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function rotateAroundAxis(v, axis, angle) {
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const dot = v[0] * axis[0] + v[1] * axis[1] + v[2] * axis[2];
  const cr = cross3(axis, v);
  return [
    v[0] * c + cr[0] * s + axis[0] * dot * (1 - c),
    v[1] * c + cr[1] * s + axis[1] * dot * (1 - c),
    v[2] * c + cr[2] * s + axis[2] * dot * (1 - c),
  ];
}

function evaluateFilmTimeline(rawTime) {
  const t = Math.max(0, Math.min(FILM_DURATION, rawTime));
  const act = getActForTime(t);

  const spin = Math.max(0, Math.min(0.998, sampleSpline(KEY_SPIN, t)));
  const rPlus = kerrHorizonRadius(spin);
  const r = Math.max(rPlus + 0.04, sampleSpline(KEY_R, t));
  const theta = Math.max(0.14, Math.min(Math.PI - 0.14, sampleSpline(KEY_THETA, t)));
  const phi = sampleSpline(KEY_PHI, t);
  const fov = Math.max(28, Math.min(110, sampleSpline(KEY_FOV, t)));
  const roll = sampleSpline(KEY_ROLL, t);
  const yaw = sampleSpline(KEY_YAW, t);
  const pitch = sampleSpline(KEY_PITCH, t);
  const exposure = Math.max(0.65, sampleSpline(KEY_EXPOSURE, t));

  const baseK = sphericalToKerrSchild(r, theta, phi, spin);
  let camPos = kerrToWorld(baseK);

  if (t > 20.0 && t < 34.0) {
    const pWorld = getProbeWorldPosition(t, spin);
    const bell = smootherstep(20.0, 26.5, t) * (1.0 - smootherstep(27.5, 34.0, t));
    const pDir = normalize3(pWorld);
    const tan = normalize3([-pDir[2], 0, pDir[0]]);
    const probeCam = [
      pWorld[0] + pDir[0] * 0.34 + tan[0] * 0.56,
      pWorld[1] + 0.14,
      pWorld[2] + pDir[2] * 0.34 + tan[2] * 0.56,
    ];
    camPos = [
      camPos[0] + (probeCam[0] - camPos[0]) * bell * 0.92,
      camPos[1] + (probeCam[1] - camPos[1]) * bell * 0.92,
      camPos[2] + (probeCam[2] - camPos[2]) * bell * 0.92,
    ];
  }

  const radialIn = normalize3([-camPos[0], -camPos[1], -camPos[2]]);
  const worldUp = [0, 1, 0];
  let baseRight = cross3(radialIn, worldUp);
  if (Math.hypot(baseRight[0], baseRight[1], baseRight[2]) < 1e-4) {
    baseRight = [1, 0, 0];
  } else {
    baseRight = normalize3(baseRight);
  }
  const baseUp = normalize3(cross3(baseRight, radialIn));

  let viewDir = rotateAroundAxis(radialIn, baseUp, yaw);
  const viewRight0 = normalize3(cross3(viewDir, baseUp));
  viewDir = normalize3(rotateAroundAxis(viewDir, viewRight0, pitch));

  if (t > 21.0 && t < 33.0) {
    const pWorld = getProbeWorldPosition(t, spin);
    const bell = smootherstep(21.0, 26.5, t) * (1.0 - smootherstep(27.5, 33.0, t));
    const toProbe = normalize3([pWorld[0] - camPos[0], pWorld[1] - camPos[1], pWorld[2] - camPos[2]]);
    const offsetRight = normalize3(cross3(toProbe, baseUp));
    const framedDir = normalize3([
      toProbe[0] - offsetRight[0] * 0.36,
      toProbe[1] - offsetRight[1] * 0.36 - 0.04,
      toProbe[2] - offsetRight[2] * 0.36,
    ]);
    const mixW = bell * 0.82;
    viewDir = normalize3([
      viewDir[0] * (1 - mixW) + framedDir[0] * mixW,
      viewDir[1] * (1 - mixW) + framedDir[1] * mixW,
      viewDir[2] * (1 - mixW) + framedDir[2] * mixW,
    ]);
  }

  const finalRight = normalize3(cross3(viewDir, baseUp));
  const unrolledUp = normalize3(cross3(finalRight, viewDir));
  const camUp = normalize3(rotateAroundAxis(unrolledUp, viewDir, roll));
  const camTarget = [
    camPos[0] + viewDir[0] * 10.0,
    camPos[1] + viewDir[1] * 10.0,
    camPos[2] + viewDir[2] * 10.0,
  ];

  const diskOpacity = smootherstep(4.6, 8.8, t);
  const diskRadiusFrac = smootherstep(4.4, 10.2, t);
  const diskIntensity = (1.02 + 0.08 * smootherstep(10.0, 44.0, t)) * (1.0 - 0.38 * smootherstep(71.5, 76.4, t));
  const skyBoost = 1.55 - 0.50 * smootherstep(2.0, 12.0, t) + 0.45 * smootherstep(71.0, 76.2, t);
  const bloomStrength = 0.46 + 0.14 * smootherstep(56.0, 65.0, t) + 0.16 * smootherstep(71.0, 76.2, t);

  const infallBlend = 0.05 * smootherstep(68.0, 76.2, t) + 0.25 * smootherstep(76.4, 78.0, t);
  const plungeFade = (1.0 - smootherstep(0.0, 0.75, t)) + smootherstep(76.3, 77.25, t);

  const openTitleAlpha =
    smootherstep(6.2, 7.4, t) * (1.0 - smootherstep(9.6, 11.0, t));
  const closeTitleAlpha =
    smootherstep(79.3, 80.3, t) * (1.0 - smootherstep(82.7, 83.95, t));

  return {
    time: t,
    act,
    spin,
    fov,
    camPos,
    camTarget,
    camUp,
    viewDir,
    infallBlend: clamp01(infallBlend),
    diskTemp: 6400,
    diskTurb: 0.86,
    diskIntensity,
    diskOpacity: clamp01(diskOpacity),
    diskRadiusFrac: clamp01(diskRadiusFrac),
    skyBoost,
    exposure,
    bloomStrength,
    plungeFade: clamp01(plungeFade),
    openTitleAlpha,
    closeTitleAlpha,
  };
}

function clamp01(x) {
  return Math.max(0, Math.min(1, x));
}

function smoothstep(a, b, x) {
  const t = clamp01((x - a) / Math.max(1e-6, b - a));
  return t * t * (3 - 2 * t);
}

function softClip(x) {
  return Math.tanh(x * 0.92);
}

function synthesizeScoreStereo(sampleRate = 48000, duration = FILM_DURATION) {
  const totalSamples = Math.round(sampleRate * duration);
  const left = new Float32Array(totalSamples);
  const right = new Float32Array(totalSamples);
  const TWO_PI = Math.PI * 2;

  const d1 = 36.708;
  const a1 = 55.0;
  const d2 = 73.416;
  const a2 = 110.0;
  const d3 = 146.832;
  const f3 = 174.614;
  const a3 = 220.0;
  const d4 = 293.665;
  const e4 = 329.628;
  const f4 = 349.228;
  const g4 = 391.995;
  const a4 = 440.0;

  let phSubL = 0;
  let phSubR = 0.7;
  let phFifthL = 0.3;
  let phFifthR = 1.1;
  let phOct = 0.2;
  let phChoir1 = 0;
  let phChoir2 = 0.9;
  let phChoir3 = 1.7;
  let phChoir4 = 2.4;
  let phShimmer = 0.5;
  let phTick = 0;
  let lpL = 0;
  let lpR = 0;
  let rng = 2463534242;

  const nextNoise = () => {
    rng ^= rng << 13;
    rng ^= rng >>> 17;
    rng ^= rng << 5;
    return ((rng >>> 0) / 4294967295) * 2 - 1;
  };

  const delayLenL = Math.floor(sampleRate * 0.173);
  const delayLenR = Math.floor(sampleRate * 0.229);
  const delayLenL2 = Math.floor(sampleRate * 0.311);
  const delayLenR2 = Math.floor(sampleRate * 0.379);
  const bufL = new Float32Array(delayLenL);
  const bufR = new Float32Array(delayLenR);
  const bufL2 = new Float32Array(delayLenL2);
  const bufR2 = new Float32Array(delayLenR2);
  let idxL = 0;
  let idxR = 0;
  let idxL2 = 0;
  let idxR2 = 0;

  const invSr = 1 / sampleRate;

  for (let i = 0; i < totalSamples; i++) {
    const t = i * invSr;

    const fadeIn = smoothstep(0.0, 1.6, t);
    const plungeCut = 1.0 - smoothstep(77.4, 79.1, t);
    const tailFade = 1.0 - smoothstep(82.4, duration, t);

    const act1Swell = smoothstep(0.5, 9.0, t) * (1.0 - 0.15 * smoothstep(17.0, 20.0, t));
    const act2Build = smoothstep(20.0, 36.0, t);
    const act3Spin = smoothstep(44.0, 62.0, t);
    const act4Plunge = smoothstep(65.0, 77.4, t);
    const closeChord = smoothstep(79.0, 80.2, t) * tailFade;

    const pitchDrop = 1.0 - 0.14 * act4Plunge * act4Plunge;
    const subFreqL = d1 * pitchDrop;
    const subFreqR = d1 * 1.0032 * pitchDrop;
    const fifthFreqL = a1 * pitchDrop;
    const fifthFreqR = a1 * 0.9972 * pitchDrop;

    phSubL += TWO_PI * subFreqL * invSr;
    phSubR += TWO_PI * subFreqR * invSr;
    phFifthL += TWO_PI * fifthFreqL * invSr;
    phFifthR += TWO_PI * fifthFreqR * invSr;
    phOct += TWO_PI * d2 * pitchDrop * invSr;

    const organBreath = 0.72 + 0.28 * Math.sin(t * 0.42);
    const subL = (Math.sin(phSubL) + 0.38 * Math.sin(phSubL * 2.0) + 0.16 * Math.sin(phSubL * 3.0)) * 0.28;
    const subR = (Math.sin(phSubR) + 0.38 * Math.sin(phSubR * 2.0) + 0.16 * Math.sin(phSubR * 3.0)) * 0.28;
    const fifthL = (Math.sin(phFifthL) + 0.24 * Math.sin(phFifthL * 2.0)) * 0.16 * (0.4 + 0.6 * act1Swell);
    const fifthR = (Math.sin(phFifthR) + 0.24 * Math.sin(phFifthR * 2.0)) * 0.16 * (0.4 + 0.6 * act1Swell);
    const oct = Math.sin(phOct + 0.4 * Math.sin(phSubL)) * 0.11 * (0.3 + 0.7 * act2Build);

    const chordShift = smoothstep(30.0, 34.0, t) * (1.0 - smoothstep(43.0, 46.0, t));
    const tension = smoothstep(46.0, 64.0, t);
    const fC1 = d3 + (e4 - d3) * 0.0 + tension * 8.0;
    const fC2 = (a3 * (1 - 0.15 * chordShift) + f3 * (0.15 * chordShift)) * (1 + 0.04 * act3Spin);
    const fC3 = (f4 * (1 - tension) + g4 * tension) * (1 + 0.06 * act4Plunge);
    const fC4 = (a4 * (1 - 0.5 * chordShift) + d4 * (0.5 * chordShift)) * (1 + 0.12 * act4Plunge);

    phChoir1 += TWO_PI * fC1 * invSr;
    phChoir2 += TWO_PI * fC2 * invSr;
    phChoir3 += TWO_PI * fC3 * invSr;
    phChoir4 += TWO_PI * fC4 * invSr;

    const choirEnv = (0.14 + 0.45 * act1Swell + 0.35 * act3Spin + 0.42 * act4Plunge) * plungeCut;
    const mod = 0.55 * Math.sin(t * 0.85 + phChoir1 * 0.5);
    const glassL = (
      Math.sin(phChoir1 + mod * 0.35) * 0.34 +
      Math.sin(phChoir2 + mod * 0.25) * 0.28 +
      Math.sin(phChoir3) * 0.22 * (0.25 + 0.75 * act2Build) +
      Math.sin(phChoir4) * 0.18 * (0.15 + 0.85 * act3Spin)
    ) * choirEnv * 0.32;
    const glassR = (
      Math.sin(phChoir1 * 1.002 + 0.4 + mod * 0.32) * 0.34 +
      Math.sin(phChoir2 * 0.998 + 0.8 + mod * 0.28) * 0.28 +
      Math.sin(phChoir3 * 1.003 + 0.2) * 0.22 * (0.25 + 0.75 * act2Build) +
      Math.sin(phChoir4 * 0.997 + 1.1) * 0.18 * (0.15 + 0.85 * act3Spin)
    ) * choirEnv * 0.32;

    const shimmerFreq = 660.0 + 980.0 * act3Spin + 1400.0 * act4Plunge * act4Plunge;
    phShimmer += TWO_PI * shimmerFreq * invSr;
    const shimmerEnv = (smoothstep(45.0, 60.0, t) * 0.12 + act4Plunge * 0.22) * plungeCut;
    const shimmer = Math.sin(phShimmer + 1.2 * Math.sin(phShimmer * 0.5)) * shimmerEnv;

    const pulseRate = t < 44.0 ? 1.25 : 1.25 + 3.2 * act3Spin + 3.5 * act4Plunge;
    const pulseActive = (
      smoothstep(19.5, 22.0, t) * (1.0 - smoothstep(34.5, 38.0, t)) * 0.75 +
      smoothstep(44.0, 48.0, t) * (1.0 - smoothstep(74.5, 77.2, t)) * 0.62
    );
    phTick += pulseRate * invSr;
    const fracTick = phTick - Math.floor(phTick);
    const tickEnv = Math.exp(-fracTick * 26.0) * pulseActive;
    const tickFreq = t < 40.0 ? 1174.66 : 880.0 + 440.0 * act3Spin;
    const tickTone = (Math.sin(TWO_PI * tickFreq * t) + 0.35 * Math.sin(TWO_PI * tickFreq * 2.0 * t)) * tickEnv * 0.16;
    const pan = 0.5 + 0.38 * Math.sin(t * 0.72);
    const tickL = tickTone * (1.0 - pan * 0.45);
    const tickR = tickTone * (0.55 + pan * 0.45);

    const rumble = nextNoise() * (0.014 + 0.055 * act2Build * (1 - 0.3 * act3Spin) + 0.11 * act4Plunge) * plungeCut;
    const lpCoeff = 0.012 + 0.055 * act3Spin + 0.09 * act4Plunge;
    lpL += (rumble - lpL) * lpCoeff;
    lpR += (rumble * 0.92 + nextNoise() * 0.008 * plungeCut - lpR) * lpCoeff;

    const closeToneL = (
      Math.sin(TWO_PI * d2 * t) * 0.22 +
      Math.sin(TWO_PI * a2 * t + 0.3) * 0.15 +
      Math.sin(TWO_PI * d4 * t) * 0.10 +
      Math.sin(TWO_PI * e4 * t) * 0.07
    ) * closeChord;
    const closeToneR = (
      Math.sin(TWO_PI * d2 * 1.0015 * t + 0.2) * 0.22 +
      Math.sin(TWO_PI * a2 * 0.9985 * t + 0.6) * 0.15 +
      Math.sin(TWO_PI * d4 * 1.001 * t + 0.5) * 0.10 +
      Math.sin(TWO_PI * a4 * t + 0.1) * 0.06
    ) * closeChord;

    const dryL = ((subL + fifthL + oct) * organBreath * plungeCut + glassL + shimmer * 0.8 + tickL + lpL * 1.8 + closeToneL) * fadeIn;
    const dryR = ((subR + fifthR + oct) * organBreath * plungeCut + glassR + shimmer * 0.95 + tickR + lpR * 1.8 + closeToneR) * fadeIn;

    const tapL = bufL[idxL];
    const tapR = bufR[idxR];
    const tapL2 = bufL2[idxL2];
    const tapR2 = bufR2[idxR2];

    const wetInL = (glassL + shimmer + tickL + closeToneL * 0.8) * 0.72;
    const wetInR = (glassR + shimmer + tickR + closeToneR * 0.8) * 0.72;
    bufL[idxL] = wetInL + tapR * 0.44 + tapL2 * 0.22;
    bufR[idxR] = wetInR + tapL * 0.44 + tapR2 * 0.22;
    bufL2[idxL2] = tapL * 0.58 - tapR2 * 0.28;
    bufR2[idxR2] = tapR * 0.58 + tapL2 * 0.28;

    idxL = (idxL + 1) % delayLenL;
    idxR = (idxR + 1) % delayLenR;
    idxL2 = (idxL2 + 1) % delayLenL2;
    idxR2 = (idxR2 + 1) % delayLenR2;

    const revL = (tapL + tapL2) * 0.42 * tailFade;
    const revR = (tapR + tapR2) * 0.42 * tailFade;

    left[i] = softClip((dryL + revL) * 0.88);
    right[i] = softClip((dryR + revR) * 0.88);
  }

  return { left, right, sampleRate, duration };
}

function resolveFilmPlaybackTime({
  nowMs,
  anchorMs,
  anchorTime,
  audioTime = null,
  duration = FILM_DURATION,
}) {
  if (typeof audioTime === 'number' && Number.isFinite(audioTime)) {
    return ((audioTime % duration) + duration) % duration;
  }
  const elapsedSec = Math.max(0, (nowMs - anchorMs) * 0.001);
  return (((anchorTime + elapsedSec) % duration) + duration) % duration;
}

class GeodesicAudioPlayer {
  constructor() {
    this.ctx = null;
    this.buffer = null;
    this.source = null;
    this.gain = null;
    this.muted = true;
    this.playing = false;
    this.startedAtCtxTime = 0;
    this.startedAtOffset = 0;
  }

  _ensureContext() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();
    this.gain = this.ctx.createGain();
    this.gain.gain.value = 0.0;
    this.gain.connect(this.ctx.destination);

    const sr = 24000;
    const { left, right } = synthesizeScoreStereo(sr, FILM_DURATION);
    this.buffer = this.ctx.createBuffer(2, left.length, sr);
    this.buffer.copyToChannel(left, 0);
    this.buffer.copyToChannel(right, 1);
  }

  setMuted(muted, currentTime, isPlaying) {
    this.muted = muted;
    if (!muted) {
      this._ensureContext();
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
    }
    if (this.gain && this.ctx) {
      this.gain.gain.setTargetAtTime(muted ? 0.0 : 0.82, this.ctx.currentTime, 0.06);
    }
    if (!muted && isPlaying) {
      this.sync(currentTime, true);
    } else if (muted) {
      this.stopSource();
    }
  }

  stopSource() {
    if (this.source) {
      try {
        this.source.stop();
      } catch (_err) {
      }
      this.source.disconnect();
      this.source = null;
    }
    this.playing = false;
  }

  sync(currentTime, isPlaying) {
    if (this.muted || !this.ctx || !this.buffer) {
      this.stopSource();
      return;
    }
    this.stopSource();
    if (!isPlaying) return;
    const wrapped = ((currentTime % FILM_DURATION) + FILM_DURATION) % FILM_DURATION;
    const offset = Math.min(FILM_DURATION - 0.05, wrapped);
    const src = this.ctx.createBufferSource();
    src.buffer = this.buffer;
    src.loop = true;
    src.connect(this.gain);
    src.start(0, offset);
    this.startedAtCtxTime = this.ctx.currentTime;
    this.startedAtOffset = offset;
    this.source = src;
    this.playing = true;
  }

  getPlaybackTime() {
    if (!this.playing || this.muted || !this.ctx || this.ctx.state !== 'running') {
      return null;
    }
    const elapsed = Math.max(0, this.ctx.currentTime - this.startedAtCtxTime);
    return (this.startedAtOffset + elapsed) % FILM_DURATION;
  }
}

function createDiskEnvMap(renderer) {
  const w = 128;
  const h = 64;
  const data = new Float32Array(w * h * 4);
  for (let y = 0; y < h; y++) {
    const v = (y + 0.5) / h;
    const lat = (v - 0.5) * Math.PI;
    const eqBand = Math.exp(-lat * lat * 32.0);
    const wideHalo = Math.exp(-lat * lat * 5.0);
    for (let x = 0; x < w; x++) {
      const u = (x + 0.5) / w;
      const lon = u * Math.PI * 2;
      const approach = Math.max(0, Math.sin(lon));
      const recede = Math.max(0, -Math.sin(lon));

      const r = 0.04 + wideHalo * (0.28 + 0.7 * recede) + eqBand * (2.6 * approach + 1.45 * recede + 0.6);
      const g = 0.05 + wideHalo * (0.30 + 0.35 * recede) + eqBand * (2.9 * approach + 0.68 * recede + 0.4);
      const b = 0.09 + wideHalo * (0.42 + 0.55 * approach) + eqBand * (3.8 * approach + 0.22 * recede + 0.3);

      const idx = (y * w + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = 1.0;
    }
  }
  const tex = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.FloatType);
  tex.mapping = THREE.EquirectangularReflectionMapping;
  tex.needsUpdate = true;
  const pmrem = new THREE.PMREMGenerator(renderer);
  pmrem.compileEquirectangularShader();
  const envRt = pmrem.fromEquirectangular(tex);
  tex.dispose();
  pmrem.dispose();
  return envRt.texture;
}

function createFoilTextures() {
  const size = 256;
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = size;
  colorCanvas.height = size;
  const ctx = colorCanvas.getContext('2d');

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bCtx = bumpCanvas.getContext('2d');

  ctx.fillStyle = '#e5ae42';
  ctx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#808080';
  bCtx.fillRect(0, 0, size, size);

  let seed = 48271;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 480; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 6 + rand() * 24;
    const lum = Math.floor(175 + rand() * 80);
    ctx.fillStyle = `rgba(${lum}, ${Math.floor(lum * 0.74)}, ${Math.floor(lum * 0.24)}, 0.36)`;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rand() - 0.5) * r * 2, y + (rand() - 0.5) * r * 2);
    ctx.lineTo(x + (rand() - 0.5) * r * 2, y + (rand() - 0.5) * r * 2);
    ctx.closePath();
    ctx.fill();

    const bv = Math.floor(55 + rand() * 170);
    bCtx.fillStyle = `rgba(${bv},${bv},${bv},0.50)`;
    bCtx.beginPath();
    bCtx.moveTo(x, y);
    bCtx.lineTo(x + (rand() - 0.5) * r * 1.8, y + (rand() - 0.5) * r * 1.8);
    bCtx.lineTo(x + (rand() - 0.5) * r * 1.8, y + (rand() - 0.5) * r * 1.8);
    bCtx.closePath();
    bCtx.fill();
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  return { map, bumpMap };
}

function createIceTextures() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#9bb6cc';
  ctx.fillRect(0, 0, size, size);

  let seed = 918273;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  for (let i = 0; i < 360; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const rad = 4 + rand() * 22;
    const shade = Math.floor(135 + rand() * 115);
    ctx.fillStyle = `rgba(${Math.floor(shade * 0.88)}, ${Math.floor(shade * 0.95)}, ${shade}, 0.28)`;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.strokeStyle = 'rgba(255, 178, 102, 0.72)';
  ctx.lineWidth = 2.0;
  for (let i = 0; i < 24; i++) {
    ctx.beginPath();
    let x = rand() * size;
    let y = rand() * size;
    ctx.moveTo(x, y);
    for (let s = 0; s < 5; s++) {
      x += (rand() - 0.5) * 44;
      y += (rand() - 0.5) * 44;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }

  const map = new THREE.CanvasTexture(canvas);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.colorSpace = THREE.SRGBColorSpace;
  return map;
}

function buildHeliosProbe() {
  const group = new THREE.Group();
  const foilTex = createFoilTextures();

  const goldFoilMat = new THREE.MeshStandardMaterial({
    map: foilTex.map,
    bumpMap: foilTex.bumpMap,
    bumpScale: 0.012,
    color: new THREE.Color(0xffd26a),
    metalness: 0.90,
    roughness: 0.20,
    envMapIntensity: 1.55,
  });

  const titaniumMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0xc4d0df),
    metalness: 0.85,
    roughness: 0.22,
    envMapIntensity: 1.35,
  });

  const carbonMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0x2d3748),
    metalness: 0.45,
    roughness: 0.36,
    envMapIntensity: 1.1,
  });

  const dishWhiteMat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(0xd2dde8),
    metalness: 0.42,
    roughness: 0.30,
    envMapIntensity: 1.15,
    side: THREE.DoubleSide,
  });

  const bus = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.21, 0.36, 8), goldFoilMat);
  group.add(bus);

  const foilBand = new THREE.Mesh(new THREE.CylinderGeometry(0.215, 0.215, 0.08, 8), titaniumMat);
  foilBand.position.y = -0.06;
  group.add(foilBand);

  const collarTop = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.19, 0.07, 16), titaniumMat);
  collarTop.position.y = 0.21;
  group.add(collarTop);

  const dishPts = [];
  for (let i = 0; i <= 14; i++) {
    const t = i / 14;
    const r = t * 0.44;
    const y = 0.25 + 0.14 * t * t;
    dishPts.push(new THREE.Vector2(r, y));
  }
  const dish = new THREE.Mesh(new THREE.LatheGeometry(dishPts, 36), dishWhiteMat);
  group.add(dish);

  const dishRim = new THREE.Mesh(new THREE.TorusGeometry(0.44, 0.012, 10, 40), titaniumMat);
  dishRim.rotation.x = Math.PI / 2;
  dishRim.position.y = 0.39;
  group.add(dishRim);

  const feedHorn = new THREE.Mesh(new THREE.ConeGeometry(0.048, 0.13, 18), goldFoilMat);
  feedHorn.rotation.x = Math.PI;
  feedHorn.position.y = 0.52;
  group.add(feedHorn);

  for (let i = 0; i < 3; i++) {
    const ang = (i * Math.PI * 2) / 3;
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.34, 8), titaniumMat);
    strut.position.set(Math.cos(ang) * 0.14, 0.39, Math.sin(ang) * 0.14);
    strut.rotation.z = Math.cos(ang) * 0.52;
    strut.rotation.x = -Math.sin(ang) * 0.52;
    group.add(strut);
  }

  for (let i = 0; i < 6; i++) {
    const ang = (i * Math.PI) / 3;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.008, 0.009), titaniumMat);
    rib.position.set(Math.cos(ang) * 0.21, 0.30, Math.sin(ang) * 0.21);
    rib.rotation.y = -ang;
    rib.rotation.z = 0.28;
    group.add(rib);
  }

  const vaneGeo = new THREE.BoxGeometry(0.68, 0.014, 0.19);
  const leftVane = new THREE.Mesh(vaneGeo, carbonMat);
  leftVane.position.set(-0.56, 0.02, 0);
  group.add(leftVane);

  const rightVane = new THREE.Mesh(vaneGeo, carbonMat);
  rightVane.position.set(0.56, 0.02, 0);
  group.add(rightVane);

  const ribGeo = new THREE.BoxGeometry(0.70, 0.022, 0.022);
  const ribL = new THREE.Mesh(ribGeo, titaniumMat);
  ribL.position.set(-0.56, 0.02, 0);
  group.add(ribL);
  const ribR = new THREE.Mesh(ribGeo, titaniumMat);
  ribR.position.set(0.56, 0.02, 0);
  group.add(ribR);

  const boom = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.013, 0.72, 8), titaniumMat);
  boom.rotation.z = Math.PI / 2;
  boom.position.set(0, -0.14, 0.34);
  boom.rotation.y = Math.PI / 2;
  group.add(boom);

  const magSensor = new THREE.Mesh(new THREE.OctahedronGeometry(0.052, 0), goldFoilMat);
  magSensor.position.set(0, -0.14, 0.70);
  group.add(magSensor);

  const nozzle = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.16, 18, 1, true), titaniumMat);
  nozzle.position.y = -0.25;
  group.add(nozzle);

  const beaconAmberMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(4.5, 2.2, 0.45) });
  const beaconCyanMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.55, 2.8, 4.5) });
  const beaconAmber = new THREE.Mesh(new THREE.SphereGeometry(0.030, 12, 12), beaconAmberMat);
  beaconAmber.position.set(0, 0.59, 0);
  group.add(beaconAmber);

  const beaconCyan = new THREE.Mesh(new THREE.SphereGeometry(0.026, 12, 12), beaconCyanMat);
  beaconCyan.position.set(0, -0.14, 0.76);
  group.add(beaconCyan);

  group.scale.setScalar(0.16);
  return { group, beaconAmberMat, beaconCyanMat };
}

function createFracturedRock(radius, seedOffset, mat) {
  const geo = new THREE.IcosahedronGeometry(radius, 3);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n1 = Math.sin(x * 5.2 + seedOffset) * Math.cos(y * 4.7 - seedOffset * 0.6) * Math.sin(z * 5.8 + 1.1);
    const n2 = Math.sin(x * 11.4 - z * 9.8 + seedOffset * 1.7) * 0.35;
    const crack = Math.abs(x * 0.7 + y * 0.55 - z * 0.35) < radius * 0.11 ? -0.14 : 0.0;
    const scale = 1.0 + 0.22 * n1 + 0.09 * n2 + crack;
    pos.setXYZ(i, x * scale, y * scale * 0.86, z * scale * 1.12);
  }
  geo.computeVertexNormals();
  return new THREE.Mesh(geo, mat);
}

function buildShepherdMoon() {
  const group = new THREE.Group();
  const iceMap = createIceTextures();
  const iceMat = new THREE.MeshStandardMaterial({
    map: iceMap,
    color: new THREE.Color(0xd2e6f5),
    metalness: 0.18,
    roughness: 0.55,
    envMapIntensity: 1.25,
  });

  const primary = createFracturedRock(0.28, 1.3, iceMat);
  group.add(primary);

  const shard1 = createFracturedRock(0.10, 5.7, iceMat);
  shard1.position.set(-0.38, 0.08, 0.12);
  group.add(shard1);

  const shard2 = createFracturedRock(0.075, 9.2, iceMat);
  shard2.position.set(0.32, -0.10, -0.15);
  group.add(shard2);

  const shard3 = createFracturedRock(0.055, 14.4, iceMat);
  shard3.position.set(-0.62, -0.04, 0.22);
  group.add(shard3);

  const count = 320;
  const positions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  let seed = 13379;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < count; i++) {
    const t = Math.pow(rand(), 1.3);
    const spread = 0.05 + t * 0.38;
    positions[i * 3] = -t * 3.4 + (rand() - 0.5) * spread;
    positions[i * 3 + 1] = (rand() - 0.5) * spread * 0.45;
    positions[i * 3 + 2] = t * t * 0.72 + (rand() - 0.5) * spread;
    const fade = (1.0 - t) * (0.55 + 0.45 * rand());
    colors[i * 3] = 0.85 * fade;
    colors[i * 3 + 1] = 1.08 * fade;
    colors[i * 3 + 2] = 1.48 * fade;
  }
  const tailGeo = new THREE.BufferGeometry();
  tailGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  tailGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const tailMat = new THREE.PointsMaterial({
    size: 0.045,
    vertexColors: true,
    transparent: true,
    opacity: 0.88,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const tail = new THREE.Points(tailGeo, tailMat);
  group.add(tail);

  return { group, primary, shard1, shard2, shard3 };
}

class ForegroundScene {
  constructor(renderer) {
    this.scene = new THREE.Scene();
    this.scene.environment = createDiskEnvMap(renderer);

    this.diskLight = new THREE.PointLight(0xffe1b5, 220, 80, 1.5);
    this.diskLight.position.set(0, 0.3, 0);
    this.scene.add(this.diskLight);

    this.approachLight = new THREE.DirectionalLight(0xd2e8ff, 3.8);
    this.approachLight.position.set(-12, 2.5, 4);
    this.scene.add(this.approachLight);

    this.recedeLight = new THREE.DirectionalLight(0xff8438, 2.6);
    this.recedeLight.position.set(12, -1.8, -4);
    this.scene.add(this.recedeLight);

    this.ambient = new THREE.HemisphereLight(0x4b6a9b, 0x45200e, 0.72);
    this.scene.add(this.ambient);

    this.probe = buildHeliosProbe();
    this.scene.add(this.probe.group);

    this.moon = buildShepherdMoon();
    this.scene.add(this.moon.group);
  }

  getProbePosition(time, spin) {
    return getProbeWorldPosition(time, spin);
  }

  getMoonPosition(time, spin) {
    return getMoonWorldPosition(time, spin);
  }

  update(time, spin, camRadius = 20.0) {
    const showOrbiters = camRadius > 5.2;
    this.probe.group.visible = showOrbiters;
    this.moon.group.visible = showOrbiters;
    if (!showOrbiters) return;

    const pPos = this.getProbePosition(time, spin);
    this.probe.group.position.set(pPos[0], pPos[1], pPos[2]);
    this.probe.group.lookAt(0, 0, 0);
    this.probe.group.rotateX(1.38);
    this.probe.group.rotateY(0.95);
    this.probe.group.rotateZ(0.28 + time * 0.04);

    const pulsePhase = (time * 1.25) % 1.0;
    const pulseAmber = Math.exp(-Math.pow((pulsePhase - 0.12) / 0.055, 2)) * 5.2 + 0.45;
    const pulseCyan = Math.exp(-Math.pow((pulsePhase - 0.55) / 0.045, 2)) * 4.6 + 0.35;
    this.probe.beaconAmberMat.color.setRGB(pulseAmber * 1.3, pulseAmber * 0.62, pulseAmber * 0.15);
    this.probe.beaconCyanMat.color.setRGB(pulseCyan * 0.20, pulseCyan * 0.90, pulseCyan * 1.45);

    const mPos = this.getMoonPosition(time, spin);
    this.moon.group.position.set(mPos[0], mPos[1], mPos[2]);
    const mNext = this.getMoonPosition(time + 0.25, spin);
    this.moon.group.lookAt(mNext[0], mNext[1], mNext[2]);
    this.moon.primary.rotation.y = time * 0.12;
    this.moon.shard1.rotation.x = time * 0.28;
    this.moon.shard2.rotation.z = -time * 0.22;
  }
}

function makeCircleRing(radius, segments, color, opacity) {
  const pts = [];
  for (let i = 0; i <= segments; i++) {
    const ang = (i / segments) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(ang) * radius, 0, Math.sin(ang) * radius));
  }
  const geo = new THREE.BufferGeometry().setFromPoints(pts);
  const mat = new THREE.LineBasicMaterial({ color, transparent: true, opacity });
  return new THREE.Line(geo, mat);
}

class GeodesicRayVisualizer {
  constructor(parentScene) {
    this.group = new THREE.Group();
    this.group.visible = false;
    parentScene.add(this.group);
    this.lastSpin = -1;
    this.rayCurves = [];
    this.markers = [];
  }

  setVisible(visible) {
    this.group.visible = visible;
  }

  isVisible() {
    return this.group.visible;
  }

  rebuild(spin) {
    const a = clampSpin(spin);
    if (Math.abs(a - this.lastSpin) < 0.002 && this.rayCurves.length > 0) {
      return;
    }
    this.lastSpin = a;

    while (this.group.children.length > 0) {
      const child = this.group.children.pop();
      if (child.geometry) child.geometry.dispose();
      if (child.material) child.material.dispose();
    }
    this.rayCurves = [];
    this.markers = [];

    const rPlus = kerrHorizonRadius(a);
    const rPhPro = kerrPhotonOrbitRadius(a, true);
    const rPhRet = kerrPhotonOrbitRadius(a, false);
    const rIsco = kerrIscoRadius(a, true);

    const horizonGeo = new THREE.SphereGeometry(rPlus, 28, 20);
    const horizonMat = new THREE.MeshBasicMaterial({
      color: 0x162235,
      wireframe: true,
      transparent: true,
      opacity: 0.45,
    });
    const horizonMesh = new THREE.Mesh(horizonGeo, horizonMat);
    const eqScale = Math.sqrt(rPlus * rPlus + a * a) / rPlus;
    horizonMesh.scale.set(eqScale, 1.0, eqScale);
    this.group.add(horizonMesh);

    this.group.add(makeCircleRing(Math.sqrt(rPhPro * rPhPro + a * a), 96, 0xffe484, 0.72));
    this.group.add(makeCircleRing(Math.sqrt(rPhRet * rPhRet + a * a), 96, 0xffaa64, 0.42));
    this.group.add(makeCircleRing(Math.sqrt(rIsco * rIsco + a * a), 96, 0x70b8ff, 0.48));

    const emitterDist = 20.0;
    const camPos = [0, -emitterDist, 0.35];
    const uObs = observerFourVelocity(camPos, a, 0);
    const tetrad = buildCameraTetrad(camPos, [1, 0, 0], [0, 0, 1], [0, 1, 0], uObs, a);

    const impacts = [
      -10.5, -8.4, -6.6, -5.2, -4.1, -3.2, -2.5, -1.9, -1.0,
      0.0, 1.4, 2.8, 4.2, 5.4, 6.2, 6.9, 7.8, 9.2, 11.0,
    ];

    const markerGeo = new THREE.SphereGeometry(0.11, 10, 10);

    for (let idx = 0; idx < impacts.length; idx++) {
      const b = impacts[idx];
      const elev = Math.sin(idx * 0.65) * 0.45;
      const len = Math.hypot(b, elev, emitterDist);
      const dirLocal = [b / len, elev / len, emitterDist / len];
      const res = traceGeodesic(camPos, dirLocal, tetrad, a, {
        maxSteps: 640,
        stepScale: 0.055,
        escapeRadius: 28.0,
        recordTrail: true,
        trailStride: 2,
      });

      if (res.trail.length < 3) continue;
      const pts = res.trail.map((pt) => {
        const w = kerrToWorld(pt);
        return new THREE.Vector3(w[0], w[1], w[2]);
      });

      const startDir = new THREE.Vector3().subVectors(pts[1], pts[0]).normalize();
      const endDir = new THREE.Vector3().subVectors(pts[pts.length - 1], pts[pts.length - 2]).normalize();
      const deflection = Math.acos(Math.max(-1, Math.min(1, startDir.dot(endDir))));

      let colorHex = 0x56c8ff;
      if (res.status === 'captured') {
        colorHex = 0xff5a36;
      } else if (deflection > Math.PI * 0.5) {
        colorHex = 0xffe484;
      }

      const curve = new THREE.CatmullRomCurve3(pts);
      const tubeGeo = new THREE.TubeGeometry(curve, Math.min(160, pts.length * 2), 0.032, 5, false);
      const tubeMat = new THREE.MeshBasicMaterial({
        color: colorHex,
        transparent: true,
        opacity: res.status === 'captured' ? 0.92 : 0.86,
      });
      this.group.add(new THREE.Mesh(tubeGeo, tubeMat));

      const markerMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
      const marker = new THREE.Mesh(markerGeo, markerMat);
      marker.position.copy(pts[0]);
      this.group.add(marker);
      this.rayCurves.push(pts);
      this.markers.push(marker);
    }
  }

  animate(time) {
    if (!this.group.visible) return;
    for (let i = 0; i < this.rayCurves.length; i++) {
      const pts = this.rayCurves[i];
      const u = (time * 0.32 + i * 0.07) % 1.0;
      const fIdx = u * (pts.length - 1);
      const i0 = Math.floor(fIdx);
      const i1 = Math.min(pts.length - 1, i0 + 1);
      const frac = fIdx - i0;
      this.markers[i].position.lerpVectors(pts[i0], pts[i1], frac);
    }
  }
}

const QUALITY_PROFILES = {
  low: { scale: 0.55, maxSteps: 200, stepScale: 0.085, superSample: 1 },
  medium: { scale: 0.72, maxSteps: 260, stepScale: 0.068, superSample: 1 },
  high: { scale: 0.85, maxSteps: 300, stepScale: 0.062, superSample: 1 },
  cinema: { scale: 1.0, maxSteps: 560, stepScale: 0.040, superSample: 4 },
};

function makeHdrTarget(w, h, withDepth = false, samples = 0) {
  const opts = {
    type: THREE.HalfFloatType,
    format: THREE.RGBAFormat,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: withDepth,
    stencilBuffer: false,
    samples,
  };
  const rt = new THREE.WebGLRenderTarget(Math.max(2, w), Math.max(2, h), opts);
  if (withDepth) {
    rt.depthTexture = new THREE.DepthTexture(Math.max(2, w), Math.max(2, h));
    rt.depthTexture.format = THREE.DepthFormat;
    rt.depthTexture.type = THREE.UnsignedIntType;
    rt.depthTexture.minFilter = THREE.NearestFilter;
    rt.depthTexture.magFilter = THREE.NearestFilter;
  }
  return rt;
}

class GeodesicRenderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.autoClear = false;

    this.quality = 'high';
    this.adaptiveScale = 1.0;
    this.cssWidth = window.innerWidth;
    this.cssHeight = window.innerHeight;
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, 2);

    this.orthoCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quadGeo = new THREE.PlaneGeometry(2, 2);

    this.camera = new THREE.PerspectiveCamera(42, this.cssWidth / Math.max(1, this.cssHeight), 0.01, 400);
    this.foreground = new ForegroundScene(this.renderer);

    this.targets = null;
    this._createMaterials();
    this.resize(this.cssWidth, this.cssHeight, this.pixelRatio);
  }

  _createMaterials() {
    this.geodesicUniforms = {
      uResolution: { value: new THREE.Vector2(1, 1) },
      uFovTan: { value: Math.tan(THREE.MathUtils.degToRad(21)) },
      uSpin: { value: 0.0 },
      uTime: { value: 0.0 },
      uDiskTemp: { value: 6400.0 },
      uDiskTurb: { value: 0.86 },
      uDiskIntensity: { value: 1.05 },
      uDiskOpacity: { value: 1.0 },
      uDiskRadiusFrac: { value: 1.0 },
      uStepScale: { value: 0.048 },
      uMaxSteps: { value: 440 },
      uSuperSample: { value: 4 },
      uNear: { value: 0.01 },
      uFar: { value: 400.0 },
      uPlungeFade: { value: 0.0 },
      uSkyBoost: { value: 1.0 },
      uBgDim: { value: 1.0 },
      uCamPosKerr: { value: new THREE.Vector3(0, -22, 3.2) },
      uTetrad0: { value: new THREE.Vector4(1, 0, 0, 0) },
      uTetrad1: { value: new THREE.Vector4(0, 1, 0, 0) },
      uTetrad2: { value: new THREE.Vector4(0, 0, 1, 0) },
      uTetrad3: { value: new THREE.Vector4(0, 0, 0, 1) },
      uFgColor: { value: null },
      uFgDepth: { value: null },
    };

    this.geodesicScene = new THREE.Scene();
    this.geodesicMat = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: GEODESIC_FRAG,
      uniforms: this.geodesicUniforms,
      depthTest: false,
      depthWrite: false,
    });
    this.geodesicScene.add(new THREE.Mesh(this.quadGeo, this.geodesicMat));

    this.prefilterUniforms = {
      uTex: { value: null },
      uThreshold: { value: 0.85 },
      uKnee: { value: 0.55 },
    };
    this.prefilterScene = new THREE.Scene();
    this.prefilterScene.add(new THREE.Mesh(this.quadGeo, new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: BLOOM_PREFILTER_FRAG,
      uniforms: this.prefilterUniforms,
      depthTest: false,
      depthWrite: false,
    })));

    this.downUniforms = {
      uTex: { value: null },
      uTexelSize: { value: new THREE.Vector2(1, 1) },
    };
    this.downScene = new THREE.Scene();
    this.downScene.add(new THREE.Mesh(this.quadGeo, new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: BLOOM_DOWNSAMPLE_FRAG,
      uniforms: this.downUniforms,
      depthTest: false,
      depthWrite: false,
    })));

    this.upUniforms = {
      uTex: { value: null },
      uBaseTex: { value: null },
      uTexelSize: { value: new THREE.Vector2(1, 1) },
      uStretchX: { value: 1.0 },
      uWeight: { value: 0.72 },
    };
    this.upScene = new THREE.Scene();
    this.upScene.add(new THREE.Mesh(this.quadGeo, new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: BLOOM_UPSAMPLE_FRAG,
      uniforms: this.upUniforms,
      depthTest: false,
      depthWrite: false,
    })));

    this.compUniforms = {
      uScene: { value: null },
      uBloomTight: { value: null },
      uBloomWide: { value: null },
      uExposure: { value: 1.05 },
      uBloomStrength: { value: 0.48 },
    };
    this.compScene = new THREE.Scene();
    this.compScene.add(new THREE.Mesh(this.quadGeo, new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULLSCREEN_VERT,
      fragmentShader: COMPOSITE_FRAG,
      uniforms: this.compUniforms,
      depthTest: false,
      depthWrite: false,
    })));
  }

  _disposeTargets() {
    if (!this.targets) return;
    this.targets.fg.dispose();
    this.targets.hdr.dispose();
    for (const t of this.targets.down) t.dispose();
    for (const t of this.targets.up) t.dispose();
    this.targets = null;
  }

  _allocateTargets(w, h) {
    this._disposeTargets();
    const down = [];
    const up = [];
    let bw = Math.max(4, Math.floor(w / 2));
    let bh = Math.max(4, Math.floor(h / 2));
    for (let i = 0; i < 5; i++) {
      down.push(makeHdrTarget(bw, bh, false, 0));
      up.push(makeHdrTarget(bw, bh, false, 0));
      bw = Math.max(4, Math.floor(bw / 2));
      bh = Math.max(4, Math.floor(bh / 2));
    }
    const fgScale = this.quality === 'cinema' || this.quality === 'high' ? 1.5 : 1.0;
    const fgW = Math.min(2880, Math.floor(w * fgScale));
    const fgH = Math.min(1620, Math.floor(h * fgScale));
    this.targets = {
      w,
      h,
      fg: makeHdrTarget(fgW, fgH, true, 0),
      hdr: makeHdrTarget(w, h, false, 0),
      down,
      up,
    };
  }

  setQuality(qualityName) {
    if (!QUALITY_PROFILES[qualityName]) return;
    this.quality = qualityName;
    this.resize(this.cssWidth, this.cssHeight, this.pixelRatio);
  }

  resize(width, height, pixelRatio = this.pixelRatio) {
    this.cssWidth = Math.max(64, Math.floor(width));
    this.cssHeight = Math.max(64, Math.floor(height));
    this.pixelRatio = pixelRatio;
    this.renderer.setPixelRatio(pixelRatio);
    this.renderer.setSize(this.cssWidth, this.cssHeight, false);
    this.camera.aspect = this.cssWidth / this.cssHeight;
    this.camera.updateProjectionMatrix();

    const prof = QUALITY_PROFILES[this.quality] || QUALITY_PROFILES.high;
    const renderScale = Math.max(0.45, Math.min(1.0, prof.scale * this.adaptiveScale));
    const rw = Math.max(64, Math.floor(this.canvas.width * renderScale));
    const rh = Math.max(64, Math.floor(this.canvas.height * renderScale));
    this._allocateTargets(rw, rh);
  }

  getForegroundScene() {
    return this.foreground.scene;
  }

  renderState(state) {
    const a = clampSpin(state.spin ?? 0);
    const fov = state.fov ?? 42;
    if (Math.abs(this.camera.fov - fov) > 1e-4) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
    this.camera.position.set(state.camPos[0], state.camPos[1], state.camPos[2]);
    this.camera.up.set(state.camUp[0], state.camUp[1], state.camUp[2]);
    this.camera.lookAt(state.camTarget[0], state.camTarget[1], state.camTarget[2]);
    this.camera.updateMatrixWorld(true);

    const t = state.time ?? 0;
    const camR = Math.hypot(state.camPos[0], state.camPos[1], state.camPos[2]);
    this.foreground.update(t, a, camR);

    this.renderer.setRenderTarget(this.targets.fg);
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.clear(true, true, false);
    this.renderer.render(this.foreground.scene, this.camera);

    const m = this.camera.matrixWorld.elements;
    const rightW = [m[0], m[1], m[2]];
    const upW = [m[4], m[5], m[6]];
    const fwdW = [-m[8], -m[9], -m[10]];

    const camPosK = worldToKerr([this.camera.position.x, this.camera.position.y, this.camera.position.z]);
    const rightK = worldToKerr(rightW);
    const upK = worldToKerr(upW);
    const fwdK = worldToKerr(fwdW);

    const uObs = observerFourVelocity(camPosK, a, state.infallBlend ?? 0);
    const [e0, e1, e2, e3] = buildCameraTetrad(camPosK, rightK, upK, fwdK, uObs, a);

    const prof = QUALITY_PROFILES[this.quality] || QUALITY_PROFILES.high;
    this.geodesicUniforms.uResolution.value.set(this.targets.w, this.targets.h);
    this.geodesicUniforms.uFovTan.value = Math.tan(THREE.MathUtils.degToRad(fov * 0.5));
    this.geodesicUniforms.uSpin.value = a;
    this.geodesicUniforms.uTime.value = t;
    this.geodesicUniforms.uDiskTemp.value = state.diskTemp ?? 6400;
    this.geodesicUniforms.uDiskTurb.value = state.diskTurb ?? 0.86;
    this.geodesicUniforms.uDiskIntensity.value = state.diskIntensity ?? 1.05;
    this.geodesicUniforms.uDiskOpacity.value = state.diskOpacity ?? 1.0;
    this.geodesicUniforms.uDiskRadiusFrac.value = state.diskRadiusFrac ?? 1.0;
    this.geodesicUniforms.uStepScale.value = state.stepScale ?? prof.stepScale;
    this.geodesicUniforms.uMaxSteps.value = state.maxSteps ?? prof.maxSteps;
    this.geodesicUniforms.uSuperSample.value = state.superSample ?? prof.superSample;
    this.geodesicUniforms.uNear.value = this.camera.near;
    this.geodesicUniforms.uFar.value = this.camera.far;
    this.geodesicUniforms.uPlungeFade.value = state.plungeFade ?? 0.0;
    this.geodesicUniforms.uSkyBoost.value = state.skyBoost ?? 1.0;
    this.geodesicUniforms.uBgDim.value = state.bgDim ?? 1.0;
    this.geodesicUniforms.uCamPosKerr.value.set(camPosK[0], camPosK[1], camPosK[2]);
    this.geodesicUniforms.uTetrad0.value.set(e0[0], e0[1], e0[2], e0[3]);
    this.geodesicUniforms.uTetrad1.value.set(e1[0], e1[1], e1[2], e1[3]);
    this.geodesicUniforms.uTetrad2.value.set(e2[0], e2[1], e2[2], e2[3]);
    this.geodesicUniforms.uTetrad3.value.set(e3[0], e3[1], e3[2], e3[3]);
    this.geodesicUniforms.uFgColor.value = this.targets.fg.texture;
    this.geodesicUniforms.uFgDepth.value = this.targets.fg.depthTexture;

    this.renderer.setRenderTarget(this.targets.hdr);
    this.renderer.render(this.geodesicScene, this.orthoCamera);

    this.prefilterUniforms.uTex.value = this.targets.hdr.texture;
    this.renderer.setRenderTarget(this.targets.down[0]);
    this.renderer.render(this.prefilterScene, this.orthoCamera);

    for (let i = 1; i < 5; i++) {
      const prev = this.targets.down[i - 1];
      this.downUniforms.uTex.value = prev.texture;
      this.downUniforms.uTexelSize.value.set(1 / prev.width, 1 / prev.height);
      this.renderer.setRenderTarget(this.targets.down[i]);
      this.renderer.render(this.downScene, this.orthoCamera);
    }

    let src = this.targets.down[4];
    for (let i = 3; i >= 0; i--) {
      const base = this.targets.down[i];
      this.upUniforms.uTex.value = src.texture;
      this.upUniforms.uBaseTex.value = base.texture;
      this.upUniforms.uTexelSize.value.set(1 / src.width, 1 / src.height);
      this.upUniforms.uStretchX.value = i >= 2 ? 2.1 : 1.15;
      this.upUniforms.uWeight.value = i >= 2 ? 0.85 : 0.65;
      this.renderer.setRenderTarget(this.targets.up[i]);
      this.renderer.render(this.upScene, this.orthoCamera);
      src = this.targets.up[i];
    }

    this.compUniforms.uScene.value = this.targets.hdr.texture;
    this.compUniforms.uBloomTight.value = this.targets.up[0].texture;
    this.compUniforms.uBloomWide.value = this.targets.up[2].texture;
    this.compUniforms.uExposure.value = state.exposure ?? 1.05;
    this.compUniforms.uBloomStrength.value = state.bloomStrength ?? 0.48;

    this.renderer.setRenderTarget(null);
    this.renderer.render(this.compScene, this.orthoCamera);
  }
}

function formatTimecode(sec) {
  const s = Math.max(0, sec);
  const mins = Math.floor(s / 60);
  const rem = s - mins * 60;
  return `${String(mins).padStart(2, '0')}:${rem.toFixed(1).padStart(4, '0')}`;
}

class ObservatoryUI {
  constructor(callbacks) {
    this.cb = callbacks;
    this.hudVisible = true;
    this.drawerOpen = false;
    this._bindElements();
    this._wireEvents();
  }

  _bindElements() {
    this.hudRoot = document.getElementById('hud');
    this.openTitle = document.getElementById('open-title');
    this.closeTitle = document.getElementById('close-title');
    this.modeBadge = document.getElementById('mode-badge');
    this.actLabel = document.getElementById('act-label');
    this.playToggleBtn = document.getElementById('btn-play');
    this.modeToggleBtn = document.getElementById('btn-mode');
    this.audioToggleBtn = document.getElementById('btn-audio');
    this.raysToggleBtn = document.getElementById('btn-rays');
    this.raysLegendEl = document.getElementById('rays-legend');
    this.drawerToggleBtn = document.getElementById('btn-controls');
    this.drawerEl = document.getElementById('control-drawer');
    this.scrubber = document.getElementById('timeline-scrubber');
    this.timecode = document.getElementById('timecode');
    this.chaptersEl = document.getElementById('chapter-marks');

    this.telR = document.getElementById('tel-r');
    this.telSpin = document.getElementById('tel-spin');
    this.telVel = document.getElementById('tel-vel');
    this.telZ = document.getElementById('tel-z');
    this.telDtau = document.getElementById('tel-dtau');
    this.telFps = document.getElementById('tel-fps');

    this.spinSlider = document.getElementById('ctrl-spin');
    this.spinVal = document.getElementById('val-spin');
    this.iscoVal = document.getElementById('val-isco');
    this.incSlider = document.getElementById('ctrl-inc');
    this.incVal = document.getElementById('val-inc');
    this.tempSlider = document.getElementById('ctrl-temp');
    this.tempVal = document.getElementById('val-temp');
    this.turbSlider = document.getElementById('ctrl-turb');
    this.turbVal = document.getElementById('val-turb');
    this.qualitySelect = document.getElementById('ctrl-quality');
    this.presetContainer = document.getElementById('preset-buttons');

    this.scrubber.max = String(FILM_DURATION);
    this._renderChapters();
    this._renderPresets();
  }

  _renderChapters() {
    this.chaptersEl.innerHTML = '';
    for (const act of FILM_ACTS) {
      const btn = document.createElement('button');
      btn.className = 'chapter-btn';
      btn.type = 'button';
      btn.textContent = `${act.name} · ${act.subtitle}`;
      btn.dataset.start = String(act.start);
      btn.addEventListener('click', () => this.cb.onSeek(act.start + 0.1));
      this.chaptersEl.appendChild(btn);
    }
  }

  _renderPresets() {
    this.presetContainer.innerHTML = '';
    for (const [key, preset] of Object.entries(CAMERA_PRESETS)) {
      const btn = document.createElement('button');
      btn.className = 'preset-btn';
      btn.type = 'button';
      btn.textContent = preset.label;
      btn.dataset.preset = key;
      btn.addEventListener('click', () => this.cb.onPreset(key));
      this.presetContainer.appendChild(btn);
    }
  }

  _wireEvents() {
    this.playToggleBtn.addEventListener('click', () => this.cb.onTogglePlay());
    this.modeToggleBtn.addEventListener('click', () => this.cb.onToggleMode());
    this.audioToggleBtn.addEventListener('click', () => this.cb.onToggleAudio());
    this.raysToggleBtn.addEventListener('click', () => this.cb.onToggleRays());
    this.drawerToggleBtn.addEventListener('click', () => {
      this.drawerOpen = !this.drawerOpen;
      this.drawerEl.classList.toggle('open', this.drawerOpen);
      this.drawerToggleBtn.setAttribute('aria-expanded', String(this.drawerOpen));
    });

    this.scrubber.addEventListener('input', () => {
      this.cb.onSeek(Number(this.scrubber.value));
    });

    this.spinSlider.addEventListener('input', () => {
      this.cb.onParam('spin', Number(this.spinSlider.value));
    });
    this.incSlider.addEventListener('input', () => {
      this.cb.onParam('inclinationDeg', Number(this.incSlider.value));
    });
    this.tempSlider.addEventListener('input', () => {
      this.cb.onParam('diskTemp', Number(this.tempSlider.value));
    });
    this.turbSlider.addEventListener('input', () => {
      this.cb.onParam('diskTurb', Number(this.turbSlider.value));
    });
    this.qualitySelect.addEventListener('change', () => {
      this.cb.onQuality(this.qualitySelect.value);
    });
  }

  setHudVisible(visible) {
    this.hudVisible = visible;
    this.hudRoot.classList.toggle('hidden-hud', !visible);
  }

  setDrawerOpen(open) {
    this.drawerOpen = open;
    this.drawerEl.classList.toggle('open', open);
    this.drawerToggleBtn.setAttribute('aria-expanded', String(open));
  }

  update(state, meta) {
    if (this.openTitle) {
      const aOpen = state.openTitleAlpha ?? 0;
      this.openTitle.style.opacity = aOpen.toFixed(3);
      this.openTitle.style.visibility = aOpen > 0.005 ? 'visible' : 'hidden';
    }
    if (this.closeTitle) {
      const aClose = state.closeTitleAlpha ?? 0;
      this.closeTitle.style.opacity = aClose.toFixed(3);
      this.closeTitle.style.visibility = aClose > 0.005 ? 'visible' : 'hidden';
    }

    if (!this.hudVisible) return;

    const tel = computeTelemetry(state.camPos, state.spin, state.infallBlend ?? 0);
    this.telR.textContent = `${tel.rOverRs.toFixed(2)} r_s`;
    this.telSpin.textContent = tel.a.toFixed(3);
    this.telVel.textContent = `${tel.vOverC.toFixed(3)} c`;
    this.telZ.textContent = tel.redshiftZ < 10 ? tel.redshiftZ.toFixed(2) : '>10';
    this.telDtau.textContent = tel.timeDilation.toFixed(3);
    this.telFps.textContent = `${Math.round(meta.fps)} FPS`;

    this.modeBadge.textContent = meta.mode === 'film' ? 'CINEMA FILM' : 'EXPLORE';
    this.actLabel.textContent = state.act ? `${state.act.name} — ${state.act.subtitle}` : 'Interactive Orbit';
    this.playToggleBtn.textContent = meta.playing ? 'Pause' : 'Play';
    this.modeToggleBtn.textContent = meta.mode === 'film' ? 'Explore' : 'Play Film';
    this.audioToggleBtn.textContent = meta.muted ? 'Audio Off' : 'Audio On';
    this.audioToggleBtn.classList.toggle('active', !meta.muted);
    this.raysToggleBtn.classList.toggle('active', meta.raysVisible);
    if (this.raysLegendEl) {
      this.raysLegendEl.classList.toggle('visible', meta.raysVisible);
    }

    if (document.activeElement !== this.scrubber) {
      this.scrubber.value = meta.filmTime.toFixed(2);
    }
    this.timecode.textContent = `${formatTimecode(meta.filmTime)} / ${formatTimecode(FILM_DURATION)}`;

    if (document.activeElement !== this.spinSlider) {
      this.spinSlider.value = state.spin.toFixed(3);
    }
    this.spinVal.textContent = state.spin.toFixed(3);
    this.iscoVal.textContent = `r_ISCO ${(tel.rIsco / 2).toFixed(2)} r_s · r_+ ${(tel.rHorizon / 2).toFixed(2)} r_s`;
    this.tempVal.textContent = `${Math.round(state.diskTemp)} K`;
    this.turbVal.textContent = `${Math.round((state.diskTurb ?? 0.86) * 100)}%`;
    this.incVal.textContent = `${Math.round(meta.inclinationDeg)}°`;
    if (document.activeElement !== this.incSlider) {
      this.incSlider.value = String(Math.round(meta.inclinationDeg));
    }
  }
}

function boot() {
  const params = new URLSearchParams(window.location.search);
  const filmCaptureMode = params.get('film') === '1';
  const stillMode = params.get('still') === '1';
  if (filmCaptureMode || stillMode) {
    document.body.classList.add('instant-hud');
  }

  const canvas = document.getElementById('stage');
  const engine = new GeodesicRenderer(canvas);
  const rays = new GeodesicRayVisualizer(engine.getForegroundScene());
  const audio = new GeodesicAudioPlayer();

  const appState = {
    mode: 'film',
    playing: !stillMode && !filmCaptureMode,
    filmTime: 0.0,
    exploreTime: 0.0,
    takeoverBlend: 1.0,
    takeoverFromTarget: [0, 0, 0],
    takeoverFromUp: [0, 1, 0],
    fps: 60,
    orbit: {
      r: 22.0,
      theta: 1.41,
      phi: -1.57,
      fov: 44,
      spin: 0.85,
      infallBlend: 0.0,
      diskTemp: 6400,
      diskTurb: 0.86,
      diskIntensity: 1.05,
      diskOpacity: 1.0,
      diskRadiusFrac: 1.0,
      skyBoost: 1.05,
      exposure: 1.04,
      bloomStrength: 0.46,
    },
    overrides: {
      spin: null,
      diskTemp: null,
      diskTurb: null,
    },
  };

  let dragging = false;
  let lastPtrX = 0;
  let lastPtrY = 0;
  let lastFrameTs = performance.now();
  let filmAnchorTs = lastFrameTs;
  let filmAnchorTime = 0.0;
  let smoothFrameMs = 16.6;
  let lastHudTs = 0;

  function anchorFilmClock(timeSec, nowMs = performance.now()) {
    filmAnchorTs = nowMs;
    filmAnchorTime = timeSec;
  }

  function enterExploreFromCurrent(frameState) {
    if (appState.mode === 'explore') return;
    const posK = worldToKerr(frameState.camPos);
    const r = Math.max(kerrHorizonRadius(frameState.spin) + 0.35, kerrRadius(posK[0], posK[1], posK[2], frameState.spin));
    const theta = Math.acos(Math.max(-0.98, Math.min(0.98, posK[2] / Math.max(1e-4, r))));
    const phi = Math.atan2(posK[1], posK[0]);
    appState.orbit.r = r;
    appState.orbit.theta = theta;
    appState.orbit.phi = phi;
    appState.orbit.fov = frameState.fov;
    appState.orbit.spin = frameState.spin;
    appState.orbit.infallBlend = frameState.infallBlend;
    appState.orbit.diskTemp = frameState.diskTemp;
    appState.orbit.diskTurb = frameState.diskTurb;
    appState.orbit.diskIntensity = Math.max(0.92, frameState.diskIntensity);
    appState.orbit.diskOpacity = Math.max(0.85, frameState.diskOpacity ?? 1.0);
    appState.orbit.diskRadiusFrac = Math.max(0.85, frameState.diskRadiusFrac ?? 1.0);
    appState.orbit.skyBoost = frameState.skyBoost;
    appState.exploreTime = appState.filmTime;
    appState.takeoverBlend = 0.0;
    appState.takeoverFromTarget = [...frameState.camTarget];
    appState.takeoverFromUp = [...frameState.camUp];
    appState.mode = 'explore';
    appState.playing = false;
    audio.stopSource();
  }

  function buildFrameState() {
    const bgDim = rays.isVisible() ? 0.36 : 1.0;
    if (appState.mode === 'film') {
      const st = evaluateFilmTimeline(appState.filmTime);
      if (appState.overrides.spin !== null) st.spin = appState.overrides.spin;
      if (appState.overrides.diskTemp !== null) st.diskTemp = appState.overrides.diskTemp;
      if (appState.overrides.diskTurb !== null) st.diskTurb = appState.overrides.diskTurb;
      st.bgDim = bgDim;
      return st;
    }

    const o = appState.orbit;
    const camK = sphericalToKerrSchild(o.r, o.theta, o.phi, o.spin);
    const camPos = kerrToWorld(camK);
    const b = appState.takeoverBlend;
    const s = b * b * (3 - 2 * b);
    const camTarget = [
      appState.takeoverFromTarget[0] * (1 - s),
      appState.takeoverFromTarget[1] * (1 - s),
      appState.takeoverFromTarget[2] * (1 - s),
    ];
    const ux = appState.takeoverFromUp[0] * (1 - s);
    const uy = appState.takeoverFromUp[1] * (1 - s) + s;
    const uz = appState.takeoverFromUp[2] * (1 - s);
    const uLen = Math.hypot(ux, uy, uz) || 1;
    return {
      time: appState.exploreTime,
      act: null,
      spin: o.spin,
      fov: o.fov,
      camPos,
      camTarget,
      camUp: [ux / uLen, uy / uLen, uz / uLen],
      infallBlend: o.infallBlend,
      diskTemp: o.diskTemp,
      diskTurb: o.diskTurb,
      diskIntensity: o.diskIntensity,
      diskOpacity: o.diskOpacity,
      diskRadiusFrac: o.diskRadiusFrac,
      skyBoost: o.skyBoost,
      exposure: o.exposure,
      bloomStrength: o.bloomStrength,
      bgDim,
      plungeFade: 0.0,
      openTitleAlpha: 0.0,
      closeTitleAlpha: 0.0,
    };
  }

  const ui = new ObservatoryUI({
    onTogglePlay() {
      if (appState.mode === 'explore') {
        appState.mode = 'film';
        appState.overrides.spin = null;
        appState.playing = true;
      } else {
        appState.playing = !appState.playing;
      }
      anchorFilmClock(appState.filmTime);
      audio.sync(appState.filmTime, appState.playing && appState.mode === 'film');
      renderNow(true);
    },
    onToggleMode() {
      if (appState.mode === 'film') {
        enterExploreFromCurrent(buildFrameState());
      } else {
        appState.mode = 'film';
        appState.overrides.spin = null;
        appState.playing = true;
        anchorFilmClock(appState.filmTime);
        audio.sync(appState.filmTime, true);
      }
      renderNow(true);
    },
    onToggleAudio() {
      anchorFilmClock(appState.filmTime);
      audio.setMuted(!audio.muted, appState.filmTime, appState.playing && appState.mode === 'film');
      renderNow(true);
    },
    onToggleRays() {
      const next = !rays.isVisible();
      rays.setVisible(next);
      if (next) rays.rebuild(buildFrameState().spin);
      renderNow(true);
    },
    onSeek(sec) {
      appState.filmTime = Math.max(0, Math.min(FILM_DURATION, sec));
      appState.mode = 'film';
      anchorFilmClock(appState.filmTime);
      audio.sync(appState.filmTime, appState.playing);
      renderNow(true);
    },
    onParam(key, val) {
      if (key === 'spin') {
        const s = clampSpin(val);
        appState.orbit.spin = s;
        appState.overrides.spin = s;
        if (rays.isVisible()) rays.rebuild(s);
      } else if (key === 'inclinationDeg') {
        enterExploreFromCurrent(buildFrameState());
        appState.orbit.theta = Math.max(0.12, Math.min(Math.PI - 0.12, val * (Math.PI / 180)));
      } else if (key === 'diskTemp') {
        appState.orbit.diskTemp = val;
        appState.overrides.diskTemp = val;
      } else if (key === 'diskTurb') {
        appState.orbit.diskTurb = val;
        appState.overrides.diskTurb = val;
      }
      renderNow(true);
    },
    onPreset(name) {
      const p = CAMERA_PRESETS[name];
      if (!p) return;
      appState.mode = 'explore';
      appState.playing = false;
      appState.takeoverBlend = 1.0;
      audio.stopSource();
      appState.orbit.r = p.r;
      appState.orbit.theta = p.theta;
      appState.orbit.phi = p.phi;
      appState.orbit.fov = p.fov;
      appState.orbit.spin = p.spin;
      appState.orbit.infallBlend = p.infallBlend;
      appState.orbit.diskIntensity = p.diskIntensity;
      appState.orbit.diskOpacity = p.diskOpacity ?? 1.0;
      appState.orbit.diskRadiusFrac = 1.0;
      appState.orbit.skyBoost = p.skyBoost;
      if (rays.isVisible()) rays.rebuild(p.spin);
      renderNow(true);
    },
    onQuality(q) {
      engine.setQuality(q);
      renderNow(true);
    },
  });

  if (filmCaptureMode) {
    ui.setHudVisible(false);
    engine.setQuality('cinema');
  }

  function renderNow(forceHud = false) {
    const frameState = buildFrameState();
    if (rays.isVisible()) {
      rays.rebuild(frameState.spin);
      rays.animate(frameState.time);
    }
    engine.renderState(frameState);

    const now = performance.now();
    if (forceHud || now - lastHudTs > 60) {
      lastHudTs = now;
      const posK = worldToKerr(frameState.camPos);
      const r = Math.max(0.1, kerrRadius(posK[0], posK[1], posK[2], frameState.spin));
      const incDeg = Math.acos(Math.max(-1, Math.min(1, posK[2] / r))) * (180 / Math.PI);
      ui.update(frameState, {
        mode: appState.mode,
        playing: appState.playing,
        muted: audio.muted,
        raysVisible: rays.isVisible(),
        fps: appState.fps,
        filmTime: appState.filmTime,
        inclinationDeg: incDeg,
      });
    }
    return frameState;
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    dragging = true;
    lastPtrX = e.clientX;
    lastPtrY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
    enterExploreFromCurrent(buildFrameState());
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - lastPtrX;
    const dy = e.clientY - lastPtrY;
    lastPtrX = e.clientX;
    lastPtrY = e.clientY;
    appState.orbit.phi -= dx * 0.0055;
    appState.orbit.theta = Math.max(0.12, Math.min(Math.PI - 0.12, appState.orbit.theta - dy * 0.005));
    renderNow(true);
  });

  const endDrag = () => {
    dragging = false;
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    enterExploreFromCurrent(buildFrameState());
    const minR = kerrHorizonRadius(appState.orbit.spin) + 0.42;
    appState.orbit.r = Math.max(minR, Math.min(48.0, appState.orbit.r * Math.exp(e.deltaY * 0.0012)));
    renderNow(true);
  }, { passive: false });

  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
    if (e.code === 'Space') {
      e.preventDefault();
      if (appState.mode === 'film') {
        appState.playing = !appState.playing;
        anchorFilmClock(appState.filmTime);
        audio.sync(appState.filmTime, appState.playing);
      } else {
        appState.mode = 'film';
        appState.overrides.spin = null;
        appState.playing = true;
        anchorFilmClock(appState.filmTime);
        audio.sync(appState.filmTime, true);
      }
      renderNow(true);
    } else if (e.key === 'h' || e.key === 'H') {
      ui.setHudVisible(!ui.hudVisible);
      renderNow(true);
    } else if (e.key === 'r' || e.key === 'R') {
      const next = !rays.isVisible();
      rays.setVisible(next);
      if (next) rays.rebuild(buildFrameState().spin);
      renderNow(true);
    } else if (e.key === 'm' || e.key === 'M') {
      anchorFilmClock(appState.filmTime);
      audio.setMuted(!audio.muted, appState.filmTime, appState.playing && appState.mode === 'film');
      renderNow(true);
    }
  });

  window.addEventListener('resize', () => {
    engine.resize(window.innerWidth, window.innerHeight);
    renderNow(true);
  });

  let rafId = 0;
  function tick(now) {
    rafId = requestAnimationFrame(tick);
    const dtMs = Math.min(100, Math.max(1, now - lastFrameTs));
    lastFrameTs = now;
    smoothFrameMs = smoothFrameMs * 0.9 + dtMs * 0.1;
    appState.fps = 1000 / Math.max(1, smoothFrameMs);

    if (!filmCaptureMode && !stillMode) {
      if (smoothFrameMs > 28 && engine.adaptiveScale > 0.65) {
        engine.adaptiveScale = Math.max(0.65, engine.adaptiveScale - 0.05);
        engine.resize(window.innerWidth, window.innerHeight);
      } else if (smoothFrameMs < 14 && engine.adaptiveScale < 1.0) {
        engine.adaptiveScale = Math.min(1.0, engine.adaptiveScale + 0.04);
        engine.resize(window.innerWidth, window.innerHeight);
      }
    }

    const dtSec = dtMs * 0.001;
    if (appState.mode === 'film' && appState.playing) {
      const audioTime = audio.getPlaybackTime();
      appState.filmTime = resolveFilmPlaybackTime({
        nowMs: now,
        anchorMs: filmAnchorTs,
        anchorTime: filmAnchorTime,
        audioTime,
        duration: FILM_DURATION,
      });
      if (audioTime !== null) {
        anchorFilmClock(appState.filmTime, now);
      }
    } else if (appState.mode === 'explore') {
      appState.exploreTime += dtSec;
      if (appState.takeoverBlend < 1.0) {
        appState.takeoverBlend = Math.min(1.0, appState.takeoverBlend + dtSec / 0.55);
      }
    }
    renderNow(false);
  }

  renderNow(true);
  if (!stillMode && !filmCaptureMode) {
    rafId = requestAnimationFrame(tick);
  }

  window.GEODESIC = {
    ready: true,
    duration: FILM_DURATION,
    engine,
    appState,
    stopLoop() {
      cancelAnimationFrame(rafId);
      appState.playing = false;
      audio.stopSource();
    },
    setHudVisible(visible) {
      ui.setHudVisible(visible);
    },
    setDrawerOpen(open) {
      ui.setDrawerOpen(open);
    },
    setRaysVisible(visible) {
      rays.setVisible(visible);
      if (visible) rays.rebuild(buildFrameState().spin);
      renderNow(true);
    },
    setQuality(q) {
      engine.setQuality(q);
      renderNow(true);
    },
    renderAtTime(sec) {
      appState.mode = 'film';
      appState.overrides.spin = null;
      appState.overrides.diskTemp = null;
      appState.overrides.diskTurb = null;
      appState.filmTime = Math.max(0, Math.min(FILM_DURATION, sec));
      return renderNow(true);
    },
    applyPreset(name, spinOverride = null) {
      const p = CAMERA_PRESETS[name];
      if (!p) return null;
      appState.mode = 'explore';
      appState.playing = false;
      appState.takeoverBlend = 1.0;
      appState.orbit.r = p.r;
      appState.orbit.theta = p.theta;
      appState.orbit.phi = p.phi;
      appState.orbit.fov = p.fov;
      appState.orbit.spin = spinOverride !== null ? clampSpin(spinOverride) : p.spin;
      appState.orbit.infallBlend = p.infallBlend;
      appState.orbit.diskIntensity = p.diskIntensity;
      appState.orbit.diskOpacity = p.diskOpacity ?? 1.0;
      appState.orbit.diskRadiusFrac = 1.0;
      appState.orbit.skyBoost = p.skyBoost;
      if (rays.isVisible()) rays.rebuild(appState.orbit.spin);
      return renderNow(true);
    },
    renderCustom(overrides) {
      appState.mode = 'explore';
      appState.takeoverBlend = 1.0;
      if (overrides.spin !== undefined) appState.orbit.spin = clampSpin(overrides.spin);
      if (overrides.r !== undefined) appState.orbit.r = overrides.r;
      if (overrides.theta !== undefined) appState.orbit.theta = overrides.theta;
      if (overrides.phi !== undefined) appState.orbit.phi = overrides.phi;
      if (overrides.time !== undefined) appState.exploreTime = overrides.time;
      if (rays.isVisible()) rays.rebuild(appState.orbit.spin);
      return renderNow(true);
    },
  };
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}

})(typeof window !== 'undefined' ? window : globalThis);
