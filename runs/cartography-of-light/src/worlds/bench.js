import { RAD } from '../physics/constants.js';
import { prismPlanes, tracePrism, sellmeier, dispersionFan, angularDispersion, minimumDeviation, skewIndex, whiteFromSamples } from '../physics/prism.js';
import { spectralSamples } from '../physics/spectrum.js';

export const PRISM = { side: 5.6, height: 6.6, bevel: 0.15 };
export const MULLIONS = [-54, -14];
export const RIDE = 0.27;
export const WALL_Z = -64;
export const SHUTTER_Z = -57;
export const SHUTTER_TOP = 46;
export const SHUTTER_DEPTH = 1.8;
export const OPENING = { x0: -62, x1: 10, y0: 1.2, y1: 104 };
export const SLIT = 0.7;
export const NOTE = { x: 25.5, z: -0.6, yaw: -2.2 * RAD, halfW: 15, halfD: 10.5 };
export const FAN = 24;
export const PHOTON_NM = 500.7;
export const LOUVRE = { pitch: 2.9, side: 3, end: 4 };
const PHOTON_RIDE = 0.52;
const PAGE_Y = 0.39;
const DESIGN_YAW = 31.6;

export function sunVector(azDeg, elDeg) {
  const a = azDeg * RAD;
  const e = elDeg * RAD;
  return [Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)];
}

const ramp = (a, b, x) => {
  const f = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return f * f * (3 - 2 * f);
};

export function shutterOpen(x, y, slitX) {
  const over = ramp(SHUTTER_TOP - 0.6, SHUTTER_TOP + 0.6, y);
  const slit = 1 - ramp(SLIT * 0.8, SLIT * 1.5, Math.abs(x - slitX));
  const [a, b] = x < slitX ? [OPENING.x0 - 3, slitX - SLIT] : [slitX + SLIT, OPENING.x1 + 3];
  const leaf = (b - a) / 2;
  const across = (((x - a) / leaf) % 1 + 1) % 1;
  const side = Math.min(across, 1 - across) * leaf;
  const end = Math.min(y - OPENING.y0, SHUTTER_TOP - y);
  const v = ((y / LOUVRE.pitch) % 1 + 1) % 1;
  const gap = ramp(0.74, 0.88, v) * (1 - ramp(0.985, 1, v)) * ramp(LOUVRE.side, LOUVRE.side + 0.3, side) * ramp(LOUVRE.end, LOUVRE.end + 0.3, end);
  return Math.max(over, slit, gap);
}

const cache = new Map();

export function bench({ glass, incidence, apex, sunAz, sunEl, designEl }) {
  const key = [glass, incidence, apex, sunAz, sunEl].join('|');
  if (cache.has(key)) return cache.get(key);
  const reference = prismPlanes({ apexDeg: 60, side: PRISM.side, height: PRISM.height, bevel: PRISM.bevel, yaw: DESIGN_YAW * RAD });
  const prism = prismPlanes({ apexDeg: apex, side: PRISM.side, height: PRISM.height, bevel: PRISM.bevel, yaw: (DESIGN_YAW - incidence) * RAD });
  const sun = sunVector(sunAz, sunEl);
  const dir = sun.map((v) => -v);
  const design = sunVector(sunAz, designEl);
  const entrance = [reference.points[0], reference.points[2]];
  const aim = [mixv(entrance[0][0], entrance[1][0], 0.5), 0, mixv(entrance[0][1], entrance[1][1], 0.5)];
  const slope = design[0] / design[2];
  const slitX = aim[0] + slope * (SHUTTER_Z - aim[2]);
  const flat = [dir[0], dir[2]].map((v) => v / Math.hypot(dir[0], dir[2]));
  const perp = [-flat[1], flat[0]];
  const tanEl = Math.tan(sunEl * RAD);
  const through = [slitX + (dir[0] / dir[2]) * (0 - SHUTTER_Z), 0];
  const beamHalf = SLIT * Math.abs(perp[0]);
  const spans = prism.points.map((p) => (p[0] - through[0]) * perp[0] + (p[1] - through[1]) * perp[1]);
  const reachBack = 30;
  const originAt = (offset, y) => [
    through[0] + perp[0] * offset - flat[0] * reachBack,
    y + reachBack * tanEl,
    through[1] + perp[1] * offset - flat[1] * reachBack,
  ];
  const mid = originAt(0, PRISM.height * RIDE);
  const samples = spectralSamples(FAN);
  const white = whiteFromSamples(samples);
  const sumY = samples.reduce((s, q) => s + q.xyz[1], 0);
  const fan = samples.map((q) => {
    const n = sellmeier(glass, q.nm);
    const centre = tracePrism(mid, dir, prism.planes, n);
    const lo = tracePrism(originAt(-beamHalf * 0.92, PRISM.height * RIDE), dir, prism.planes, n);
    const hi = tracePrism(originAt(beamHalf * 0.92, PRISM.height * RIDE), dir, prism.planes, n);
    const clean = [centre, lo, hi].every((r) => r.transmitted && r.internalReflections === 0 && r.planesHit[1] < 3);
    const rgb = linearRgb(q.xyz).map((v, k) => v / sumY / white[k]);
    if (!clean) return { nm: q.nm, n, lit: 0, e: [0, 0], d: [1, 0], half: 0.01, rgb, dir: null };
    const l = Math.hypot(centre.dir[0], centre.dir[2]);
    const d = [centre.dir[0] / l, centre.dir[2] / l];
    const at = (r) => { const p = r.points[r.points.length - 1]; return [p[0], p[2]]; };
    const e = at(centre);
    const a = at(lo);
    const b = at(hi);
    const w = Math.abs((b[0] - a[0]) * -d[1] + (b[1] - a[1]) * d[0]) / 0.92 / 2;
    return { nm: q.nm, n, lit: centre.throughput * (beamHalf / Math.max(w, 0.05)), e, d, half: Math.max(w, 0.05), rgb, dir: centre.dir };
  });
  const nPhoton = sellmeier(glass, PHOTON_NM);
  const nEff = skewIndex(nPhoton, sunEl * RAD);
  const entry = prism.planes.slice(0, 3).map((p) => -(p.n[0] * flat[0] + p.n[2] * flat[1]));
  const ray = tracePrism(originAt(0, PRISM.height * PHOTON_RIDE), dir, prism.planes, nPhoton);
  const exit = ray.points[ray.points.length - 1];
  const drop = ray.transmitted && ray.dir[1] < -1e-3 ? (PAGE_Y - exit[1]) / ray.dir[1] : 0;
  const land = exit.map((v, k) => v + ray.dir[k] * Math.min(Math.max(drop, 0), 60));
  const incidenceDeg = Math.acos(Math.min(1, Math.max(-1, ray.planesHit ? entry[ray.planesHit[0]] ?? 0 : 0))) / RAD;
  const deg = (r) => (r === null ? null : r / RAD);
  const bend = ray.transmitted ? Math.acos(Math.min(1, Math.max(-1, (ray.dir[0] * dir[0] + ray.dir[2] * dir[2]) / (Math.hypot(ray.dir[0], ray.dir[2]) * Math.hypot(dir[0], dir[2]))))) : null;
  const wide = dispersionFan({ material: glass, prism, origin: mid, dir, count: 32 });
  const result = {
    prism, sun, dir, flat, perp, tanEl, through, beamHalf, slitX, fan, silhouette: [Math.min(...spans), Math.max(...spans)],
    nPhoton, photonNm: PHOTON_NM, land, nEff, incidenceDeg, deviationDeg: deg(bend), minimumDeviationDeg: deg(minimumDeviation(nEff, apex)),
    dispersionDeg: angularDispersion(wide) / RAD, transmitted: fan.some((f) => f.lit > 0), internal: ray.internalReflections ?? 0, throughput: ray.throughput, ray,
    glass, apex, key,
  };
  cache.set(key, result);
  if (cache.size > 64) cache.delete(cache.keys().next().value);
  return result;
}

const mixv = (a, b, t) => a + (b - a) * t;
const linearRgb = ([x, y, z]) => [
  3.2404542 * x - 1.5371385 * y - 0.4985314 * z,
  -0.969266 * x + 1.8760108 * y + 0.041556 * z,
  0.0556434 * x - 0.2040259 * y + 1.0572252 * z,
];
