import { photonAt } from './photon.js';
import { DURATION, glide, track, smooth, smoother, window01, segmentAt, phaseIndexAt } from './timeline.js';
import { clamp, mix, RAD } from './physics/constants.js';
import { trackedWalk, meanFreePathAt } from './physics/star.js';
import { imagePositions, SHADOW_PER_LENGTH } from './physics/lens.js';
import { STAR_R, TRAIL } from './worlds/star.js';
import { SUBLENSES } from './worlds/sky.js';
import { bench, shutterOpen, WALL_Z, OPENING, SHUTTER_Z } from './worlds/bench.js';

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

const AZ = glide([[0, 242], [9, 236], [14.5, 230], [18, 226], [25, 223], [30.8, 226], [36, 226], [42.5, 226], [46, 214], [49.5, 183], [50.5, 142], [51.5, 94], [52.4, 68], [53.4, 58], [56, 60], [60, 62], [61.6, 53], [63.1, 38], [64.4, 14], [65.6, -5], [67, -13], [69, -16], [70.5, -15], [76, -16], [85, -21], [88.2, -14], [89.6, 1], [91, 7], [93, 8], [95, 6], [98, 2], [104, 0]], 0.9);
const EL = glide([[0, 10], [7, 4], [10, 14], [12, 2], [14.5, -2], [18, 0], [24, 2], [30.8, 0], [42.5, 0], [49.5, -2], [53, -9], [57, -3], [61, 1], [63.6, 2.5], [66, -0.4], [68.4, 0.2], [70.5, 2.2], [73, 1], [76, -2], [80, -6], [83.5, 4], [85.5, 6.5], [87, 3], [88.2, -9], [89.3, -27], [90.6, -36], [92.5, -35], [95, -34], [98, -36], [100.5, -36.5], [104, -36.5]], 0.9);
const ROLL = glide([[0, -7], [8, 3], [12, -5], [18, 0], [25, 3], [30.8, 0], [42, 0], [49, -4], [53, 5], [60, -3], [67, 0], [76, 2], [80, -3], [85, 0], [104, 0]], 1.0);
const HFOV = glide([[0, 66], [14, 70], [18, 68], [32, 62], [36, 54], [49, 54], [53, 56], [67, 60], [71, 60], [80, 66], [87, 62], [90, 52], [94, 44], [98, 45], [104, 45]], 1.0);
const EXPOSURE = glide([[0, 0.8], [2, 1.0], [9, 1.0], [10.6, 1.1], [12, 0.85], [15, 0.85], [17, 0.95], [32, 1.0], [89, 1.0], [94, 1.36], [104, 1.52]], 0.4);

const ALT = glide([[0, -33], [6, -20], [9, -7], [10.7, 0.1], [12.2, 2.1], [14.5, 4.6]], 0.6);
const METERS_PER_UNIT = 5.8e7;
export const NEBULA_UNIT = 6.7e16;
export const RULER = { star: METERS_PER_UNIT, nebula: NEBULA_UNIT, galaxy: 1.5e19, comet: 1700, air: 1000, room: 0.01 };
export const radiusFraction = (t) => clamp(t / 10.6, 0, 1) ** 0.55;
const LOG_D = glide([[14.2, 9.572], [14.8, 9.70], [15.3, 9.97], [15.8, 10.42], [16.3, 11.10], [16.8, 12.35], [17.35, 14.35], [18, 16.08], [19, 16.35]], 0.28);
const NEB_D = glide([[17, 0.17], [18, 0.20], [21, 0.40], [25, 0.80], [29, 1.18], [32, 1.72], [33.5, 4.2], [35.5, 14], [38, 22], [50, 30]], 0.7);
const NEB_X = glide([[17, 0], [19, 0.02], [23, 0.20], [27, -0.10], [31, -0.16], [33.5, 0], [36, 0]], 0.9);
const NEB_Y = glide([[17, 0], [18.6, -0.04], [21, -0.17], [25, -0.21], [29, -0.15], [32, -0.04], [33.6, 0], [36, 0]], 0.9);
const FRONT = track([[15.3, 0.02], [15.9, 0.18], [16.5, 0.42], [17.2, 0.74], [18, 1.08], [19, 1.48], [20.2, 2.3], [21, 3.2]]);

export const LENS_AZ = glide([[30, 66], [32, 50], [33.8, 33], [35.5, 22], [38.5, 9], [41.4, 1.0], [43, -0.5], [45, -7], [47.5, -25], [49.5, -44], [50.5, -52]], 0.8);
const LENS_EL = glide([[30, 5], [35.5, 3], [39, 1.1], [42, -0.1], [45, -1], [49.5, -3]], 0.8);
const LENS_D = glide([[30, 12], [36, 10], [44, 10], [49.5, 8.5]], 0.8);
export const LENS_LENGTH = 0.225;
export const BEAM = { impact: 1.5, before: 60, after: 160, softness: 0.55 };
const BEAM_GAP = glide([[49, 2.2], [50.6, 1.5], [52, 0.5], [53, 0.12]], 0.4);
const BEAM_S = glide([[48, 5], [49.5, 7], [51, 15], [53, 40], [56, 80]], 0.5);
const BEAM_X = glide([[48.2, 0.02], [48.7, -0.24], [49.2, -0.52], [49.8, -0.60], [50.6, -0.42], [51.3, -0.14], [52, -0.30], [52.6, -0.50], [53.2, -0.52]], 0.3);
const PULSE_S = track([[45, -60], [47.4, -9], [48.5, -0.2], [49.8, 4], [51, 24], [52.3, 75], [53.6, 170]]);

const COM_D = glide([[49, 4.5], [50.2, 3.82], [51.2, 3.42], [52.4, 3.08], [53.5, 2.80], [57, 2.25], [59.4, 1.54], [61.5, 0.95], [64, 0.88], [65.8, 0.88], [67, 0.78], [68.2, 0.68], [69.4, 0.78], [71, 1.2]], 0.7);
const COM_AZ = glide([[49, 152], [50.0, 141], [50.6, 121], [51.3, 91], [52.4, 58], [54, 48], [57.5, 46], [59.6, 56], [61, 53], [62.4, 45], [63.6, 28], [64.8, 5], [65.8, -14], [66.5, -14.5], [67.3, 2], [68.2, 32], [69.2, 64], [70.5, 90]], 0.55);
const COM_EL = glide([[49, -14], [51, -13.5], [52.8, -12.9], [57, -7], [60, 0], [63, 1.0], [65.8, 2.4], [66.6, 1.8], [68, -4], [70.5, -12]], 0.6);
const AIR_H = glide([[64, 5.85], [65.5, 5.62], [66.6, 5.36], [67.6, 5.02], [68.6, 4.62], [69.6, 4.13], [70.8, 3.55], [72.4, 2.95], [74.5, 2.56], [76.5, 2.18], [78, 1.66], [79.3, 1.20], [80.4, 0.985], [81.6, 0.80], [83.2, 0.62], [84.4, 0.47], [85.4, 0.24], [86.4, -0.10], [87.4, -0.42], [89, -0.6]], 0.5);
const AIR_MARGIN = glide([[64, 11], [66, 10.5], [67.5, 8.5], [69, 5.5], [70.5, 4.0], [72, 4.4], [74, 5.0], [77, 4.0]], 0.7);
const AIR_PSI = glide([[75, 7.4], [76.5, 4.4], [78, 1.55], [79.2, 0.50], [80.4, 0.20], [82, 0.105], [84, 0.045], [86, 0.018], [88.6, 0]], 0.5);
const AIR_GAIN = glide([[66, 15], [71, 13], [75, 10], [77.5, 8.5], [79.5, 7.5], [81, 6.6], [85, 5.6], [88, 5.2]], 0.8);
const ROOM_X = glide([[85, -28], [86.5, -27], [88, -23], [89.4, -17], [90.8, -8], [92.5, 0], [95, 9], [98, 14.0], [100.5, 16.1], [104, 16.5]], 0.8);
const ROOM_Y = glide([[85, 62], [86.5, 61], [88, 56], [89.4, 47], [90.8, 32], [92.5, 22], [95, 22], [98, 31], [100.5, 39], [104, 41.5]], 0.8);
const ROOM_Z = glide([[84.5, -112], [85.5, -86], [86.5, -52], [87.4, -18], [88.4, 12], [89.4, 30], [90.8, 34], [92.5, 28], [95, 28], [98, 37], [100.5, 46], [104, 49]], 0.7);
const ROOM_FOCUS = glide([[85, 90], [88, 80], [90, 62], [91.5, 45], [93, 36], [95, 36], [98, 48], [100.5, 58], [104, 60]], 0.6);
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
    return { pts, flashes: [[...p0, smooth(0, 0.14, x) * Math.exp(-x * 2.2) * 2.5], [0, 0, 0, 0], [0, 0, 0, 0]] };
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
    return i < 0 ? [0, 0, 0, 0] : [...NODE_POS[i], 1.7 * smooth(0, 0.14, t - nodes[i].t) * Math.exp(-(t - nodes[i].t) * 3.4)];
  });
  return { pts, flashes };
}

const subOrbit = Array.from({ length: SUBLENSES }, (_, i) => ({
  r: i % 2 ? 1.30 + 0.32 * ((i * 0.61803) % 1) : 0.56 + 0.20 * ((i * 0.61803) % 1), a: i * 2.39996, w: 0.030 * (i % 2 ? 1 : -1) * (1 + (i % 3) * 0.4),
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
    soft: 0.7 * smooth(85.6, 87.4, t), star: null, nebula: null, sky: null,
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
      gold: 1 - smooth(13.9, 16.0, t), corona: smooth(-1, 1.5, alt), gain: mix(1.0, 1.25, smooth(9, 11, t)) * mix(1, 0.92, smooth(14.2, 15.6, t)) * mix(1, 5.5, smooth(16.1, 17.0, t)), pulse: 1 - smooth(16.2, 17.2, t),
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
    s.nebula = {
      cam: nebPos, d: nebR, front: FRONT(t), g: params.scatteringG, dust: params.dustLoad, rv: params.extinctionRv, hardness: params.hardness, gain: 1.0,
      stars: smooth(16.6, 18.6, t) * 0.9,
      star: { ang: starAng, power: t < 17.9 || t >= 32 ? 0 : starPower },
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
      dir: norm(lin([-1, lensPos])), dist: lensDist, thetaE, subE: 0.0052 * lensOn, shadow: (SHADOW_PER_LENGTH * lensLength * lensOn) / lensDist, shimmer: lensOn, length: lensLength,
      sub: subOrbit.map((q) => { const a = q.a + q.w * (t - 40); return [q.r * thetaE * Math.cos(a), q.r * thetaE * Math.sin(a)]; }),
    },
    stars: t < 12 ? smooth(10.8, 12, t) * 0.55 : 1,
    galaxies: smooth(31.6, 34.6, t) * (1 - smooth(52, 56, t) * 0.7),
    host: { gain: 0, dir: toStar, size: 1 },
    haze: smooth(32, 36, t) * mix(mix(1, 1.5, smooth(49.6, 50.8, t)), 0.35, smooth(51.6, 54.6, t)),
    nebula: null,
    source: { dir: toStar, ang: starAng, power: t >= 32 && t < 54 ? starPower * mix(1, 1.25, smooth(33, 36, t)) : 0, spikes: 1 - smooth(32.4, 34.4, t) },
    sun: { dir: SUN, ang: 0.0046, power: 0, glow: 1 },
    gain: 1,
  };
  if (t >= 32 && s.nebula) {
    const R = norm(cross(toStar, [0, 1, 0]));
    const need = Math.min(1.35 * Math.max(tan[0], tan[1] * 1.3), 2.75 / Math.max(nebR, 0.1));
    s.nebula.view = { F: toStar, R, U: cross(R, toStar), tan: [need, need] };
    s.sky.nebula = s.nebula.view;
    const size = 4.4 / Math.max(nebR, 1);
    s.sky.host = { size, gain: 0.40 * smooth(31.4, 35.4, t), dir: norm(lin([1, toStar], [0.42 * size, R], [0.16 * size, s.nebula.view.U])) };
  }
  let pulseHead = null;
  let lead = null;
  if (t > 43.5 && t < 54) {
    const pts = [];
    const near = BEAM_S(t) * along;
    const screenX = (q) => { const p = lin([1, beamAt(q)], [-1, lensPos]); return Math.atan2(dot(p, b.R), dot(p, b.F)); };
    const early = PULSE_S(t);
    const handoff = smooth(48.3, 49.2, t);
    const aim = mix(screenX(early), Math.atan(BEAM_X(t) * tan[0]), handoff);
    let ride = early;
    if (handoff > 0) {
      let lo = -60;
      let hi = 170;
      for (let i = 0; i < 44; i++) { const m = (lo + hi) / 2; if (screenX(m) > aim) lo = m; else hi = m; }
      ride = (lo + hi) / 2;
    }
    const head = ride;
    s.ride = ride;
    const lit = smooth(43.5, 46.5, t) * (1 - smooth(51.6, 52.4, t));
    const tail = mix(6, BEAM_GAP(t) * 0.95, along);
    const qs = [];
    for (let i = 0; i < 64; i++) {
      const u = (i / 63) * 2 - 1;
      const v = Math.sinh(u * 5.2) / Math.sinh(5.2);
      qs.push(v * (v < 0 ? BEAM.before : BEAM.after));
      if (along > 0.01) qs.push(ride + v * 60);
    }
    if (qs.length > 126) qs.length = 126;
    qs.push(ride, ride + 1e-4 * tail);
    qs.sort((x, y) => x - y);
    for (const q of qs) {
      const p = lin([1, beamAt(q)], [-1, lensPos]);
      const lag = head - q;
      const bead = lag >= 0 ? 0.35 * Math.exp(-lag / tail) + 0.65 * Math.exp(-lag / (tail * 0.22)) : 0;
      const clear = smooth(0.15, 1.6, Math.hypot(...p));
      pts.push([...p, clear * lit * ((lag > 0 ? 0.05 * smooth(-60, -30, q) * smooth(0, 6, lag) : 0) + 2.6 * bead)]);
    }
    const h = lin([1, beamAt(head)], [-1, lensPos]);
    pulseHead = [...h, 0.8 * smooth(43.5, 46, t) * smooth(0.15, 1.6, Math.hypot(...h))];
    if (t > 51.5) {
      const flat = (q) => { const p = lin([1, beamAt(q)], [-1, lensPos]); const z = Math.max(1e-3, dot(p, film0.F)); return [dot(p, film0.R) / z / tan[0], dot(p, film0.U) / z / tan[1]]; };
      const [x, y] = flat(head);
      const [x1, y1] = flat(head - 0.25 * Math.hypot(...h));
      lead = { x, y, dx: x1 - x, dy: y1 - y };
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
      tails: smooth(5.6, 4.0, Math.log10(r)), veil: mix(1, 0.042, smooth(62.6, 64.8, t)), jets: 1, spin: 0.5 + t * 0.045, gain: smooth(49.5, 50.4, t) * (1 - smooth(70.4, 71.4, t)),
      glint: 60 * smooth(49.8, 51.0, t) * smooth(2.4, 3.6, Math.log10(r)), grains: smooth(60, 14, r) * mix(1, 0.3, smooth(62.8, 65.0, t)) * (1 - smooth(67.4, 69.8, t)), focus: clamp(r * 0.9, 2.2, 5),
    };
    s.sky.sun.power = 40 * smooth(53, 56, t);
    s.sky.sun.seen = t > 63 ? sunSeen(cam, 0.5 + t * 0.045) : 1;
  }
  if (t > 64.5) {
    const h = 10 ** AIR_H(t) * mix(rig.zoom, 1, smooth(83.4, 85, t));
    const D = PLANET + h;
    const free = 90 - Math.asin(PLANET / D) / RAD - AIR_MARGIN(t);
    const psi = mix(free, AIR_PSI(t), smoother(73.4, 78.4, t)) * RAD;
    const heading = SUN_FLAT;
    const out = lin([Math.cos(psi), [0, 1, 0]], [-Math.sin(psi), heading]);
    const drop = 2 * Math.sin(psi / 2) ** 2;
    const cam = [out[0] * D, h * Math.cos(psi) - PLANET * drop, out[2] * D];
    const sun = params.sunElevation === SUN_EL ? SUN : dirAzEl(SUN_AZ, params.sunElevation);
    s.air = {
      visible: true, cam, h, psi, sun, ahead: heading, turbidity: params.turbidity, gain: AIR_GAIN(t), cloud: smooth(1.9, 1.45, AIR_H(t)), disc: smooth(66.9, 68.6, t) * (s.sky.sun.seen ?? 1), cirrus: smooth(2.3, 1.7, AIR_H(t)),
      fog: 0.55 * Math.exp(-(((h - 9.6) / 0.55) ** 2)), cover: 0, spikes: 1 - smooth(2.0, 1.4, AIR_H(t)), localSun: params.sunElevation - psi / RAD,
    };
    s.sky.sun.power *= 1 - smooth(66.9, 68.6, t);
    s.sky.stars *= (1 - smooth(2.3, 1.5, AIR_H(t))) * (1 - 0.72 * smooth(65.8, 68.6, t));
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
      ambient: [0.105, 0.088, 0.076].map((v) => v * mix(0.5, 1, adapt) * mix(1, 1.9, smooth(91, 95, t))), dust: mix(0.00022, 0.00012, smooth(90.5, 94, t)) * smooth(85.6, 87.4, t), motes: 2.2 * smooth(85.8, 87.2, t),
      beam: mix(0.34, 1, smooth(89.4, 91.5, t)), spectrum: mix(0.05, 1, smooth(91.55, 93.1, t)),
    };
    if (s.air) s.air.visible = seesWindow(cam, b, tan);
  }
  let beam = null;
  if (s.room && t > 84.85) {
    const { ray, dir, land, nPhoton } = s.room.bench;
    const hit = ray.points[1];
    const inside = ray.points.slice(1);
    const path = ray.transmitted ? [...inside, land] : inside;
    const legs = path.slice(1).map((p, i) => Math.hypot(...lin([1, p], [-1, path[i]])));
    beam = (d) => lin([1, hit], [-d, dir], [-1, s.room.cam]);
    beam.n = nPhoton;
    beam.air = ray.transmitted ? legs[legs.length - 1] : 0;
    beam.glass = legs.reduce((x, y) => x + y, 0) - beam.air;
    beam.seen = (d) => {
      const at = lin([1, hit], [-d, dir]);
      const c = s.room.cam;
      if (at[2] > SHUTTER_Z || c[2] < SHUTTER_Z) return 1;
      const f = (SHUTTER_Z - c[2]) / (at[2] - c[2]);
      const x = c[0] + f * (at[0] - c[0]);
      const y = c[1] + f * (at[1] - c[1]);
      return shutterOpen(x, y, s.room.bench.slitX);
    };
    beam.after = (d) => {
      if (d <= 0) return beam(-d);
      let k = 0;
      let left = d;
      while (k < legs.length - 1 && left > legs[k]) left -= legs[k++];
      const f = legs[k] > 0 ? Math.min(1, left / legs[k]) : 1;
      return lin([1 - f, path[k]], [f, path[k + 1]], [-1, s.room.cam]);
    };
  }
  let beamHead = pulseHead && t >= 46 && t < 51.6 ? pulseHead : null;
  if (t < 14.2 && s.star) {
    const p = lin([1, s.star.trail[0]], [-1, s.star.cam]);
    beamHead = [...p, 0.75 * smooth(0.3, 1.4, t) * Math.exp(-Math.max(0, Math.hypot(...p) - 6) * 0.05)];
  }
  let star = null;
  if (t >= 14 && t < 36) {
    const from = t < 17 ? starCamera(t).pos : nebAt;
    const away = norm(lin([-1, from]));
    const z = Math.max(0.05, dot(away, film0.F));
    const size = t < 17.4 ? STAR_R / Math.max(STAR_R * 1.0001, starCamera(t).d) : 0;
    star = { x: dot(away, film0.R) / z / tan[0], y: dot(away, film0.U) / z / tan[1], edge: Math.tan(Math.asin(Math.min(0.999, size))) * 0.96 };
  }
  const starAt = (q) => norm(lin([1, SOURCE_BASIS.F], [-NEB_X(q), SOURCE_BASIS.R], [-NEB_Y(q), SOURCE_BASIS.U]));
  const image = (q) => {
    const from = lin([-LENS_D(q), dirAzEl(SOURCE_AZ + LENS_AZ(q) + params.lensShift, LENS_EL(q))]);
    const mass = norm(lin([-1, from]));
    const star = starAt(q);
    const across = lin([1, star], [-dot(star, mass), mass]);
    const beta = Math.atan2(Math.hypot(...across), dot(star, mass));
    const ringAt = Math.sqrt(lensLength / LENS_D(q)) * smooth(31.4, 33.2, q);
    const [outer] = imagePositions(beta, ringAt);
    const ahead = mix(0.38, 1, smooth(33, 38.4, q)) * (1 - smooth(39.2, 41.3, q));
    const reach = mix(outer, ringAt * 1.02, ahead);
    return norm(lin([1, s.sky.lens.dir], [Math.cos(reach) - 1, mass], [Math.sin(reach), norm(across)]));
  };
  image.star = starAt;
  s.photon = photonAt(t, { ...film0, tan, image: t >= 32 && t < 46.2 ? image : null, beam, beamHead, lead, star, handoff: t > 43.5 && t < 46 ? pulseHead : null });
  s.scale = scaleAt(t, s);
  return s;
}

function sunSeen(cam, turn) {
  const c = Math.cos(turn);
  const w = Math.sin(turn);
  const local = (v) => {
    const q = [c * v[0] - w * v[2], v[1], w * v[0] + c * v[2]];
    return [0.92 * q[0] + 0.39 * q[1], -0.39 * q[0] + 0.92 * q[1], q[2]];
  };
  const o = local(cam);
  const d = local(SUN);
  let clear = 9;
  for (let x = 0; x < 16; x += 0.12) {
    const p = o.map((v, k) => v + d[k] * x);
    const a = (Math.hypot((p[0] + 0.48) / 0.98, (p[1] + 0.06) / 0.70, p[2] / 0.80) - 1) * 0.72;
    const e = (Math.hypot((p[0] - 0.74) / 0.62, (p[1] - 0.22) / 0.54, (p[2] - 0.10) / 0.56) - 1) * 0.54;
    clear = Math.min(clear, a, e);
  }
  return smooth(-0.02, 0.12, clear);
}

function seesWindow(cam, b, tan) {
  if (cam[2] < WALL_Z) return true;
  const corners = [];
  for (const x of [OPENING.x0, OPENING.x1]) for (const y of [OPENING.y0, OPENING.y1]) corners.push(lin([1, [x, y, WALL_Z]], [-1, cam]));
  const planes = [lin([tan[0], b.F], [1, b.R]), lin([tan[0], b.F], [-1, b.R]), lin([tan[1], b.F], [1, b.U]), lin([tan[1], b.F], [-1, b.U]), b.F];
  return planes.every((p) => corners.some((c) => dot(c, p) > 0));
}

const STEP = NODE_POS.slice(1).reduce((sum, p, i) => sum + Math.hypot(...lin([1, p], [-1, NODE_POS[i]])), 0) / (NODE_POS.length - 1);

function scaleAt(t, s) {
  const far = (v) => Math.hypot(...v);
  const parts = [];
  if (s.star) {
    const step = Math.log10((meanFreePathAt(radiusFraction(t)) * far(lin([1, s.star.trail[0]], [-1, s.star.cam]))) / STEP);
    const height = Math.log10(Math.max(0.02, s.star.d - STAR_R) * RULER.star);
    parts.push([1 - smooth(16.4, 17.6, t), t < 11.8 ? mix(step, height, smooth(10.0, 11.8, t)) : height]);
  }
  if (s.nebula) {
    const unit = 10 ** mix(Math.log10(RULER.nebula), Math.log10(RULER.galaxy), smooth(31.6, 35.4, t));
    const nebula = Math.log10(s.nebula.d * unit);
    const lens = Math.log10(s.sky.lens.dist * RULER.galaxy);
    parts.push([smooth(16.4, 17.6, t) * (1 - smooth(49.6, 52.6, t)), mix(nebula, lens, smooth(33.6, 37.6, t))]);
  } else if (t >= 50 && t < 52.6) {
    parts.push([1 - smooth(49.6, 52.6, t), Math.log10(s.sky.lens.dist * RULER.galaxy)]);
  }
  if (s.comet) parts.push([smooth(49.6, 52.6, t) * (1 - smooth(65.4, 68.4, t)), Math.log10(s.comet.d * RULER.comet)]);
  if (s.air) parts.push([smooth(65.4, 68.4, t) * (1 - smooth(86.2, 89.4, t)), Math.log10(s.air.h * RULER.air)]);
  if (s.room) parts.push([smooth(86.2, 89.4, t), Math.log10(s.room.focus * RULER.room)]);
  const sum = parts.reduce((q, [w]) => q + w, 0);
  return parts.reduce((q, [w, v]) => q + w * v, 0) / sum;
}

let profile = null;
export const scaleProfile = () => (profile ??= Array.from({ length: 261 }, (_, i) => direct((i / 260) * DURATION).scale));
