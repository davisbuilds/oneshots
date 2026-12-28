import { RAD } from './constants.js';
import { spectralSamples, gamutFit, xyzToLinearSrgb } from './spectrum.js';

export const GLASS = {
  'N-SF11': {
    label: 'N-SF11 dense flint',
    B: [1.73759695, 0.313747346, 1.89878101],
    C: [0.013188707, 0.0623068142, 155.23629],
  },
  'N-BK7': {
    label: 'N-BK7 borosilicate crown',
    B: [1.03961212, 0.231792344, 1.01046945],
    C: [0.00600069867, 0.0200179144, 103.560653],
  },
  'Fused Silica': {
    label: 'Fused silica (Malitson 1965)',
    B: [0.6961663, 0.4079426, 0.8974794],
    C: [0.0684043 ** 2, 0.1162414 ** 2, 9.896161 ** 2],
  },
  Diamond: {
    label: 'Diamond (Peter 1923)',
    B: [0.3306, 4.3356, 0],
    C: [0.175 ** 2, 0.106 ** 2, 1],
  },
};

export const FRAUNHOFER = { C: 656.2725, d: 587.5618, F: 486.1327 };

export function sellmeier(name, nm) {
  const { B, C } = GLASS[name];
  const l2 = (nm / 1000) ** 2;
  let n2 = 1;
  for (let i = 0; i < 3; i++) n2 += (B[i] * l2) / (l2 - C[i]);
  return Math.sqrt(n2);
}

export function abbeNumber(name) {
  return (sellmeier(name, FRAUNHOFER.d) - 1) / (sellmeier(name, FRAUNHOFER.F) - sellmeier(name, FRAUNHOFER.C));
}

export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
export const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const normalize = (a) => scale(a, 1 / Math.hypot(...a));

export function refract(dir, normal, eta) {
  const c = -dot(dir, normal);
  const k = 1 - eta * eta * (1 - c * c);
  if (k < 0) return null;
  return add(scale(dir, eta), scale(normal, eta * c - Math.sqrt(k)));
}

export const reflect = (dir, normal) => add(dir, scale(normal, -2 * dot(dir, normal)));

export function fresnel(cosI, n1, n2) {
  const s = (n1 / n2) * Math.sqrt(Math.max(0, 1 - cosI * cosI));
  if (s >= 1) return { Rs: 1, Rp: 1, R: 1, Ts: 0, Tp: 0, T: 0 };
  const cosT = Math.sqrt(1 - s * s);
  const Rs = ((n1 * cosI - n2 * cosT) / (n1 * cosI + n2 * cosT)) ** 2;
  const Rp = ((n1 * cosT - n2 * cosI) / (n1 * cosT + n2 * cosI)) ** 2;
  const power = (n2 * cosT) / (n1 * cosI);
  const Ts = power * ((2 * n1 * cosI) / (n1 * cosI + n2 * cosT)) ** 2;
  const Tp = power * ((2 * n1 * cosI) / (n2 * cosI + n1 * cosT)) ** 2;
  return { Rs, Rp, R: (Rs + Rp) / 2, Ts, Tp, T: (Ts + Tp) / 2 };
}

export function minimumDeviation(n, apexDeg) {
  const s = n * Math.sin((apexDeg * RAD) / 2);
  if (s > 1) return NaN;
  return 2 * Math.asin(s) - apexDeg * RAD;
}

export function deviation(n, apexDeg, incidence) {
  const A = apexDeg * RAD;
  const r1 = Math.asin(Math.sin(incidence) / n);
  const s = n * Math.sin(A - r1);
  if (Math.abs(s) > 1) return NaN;
  return incidence + Math.asin(s) - A;
}

export const skewIndex = (n, elevation) => Math.sqrt(n * n - Math.sin(elevation) ** 2) / Math.cos(elevation);

export function prismPlanes({ apexDeg = 60, side = 0.32, height = 0.5, bevel = 0.012, center = [0, 0], yaw = 0 }) {
  const A = apexDeg * RAD;
  const altitude = side * Math.cos(A / 2);
  const base = 2 * side * Math.sin(A / 2);
  const apex = [0, (altitude * 2) / 3];
  const left = [-base / 2, -altitude / 3];
  const right = [base / 2, -altitude / 3];
  const rot = ([x, z]) => [
    center[0] + x * Math.cos(yaw) - z * Math.sin(yaw),
    center[1] + x * Math.sin(yaw) + z * Math.cos(yaw),
  ];
  const pts = [apex, right, left].map(rot);
  const planes = [];
  const sides = [];
  const mid = [(pts[0][0] + pts[1][0] + pts[2][0]) / 3, (pts[0][1] + pts[1][1] + pts[2][1]) / 3];
  for (let i = 0; i < 3; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % 3];
    let n = normalize([q[1] - p[1], 0, -(q[0] - p[0])]);
    let d = n[0] * p[0] + n[2] * p[1];
    if (n[0] * mid[0] + n[2] * mid[1] > d) {
      n = scale(n, -1);
      d = -d;
    }
    sides.push({ n, d });
  }
  planes.push(...sides);
  planes.push({ n: [0, 1, 0], d: height });
  planes.push({ n: [0, -1, 0], d: 0 });
  for (let i = 0; i < 3; i++) {
    const p = pts[i];
    const n = normalize([p[0] - mid[0], 0, p[1] - mid[1]]);
    planes.push({ n, d: n[0] * p[0] + n[2] * p[1] - bevel });
  }
  for (const s of sides) {
    const n = normalize([s.n[0], 1, s.n[2]]);
    planes.push({ n, d: (s.d + height) / Math.SQRT2 - bevel * 0.6 });
  }
  return { planes, points: pts, mid, apexDeg };
}

export function intersectConvex(origin, dir, planes, inside) {
  let near = -Infinity;
  let far = Infinity;
  let nearPlane = -1;
  let farPlane = -1;
  for (let i = 0; i < planes.length; i++) {
    const { n, d } = planes[i];
    const denom = dot(n, dir);
    const dist = d - dot(n, origin);
    if (Math.abs(denom) < 1e-12) {
      if (dist < 0) return null;
      continue;
    }
    const t = dist / denom;
    if (denom < 0) {
      if (t > near) {
        near = t;
        nearPlane = i;
      }
    } else if (t < far) {
      far = t;
      farPlane = i;
    }
  }
  if (inside) return far > 1e-9 ? { t: far, plane: farPlane } : null;
  if (near > far || near < 1e-9) return null;
  return { t: near, plane: nearPlane };
}

export function tracePrism(origin, dir, planes, n, maxBounces = 6) {
  const enter = intersectConvex(origin, dir, planes, false);
  if (!enter) return { points: [origin], transmitted: false, throughput: 0, dir };
  const normal = planes[enter.plane].n;
  const f = fresnel(-dot(dir, normal), 1, n);
  let p = add(origin, scale(dir, enter.t));
  let d = refract(dir, normal, 1 / n);
  const points = [origin, p];
  const planesHit = [enter.plane];
  let ts = f.Ts;
  let tp = f.Tp;
  let blind = f.T;
  for (let i = 0; i < maxBounces; i++) {
    const hit = intersectConvex(p, d, planes, true);
    if (!hit) break;
    p = add(p, scale(d, hit.t));
    points.push(p);
    planesHit.push(hit.plane);
    const nOut = planes[hit.plane].n;
    const g = fresnel(dot(d, nOut), n, 1);
    const out = refract(d, scale(nOut, -1), n);
    if (out && g.T > 0.05) {
      return { points, planesHit, transmitted: true, internalReflections: i, throughput: (ts * g.Ts + tp * g.Tp) / 2, unpolarisedThroughput: blind * g.T, dir: normalize(out) };
    }
    ts *= g.Rs;
    tp *= g.Rp;
    blind *= g.R;
    d = reflect(d, nOut);
  }
  return { points, planesHit, transmitted: false, internalReflections: maxBounces, throughput: 0, dir: d };
}

export function dispersionFan({ material, prism, origin, dir, count = 32 }) {
  return spectralSamples(count).map((s) => {
    const n = sellmeier(material, s.nm);
    return { ...s, n, ...tracePrism(origin, dir, prism.planes, n) };
  });
}

export function angularDispersion(fan) {
  const lit = fan.filter((r) => r.transmitted && r.internalReflections === 0);
  if (lit.length < 2) return 0;
  const c = dot(lit[0].dir, lit[lit.length - 1].dir);
  return Math.acos(Math.min(1, Math.max(-1, c)));
}

export function whiteFromSamples(samples) {
  const xyz = [0, 0, 0];
  let y = 0;
  for (const s of samples) {
    for (let k = 0; k < 3; k++) xyz[k] += s.xyz[k] * s.step;
    y += s.xyz[1] * s.step;
  }
  return gamutFit(xyzToLinearSrgb(xyz.map((v) => v / y)));
}
