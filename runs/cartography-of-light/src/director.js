import { DURATION, glide, track, smooth, smoother, window01, segmentAt, phaseIndexAt } from './timeline.js';
import { clamp, mix, RAD } from './physics/constants.js';
import { trackedWalk } from './physics/star.js';
import { STAR_R, TRAIL } from './worlds/star.js';
import { SUBLENSES } from './worlds/sky.js';
import { bench, WALL_Z, OPENING, SHUTTER_TOP } from './worlds/bench.js';

export const SUN_AZ = -22;
export const SUN_EL = 7;
export const SOURCE_AZ = 226;

export const dirAzEl = (azDeg, elDeg) => {
  const a = azDeg * RAD;
  const e = elDeg * RAD;
  return [Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)];
};
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const norm = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
export const lin = (...terms) => [0, 1, 2].map((k) => terms.reduce((s, [w, v]) => s + w * v[k], 0));

export function basisFor(az, el, roll = 0) {
  const F = dirAzEl(az, el);
  const R0 = norm(cross(F, [0, 1, 0]));
  const U0 = cross(R0, F);
  const c = Math.cos(roll * RAD);
  const s = Math.sin(roll * RAD);
  return { F, R: lin([c, R0], [s, U0]), U: lin([c, U0], [-s, R0]) };
}

export const SOURCE_BASIS = basisFor(SOURCE_AZ, 0);
export const SUN = dirAzEl(SUN_AZ, SUN_EL);

const AZ = glide([[0, 242], [9, 236], [14.5, 230], [18, 226], [25, 223], [30.8, 226], [36, 226], [42.5, 226], [46, 214], [49.5, 183], [51.2, 122], [53, 54], [56, 60], [60, 64], [63.5, 55], [67, 14], [70.5, -9], [76, -16], [85, -21], [88.2, -14], [89.6, 1], [91, 7], [93, 8], [95, 6], [98, 2], [104, 0]], 0.9);
const EL = glide([[0, 10], [7, 4], [10, 14], [12, 2], [14.5, -2], [18, 0], [24, 2], [30.8, 0], [42.5, 0], [49.5, -2], [53, -9], [57, -3], [61, 1], [67, 4], [70.5, 3], [76, -2], [80, -6], [83.5, 4], [85.5, 6.5], [87, 3], [88.2, -9], [89.3, -27], [90.6, -34], [92.5, -29], [95, -25], [98, -28], [100.5, -30.5], [104, -31]], 0.9);
const ROLL = glide([[0, -7], [8, 3], [12, -5], [18, 0], [25, 3], [30.8, 0], [42, 0], [49, -4], [53, 5], [60, -3], [67, 0], [76, 2], [80, -3], [85, 0], [104, 0]], 1.0);
const HFOV = glide([[0, 66], [14, 70], [18, 68], [32, 62], [36, 54], [49, 54], [53, 56], [67, 60], [71, 60], [80, 66], [87, 62], [90, 52], [94, 44], [98, 45], [104, 45]], 1.0);
const EXPOSURE = glide([[0, 0.8], [2, 1.0], [9, 1.0], [10.6, 1.1], [12, 0.85], [15, 0.85], [17, 0.95], [32, 1.0], [89, 1.0], [94, 1.18], [104, 1.24]], 0.4);

const ALT = glide([[0, -33], [6, -20], [9, -7], [10.7, 0.1], [12.2, 2.1], [14.5, 4.6]], 0.6);
const METERS_PER_UNIT = 5.8e7;
export const NEBULA_UNIT = 6.7e16;
const LOG_D = glide([[14.2, 9.572], [14.9, 9.68], [15.5, 9.98], [16.0, 10.50], [16.6, 11.8], [17.3, 14.4], [18, 16.08], [19, 16.35]], 0.25);
const NEB_D = glide([[17, 0.17], [18, 0.20], [21, 0.40], [25, 0.80], [29, 1.18], [32, 1.72], [33.5, 4.2], [35.5, 14], [38, 22], [50, 30]], 0.7);
const NEB_X = glide([[17, 0], [19, 0.02], [23, 0.20], [27, -0.10], [31, -0.16], [33.5, 0], [36, 0]], 0.9);
const NEB_Y = glide([[17, 0], [18.6, -0.04], [21, -0.17], [25, -0.21], [29, -0.15], [32, -0.04], [33.6, 0], [36, 0]], 0.9);
const FRONT = track([[15.25, 0.02], [15.7, 0.26], [16.2, 0.52], [16.8, 0.80], [17.6, 1.06], [18.6, 1.4], [20, 2.2], [21, 3.2]]);

export const LENS_AZ = glide([[30, 66], [32, 50], [33.8, 33], [35.5, 22], [38.5, 9], [41.4, 1.0], [43, -0.5], [45, -7], [47.5, -25], [49.5, -44], [50.5, -52]], 0.8);
const LENS_EL = glide([[30, 5], [35.5, 3], [39, 1.1], [42, -0.1], [45, -1], [49.5, -3]], 0.8);
const LENS_D = glide([[30, 12], [36, 10], [44, 10], [49.5, 8.5]], 0.8);
export const LENS_LENGTH = 0.225;
export const BEAM = { impact: 1.0, before: 60, after: 160, softness: 0.55 };
const BEAM_GAP = glide([[49, 2.2], [50.6, 1.5], [52, 0.5], [53, 0.12]], 0.4);
const BEAM_S = glide([[48, 5], [49.5, 7], [51, 15], [53, 40], [56, 80]], 0.5);
const BEAM_X = glide([[49, 1.5], [49.9, 1.05], [50.6, 0.45], [51.3, 0.10], [52, -0.22], [52.6, -0.66], [53.2, -0.72]], 0.25);
const PULSE_S = track([[45, -60], [47.4, -9], [48.5, 0], [49.8, 8], [51, 24], [52.3, 75], [53.6, 170]]);

const COM_D = glide([[49, 6.3], [51, 4.9], [52.4, 3.35], [53.5, 2.72], [57, 2.25], [59.4, 1.52], [61.5, 0.80], [64, 0.66], [66, 0.74], [68, 1.35], [70.5, 3.0]], 0.7);
const COM_AZ = glide([[49, 46], [52.6, 46], [55, 46], [57.5, 46], [60, 59], [62.5, 55], [64.5, 54], [67, 46], [68.5, 56], [70.5, 74]], 0.7);
const COM_EL = glide([[49, -12.9], [52.8, -12.9], [57, -7], [60, 0], [63, 1.5], [66, -1], [68, -7], [70.5, -14]], 0.7);
const AIR_H = glide([[66, 5.62], [67, 5.5], [68.5, 4.78], [69.7, 4.12], [70.8, 3.55], [72.4, 2.95], [74.5, 2.56], [76.5, 2.18], [78, 1.66], [79.3, 1.20], [80.4, 0.985], [81.6, 0.80], [83.2, 0.60], [85, 0.44], [87, 0.36], [89, 0.34]], 0.6);
const AIR_MARGIN = glide([[66, 1.0], [68.5, 0.5], [70, 2.0], [71.5, 4.2], [74, 5.0], [77, 4.0]], 0.7);
const AIR_PSI = glide([[75, 7.4], [76.5, 4.4], [78, 1.55], [79.2, 0.50], [80.4, 0.20], [82, 0.105], [84, 0.045], [86, 0.018], [88.6, 0]], 0.5);
const AIR_GAIN = glide([[66, 15], [71, 13], [75, 10], [77.5, 8.5], [79.5, 7.5], [81, 6.6], [85, 5.6], [88, 5.2]], 0.8);
const ROOM_X = glide([[85, -28], [86.5, -27], [88, -23], [89.4, -17], [90.8, -9], [92.5, -2], [95, 4], [98, 11], [100.5, 15], [104, 16]], 0.8);
const ROOM_Y = glide([[85, 62], [86.5, 61], [88, 56], [89.4, 47], [90.8, 33], [92.5, 21], [95, 17], [98, 27], [100.5, 36], [104, 39.5]], 0.8);
const ROOM_Z = glide([[84.5, -112], [85.5, -86], [86.5, -52], [87.4, -18], [88.4, 12], [89.4, 30], [90.8, 36], [92.5, 32], [95, 31], [98, 42], [100.5, 54], [104, 59]], 0.7);
const ROOM_FOCUS = glide([[85, 90], [88, 80], [90, 62], [91.5, 45], [93, 36], [95, 34], [98, 50], [100.5, 66], [104, 71]], 0.6);
const PLANET = 6360;
const SUN_FLAT = norm([dirAzEl(SUN_AZ, 0)[0], 0, dirAzEl(SUN_AZ, 0)[2]]);

const TRAIL_DIR = norm(lin([1, [0, 1, 0]], [-dot([0, 1, 0], dirAzEl(SUN_AZ, SUN_EL)), dirAzEl(SUN_AZ, SUN_EL)], [-0.30, dirAzEl(60, 0)]));

const nodes = (() => {
  const n = 25;
  const wander = trackedWalk({ seed: 23, scatterings: n - 1, start: [0, 0, 0], end: [0, 0, 0], wander: 1, growth: 1.03 });
  const peak = [0, 1, 2].map((k) => Math.max(...wander.map((w) => Math.abs(w[k]))));
  const out = [];
  const t0 = -1.2;
  const t1 = 10.55;
  for (let i = 0; i < n; i++) {
    const t = t0 + (t1 - t0) * (i / (n - 1)) ** 0.94;
    out.push({ t, w: wander[i].map((v, k) => v / peak[k]) });
  }
  return out;
})();

function starCamera(t) {
  const b = basisFor(AZ(t), EL(t), ROLL(t));
  const d = t < 14.2 ? STAR_R + ALT(t) : Math.max(STAR_R + ALT(t), 10 ** LOG_D(t) / METERS_PER_UNIT);
  const radius = Math.asin(Math.min(1, STAR_R / d));
  const settle = smoother(Math.log(1.25), Math.log(9), Math.log(d / STAR_R));
  const below = mix(radius + 7.5 * RAD, 0, settle);
  const k = Math.max(0, Math.PI / 2 - below) * smooth(9, 11.5, t);
  const flat = norm([b.F[0], 0, b.F[2]]);
  const aim = norm(lin([1 - settle, flat], [settle, b.F]));
  const out = lin([Math.cos(k), [0, 1, 0]], [-Math.sin(k), aim]);
  return { pos: lin([d, out]), d, b, out };
}

export const SCATTER = nodes;
const NODE_POS = nodes.map(({ t, w }) => {
  const c = starCamera(t);
  const ahead = mix(11, 9, smooth(0, 10, t));
  return lin([1, c.pos], [ahead + w[2] * 2.6, c.b.F], [w[0] * 4.6, c.b.R], [w[1] * 1.7, c.b.U]);
});

function pulseInStar(t, cam) {
  const last = nodes[nodes.length - 1];
  const pts = [];
  let head;
  let idx;
  if (t >= last.t) {
    const p0 = NODE_POS[NODE_POS.length - 1];
    const x = t - last.t;
    const rel = lin([1, p0], [-1, starCamera(last.t).pos]);
    const c = cam;
    const fly = lin([mix(dot(rel, starCamera(last.t).b.F), 7.5, smooth(0, 1.6, x)), c.b.F], [mix(dot(rel, starCamera(last.t).b.R), 2.7, smooth(0, 2, x)), c.b.R], [mix(dot(rel, starCamera(last.t).b.U), 1.05, smooth(0, 1.2, x)), c.b.U]);
    head = lin([1, c.pos], [1, fly]);
    pts.push([...head, 1]);
    const back = 0.55;
    const cb = starCamera(t - back);
    const tail = lin([1, head], [-1, lin([1, c.pos], [-1, cb.pos])]);
    const tl = norm(lin([1, tail], [-1, head]));
    pts.push([...lin([1, head], [Math.min(9, 1.5 + x * 5), tl]), 0]);
    return { pts, flashes: [[...p0, Math.exp(-x * 2.2) * 2.5], [0, 0, 0, 0], [0, 0, 0, 0]] };
  }
  idx = 0;
  while (idx < nodes.length - 2 && t > nodes[idx + 1].t) idx++;
  const f = clamp((t - nodes[idx].t) / (nodes[idx + 1].t - nodes[idx].t), 0, 1);
  head = [0, 1, 2].map((k) => mix(NODE_POS[idx][k], NODE_POS[idx + 1][k], f));
  pts.push([...head, 1]);
  for (let i = idx; i >= 0 && pts.length < TRAIL; i--) {
    const age = t - nodes[i].t;
    pts.push([...NODE_POS[i], Math.exp(-age * 0.62) * (pts.length === TRAIL - 1 ? 0 : 1)]);
  }
  const flashes = [0, 1, 2].map((j) => {
    const i = idx - j;
    return i < 0 ? [0, 0, 0, 0] : [...NODE_POS[i], 1.7 * Math.exp(-(t - nodes[i].t) * 3.4)];
  });
  return { pts, flashes };
}

const subOrbit = Array.from({ length: SUBLENSES }, (_, i) => ({
  r: 0.62 + 0.95 * ((i * 0.61803) % 1), a: i * 2.39996, w: 0.030 * (i % 2 ? 1 : -1) * (1 + (i % 3) * 0.4),
}));

export const DEFAULTS = {
  coreDensity: 1,
  hardness: 1,
  extinctionRv: 3.1,
  scatteringG: 0.6,
  dustLoad: 1,
  lensMass: 1,
  lensShift: 0,
  dustBeta: 0.8,
  windAngle: 0,
  sunElevation: SUN_EL,
  turbidity: 1,
  glass: 'N-SF11',
  incidence: 0,
  apex: 60,
};

export function direct(tIn, { params = DEFAULTS, rig = { yaw: 0, pitch: 0, zoom: 1 }, aspect = 1920 / 804 } = {}) {
  const t = clamp(tIn, 0, DURATION);
  const az = AZ(t) + rig.yaw;
  const el = clamp(EL(t) + rig.pitch, -88, 88);
  const b = basisFor(az, el, ROLL(t));
  const base = Math.tan((HFOV(t) / 2) * RAD);
  const tanX = aspect >= 2.2 ? base * (aspect / (1920 / 804)) ** 0.5 : base * Math.max(0.62, (aspect / 2.2) ** 0.45);
  const tan = [tanX, tanX / aspect];
  const s = {
    t, segment: segmentAt(t), phase: phaseIndexAt(t), F: b.F, R: b.R, U: b.U, tan,
    exposure: EXPOSURE(t), bloom: { tight: 0.10, veil: 0.05 }, vignette: 1, fade: smooth(0, 1.6, t) * (1 - smooth(103.2, 104, t)),
    star: null, nebula: null, sky: null,
  };

  const film0 = basisFor(AZ(t), EL(t), ROLL(t));
  const orbit = (p, zoom = 1, basis = b) => lin([dot(p, film0.F) * zoom, basis.F], [dot(p, film0.R) * zoom, basis.R], [dot(p, film0.U) * zoom, basis.U]);

  if (t < 17.9) {
    const film = starCamera(t);
    const near = t < 14.5;
    const zoomed = near ? film.d : film.d * rig.zoom;
    const cam = { ...film, b, d: zoomed, pos: near ? film.pos : orbit(film.pos, rig.zoom) };
    const p = pulseInStar(t, cam);
    const alt = zoomed - STAR_R;
    s.star = {
      cam: cam.pos, inside: 1 - smooth(5, 12, alt), density: params.coreDensity * mix(1, 0.85, smooth(6, 10, t)),
      gold: 1 - smooth(15.7, 16.7, t), corona: smooth(-1, 1.5, alt), gain: mix(1.0, 1.25, smooth(9, 11, t)) * mix(1, 5, smooth(15.2, 16.4, t)), pulse: 1 - smooth(16.2, 17.2, t),
      trail: p.pts, flashes: p.flashes, d: zoomed, point: mix(5, 60, smooth(16.1, 17.4, t)),
    };
  }

  const hold = 1 - smooth(31, 34, t);
  const nb = rig.yaw || rig.pitch ? basisFor(AZ(t) + rig.yaw * hold, clamp(EL(t) + rig.pitch * hold, -88, 88), ROLL(t)) : b;
  const nebZoom = t < 32 ? rig.zoom : 1;
  const nebD = t < 18.4 ? Math.max(10 ** LOG_D(t) / NEBULA_UNIT, 1e-6) : NEB_D(t);
  const nebFilm = t < 32 ? film0 : SOURCE_BASIS;
  const side = smooth(17, 19, t);
  const nebAt = lin([-nebD, nebFilm.F], [NEB_X(t) * nebD * side, nebFilm.R], [NEB_Y(t) * nebD * side, nebFilm.U]);
  const nebPos = t < 32 ? orbit(nebAt, nebZoom, nb) : nebAt;
  const toStar = norm(lin([-1, nebPos]));
  const nebR = Math.hypot(...nebPos);
  const starAng = 3.48e9 / (nebR * NEBULA_UNIT);
  const starPower = mix(60, 26, smooth(18, 24, t));
  if (t > 15.2 && t < 50) {
    const reach = nebD ** 0.6;
    const px = orbit(lin([1, nebAt], [0.34 * reach, film0.F], [0.10 * reach, film0.R], [-0.035 * reach, film0.U]), nebZoom, nb);
    s.nebula = {
      cam: nebPos, d: nebR, front: FRONT(t), g: params.scatteringG, dust: params.dustLoad, rv: params.extinctionRv, hardness: params.hardness, gain: 1.0,
      stars: smooth(16.6, 18.6, t) * 0.9,
      star: { ang: starAng, power: t < 17.9 || t >= 32 ? 0 : starPower },
      pulse: { power: window01(18.5, 20, 30, 31.6, t), b: px, a: lin([1, px], [0.55, nb.F], [-0.10, nb.R], [0.045, nb.U]) },
      offscreen: t >= 32,
    };
  }

  const lensOn = smooth(31.4, 33.2, t) * (1 - smooth(52, 54.5, t));
  const polar = lin([-LENS_D(t), dirAzEl(SOURCE_AZ + LENS_AZ(t) + params.lensShift, LENS_EL(t))]);
  const along = smoother(49.4, 52.4, t);
  const lensLength = LENS_LENGTH * params.lensMass;
  const beamAt = (q) => {
    const bend = lensLength / BEAM.impact;
    const x = BEAM.impact - (bend / 2) * (q + Math.sqrt(q * q + BEAM.softness ** 2));
    return lin([-q, SOURCE_BASIS.F], [x, SOURCE_BASIS.U]);
  };
  const follow = lin([1, beamAt(BEAM_S(t))], [-BEAM_GAP(t), dirAzEl(SOURCE_AZ - 88, 4)]);
  const lensAt = lin([1 - along, polar], [along, follow]);
  const lensPos = t > 34 && t < 52 ? orbit(lensAt, rig.zoom) : lensAt;
  const lensDist = Math.hypot(...lensPos);
  const thetaE = Math.sqrt(lensLength / lensDist) * lensOn;
  s.sky = {
    lens: {
      dir: norm(lin([-1, lensPos])), dist: lensDist, thetaE, subE: 0.0085 * lensOn, shadow: 0.2 * thetaE, shimmer: lensOn, length: lensLength,
      sub: subOrbit.map((q) => { const a = q.a + q.w * (t - 40); return [q.r * thetaE * Math.cos(a), q.r * thetaE * Math.sin(a)]; }),
    },
    stars: t < 12 ? smooth(10.8, 12, t) * 0.55 : 1,
    galaxies: smooth(32, 36, t) * (1 - smooth(52, 56, t) * 0.7),
    haze: smooth(32, 36, t) * mix(1, 0.35, smooth(50, 53, t)),
    nebula: null,
    source: { dir: toStar, ang: starAng, power: t >= 32 && t < 54 ? starPower * mix(1, 1.25, smooth(33, 36, t)) : 0, spikes: 1 },
    sun: { dir: SUN, ang: 0.0046, power: 0, glow: 1 },
    gain: 1,
  };
  if (t >= 32 && s.nebula) {
    const R = norm(cross(toStar, [0, 1, 0]));
    const need = Math.min(1.35 * Math.max(tan[0], tan[1] * 1.3), 2.75 / Math.max(nebR, 0.1));
    s.nebula.view = { F: toStar, R, U: cross(R, toStar), tan: [need, need] };
    s.sky.nebula = s.nebula.view;
  }
  if (t > 43.5 && t < 54) {
    const pts = [];
    const near = BEAM_S(t) * along;
    const screenX = (q) => { const p = lin([1, beamAt(q)], [-1, lensPos]); return Math.atan2(dot(p, b.R), dot(p, b.F)); };
    const early = PULSE_S(t);
    const handoff = smooth(49.0, 50.0, t);
    const aim = mix(screenX(early), Math.atan(BEAM_X(t) * tan[0]), handoff);
    let ride = early;
    if (handoff > 0) {
      let lo = -60;
      let hi = 170;
      for (let i = 0; i < 44; i++) { const m = (lo + hi) / 2; if (screenX(m) > aim) lo = m; else hi = m; }
      ride = (lo + hi) / 2;
    }
    const head = ride;
    const lit = smooth(43.5, 46.5, t) * (1 - smooth(52.15, 52.65, t));
    const tail = mix(6, BEAM_GAP(t) * 0.95, along);
    const qs = [];
    for (let i = 0; i < 64; i++) {
      const u = (i / 63) * 2 - 1;
      const v = Math.sinh(u * 5.2) / Math.sinh(5.2);
      qs.push(v * (v < 0 ? BEAM.before : BEAM.after));
      if (along > 0.01) qs.push(ride + v * 60);
    }
    qs.sort((x, y) => x - y);
    for (const q of qs) {
      const p = lin([1, beamAt(q)], [-1, lensPos]);
      const lag = head - q;
      const bead = lag >= 0 ? 0.35 * Math.exp(-lag / tail) + 0.65 * Math.exp(-lag / (tail * 0.22)) : Math.exp(-((lag / (tail * 0.02)) ** 2));
      const clear = smooth(0.15, 1.6, Math.hypot(...p));
      pts.push([...p, clear * lit * (0.06 * smooth(-60, -30, q) * (1 - smooth(110, 160, q)) + 2.6 * bead)]);
    }
    s.thread = { points: pts, color: [1.0, 0.93, 0.82], width: 0.012 };
  }
  if (t > 49.6 && t < 72) {
    const d = 10 ** COM_D(t);
    const at = lin([-d, dirAzEl(COM_AZ(t), COM_EL(t))]);
    const cam = orbit(at, rig.zoom);
    const r = Math.hypot(...cam);
    const trail = norm(lin([1, TRAIL_DIR], [-dot(TRAIL_DIR, SUN), SUN]));
    const w = params.windAngle * RAD;
    s.comet = {
      cam, d: r, sun: SUN, trail, ion: lin([-Math.cos(w), SUN], [Math.sin(w), trail]), beta: params.dustBeta,
      tails: smooth(5.2, 3.2, Math.log10(r)), jets: 1, spin: 0.5 + t * 0.045, gain: smooth(49.8, 51.2, t) * (1 - smooth(70.6, 71.8, t)),
      glint: 60 * smooth(50.2, 51.6, t) * smooth(2.4, 3.6, Math.log10(r)), grains: smooth(60, 14, r) * (1 - smooth(67.1, 67.9, t)), focus: clamp(r * 0.9, 2.2, 5),
    };
    s.sky.sun.power = 40 * smooth(53, 56, t);
  }
  if (t > 66.4) {
    const h = 10 ** AIR_H(t);
    const D = PLANET + h;
    const free = 90 - Math.asin(PLANET / D) / RAD - AIR_MARGIN(t);
    const psi = mix(free, AIR_PSI(t), smoother(73.4, 78.4, t)) * RAD;
    const heading = SUN_FLAT;
    const out = lin([Math.cos(psi), [0, 1, 0]], [-Math.sin(psi), heading]);
    const drop = 2 * Math.sin(psi / 2) ** 2;
    const cam = [out[0] * D, h * Math.cos(psi) - PLANET * drop, out[2] * D];
    const sun = params.sunElevation === SUN_EL ? SUN : dirAzEl(SUN_AZ, params.sunElevation);
    s.air = {
      visible: true, cam, h, psi, sun, ahead: heading, turbidity: params.turbidity, gain: AIR_GAIN(t), cloud: smooth(1.9, 1.45, AIR_H(t)), disc: smooth(67, 69, t), cirrus: smooth(2.3, 1.7, AIR_H(t)),
      fog: 0.55 * Math.exp(-(((h - 9.6) / 0.55) ** 2)), cover: 0, spikes: 1 - smooth(2.0, 1.4, AIR_H(t)), localSun: params.sunElevation - psi / RAD,
    };
    s.sky.sun.power *= 1 - smooth(66.6, 67.4, t);
    s.sky.stars *= 1 - smooth(2.3, 1.5, AIR_H(t));
  }
  if (t > 84.4) {
    const b0 = bench({ glass: params.glass, incidence: params.incidence, apex: params.apex, sunAz: SUN_AZ, sunEl: Math.max(2.5, params.sunElevation), designEl: SUN_EL });
    const at = [ROOM_X(t), ROOM_Y(t), ROOM_Z(t)];
    const focus = ROOM_FOCUS(t);
    const pivot = lin([1, at], [focus, film0.F]);
    const cam = lin([1, pivot], [1, orbit(lin([-focus, film0.F]), rig.zoom)]);
    cam[1] = Math.max(1.2, cam[1]);
    const adapt = smooth(86.4, 90.2, t);
    const warm = smooth(14, 4, params.sunElevation);
    const day = mix(0.55, 1, smooth(0, 7, params.sunElevation));
    s.room = {
      bench: b0, cam, focus: focus * rig.zoom, aperture: mix(0.10, 0.22, smooth(89, 93, t)) * (1 - 0.45 * smooth(97, 100, t)),
      sunE: [1.0, mix(0.90, 0.72, warm), mix(0.78, 0.42, warm)].map((v) => v * 74 * day * mix(0.42, 1, adapt)), skyLow: [2.2, 1.5, 0.95].map((v) => v * mix(1, 1.7, adapt)), skyHigh: [0.42, 0.72, 1.30].map((v) => v * mix(1, 1.7, adapt)),
      ambient: [0.105, 0.086, 0.074].map((v) => v * mix(0.5, 1, adapt)), dust: mix(0.00022, 0.00012, smooth(90.5, 94, t)) * smooth(85.6, 87.4, t), motes: 2.2 * smooth(85.8, 87.2, t),
    };
    if (s.air) s.air.visible = seesWindow(cam, b, tan);
  }
  s.scale = scaleAt(t, s, rig);
  return s;
}

function seesWindow(cam, b, tan) {
  if (cam[2] < WALL_Z) return true;
  const corners = [];
  for (const x of [OPENING.x0, OPENING.x1]) for (const y of [OPENING.y0, OPENING.y1]) corners.push(lin([1, [x, y, WALL_Z]], [-1, cam]));
  const planes = [lin([tan[0], b.F], [1, b.R]), lin([tan[0], b.F], [-1, b.R]), lin([tan[1], b.F], [1, b.U]), lin([tan[1], b.F], [-1, b.U]), b.F];
  return planes.every((p) => corners.some((c) => dot(c, p) > 0));
}

export const LOG_SCALE = glide([[0, -2], [3, 0.4], [9, 6.2], [11, 7.6], [14.5, 9.4], [16.3, 11.2], [18, 16.0], [25, 16.8], [32, 17.4], [35.5, 19.2], [42, 20], [49.5, 19.6], [51.3, 14], [53, 9.6], [58, 7.2], [63, 4.1], [67, 6.2], [70.5, 7.6], [76, 6.4], [80, 4.6], [85, 3.4], [88.6, 0.7], [93, -0.5], [99, -1.6], [104, -2]], 0.8);

function scaleAt(t, s, rig) {
  return LOG_SCALE(t) + Math.log10(rig.zoom);
}
