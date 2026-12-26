export function worldToKerr(v) {
  return [v[0], -v[2], v[1]];
}

export function kerrToWorld(k) {
  return [k[0], k[2], -k[1]];
}

export function sphericalToKerrSchild(r, theta, phi, a) {
  const sinT = Math.sin(theta);
  const cosT = Math.cos(theta);
  const rho = Math.sqrt(r * r + a * a);
  return [rho * sinT * Math.cos(phi), rho * sinT * Math.sin(phi), r * cosT];
}

export function clampSpin(a) {
  return Math.max(0, Math.min(0.998, a));
}

export function kerrHorizonRadius(a) {
  const s = clampSpin(a);
  return 1 + Math.sqrt(Math.max(0, 1 - s * s));
}

export function kerrInnerHorizonRadius(a) {
  const s = clampSpin(a);
  return 1 - Math.sqrt(Math.max(0, 1 - s * s));
}

export function kerrIscoRadius(a, prograde = true) {
  const s = clampSpin(a);
  const oneMinusA2 = Math.max(0, 1 - s * s);
  const z1 = 1 + Math.cbrt(oneMinusA2) * (Math.cbrt(1 + s) + Math.cbrt(1 - s));
  const z2 = Math.sqrt(3 * s * s + z1 * z1);
  const term = Math.sqrt(Math.max(0, (3 - z1) * (3 + z1 + 2 * z2)));
  return prograde ? 3 + z2 - term : 3 + z2 + term;
}

export function kerrPhotonOrbitRadius(a, prograde = true) {
  const s = clampSpin(a);
  const sign = prograde ? -1 : 1;
  return 2 * (1 + Math.cos((2 / 3) * Math.acos(sign * s)));
}

export function kerrRadius(x, y, z, a) {
  const a2 = a * a;
  const rho2 = x * x + y * y + z * z;
  const u = rho2 - a2;
  const r2 = 0.5 * (u + Math.sqrt(u * u + 4 * a2 * z * z));
  return Math.sqrt(Math.max(r2, 1e-12));
}

export function kerrMetric(x, y, z, a) {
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

export function metricDot(u, v, m) {
  const lu = u[0] + m.lx * u[1] + m.ly * u[2] + m.lz * u[3];
  const lv = v[0] + m.lx * v[1] + m.ly * v[2] + m.lz * v[3];
  return -u[0] * v[0] + u[1] * v[1] + u[2] * v[2] + u[3] * v[3] + 2 * m.H * lu * lv;
}

export function lowerIndex(u, m) {
  const lu = u[0] + m.lx * u[1] + m.ly * u[2] + m.lz * u[3];
  const h2 = 2 * m.H * lu;
  return [
    -u[0] + h2,
    u[1] + h2 * m.lx,
    u[2] + h2 * m.ly,
    u[3] + h2 * m.lz,
  ];
}

export function kerrHamiltonian(pos, p, a) {
  const m = kerrMetric(pos[0], pos[1], pos[2], a);
  const L = -p[0] + m.lx * p[1] + m.ly * p[2] + m.lz * p[3];
  return 0.5 * (-p[0] * p[0] + p[1] * p[1] + p[2] * p[2] + p[3] * p[3]) - m.H * L * L;
}

export function kerrGeodesicRhs(pos, p, a) {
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

export function observerFourVelocity(pos, a, infallBlend = 0) {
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

export function buildCameraTetrad(pos, right, up, fwd, uObs, a) {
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

export function initializePhoton(pos, dirLocal, tetrad, a) {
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

export function diskFourVelocity(pos, a) {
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

export function computeRedshiftFactor(pCov, uEmit, uObs = null) {
  const eObs = uObs
    ? -(pCov[0] * uObs[0] + pCov[1] * uObs[1] + pCov[2] * uObs[2] + pCov[3] * uObs[3])
    : 1.0;
  const eEmit = -(pCov[0] * uEmit[0] + pCov[1] * uEmit[1] + pCov[2] * uEmit[2] + pCov[3] * uEmit[3]);
  if (eEmit <= 1e-6) return 0.05;
  return Math.max(0.05, Math.min(8.0, eObs / eEmit));
}

export function traceGeodesic(camPos, dirLocal, tetrad, a, opts = {}) {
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

export function bardeenCriticalCurve(a, inclinationRad = Math.PI / 2, samples = 256) {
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

export function novikovThorneTemperature(r, a, baseTemp = 6500) {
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

export function planckBlackbodyLinearRGB(tempKelvin) {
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

export function computeTelemetry(camPosWorld, a, infallBlend = 0) {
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
