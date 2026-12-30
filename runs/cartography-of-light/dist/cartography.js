(() => {
'use strict';
const __defs = new Map();
const __mods = new Map();
const __def = (id, fn) => __defs.set(id, fn);
const __req = (id) => {
  if (!__mods.has(id)) {
    const exp = {};
    __mods.set(id, exp);
    __defs.get(id)(exp);
  }
  return __mods.get(id);
};
__def("src/physics/constants.js", (__exp) => {
Object.defineProperties(__exp, Object.getOwnPropertyDescriptors({ get C() { return C; }, get G() { return G; }, get H_PLANCK() { return H_PLANCK; }, get K_BOLTZMANN() { return K_BOLTZMANN; }, get M_SUN() { return M_SUN; }, get R_SUN() { return R_SUN; }, get AU() { return AU; }, get PARSEC() { return PARSEC; }, get LIGHT_YEAR() { return LIGHT_YEAR; }, get R_EARTH() { return R_EARTH; }, get GM_SUN() { return GM_SUN; }, get RAD() { return RAD; }, get clamp() { return clamp; }, get mix() { return mix; }, get mulberry32() { return mulberry32; } }));
const C = 2.99792458e8;
const G = 6.6743e-11;
const H_PLANCK = 6.62607015e-34;
const K_BOLTZMANN = 1.380649e-23;
const M_SUN = 1.98841e30;
const R_SUN = 6.957e8;
const AU = 1.495978707e11;
const PARSEC = 3.0856775814913673e16;
const LIGHT_YEAR = 9.4607304725808e15;
const R_EARTH = 6.36e6;
const GM_SUN = 1.32712440018e20;
const RAD = Math.PI / 180;

const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const mix = (a, b, t) => a + (b - a) * t;

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
});
__def("src/timeline.js", (__exp) => {
Object.defineProperties(__exp, Object.getOwnPropertyDescriptors({ get FPS() { return FPS; }, get DURATION() { return DURATION; }, get PHASES() { return PHASES; }, get TRANSITIONS() { return TRANSITIONS; }, get SEGMENTS() { return SEGMENTS; }, get segmentAt() { return segmentAt; }, get phaseIndexAt() { return phaseIndexAt; }, get smooth() { return smooth; }, get smoother() { return smoother; }, get window01() { return window01; }, get track() { return track; }, get glide() { return glide; } }));
const { clamp } = __req("src/physics/constants.js");

const FPS = 30;
const DURATION = 104;

const PHASES = [
  { id: 'core', numeral: 'I', name: 'The Stellar Core', start: 0, end: 14.5 },
  { id: 'nebula', numeral: 'II', name: 'The Emission Nebula', start: 18, end: 32 },
  { id: 'lens', numeral: 'III', name: 'The Gravitational Lens', start: 35.5, end: 49.5 },
  { id: 'comet', numeral: 'IV', name: 'The Comet’s Tails', start: 53, end: 67 },
  { id: 'air', numeral: 'V', name: 'Earth’s Atmosphere', start: 70.5, end: 85 },
  { id: 'prism', numeral: 'VI', name: 'The Prism & the Notebook', start: 88.6, end: 104 },
];

const TRANSITIONS = [
  { id: 'breakout', from: 'I', to: 'II', name: 'Photosphere breakout', start: 14.5, end: 18 },
  { id: 'veil', from: 'II', to: 'III', name: 'Clearing the veil', start: 32, end: 35.5 },
  { id: 'downbeam', from: 'III', to: 'IV', name: 'Down the bent ray', start: 49.5, end: 53 },
  { id: 'limb', from: 'IV', to: 'V', name: 'Dust stream to limb', start: 67, end: 70.5 },
  { id: 'window', from: 'V', to: 'VI', name: 'Cloud-break sunbeam', start: 85, end: 88.6 },
];

const SEGMENTS = [...PHASES, ...TRANSITIONS].sort((a, b) => a.start - b.start);

function segmentAt(t) {
  const x = clamp(t, 0, DURATION - 1e-6);
  return SEGMENTS.find((s) => x >= s.start && x < s.end) ?? SEGMENTS[SEGMENTS.length - 1];
}

function phaseIndexAt(t) {
  let best = 0;
  PHASES.forEach((p, i) => {
    const mid = i === 0 ? 0 : (PHASES[i - 1].end + p.start) / 2;
    if (t >= mid) best = i;
  });
  return best;
}

const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const smoother = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
};
const window01 = (a, b, c, d, x) => smooth(a, b, x) * (1 - smooth(c, d, x));

function track(keys) {
  const n = keys.length;
  const ts = keys.map((k) => k[0]);
  const vs = keys.map((k) => k[1]);
  const slopes = [];
  for (let i = 0; i < n - 1; i++) slopes.push((vs[i + 1] - vs[i]) / (ts[i + 1] - ts[i]));
  const m = new Array(n).fill(0);
  for (let i = 1; i < n - 1; i++) {
    const a = slopes[i - 1];
    const b = slopes[i];
    if (a * b > 0) {
      const h0 = ts[i] - ts[i - 1];
      const h1 = ts[i + 1] - ts[i];
      const w1 = 2 * h1 + h0;
      const w2 = h1 + 2 * h0;
      m[i] = (w1 + w2) / (w1 / a + w2 / b);
    }
  }
  const at = (t) => {
    if (t <= ts[0]) return vs[0];
    if (t >= ts[n - 1]) return vs[n - 1];
    let i = 0;
    while (t > ts[i + 1]) i++;
    const h = ts[i + 1] - ts[i];
    const x = (t - ts[i]) / h;
    const x2 = x * x;
    const x3 = x2 * x;
    return (2 * x3 - 3 * x2 + 1) * vs[i] + (x3 - 2 * x2 + x) * h * m[i]
      + (-2 * x3 + 3 * x2) * vs[i + 1] + (x3 - x2) * h * m[i + 1];
  };
  at.keys = keys;
  return at;
}

const KERNEL = Array.from({ length: 13 }, (_, i) => {
  const x = (i - 6) / 2.4;
  return Math.exp(-0.5 * x * x);
});
const KERNEL_SUM = KERNEL.reduce((a, b) => a + b, 0);

function glide(keys, width = 0.7) {
  const base = track(keys);
  const fn = (t) => {
    let s = 0;
    for (let i = 0; i < 13; i++) s += KERNEL[i] * base(t + ((i - 6) / 6) * width);
    return s / KERNEL_SUM;
  };
  fn.keys = keys;
  return fn;
}
});
__def("src/photon.js", (__exp) => {
Object.defineProperties(__exp, Object.getOwnPropertyDescriptors({ get EVENTS() { return EVENTS; }, get PHOTON_RGB() { return PHOTON_RGB; }, get photonAt() { return photonAt; } }));
const { clamp, mix } = __req("src/physics/constants.js");
const { track, smooth, window01 } = __req("src/timeline.js");

const EVENTS = [
  { id: 'ice', t: 62.4 },
  { id: 'cloud', t: 84.9 },
  { id: 'glass', t: 91.6 },
  { id: 'page', t: 95.9 },
];
const [ICE, CLOUD, GLASS, PAGE] = EVENTS.map((e) => e.t);
const PHOTON_RGB = [0.10, 1.0, 0.74];

const X = track([[13, 0.514], [14.6, 0.51], [16, 0.50], [17.5, 0.47], [19, 0.44], [25, 0.40], [30, 0.45], [32, 0.50], [33, 0.47]]);
const Y = track([[13, 0.478], [14.6, 0.47], [16, 0.24], [17.5, -0.18], [19, -0.36], [25, -0.31], [30, -0.30], [32, -0.34], [33, -0.30]]);
const X2 = track([[52, -0.50], [53.2, -0.42], [54.6, -0.04], [57, 0.20], [60, 0.26], [ICE, 0.17], [63.2, -0.06], [64.6, -0.18], [66.2, 0.10], [68, 0.36], [70, 0.22], [72, 0.25], [75, 0.27], [78, 0.24], [81, 0.21], [83.4, 0.20], [CLOUD, 0.17], [86, 0.17]]);
const Y2 = track([[52, -0.30], [53.2, -0.18], [54.6, 0.10], [57, 0.26], [60, 0.25], [ICE, 0.18], [63.2, 0.28], [64.6, 0.36], [66.2, 0.40], [68, 0.36], [70, 0.13], [72, 0.01], [75, -0.12], [78, -0.20], [81, -0.22], [83.4, -0.15], [CLOUD, -0.10], [86, -0.10]]);

const BACK = track([[84.8, 1100], [85.6, 620], [86.4, 360], [87.2, 230], [88.2, 125], [89.3, 66], [90.5, 31], [91.6, 0], [92, 0]]);

const STREAM = [
  [0, -0.46, -0.70], [15.4, -0.46, -0.70], [32, -0.62, 0.50],
  [52, 0.30, 0.25], [55, 0.50, 0.42], [ICE - 1e-5, 0.58, 0.44], [ICE, 0.92, -0.18], [64.6, 0.88, 0.10], [66.6, 0.66, 0.44], [70, 0.56, 0.56], [80, 0.50, 0.62], [CLOUD - 1e-5, 0.46, 0.60], [CLOUD, -0.02, 0.75], [90, -0.02, 0.75],
];
const stream = (t) => {
  let k = 0;
  while (k < STREAM.length - 2 && t >= STREAM[k + 1][0]) k++;
  const [a, ax, ay] = STREAM[k];
  const [b, bx, by] = STREAM[k + 1];
  const f = clamp((t - a) / (b - a), 0, 1);
  return [mix(ax, bx, f), mix(ay, by, f)];
};

const flash = (t, when) => (t < when ? 0 : Math.exp(-(t - when) * 3.6) * smooth(when, when + 0.05, t));
const blend = (a, b, f) => a.map((v, k) => mix(v, b[k], f));

function intoGlass(t, { beam }) {
  const back = BACK(t);
  const join = smooth(CLOUD, CLOUD + 1.3, t);
  const from = beam.start;
  const ray = (d) => {
    const p = beam(d);
    if (join >= 1) return p;
    const r = Math.hypot(...p);
    return blend(from(X2(CLOUD), Y2(CLOUD)).map((v) => v * r), p, join);
  };
  const count = 120;
  const points = Array.from({ length: count }, (_, i) => {
    const u = i / (count - 1);
    const d = back + u * Math.max(28, back * 0.55);
    return [...ray(d), Math.exp(-u * 3.4) * (1 - u) * beam.seen(d)];
  });
  const trail = mix(1, 1.9, window01(CLOUD + 0.2, CLOUD + 0.9, 88.6, 89.6, t));
  return { head: ray(back), points, trail, power: beam.seen(back) * trail, burst: 2.4 * flash(t, CLOUD) * beam.seen(back) };
}

function throughGlass(t, { beam }) {
  const slow = beam.glass * beam.n;
  const total = slow + beam.air;
  const lag = (s) => (s < slow ? s / beam.n : beam.glass + (s - slow));
  const s = total * clamp((t - GLASS) / (PAGE - GLASS), 0, 1);
  const here = lag(s);
  const down = t - PAGE;
  const landed = down > 0;
  const points = landed && down > 3 ? [] : Array.from({ length: 40 }, (_, i) => {
    const u = i / 39;
    return [...beam.after(here - u * (11 + 5 * smooth(slow, total, s))), Math.exp(-u * 3.2) * (1 - u) * (landed ? 1 - smooth(0.4, 2.9, down) : 1)];
  });
  const power = landed ? mix(0.95, 1.7, Math.exp(-down * 0.5)) : 1;
  return { head: beam.after(here), points, power, pure: smooth(GLASS + 0.05, GLASS + 0.9, t), burst: 1.5 * flash(t, GLASS) + 1.5 * flash(t, PAGE) };
}

function photonAt(t, view) {
  const { F, R, U, tan, image, beam, beamHead, lead, star } = view;
  const point = (x, y) => [0, 1, 2].map((k) => F[k] + x * tan[0] * R[k] + y * tan[1] * U[k]);
  const warm = smooth(74, 85, t);
  const white = [1, mix(0.965, 0.86, warm), mix(0.93, 0.62, warm)];

  if (beamHead) return { head: beamHead, points: [], power: beamHead[3], color: white, burst: 0 };
  if (beam && t > CLOUD) {
    beam.start = point;
    const p = t < GLASS ? intoGlass(t, view) : throughGlass(t, view);
    return { ...p, color: blend(white, PHOTON_RGB, p.pure ?? 0) };
  }

  const power = Math.max(window01(14.0, 14.7, 46, 46.1, t), window01(51.55, 51.6, 90, 91, t));
  const burst = 1.7 * flash(t, ICE) + 2.4 * flash(t, CLOUD);
  if (power <= 0 && burst < 0.01) return null;

  let [x, y] = t < 40 ? [X(t), Y(t)] : [X2(t), Y2(t)];
  let way = stream(t);
  let length = mix(1.18, 0.95, smooth(80, 84, t));
  let ends = 1;
  if (star && t < 40) {
    const dx = (star.x - x) * tan[0];
    const dy = (star.y - y) * tan[1];
    const far = Math.hypot(dx, dy);
    const reach = Math.max(0.02, far - star.edge);
    const size = Math.hypot(way[0] * tan[0], way[1] * tan[1]);
    const to = [dx / far / tan[0], dy / far / tan[1]].map((v) => v * size);
    way = blend(way, to, smooth(14.7, 15.5, t));
    ends = Math.min(1, reach / (size * length));
    length *= mix(1, ends, smooth(14.7, 15.5, t));
  }
  if (lead) {
    const keep = 1 - smooth(52.5, 54.4, t);
    const size = Math.hypot(way[0] * tan[0], way[1] * tan[1]);
    const l = Math.hypot(lead.dx * tan[0], lead.dy * tan[1]);
    way = blend(way, [lead.dx * size / l, lead.dy * size / l], keep);
    x = mix(x, lead.x, keep);
    y = mix(y, lead.y, keep);
  }
  const since = t < ICE ? 1e3 : t - ICE;
  const before = stream(ICE - 0.02);
  const arrive = image ? smooth(32.2, 34.6, t) : 0;
  const leave = view.handoff ? smooth(44, 46, t) : 0;
  const unit = view.handoff ? view.handoff.slice(0, 3).map((v) => v / Math.hypot(...view.handoff.slice(0, 3))) : null;
  const lit = t > 50 ? smooth(51.55, 52.4, t) : 1;
  const trail = mix(2.6, 0.8, smooth(37.5, 40.5, t));
  const straight = image ? 1 - smooth(37.2, 39.6, t) : 0;
  let back = null;
  if (straight > 0) {
    const head = blend(point(x, y), image(t), arrive);
    const home = image.star(t);
    const m = Math.hypot(...head);
    const far = Math.acos(clamp(head.reduce((q, v, k) => q + v * home[k], 0) / m, -1, 1));
    const reach = Math.min(0.94, mix(Math.hypot(way[0] * tan[0], way[1] * tan[1]) * length, 0.34, arrive) / Math.max(far, 1e-3));
    back = (u) => blend(head.map((v) => v / m), home, u * reach);
  }
  const points = [];
  for (let i = 0; i < 48; i++) {
    const u = (i / 47) ** 1.35;
    const lag = u * length;
    const near = Math.min(lag, since);
    const far = lag - near;
    let p = point(x + way[0] * near + before[0] * far, y + way[1] * near + before[1] * far);
    if (arrive > 0) p = blend(p, image(t - lag * trail), arrive);
    if (back) p = blend(p.map((v) => v / Math.hypot(...p)), back(u), straight);
    if (leave > 0) p = blend(p, unit, leave);
    points.push([...p, Math.exp(-u * 3.8) * (1 - u) * lit]);
  }
  const lift = 1 + 1.9 * window01(39.6, 41, 43.2, 44.6, t);
  const out = { head: points[0].slice(0, 3), points, power: power * lift * mix(1, 0.8, leave), color: white, burst };
  const grain = window01(ICE - 1.5, ICE - 0.6, ICE + 0.5, ICE + 1.5, t);
  if (grain > 0) {
    const d = Math.max(0, ICE - t);
    const s = Math.max(0, t - ICE);
    const [ax, ay] = t < ICE ? before.map((v) => -v * d * 0.55) : way.map((v) => v * s);
    out.grain = { at: point(x + ax, y + ay), power: grain, turn: t * 1.9, lit: 0.22 + 2.2 * flash(t, ICE), size: mix(9, 15, smooth(ICE - 1.5, ICE, t)) };
  }
  return out;
}
});
__def("src/physics/star.js", (__exp) => {
Object.defineProperties(__exp, Object.getOwnPropertyDescriptors({ get isotropicDirection() { return isotropicDirection; }, get randomWalkEnd() { return randomWalkEnd; }, get meanSquareDisplacement() { return meanSquareDisplacement; }, get scatteringCount() { return scatteringCount; }, get diffusionTime() { return diffusionTime; }, get eddingtonLimbDarkening() { return eddingtonLimbDarkening; }, get quadraticLimbDarkening() { return quadraticLimbDarkening; }, get limbDarkeningRgb() { return limbDarkeningRgb; }, get STAR() { return STAR; }, get meanFreePathAt() { return meanFreePathAt; }, get opticalDepthToSurface() { return opticalDepthToSurface; }, get trackedWalk() { return trackedWalk; } }));
const { C, R_SUN, mulberry32 } = __req("src/physics/constants.js");

function isotropicDirection(rng) {
  const z = 2 * rng() - 1;
  const phi = 2 * Math.PI * rng();
  const s = Math.sqrt(1 - z * z);
  return [s * Math.cos(phi), s * Math.sin(phi), z];
}

function randomWalkEnd(steps, meanFreePath, rng, exponential = false) {
  const p = [0, 0, 0];
  for (let i = 0; i < steps; i++) {
    const d = isotropicDirection(rng);
    const l = exponential ? -meanFreePath * Math.log(1 - rng()) : meanFreePath;
    p[0] += d[0] * l;
    p[1] += d[1] * l;
    p[2] += d[2] * l;
  }
  return p;
}

function meanSquareDisplacement(steps, meanFreePath, walkers, seed = 7, exponential = false) {
  const rng = mulberry32(seed);
  let sum = 0;
  for (let i = 0; i < walkers; i++) {
    const p = randomWalkEnd(steps, meanFreePath, rng, exponential);
    sum += p[0] ** 2 + p[1] ** 2 + p[2] ** 2;
  }
  return sum / walkers;
}

const scatteringCount = (radius, meanFreePath) => (radius / meanFreePath) ** 2;
const diffusionTime = (radius, meanFreePath) => (scatteringCount(radius, meanFreePath) * meanFreePath) / C;

function eddingtonLimbDarkening(mu) {
  return (2 + 3 * Math.max(0, mu)) / 5;
}

function quadraticLimbDarkening(mu, u1 = 0.44, u2 = 0.23) {
  const q = 1 - Math.max(0, mu);
  return 1 - u1 * q - u2 * q * q;
}

function limbDarkeningRgb(mu) {
  return [
    quadraticLimbDarkening(mu, 0.34, 0.24),
    quadraticLimbDarkening(mu, 0.47, 0.24),
    quadraticLimbDarkening(mu, 0.68, 0.17),
  ];
}

const STAR = {
  radius: 5 * R_SUN,
  coreMeanFreePath: 0.01,
  photosphereMeanFreePath: 1e5,
};

function meanFreePathAt(fraction) {
  const x = Math.min(1, Math.max(0, fraction));
  const a = Math.log10(STAR.coreMeanFreePath);
  const b = Math.log10(STAR.photosphereMeanFreePath);
  return 10 ** (a + (b - a) * x ** 3.2);
}

function opticalDepthToSurface(fraction, steps = 256) {
  const f = Math.min(1, Math.max(0, fraction));
  let tau = 0;
  const dx = (1 - f) / steps;
  for (let i = 0; i < steps; i++) {
    tau += (dx * STAR.radius) / meanFreePathAt(f + (i + 0.5) * dx);
  }
  return tau;
}

function trackedWalk({ seed, scatterings, start, end, wander, growth = 1.09 }) {
  const rng = mulberry32(seed);
  const axis = [end[0] - start[0], end[1] - start[1], end[2] - start[2]];
  const raw = [[0, 0, 0]];
  let l = 1;
  for (let i = 0; i < scatterings; i++) {
    const d = isotropicDirection(rng);
    const p = raw[raw.length - 1];
    raw.push([p[0] + d[0] * l, p[1] + d[1] * l, p[2] + d[2] * l]);
    l *= growth;
  }
  const last = raw[raw.length - 1];
  const reach = l / growth;
  return raw.map((p, i) => {
    const s = i / scatterings;
    const lift = s ** 1.35;
    const bridge = [p[0] - last[0] * s, p[1] - last[1] * s, p[2] - last[2] * s];
    return [0, 1, 2].map((k) => start[k] + axis[k] * lift + (bridge[k] / reach) * wander);
  });
}
});
__def("src/physics/lens.js", (__exp) => {
Object.defineProperties(__exp, Object.getOwnPropertyDescriptors({ get schwarzschildRadius() { return schwarzschildRadius; }, get deflectionAngle() { return deflectionAngle; }, get shadowAngle() { return shadowAngle; }, get SHADOW_PER_LENGTH() { return SHADOW_PER_LENGTH; }, get massFromLength() { return massFromLength; }, get einsteinRadius() { return einsteinRadius; }, get imagePositions() { return imagePositions; }, get signedMagnification() { return signedMagnification; }, get totalMagnification() { return totalMagnification; }, get sourceFromImage() { return sourceFromImage; }, get lensJacobian() { return lensJacobian; }, get parity() { return parity; }, get tangentialStretch() { return tangentialStretch; }, get radialStretch() { return radialStretch; }, get integrateNullDeflection() { return integrateNullDeflection; }, get bentPath() { return bentPath; } }));
const { C, G } = __req("src/physics/constants.js");

const schwarzschildRadius = (mass) => (2 * G * mass) / (C * C);
const deflectionAngle = (mass, impact) => (4 * G * mass) / (C * C * impact);

const shadowAngle = (mass, dLens) => (1.5 * Math.sqrt(3) * schwarzschildRadius(mass)) / dLens;
const SHADOW_PER_LENGTH = 0.75 * Math.sqrt(3);
const massFromLength = (length) => (length * C * C) / (4 * G);

function einsteinRadius(mass, dLens, dSource, dLensSource = dSource - dLens) {
  return Math.sqrt(((4 * G * mass) / (C * C)) * (dLensSource / (dLens * dSource)));
}

function imagePositions(beta, thetaE) {
  const root = Math.sqrt(beta * beta + 4 * thetaE * thetaE);
  return [(beta + root) / 2, (beta - root) / 2];
}

function signedMagnification(theta, thetaE) {
  const q = (thetaE / theta) ** 4;
  return 1 / (1 - q);
}

function totalMagnification(u) {
  const v = Math.abs(u);
  return (v * v + 2) / (v * Math.sqrt(v * v + 4));
}

function sourceFromImage([x, y], lenses) {
  let bx = x;
  let by = y;
  for (const l of lenses) {
    const dx = x - l.x;
    const dy = y - l.y;
    const r2 = dx * dx + dy * dy + 1e-18;
    bx -= (l.thetaE * l.thetaE * dx) / r2;
    by -= (l.thetaE * l.thetaE * dy) / r2;
  }
  return [bx, by];
}

function lensJacobian(p, lenses, h = 1e-5) {
  const xp = sourceFromImage([p[0] + h, p[1]], lenses);
  const xm = sourceFromImage([p[0] - h, p[1]], lenses);
  const yp = sourceFromImage([p[0], p[1] + h], lenses);
  const ym = sourceFromImage([p[0], p[1] - h], lenses);
  return [
    [(xp[0] - xm[0]) / (2 * h), (yp[0] - ym[0]) / (2 * h)],
    [(xp[1] - xm[1]) / (2 * h), (yp[1] - ym[1]) / (2 * h)],
  ];
}

function parity(p, lenses) {
  const j = lensJacobian(p, lenses);
  return Math.sign(j[0][0] * j[1][1] - j[0][1] * j[1][0]);
}

function tangentialStretch(theta, thetaE) {
  return 1 / Math.abs(1 - (thetaE / theta) ** 2);
}

function radialStretch(theta, thetaE) {
  return 1 / Math.abs(1 + (thetaE / theta) ** 2);
}

function integrateNullDeflection(impactInRs, steps = 40000) {
  const b = impactInRs * 2;
  const dphi = (2 * Math.PI) / steps;
  let u = 0;
  let v = 1 / b;
  let phi = 0;
  const acc = (x) => 3 * x * x - x;
  while (phi < 4 * Math.PI) {
    const k1u = v;
    const k1v = acc(u);
    const k2u = v + 0.5 * dphi * k1v;
    const k2v = acc(u + 0.5 * dphi * k1u);
    const k3u = v + 0.5 * dphi * k2v;
    const k3v = acc(u + 0.5 * dphi * k2u);
    const k4u = v + dphi * k3v;
    const k4v = acc(u + dphi * k3u);
    const next = u + (dphi / 6) * (k1u + 2 * k2u + 2 * k3u + k4u);
    const nextV = v + (dphi / 6) * (k1v + 2 * k2v + 2 * k3v + k4v);
    if (next > 0.5) return Infinity;
    if (next <= 0 && phi > 0.1) {
      const f = u / (u - next);
      return phi + f * dphi - Math.PI;
    }
    u = next;
    v = nextV;
    phi += dphi;
  }
  return NaN;
}

function bentPath({ impact, deflection, before, after, softness, count = 48 }) {
  const pts = [];
  for (let i = 0; i <= count; i++) {
    const s = -before + ((before + after) * i) / count;
    const y = impact - (deflection / 2) * (s + Math.sqrt(s * s + softness * softness)) ;
    pts.push([s, y]);
  }
  return pts;
}
});
__def("src/gl/common.js", (__exp) => {
Object.defineProperties(__exp, Object.getOwnPropertyDescriptors({ get VERT() { return VERT; }, get HEAD() { return HEAD; }, get CAMERA() { return CAMERA; }, get HASH() { return HASH; }, get NOISE() { return NOISE; }, get BLACKBODY() { return BLACKBODY; }, get SEGMENT() { return SEGMENT; } }));
const VERT = `
in vec3 position;
out vec2 vNdc;
void main() {
  vNdc = position.xy;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

const HEAD = `
precision highp float;
precision highp int;
precision highp sampler3D;
precision highp sampler2D;
#define PI 3.14159265358979
#define TAU 6.28318530717959
`;

const CAMERA = `
in vec2 vNdc;
uniform vec3 uR, uU, uF;
uniform vec2 uTan;
uniform vec2 uJit;
uniform float uPix;
uniform float uSeed;
uniform float uFine;
uniform float uTime;
vec3 rayDir() {
  vec2 p = vNdc + uJit;
  return normalize(uF + p.x * uTan.x * uR + p.y * uTan.y * uU);
}
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float glare(vec2 q, float reach) {
  vec2 a = abs(q);
  float w = uPix * 0.95;
  return exp(-a.x / reach) * exp(-a.y / w) + exp(-a.y / reach) * exp(-a.x / w);
}
float speck(ivec2 p) {
  uint h = uint(p.x) * 374761393u + uint(p.y) * 668265263u;
  h = (h ^ (h >> 13u)) * 1274126177u;
  return float((h ^ (h >> 16u)) & 0xffffffu) / 16777216.0;
}
float fineGrain(ivec2 p) {
  return speck(p) - 0.25 * (speck(p + ivec2(1, 0)) + speck(p - ivec2(1, 0)) + speck(p + ivec2(0, 1)) + speck(p - ivec2(0, 1)));
}
float pixelStart(int k) {
  ivec2 p = ivec2(gl_FragCoord.xy) + 1 + 911 * k;
  return uFine > 0.5 ? fineGrain(p) : ign(vec2(k == 0 ? p : p.yx) - 1.0);
}
float dither() { return fract(pixelStart(0) + uSeed * 0.61803398875); }
`;

const HASH = `
uvec3 pcg3(uvec3 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return v;
}
vec3 hash33(vec3 p) { return vec3(pcg3(uvec3(ivec3(floor(p)) + 32768))) * (1.0 / 4294967295.0); }
vec3 hash3i(ivec3 p) { return vec3(pcg3(uvec3(p + 32768))) * (1.0 / 4294967295.0); }
float hash1(float n) { return hash3i(ivec3(int(floor(n)), 17, 91)).x; }
`;

const NOISE = `
uniform sampler3D uNoise;
vec4 n3(vec3 p) { return textureLod(uNoise, p, 0.0); }
vec4 n3l(vec3 p, float lod) { return textureLod(uNoise, p, lod); }
float hg(float c, float g) {
  float g2 = g * g;
  return (1.0 - g2) / (4.0 * PI * pow(max(1e-4, 1.0 + g2 - 2.0 * g * c), 1.5));
}
float sat(float x) { return clamp(x, 0.0, 1.0); }
float remap(float x, float a, float b, float c, float d) { return c + (x - a) * (d - c) / (b - a); }
mat2 rot2(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
`;

const BLACKBODY = `
vec3 blackbody(float k) {
  float t = clamp(k, 1200.0, 40000.0) / 100.0;
  vec3 c;
  if (t <= 66.0) {
    c.r = 1.0;
    c.g = clamp((99.4708 * log(t) - 161.1196) / 255.0, 0.0, 1.0);
    c.b = t <= 19.0 ? 0.0 : clamp((138.5177 * log(t - 10.0) - 305.0448) / 255.0, 0.0, 1.0);
  } else {
    c.r = clamp(329.6987 * pow(t - 60.0, -0.1332) / 255.0, 0.0, 1.0);
    c.g = clamp(288.1222 * pow(t - 60.0, -0.0755) / 255.0, 0.0, 1.0);
    c.b = 1.0;
  }
  return pow(c, vec3(2.2));
}
`;

const SEGMENT = `
vec2 segmentClosest(vec3 ro, vec3 rd, vec3 a, vec3 b) {
  vec3 u = b - a;
  vec3 w = ro - a;
  float uu = dot(u, u), ud = dot(u, rd), uw = dot(u, w), dw = dot(rd, w);
  float den = uu - ud * ud;
  float s = den > 1e-9 * uu ? clamp((uw - ud * dw) / den, 0.0, 1.0) : 0.0;
  float t = max(0.0, s * ud - dw);
  s = clamp((uw + t * ud) / max(uu, 1e-12), 0.0, 1.0);
  t = max(0.0, s * ud - dw);
  return vec2(t, s);
}
`;
});
__def("src/gl/passes.js", (__exp) => {
Object.defineProperties(__exp, Object.getOwnPropertyDescriptors({ get Screen() { return Screen; }, get pass() { return pass; }, get target() { return target; }, get volume() { return volume; } }));
const { VERT, HEAD } = __req("src/gl/common.js");

const T = globalThis.THREE;

const triangle = () => {
  const g = new T.BufferGeometry();
  g.setAttribute('position', new T.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
  return g;
};

class Screen {
  constructor(renderer) {
    this.renderer = renderer;
    this.scene = new T.Scene();
    this.camera = new T.Camera();
    this.mesh = new T.Mesh(triangle());
    this.mesh.frustumCulled = false;
    this.scene.add(this.mesh);
  }

  draw(material, target, layer = 0) {
    this.mesh.material = material;
    this.renderer.setRenderTarget(target, layer);
    this.renderer.render(this.scene, this.camera);
  }
}

function pass(fragment, uniforms, { blend = 'none', vertex = VERT, defines = {} } = {}) {
  const m = new T.RawShaderMaterial({
    glslVersion: T.GLSL3,
    vertexShader: `precision highp float;\n${vertex}`,
    fragmentShader: HEAD + fragment,
    uniforms,
    defines,
    depthTest: false,
    depthWrite: false,
  });
  if (blend === 'over') {
    m.blending = T.CustomBlending;
    m.blendSrc = T.OneFactor;
    m.blendDst = T.SrcAlphaFactor;
    m.blendSrcAlpha = T.ZeroFactor;
    m.blendDstAlpha = T.OneFactor;
  } else if (blend === 'add') {
    m.blending = T.CustomBlending;
    m.blendSrc = T.OneFactor;
    m.blendDst = T.OneFactor;
    m.blendSrcAlpha = T.ZeroFactor;
    m.blendDstAlpha = T.OneFactor;
  } else {
    m.blending = T.NoBlending;
  }
  return m;
}

function target(w, h, { type = T.HalfFloatType, filter = T.LinearFilter, depth = false, wrap = T.ClampToEdgeWrapping } = {}) {
  const rt = new T.WebGLRenderTarget(w, h, {
    type, format: T.RGBAFormat, minFilter: filter, magFilter: filter, depthBuffer: depth, stencilBuffer: false, generateMipmaps: false,
  });
  rt.texture.wrapS = wrap;
  rt.texture.wrapT = wrap;
  rt.texture.colorSpace = T.NoColorSpace;
  return rt;
}

function volume(w, h, d, { type = T.HalfFloatType, repeat = false } = {}) {
  const rt = new T.WebGL3DRenderTarget(w, h, d, { depthBuffer: false, stencilBuffer: false });
  const t = rt.texture;
  t.type = type;
  t.format = T.RGBAFormat;
  t.minFilter = T.LinearFilter;
  t.magFilter = T.LinearFilter;
  t.generateMipmaps = false;
  const wrap = repeat ? T.RepeatWrapping : T.ClampToEdgeWrapping;
  t.wrapS = wrap;
  t.wrapT = wrap;
  t.wrapR = wrap;
  return rt;
}
});
__def("src/worlds/star.js", (__exp) => {
Object.defineProperties(__exp, Object.getOwnPropertyDescriptors({ get STAR_R() { return STAR_R; }, get TRAIL() { return TRAIL; }, get StarWorld() { return StarWorld; } }));
const { CAMERA, HASH, NOISE, SEGMENT } = __req("src/gl/common.js");
const { pass } = __req("src/gl/passes.js");

const T = globalThis.THREE;
const STAR_R = 60;
const TRAIL = 14;

const FRAG = `
${CAMERA}
${HASH}
${NOISE}
${SEGMENT}
out vec4 o;
uniform vec3 uCam;
uniform float uInside;
uniform float uSteps;
uniform float uGold;
uniform float uCorona;
uniform float uGain;
uniform vec4 uTrail[${TRAIL}];
uniform int uTrailCount;
uniform vec4 uFlash[3];
uniform float uPulse;
uniform float uDensity;
uniform float uPoint;
const float R = ${STAR_R.toFixed(1)};

vec3 plasmaRamp(float x) {
  vec3 a = vec3(0.20, 0.010, 0.001), b = vec3(1.0, 0.115, 0.006), c = vec3(1.9, 0.62, 0.055), d = vec3(3.0, 2.0, 0.80);
  x = clamp(x, 0.0, 1.0);
  vec3 r = mix(a, b, smoothstep(0.0, 0.42, x));
  r = mix(r, c, smoothstep(0.38, 0.74, x));
  return mix(r, d, smoothstep(0.7, 1.0, x));
}

vec2 plasma(vec3 p) {
  float r = length(p);
  vec3 up = p / r;
  float alt = r - R;
  vec3 q = p * 0.0155 - up * uTime * 0.0035;
  vec4 w = n3(q * 0.7 + vec3(0.0, uTime * 0.003, 0.3));
  vec3 warp = vec3(w.r, w.a, w.g) - 0.5;
  vec4 A = n3(q + warp * 0.42);
  vec4 M = n3(q * 2.9 + warp * 1.05 + vec3(0.31, -uTime * 0.008, 0.17));
  vec4 C = n3(q * 8.3 + warp * 2.1 + vec3(0.7, 0.1, -uTime * 0.016));
  float sheet = clamp(1.0 - abs(A.r - 0.5 + (M.a - 0.5) * 0.20) * 9.5, 0.0, 1.0);
  float vein = clamp(1.0 - abs(M.r - 0.5 + (C.a - 0.5) * 0.24) * 8.5, 0.0, 1.0);
  float smoke = smoothstep(0.36, 0.66, A.a * 0.55 + M.a * 0.30 + C.r * 0.15);
  float deep = smoothstep(4.0, -46.0, alt);
  float heat = 0.13 + 0.66 * sheet * sheet * (0.35 + 0.9 * C.r) + 0.42 * vein * vein * vein * (0.25 + smoke) + 0.07 * deep + 0.30 * (C.r - 0.5);
  heat -= 0.10 * smoke * (1.0 - sheet);
  float dens = 0.16 + 1.9 * smoke + 1.5 * sheet * sheet + 0.7 * vein * vein;
  if (alt > -1.0) {
    float x = max(0.0, alt);
    dens *= exp(-x / 1.0) * mix(1.0, smoothstep(0.35, 0.7, M.r * 0.5 + C.r * 0.5), smoothstep(-0.5, 1.0, alt));
    heat += 0.10;
  }
  return vec2(dens, clamp(heat, 0.0, 1.05));
}

vec3 cells(vec3 p) {
  vec3 i = floor(p), f = p - i;
  float f1 = 9.0, f2 = 9.0, id = 0.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    vec3 g = vec3(x, y, z);
    vec3 h = hash33(i + g);
    vec3 c = 0.5 + 0.38 * sin(TAU * h + uTime * (0.35 + 0.5 * h.zxy));
    vec3 d = g + c - f;
    float m = dot(d, d);
    if (m < f1) { f2 = f1; f1 = m; id = h.x; } else if (m < f2) f2 = m;
  }
  return vec3(sqrt(f1), sqrt(f2), id);
}

vec3 granules(vec3 u, float detail) {
  vec3 p = u * R * 4.6;
  vec4 w = n3(p * 0.055 + vec3(0.0, uTime * 0.004, 0.0));
  p += (vec3(w.r, w.a, w.g) - 0.5) * 1.2;
  vec4 w2 = n3(p * 0.21 + vec3(uTime * 0.006, 0.3, 0.0));
  p += (vec3(w2.r, w2.a, w2.g) - 0.5) * 0.42;
  vec3 c = cells(p);
  float edge = c.y - c.x;
  float lane = smoothstep(-0.03, 0.30, edge + (n3(p * 0.7).a - 0.5) * 0.12);
  float dome = 1.0 - c.x * c.x * 0.62;
  float tex = n3(p * 0.42 + vec3(uTime * 0.014, 0.0, 0.0)).r - 0.5;
  float tex2 = n3(p * 1.3 - vec3(0.0, uTime * 0.02, 0.0)).a - 0.5;
  float cluster = n3(u * R * 0.16 + vec3(0.0, uTime * 0.002, 0.4)).a - 0.5;
  float height = 0.8 + 0.2 * lane;
  float heat = 0.58 + lane * 0.34 * dome * (0.72 + 0.50 * c.z) + (tex * 0.20 + tex2 * 0.12) * detail + cluster * 0.34;
  return vec3(height, heat, lane);
}

vec3 surfaceColor(float heat, float mu) {
  float q = 1.0 - mu;
  vec3 limb = 1.0 - vec3(0.34, 0.47, 0.68) * q - vec3(0.24, 0.24, 0.17) * q * q;
  vec3 gold = mix(plasmaRamp(0.34 + 0.66 * heat), vec3(3.2, 2.45, 1.45), smoothstep(0.45, 1.05, heat) * 0.62) * (0.42 + 1.35 * heat * heat);
  vec3 blue = vec3(1.55, 1.95, 3.0) * (0.45 + 0.95 * heat * heat);
  vec3 white = vec3(3.0, 2.75, 2.45) * (0.45 + 0.95 * heat * heat);
  vec3 c = uGold > 0.5 ? mix(white, gold, uGold * 2.0 - 1.0) : mix(blue, white, uGold * 2.0);
  return c * mix(limb, vec3(0.62, 0.66, 0.74) * (1.0 - 0.80 * q * q) + 0.38 * (1.0 - q) * vec3(1.0), 1.0 - uGold);
}

void main() {
  vec3 rd = rayDir();
  vec3 ro = uCam;
  float dist = length(ro);
  float dn = dither();
  vec3 col = vec3(0.0);
  float tr = 1.0;

  float bq = dot(ro, rd);
  float c0 = (dist - R) * (dist + R);
  float disc = bq * bq - c0;
  vec3 pn = ro - rd * bq;
  float impact = length(pn);
  float tSurf = 1e9;
  vec3 surf = vec3(0.0);
  float edgeAA = R * uPix / max(R, 1.0) * max(dist, 1.0) / R;

  if (dist > R * 0.985) {
    float relief = 0.05 * (1.0 - smoothstep(25.0, 110.0, dist - R));
    float Rt = R + relief;
    float dTop = bq * bq - (dist - Rt) * (dist + Rt);
    if (bq < 0.0 && dTop > 0.0) {
      float s = sqrt(dTop);
      float t0 = max(0.0, -bq - s);
      float t1 = disc > 0.0 ? -bq - sqrt(disc) : -bq + s;
      if (t1 < 0.0) t1 = -bq + s;
      float foot = max(t0, 0.1) * uPix;
      float detail = 1.0 - smoothstep(0.02, 0.20, foot);
      float cellFade = 1.0 - smoothstep(0.035, 0.14, foot);
      bool hit = false;
      float tHit = t1;
      vec3 g = vec3(0.6, 0.62, 1.0);
      if (relief > 0.02 && cellFade > 0.0) {
        float t = t0, last = t0;
        float dt = (t1 - t0) / 26.0;
        t += dt * dn;
        for (int i = 0; i < 26; i++) {
          vec3 p = ro + rd * t;
          float r = length(p);
          g = granules(p / r, detail);
          if (r - R < g.x * relief * 0.72) { hit = true; break; }
          last = t;
          t += dt;
        }
        if (hit) {
          float a = last, b = t;
          for (int k = 0; k < 4; k++) {
            float m = 0.5 * (a + b);
            vec3 p = ro + rd * m;
            float r = length(p);
            g = granules(p / r, detail);
            if (r - R < g.x * relief * 0.72) b = m; else a = m;
          }
          tHit = b;
        }
      }
      if (!hit && disc > 0.0) {
        hit = true;
        tHit = t1;
        if (cellFade > 0.0) g = granules(normalize(ro + rd * t1), detail);
      }
      if (hit) {
        vec3 p = ro + rd * tHit;
        vec3 n = normalize(p);
        float mu = clamp(-dot(n, rd), 0.0, 1.0);
        float big = n3(n * 1.7 + vec3(0.0, uTime * 0.002, 0.0)).r;
        float mid = n3(n * 6.0).a;
        float tiny = n3(n * 23.0 + vec3(0.0, 0.0, uTime * 0.004)).r;
        float heat = mix(0.74 + (mid - 0.5) * 0.30 + (tiny - 0.5) * 0.24 * smoothstep(0.9, 0.2, foot * 0.35), g.y, cellFade) + (big - 0.5) * 0.26;
        float haze = exp(-mu * 7.0) * (1.0 - smoothstep(60.0, 400.0, dist - R));
        surf = surfaceColor(clamp(heat, 0.0, 1.15), mu);
        surf += mix(vec3(0.6, 0.8, 1.3), vec3(1.7, 0.80, 0.26), uGold) * haze * 0.55;
        tSurf = tHit;
      }
    }
    if (dist > R * 40.0) {
      float ang = asin(min(1.0, R / dist));
      vec3 c = -ro / dist;
      float th = length(rd - c * dot(rd, c));
      surf = vec3(0.0);
      if (dot(rd, c) > 0.0) {
        float big = smoothstep(uPix * 1.4, uPix * 4.0, ang);
        float w = max(ang, uPix * 0.95);
        float cover = 1.0 - smoothstep(ang - uPix * 0.8, ang + uPix * 0.8, th);
        float core = mix(exp(-th * th / (w * w)), cover, big);
        vec2 q = vec2(dot(rd, uR) - dot(c, uR), dot(rd, uU) - dot(c, uU));
        float halo = 0.0022 / (1.0 + pow(th / 0.010, 2.0));
        float sp = glare(q, 0.034);
        surf = mix(vec3(0.62, 0.78, 1.28), vec3(1.5, 0.95, 0.45), uGold) * uPoint * (core + (halo + sp * 0.012) * (1.0 - 0.75 * big));
      }
      tSurf = 1e9;
    }
  }

  float hb = (bq < 0.0 ? impact : dist) - R;
  if (dist > R * 0.995 && uCorona > 0.0) {
    float seen = tSurf < 1e8 && dist < R * 40.0 ? 0.0 : 1.0;
    vec3 lp = normalize(bq < 0.0 ? pn : ro);
    float alt = max(hb, 0.0);
    float glow = 0.0;
    vec3 prom = vec3(0.0);
    float ahead = smoothstep(0.0, -max(4.0, 0.92 * sqrt(max(0.0, c0))), bq);
    if (dist < R * 30.0) {
      float f1 = n3(lp * 2.4 + vec3(0.0, alt * 0.012 - uTime * 0.005, 0.0)).a;
      float f2 = n3(lp * 9.0 + vec3(alt * 0.03, -uTime * 0.012, 0.1)).r;
      float fuzz = uPix * max(dist - R, 1.0);
      float f3 = n3l(lp * 30.0 + vec3(0.0, alt * 0.05 - uTime * 0.02, 0.0), log2(max(1.0, fuzz * 64.0))).a;
      float spic = exp(-alt / (0.16 + 0.75 * f3 * f3)) * (0.5 + 0.9 * f3);
      float tall = mix(0.45, 2.3, smoothstep(6.0, 45.0, dist - R));
      float loops = smoothstep(0.56, 0.78, f1 * 0.62 + f2 * 0.38 + 0.10 * exp(-alt)) * exp(-alt / tall);
      prom = vec3(1.0, 0.24, 0.10) * (spic * 2.4 + loops * 2.2 * (0.3 + 1.2 * f3)) * ahead * mix(0.18, 1.0, smoothstep(1.5, 8.0, dist - R));
      prom *= 1.0 - smoothstep(110.0, 420.0, dist - R);
      glow = (exp(-alt / (0.9 + fuzz * 2.0)) * 0.55 + 0.05 * exp(-alt / 5.0)) * ahead;
    }
    float far = 0.030 / (1.0 + pow(alt / (R * 0.22), 2.0)) * smoothstep(3.0, 30.0, dist - R);
    vec3 cor = mix(vec3(0.55, 0.72, 1.25), vec3(1.35, 0.72, 0.28), uGold);
    col += seen * uCorona * (prom * (0.35 + 0.65 * uGold) + cor * (glow + far * smoothstep(R * 400.0, R * 4.0, dist)));
  }

  float skin = smoothstep(-0.3, 1.1, dist - R);
  vec3 vol = vec3(0.0);
  float vt = 1.0;
  if (uInside > 0.002) {
    float tMax = min(mix(46.0, min(tSurf, 46.0), skin), 46.0);
    float shell = dist > R + 7.0 ? max(0.0, -bq - sqrt(max(0.0, bq * bq - (dist - R - 7.0) * (dist + R + 7.0)))) : 0.0;
    float t = shell + 0.05;
    int steps = int(uSteps);
    float k = pow((tMax + 1.2) / 1.2, 1.0 / float(steps));
    float prev = t;
    vec2 seg[${TRAIL}];
    for (int j = 0; j < uTrailCount - 1; j++) seg[j] = segmentClosest(ro, rd, uTrail[j].xyz, uTrail[j + 1].xyz);
    for (int i = 0; i < steps; i++) {
      float far = shell + 1.2 * (pow(k, float(i) + 1.0) - 1.0);
      float dt = far - prev;
      if (dt <= 0.0) { prev = far; continue; }
      t = prev + dt * dn;
      if (t > tMax) break;
      vec3 p = ro + rd * t;
      vec2 e = plasma(p);
      float sigma = e.x * 0.085 * uDensity * mix(0.10, 1.0, smoothstep(shell + 0.3, shell + 4.5, t)) * (1.0 - 0.94 * skin * smoothstep(8.0, 40.0, t));
      vec3 src = plasmaRamp(e.y) * (0.045 + 4.5 * pow(e.y, 3.7));
      if (uTrailCount > 0) {
        vec3 d = p - uTrail[0].xyz;
        float q = dot(d, d);
        src += vec3(0.75, 0.92, 1.35) * uPulse * (0.85 / (q + 0.55)) * (0.18 + 0.5 * e.x);
        for (int j = 0; j < 3; j++) {
          vec3 fd = p - uFlash[j].xyz;
          src += vec3(1.1, 0.9, 0.75) * uFlash[j].w * (1.5 / (dot(fd, fd) + 0.7)) * (0.25 + 0.5 * e.x);
        }
      }
      float a = exp(-sigma * dt);
      vol += vt * (1.0 - a) * src;
      vt *= a;
      prev = far;
      if (vt < 0.01) break;
    }
    for (int j = 0; j < uTrailCount - 1; j++) {
      if (seg[j].x >= tSurf) continue;
      vec3 q = ro + rd * seg[j].x;
      vec3 on = mix(uTrail[j].xyz, uTrail[j + 1].xyz, seg[j].y);
      float d = length(q - on);
      float age = mix(uTrail[j].w, uTrail[j + 1].w, seg[j].y);
      float w = 0.010 + seg[j].x * uPix * 0.75;
      float line = exp(-d * d / (w * w)) + 0.05 * exp(-d / (w * 6.0));
      float see = exp(-seg[j].x * 0.052 * uDensity);
      vol += vec3(0.82, 0.94, 1.2) * line * age * 6.0 * see * uPulse;
    }
    if (uTrailCount > 0) {
      vec3 h = uTrail[0].xyz - ro;
      float along = dot(h, rd);
      if (along > 0.0) {
        float d = length(h - rd * along);
        float w = 0.028 + along * uPix;
        vol += vec3(0.9, 0.98, 1.15) * uPulse * exp(-along * 0.04 * uDensity) * (30.0 * exp(-d * d / (w * w)) + 0.9 * exp(-d / (w * 7.0)));
      }
    }
  }

  bool solid = tSurf < 1e8 && dist < R * 40.0;
  if (solid) tr = 0.0;
  vec3 back = col + surf * skin;
  o = vec4((back * mix(1.0, vt, uInside) + vol * uInside) * uGain, tr * mix(1.0, vt, uInside));
}`;

class StarWorld {
  constructor(shared) {
    const trail = Array.from({ length: TRAIL }, () => new T.Vector4());
    const flash = Array.from({ length: 3 }, () => new T.Vector4());
    this.uniforms = {
      ...shared,
      uCam: { value: new T.Vector3() }, uInside: { value: 1 }, uSteps: { value: 56 }, uGold: { value: 1 }, uCorona: { value: 1 }, uGain: { value: 1 },
      uTrail: { value: trail }, uTrailCount: { value: 0 }, uFlash: { value: flash }, uPulse: { value: 1 }, uDensity: { value: 1 }, uPoint: { value: 1 },
    };
    this.material = pass(FRAG, this.uniforms, { blend: 'over' });
  }

  update(s, quality) {
    const u = this.uniforms;
    u.uCam.value.fromArray(s.cam);
    u.uInside.value = s.inside;
    u.uGold.value = s.gold;
    u.uCorona.value = s.corona;
    u.uGain.value = s.gain;
    u.uPulse.value = s.pulse;
    u.uDensity.value = s.density;
    u.uPoint.value = s.point / s.gain;
    u.uSteps.value = quality.star;
    u.uTrailCount.value = s.trail.length;
    s.trail.forEach((p, i) => u.uTrail.value[i].set(...p));
    s.flashes.forEach((p, i) => u.uFlash.value[i].set(...p));
  }
}
});
__def("src/worlds/sky.js", (__exp) => {
Object.defineProperties(__exp, Object.getOwnPropertyDescriptors({ get SUBLENSES() { return SUBLENSES; }, get GALAXIES() { return GALAXIES; }, get STARFIELD() { return STARFIELD; }, get makeGalaxies() { return makeGalaxies; }, get SkyWorld() { return SkyWorld; } }));
const { CAMERA, HASH, NOISE, BLACKBODY } = __req("src/gl/common.js");
const { pass } = __req("src/gl/passes.js");
const { mulberry32 } = __req("src/physics/constants.js");

const T = globalThis.THREE;
const SUBLENSES = 9;
const GALAXIES = 15;

const STARFIELD = `
vec2 faceUv(vec3 d, out float face) {
  vec3 a = abs(d);
  if (a.z >= a.x && a.z >= a.y) { face = d.z > 0.0 ? 0.0 : 1.0; return d.xy / a.z; }
  if (a.x >= a.y) { face = d.x > 0.0 ? 2.0 : 3.0; return d.yz / a.x; }
  face = d.y > 0.0 ? 4.0 : 5.0;
  return d.xz / a.y;
}
vec3 starLayer(vec3 d, float cellsPerFace, float sigma, float pixel, float bright, float layer) {
  float face;
  vec2 uv = (faceUv(d, face) * 0.5 + 0.5) * cellsPerFace;
  vec2 c = floor(uv);
  vec3 h = hash3i(ivec3(int(c.x), int(c.y), int(face * 7.0 + layer * 61.0)));
  vec3 h2 = hash3i(ivec3(int(c.x) + 911, int(c.y) + 377, int(face * 7.0 + layer * 61.0)));
  vec2 off = 0.22 + 0.56 * h.xy;
  float cell = 1.35 / cellsPerFace;
  vec2 q = (uv - c - off) * cell;
  float s = max(sigma, pixel);
  float flux = bright * 0.06 * pow(1.0 - h.z * 0.992, -0.92);
  flux = min(flux, bright * 7.0);
  float gain = (pixel * pixel) / (s * s);
  float g = exp(-dot(q, q) / (s * s));
  vec3 tint = blackbody(3000.0 + 15000.0 * h2.x * h2.x * h2.x + 2600.0 * h2.y);
  return tint * flux * g * gain * step(h2.z, 0.86);
}
vec3 starfield(vec3 d, float sigma, float pixel) {
  vec3 c = starLayer(d, 26.0, sigma, pixel, 1.5, 1.0);
  c += starLayer(d, 61.0, sigma, pixel, 0.55, 2.0);
  c += starLayer(d, 127.0, sigma, pixel, 0.24, 3.0);
  c += starLayer(d, 240.0, sigma, pixel, 0.10, 4.0);
  return c;
}
`;

const FRAG = `
${CAMERA}
${HASH}
${NOISE}
${BLACKBODY}
${STARFIELD}
out vec4 o;
uniform vec3 uLens;
uniform float uThetaE;
uniform vec2 uSub[${SUBLENSES}];
uniform float uSubE;
uniform float uShadow;
uniform float uShimmer;
uniform vec4 uGal[${GALAXIES}];
uniform vec4 uGalShape[${GALAXIES}];
uniform float uGalGain;
uniform vec4 uHost;
uniform vec4 uHostShape;
uniform float uStars;
uniform float uHaze;
uniform sampler2D uNeb;
uniform vec3 uNebF, uNebR, uNebU;
uniform vec2 uNebTan;
uniform float uNebGain;
uniform vec3 uSrc;
uniform vec3 uSrcParam;
uniform vec3 uSun;
uniform vec3 uSunParam;
uniform float uGain;

vec3 galaxy(vec3 d, vec4 g, vec4 s, float foot) {
  float c = dot(d, g.xyz);
  if (c < cos(min(1.4, g.w * 4.0))) return vec3(0.0);
  vec3 e1 = normalize(cross(g.xyz, vec3(0.13, 0.97, 0.21)));
  vec3 e2 = cross(g.xyz, e1);
  vec2 q = vec2(dot(d, e1), dot(d, e2)) / g.w;
  q = rot2(s.x) * q;
  float ell = length(q * vec2(1.0, 1.25));
  float bulge = exp(-pow(length(q * vec2(1.0, 1.0 / mix(1.0, s.y, 0.55))) * 9.0, 0.62)) * 3.4;
  vec3 gold = vec3(1.0, 0.66, 0.34);
  if (s.z < 0.5) return gold * (exp(-pow(ell * 6.0, 0.55)) * 4.2) * smoothstep(3.8, 1.6, ell) * s.w;
  vec2 k = q / vec2(1.0, s.y);
  float r = length(k);
  float ph = atan(k.y, k.x);
  float arm = 0.5 + 0.5 * cos(2.0 * ph + 7.2 * log(r + 0.045) + s.x * 3.0);
  vec4 nz = n3(vec3(k * 0.55, s.x));
  float clump = 0.45 + 1.4 * smoothstep(0.35, 0.8, nz.r * 0.55 + nz.a * 0.45);
  float smoothArm = mix(pow(arm, 2.4), 0.42, smoothstep(0.02, 0.16, foot / g.w));
  float disk = exp(-r * 3.1) * smoothstep(1.7, 0.9, r);
  float lane = 1.0 - 0.55 * smoothstep(0.35, 0.0, abs(arm - 0.42)) * smoothstep(0.06, 0.25, r);
  vec3 blue = mix(vec3(0.52, 0.68, 1.25), vec3(1.0, 0.72, 0.48), exp(-r * 4.5));
  vec3 hii = vec3(1.0, 0.30, 0.34) * smoothstep(0.66, 0.86, nz.a) * smoothArm * 0.9;
  return ((blue * (0.16 + 1.55 * smoothArm * clump) + hii) * disk * lane * 1.7 + gold * bulge) * s.w;
}

vec3 host(vec3 d, vec4 g, vec4 s, float foot) {
  float c = dot(d, g.xyz);
  if (c < 0.05) return vec3(0.0);
  vec3 e1 = normalize(cross(g.xyz, vec3(0.13, 0.97, 0.21)));
  vec3 e2 = cross(g.xyz, e1);
  vec2 k = rot2(s.x) * (vec2(dot(d, e1), dot(d, e2)) / c / g.w);
  k.y /= s.y;
  float r = length(k);
  if (r > 1.6) return vec3(0.0);
  float lod = foot / g.w * 128.0;
  vec4 a = n3l(vec3(k * 0.55, 0.31), log2(max(1.0, lod * 0.55)));
  vec4 b = n3l(vec3(k * 1.7 + a.ra * 0.12, 0.62), log2(max(1.0, lod * 1.7)));
  vec4 e = n3l(vec3(k * 5.3 + b.ra * 0.10, 0.17), log2(max(1.0, lod * 5.3)));
  float phase = 2.0 * atan(k.y, k.x) + 6.4 * log(r + 0.05) + s.x * 3.0 + (a.r - 0.5) * 2.4 + (b.a - 0.5) * 1.1;
  float arm = 0.5 + 0.5 * cos(phase);
  float inner = 0.5 + 0.5 * cos(phase + 0.95);
  float disk = exp(-r * 2.7) * smoothstep(1.5, 0.7, r + (a.a - 0.5) * 0.5);
  float cloud = 0.25 + 1.9 * smoothstep(0.35, 0.75, b.r * 0.55 + e.a * 0.45);
  float dust = smoothstep(0.55, 0.95, inner + (b.a - 0.5) * 0.7 + (e.r - 0.5) * 0.5) * smoothstep(0.05, 0.22, r);
  vec3 young = vec3(0.50, 0.68, 1.30) * pow(arm, 2.2) * cloud;
  vec3 old = vec3(1.0, 0.70, 0.42) * (0.20 + 0.25 * b.r);
  vec3 knots = vec3(1.25, 0.32, 0.36) * smoothstep(0.70, 0.88, e.r) * pow(arm, 1.5) * 1.8;
  vec3 col = (young + old + knots) * disk * 1.5;
  col *= mix(vec3(1.0), vec3(0.34, 0.24, 0.17), dust * 0.85);
  col += vec3(1.0, 0.68, 0.36) * exp(-pow(length(k * vec2(1.0, mix(1.0, s.y, 0.6))) * 11.0, 0.72)) * 3.0;
  return col * s.w;
}

vec3 background(vec3 d, float foot) {
  vec3 c = starfield(d, max(foot, uPix * 0.72), uPix * 0.72) * uStars;
  if (uHaze > 1.02) {
    float plane = exp(-pow(dot(d, normalize(vec3(0.32, 0.88, -0.18))) * 3.2, 2.0));
    if (plane > 0.02) c += (starfield(d.zxy, max(foot, uPix * 0.72), uPix * 0.72) + starfield(d.yzx, max(foot, uPix * 0.72), uPix * 0.72)) * plane * min(1.0, (uHaze - 1.0) * 2.0);
  }
  if (uHaze > 0.0) {
    vec4 h = n3(d * 0.45 + 0.21);
    vec4 h2 = n3(d * 1.3 + h.xyz * 0.4);
    float band = exp(-pow(dot(d, normalize(vec3(0.32, 0.88, -0.18))) * 2.6, 2.0));
    float wisp = smoothstep(0.42, 0.85, h.r * 0.6 + h2.a * 0.4);
    c += (vec3(0.055, 0.050, 0.075) * band * (0.35 + wisp) + vec3(0.030, 0.012, 0.016) * wisp * h2.r) * uHaze;
  }
  if (uGalGain > 0.0) for (int i = 0; i < ${GALAXIES}; i++) c += galaxy(d, uGal[i], uGalShape[i], foot) * uGalGain;
  if (uHostShape.w > 0.0) c += host(d, uHost, uHostShape, foot);
  if (uNebGain > 0.0) {
    float z = dot(d, uNebF);
    if (z > 0.0) {
      vec2 q = vec2(dot(d, uNebR), dot(d, uNebU)) / z / uNebTan;
      vec2 e = smoothstep(vec2(1.0), vec2(0.97), abs(q));
      if (e.x * e.y > 0.0) {
        vec4 n = texture(uNeb, q * 0.5 + 0.5);
        c = mix(c, c * n.a + n.rgb, e.x * e.y * uNebGain);
      }
    }
  }
  if (uSrcParam.y > 0.0) {
    float th = length(d - uSrc * dot(d, uSrc));
    if (dot(d, uSrc) > 0.0) {
      float w = max(uSrcParam.x, foot);
      float base = max(uSrcParam.x, uPix * 0.95);
      float norm = base * base / (w * w);
      vec2 q = vec2(dot(d, uR) - dot(uSrc, uR), dot(d, uU) - dot(uSrc, uU));
      float sp = glare(q, 0.034);
      c += vec3(0.62, 0.78, 1.28) * uSrcParam.y * (exp(-th * th / (w * w)) * norm + 0.0022 / (1.0 + pow(th / 0.010, 2.0)) + sp * 0.012 * uSrcParam.z);
    }
  }
  return c;
}

void main() {
  vec3 rd = rayDir();
  vec3 d = rd;
  float foot = uPix * 0.6;
  float shade = 1.0;
  float shimmer = 0.0;
  float ct = clamp(dot(rd, uLens), -1.0, 1.0);
  float taper = smoothstep(-0.55, 0.35, ct);
  if (uThetaE > 1e-5 && taper > 0.0) {
    vec3 e = rd - uLens * ct;
    float sl = length(e);
    float th = atan(sl, ct);
    vec3 ex = normalize(cross(vec3(0.0, 1.0, 0.0), uLens));
    vec3 ey = cross(uLens, ex);
    vec2 v = sl > 1e-7 ? th * vec2(dot(e, ex), dot(e, ey)) / sl : vec2(1e-6, 0.0);
    float v2 = max(dot(v, v), 1e-9);
    float E2 = uThetaE * uThetaE * taper;
    vec2 beta = v - E2 * v / v2;
    vec4 J = vec4(1.0, 0.0, 0.0, 1.0);
    float q = E2 / (v2 * v2);
    J -= q * vec4(v.y * v.y - v.x * v.x, -2.0 * v.x * v.y, -2.0 * v.x * v.y, v.x * v.x - v.y * v.y);
    for (int i = 0; i < ${SUBLENSES}; i++) {
      vec2 w = v - uSub[i];
      float w2 = dot(w, w) + 2e-6;
      beta -= uSubE * uSubE * taper * w / w2;
      float k = uSubE * uSubE * taper / (w2 * w2);
      J -= k * vec4(w.y * w.y - w.x * w.x, -2.0 * w.x * w.y, -2.0 * w.x * w.y, w.x * w.x - w.y * w.y);
    }
    float b = length(beta);
    float bb = min(b, 3.0);
    vec2 bn = beta / max(b, 1e-9);
    d = normalize(uLens * cos(bb) + (ex * bn.x + ey * bn.y) * sin(bb));
    float norm = sqrt(max(dot(J.xy, J.xy), dot(J.zw, J.zw)));
    foot = clamp(uPix * 0.6 * norm, uPix * 0.04, 0.08);
    float det = abs(J.x * J.w - J.y * J.z);
    float mag = 1.0 / max(det, 0.02);
    float aa = max(uPix * 1.2, uShadow * 0.03);
    shade = smoothstep(uShadow - aa, uShadow + aa, th);
    float halo = exp(-pow((th - uThetaE) / (uThetaE * 0.42), 2.0));
    vec4 s = n3(vec3(v * 3.1 / max(uThetaE, 0.02) * 0.16, uTime * 0.012));
    shimmer = uShimmer * halo * (0.35 * smoothstep(1.0, 14.0, mag) + 0.10 * smoothstep(0.5, 0.8, s.r));
  }
  vec3 c = background(d, foot);
  c += vec3(0.42, 0.56, 1.0) * shimmer * 0.10;
  c *= shade;
  if (uSunParam.y > 0.0) {
    float cs = dot(rd, uSun);
    float th = length(rd - uSun * cs);
    if (cs > 0.0) {
      float w = max(uSunParam.x, uPix);
      c += vec3(1.0, 0.95, 0.86) * uSunParam.y * (exp(-pow(th / w, 4.0)) + uSunParam.z * (0.010 / (1.0 + pow(th / 0.02, 2.0)) + 0.0035 / (1.0 + pow(th / 0.12, 2.0))));
    }
  }
  o = vec4(c * uGain, 1.0);
}`;

function makeGalaxies(sourceDir) {
  const rng = mulberry32(90210);
  const list = [];
  const norm = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };
  const e1 = norm([sourceDir[2], 0, -sourceDir[0]]);
  const e2 = [sourceDir[1] * e1[2] - sourceDir[2] * e1[1], sourceDir[2] * e1[0] - sourceDir[0] * e1[2], sourceDir[0] * e1[1] - sourceDir[1] * e1[0]];
  const near = (x, y, size, pa, incl, spiral, gain) => {
    const d = norm([0, 1, 2].map((k) => sourceDir[k] + e1[k] * x + e2[k] * y));
    list.push({ d, size, pa, incl, spiral, gain });
  };
  near(0.235, 0.050, 0.030, 0.6, 0.55, 1, 1.25);
  near(-0.300, 0.115, 0.040, 2.2, 0.42, 1, 0.95);
  near(0.430, 0.150, 0.046, 1.1, 0.70, 1, 0.85);
  near(-0.160, -0.180, 0.020, 0.2, 0.80, 0, 0.90);
  near(0.090, 0.200, 0.016, 2.9, 0.60, 0, 0.90);
  near(-0.560, -0.070, 0.050, 0.9, 0.30, 1, 0.80);
  near(0.690, 0.150, 0.042, 1.9, 0.55, 1, 0.90);
  near(0.930, -0.060, 0.060, 2.6, 0.45, 1, 0.90);
  near(1.350, 0.120, 0.050, 0.4, 0.65, 1, 0.80);
  near(-0.420, 0.270, 0.018, 0.4, 0.7, 0, 0.80);
  while (list.length < GALAXIES) {
    const z = 0.7 * (2 * rng() - 1);
    const f = 2 * Math.PI * rng();
    const q = Math.sqrt(1 - z * z);
    list.push({ d: [q * Math.cos(f), z, q * Math.sin(f)], size: 0.012 + 0.02 * rng(), pa: 6 * rng(), incl: 0.3 + 0.6 * rng(), spiral: rng() > 0.4 ? 1 : 0, gain: 0.55 });
  }
  return list;
}

class SkyWorld {
  constructor(shared, sourceDir) {
    const gal = makeGalaxies(sourceDir);
    this.uniforms = {
      ...shared,
      uLens: { value: new T.Vector3(0, 0, -1) }, uThetaE: { value: 0 }, uSubE: { value: 0 },
      uSub: { value: Array.from({ length: SUBLENSES }, () => new T.Vector2(9, 9)) },
      uShadow: { value: 0 }, uShimmer: { value: 0 },
      uGal: { value: gal.map((g) => new T.Vector4(...g.d, g.size)) },
      uGalShape: { value: gal.map((g) => new T.Vector4(g.pa, g.incl, g.spiral, g.gain)) },
      uGalGain: { value: 1 }, uHost: { value: new T.Vector4(0, 0, 1, 1) }, uHostShape: { value: new T.Vector4(2.4, 0.62, 1, 0) }, uStars: { value: 1 }, uHaze: { value: 1 },
      uNeb: { value: null }, uNebF: { value: new T.Vector3() }, uNebR: { value: new T.Vector3() }, uNebU: { value: new T.Vector3() },
      uNebTan: { value: new T.Vector2(1, 1) }, uNebGain: { value: 0 },
      uSrc: { value: new T.Vector3() }, uSrcParam: { value: new T.Vector3() },
      uSun: { value: new T.Vector3() }, uSunParam: { value: new T.Vector3() }, uGain: { value: 1 },
    };
    this.material = pass(FRAG, this.uniforms, { blend: 'none' });
  }

  update(s) {
    const u = this.uniforms;
    u.uLens.value.fromArray(s.lens.dir);
    u.uThetaE.value = s.lens.thetaE;
    u.uSubE.value = s.lens.subE;
    s.lens.sub.forEach((p, i) => u.uSub.value[i].set(p[0], p[1]));
    u.uShadow.value = s.lens.shadow;
    u.uShimmer.value = s.lens.shimmer;
    u.uGalGain.value = s.galaxies;
    u.uHostShape.value.w = s.host.gain;
    if (s.host.gain > 0) u.uHost.value.set(...s.host.dir, s.host.size);
    u.uStars.value = s.stars;
    u.uHaze.value = s.haze;
    u.uNebGain.value = s.nebula ? 1 : 0;
    if (s.nebula) {
      u.uNebF.value.fromArray(s.nebula.F);
      u.uNebR.value.fromArray(s.nebula.R);
      u.uNebU.value.fromArray(s.nebula.U);
      u.uNebTan.value.set(...s.nebula.tan);
    }
    u.uSrc.value.fromArray(s.source.dir);
    u.uSrcParam.value.set(s.source.ang, s.source.power, s.source.spikes);
    u.uSun.value.fromArray(s.sun.dir);
    u.uSunParam.value.set(s.sun.ang, s.sun.power, s.sun.glow);
    u.uGain.value = s.gain;
  }
}
});
__def("src/physics/spectrum.js", (__exp) => {
Object.defineProperties(__exp, Object.getOwnPropertyDescriptors({ get CIE_START() { return CIE_START; }, get CIE_STEP() { return CIE_STEP; }, get CIE_1931() { return CIE_1931; }, get cie1931() { return cie1931; }, get xyzToLinearSrgb() { return xyzToLinearSrgb; }, get linearSrgbToXyz() { return linearSrgbToXyz; }, get gamutFit() { return gamutFit; }, get wavelengthRgb() { return wavelengthRgb; }, get planck() { return planck; }, get integrateSpectrum() { return integrateSpectrum; }, get chromaticity() { return chromaticity; }, get blackbodyRgb() { return blackbodyRgb; }, get spectralSamples() { return spectralSamples; }, get bandName() { return bandName; } }));
const { C, H_PLANCK, K_BOLTZMANN } = __req("src/physics/constants.js");

const CIE_START = 380;
const CIE_STEP = 10;

const CIE_1931 = [
  [0.001368, 0.000039, 0.00645], [0.004243, 0.00012, 0.02005], [0.01431, 0.000396, 0.06785],
  [0.04351, 0.00121, 0.2074], [0.13438, 0.004, 0.6456], [0.2839, 0.0116, 1.3856],
  [0.34828, 0.023, 1.74706], [0.3362, 0.038, 1.77211], [0.2908, 0.06, 1.6692],
  [0.19536, 0.09098, 1.28764], [0.09564, 0.13902, 0.81295], [0.03201, 0.20802, 0.46518],
  [0.0049, 0.323, 0.272], [0.0093, 0.503, 0.1582], [0.06327, 0.71, 0.07825],
  [0.1655, 0.862, 0.04216], [0.2904, 0.954, 0.0203], [0.43345, 0.99495, 0.00875],
  [0.5945, 0.995, 0.0039], [0.7621, 0.952, 0.0021], [0.9163, 0.87, 0.00165],
  [1.0263, 0.757, 0.0011], [1.0622, 0.631, 0.0008], [1.0026, 0.503, 0.00034],
  [0.85445, 0.381, 0.00019], [0.6424, 0.265, 0.00005], [0.4479, 0.175, 0.00002],
  [0.2835, 0.107, 0], [0.1649, 0.061, 0], [0.0874, 0.032, 0], [0.04677, 0.017, 0],
  [0.0227, 0.00821, 0], [0.011359, 0.004102, 0], [0.00579, 0.002091, 0], [0.002899, 0.001047, 0],
  [0.00144, 0.00052, 0], [0.00069, 0.000249, 0], [0.000332, 0.00012, 0], [0.000166, 0.00006, 0],
  [0.000083, 0.00003, 0], [0.000042, 0.000015, 0],
];

function cie1931(nm) {
  const x = (nm - CIE_START) / CIE_STEP;
  const last = CIE_1931.length - 1;
  if (x < 0 || x > last) return [0, 0, 0];
  const i = Math.min(last - 1, Math.floor(x));
  const f = x - i;
  const p0 = CIE_1931[Math.max(0, i - 1)];
  const p1 = CIE_1931[i];
  const p2 = CIE_1931[i + 1];
  const p3 = CIE_1931[Math.min(last, i + 2)];
  return [0, 1, 2].map((k) => {
    const v = p1[k] + 0.5 * f * (p2[k] - p0[k] + f * (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]
      + f * (3 * (p1[k] - p2[k]) + p3[k] - p0[k])));
    return Math.max(0, v);
  });
}

function xyzToLinearSrgb([x, y, z]) {
  return [
    3.2404542 * x - 1.5371385 * y - 0.4985314 * z,
    -0.969266 * x + 1.8760108 * y + 0.041556 * z,
    0.0556434 * x - 0.2040259 * y + 1.0572252 * z,
  ];
}

function linearSrgbToXyz([r, g, b]) {
  return [
    0.4124564 * r + 0.3575761 * g + 0.1804375 * b,
    0.2126729 * r + 0.7151522 * g + 0.072175 * b,
    0.0193339 * r + 0.119192 * g + 0.9503041 * b,
  ];
}

function gamutFit(rgb) {
  const lum = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  const low = Math.min(...rgb);
  if (low >= 0) return rgb.slice();
  const s = lum / Math.max(1e-9, lum - low);
  return rgb.map((v) => Math.max(0, lum + (v - lum) * s));
}

function wavelengthRgb(nm) {
  return gamutFit(xyzToLinearSrgb(cie1931(nm)));
}

function planck(nm, kelvin) {
  const l = nm * 1e-9;
  const a = (2 * H_PLANCK * C * C) / l ** 5;
  return a / Math.expm1((H_PLANCK * C) / (l * K_BOLTZMANN * kelvin));
}

function integrateSpectrum(spd, start = 380, end = 780, step = 5) {
  const xyz = [0, 0, 0];
  let norm = 0;
  for (let nm = start; nm <= end + 1e-9; nm += step) {
    const w = (nm === start || nm + step > end) ? 0.5 : 1;
    const cmf = cie1931(nm);
    const s = spd(nm) * w * step;
    norm += cmf[1] * w * step;
    for (let k = 0; k < 3; k++) xyz[k] += s * cmf[k];
  }
  return xyz.map((v) => v / norm);
}

function chromaticity([x, y, z]) {
  const s = x + y + z;
  return [x / s, y / s];
}

function blackbodyRgb(kelvin) {
  const peak = planck(560, kelvin);
  const rgb = gamutFit(xyzToLinearSrgb(integrateSpectrum((nm) => planck(nm, kelvin) / peak)));
  const m = Math.max(...rgb);
  return rgb.map((v) => v / m);
}

function spectralSamples(count, start = 380, end = 740) {
  const step = (end - start) / count;
  const out = [];
  for (let i = 0; i < count; i++) {
    const nm = start + (i + 0.5) * step;
    out.push({ nm, step, xyz: cie1931(nm), rgb: wavelengthRgb(nm) });
  }
  return out;
}

function bandName(nm) {
  if (nm < 0.01) return 'gamma ray';
  if (nm < 10) return 'X-ray';
  if (nm < 121) return 'extreme ultraviolet';
  if (nm < 380) return 'ultraviolet';
  if (nm < 450) return 'violet';
  if (nm < 485) return 'blue';
  if (nm < 512) return 'blue-green';
  if (nm < 565) return 'green';
  if (nm < 590) return 'yellow';
  if (nm < 625) return 'orange';
  if (nm < 750) return 'red';
  return 'infrared';
}
});
__def("src/physics/prism.js", (__exp) => {
Object.defineProperties(__exp, Object.getOwnPropertyDescriptors({ get GLASS() { return GLASS; }, get FRAUNHOFER() { return FRAUNHOFER; }, get sellmeier() { return sellmeier; }, get abbeNumber() { return abbeNumber; }, get dot() { return dot; }, get scale() { return scale; }, get add() { return add; }, get normalize() { return normalize; }, get refract() { return refract; }, get reflect() { return reflect; }, get fresnel() { return fresnel; }, get minimumDeviation() { return minimumDeviation; }, get deviation() { return deviation; }, get skewIndex() { return skewIndex; }, get prismPlanes() { return prismPlanes; }, get intersectConvex() { return intersectConvex; }, get tracePrism() { return tracePrism; }, get dispersionFan() { return dispersionFan; }, get angularDispersion() { return angularDispersion; }, get whiteFromSamples() { return whiteFromSamples; } }));
const { RAD } = __req("src/physics/constants.js");
const { spectralSamples, gamutFit, xyzToLinearSrgb } = __req("src/physics/spectrum.js");

const GLASS = {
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

const FRAUNHOFER = { C: 656.2725, d: 587.5618, F: 486.1327 };

function sellmeier(name, nm) {
  const { B, C } = GLASS[name];
  const l2 = (nm / 1000) ** 2;
  let n2 = 1;
  for (let i = 0; i < 3; i++) n2 += (B[i] * l2) / (l2 - C[i]);
  return Math.sqrt(n2);
}

function abbeNumber(name) {
  return (sellmeier(name, FRAUNHOFER.d) - 1) / (sellmeier(name, FRAUNHOFER.F) - sellmeier(name, FRAUNHOFER.C));
}

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const scale = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const normalize = (a) => scale(a, 1 / Math.hypot(...a));

function refract(dir, normal, eta) {
  const c = -dot(dir, normal);
  const k = 1 - eta * eta * (1 - c * c);
  if (k < 0) return null;
  return add(scale(dir, eta), scale(normal, eta * c - Math.sqrt(k)));
}

const reflect = (dir, normal) => add(dir, scale(normal, -2 * dot(dir, normal)));

function fresnel(cosI, n1, n2) {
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

function minimumDeviation(n, apexDeg) {
  const s = n * Math.sin((apexDeg * RAD) / 2);
  if (s > 1) return NaN;
  return 2 * Math.asin(s) - apexDeg * RAD;
}

function deviation(n, apexDeg, incidence) {
  const A = apexDeg * RAD;
  const r1 = Math.asin(Math.sin(incidence) / n);
  const s = n * Math.sin(A - r1);
  if (Math.abs(s) > 1) return NaN;
  return incidence + Math.asin(s) - A;
}

const skewIndex = (n, elevation) => Math.sqrt(n * n - Math.sin(elevation) ** 2) / Math.cos(elevation);

function prismPlanes({ apexDeg = 60, side = 0.32, height = 0.5, bevel = 0.012, center = [0, 0], yaw = 0 }) {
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

function intersectConvex(origin, dir, planes, inside) {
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

function tracePrism(origin, dir, planes, n, maxBounces = 6) {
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

function dispersionFan({ material, prism, origin, dir, count = 32 }) {
  return spectralSamples(count).map((s) => {
    const n = sellmeier(material, s.nm);
    return { ...s, n, ...tracePrism(origin, dir, prism.planes, n) };
  });
}

function angularDispersion(fan) {
  const lit = fan.filter((r) => r.transmitted && r.internalReflections === 0);
  if (lit.length < 2) return 0;
  const c = dot(lit[0].dir, lit[lit.length - 1].dir);
  return Math.acos(Math.min(1, Math.max(-1, c)));
}

function whiteFromSamples(samples) {
  const xyz = [0, 0, 0];
  let y = 0;
  for (const s of samples) {
    for (let k = 0; k < 3; k++) xyz[k] += s.xyz[k] * s.step;
    y += s.xyz[1] * s.step;
  }
  return gamutFit(xyzToLinearSrgb(xyz.map((v) => v / y)));
}
});
__def("src/worlds/bench.js", (__exp) => {
Object.defineProperties(__exp, Object.getOwnPropertyDescriptors({ get PRISM() { return PRISM; }, get MULLIONS() { return MULLIONS; }, get RIDE() { return RIDE; }, get WALL_Z() { return WALL_Z; }, get SHUTTER_Z() { return SHUTTER_Z; }, get SHUTTER_TOP() { return SHUTTER_TOP; }, get SHUTTER_DEPTH() { return SHUTTER_DEPTH; }, get OPENING() { return OPENING; }, get SLIT() { return SLIT; }, get NOTE() { return NOTE; }, get FAN() { return FAN; }, get PHOTON_NM() { return PHOTON_NM; }, get LOUVRE() { return LOUVRE; }, get sunVector() { return sunVector; }, get shutterOpen() { return shutterOpen; }, get bench() { return bench; } }));
const { RAD } = __req("src/physics/constants.js");
const { prismPlanes, tracePrism, sellmeier, dispersionFan, angularDispersion, minimumDeviation, skewIndex, whiteFromSamples } = __req("src/physics/prism.js");
const { spectralSamples } = __req("src/physics/spectrum.js");

const PRISM = { side: 5.6, height: 6.6, bevel: 0.15 };
const MULLIONS = [-54, -14];
const RIDE = 0.27;
const WALL_Z = -64;
const SHUTTER_Z = -57;
const SHUTTER_TOP = 46;
const SHUTTER_DEPTH = 1.8;
const OPENING = { x0: -62, x1: 10, y0: 1.2, y1: 104 };
const SLIT = 0.7;
const NOTE = { x: 25.5, z: -0.6, yaw: -2.2 * RAD, halfW: 15, halfD: 10.5 };
const FAN = 24;
const PHOTON_NM = 500.7;
const LOUVRE = { pitch: 2.9, side: 3, end: 4 };
const PHOTON_RIDE = 0.52;
const PAGE_Y = 0.39;
const DESIGN_YAW = 31.6;

function sunVector(azDeg, elDeg) {
  const a = azDeg * RAD;
  const e = elDeg * RAD;
  return [Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)];
}

const ramp = (a, b, x) => {
  const f = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return f * f * (3 - 2 * f);
};

function shutterOpen(x, y, slitX) {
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

function bench({ glass, incidence, apex, sunAz, sunEl, designEl }) {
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
});
__def("src/director.js", (__exp) => {
Object.defineProperties(__exp, Object.getOwnPropertyDescriptors({ get SUN_AZ() { return SUN_AZ; }, get SUN_EL() { return SUN_EL; }, get SOURCE_AZ() { return SOURCE_AZ; }, get dirAzEl() { return dirAzEl; }, get cross() { return cross; }, get dot() { return dot; }, get norm() { return norm; }, get lin() { return lin; }, get basisFor() { return basisFor; }, get SOURCE_BASIS() { return SOURCE_BASIS; }, get SUN() { return SUN; }, get NEBULA_UNIT() { return NEBULA_UNIT; }, get RULER() { return RULER; }, get radiusFraction() { return radiusFraction; }, get LENS_AZ() { return LENS_AZ; }, get LENS_LENGTH() { return LENS_LENGTH; }, get BEAM() { return BEAM; }, get SCATTER() { return SCATTER; }, get DEFAULTS() { return DEFAULTS; }, get direct() { return direct; }, get scaleProfile() { return scaleProfile; } }));
const { photonAt } = __req("src/photon.js");
const { DURATION, glide, track, smooth, smoother, window01, segmentAt, phaseIndexAt } = __req("src/timeline.js");
const { clamp, mix, RAD } = __req("src/physics/constants.js");
const { trackedWalk, meanFreePathAt } = __req("src/physics/star.js");
const { imagePositions, SHADOW_PER_LENGTH } = __req("src/physics/lens.js");
const { STAR_R, TRAIL } = __req("src/worlds/star.js");
const { SUBLENSES } = __req("src/worlds/sky.js");
const { bench, shutterOpen, WALL_Z, OPENING, SHUTTER_Z } = __req("src/worlds/bench.js");

const SUN_AZ = -22;
const SUN_EL = 7;
const SOURCE_AZ = 226;

const dirAzEl = (azDeg, elDeg) => {
  const a = azDeg * RAD;
  const e = elDeg * RAD;
  return [Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)];
};
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a) => { const l = Math.hypot(...a) || 1; return a.map((v) => v / l); };
const lin = (...terms) => [0, 1, 2].map((k) => terms.reduce((s, [w, v]) => s + w * v[k], 0));

function basisFor(az, el, roll = 0) {
  const F = dirAzEl(az, el);
  const R0 = norm(cross(F, [0, 1, 0]));
  const U0 = cross(R0, F);
  const c = Math.cos(roll * RAD);
  const s = Math.sin(roll * RAD);
  return { F, R: lin([c, R0], [s, U0]), U: lin([c, U0], [-s, R0]) };
}

const SOURCE_BASIS = basisFor(SOURCE_AZ, 0);
const SUN = dirAzEl(SUN_AZ, SUN_EL);

const AZ = glide([[0, 242], [9, 236], [14.5, 230], [18, 226], [25, 223], [30.8, 226], [36, 226], [42.5, 226], [46, 214], [49.5, 183], [50.5, 142], [51.5, 94], [52.4, 68], [53.4, 58], [56, 60], [60, 62], [61.6, 53], [63.1, 38], [64.4, 14], [65.6, -5], [67, -13], [69, -16], [70.5, -15], [76, -16], [85, -21], [88.2, -14], [89.6, 1], [91, 7], [93, 8], [95, 6], [98, 2], [104, 0]], 0.9);
const EL = glide([[0, 10], [7, 4], [10, 14], [12, 2], [14.5, -2], [18, 0], [24, 2], [30.8, 0], [42.5, 0], [49.5, -2], [53, -9], [57, -3], [61, 1], [63.6, 2.5], [66, -0.4], [68.4, 0.2], [70.5, 2.2], [73, 1], [76, -2], [80, -6], [83.5, 4], [85.5, 6.5], [87, 3], [88.2, -9], [89.3, -27], [90.6, -36], [92.5, -35], [95, -34], [98, -36], [100.5, -36.5], [104, -36.5]], 0.9);
const ROLL = glide([[0, -7], [8, 3], [12, -5], [18, 0], [25, 3], [30.8, 0], [42, 0], [49, -4], [53, 5], [60, -3], [67, 0], [76, 2], [80, -3], [85, 0], [104, 0]], 1.0);
const HFOV = glide([[0, 66], [14, 70], [18, 68], [32, 62], [36, 54], [49, 54], [53, 56], [67, 60], [71, 60], [80, 66], [87, 62], [90, 52], [94, 44], [98, 45], [104, 45]], 1.0);
const EXPOSURE = glide([[0, 0.8], [2, 1.0], [9, 1.0], [10.6, 1.1], [12, 0.85], [15, 0.85], [17, 0.95], [32, 1.0], [89, 1.0], [94, 1.36], [104, 1.52]], 0.4);

const ALT = glide([[0, -33], [6, -20], [9, -7], [10.7, 0.1], [12.2, 2.1], [14.5, 4.6]], 0.6);
const METERS_PER_UNIT = 5.8e7;
const NEBULA_UNIT = 6.7e16;
const RULER = { star: METERS_PER_UNIT, nebula: NEBULA_UNIT, galaxy: 1.5e19, comet: 1700, air: 1000, room: 0.01 };
const radiusFraction = (t) => clamp(t / 10.6, 0, 1) ** 0.55;
const LOG_D = glide([[14.2, 9.572], [14.8, 9.70], [15.3, 9.97], [15.8, 10.42], [16.3, 11.10], [16.8, 12.35], [17.35, 14.35], [18, 16.08], [19, 16.35]], 0.28);
const NEB_D = glide([[17, 0.17], [18, 0.20], [21, 0.40], [25, 0.80], [29, 1.18], [32, 1.72], [33.5, 4.2], [35.5, 14], [38, 22], [50, 30]], 0.7);
const NEB_X = glide([[17, 0], [19, 0.02], [23, 0.20], [27, -0.10], [31, -0.16], [33.5, 0], [36, 0]], 0.9);
const NEB_Y = glide([[17, 0], [18.6, -0.04], [21, -0.17], [25, -0.21], [29, -0.15], [32, -0.04], [33.6, 0], [36, 0]], 0.9);
const FRONT = track([[15.3, 0.02], [15.9, 0.18], [16.5, 0.42], [17.2, 0.74], [18, 1.08], [19, 1.48], [20.2, 2.3], [21, 3.2]]);

const LENS_AZ = glide([[30, 66], [32, 50], [33.8, 33], [35.5, 22], [38.5, 9], [41.4, 1.0], [43, -0.5], [45, -7], [47.5, -25], [49.5, -44], [50.5, -52]], 0.8);
const LENS_EL = glide([[30, 5], [35.5, 3], [39, 1.1], [42, -0.1], [45, -1], [49.5, -3]], 0.8);
const LENS_D = glide([[30, 12], [36, 10], [44, 10], [49.5, 8.5]], 0.8);
const LENS_LENGTH = 0.225;
const BEAM = { impact: 1.5, before: 60, after: 160, softness: 0.55 };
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

const SCATTER = nodes;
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

const DEFAULTS = {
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

function direct(tIn, { params = DEFAULTS, rig = { yaw: 0, pitch: 0, zoom: 1 }, aspect = 1920 / 804 } = {}) {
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
const scaleProfile = () => (profile ??= Array.from({ length: 261 }, (_, i) => direct((i / 260) * DURATION).scale));
});
__def("src/physics/nebula.js", (__exp) => {
Object.defineProperties(__exp, Object.getOwnPropertyDescriptors({ get henyeyGreenstein() { return henyeyGreenstein; }, get integrateOverSphere() { return integrateOverSphere; }, get meanCosine() { return meanCosine; }, get extinctionRatio() { return extinctionRatio; }, get transmittance() { return transmittance; }, get extinctionMagnitudes() { return extinctionMagnitudes; }, get LINES() { return LINES; }, get RGB_WAVELENGTHS() { return RGB_WAVELENGTHS; }, get extinctionRgb() { return extinctionRgb; }, get stromgrenRadius() { return stromgrenRadius; } }));
function henyeyGreenstein(cosTheta, g) {
  const g2 = g * g;
  return (1 - g2) / Math.pow(1 + g2 - 2 * g * cosTheta, 1.5);
}

function integrateOverSphere(phase, steps = 20000) {
  let sum = 0;
  for (let i = 0; i < steps; i++) {
    const mu = -1 + (2 * (i + 0.5)) / steps;
    sum += phase(mu);
  }
  return 2 * Math.PI * sum * (2 / steps);
}

function meanCosine(phase, steps = 20000) {
  let sum = 0;
  let norm = 0;
  for (let i = 0; i < steps; i++) {
    const mu = -1 + (2 * (i + 0.5)) / steps;
    const p = phase(mu);
    sum += p * mu;
    norm += p;
  }
  return sum / norm;
}

function extinctionRatio(nm, rv = 3.1) {
  const x = 1000 / nm;
  if (x < 1.1) {
    const p = x ** 1.61;
    return 0.574 * p - (0.527 * p) / rv;
  }
  const y = Math.min(x, 3.3) - 1.82;
  const a = 1 + y * (0.17699 + y * (-0.50447 + y * (-0.02427 + y * (0.72085 + y * (0.01979 + y * (-0.7753 + y * 0.32999))))));
  const b = y * (1.41338 + y * (2.28305 + y * (1.07233 + y * (-5.38434 + y * (-0.62251 + y * (5.3026 - y * 2.09002))))));
  return a + b / rv;
}

const transmittance = (tauV, nm, rv = 3.1) => Math.exp(-tauV * extinctionRatio(nm, rv));
const extinctionMagnitudes = (tau) => 1.0857362 * tau;

const LINES = {
  hAlpha: 656.28,
  hBeta: 486.13,
  oIII: 500.68,
  sII: 671.6,
};

const RGB_WAVELENGTHS = [612, 549, 465];
const extinctionRgb = (rv = 3.1) => RGB_WAVELENGTHS.map((nm) => extinctionRatio(nm, rv));

function stromgrenRadius(ionizingRate, density, alphaB = 2.6e-13) {
  return Math.cbrt((3 * ionizingRate) / (4 * Math.PI * density * density * alphaB));
}
});
__def("src/physics/comet.js", (__exp) => {
Object.defineProperties(__exp, Object.getOwnPropertyDescriptors({ get betaFromGrain() { return betaFromGrain; }, get grainFromBeta() { return grainFromBeta; }, get solarGravity() { return solarGravity; }, get netAcceleration() { return netAcceleration; }, get propagate() { return propagate; }, get cometState() { return cometState; }, get grainPosition() { return grainPosition; }, get tailGrid() { return tailGrid; }, get antisolarDirection() { return antisolarDirection; }, get ionTailDirection() { return ionTailDirection; }, get syndynePoint() { return syndynePoint; }, get tailSeparation() { return tailSeparation; }, get tailCurvature() { return tailCurvature; } }));
const { AU, GM_SUN } = __req("src/physics/constants.js");

function betaFromGrain(radiusMicron, density = 3.0, qpr = 1.0) {
  return (0.57 * qpr) / (density * radiusMicron);
}

function grainFromBeta(beta, density = 3.0, qpr = 1.0) {
  return (0.57 * qpr) / (density * beta);
}

const solarGravity = (r) => GM_SUN / (r * r);
const netAcceleration = (r, beta) => (1 - beta) * solarGravity(r);

const accel = (x, y, mu) => {
  const r2 = x * x + y * y;
  const k = -mu / (r2 * Math.sqrt(r2));
  return [k * x, k * y];
};

function propagate(state, mu, duration, steps) {
  let [x, y, vx, vy] = state;
  const h = duration / steps;
  for (let i = 0; i < steps; i++) {
    const [a1x, a1y] = accel(x, y, mu);
    const x2 = x + 0.5 * h * vx;
    const y2 = y + 0.5 * h * vy;
    const vx2 = vx + 0.5 * h * a1x;
    const vy2 = vy + 0.5 * h * a1y;
    const [a2x, a2y] = accel(x2, y2, mu);
    const x3 = x + 0.5 * h * vx2;
    const y3 = y + 0.5 * h * vy2;
    const vx3 = vx + 0.5 * h * a2x;
    const vy3 = vy + 0.5 * h * a2y;
    const [a3x, a3y] = accel(x3, y3, mu);
    const x4 = x + h * vx3;
    const y4 = y + h * vy3;
    const vx4 = vx + h * a3x;
    const vy4 = vy + h * a3y;
    const [a4x, a4y] = accel(x4, y4, mu);
    x += (h / 6) * (vx + 2 * vx2 + 2 * vx3 + vx4);
    y += (h / 6) * (vy + 2 * vy2 + 2 * vy3 + vy4);
    vx += (h / 6) * (a1x + 2 * a2x + 2 * a3x + a4x);
    vy += (h / 6) * (a1y + 2 * a2y + 2 * a3y + a4y);
  }
  return [x, y, vx, vy];
}

function cometState(distance = AU, trueAnomaly = 0.9) {
  const q = distance * Math.cos(trueAnomaly / 2) ** 2;
  const h = Math.sqrt(2 * GM_SUN * q);
  const vr = (GM_SUN / h) * Math.sin(trueAnomaly);
  const vt = (GM_SUN / h) * (1 + Math.cos(trueAnomaly));
  return [distance, 0, vr, vt];
}

function grainPosition(beta, ageSeconds, comet = cometState(), steps = 48) {
  const release = propagate(comet, GM_SUN, -ageSeconds, steps);
  const now = propagate(release, GM_SUN * (1 - beta), ageSeconds, steps);
  return [now[0] - comet[0], now[1] - comet[1]];
}

function tailGrid({ betaMin = 0.02, betaMax = 1.2, maxAgeDays = 40, betaCount = 32, ageCount = 48, comet = cometState() } = {}) {
  const day = 86400;
  const rows = [];
  for (let j = 0; j < ageCount; j++) {
    const age = maxAgeDays * day * (j / (ageCount - 1)) ** 1.5;
    const release = propagate(comet, GM_SUN, -age, 48);
    const row = [];
    for (let i = 0; i < betaCount; i++) {
      const beta = betaMin * (betaMax / betaMin) ** (i / (betaCount - 1));
      const now = age === 0 ? comet : propagate(release, GM_SUN * (1 - beta), age, 48);
      row.push({ beta, age, x: now[0] - comet[0], y: now[1] - comet[1] });
    }
    rows.push(row);
  }
  return rows;
}

function antisolarDirection() {
  return [1, 0];
}

function ionTailDirection(windAngle = 0) {
  return [Math.cos(windAngle), -Math.sin(windAngle)];
}

function syndynePoint(beta, distance, comet = cometState()) {
  let lo = 0;
  let hi = 400 * 86400;
  for (let i = 0; i < 44; i++) {
    const mid = (lo + hi) / 2;
    const [x, y] = grainPosition(beta, mid, comet, 120);
    if (Math.hypot(x, y) < distance) lo = mid;
    else hi = mid;
  }
  const age = (lo + hi) / 2;
  const [x, y] = grainPosition(beta, age, comet, 120);
  return { x, y, age };
}

function tailSeparation(beta, distance = 1e10, windAngle = 0, comet = cometState()) {
  const { x, y } = syndynePoint(beta, distance, comet);
  const ion = ionTailDirection(windAngle);
  return Math.acos(Math.min(1, (x * ion[0] + y * ion[1]) / Math.hypot(x, y)));
}

function tailCurvature(beta, comet = cometState()) {
  const early = grainPosition(beta, 4 * 86400, comet, 200);
  const late = grainPosition(beta, 30 * 86400, comet, 200);
  return Math.atan2(-late[1], late[0]) - Math.atan2(-early[1], early[0]);
}
});
__def("src/physics/atmosphere.js", (__exp) => {
Object.defineProperties(__exp, Object.getOwnPropertyDescriptors({ get ATMOSPHERE() { return ATMOSPHERE; }, get rayleighRatio() { return rayleighRatio; }, get airIndex() { return airIndex; }, get rayleighCrossSection() { return rayleighCrossSection; }, get rayleighPhase() { return rayleighPhase; }, get miePhase() { return miePhase; }, get airmass() { return airmass; }, get ozoneDensity() { return ozoneDensity; }, get opticalDepthToSpace() { return opticalDepthToSpace; }, get sunlightAtGround() { return sunlightAtGround; }, get redness() { return redness; }, get horizonDip() { return horizonDip; }, get visibleAirmass() { return visibleAirmass; } }));
const { clamp } = __req("src/physics/constants.js");

const ATMOSPHERE = {
  planetRadius: 6360,
  topRadius: 6460,
  rayleigh: [5.802e-3, 13.558e-3, 33.1e-3],
  rayleighScale: 8,
  mieScattering: 3.996e-3,
  mieExtinction: 4.44e-3,
  mieScale: 1.2,
  mieG: 0.8,
  ozone: [0.65e-3, 1.881e-3, 0.085e-3],
  wavelengths: [680, 550, 440],
};

const rayleighRatio = (a, b) => (b / a) ** 4;

function airIndex(nm) {
  const s2 = (1000 / nm) ** 2;
  return 1 + 1e-8 * (8060.51 + 2480990 / (132.274 - s2) + 17455.7 / (39.32957 - s2));
}

function rayleighCrossSection(nm, n = airIndex(nm), numberDensity = 2.5469e25, king = 1.05) {
  const l = nm * 1e-9;
  return ((24 * Math.PI ** 3 * (n * n - 1) ** 2) / (l ** 4 * numberDensity ** 2 * (n * n + 2) ** 2)) * king;
}

const rayleighPhase = (mu) => (3 / 4) * (1 + mu * mu);

function miePhase(mu, g = ATMOSPHERE.mieG) {
  const g2 = g * g;
  return (3 / 2) * ((1 - g2) / (2 + g2)) * ((1 + mu * mu) / (1 + g2 - 2 * g * mu) ** 1.5);
}

function airmass(elevationDeg) {
  const h = Math.max(elevationDeg, -0.5);
  return 1 / (Math.sin((h * Math.PI) / 180) + 0.50572 * (h + 6.07995) ** -1.6364);
}

const ozoneDensity = (h) => Math.max(0, 1 - Math.abs(h - 25) / 15);

function opticalDepthToSpace(altitudeKm, elevationDeg, steps = 400, turbidity = 1) {
  const A = ATMOSPHERE;
  const r0 = A.planetRadius + altitudeKm;
  const mu = Math.sin((elevationDeg * Math.PI) / 180);
  const b = r0 * mu;
  const length = -b + Math.sqrt(Math.max(0, b * b - r0 * r0 + A.topRadius ** 2));
  const closest = r0 * r0 * (1 - mu * mu);
  if (mu < 0 && closest < A.planetRadius ** 2) return [Infinity, Infinity, Infinity];
  const dt = length / steps;
  const tau = [0, 0, 0];
  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) * dt;
    const h = Math.sqrt(r0 * r0 + t * t + 2 * b * t) - A.planetRadius;
    const dr = Math.exp(-h / A.rayleighScale) * dt;
    const dm = Math.exp(-h / A.mieScale) * dt * turbidity;
    const dz = ozoneDensity(h) * dt;
    for (let k = 0; k < 3; k++) tau[k] += A.rayleigh[k] * dr + A.mieExtinction * dm + A.ozone[k] * dz;
  }
  return tau;
}

function sunlightAtGround(elevationDeg, altitudeKm = 0, turbidity = 1) {
  return opticalDepthToSpace(altitudeKm, elevationDeg, 400, turbidity).map((t) => Math.exp(-t));
}

function redness(elevationDeg) {
  const [r, , b] = sunlightAtGround(elevationDeg);
  return r / Math.max(b, 1e-30);
}

const horizonDip = (altitudeKm) => Math.acos(ATMOSPHERE.planetRadius / (ATMOSPHERE.planetRadius + altitudeKm));

function visibleAirmass(elevationDeg) {
  return airmass(clamp(elevationDeg, -0.5, 90));
}
});
__def("src/physics/index.js", (__exp) => {
Object.defineProperties(__exp, Object.getOwnPropertyDescriptors({ get constants() { return constants; }, get spectrum() { return spectrum; }, get star() { return star; }, get nebula() { return nebula; }, get lens() { return lens; }, get comet() { return comet; }, get atmosphere() { return atmosphere; }, get prism() { return prism; } }));
const constants = __req("src/physics/constants.js");
const spectrum = __req("src/physics/spectrum.js");
const star = __req("src/physics/star.js");
const nebula = __req("src/physics/nebula.js");
const lens = __req("src/physics/lens.js");
const comet = __req("src/physics/comet.js");
const atmosphere = __req("src/physics/atmosphere.js");
const prism = __req("src/physics/prism.js");
});
__def("src/gl/noise.js", (__exp) => {
Object.defineProperties(__exp, Object.getOwnPropertyDescriptors({ get NOISE_SIZE() { return NOISE_SIZE; }, get bakeNoise() { return bakeNoise; } }));
const { HASH } = __req("src/gl/common.js");
const { pass, volume } = __req("src/gl/passes.js");

const NOISE_SIZE = 128;

const FRAG = `
in vec2 vNdc;
out vec4 o;
uniform float uSlice;
${HASH}
ivec3 wrapi(ivec3 p, int n) { return ((p % n) + n) % n; }
vec3 grad(ivec3 c, int n, int s) {
  vec3 h = hash3i(wrapi(c, n) + ivec3(s, s * 3, s * 7));
  float z = h.x * 2.0 - 1.0;
  float a = h.y * TAU;
  float r = sqrt(max(0.0, 1.0 - z * z));
  return vec3(r * cos(a), r * sin(a), z);
}
float perlin(vec3 p, int n, int s) {
  p *= float(n);
  ivec3 i = ivec3(floor(p));
  vec3 f = fract(p);
  vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float v[8];
  for (int k = 0; k < 8; k++) {
    ivec3 d = ivec3(k & 1, (k >> 1) & 1, (k >> 2) & 1);
    v[k] = dot(grad(i + d, n, s), f - vec3(d));
  }
  float a = mix(mix(v[0], v[1], u.x), mix(v[2], v[3], u.x), u.y);
  float b = mix(mix(v[4], v[5], u.x), mix(v[6], v[7], u.x), u.y);
  return mix(a, b, u.z);
}
float worley(vec3 p, int n, int s) {
  p *= float(n);
  ivec3 i = ivec3(floor(p));
  vec3 f = fract(p);
  float m = 9.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    ivec3 d = ivec3(x, y, z);
    vec3 q = vec3(d) + hash3i(wrapi(i + d, n) + ivec3(s * 11, s, s * 5)) - f;
    m = min(m, dot(q, q));
  }
  return 1.0 - clamp(sqrt(m), 0.0, 1.0);
}
float pfbm(vec3 p, int n, int s) {
  float a = 0.5, v = 0.0;
  for (int i = 0; i < 5; i++) { v += a * perlin(p, n, s + i); n *= 2; a *= 0.5; }
  return v;
}
float wfbm(vec3 p, int n, int s) {
  return worley(p, n, s) * 0.625 + worley(p, n * 2, s + 1) * 0.25 + worley(p, n * 4, s + 2) * 0.125;
}
void main() {
  vec3 p = vec3(vNdc * 0.5 + 0.5, uSlice);
  float a = pfbm(p, 4, 3);
  float b = pfbm(p, 4, 37);
  float w = wfbm(p, 4, 5);
  float w2 = wfbm(p, 8, 23);
  float pw = clamp((a * 1.6 + 0.5 - (1.0 - w)) / max(w, 1e-3), 0.0, 1.0);
  o = vec4(clamp(a * 1.35 + 0.5, 0.0, 1.0), pw, w2, clamp(b * 1.35 + 0.5, 0.0, 1.0));
}`;

function bakeNoise(screen) {
  const rt = volume(NOISE_SIZE, NOISE_SIZE, NOISE_SIZE, { repeat: true });
  const m = pass(FRAG, { uSlice: { value: 0 } });
  for (let i = 0; i < NOISE_SIZE; i++) {
    m.uniforms.uSlice.value = (i + 0.5) / NOISE_SIZE;
    screen.draw(m, rt, i);
  }
  m.dispose();
  const { renderer } = screen;
  const gl = renderer.getContext();
  renderer.setRenderTarget(null);
  renderer.state.bindTexture(gl.TEXTURE_3D, renderer.properties.get(rt.texture).__webglTexture);
  gl.generateMipmap(gl.TEXTURE_3D);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_NEAREST);
  renderer.state.unbindTexture();
  return rt.texture;
}
});
__def("src/gl/post.js", (__exp) => {
Object.defineProperties(__exp, Object.getOwnPropertyDescriptors({ get Post() { return Post; } }));
const { pass, target } = __req("src/gl/passes.js");

const T = globalThis.THREE;
const LEVELS = 7;

const DOWN = `
in vec2 vNdc;
out vec4 o;
uniform sampler2D uSrc;
uniform vec2 uTexel;
uniform float uFirst;
vec3 s(vec2 uv, vec2 d) { return min(texture(uSrc, uv + d * uTexel).rgb, vec3(4000.0)); }
float w(vec3 c) { return mix(1.0, 1.0 / (1.0 + max(c.r, max(c.g, c.b)) * 0.25), uFirst); }
void main() {
  vec2 uv = vNdc * 0.5 + 0.5;
  vec3 a = s(uv, vec2(-2, 2)), b = s(uv, vec2(0, 2)), c = s(uv, vec2(2, 2));
  vec3 d = s(uv, vec2(-2, 0)), e = s(uv, vec2(0)), f = s(uv, vec2(2, 0));
  vec3 g = s(uv, vec2(-2, -2)), h = s(uv, vec2(0, -2)), i = s(uv, vec2(2, -2));
  vec3 j = s(uv, vec2(-1, 1)), k = s(uv, vec2(1, 1)), l = s(uv, vec2(-1, -1)), m = s(uv, vec2(1, -1));
  vec3 g0 = (j + k + l + m) * 0.25, g1 = (a + b + d + e) * 0.25, g2 = (b + c + e + f) * 0.25, g3 = (d + e + g + h) * 0.25, g4 = (e + f + h + i) * 0.25;
  float w0 = 0.5 * w(g0), w1 = 0.125 * w(g1), w2 = 0.125 * w(g2), w3 = 0.125 * w(g3), w4 = 0.125 * w(g4);
  o = vec4((g0 * w0 + g1 * w1 + g2 * w2 + g3 * w3 + g4 * w4) / (w0 + w1 + w2 + w3 + w4), 1.0);
}`;

const UP = `
in vec2 vNdc;
out vec4 o;
uniform sampler2D uSrc;
uniform sampler2D uPrev;
uniform vec2 uTexel;
uniform float uWeight;
uniform float uPrevWeight;
void main() {
  vec2 uv = vNdc * 0.5 + 0.5;
  vec3 c = texture(uPrev, uv).rgb * 4.0;
  for (int i = 0; i < 8; i++) {
    float a = float(i) * 0.785398163;
    c += 2.0 * texture(uPrev, uv + vec2(cos(a), sin(a)) * uTexel).rgb;
    c += texture(uPrev, uv + vec2(cos(a + 0.3927), sin(a + 0.3927)) * 2.0 * uTexel).rgb;
  }
  c /= 28.0;
  o = vec4(texture(uSrc, uv).rgb * uWeight + c * uPrevWeight, 1.0);
}`;

const COMPOSITE = `
in vec2 vNdc;
out vec4 o;
uniform sampler2D uScene;
uniform sampler2D uBloom;
uniform sampler2D uVeil;
uniform float uExposure;
uniform float uTight;
uniform float uWide;
uniform float uVignette;
uniform float uGrain;
uniform float uFrame;
uniform float uFade;
uniform float uAspect;
uniform vec2 uSceneTexel;
uniform float uSharpUpscale;

const mat3 ACES_IN = mat3(0.59719, 0.07600, 0.02840, 0.35458, 0.90834, 0.13383, 0.04823, 0.01566, 0.83777);
const mat3 ACES_OUT = mat3(1.60475, -0.10208, -0.00327, -0.53108, 1.10813, -0.07276, -0.07367, -0.00605, 1.07602);
vec3 aces(vec3 c) {
  c = ACES_IN * c;
  c = (c * (c + 0.0245786) - 0.000090537) / (c * (0.983729 * c + 0.4329510) + 0.238081);
  return clamp(ACES_OUT * c, 0.0, 1.0);
}
vec3 oetf(vec3 c) { return mix(12.92 * c, 1.055 * pow(max(c, vec3(1e-6)), vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
uvec3 pcg(uvec3 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return v;
}
vec3 bicubic(vec2 uv) {
  vec2 res = 1.0 / uSceneTexel;
  vec2 p = uv * res - 0.5;
  vec2 f = fract(p);
  vec2 i = floor(p);
  vec2 w0 = f * (-0.5 + f * (1.0 - 0.5 * f));
  vec2 w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
  vec2 w2 = f * (0.5 + f * (2.0 - 1.5 * f));
  vec2 w3 = f * f * (-0.5 + 0.5 * f);
  vec2 w12 = w1 + w2;
  vec2 t0 = (i - 0.5) * uSceneTexel;
  vec2 t3 = (i + 2.5) * uSceneTexel;
  vec2 t12 = (i + 0.5 + w2 / w12) * uSceneTexel;
  vec3 c = texture(uScene, vec2(t12.x, t0.y)).rgb * w12.x * w0.y
    + texture(uScene, vec2(t0.x, t12.y)).rgb * w0.x * w12.y
    + texture(uScene, vec2(t12.x, t12.y)).rgb * w12.x * w12.y
    + texture(uScene, vec2(t3.x, t12.y)).rgb * w3.x * w12.y
    + texture(uScene, vec2(t12.x, t3.y)).rgb * w12.x * w3.y;
  float w = w12.x * w0.y + w0.x * w12.y + w12.x * w12.y + w3.x * w12.y + w12.x * w3.y;
  return max(c / w, vec3(0.0));
}
void main() {
  vec2 uv = vNdc * 0.5 + 0.5;
  vec3 c = uSharpUpscale > 0.5 ? bicubic(uv) : texture(uScene, uv).rgb;
  vec3 tight = texture(uBloom, uv).rgb;
  vec3 veil = texture(uVeil, uv).rgb;
  c = mix(c, tight, uTight) + veil * uWide;
  vec2 q = vNdc * vec2(1.0, 1.0 / uAspect * 1.6);
  float r2 = dot(q, q);
  c *= mix(1.0, 1.0 / ((1.0 + 0.32 * r2) * (1.0 + 0.32 * r2)), uVignette);
  c = aces(c * uExposure) * uFade;
  vec3 d = oetf(c);
  uvec3 h = pcg(uvec3(uvec2(gl_FragCoord.xy), uint(uFrame)));
  vec3 u1 = vec3(h) / 4294967295.0;
  uvec3 h2 = pcg(h + 77u);
  vec3 u2 = vec3(h2) / 4294967295.0;
  vec3 tri = u1 + u2 - 1.0;
  float lum = dot(d, vec3(0.299, 0.587, 0.114));
  float grain = tri.x * uGrain * (0.35 + 0.65 * smoothstep(0.0, 0.25, lum)) * (1.0 - 0.6 * lum);
  o = vec4(d + (tri + grain) / 255.0, 1.0);
}`;

const ACCUM = `
in vec2 vNdc;
out vec4 o;
uniform sampler2D uPrev;
uniform sampler2D uCur;
uniform float uMix;
uniform float uSoft;
float lum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec3 fold(vec3 c) { return c / (1.0 + uSoft * lum(c)); }
vec3 unfold(vec3 c) { return c / max(1e-3, 1.0 - uSoft * lum(c)); }
void main() {
  vec2 uv = vNdc * 0.5 + 0.5;
  vec3 c = max(texture(uCur, uv).rgb, vec3(0.0));
  if (any(isnan(c)) || any(isinf(c))) c = vec3(0.0);
  c = min(c, vec3(6000.0));
  o = vec4(uMix >= 1.0 ? c : unfold(mix(fold(texture(uPrev, uv).rgb), fold(c), uMix)), 1.0);
}`;

const RESOLVE = `
in vec2 vNdc;
out vec4 o;
uniform sampler2D uPrev;
uniform sampler2D uCur;
uniform vec2 uTexel;
uniform mat3 uToPrev;
uniform vec2 uTan;
uniform vec2 uPrevTan;
uniform float uKeep;
float lum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
vec3 fold(vec3 c) { return c / (1.0 + lum(c)); }
vec3 unfold(vec3 c) { return c / max(1e-3, 1.0 - lum(c)); }
vec3 cur(vec2 uv) {
  vec3 c = clamp(texture(uCur, uv).rgb, 0.0, 6000.0);
  if (any(isnan(c))) c = vec3(0.0);
  return fold(c);
}
void main() {
  vec2 uv = vNdc * 0.5 + 0.5;
  vec3 c = cur(uv);
  vec3 q = uToPrev * vec3(vNdc * uTan, 1.0);
  vec2 was = q.xy / (q.z * uPrevTan);
  if (uKeep <= 0.0 || q.z <= 0.0 || max(abs(was.x), abs(was.y)) > 1.0) { o = vec4(unfold(c), 1.0); return; }
  vec3 m = c, m2 = c * c;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) {
    if (x == 0 && y == 0) continue;
    vec3 n = cur(uv + vec2(x, y) * uTexel);
    m += n; m2 += n * n;
  }
  m /= 9.0; m2 /= 9.0;
  vec3 dev = sqrt(max(m2 - m * m, vec3(0.0))) * 1.5 + 0.002;
  vec3 h = clamp(fold(texture(uPrev, was * 0.5 + 0.5).rgb), m - dev, m + dev);
  o = vec4(unfold(mix(c, h, uKeep)), 1.0);
}`;

class Post {
  constructor(screen) {
    this.screen = screen;
    this.down = pass(DOWN, { uSrc: { value: null }, uTexel: { value: new T.Vector2() }, uFirst: { value: 0 } });
    this.up = pass(UP, { uSrc: { value: null }, uPrev: { value: null }, uTexel: { value: new T.Vector2() }, uWeight: { value: 1 }, uPrevWeight: { value: 1 } });
    this.accumulate = pass(ACCUM, { uPrev: { value: null }, uCur: { value: null }, uMix: { value: 1 }, uSoft: { value: 0 } });
    this.blend = pass(RESOLVE, {
      uPrev: { value: null }, uCur: { value: null }, uTexel: { value: new T.Vector2() }, uToPrev: { value: new T.Matrix3() },
      uTan: { value: new T.Vector2() }, uPrevTan: { value: new T.Vector2() }, uKeep: { value: 0 },
    });
    this.composite = pass(COMPOSITE, {
      uScene: { value: null }, uBloom: { value: null }, uVeil: { value: null }, uExposure: { value: 1 }, uTight: { value: 0.1 }, uWide: { value: 0.03 },
      uVignette: { value: 1 }, uGrain: { value: 1.2 }, uFrame: { value: 0 }, uFade: { value: 1 }, uAspect: { value: 1 }, uSceneTexel: { value: new T.Vector2() }, uSharpUpscale: { value: 0 },
    });
  }

  resize(w, h) {
    this.accum?.forEach((t) => t.dispose());
    this.mips?.forEach((t) => t.dispose());
    this.ups?.forEach((t) => t.dispose());
    this.accum = [target(w, h, { type: T.FloatType }), target(w, h, { type: T.FloatType })];
    this.mips = [];
    this.ups = [];
    let mw = w;
    let mh = h;
    for (let i = 0; i < LEVELS; i++) {
      mw = Math.max(2, mw >> 1);
      mh = Math.max(2, mh >> 1);
      this.mips.push(target(mw, mh));
      this.ups.push(target(mw, mh));
    }
    this.w = w;
    this.h = h;
  }

  add(source, n, soft = 0) {
    const u = this.accumulate.uniforms;
    u.uPrev.value = this.accum[0].texture;
    u.uCur.value = source.texture;
    u.uMix.value = 1 / n;
    u.uSoft.value = soft;
    this.screen.draw(this.accumulate, this.accum[1]);
    this.accum.reverse();
  }

  resolve(source, view, last, keep) {
    const u = this.blend.uniforms;
    u.uPrev.value = this.accum[0].texture;
    u.uCur.value = source.texture;
    u.uTexel.value.set(1 / this.w, 1 / this.h);
    u.uKeep.value = last ? keep : 0;
    if (last) {
      const d = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
      u.uToPrev.value.set(
        d(last.R, view.R), d(last.R, view.U), d(last.R, view.F),
        d(last.U, view.R), d(last.U, view.U), d(last.U, view.F),
        d(last.F, view.R), d(last.F, view.U), d(last.F, view.F),
      );
      u.uTan.value.fromArray(view.tan);
      u.uPrevTan.value.fromArray(last.tan);
    }
    this.screen.draw(this.blend, this.accum[1]);
    this.accum.reverse();
  }

  bloom() {
    const d = this.down.uniforms;
    let src = this.accum[0];
    this.mips.forEach((m, i) => {
      d.uSrc.value = src.texture;
      d.uTexel.value.set(1 / src.width, 1 / src.height);
      d.uFirst.value = i === 0 ? 1 : 0;
      this.screen.draw(this.down, m);
      src = m;
    });
    const u = this.up.uniforms;
    const chain = (from, to, weights) => {
      let prev = this.mips[from];
      for (let i = from - 1; i >= to; i--) {
        u.uSrc.value = this.mips[i].texture;
        u.uPrev.value = prev.texture;
        u.uTexel.value.set(1 / prev.width, 1 / prev.height);
        u.uWeight.value = weights(i);
        u.uPrevWeight.value = 1 - weights(i);
        this.screen.draw(this.up, this.ups[i]);
        prev = this.ups[i];
      }
      return prev.texture;
    };
    const veil = chain(6, 3, () => 0.4);
    const tight = chain(2, 0, () => 0.55);
    return { tight, veil };
  }

  finish(target, look) {
    const { tight, veil } = this.bloom();
    const u = this.composite.uniforms;
    u.uScene.value = this.accum[0].texture;
    u.uBloom.value = tight;
    u.uVeil.value = veil;
    u.uExposure.value = look.exposure;
    u.uTight.value = look.tight;
    u.uWide.value = look.veil;
    u.uVignette.value = look.vignette;
    u.uGrain.value = look.grain;
    u.uFrame.value = look.frame;
    u.uFade.value = look.fade;
    u.uAspect.value = look.aspect;
    u.uSceneTexel.value.set(1 / this.w, 1 / this.h);
    u.uSharpUpscale.value = look.upscale ? 1 : 0;
    this.screen.draw(this.composite, target);
  }
}
});
__def("src/gl/thread.js", (__exp) => {
Object.defineProperties(__exp, Object.getOwnPropertyDescriptors({ get Thread() { return Thread; }, get Spark() { return Spark; }, get IceGrain() { return IceGrain; } }));
const { HEAD } = __req("src/gl/common.js");

const T = globalThis.THREE;
const MAX = 128;

const VERT = `
precision highp float;
in vec3 position;
in vec3 aNext;
in vec3 aPrev;
in vec2 aSide;
in float aGlow;
uniform mat4 uViewProj;
uniform vec2 uPxNdc;
uniform float uWidth;
uniform vec2 uJit;
out float vSide;
out float vGlow;
void main() {
  vec4 c = uViewProj * vec4(position, 1.0);
  vec4 n = uViewProj * vec4(aNext, 1.0);
  vec4 p = uViewProj * vec4(aPrev, 1.0);
  float near = 0.02;
  vec2 a = p.xy / max(p.w, near);
  vec2 b = n.xy / max(n.w, near);
  vec2 dir = (b - a) / uPxNdc;
  float l = length(dir);
  dir = l > 1e-5 ? dir / l : vec2(1.0, 0.0);
  vec2 nrm = vec2(-dir.y, dir.x);
  float px = uWidth / max(c.w, near) / uPxNdc.y;
  float w = clamp(px, 1.1, 26.0);
  float dim = min(1.0, px / 1.1);
  c.xy += (nrm * aSide.x * w * 3.2 * uPxNdc - uJit) * c.w;
  gl_Position = c;
  vSide = aSide.x * 3.2;
  vGlow = c.w > near ? aGlow * mix(0.55, 1.0, dim) : 0.0;
}`;

const FRAG = `
in float vSide;
in float vGlow;
out vec4 o;
uniform vec3 uColor;
void main() {
  float g = exp(-vSide * vSide * 1.6) + 0.06 * exp(-abs(vSide) * 1.1);
  o = vec4(uColor * vGlow * g, 1.0);
}`;

class Thread {
  constructor(shared) {
    const g = new T.BufferGeometry();
    this.attr = {};
    for (const [name, size] of [['position', 3], ['aNext', 3], ['aPrev', 3], ['aSide', 2], ['aGlow', 1]]) {
      const a = new T.BufferAttribute(new Float32Array(MAX * 2 * size), size);
      a.setUsage(T.DynamicDrawUsage);
      g.setAttribute(name, a);
      this.attr[name] = a;
    }
    const idx = [];
    for (let i = 0; i < MAX - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
    g.setIndex(idx);
    this.uniforms = {
      uViewProj: { value: new T.Matrix4() }, uPxNdc: { value: new T.Vector2() }, uWidth: { value: 0.01 }, uJit: shared.uJit, uColor: { value: new T.Vector3(1, 1, 1) },
    };
    const m = new T.RawShaderMaterial({
      glslVersion: T.GLSL3, vertexShader: VERT, fragmentShader: HEAD + FRAG, uniforms: this.uniforms, depthTest: false, depthWrite: false, side: T.DoubleSide,
      blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
    });
    this.mesh = new T.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.scene = new T.Scene();
    this.scene.add(this.mesh);
    this.geometry = g;
  }

  update(s, viewProj, pxNdc) {
    const n = Math.min(MAX, s.points.length);
    const { position, aNext, aPrev, aSide, aGlow } = this.attr;
    for (let i = 0; i < n; i++) {
      const p = s.points[i];
      const q = s.points[Math.min(n - 1, i + 1)];
      const r = s.points[Math.max(0, i - 1)];
      for (let k = 0; k < 2; k++) {
        const v = i * 2 + k;
        position.setXYZ(v, p[0], p[1], p[2]);
        aNext.setXYZ(v, q[0], q[1], q[2]);
        aPrev.setXYZ(v, r[0], r[1], r[2]);
        aSide.setXY(v, k ? 1 : -1, 0);
        aGlow.setX(v, p[3]);
      }
    }
    for (const a of Object.values(this.attr)) a.needsUpdate = true;
    this.geometry.setDrawRange(0, (n - 1) * 6);
    this.uniforms.uViewProj.value.copy(viewProj);
    this.uniforms.uPxNdc.value.set(...pxNdc);
    this.uniforms.uWidth.value = s.width;
    this.uniforms.uColor.value.fromArray(s.color);
  }
}

const SPARK_VERT = `
precision highp float;
in vec3 position;
uniform mat4 uViewProj;
uniform vec3 uHead;
uniform vec2 uJit;
uniform float uSize;
void main() {
  vec4 c = uViewProj * vec4(uHead, 1.0);
  c.xy -= uJit * c.w;
  gl_Position = c.w > 0.0 ? c : vec4(9.0, 9.0, 9.0, 1.0);
  gl_PointSize = uSize;
}`;

const SPARK_FRAG = `
out vec4 o;
uniform vec3 uColor;
uniform float uPower;
uniform float uBurst;
uniform float uSize;
uniform float uK;
uniform float uPure;
void main() {
  vec2 q = (gl_PointCoord - 0.5) * uSize / uK;
  float r = length(q);
  vec2 a = abs(q);
  float core = 11.0 * exp(-r * r / 9.0) + 0.60 * exp(-r / 6.5) + 0.080 * exp(-r / 24.0);
  float ray = exp(-a.x / 26.0) * exp(-a.y / 0.8) + exp(-a.y / 26.0) * exp(-a.x / 0.8);
  float bloom = 6.0 * exp(-r * r / 60.0) + 0.75 * exp(-r / 26.0) + 0.9 * ray;
  float rim = smoothstep(uSize / uK * 0.5, uSize / uK * 0.32, r);
  vec3 cool = mix(uColor, vec3(0.80, 0.90, 1.12), 0.35 * (1.0 - uPure));
  o = vec4((mix(cool, vec3(1.0), exp(-r / 5.0) * (1.0 - 0.85 * uPure)) * (core + 0.35 * ray) * uPower + uColor * bloom * uBurst) * rim, 1.0);
}`;

class Spark {
  constructor(shared) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(3), 3));
    this.uniforms = {
      uViewProj: { value: new T.Matrix4() }, uHead: { value: new T.Vector3() }, uJit: shared.uJit, uSize: { value: 200 }, uK: { value: 1 },
      uColor: { value: new T.Vector3(1, 1, 1) }, uPower: { value: 1 }, uBurst: { value: 0 }, uPure: { value: 0 },
    };
    const m = new T.RawShaderMaterial({
      glslVersion: T.GLSL3, vertexShader: SPARK_VERT, fragmentShader: HEAD + SPARK_FRAG, uniforms: this.uniforms, depthTest: false, depthWrite: false,
      blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
    });
    const points = new T.Points(g, m);
    points.frustumCulled = false;
    this.scene = new T.Scene();
    this.scene.add(points);
  }

  update(s, viewProj, height) {
    const u = this.uniforms;
    u.uViewProj.value.copy(viewProj);
    u.uHead.value.set(s.head[0], s.head[1], s.head[2]);
    u.uK.value = height / 804;
    u.uSize.value = Math.min(500, 230 * u.uK.value);
    u.uColor.value.fromArray(s.color);
    u.uPower.value = s.power;
    u.uBurst.value = s.burst;
    u.uPure.value = s.pure ?? 0;
  }
}

const GRAIN_FRAG = `
out vec4 o;
uniform float uSize;
uniform float uTurn;
uniform float uLit;
uniform float uPower;
void main() {
  vec2 q = (gl_PointCoord - 0.5) * 2.0;
  q.y = -q.y;
  float tilt = 0.62 + 0.30 * sin(uTurn * 0.7);
  float c = cos(uTurn * 0.35), s = sin(uTurn * 0.35);
  q = mat2(c, -s, s, c) * q;
  q.y /= tilt;
  float a = atan(q.y, q.x), r = length(q);
  float side = PI / 3.0;
  float k = floor(a / side);
  float mid = (k + 0.5) * side;
  float edge = r * cos(a - mid) / cos(side * 0.5);
  float aa = 3.0 / uSize;
  float inside = 1.0 - smoothstep(0.62 - aa, 0.62 + aa, edge);
  float inner = 1.0 - smoothstep(0.34 - aa, 0.34 + aa, edge);
  float facet = 0.30 + 0.70 * pow(0.5 + 0.5 * cos(mid - 2.1 + uTurn * 0.22), 3.0);
  float rim = smoothstep(0.62 - 3.5 * aa, 0.62 - aa, edge) * inside;
  float spoke = exp(-abs(r * sin(a - k * side)) * uSize * 0.22) * inside * (1.0 - inner);
  vec3 ice = mix(vec3(0.46, 0.66, 0.86) * facet, vec3(0.62, 0.80, 0.95) * 0.42, inner);
  vec3 col = ice * inside + vec3(1.0, 0.97, 0.92) * (rim * 0.7 + spoke * 0.35);
  col += vec3(1.0, 0.96, 0.88) * exp(-r * r * 5.0) * uLit * 0.55;
  float cover = inside * 0.86 * uPower;
  o = vec4(col * (0.22 + uLit) * uPower, 1.0 - cover);
}`;

class IceGrain {
  constructor(shared) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(3), 3));
    this.uniforms = {
      uViewProj: { value: new T.Matrix4() }, uHead: { value: new T.Vector3() }, uJit: shared.uJit, uSize: { value: 40 }, uTurn: { value: 0 }, uLit: { value: 0 }, uPower: { value: 1 },
    };
    const m = new T.RawShaderMaterial({
      glslVersion: T.GLSL3, vertexShader: SPARK_VERT, fragmentShader: HEAD + GRAIN_FRAG, uniforms: this.uniforms, depthTest: false, depthWrite: false,
      blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.SrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
    });
    const points = new T.Points(g, m);
    points.frustumCulled = false;
    this.scene = new T.Scene();
    this.scene.add(points);
  }

  update(s, viewProj, height) {
    const u = this.uniforms;
    u.uViewProj.value.copy(viewProj);
    u.uHead.value.set(s.at[0], s.at[1], s.at[2]);
    u.uSize.value = (s.size * 2 * height) / 804;
    u.uTurn.value = s.turn;
    u.uLit.value = s.lit;
    u.uPower.value = s.power;
  }
}
});
__def("src/worlds/nebula.js", (__exp) => {
Object.defineProperties(__exp, Object.getOwnPropertyDescriptors({ get NEBULA_BOX() { return NEBULA_BOX; }, get NebulaWorld() { return NebulaWorld; } }));
const { CAMERA, HASH, NOISE } = __req("src/gl/common.js");
const { pass, volume } = __req("src/gl/passes.js");
const { extinctionRgb } = __req("src/physics/nebula.js");
const { mulberry32 } = __req("src/physics/constants.js");
const { blackbodyRgb } = __req("src/physics/spectrum.js");

const T = globalThis.THREE;
const NEBULA_BOX = 1.7;
const N = 176;

const SHAPE = `
in vec2 vNdc;
out vec4 o;
uniform float uSlice;
uniform mat3 uBasis;
${NOISE}
const float B = ${NEBULA_BOX.toFixed(2)};
float pillar(vec3 p, vec3 dir, float tip, float girth, float bend, float seed, out float along) {
  vec3 side = normalize(cross(dir, vec3(0.31, 0.77, 0.55)));
  vec3 other = cross(dir, side);
  float r = dot(p, dir);
  along = r;
  vec4 w = n3(p * 0.55 + seed);
  vec3 q = p - side * bend * (r - tip) * (r - tip) - (vec3(w.r, w.a, w.g) - 0.5) * 0.10;
  float d = length(q - dir * dot(q, dir));
  float wide = girth * (0.55 + 2.1 * smoothstep(tip, 1.5, r)) + 0.03 * smoothstep(tip + 0.05, tip + 0.6, r);
  float knob = length(q - dir * (tip + girth * 0.55)) - girth * 0.85;
  float body = max(d - wide, tip + girth * 0.4 - dot(q, dir));
  float f = min(body, knob);
  f += (n3(p * 1.9 + seed * 1.7).r - 0.5) * 0.11 + (n3(p * 4.7 + seed).a - 0.5) * 0.05;
  return f;
}
void main() {
  vec3 p = (vec3(vNdc * 0.5 + 0.5, uSlice) * 2.0 - 1.0) * B;
  vec3 v = p * uBasis;
  float r = length(p);
  vec3 dir = p / max(r, 1e-4);
  vec4 w = n3(p * 0.31 + 0.13);
  vec3 warp = vec3(w.r, w.a, w.g) - 0.5;
  float lump = n3(dir * 0.42 + 0.41).r;
  float lump2 = n3(dir * 0.95 + 0.77).a;
  float open = smoothstep(0.45, 0.93, dot(dir, uBasis * normalize(vec3(0.10, 0.16, -1.0))));
  float rc = 0.56 + 0.62 * (lump - 0.5) + 0.34 * (lump2 - 0.5) + 0.50 * open;
  float s = r - rc;
  float fil = n3(p * 0.62 + warp * 0.55).r;
  float fil2 = n3(p * 1.55 + warp * 0.9 + 0.3).a;
  float wall = smoothstep(-0.08, 0.07, s) * exp(-max(s, 0.0) / 0.26);
  float cloud = smoothstep(0.36, 0.70, fil * 0.62 + fil2 * 0.38);
  float gas = wall * (0.10 + 1.55 * cloud) * (1.0 - 0.80 * open);
  float cavity = 1.0 - smoothstep(-0.22, 0.02, s);
  gas += cavity * 0.13 * smoothstep(0.05, 0.40, r) * (0.35 + 1.3 * cloud);
  float veil = smoothstep(0.02, 0.30, s) * exp(-max(s - 0.12, 0.0) / 0.42) * smoothstep(0.47, 0.64, n3(p * 0.42 + warp * 0.9 + 0.6).r + 0.12 * (fil2 - 0.5));
  float dust = veil * 1.15 * (1.0 - 0.9 * open) + wall * smoothstep(0.03, 0.2, s) * smoothstep(0.50, 0.72, fil2 * 0.6 + fil * 0.4) * 0.9 * (1.0 - 0.9 * open);

  float a1, a2, a3, a4, a5, a6;
  float f1 = pillar(p, uBasis * normalize(vec3(-0.50, -0.70, -0.22)), 0.25, 0.082, 0.16, 0.11, a1);
  float f2 = pillar(p, uBasis * normalize(vec3(-0.06, -0.93, 0.30)), 0.36, 0.068, -0.14, 0.43, a2);
  float f3 = pillar(p, uBasis * normalize(vec3(0.80, -0.50, -0.05)), 0.34, 0.085, 0.20, 0.71, a3);
  float f4 = pillar(p, uBasis * normalize(vec3(0.78, 0.50, 0.40)), 0.46, 0.066, -0.2, 0.27, a4);
  float f5 = pillar(p, uBasis * normalize(vec3(-0.90, 0.34, 0.10)), 0.42, 0.078, 0.16, 0.93, a5);
  float f6 = pillar(p, uBasis * normalize(vec3(0.30, -0.50, 0.80)), 0.44, 0.070, 0.10, 0.59, a6);
  float f = min(min(min(f1, f2), min(f3, f4)), min(f5, f6));
  float solid = smoothstep(0.028, -0.030, f);
  float skin = smoothstep(0.055, 0.0, f) * (1.0 - solid * 0.5);
  float evap = smoothstep(0.17, 0.0, f) * 0.22;
  dust = max(dust, solid * 13.0);
  gas = gas * (1.0 - solid * 0.9) + skin * 2.1 + evap;
  float lobe = smoothstep(0.34, 0.66, n3(dir * 0.17 + 0.37).r * 0.65 + n3(dir * 0.44 + 0.11).a * 0.35);
  float outer = mix(0.92, 1.62, lobe) + (n3(dir * 0.9 + 0.19).r - 0.5) * 0.5;
  float ragged = r + (fil - 0.5) * 0.9 + (fil2 - 0.5) * 0.7;
  float edge = smoothstep(B, B * 0.86, r) * smoothstep(outer, outer * 0.52, ragged);
  o = vec4(gas * edge, dust * edge, 1.0, solid * edge);
}`;

const LIGHT = `
in vec2 vNdc;
out vec4 o;
uniform float uSlice;
uniform sampler3D uShape;
const float B = ${NEBULA_BOX.toFixed(2)};
void main() {
  vec3 uvw = vec3(vNdc * 0.5 + 0.5, uSlice);
  vec3 p = (uvw * 2.0 - 1.0) * B;
  vec4 s = texture(uShape, uvw);
  float r = length(p);
  const int K = 72;
  float tau = 0.0;
  for (int i = 0; i < K; i++) {
    vec3 q = p * (float(i) + 0.5) / float(K);
    vec4 m = texture(uShape, q / B * 0.5 + 0.5);
    tau += (m.g * 1.15 + m.r * 0.32) * r / float(K);
  }
  o = vec4(s.r, s.g, exp(-tau * 1.6), exp(-tau * 0.45));
}`;

const MARCH = `
${CAMERA}
${HASH}
${NOISE}
out vec4 o;
uniform sampler3D uVol;
uniform vec3 uCam;
uniform float uSteps;
uniform float uFront;
uniform vec3 uKappa;
uniform float uG;
uniform float uDust;
uniform float uGain;
uniform vec4 uStar;
uniform float uHard;
const float B = ${NEBULA_BOX.toFixed(2)};
const vec3 HA = vec3(1.0, 0.155, 0.060);
const vec3 S2 = vec3(0.95, 0.34, 0.10);
const vec3 O3 = vec3(0.012, 0.60, 0.68);
const vec3 HB = vec3(0.12, 0.34, 0.95);
void main() {
  vec3 rd = rayDir();
  vec3 ro = uCam;
  vec3 inv = 1.0 / rd;
  vec3 a = (-B - ro) * inv, b = (B - ro) * inv;
  vec3 mn = min(a, b), mx = max(a, b);
  float t0 = max(max(mn.x, mn.y), max(mn.z, 0.0));
  float t1 = min(mx.x, min(mx.y, mx.z));
  vec3 col = vec3(0.0);
  vec3 tau = vec3(0.0);
  vec3 starT = vec3(1.0);
  float ts = max(0.0, -dot(ro, rd));
  bool passed = ts < t0;
  if (t1 > t0) {
    int steps = int(uSteps);
    float len = t1 - t0;
    float base = len / float(steps);
    float dn = dither();
    float t = t0 + base * dn * 0.7;
    for (int i = 0; i < steps * 2; i++) {
      if (t > t1) break;
      vec3 p = ro + rd * t;
      vec3 uvw = p / B * 0.5 + 0.5;
      vec4 v = texture(uVol, uvw);
      float busy = v.r + v.g;
      float dt = base * (busy > 0.05 ? 0.62 : 1.5);
      if (busy > 0.004) {
        vec4 w1 = n3(p * 0.95 + vec3(0.0, uTime * 0.0010, 0.0));
        vec3 wq = w1.xyz - 0.5;
        vec4 d1 = n3(p * 2.1 + wq * 0.75);
        vec4 d2 = n3(p * 6.4 + wq * 1.9 + d1.xyz * 0.35);
        float sheet = clamp(1.0 - abs(d1.r - 0.5 + (d2.a - 0.5) * 0.22) * 8.0, 0.0, 1.0);
        float vein = clamp(1.0 - abs(d2.r - 0.5 + (d1.a - 0.5) * 0.35) * 6.0, 0.0, 1.0);
        float det = d1.a * 0.6 + d2.a * 0.4;
        float gas = v.r * (0.16 + 1.9 * sheet * sheet + 0.75 * vein * vein * vein + 0.55 * smoothstep(0.45, 0.75, det));
        float dust = max(0.0, v.g * (0.55 + 0.9 * smoothstep(0.35, 0.65, det)) - 0.22 * (1.0 - sheet)) * uDust;
        float r2 = dot(p, p);
        float r = sqrt(r2);
        float front = 1.0 - smoothstep(uFront - 0.10, uFront, r);
        float flash = 1.0 + 2.2 * exp(-pow((uFront - r - 0.06) / 0.09, 2.0));
        float flux = 0.115 / (r2 + 0.045);
        float ex = v.b * front * flash * flux;
        float dense = smoothstep(0.55, 1.7, v.r);
        float o3 = smoothstep(0.92 * uHard, 0.40 * uHard, r + 0.35 * dense) ;
        float g2 = gas * sqrt(gas);
        vec3 em = HA * g2 * ex * 1.65 * (1.0 - 0.80 * o3);
        em += S2 * g2 * front * flux * smoothstep(0.80, 0.22, v.b) * smoothstep(0.03, 0.30, v.b) * 1.9;
        em += (O3 + HB * 0.12) * (g2 * 0.95 + 0.055 * v.r) * ex * o3 * 1.55;
        float mu = dot(rd, p) / max(r, 1e-4);
        vec3 sc = vec3(0.42, 0.62, 1.0) * dust * v.b * front * flux * hg(-mu, uG) * 1.9;
        vec3 amb = vec3(0.10, 0.030, 0.018) * dust * 0.035 * front;
        vec3 sig = uKappa * (dust * 5.6 + gas * 0.16);
        vec3 src = em * 3.3 + sc + amb;
        vec3 T0 = exp(-tau);
        vec3 dT = 1.0 - exp(-sig * dt);
        col += T0 * src * dT / max(sig, vec3(1e-3));
        tau += sig * dt;
      }
      t += dt;
      if (!passed && t > ts) { passed = true; starT = exp(-tau); }
      if (tau.r > 6.5) break;
    }
    if (!passed) starT = exp(-tau);
  }
  if (uStar.w > 0.0) {
    vec3 c = normalize(-ro);
    float th = length(rd - c * dot(rd, c));
    if (dot(rd, c) > 0.0) {
      float w = max(uStar.x, uPix * 0.95);
      float core = exp(-th * th / (w * w));
      vec2 q = vec2(dot(rd, uR) - dot(c, uR), dot(rd, uU) - dot(c, uU));
      float halo = 0.0022 / (1.0 + pow(th / 0.010, 2.0));
      float sp = glare(q, 0.034);
      col += vec3(0.62, 0.78, 1.28) * starT * uStar.w * (core + halo + sp * 0.012);
    }
  }
  o = vec4(col * uGain, dot(exp(-tau), vec3(0.2126, 0.7152, 0.0722)));
}`;

const STAR_VERT = `
precision highp sampler3D;
in vec3 position;
in vec4 aColor;
out vec4 vCol;
uniform mat4 uViewProj;
uniform vec3 uCam;
uniform vec3 uKappa;
uniform sampler3D uVol;
uniform float uPxScale;
uniform float uDust;
uniform vec2 uJit;
uniform float uGain;
const float B = ${NEBULA_BOX.toFixed(2)};
void main() {
  vec3 d = position - uCam;
  float len = length(d);
  float tau = 0.0;
  const int K = 40;
  float reach = min(len, 5.0);
  for (int i = 0; i < K; i++) {
    vec3 p = uCam + d / len * reach * (float(i) + 0.5) / float(K);
    vec3 q = p / B;
    if (max(abs(q.x), max(abs(q.y), abs(q.z))) < 1.0) {
      vec4 v = texture(uVol, q * 0.5 + 0.5);
      tau += (v.g * 0.75 * uDust * 5.2 + v.r * 0.35) * reach / float(K);
    }
  }
  vec4 clip = uViewProj * vec4(d, 1.0);
  clip.xy -= uJit * clip.w;
  gl_Position = clip;
  float size = 3.2 + 3.2 * clamp(aColor.a * 0.25, 0.0, 1.0);
  gl_PointSize = size * uPxScale;
  vCol = vec4(aColor.rgb * exp(-tau * uKappa) * aColor.a * uGain, size);
}`;

const STAR_FRAG = `
in vec4 vCol;
out vec4 o;
void main() {
  vec2 q = (gl_PointCoord * 2.0 - 1.0) * vCol.a * 0.5;
  float g = exp(-dot(q, q) * 1.35) - 0.02;
  if (g <= 0.0) discard;
  o = vec4(vCol.rgb * g, 1.0);
}`;

class NebulaWorld {
  constructor(shared, screen, noise, basis) {
    const b = { value: basis };
    const shape = volume(N, N, N);
    const lit = volume(N, N, N);
    const m1 = pass(SHAPE, { uSlice: { value: 0 }, uNoise: { value: noise }, uBasis: b });
    const m2 = pass(LIGHT, { uSlice: { value: 0 }, uShape: { value: shape.texture } });
    for (let i = 0; i < N; i++) {
      m1.uniforms.uSlice.value = (i + 0.5) / N;
      screen.draw(m1, shape, i);
    }
    for (let i = 0; i < N; i++) {
      m2.uniforms.uSlice.value = (i + 0.5) / N;
      screen.draw(m2, lit, i);
    }
    shape.dispose();
    m1.dispose();
    m2.dispose();
    this.volume = lit;
    const kappa = { value: new T.Vector3(...extinctionRgb(3.1)) };
    this.uniforms = {
      ...shared, uVol: { value: lit.texture }, uCam: { value: new T.Vector3() }, uSteps: { value: 72 }, uFront: { value: 9 }, uKappa: kappa,
      uG: { value: 0.6 }, uDust: { value: 1 }, uGain: { value: 1 }, uStar: { value: new T.Vector4() },
      uHard: { value: 1 },
    };
    this.material = pass(MARCH, this.uniforms, { blend: 'over' });
    this.probeMaterial = pass(MARCH, this.uniforms);

    const rng = mulberry32(4242);
    const count = 1500;
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 4);
    for (let i = 0; i < count; i++) {
      const cluster = i < 260;
      const r = cluster ? 0.12 + 0.5 * rng() ** 1.5 : 0.5 + 3.6 * rng() ** 0.7;
      const z = 2 * rng() - 1;
      const f = 2 * Math.PI * rng();
      const q = Math.sqrt(1 - z * z);
      pos.set([r * q * Math.cos(f), r * z * 0.8, r * q * Math.sin(f)], i * 3);
      const mag = Math.min(9, 0.16 * (1 - rng() * 0.985) ** -0.95);
      const temp = cluster ? 9000 + 20000 * rng() : 3200 + 14000 * rng() ** 2;
      col.set([...blackbodyRgb(temp), mag], i * 4);
    }
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pos, 3));
    g.setAttribute('aColor', new T.BufferAttribute(col, 4));
    this.starUniforms = {
      uViewProj: { value: new T.Matrix4() }, uCam: this.uniforms.uCam, uKappa: kappa, uVol: this.uniforms.uVol,
      uPxScale: { value: 1 }, uDust: this.uniforms.uDust, uJit: shared.uJit, uGain: { value: 1 },
    };
    const sm = pass(STAR_FRAG, this.starUniforms, { blend: 'add', vertex: STAR_VERT });
    this.points = new T.Points(g, sm);
    this.points.frustumCulled = false;
    this.scene = new T.Scene();
    this.scene.add(this.points);
  }

  update(s, quality) {
    const u = this.uniforms;
    u.uCam.value.fromArray(s.cam);
    u.uSteps.value = quality.nebula;
    u.uFront.value = s.front;
    u.uG.value = s.g;
    u.uDust.value = s.dust;
    u.uGain.value = s.gain;
    u.uHard.value = s.hardness;
    u.uStar.value.set(s.star.ang, 0, 0, s.star.power);
    u.uKappa.value.set(...extinctionRgb(s.rv));
    this.starUniforms.uGain.value = s.stars;
  }
}
});
__def("src/worlds/comet.js", (__exp) => {
Object.defineProperties(__exp, Object.getOwnPropertyDescriptors({ get TAIL_LENGTH() { return TAIL_LENGTH; }, get CometWorld() { return CometWorld; } }));
const { CAMERA, HASH, NOISE } = __req("src/gl/common.js");
const { pass, target } = __req("src/gl/passes.js");
const { mulberry32 } = __req("src/physics/constants.js");
const { tailGrid } = __req("src/physics/comet.js");

const T = globalThis.THREE;
const TAIL_LENGTH = 1000;
const TAIL_METERS = 5.6e10;
const GRID_B = 40;
const GRID_A = 64;
const MAP_W = 768;
const MAP_H = 384;
const PHI0 = -0.10;
const PHI1 = 1.15;

const SPLAT_VERT = `
precision highp sampler2D;
in vec3 position;
uniform sampler2D uGrid;
uniform float uBetaMax;
uniform float uBetaMin;
uniform float uTail;
out float vW;
void main() {
  float b = position.x, a = position.y;
  float lb = log(uBetaMin / 0.02) / log(1.6 / 0.02);
  float hb = log(max(uBetaMax, uBetaMin * 1.05) / 0.02) / log(1.6 / 0.02);
  float u = mix(lb, hb, 1.0 - pow(1.0 - b, 1.35) * 0.98);
  vec2 g = vec2(u * ${(GRID_B - 1).toFixed(1)}, a * ${(GRID_A - 1).toFixed(1)});
  ivec2 i = min(ivec2(g), ivec2(${GRID_B - 2}, ${GRID_A - 2}));
  vec2 f = g - vec2(i);
  vec2 p = mix(mix(texelFetch(uGrid, i, 0).xy, texelFetch(uGrid, i + ivec2(1, 0), 0).xy, f.x),
    mix(texelFetch(uGrid, i + ivec2(0, 1), 0).xy, texelFetch(uGrid, i + ivec2(1, 1), 0).xy, f.x), f.y);
  float r = length(p) / uTail;
  float phi = atan(p.y, p.x) + (position.z - 0.5) * 0.050;
  vec2 q = vec2(sqrt(r), (phi - ${PHI0.toFixed(3)}) / ${(PHI1 - PHI0).toFixed(3)});
  gl_Position = vec4(q * 2.0 - 1.0, 0.0, 1.0);
  gl_PointSize = 5.0;
  float outburst = 0.72 + 0.5 * sin(a * 46.0) * sin(a * 19.0 + 1.0) + 0.35 * sin(a * 83.0 + 2.0);
  vW = max(0.05, outburst) * (1.0 - smoothstep(0.80, 1.0, a));
}`;

const SPLAT_FRAG = `
in float vW;
out vec4 o;
void main() {
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  o = vec4(vec3(vW * exp(-dot(q, q) * 2.2)), 1.0);
}`;

const FRAG = `
${CAMERA}
${HASH}
${NOISE}
out vec4 o;
uniform vec3 uCam;
uniform vec3 uSunDir;
uniform vec3 uTrailDir;
uniform vec3 uIon;
uniform float uSteps;
uniform sampler2D uDustMap;
uniform float uDustNorm;
uniform float uTail;
uniform float uGain;
uniform float uTails;
uniform float uVeil;
uniform float uSpin;
uniform float uJets;
uniform float uFlashAt;

mat3 spin() {
  float a = uSpin;
  float c = cos(a), s = sin(a);
  return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c) * mat3(0.92, 0.39, 0.0, -0.39, 0.92, 0.0, 0.0, 0.0, 1.0);
}
float smin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}
float bulk(vec3 p) {
  vec3 q = p + (n3(p * 0.21 + 0.3).xyz - 0.5) * 0.34;
  float a = (length((q - vec3(-0.48, -0.06, 0.0)) / vec3(0.98, 0.70, 0.80)) - 1.0) * 0.72;
  float b = (length((q - vec3(0.74, 0.22, 0.10)) / vec3(0.62, 0.54, 0.56)) - 1.0) * 0.54;
  return smin(a, b, 0.16);
}
float nucleus(vec3 p, float detail) {
  float d = bulk(p);
  if (d > 0.45) return d;
  vec4 a = n3(p * 0.42 + 0.17);
  vec4 b = n3(p * 1.15 + a.xyz * 0.12);
  float crag = abs(a.a - 0.5) * 2.0;
  float pits = smoothstep(0.62, 0.86, n3(p * 0.36 + 0.61).b);
  d += (crag - 0.32) * 0.20 + (b.r - 0.5) * 0.13 + pits * 0.10;
  if (detail > 0.5) {
    vec4 c = n3(p * 3.4 + b.xyz * 0.2);
    d += (abs(c.r - 0.5) - 0.12) * 0.036 + (c.b - 0.5) * 0.012;
  }
  if (detail > 1.5) {
    vec4 e = n3(p * 11.0);
    d += (e.a - 0.5) * 0.007;
  }
  return d * 0.72;
}

float dustDensity(vec3 p) {
  float x = -dot(p, uSunDir);
  float y = dot(p, uTrailDir);
  vec3 nrm = cross(uSunDir, uTrailDir);
  float z = dot(p, nrm);
  float r = length(vec2(x, y));
  float phi = atan(y, x);
  float v = (phi - ${PHI0.toFixed(3)}) / ${(PHI1 - PHI0).toFixed(3)};
  float u = sqrt(r / uTail);
  if (v <= 0.0 || v >= 1.0 || u >= 1.0) return 0.0;
  float thick = 0.6 + r * 0.075;
  float g = exp(-z * z / (thick * thick)) / thick;
  if (g < 1e-7) return 0.0;
  float m = texture(uDustMap, vec2(u, v)).r * uDustNorm;
  float edge = smoothstep(0.0, 0.03, v) * smoothstep(1.0, 0.9, v) * smoothstep(1.0, 0.70, u);
  float stria = n3(vec3(u * 3.1 + v * 0.9, v * 0.55, 0.37)).r * 0.6 + n3(vec3(u * 9.0 + v * 3.0, v * 1.3, 0.71)).a * 0.4;
  float fine = n3(vec3(u * 1.7 + 0.2, v * 5.5 + u * 1.4, 0.53)).a * 0.6 + n3(vec3(u * 3.9, v * 13.0 + u * 2.6, 0.19)).r * 0.4;
  float close = 1.0 - smoothstep(60.0, 320.0, r);
  m *= (0.45 + 1.1 * smoothstep(0.30, 0.72, stria)) * mix(1.0, 0.35 + 1.5 * smoothstep(0.38, 0.62, fine), 0.35 + 0.65 * close);
  float near = smoothstep(1.0, 26.0, r);
  return m * edge * g * near * (0.07 + 0.93 * smoothstep(5.0, 110.0, r)) / (2.0 * u * max(r, 4.0));
}

float threads(float c, float along, float seed) {
  c += (n3(vec3(c * 0.31, along, seed)).r - 0.5) * 0.30;
  float wide = 1.0 - abs(n3(vec3(c * 0.83, along * 0.8, seed + 0.31)).r - 0.5) * 6.0;
  float slim = 1.0 - abs(n3(vec3(c * 2.30, along * 1.4, seed + 0.57)).r - 0.5) * 6.0;
  float body = n3(vec3(c * 0.47, along * 0.5, seed + 0.73)).r;
  return (0.20 + 0.9 * smoothstep(0.34, 0.66, body)) * (0.55 + 1.5 * pow(max(wide, 0.0), 3.0) + 1.1 * pow(max(slim, 0.0), 3.0));
}

void main() {
  vec3 rd = rayDir();
  vec3 ro = uCam;
  float dist = length(ro);
  float dn = dither();
  vec3 col = vec3(0.0);
  float tr = 1.0;
  float tc = -dot(ro, rd);
  vec3 cp = ro + rd * tc;
  float b = length(cp);
  float mu = dot(rd, uSunDir);
  float tHit = 1e9;

  if (dist < 260.0 && b < 2.2 && tc > -2.2) {
    mat3 M = spin();
    vec3 o2 = ro * M, d2 = rd * M, s2 = uSunDir * M;
    float half_ = sqrt(max(0.0, 2.1 * 2.1 - b * b));
    float t = max(0.0, tc - half_);
    float tEnd = tc + half_;
    float px = uPix;
    for (int i = 0; i < 90; i++) {
      float d = nucleus(o2 + d2 * t, 1.0);
      if (d < px * t * 0.5 + 0.0004) { tHit = t; break; }
      t += d;
      if (t > tEnd) break;
    }
    if (tHit < 1e8) {
      vec3 p = o2 + d2 * tHit;
      float e = max(0.0045, px * tHit * 1.3);
      float lod = px * tHit < 0.02 ? 2.0 : 1.0;
      vec2 k = vec2(1.0, -1.0);
      vec3 n = normalize(k.xyy * nucleus(p + k.xyy * e, lod) + k.yyx * nucleus(p + k.yyx * e, lod) + k.yxy * nucleus(p + k.yxy * e, lod) + k.xxx * nucleus(p + k.xxx * e, lod));
      float nl = dot(n, s2);
      float sh = 1.0;
      if (nl > 0.0) {
        float q = 0.012;
        for (int i = 0; i < 26; i++) {
          float h = nucleus(p + n * 0.006 + s2 * q, 1.0);
          sh = min(sh, 7.0 * h / q);
          q += clamp(h, 0.012, 0.16);
          if (sh < 0.005 || q > 2.4) break;
        }
        sh = clamp(sh, 0.0, 1.0);
      }
      float nv = max(0.02, -dot(n, d2));
      vec4 tx = n3(p * 1.9);
      vec4 tx2 = n3(p * 8.0);
      float ice = smoothstep(0.66, 0.80, tx.r * 0.6 + tx2.a * 0.4);
      vec3 alb = mix(vec3(0.070, 0.058, 0.048), vec3(0.030, 0.027, 0.026), smoothstep(0.3, 0.7, tx.a)) * (0.7 + 0.6 * tx2.r);
      alb = mix(alb, vec3(0.42, 0.50, 0.58), ice * 0.55);
      float ls = max(nl, 0.0) / (max(nl, 0.0) + nv + 0.05);
      float occ = clamp(nucleus(p + n * 0.12, 1.0) / 0.086, 0.15, 1.0) * clamp(nucleus(p + n * 0.4, 1.0) / 0.29, 0.2, 1.0);
      vec3 sun = vec3(1.0, 0.94, 0.84) * 64.0 * ls * sh;
      vec3 sky = (vec3(0.20, 0.30, 0.34) + vec3(0.5, 0.40, 0.26) * (0.5 - 0.5 * dot(n, s2))) * 0.75 * occ;
      vec3 rim = vec3(0.6, 0.75, 0.8) * pow(1.0 - nv, 4.0) * 0.02;
      col += alb * (sun + sky) + rim * occ;
      tr = 0.0;
    }
  }

  float hgF = hg(mu, 0.72) * 4.0 * PI;
  float hgB = 0.55 + 0.45 * min(hgF, 9.0) * 0.4;
  float bb = max(b, 0.02);
  float s0 = tHit < 1e8 ? tHit - tc : 1e6;
  float inv = (atan(s0 / bb) + atan(tc / bb)) / bb;
  float asym = 1.0 + 0.25 * dot(normalize(cp + 1e-5), uSunDir);
  float reach = max(b, uPix * max(tc, 0.0) * 1.2);
  float column = (atan(s0 / reach) + atan(tc / reach)) / reach;
  float coma = column * exp(-reach / 34.0);
  vec3 comaCol = vec3(0.30, 0.88, 0.84) * 0.017 * coma * exp(-reach / 15.0) + vec3(1.0, 0.80, 0.54) * 0.014 * coma * hgB * asym;
  comaCol += vec3(0.75, 0.95, 1.0) * 0.012 * column * exp(-reach / 5.0);
  float inFront = 1.0;
  col += comaCol * inFront;

  if (uTails > 0.0) {
    vec3 axis = uIon;
    float ad = dot(axis, rd);
    float ao = dot(axis, ro);
    float den = 1.0 - ad * ad;
    float tI = den > 1e-4 ? (ad * ao - dot(rd, ro)) / den : tc;
    tI = clamp(tI, 0.0, 6000.0);
    float xI = ao + ad * tI;
    vec3 ex = normalize(cross(axis, vec3(0.2, 1.0, 0.1)));
    vec3 ey = cross(axis, ex);
    float acc = 0.0;
    float wide = 1.4 + 0.050 * max(xI, 0.0);
    float span = wide * 2.6 / sqrt(max(den, 0.02));
    const int KI = 18;
    for (int i = 0; i < KI; i++) {
      float t = tI + (float(i) + dn - 0.5 * float(KI)) / (0.5 * float(KI)) * span;
      if (t < 0.0 || t > tHit) continue;
      vec3 p = ro + rd * t;
      float x = dot(p, axis);
      if (x < -1.5) continue;
      vec2 q = vec2(dot(p, ex), dot(p, ey));
      float w = 1.3 + 0.046 * max(x, 0.0);
      q += (n3(vec3(x * 0.0021 - uTime * 0.010, 0.3, 0.7)).ra - 0.5) * w * 0.9 * smoothstep(20.0, 260.0, x);
      float rr = dot(q, q) / (w * w);
      if (rr > 7.0) continue;
      vec2 cq = q / w;
      float strands = n3(vec3(cq * 0.36, x * 0.0014 - uTime * 0.016)).r * 0.55 + n3(vec3(cq * 1.05, x * 0.0038 - uTime * 0.034 + 0.4)).a * 0.45;
      float thin = 1.0 - abs(n3(vec3(cq * 2.7, x * 0.0052 - uTime * 0.040 + 0.2)).r - 0.5) * 9.0;
      float ray_ = pow(smoothstep(0.42, 0.72, strands), 1.6) + 0.85 * pow(max(thin, 0.0), 2.0) * smoothstep(0.36, 0.60, strands);
      float knots = 0.7 + 0.6 * n3(vec3(0.2, 0.5, x * 0.006 - uTime * 0.045)).r;
      acc += exp(-rr * 1.5) * (0.10 + 1.7 * ray_) * knots / (w * (1.0 + 0.010 * max(x, 0.0))) * (0.30 * smoothstep(-1.0, 3.0, x) + 0.70 * smoothstep(2.0, 40.0, x)) * (1.0 - smoothstep(uTail * 0.7, uTail * 1.4, x)) * exp(-max(x, 0.0) / (uTail * 0.75));
    }
    float dtI = 2.0 * span / float(KI);
    float across = dot(ro, cross(axis, rd)) / sqrt(max(den, 1e-4)) / (1.3 + 0.046 * max(xI, 0.0));
    acc *= mix(1.0, threads(across, xI * 0.0016 - uTime * 0.013, 0.13) * (1.0 - 0.85 * smoothstep(0.9, 1.7, abs(across))), smoothstep(0.02, 0.2, den)) * (tHit < 1e8 ? 0.25 : 1.0);
    col += vec3(0.10, 0.70, 1.0) * acc * dtI * 0.34 * uTails * uVeil;

    vec3 nrm = cross(uSunDir, uTrailDir);
    float zo = dot(ro, nrm), zd = dot(rd, nrm);
    float sum = 0.0;
    if (dist < 48.0) {
      const int KN = 30;
      float reach = min(tHit, 620.0);
      for (int i = 0; i < KN; i++) {
        float x0 = float(i) / float(KN), x1 = float(i + 1) / float(KN);
        float ta = reach * x0 * x0, tb = reach * x1 * x1;
        sum += dustDensity(ro + rd * mix(ta, tb, dn)) * (tb - ta);
      }
    } else {
      float tp = abs(zd) > 1e-4 ? -zo / zd : 0.0;
      float rp = tp > 0.0 ? length(ro + rd * tp) : dist;
      float slab = (1.2 + 0.18 * min(rp, uTail)) / max(abs(zd), 0.05);
      float ta = max(0.0, tp - slab), tb = min(tHit, max(tp + slab, 0.0));
      if (tp <= 0.0) { ta = 0.0; tb = min(tHit, dist + slab); }
      const int KD = 22;
      float dt = (tb - ta) / float(KD);
      if (dt > 0.0) for (int i = 0; i < KD; i++) sum += dustDensity(ro + rd * (ta + (float(i) + dn) * dt)) * dt;
    }
    vec3 away = normalize(-uSunDir + rd * dot(uSunDir, rd));
    float turn = atan(dot(cp, cross(rd, away)), dot(cp, away));
    float streams = threads(turn * 2.6, log(1.0 + b) * 0.11 - uTime * 0.006, 0.41);
    sum *= mix(1.0, 0.22 + 1.45 * streams, (1.0 - smoothstep(60.0, 260.0, dist)) * smoothstep(0.4, 3.0, b) * smoothstep(0.12, 0.6, 1.0 - dot(uSunDir, rd) * dot(uSunDir, rd)));
    float lum = 1.0 - exp(-sum * hgB * uTails * uVeil * 1.15);
    col += mix(vec3(1.0, 0.58, 0.22), vec3(1.0, 0.76, 0.46), smoothstep(0.05, 0.9, lum)) * lum * 1.45;
  }

  if (uJets > 0.0 && dist < 120.0 && b < 9.0) {
    mat3 M = spin();
    vec3 v0 = M * normalize(vec3(0.35, 0.80, 0.30));
    float r0 = 9.0;
    float hh = sqrt(r0 * r0 - b * b);
    float ta = max(0.0, tc - hh), tb = min(tHit, tc + hh);
    int steps = int(uSteps);
    if (tb > ta) {
      float dt = (tb - ta) / float(steps);
      vec3 acc = vec3(0.0);
      vec3 vents[6];
      vents[0] = M * normalize(vec3(-0.30, 0.85, 0.40));
      vents[1] = M * normalize(vec3(0.55, 0.70, 0.45));
      vents[2] = M * normalize(vec3(-0.80, 0.30, 0.50));
      vents[3] = M * normalize(vec3(0.05, 0.10, 0.99));
      vents[4] = M * normalize(vec3(0.62, 0.05, -0.78));
      vents[5] = M * normalize(vec3(-0.35, 0.40, -0.85));
      for (int i = 0; i < steps; i++) {
        vec3 p = ro + rd * (ta + (float(i) + dn) * dt);
        float r = length(p);
        if (r > r0 || r < 0.45) continue;
        vec3 u = p / r;
        float shade = dot(p, uSunDir);
        float bs = length(p - uSunDir * shade);
        float lit = shade > 0.0 ? 1.0 : smoothstep(0.55, 1.05, bs);
        float dens = 0.0;
        for (int j = 0; j < 6; j++) {
          vec3 vd = normalize(vents[j] - uSunDir * 0.42 * smoothstep(1.0, 9.0, r));
          float act = smoothstep(-0.05, 0.75, dot(vents[j], uSunDir));
          if (act <= 0.0) continue;
          float c = dot(u, vd);
          if (c < 0.70) continue;
          float width = 0.0045 + 0.0035 * float(j % 3);
          float cone = exp(-(1.0 - c) / width);
          dens += act * cone;
        }
        vec4 nz = n3(vec3(u * 1.25 + r * 0.02) - vec3(0.0, uTime * 0.01, 0.0));
        float fil = n3(u * 3.4 + vec3(r * 0.05 - uTime * 0.10)).a;
        float shell = 0.034 * smoothstep(0.35, 0.75, nz.r);
        dens = (dens * (0.30 + 1.7 * smoothstep(0.35, 0.75, fil)) + shell) / (r * r + 0.12);
        acc += dens * lit * dt * (vec3(1.0, 0.90, 0.74) * hgB + vec3(0.10, 0.26, 0.26));
      }
      col += acc * 0.85 * uJets * smoothstep(120.0, 40.0, dist);
    }
  }
  float glint = uFlashAt * exp(-b * b / pow(uPix * max(tc, 1.0) * 1.6, 2.0));
  col += vec3(1.0, 0.96, 0.88) * glint * step(0.0, tc);
  o = vec4(col * uGain, tr);
}`;

const GRAIN_VERT = `
in vec3 position;
in vec4 aRand;
out vec4 vCol;
out float vSharp;
uniform mat4 uViewProj;
uniform vec3 uCam;
uniform vec3 uSunDir;
uniform vec3 uFocusDir;
uniform float uTime;
uniform float uBox;
uniform float uPxPerRad;
uniform float uFocus;
uniform float uAmount;
uniform vec2 uJit;
void main() {
  vec3 drift = -uSunDir * (0.22 + 0.5 * aRand.x) + (aRand.yzw - 0.5) * 0.24;
  vec3 p = position * uBox + drift * uTime - uCam;
  p = mod(p + uBox * 0.5, uBox) - uBox * 0.5;
  float z = length(p);
  float edge = smoothstep(uBox * 0.5, uBox * 0.34, z) * smoothstep(0.65, 1.9, z);
  vec3 dir = p / z;
  float mu = dot(dir, uSunDir);
  float hg = 0.4 + 2.4 / pow(1.0 + 0.55 - 1.483 * mu, 1.5) * 0.45;
  float rad = 0.0010 + 0.0027 * aRand.w * aRand.w * aRand.w;
  float core = rad / z * uPxPerRad;
  float coc = 0.0040 * abs(1.0 / z - 1.0 / uFocus) * uPxPerRad;
  float size = sqrt(core * core + coc * coc + 0.8);
  float tumble = uTime * (0.8 + 3.2 * aRand.y) + aRand.z * 40.0;
  float spec = pow(max(0.0, cos(tumble)), 60.0) * step(0.45, aRand.x);
  float lum = (0.8 * hg + 17.0 * spec) * core * core / (size * size) * edge;
  vec3 tint = mix(vec3(1.0, 0.84, 0.62), vec3(0.74, 0.92, 1.1), step(0.55, aRand.y));
  vCol = vec4(tint * lum * uAmount * 1.7, 1.0);
  vSharp = clamp(size, 1.0, 60.0);
  vec4 c = uViewProj * vec4(p, 1.0);
  c.xy -= uJit * c.w;
  gl_Position = c;
  gl_PointSize = clamp(size * 2.0 + 2.0, 2.0, 120.0);
}`;

const GRAIN_FRAG = `
in vec4 vCol;
in float vSharp;
out vec4 o;
void main() {
  float r = length(gl_PointCoord * 2.0 - 1.0) * (vSharp + 1.0) / vSharp;
  float soft = 1.6 / vSharp;
  float disc = 1.0 - smoothstep(1.0 - soft, 1.0 + soft * 0.4, r);
  float ring = 0.75 + 0.45 * smoothstep(0.55, 0.95, r);
  o = vec4(vCol.rgb * disc * mix(1.0, ring, smoothstep(3.0, 8.0, vSharp)), 1.0);
}`;

class CometWorld {
  constructor(shared, screen) {
    this.screen = screen;
    this.map = target(MAP_W, MAP_H);
    const data = new Float32Array(GRID_B * GRID_A * 4);
    const grid = tailGrid({ betaMin: 0.02, betaMax: 1.6, maxAgeDays: 46, betaCount: GRID_B, ageCount: GRID_A });
    grid.forEach((row, j) => row.forEach((c, i) => data.set([c.x / TAIL_METERS * TAIL_LENGTH, -c.y / TAIL_METERS * TAIL_LENGTH, 0, 1], (j * GRID_B + i) * 4)));
    this.gridTexture = new T.DataTexture(data, GRID_B, GRID_A, T.RGBAFormat, T.FloatType);
    this.gridTexture.needsUpdate = true;

    const rng = mulberry32(77);
    const count = 260000;
    const pts = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) pts.set([rng(), Math.max(1e-4, rng() ** 0.8), (rng() + rng() + rng()) / 3], i * 3);
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(pts, 3));
    this.splatUniforms = { uGrid: { value: this.gridTexture }, uBetaMax: { value: 0.8 }, uBetaMin: { value: 0.03 }, uTail: { value: TAIL_LENGTH } };
    const sm = pass(SPLAT_FRAG, this.splatUniforms, { blend: 'add', vertex: SPLAT_VERT });
    this.splat = new T.Scene();
    const cloud = new T.Points(g, sm);
    cloud.frustumCulled = false;
    this.splat.add(cloud);
    this.splatCount = count;

    this.uniforms = {
      ...shared, uCam: { value: new T.Vector3() }, uSunDir: { value: new T.Vector3() }, uTrailDir: { value: new T.Vector3() }, uIon: { value: new T.Vector3() },
      uSteps: { value: 44 }, uDustMap: { value: this.map.texture }, uDustNorm: { value: 1 }, uTail: { value: TAIL_LENGTH }, uGain: { value: 1 },
      uTails: { value: 1 }, uVeil: { value: 1 }, uSpin: { value: 0 }, uJets: { value: 1 }, uFlashAt: { value: 0 },
    };
    this.material = pass(FRAG, this.uniforms, { blend: 'over' });

    const n = 5200;
    const pos = new Float32Array(n * 3);
    const rand = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) {
      pos.set([rng(), rng(), rng()], i * 3);
      rand.set([rng(), rng(), rng(), rng()], i * 4);
    }
    const gg = new T.BufferGeometry();
    gg.setAttribute('position', new T.BufferAttribute(pos, 3));
    gg.setAttribute('aRand', new T.BufferAttribute(rand, 4));
    this.grainUniforms = {
      uViewProj: { value: new T.Matrix4() }, uCam: this.uniforms.uCam, uSunDir: this.uniforms.uSunDir, uFocusDir: { value: new T.Vector3() }, uTime: shared.uTime,
      uBox: { value: 9 }, uPxPerRad: { value: 1000 }, uFocus: { value: 4 }, uAmount: { value: 0 }, uJit: shared.uJit,
    };
    const grains = new T.Points(gg, pass(GRAIN_FRAG, this.grainUniforms, { blend: 'add', vertex: GRAIN_VERT }));
    grains.frustumCulled = false;
    this.grains = new T.Scene();
    this.grains.add(grains);
    this.beta = -1;
  }

  bakeDust(beta) {
    if (beta === this.beta) return;
    this.beta = beta;
    this.splatUniforms.uBetaMax.value = beta;
    this.splatUniforms.uBetaMin.value = Math.max(0.021, beta * 0.045);
    const r = this.screen.renderer;
    r.setRenderTarget(this.map);
    r.setClearColor(0x000000, 0);
    r.clear();
    r.render(this.splat, this.screen.camera);
    this.uniforms.uDustNorm.value = 0.17 * (260000 / this.splatCount);
  }

  update(s, quality) {
    this.bakeDust(s.beta);
    const u = this.uniforms;
    u.uCam.value.fromArray(s.cam);
    u.uSunDir.value.fromArray(s.sun);
    u.uTrailDir.value.fromArray(s.trail);
    u.uIon.value.fromArray(s.ion);
    u.uSteps.value = quality.comet;
    u.uGain.value = s.gain;
    u.uTails.value = s.tails;
    u.uVeil.value = s.veil;
    u.uSpin.value = s.spin;
    u.uJets.value = s.jets;
    u.uFlashAt.value = s.glint;
    this.grainUniforms.uAmount.value = s.grains;
    this.grainUniforms.uFocus.value = s.focus;
  }
}
});
__def("src/worlds/air.js", (__exp) => {
Object.defineProperties(__exp, Object.getOwnPropertyDescriptors({ get AirWorld() { return AirWorld; } }));
const { CAMERA, HASH, NOISE, BLACKBODY } = __req("src/gl/common.js");
const { pass, target, volume } = __req("src/gl/passes.js");
const { ATMOSPHERE: A } = __req("src/physics/atmosphere.js");

const T = globalThis.THREE;
const f = (x) => (Number.isInteger(x) ? x.toFixed(1) : String(x));
const v3 = (a) => `vec3(${a.map(f).join(', ')})`;

const MEDIUM = `
const float RP = ${f(A.planetRadius)};
const float RT = ${f(A.topRadius)};
const vec3 BR = ${v3(A.rayleigh)};
const vec3 BO = ${v3(A.ozone)};
const float BMS = ${f(A.mieScattering)};
const float BME = ${f(A.mieExtinction)};
uniform float uTurbidity;
void medium(float h, out vec3 ray, out float mie, out vec3 ext) {
  h = max(h, 0.0);
  float dr = exp(-h / ${f(A.rayleighScale)});
  float dm = exp(-h / ${f(A.mieScale)}) * uTurbidity;
  float oz = max(0.0, 1.0 - abs(h - 25.0) / 15.0);
  ray = BR * dr;
  mie = BMS * dm;
  ext = ray + BME * dm + BO * oz;
}
`;

const TRANS = `
in vec2 vNdc;
out vec4 o;
${MEDIUM}
void main() {
  vec2 uv = vNdc * 0.5 + 0.5;
  float h = 100.0 * uv.y * uv.y;
  float r = RP + h;
  float horizon = -sqrt(max(0.0, 1.0 - (RP / r) * (RP / r)));
  float x = uv.x;
  float mu = x < 0.12 ? mix(horizon - 0.06, horizon, x / 0.12) : mix(horizon, 1.0, pow((x - 0.12) / 0.88, 2.0));
  float b = r * mu;
  float len = -b + sqrt(max(0.0, b * b - r * r + RT * RT));
  vec3 tau = vec3(0.0);
  const int K = 160;
  float dt = len / float(K);
  float lowest = 1e9;
  for (int i = 0; i < K; i++) {
    float t = (float(i) + 0.5) * dt;
    float hh = sqrt(r * r + t * t + 2.0 * b * t) - RP;
    lowest = min(lowest, hh);
    vec3 ray, ext; float mie;
    medium(max(hh, -0.5), ray, mie, ext);
    tau += ext * dt;
  }
  float below = smoothstep(-0.8, 0.8, lowest + 0.8);
  if (mu < horizon) tau += 9.0 * (horizon - mu) / 0.0046 * (1.0 - below + 0.25);
  o = vec4(exp(-tau), 1.0);
}`;

const LOOKUP = `
uniform sampler2D uTrans;
vec3 sunT(float h, float mu) {
  h = clamp(h, 0.0, 99.9);
  float r = RP + h;
  float horizon = -sqrt(max(0.0, 1.0 - (RP / r) * (RP / r)));
  float x = mu < horizon ? 0.12 * clamp((mu - horizon + 0.06) / 0.06, 0.0, 1.0) : 0.12 + 0.88 * sqrt(clamp((mu - horizon) / (1.0 - horizon), 0.0, 1.0));
  if (mu < horizon - 0.06) return vec3(0.0);
  return texture(uTrans, vec2(x, sqrt(h / 100.0))).rgb;
}
`;

const MULTI = `
in vec2 vNdc;
out vec4 o;
${MEDIUM}
${LOOKUP}
void main() {
  vec2 uv = vNdc * 0.5 + 0.5;
  float muS = uv.x * 2.0 - 1.0;
  float h = 100.0 * uv.y * uv.y;
  vec3 p0 = vec3(0.0, RP + h, 0.0);
  vec3 s = vec3(sqrt(max(0.0, 1.0 - muS * muS)), muS, 0.0);
  vec3 L2 = vec3(0.0), F = vec3(0.0);
  const int K = 8;
  for (int i = 0; i < K; i++) for (int j = 0; j < K; j++) {
    float z = 1.0 - 2.0 * (float(i) + 0.5) / float(K);
    float ph = TAU * (float(j) + 0.5) / float(K);
    vec3 d = vec3(sqrt(1.0 - z * z) * cos(ph), z, sqrt(1.0 - z * z) * sin(ph));
    float b = dot(p0, d);
    float cg = dot(p0, p0) - RP * RP;
    float dg = b * b - cg;
    float t1 = -b + sqrt(max(0.0, b * b - dot(p0, p0) + RT * RT));
    bool ground = dg > 0.0 && b < 0.0;
    if (ground) t1 = -b - sqrt(dg);
    vec3 th = vec3(1.0);
    float dt = t1 / 20.0;
    for (int k = 0; k < 20; k++) {
      vec3 p = p0 + d * (float(k) + 0.5) * dt;
      float r = length(p);
      vec3 ray, ext; float mie;
      medium(r - RP, ray, mie, ext);
      vec3 sc = ray + mie;
      vec3 st = exp(-ext * dt);
      vec3 I = sc * sunT(r - RP, dot(p, s) / r) / (4.0 * PI);
      L2 += th * (I - I * st) / ext;
      F += th * (sc - sc * st) / ext;
      th *= st;
    }
    if (ground) {
      vec3 n = normalize(p0 + d * t1);
      L2 += th * sunT(0.0, dot(n, s)) * max(0.0, dot(n, s)) * 0.22 / PI;
    }
  }
  L2 /= float(K * K);
  F /= float(K * K);
  o = vec4(L2 / (1.0 - min(F, vec3(0.98))), 1.0);
}`;

const CLOUD = `
uniform vec3 uAhead;
uniform float uCoverShift;
const mat3 M1 = mat3(0.36, 0.48, -0.80, -0.80, 0.60, 0.0, 0.48, 0.64, 0.60);
const mat3 M2 = mat3(0.7384, -0.5377, 0.4071, 0.6442, 0.7461, -0.1684, -0.2132, 0.3966, 0.8929);
const mat3 M3 = mat3(0.2113, -0.8317, 0.5134, 0.9366, 0.0156, -0.3500, 0.2831, 0.5549, 0.7823);
vec3 coverage(vec3 p) {
  vec3 w = (n3(M2 * p * 0.00055 + 0.6).rga - 0.45) * 0.9;
  float a = n3(M1 * p * 0.00031 + w * 0.35 + 0.2).r;
  float b = n3(M2 * p * 0.0011 + w).a;
  float c = n3(M3 * p * 0.0047 + w * 2.3 + 0.3).r;
  return vec3(a, b, c);
}
float cover(vec3 p) { return dot(coverage(p), vec3(0.36, 0.40, 0.24)); }
float corridor(vec3 p, out float along) {
  vec3 side = normalize(vec3(-uAhead.z, 0.0, uAhead.x));
  along = dot(p, uAhead);
  float x = dot(p, side) - 0.9 * sin(along * 0.16 + 0.5) + 0.25;
  return x;
}
float cloudField(vec3 p, float h) {
  float along;
  float x = corridor(p, along);
  float ax = abs(x);
  float c = cover(p) + uCoverShift;
  float wall = smoothstep(0.9, 2.6, ax) * (1.0 - smoothstep(6.0, 16.0, ax)) * smoothstep(60.0, 20.0, abs(along));
  float gap = 1.0 - smoothstep(0.5, 1.9, ax);
  float beyond = smoothstep(6.0, 14.0, along);
  float bank = smoothstep(5.0, 8.0, along) * smoothstep(19.0, 13.0, along) * smoothstep(0.35, 1.3, ax + 0.25);
  float cv = smoothstep(0.38, 0.62, c) * 0.50 + 0.66 * wall * (0.55 + 0.9 * n3(p * 0.043 + 0.4).a) + 0.35 * bank - 0.62 * gap * smoothstep(50.0, 16.0, abs(along)) * (1.0 - 0.4 * beyond);
  float top = 2.7 + 3.4 * wall * n3(p * 0.021 + 0.7).r * 1.6 + 1.2 * cv;
  float prof = smoothstep(1.05, 1.55, h) * (1.0 - smoothstep(top * 0.62, top, h));
  return clamp((cv - 0.12) * 1.62, 0.0, 1.0) * prof;
}
const float SPAN = 100.0;
const float KNEE = 13.0;
const float CLOUD_LO = 0.95;
const float CLOUD_HI = 7.25;
vec2 squeeze(vec2 x) { return x * (SPAN + KNEE) / (SPAN * (abs(x) + KNEE)); }
vec2 stretch(vec2 s) { return s * SPAN * KNEE / (SPAN + KNEE - SPAN * abs(s)); }
vec3 cloudCell(vec3 p, float h) {
  vec2 q = vec2(dot(p, vec3(-uAhead.z, 0.0, uAhead.x)), dot(p, uAhead));
  return vec3(squeeze(q) * 0.5 + 0.5, (h - CLOUD_LO) / (CLOUD_HI - CLOUD_LO));
}
float altitude(vec3 p) {
  float k = dot(p, p) + 2.0 * RP * p.y;
  return k / (sqrt(max(k + RP * RP, 0.0)) + RP);
}
`;

const CLOUD_DENSITY = `
uniform sampler3D uCloudVol;
float cloudDensity(vec3 p, bool fine, float lod) {
  float h = altitude(p);
  if (h < 1.0 || h > 7.2) return 0.0;
  float base = texture(uCloudVol, cloudCell(p, h)).r;
  if (base <= 0.002) return 0.0;
  vec3 q = p + uAhead * uTime * 0.010;
  vec4 a = n3(q * 0.052);
  vec4 b = n3(q * 0.17 + a.xyz * 0.06);
  float shape = a.g * 0.50 + b.g * 0.36 + a.r * 0.14;
  float d = remap(shape, 1.0 - base * 1.05, 1.0, 0.0, 1.0);
  if (d <= 0.0) return 0.0;
  if (fine) {
    vec4 c = n3l(q * 0.62 + b.xyz * 0.10, lod - 3.10);
    vec4 e = n3l(M2 * q * 1.9 + c.xyz * 0.12, lod - 1.48);
    vec4 w = n3l(M3 * q * 5.3 + e.xyz * 0.10, lod);
    float hh = smoothstep(1.2, 2.6, h);
    float er = (1.0 - c.b) * 0.30 + (1.0 - e.b) * 0.21 + (1.0 - w.b) * 0.10;
    float under = c.b * 0.22 + e.b * 0.16;
    d -= mix(under, er, 0.35 + 0.65 * hh) * (1.0 - d * 0.62);
  } else d -= 0.15 * (1.0 - d * 0.62);
  return clamp(d * 3.2, 0.0, 1.0) * smoothstep(0.0, 0.13, d);
}
`;

const CELL = `
in vec2 vNdc;
out vec4 o;
uniform float uSlice;
vec3 cellPoint() {
  vec2 q = stretch(clamp(vNdc, -0.9999, 0.9999));
  float h = mix(CLOUD_LO, CLOUD_HI, uSlice);
  vec3 side = normalize(vec3(-uAhead.z, 0.0, uAhead.x));
  vec3 p = side * q.x + uAhead * q.y;
  float r2 = dot(p, p);
  p.y = sqrt(max((RP + h) * (RP + h) - r2, 0.0)) - RP;
  return p;
}`;

const CLOUD_SHAPE = `
${NOISE}
const float RP = ${f(A.planetRadius)};
${CLOUD}
${CELL}
void main() {
  o = vec4(cloudField(cellPoint(), mix(CLOUD_LO, CLOUD_HI, uSlice)), 0.0, 0.0, 1.0);
}`;

const CLOUD_LIGHT = `
${NOISE}
const float RP = ${f(A.planetRadius)};
uniform vec3 uSun;
uniform float uTime;
${CLOUD}
${CLOUD_DENSITY}
${CELL}
void main() {
  vec3 p = cellPoint();
  float tau = 0.0, s = 0.0, ds = 0.10;
  for (int i = 0; i < 20; i++) {
    tau += cloudDensity(p + uSun * (s + ds * 0.5), false, 0.0) * ds;
    s += ds;
    ds *= 1.14;
  }
  o = vec4(texture(uCloudVol, cloudCell(p, altitude(p))).r, tau, 0.0, 1.0);
}`;

const FRAG = `
${CAMERA}
${HASH}
${NOISE}
${MEDIUM}
${LOOKUP}
out vec4 o;
uniform sampler2D uMulti;
uniform vec3 uCam;
uniform vec3 uSun;
uniform float uGain;
uniform float uSteps;
uniform float uCloudSteps;
uniform float uLightSteps;
uniform float uCloud;
uniform float uSunDisc;
uniform float uCirrus;
uniform float uFogIn;
uniform float uSpikes;

vec2 sphere(vec3 p, vec3 d, float h) {
  float b = dot(p, d) + RP * d.y;
  float c = dot(p, p) + 2.0 * RP * p.y - h * (2.0 * RP + h);
  float q = b * b - c;
  if (q < 0.0) return vec2(1e9, -1e9);
  q = sqrt(q);
  float a = b > 0.0 ? -b - q : -b + q;
  float t0 = c / a, t1 = a;
  return vec2(min(t0, t1), max(t0, t1));
}
vec3 upAt(vec3 p) { return normalize(p + vec3(0.0, RP, 0.0)); }
vec3 multi(float h, float mu) { return texture(uMulti, vec2(mu * 0.5 + 0.5, sqrt(clamp(h, 0.0, 100.0) / 100.0))).rgb * mix(0.12, 1.0, smoothstep(-0.10, 0.11, mu)); }
float phaseR(float c) { return 3.0 / (16.0 * PI) * (1.0 + c * c); }
float phaseM(float c) {
  const float g = ${f(A.mieG)};
  return 3.0 / (8.0 * PI) * ((1.0 - g * g) * (1.0 + c * c)) / ((2.0 + g * g) * pow(max(1e-4, 1.0 + g * g - 2.0 * g * c), 1.5));
}

${CLOUD}
${CLOUD_DENSITY}

float cloudShadow(vec3 p) {
  float h = altitude(p);
  if (h > 4.5 || uCloud <= 0.0) return 1.0;
  float s = max(uSun.y, 0.05);
  float d = 0.0;
  for (int i = 0; i < 2; i++) {
    float hh = i == 0 ? 2.1 : 3.4;
    if (hh > h) d += cloudDensity(p + uSun * (hh - h) / s, false, 0.0);
  }
  return exp(-d * 5.0 * uCloud);
}

void scatter(vec3 p, vec3 d, float t0, float t1, int N, float jitter, bool shafts, out vec3 L, out vec3 Th) {
  L = vec3(0.0);
  Th = vec3(1.0);
  float c = dot(d, uSun);
  float pr = phaseR(c), pm = phaseM(c);
  float last = t0;
  float span = t1 - t0;
  bool inside = t0 <= 0.0;
  for (int i = 0; i < N; i++) {
    float x = (float(i) + 1.0) / float(N);
    float t2 = t0 + span * (inside ? x * x : x);
    float dt = t2 - last;
    float t = last + dt * mix(0.5, jitter, 0.75);
    last = t2;
    vec3 q = p + d * t;
    float h = altitude(q);
    vec3 ray, ext; float mie;
    medium(h, ray, mie, ext);
    float mu = dot(upAt(q), uSun);
    vec3 sun = sunT(h, mu);
    if (shafts && h < 4.5) sun *= mix(1.0, cloudShadow(q), 0.85);
    vec3 S = sun * (ray * pr + mie * pm) + multi(h, mu) * (ray + mie);
    vec3 st = exp(-ext * dt);
    L += Th * (S - S * st) / ext;
    Th *= st;
  }
}

vec3 groundColor(vec3 p, vec3 d, float t) {
  vec3 q = p + d * t;
  vec3 n = upAt(q);
  float mu = dot(n, uSun);
  float land = smoothstep(0.545, 0.575, n3(n * 0.55 + 0.21).r * 0.62 + n3(n * 1.9 + 0.4).a * 0.38);
  float rough = n3(n * 9.0).r;
  float fine = n3(M3 * q * 0.030).a;
  vec3 alb = mix(vec3(0.008, 0.022, 0.050), mix(vec3(0.055, 0.075, 0.030), vec3(0.16, 0.12, 0.075), rough) * (0.5 + fine), land);
  vec3 sun = sunT(0.0, mu);
  vec3 L = alb / PI * (sun * max(mu, 0.0) + multi(0.0, mu) * PI * 1.4);
  vec3 hv = normalize(uSun - d);
  float wfoot = t * uPix;
  vec3 sw = normalize(cross(vec3(0.0, 1.0, 0.0), uSun));
  vec2 wv = vec2(dot(q, sw), dot(q, uAhead));
  vec2 bend = (n3(vec3(wv * 0.013, 0.17)).ra - 0.5) * vec2(9.0, 1.6);
  vec2 g1 = rot2(0.09) * (wv + bend) * vec2(0.071, 0.43);
  vec2 g2 = rot2(-0.13) * (wv + bend * 0.3) * vec2(0.29, 1.37);
  vec2 g3 = rot2(0.21) * (wv + bend * 0.1) * vec2(0.93, 4.1);
  float w1 = n3(vec3(g1, 0.31 + uTime * 0.004)).r - 0.5;
  float w2 = n3(vec3(g2.yx, 0.77 - uTime * 0.007)).a - 0.5;
  float w3 = n3(vec3(g3, 0.13 + uTime * 0.012)).r - 0.5;
  float r1 = smoothstep(0.9, 0.12, wfoot), r2 = smoothstep(0.22, 0.03, wfoot), r3 = smoothstep(0.07, 0.010, wfoot);
  vec3 wn = normalize(n + sw * (w1 * 0.22 * r1 + w2 * 0.26 * r2 + w3 * 0.30 * r3) + uAhead * (w2 * 0.16 * r2 + w3 * 0.24 * r3));
  float nh = max(dot(wn, hv), 0.0);
  float wind = 0.45 + 1.1 * n3(M2 * q * 0.006).r;
  float graze = max(dot(n, -d), 0.0);
  float m2 = 0.011 * wind * mix(0.22, 1.0, smoothstep(0.02, 0.40, graze));
  float tan2 = (1.0 - nh * nh) / max(nh * nh, 1e-4);
  float D = exp(-tan2 / m2) / (PI * m2 * pow(max(nh, 1e-3), 4.0));
  float F = 0.02 + 0.98 * pow(1.0 - max(dot(hv, -d), 0.0), 5.0);
  L += (1.0 - land) * sun * smoothstep(-0.02, 0.05, mu) * D * F * 0.25 * mix(0.35, 1.0, cloudShadow(q)) * mix(1.0, smoothstep(0.03, 0.26, graze), smoothstep(60.0, 400.0, t));
  float night = smoothstep(0.02, -0.12, mu);
  if (night > 0.0 && land > 0.0) {
    float c = smoothstep(0.62, 0.86, n3(n * 21.0).a) * smoothstep(0.55, 0.9, n3(n * 160.0).r);
    L += vec3(1.0, 0.62, 0.28) * c * land * night * 0.010;
  }
  return L;
}

vec3 swirl(vec3 n, vec3 c, float size, float turn, out float r) {
  r = length(n - c) / size;
  float a = turn * exp(-r * 1.15);
  return n * cos(a) + cross(c, n) * sin(a) + c * dot(c, n) * (1.0 - cos(a));
}
float weather(vec3 n) {
  vec3 side = normalize(vec3(-uAhead.z, 0.0, uAhead.x));
  float r1, r2;
  vec3 m = swirl(n, normalize(vec3(0.0, 1.0, 0.0) + uAhead * 0.115 + side * 0.105), 0.060, 5.2, r1);
  m = swirl(m, normalize(vec3(0.0, 1.0, 0.0) + uAhead * 0.30 - side * 0.30), 0.120, -4.4, r2);
  vec3 w = n3(m * 0.62 + 0.31).rga - 0.5;
  float broad = n3(m * 0.95 + w * 0.55 + 0.7).a;
  float f = n3(m * 2.3 + w * 1.1 + 0.12).r;
  float front = max(0.0, 1.0 - abs(f - 0.5) * 7.5);
  float wisps = n3(m * 6.5 + w * 2.0).a;
  float curd = n3(m * 21.0 + w * 5.0 + wisps * 0.4).r;
  float eye = exp(-r1 * r1 * 2.2) + 0.8 * exp(-r2 * r2 * 2.2);
  return smoothstep(0.36, 0.66, broad) * (0.34 + 0.62 * wisps) + front * (0.16 + 0.50 * wisps) + 0.34 * eye + (curd - 0.5) * 0.62 - 0.9 * exp(-r1 * r1 * 260.0);
}

vec4 deck(vec3 p, vec3 d, float t, float foot) {
  vec3 q = p + d * t;
  vec3 n = upAt(q);
  float mu = dot(n, uSun);
  float orbit = smoothstep(90.0, 420.0, altitude(p));
  float sys = orbit > 0.0 ? weather(n) : 0.0;
  float near = smoothstep(8.0, 1.0, foot);
  float mid = smoothstep(30.0, 5.0, foot);
  vec3 cv = coverage(q);
  float base = dot(cv, vec3(0.36, 0.40, 0.24));
  vec3 wq = q + (cv - 0.45) * 26.0;
  float e = mix(0.42, n3(M1 * wq * 0.021).g, mid);
  float e2 = mix(0.5, n3(M3 * wq * 0.077 + e).b, near);
  float detail = (e - 0.42) * 0.30 + (e2 - 0.5) * 0.13;
  float body = mix(base + detail, 0.365 + 0.33 * sys + detail * 0.45, orbit * 0.88);
  float dens = smoothstep(mix(0.435, 0.455, orbit), mix(0.60, 0.70, orbit), body);
  vec3 toward = normalize(uSun - n * mu);
  vec3 qs = wq + toward * mix(30.0, 9.0, mid);
  float ahead = dot(coverage(q + toward * 24.0), vec3(0.36, 0.40, 0.24)) + mix(0.0, (n3(M1 * qs * 0.021).g - 0.42) * 0.30, mid) + (e2 - 0.5) * 0.05 * near;
  ahead = mix(ahead, 0.365 + 0.33 * weather(normalize(n + toward * 0.0045)), orbit * 0.88);
  float self = clamp(0.62 + (body - ahead) * 5.0, 0.10, 1.35);
  vec3 sun = sunT(5.0, mu);
  float cb = dot(d, uSun);
  float fw = 0.75 + 1.6 * hg(cb, 0.55) * 2.0;
  vec3 L = sun * smoothstep(-0.03, 0.30, mu) * self * fw * 0.23 + multi(4.0, mu) * 1.7;
  L += sun * smoothstep(-0.05, 0.04, mu) * 0.030 * self;
  return vec4(L, dens * (0.55 + 0.42 * smoothstep(0.47, 0.70, body)));
}

void main() {
  vec3 rd = rayDir();
  vec3 ro = uCam;
  float dn = dither();
  float h0 = altitude(ro);
  vec2 top = sphere(ro, rd, RT - RP);
  float cs = dot(rd, uSun);
  float off = length(rd - uSun * cs);
  float wide = max(0.0048, uPix);
  vec2 sp = vec2(dot(rd - uSun * cs, uR), dot(rd - uSun * cs, uU));
  float spike = glare(sp, 0.036) * uSpikes;
  vec3 sunDisc = cs > 0.0 ? vec3(1.0, 0.95, 0.88) * uSunDisc * (60.0 * smoothstep(wide + uPix, wide - uPix, off) + 5.0 * exp(-off * off / 0.00007) + 0.7 * exp(-off / 0.0060) + 0.012 * exp(-off / 0.045) + 0.30 * spike) : vec3(0.0);
  if (top.y <= 0.0 || top.x > 1e8) { o = vec4(sunDisc * uGain, 1.0); return; }
  float t0 = max(0.0, top.x);
  vec2 g = sphere(ro, rd, 0.0);
  bool ground = g.x > 0.0 && g.x < 1e8 && g.y > 0.0;
  float t1 = ground ? g.x : top.y;
  vec3 L, Th;
  scatter(ro, rd, t0, t1, int(uSteps), dn, uCloud > 0.0 && h0 < 14.0, L, Th);
  vec3 back = vec3(0.0);
  float trans = 0.0;
  if (ground) back = groundColor(ro, rd, t1);
  else trans = 1.0;

  vec2 dk = sphere(ro, rd, 5.0);
  float td = h0 > 5.0 ? dk.x : dk.y;
  if (h0 > 5.0 && !(dk.x > 0.0 && dk.x < 1e8)) td = -1.0;
  if (td > 0.0 && td < 1e8 && (h0 > 5.0 || !ground)) {
    float w = uCloud > 0.0 ? smoothstep(45.0, 95.0, td) : 1.0;
    if (w > 0.0) {
      vec4 c = deck(ro, rd, td, td * uPix);
      float a = c.a * w * (h0 > 5.0 ? 1.0 : smoothstep(400.0, 90.0, td));
      back = mix(back, c.rgb, a);
      trans *= 1.0 - a;
    }
  }
  float space = smoothstep(80.0, 900.0, h0);
  vec3 graded = max(mix(vec3(dot(L, vec3(0.2126, 0.7152, 0.0722))), L, 1.45), vec3(0.0)) * vec3(0.72, 0.98, 1.30);
  vec3 col = back * Th + mix(L, graded, space);
  vec3 beyond = Th * trans;
  if (!ground) col += sunDisc * beyond;

  if (uCirrus > 0.0) {
    vec2 ci = sphere(ro, rd, 9.6);
    float tc = h0 > 9.6 ? ci.x : ci.y;
    if (tc > 0.0 && tc < 260.0 && (h0 > 9.6 || !ground)) {
      vec3 q = ro + rd * tc;
      vec3 s1 = vec3(q.x * 0.6 + q.z * 0.8, 0.0, q.z * 0.6 - q.x * 0.8);
      vec4 w = n3(s1 * vec3(0.006, 1.0, 0.012));
      float fib = n3(vec3(s1.x * 0.009 + w.r * 0.45, 0.3, s1.z * 0.050 + w.a * 0.9)).r * 0.62 + n3(vec3(s1.x * 0.026 + w.a * 0.3, 0.8, s1.z * 0.17 + w.r * 1.3)).r * 0.26 + n3(vec3(s1.x * 0.06, 0.1, s1.z * 0.55 + w.g * 1.7)).r * 0.12;
      float dens = pow(smoothstep(0.40, 0.86, fib + (w.g - 0.45) * 0.50), 1.5) * uCirrus;
      float slant = 1.0 / max(0.10, abs(dot(upAt(q), rd)));
      float a = (1.0 - exp(-dens * 0.11 * min(slant, 6.0))) * smoothstep(0.0, 3.0, tc) * smoothstep(260.0, 60.0, tc);
      vec3 st = sunT(9.6, dot(upAt(q), uSun));
      vec3 c = st * (0.030 + 0.62 * hg(cs, 0.72) + 0.10 * hg(cs, 0.2)) + multi(9.0, uSun.y) * 1.3;
      col = mix(col, c, a);
      beyond *= 1.0 - a;
    }
  }

  if (uCloud > 0.0) {
    vec2 hi = sphere(ro, rd, 7.2);
    vec2 lo = sphere(ro, rd, 1.0);
    bool loHit = lo.x > 0.0 && lo.x < 1e8;
    float a = 0.0, b = 0.0;
    if (h0 > 7.2) { a = hi.x; b = loHit ? lo.x : hi.y; if (hi.x > 1e8 || hi.x < 0.0) b = -1.0; }
    else if (h0 > 1.0) { a = 0.0; b = loHit ? lo.x : hi.y; }
    else { a = lo.y; b = hi.y; if (ground) b = -1.0; }
    b = min(b, 95.0);
    if (b > a) {
      int N = int(uCloudSteps);
      float ct = 1.0;
      vec3 cl = vec3(0.0);
      float depth = 0.0, wsum = 0.0;
      float ph = mix(hg(cs, 0.78) * 0.55 + hg(cs, 0.35) * 0.45, hg(cs, -0.25), 0.22);
      float ph2 = mix(hg(cs, 0.45), hg(cs, -0.15), 0.3);
      float ph3 = 1.0 / (4.0 * PI);
      vec3 amb1 = multi(3.5, uSun.y);
      vec3 sunc = sunT(3.0, uSun.y);
      float grow = 2.05 / float(N);
      float t = a + (0.05 + grow * a) * dn;
      bool dense = false;
      float entry = 0.0;
      for (int i = 0; i < N * 2; i++) {
        if (t > b) break;
        float dt = 0.045 + grow * t;
        float lod = max(0.0, log2(t * uPix * 678.0) - 0.9 + dn);
        vec3 p = ro + rd * t;
        if (!dense) {
          if (cloudDensity(p, false, 0.0) <= 0.0) { t += dt * 2.2; continue; }
          dense = true;
          entry = t;
          t = max(a, t - dt * 1.4);
          p = ro + rd * t;
        }
        float d = cloudDensity(p, true, lod) * (1.0 - smoothstep(50.0, 95.0, t)) * uCloud;
        d *= smoothstep(0.02, 0.35, t);
        float here = t;
        t += dt;
        if (d <= 0.003) { if (here > entry && cloudDensity(p, false, 0.0) <= 0.0) dense = false; continue; }
        float tau = 0.0;
        int LN = int(uLightSteps);
        float s = 0.0;
        float ds = 0.035;
        for (int j = 0; j < LN; j++) {
          s += ds;
          tau += cloudDensity(p + uSun * s, true, lod + 1.0) * ds;
          ds *= 2.15;
        }
        vec3 far = p + uSun * (s + ds * 0.3);
        tau += texture(uCloudVol, cloudCell(far, altitude(far))).g;
        float h = altitude(p);
        float sg = d * 6.5;
        float lt = tau * 6.5;
        float powder = 1.0 - exp(-sg * 0.55 - lt * 0.7);
        vec3 Ls = sunc * (exp(-lt) * ph * mix(0.55, 1.0, powder) + 0.52 * exp(-lt * 0.32) * ph2 + 0.30 * exp(-lt * 0.10) * ph3) * 3.0;
        float hf = smoothstep(1.0, 6.0, h);
        vec3 amb = amb1 * vec3(0.92, 1.08, 1.32) * mix(0.95, 2.3, hf) + sunc * vec3(0.020, 0.014, 0.010) * (1.0 - hf);
        vec3 S = (Ls + amb) * 0.99;
        float a1 = exp(-sg * dt);
        float w = ct * (1.0 - a1);
        cl += w * S;
        depth += w * here;
        wsum += w;
        ct *= a1;
        if (ct < 0.006) break;
      }
      if (wsum > 0.002) {
        depth /= wsum;
        vec3 Lf, Tf;
        scatter(ro, rd, 0.0, depth, 8, 0.5, false, Lf, Tf);
        col = cl * Tf + Lf * wsum + col * ct;
        beyond *= ct;
      }
    }
  }
  if (uFogIn > 0.0) {
    vec3 c = sunT(max(h0, 0.0), dot(upAt(ro), uSun)) * (0.05 + 0.75 * hg(cs, 0.6)) + multi(h0, uSun.y);
    float n = n3(vec3(gl_FragCoord.xy * uPix * 0.4, uTime * 0.9)).r;
    float a = clamp(uFogIn * (0.4 + 1.2 * n), 0.0, 0.96);
    col = mix(col, c, a);
    beyond *= 1.0 - a;
  }
  o = vec4(col * uGain, dot(beyond, vec3(0.2126, 0.7152, 0.0722)));
}`;

const CELLS = 256;
const SLICES = 48;

class AirWorld {
  constructor(shared, screen) {
    this.screen = screen;
    this.trans = target(384, 96);
    this.multiple = target(48, 48);
    const turb = { value: 1 };
    this.turb = turb;
    this.m1 = pass(TRANS, { uTurbidity: turb });
    this.m2 = pass(MULTI, { uTurbidity: turb, uTrans: { value: this.trans.texture } });
    this.uniforms = {
      ...shared, uTurbidity: turb, uTrans: { value: this.trans.texture }, uMulti: { value: this.multiple.texture }, uCam: { value: new T.Vector3() }, uSun: { value: new T.Vector3() },
      uAhead: { value: new T.Vector3() }, uGain: { value: 1 }, uSteps: { value: 24 }, uCloudSteps: { value: 72 }, uLightSteps: { value: 6 }, uCloud: { value: 0 }, uSunDisc: { value: 1 },
      uCirrus: { value: 0 }, uFogIn: { value: 0 }, uCoverShift: { value: 0 }, uSpikes: { value: 0 },
    };
    const { uNoise } = shared;
    this.shape = volume(CELLS, CELLS, SLICES);
    this.lit = volume(CELLS, CELLS, SLICES);
    this.shapePass = pass(CLOUD_SHAPE, { uNoise, uSlice: { value: 0 }, uAhead: this.uniforms.uAhead, uCoverShift: this.uniforms.uCoverShift });
    this.litPass = pass(CLOUD_LIGHT, { uNoise, uSlice: { value: 0 }, uAhead: this.uniforms.uAhead, uCoverShift: this.uniforms.uCoverShift, uSun: this.uniforms.uSun, uTime: { value: 82 }, uCloudVol: { value: this.shape.texture } });
    this.uniforms.uCloudVol = { value: this.lit.texture };
    this.material = pass(FRAG, this.uniforms, { blend: 'over' });
    this.baked = -1;
    this.cloudKey = '';
  }

  update(s, quality) {
    if (this.baked !== s.turbidity) {
      this.baked = s.turbidity;
      this.turb.value = s.turbidity;
      this.screen.draw(this.m1, this.trans);
      this.screen.draw(this.m2, this.multiple);
    }
    const u = this.uniforms;
    u.uCam.value.fromArray(s.cam);
    u.uSun.value.fromArray(s.sun);
    u.uAhead.value.fromArray(s.ahead);
    u.uGain.value = s.gain;
    u.uSteps.value = quality.air;
    u.uCloudSteps.value = quality.cloud;
    u.uLightSteps.value = quality.cloudLight;
    u.uCloud.value = s.cloud;
    u.uSunDisc.value = s.disc;
    u.uCirrus.value = s.cirrus;
    u.uFogIn.value = s.fog;
    u.uCoverShift.value = s.cover;
    u.uSpikes.value = s.spikes;
    if (s.cloud > 0) this.bakeClouds(s);
  }

  bakeClouds(s) {
    const place = [...s.ahead, s.cover].map((v) => v.toFixed(4)).join();
    const key = `${place}|${s.sun.map((v) => v.toFixed(4)).join()}`;
    if (this.cloudKey === key) return;
    if (this.place !== place) {
      this.place = place;
      this.fill(this.shapePass, this.shape);
    }
    this.fill(this.litPass, this.lit);
    this.cloudKey = key;
  }

  fill(material, dest) {
    for (let i = 0; i < SLICES; i++) {
      material.uniforms.uSlice.value = (i + 0.5) / SLICES;
      this.screen.draw(material, dest, i);
    }
  }
}
});
__def("src/worlds/notebook.js", (__exp) => {
Object.defineProperties(__exp, Object.getOwnPropertyDescriptors({ get worldToPage() { return worldToPage; }, get drawNotebook() { return drawNotebook; } }));
const { NOTE, bench } = __req("src/worlds/bench.js");
const { wavelengthRgb } = __req("src/physics/spectrum.js");
const { scaleProfile } = __req("src/director.js");

const T = globalThis.THREE;
const PX = 72;
const W = Math.round(NOTE.halfW * 2 * PX);
const H = Math.round(NOTE.halfD * 2 * PX);

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function worldToPage(x, z) {
  const c = Math.cos(NOTE.yaw);
  const s = Math.sin(NOTE.yaw);
  const dx = x - NOTE.x;
  const dz = z - NOTE.z;
  const u = dx * c - dz * s;
  const v = dx * s + dz * c;
  return [(u + NOTE.halfW) * PX, (v + NOTE.halfD) * PX];
}

function drawNotebook(sunAz, sunEl) {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d');
  const r = rng(1704);
  const ink = 'rgba(38,33,46,';
  const sepia = 'rgba(104,58,34,';
  g.fillStyle = '#f1e8d6';
  g.fillRect(0, 0, W, H);
  g.lineCap = 'round';
  g.lineJoin = 'round';

  const wob = (amp) => (r() + r() + r() - 1.5) * amp;
  const stroke = (pts, width, style) => {
    g.strokeStyle = style;
    g.lineWidth = width;
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
  };
  const line = (x0, y0, x1, y1, width = 2, style = `${ink}0.82)`, jitter = 0.9) => {
    const n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / 26));
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const f = i / n;
      pts.push([x0 + (x1 - x0) * f + wob(jitter), y0 + (y1 - y0) * f + wob(jitter)]);
    }
    stroke(pts, width, style);
  };
  const circle = (x, y, rad, width = 2, style = `${ink}0.8)`, a0 = 0, a1 = Math.PI * 2, squash = 1) => {
    const n = Math.max(12, Math.round(rad * 0.9));
    const pts = [];
    const p = r() * 6;
    for (let i = 0; i <= n; i++) {
      const a = a0 + ((a1 - a0) * i) / n;
      const q = rad * (1 + 0.008 * Math.sin(a * 2 + p));
      pts.push([x + Math.cos(a) * q, y + Math.sin(a) * q * squash]);
    }
    stroke(pts, width, style);
  };
  const text = (s, x, y, size, { font = 'Instrument Serif', italic = true, style = `${ink}0.86)`, align = 'left', angle = 0 } = {}) => {
    g.save();
    g.translate(x, y);
    g.rotate(angle);
    g.font = `${italic ? 'italic ' : ''}${size}px "${font}", serif`;
    g.fillStyle = style;
    g.textAlign = align;
    g.fillText(s, 0, 0);
    g.restore();
  };

  const rich = (parts, x, y, style = `${ink}0.80)`) => {
    let at = x;
    for (const [s, size, dy = 0, pad = 0] of parts) {
      text(s, at + pad, y + dy, size, { style });
      g.font = `italic ${size}px "Instrument Serif", serif`;
      at += pad + g.measureText(s).width;
    }
    return at;
  };

  for (let i = 0; i < 2600; i++) {
    g.fillStyle = `rgba(120,92,52,${0.012 + 0.03 * r()})`;
    g.fillRect(r() * W, r() * H, 1 + r() * 3, 1 + r() * 2);
  }
  const mid = W / 2;
  for (let y = 150; y < H - 60; y += 46) {
    g.fillStyle = 'rgba(86,112,140,0.10)';
    g.fillRect(70, y, mid - 150, 1.4);
    g.fillRect(mid + 80, y, mid - 150, 1.4);
  }

  text('Itinerary of one photon', 92, 116, 62);
  line(94, 136, 560, 133, 1.8, `${sepia}0.7)`);

  const power = (exponent, x, y, size = 37) => {
    const f = (px) => { g.font = `italic ${px}px "Instrument Serif", serif`; };
    f(size);
    const lead = g.measureText('10').width;
    const unit = g.measureText('m').width;
    f(size * 0.66);
    const top = g.measureText(exponent).width;
    const from = x - (lead + top + 9 + unit) / 2;
    const style = `${sepia}0.95)`;
    text('10', from, y, size, { style });
    text(exponent, from + lead + 2, y - size * 0.36, size * 0.66, { style });
    text('m', from + lead + top + 9, y, size, { style });
  };
  const stops = [
    { x: 150, y: 382, name: 'core', scale: '−2' },
    { x: 372, y: 328, name: 'nebula', scale: '17' },
    { x: 610, y: 392, name: 'lens', scale: '20' },
    { x: 826, y: 324, name: 'comet', scale: '4' },
    { x: 640, y: 590, name: 'air', scale: '4' },
    { x: 330, y: 610, name: 'prism', scale: '−1' },
  ];
  const route = (a, b, bow) => {
    const pts = [];
    for (let i = 0; i <= 30; i++) {
      const f = i / 30;
      const nx = -(b[1] - a[1]);
      const ny = b[0] - a[0];
      const k = Math.sin(f * Math.PI) * bow;
      pts.push([a[0] + (b[0] - a[0]) * f + nx * k, a[1] + (b[1] - a[1]) * f + ny * k]);
    }
    for (let i = 0; i < 30; i += 2) stroke([pts[i], pts[i + 1]], 2.4, `${sepia}0.85)`);
  };
  route([196, 280], [318, 250], -0.10);
  route([428, 244], [556, 286], 0.10);
  route([666, 286], [778, 244], -0.12);

  circle(150, 290, 40, 2.4);
  circle(150, 290, 14, 1.6);
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2;
    const q = i % 2 ? 60 : 52;
    line(150 + Math.cos(a) * 45, 290 + Math.sin(a) * 45, 150 + Math.cos(a) * q, 290 + Math.sin(a) * q, 1.6, `${ink}0.6)`, 0.4);
  }
  let wx = 150;
  let wy = 290;
  for (let i = 0; i < 20; i++) {
    const a = r() * 6.28;
    const nx = 150 + Math.max(-30, Math.min(30, wx - 150 + Math.cos(a) * 17));
    const ny = 290 + Math.max(-30, Math.min(30, wy - 290 + Math.sin(a) * 17));
    line(wx, wy, nx, ny, 1.4, `${sepia}0.9)`, 0.2);
    wx = nx;
    wy = ny;
  }
  for (let k = 0; k < 8; k++) circle(372 + wob(56), 236 + wob(40), 12 + r() * 26, 1.3, `${ink}0.38)`, r() * 6, r() * 6 + 3.4);
  for (let k = 0; k < 40; k++) { g.fillStyle = `${ink}0.6)`; g.fillRect(372 + wob(110), 236 + wob(80), 2.2, 2.2); }
  circle(610, 300, 46, 3.2, `${ink}0.85)`);
  circle(610, 300, 50, 1.2, `${ink}0.5)`);
  circle(610, 300, 7, 2);
  line(552, 262, 610, 252, 1.4, `${sepia}0.8)`);
  line(610, 252, 668, 266, 1.4, `${sepia}0.8)`);
  circle(806, 248, 9, 3);
  for (let k = 0; k < 7; k++) line(816, 246 - k * 1.4, 902, 214 - k * 9, 1.3, `${ink}${0.62 - k * 0.05})`, 0.8);
  line(816, 250, 912, 268, 1.8, `${ink}0.75)`);
  line(816, 253, 910, 276, 1.0, `${ink}0.5)`);
  const { land, ray } = bench({ glass: 'N-SF11', incidence: 0, apex: 60, sunAz, sunEl, designEl: sunEl });
  const end = worldToPage(land[0], land[2]);
  const exit = ray.points[ray.points.length - 1];
  const from = worldToPage(exit[0], exit[2]);
  const slope = (end[1] - from[1]) / (end[0] - from[0]);
  const onRay = (x) => [x, end[1] + (x - end[0]) * slope];
  route([842, 392], [762, 516], 0.22);
  circle(640, 700, 190, 2.4, `${ink}0.8)`, Math.PI * 1.22, Math.PI * 1.78);
  circle(640, 700, 202, 1.1, `${ink}0.45)`, Math.PI * 1.21, Math.PI * 1.79);
  for (let k = 0; k < 9; k++) line(550 + k * 22, 538 + Math.abs(k - 4) * 5, 546 + k * 22, 550 + Math.abs(k - 4) * 5, 1.2, `${ink}0.4)`, 0.4);
  route([510, 524], [396, 520], -0.18);
  line(330, 476, 284, 556, 2.6);
  line(284, 556, 376, 556, 2.6);
  line(376, 556, 330, 476, 2.6);
  route([272, 548], onRay(104), 0.13);
  for (let x = 118; x < end[0] - 26; x += 28) stroke([onRay(x), onRay(x + 15)], 2.8, `${sepia}0.85)`);
  circle(end[0], end[1], 17, 2.2, `${ink}0.75)`);
  text('500.7 nm', end[0] - 34, end[1] - 172, 30, { align: 'right', style: `${sepia}0.9)` });
  line(end[0] - 60, end[1] - 160, end[0] - 12, end[1] - 24, 1.3, `${sepia}0.7)`);
  stops.forEach((q) => {
    text(q.name, q.x, q.y, 40, { align: 'center' });
    power(q.scale, q.x, q.y + 40);
  });

  const px = (i) => 676 + i * 290;
  const py = (e) => 1330 - ((e + 2) / 22.5) * 210;
  line(px(0), py(21), px(0), py(-2), 2);
  line(px(0), py(-2), px(1.03), py(-2), 2);
  power('20', 634, py(20) + 10, 28);
  power('−2', 634, py(-2) + 10, 28);
  stroke(scaleProfile().map((e, i) => [px(i / 260), py(e)]), 2.4, `${sepia}0.9)`);
  text('how far away the eye was', px(0.5), 1386, 32, { align: 'center' });

  rich([['θ', 50], ['2', 28, -18, 3], ['=  4GM', 50, 0, 14], ['/ c', 50, 0, 6], ['2', 28, -18, 3], ['·  D', 50, 0, 12], ['ls', 28, 13, 2], ['/ D', 50, 0, 8], ['l', 28, 13, 2], ['D', 50, 0, 6], ['s', 28, 13, 2]], 92, 1126);
  const after = rich([['σ  ∝  λ', 50], ['−4', 30, -20, 4]], 92, 1202);
  text('blue sky, red dusk', after + 34, 1202, 40, { style: `${sepia}0.8)` });
  rich([['β  =  F', 50], ['rad', 28, 13, 3], ['/ F', 50, 0, 10], ['grav', 28, 13, 3]], 92, 1278);

  const b = bench({ glass: 'N-SF11', incidence: 0, apex: 60, sunAz, sunEl, designEl: sunEl });
  const marks = [420, 450, 480, 510, 540, 580, 620, 680];
  for (const nm of marks) {
    const f = b.fan.reduce((best, q) => (Math.abs(q.nm - nm) < Math.abs(best.nm - nm) ? q : best));
    const at = (s) => worldToPage(f.e[0] + f.d[0] * s, f.e[1] + f.d[1] * s);
    const p0 = at(11);
    const p1 = at(40.2);
    line(p0[0], p0[1], p1[0], p1[1], 1.5, `${ink}0.40)`, 0.25);
    const label = at(41.4);
    const lift = { 420: -8, 450: -4, 480: -2, 510: 0, 540: 4, 580: 8, 620: 14, 680: 22 }[nm];
    if (label[0] < W - 40) text(String(nm), label[0] - 50, label[1] + lift - 6, 25, { style: `${ink}0.72)` });
    const c = wavelengthRgb(nm);
    g.fillStyle = `${ink}0.5)`;
    if (c) g.fillRect(p1[0] - 2, p1[1] - 6, 2, 12);
  }

  const X = mid + 96;
  text('Of the refrangibility of rays', X, 116, 56);
  line(X, 136, X + 610, 133, 1.8, `${sepia}0.7)`);
  const ax = X + 150;
  const ay = 206;
  line(ax, ay, ax - 104, ay + 180, 2.6);
  line(ax - 104, ay + 180, ax + 104, ay + 180, 2.6);
  line(ax + 104, ay + 180, ax, ay, 2.6);
  line(ax - 156, ay + 150, ax - 56, ay + 98, 2, `${sepia}0.9)`);
  line(ax - 56, ay + 98, ax + 56, ay + 98, 2, `${sepia}0.9)`);
  [0.30, 0.42, 0.54, 0.66].forEach((q) => line(ax + 56, ay + 98, ax + 176, ay + 98 + 120 * q, 1.5, `${sepia}0.8)`));
  circle(ax, ay, 34, 1.4, `${ink}0.7)`, Math.PI * 0.35, Math.PI * 0.65);
  text('A', ax - 9, ay + 66, 30);
  text('i', ax - 108, ay + 98, 30);
  text('δ', ax + 128, ay + 124, 30);
  text('n sin r = sin i', X + 372, 230, 44);
  text('n² − 1 = Σ  Bλ² / (λ² − C)', X + 372, 296, 44);
  text('violet turns most, red least', X + 372, 356, 34, { style: `${sepia}0.8)` });

  text('index of the dense flint, n(λ)', X, 1066, 44);
  const gx = X + 10;
  const gy = 1300;
  line(gx, gy, gx + 560, gy, 2.2);
  line(gx, gy, gx, gy - 190, 2.2);
  const curve = [];
  for (let i = 0; i <= 60; i++) {
    const nm = 380 + (i / 60) * 360;
    const f = b.fan.reduce((best, q) => (Math.abs(q.nm - nm) < Math.abs(best.nm - nm) ? q : best));
    curve.push([gx + 14 + (i / 60) * 530, gy - 10 - (f.n - 1.75) * 1500]);
  }
  stroke(curve.map(([x, y], i) => [x, i && i < 60 ? (curve[i - 1][1] + y + curve[i + 1][1]) / 3 : y]), 2.6, `${sepia}0.95)`);
  text('n', gx - 34, gy - 160, 36);
  text('λ', gx + 566, gy + 8, 36);
  [400, 500, 600, 700].forEach((nm) => {
    const x = gx + 14 + ((nm - 380) / 360) * 530;
    line(x, gy - 6, x, gy + 7, 1.6);
    text(String(nm), x, gy + 36, 26, { align: 'center' });
  });

  const shade = g.createLinearGradient(mid - 90, 0, mid + 90, 0);
  shade.addColorStop(0, 'rgba(80,58,34,0)');
  shade.addColorStop(0.5, 'rgba(60,42,26,0.55)');
  shade.addColorStop(1, 'rgba(80,58,34,0)');
  g.fillStyle = shade;
  g.fillRect(mid - 90, 0, 180, H);
  for (let i = 0; i < 9; i++) line(mid, 60 + i * 172, mid, 128 + i * 172, 3, 'rgba(226,214,188,0.9)', 0.3);

  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.NoColorSpace;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.magFilter = T.LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.flipY = false;
  return { texture, canvas };
}
});
__def("src/worlds/room.js", (__exp) => {
Object.defineProperties(__exp, Object.getOwnPropertyDescriptors({ get RoomWorld() { return RoomWorld; } }));
const { CAMERA, HASH, NOISE } = __req("src/gl/common.js");
const { pass, target } = __req("src/gl/passes.js");
const { GLASS } = __req("src/physics/prism.js");
const { spectralSamples, xyzToLinearSrgb } = __req("src/physics/spectrum.js");
const { whiteFromSamples } = __req("src/physics/prism.js");
const { PRISM, MULLIONS, WALL_Z, SHUTTER_Z, SHUTTER_TOP, SHUTTER_DEPTH, OPENING, SLIT, NOTE, FAN } = __req("src/worlds/bench.js");
const { drawNotebook } = __req("src/worlds/notebook.js");

const T = globalThis.THREE;
const f = (x) => (Number.isInteger(x) ? x.toFixed(1) : String(x));
const CAUSTIC = { x: -10, z: -46, size: 92 };
const BATCH = 1 << 19;

const COMMON = `
const float WZ = ${f(WALL_Z)};
const float SZ = ${f(SHUTTER_Z)};
const float STOP = ${f(SHUTTER_TOP)};
const float SDEP = ${f(SHUTTER_DEPTH)};
const vec4 OPEN = vec4(${f(OPENING.x0)}, ${f(OPENING.x1)}, ${f(OPENING.y0)}, ${f(OPENING.y1)});
const vec2 MX = vec2(${MULLIONS.map(f).join(', ')});
const vec2 NC = vec2(${f(NOTE.x)}, ${f(NOTE.z)});
const vec2 NH = vec2(${f(NOTE.halfW)}, ${f(NOTE.halfD)});
const float NYC = ${f(Math.cos(NOTE.yaw))};
const float NYS = ${f(Math.sin(NOTE.yaw))};
const float PH = ${f(PRISM.height)};
uniform vec4 uPlanes[13];
uniform vec3 uSell[2];
uniform vec3 uSun;
uniform float uSlitX;
uniform float uSlit;
uniform sampler2D uSpectrum;
vec3 rgbOf(float nm) { return texture(uSpectrum, vec2((nm - 380.0) / 360.0, 0.5)).rgb; }
float index(float nm) {
  float l2 = nm * nm * 1e-6;
  vec3 q = uSell[0] * l2 / (l2 - uSell[1]);
  return sqrt(1.0 + q.x + q.y + q.z);
}
vec2 toPage(vec2 p) { p -= NC; return vec2(p.x * NYC - p.y * NYS, p.x * NYS + p.y * NYC); }
vec2 fromPageDir(vec2 p) { return vec2(p.x * NYC + p.y * NYS, -p.x * NYS + p.y * NYC); }
float pageH(vec2 q) {
  float u = abs(q.x);
  float h = 0.44 - 0.15 * exp(-u * u / 0.55) - 0.10 * exp(-u / 2.6);
  h += 0.05 * sin(u * 0.21) * (q.x > 0.0 ? 1.0 : 0.7);
  h -= 0.10 * smoothstep(9.0, 15.0, u);
  h += 0.012 * sin(q.x * 0.9 + q.y * 0.35) + 0.010 * sin(q.y * 0.8 - q.x * 0.3);
  return h;
}
bool onPage(vec2 q) { return abs(q.x) < NH.x && abs(q.y) < NH.y; }
bool convex(vec3 o, vec3 d, bool inside, out float t, out vec3 n) {
  float a = -1e9, b = 1e9;
  vec3 na = vec3(0.0), nb = vec3(0.0);
  for (int i = 0; i < 11; i++) {
    vec4 p = uPlanes[i];
    float de = dot(p.xyz, d);
    float di = p.w - dot(p.xyz, o);
    if (abs(de) < 1e-7) { if (di < 0.0) return false; continue; }
    float q = di / de;
    if (de < 0.0) { if (q > a) { a = q; na = p.xyz; } }
    else if (q < b) { b = q; nb = p.xyz; }
  }
  if (inside) { t = max(b, 0.0); n = nb; return b < 1e8; }
  t = a; n = na;
  return a < b && a > 1e-4;
}
float fresnelR(float ci, float n1, float n2) {
  float s = n1 / n2 * sqrt(max(0.0, 1.0 - ci * ci));
  if (s >= 1.0) return 1.0;
  float ct = sqrt(1.0 - s * s);
  float rs = (n1 * ci - n2 * ct) / (n1 * ci + n2 * ct);
  float rp = (n1 * ct - n2 * ci) / (n1 * ct + n2 * ci);
  return 0.5 * (rs * rs + rp * rp);
}
float bar(float x, float c, float h, float w) { return smoothstep(-h - w, -h + w, x - c) - smoothstep(h - w, h + w, x - c); }
`;

const PHOTON_VERT = `
precision highp int;
precision highp sampler2D;
in float position;
#define PI 3.14159265358979
${HASH}
${COMMON}
uniform float uBatch;
uniform vec4 uMap;
uniform float uPower;
uniform vec2 uSpan;
out vec3 vC;
void main() {
  int id = gl_VertexID;
  int w = id % 48;
  float k = float(id / 48) + uBatch * ${f(Math.floor(BATCH / 48))};
  vec2 r2 = fract(vec2(0.7548776662, 0.5698402910) * mod(k, 65536.0) + vec2(0.7548776662, 0.5698402910) * 65536.0 * floor(k / 65536.0));
  int g = id / 48;
  vec3 h1 = hash3i(ivec3(g, int(uBatch), 5));
  vec3 h2 = hash3i(ivec3(g, int(uBatch), 11));
  vec3 h3 = hash3i(ivec3(g, int(uBatch), 23));
  float nm = 380.0 + 360.0 * (float(w) + hash3i(ivec3(id, int(uBatch), 3)).x) / 48.0;
  float n = index(nm);
  vec3 sx = normalize(cross(vec3(0.0, 1.0, 0.0), uSun));
  vec3 sy = cross(uSun, sx);
  float rr = 0.00465 * sqrt(h1.y), an = 2.0 * PI * h1.z;
  vec3 d = -normalize(uSun + sx * rr * cos(an) + sy * rr * sin(an));
  vec3 sp = vec3(uSlitX + (r2.x * 2.0 - 1.0) * uSlit, 0.0, SZ);
  sp.y = uSpan.x + r2.y * uSpan.y;
  vec3 o = sp;
  gl_Position = vec4(9.0, 9.0, 0.0, 1.0);
  gl_PointSize = 1.0;
  vC = vec3(0.0);
  float t; vec3 nn;
  if (!convex(o, d, false, t, nn)) return;
  vec3 p = o + d * t;
  float ci = -dot(d, nn);
  bool inside = false;
  if (h2.x < fresnelR(ci, 1.0, n)) d = reflect(d, nn);
  else { d = refract(d, nn, 1.0 / n); inside = true; }
  vec4 roll = vec4(h2.y, h2.z, h3.x, h3.y);
  for (int i = 0; i < 6 && inside; i++) {
    if (!convex(p, d, true, t, nn)) return;
    p += d * t;
    float c = dot(d, nn);
    float R = fresnelR(c, n, 1.0);
    float u = i < 4 ? roll[i] : fract(h3.z * 7.13 + float(i) * 0.37);
    if (u < R) { d = reflect(d, nn); p -= nn * 1e-5; }
    else { d = refract(d, -nn, n); inside = false; }
  }
  if (inside || d.y >= -1e-3) return;
  float t0 = max(0.0, (0.62 - p.y) / d.y);
  vec3 q = p + d * t0;
  float t1 = -p.y / d.y;
  bool hit = false;
  if (p.y > 0.0) {
    float last = t0;
    for (int i = 1; i <= 14; i++) {
      float tt = mix(t0, t1, float(i) / 14.0);
      vec3 s = p + d * tt;
      vec2 pg = toPage(s.xz);
      if (onPage(pg) && s.y < pageH(pg)) {
        float a = last, b = tt;
        for (int j = 0; j < 5; j++) {
          float m = 0.5 * (a + b);
          vec3 e = p + d * m;
          vec2 ep = toPage(e.xz);
          if (onPage(ep) && e.y < pageH(ep)) b = m; else a = m;
        }
        q = p + d * b;
        hit = true;
        break;
      }
      last = tt;
    }
    if (!hit) q = p + d * t1;
  }
  vec2 uv = (q.xz - uMap.xy) / uMap.z;
  if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) return;
  gl_Position = vec4(uv * 2.0 - 1.0, 0.0, 1.0);
  gl_PointSize = 1.0;
  vC = rgbOf(nm) * uPower;
}`;

const PHOTON_FRAG = `
in vec3 vC;
out vec4 o;
void main() { o = vec4(vC, 1.0); }`;

const LIGHT = `
uniform vec3 uSunE;
uniform vec3 uSkyLow;
uniform vec3 uSkyHigh;
uniform vec3 uAmb;
uniform vec4 uFanA[${FAN}];
uniform vec4 uFanB[${FAN}];
uniform vec4 uBeam;
uniform vec4 uBeamDir;
uniform float uTanEl;
uniform sampler2D uCaustic;
uniform vec4 uMap;
uniform float uCausticGain;
uniform float uSlitGain;
uniform sampler2D uPageTex;

float panes(vec3 p, out float below) {
  vec2 s = uSun.xy / uSun.z;
  float dz = WZ - p.z;
  vec2 w = p.xy + s * dz;
  float pen = 0.00465 * abs(dz) / abs(uSun.z) + 0.05;
  float v = bar(w.x, 0.5 * (OPEN.x + OPEN.y), 0.5 * (OPEN.y - OPEN.x), pen) * bar(w.y, 0.5 * (OPEN.z + OPEN.w), 0.5 * (OPEN.w - OPEN.z), pen);
  v *= 1.0 - bar(w.x, MX.x, 1.1, pen);
  v *= 1.0 - bar(w.x, MX.y, 1.1, pen);
  v *= 1.0 - bar(w.y, 50.0, 1.5, pen);
  v *= 1.0 - bar(w.y, 77.0, 1.0, pen);
  float ds = SZ - p.z;
  vec2 q = p.xy + s * ds;
  float pn = 0.00465 * abs(ds) / abs(uSun.z) + 0.03;
  below = p.z > SZ ? 1.0 - smoothstep(STOP - pn, STOP + pn, q.y) : 0.0;
  float slit = bar(q.x, uSlitX, uSlit, pn);
  return v * mix(1.0, slit * uSlitGain, below);
}
float shaft(vec3 p) { float b; return panes(p, b); }
float prismShadow(vec3 p) {
  vec2 rel = p.xz - uBeam.xy;
  float s = dot(rel, uBeamDir.xy);
  float w = dot(rel, uBeamDir.zw);
  float pen = 0.00465 * max(s, 0.0) + 0.02;
  float in1 = smoothstep(uBeam.z - pen, uBeam.z + pen, w) * (1.0 - smoothstep(uBeam.w - pen, uBeam.w + pen, w));
  float hh = 1.0 - smoothstep(-pen, pen, p.y - (PH - s * uTanEl));
  return 1.0 - in1 * hh * smoothstep(-1.4, 0.6, s);
}
vec3 fan(vec3 p, int stride) {
  vec3 c = vec3(0.0);
  if (p.y > PH) return c;
  for (int i = 0; i < ${FAN}; i += stride) {
    vec4 a = uFanA[i];
    vec4 b = uFanB[i];
    vec2 r = p.xz - a.xy;
    float s = dot(r, a.zw);
    if (s < 0.0) continue;
    float w = r.x * -a.w + r.y * a.z;
    float pen = 0.03 + 0.0052 * s;
    float m = smoothstep(-b.w - pen, -b.w + pen, w) * (1.0 - smoothstep(b.w - pen, b.w + pen, w));
    m *= 1.0 - smoothstep(-pen, pen, p.y - (PH - s * uTanEl));
    c += b.rgb * m;
  }
  return c * float(stride);
}
`;

const FRAG = `
${CAMERA}
${HASH}
${NOISE}
${COMMON}
${LIGHT}
out vec4 o;
uniform vec3 uCam;
uniform vec2 uLens;
uniform float uFocus;
uniform float uLambdas;
uniform float uVol;
uniform float uDust;
uniform float uStride;

struct Hit { float t; int id; vec3 n; vec3 q; };

bool box(vec3 ro, vec3 rd, vec3 c, vec3 h, inout Hit hit, int id) {
  vec3 m = 1.0 / rd;
  vec3 k = abs(m) * h;
  vec3 n = m * (ro - c);
  vec3 t1 = -n - k, t2 = -n + k;
  float a = max(max(t1.x, t1.y), t1.z), b = min(min(t2.x, t2.y), t2.z);
  if (a > b || a < 1e-3 || a > hit.t) return false;
  hit.t = a;
  hit.id = id;
  hit.n = -sign(rd) * step(t1.yzx, t1.xyz) * step(t1.zxy, t1.xyz);
  vec3 p = ro + rd * a - c;
  vec3 e = smoothstep(h - 0.32, h, abs(p)) * sign(p);
  hit.n = normalize(hit.n + e * 0.55 * (1.0 - abs(hit.n)));
  hit.q = p;
  return true;
}
bool rbox(vec3 ro, vec3 rd, vec3 c, float a, vec3 h, inout Hit hit, int id) {
  float cs = cos(a), sn = sin(a);
  vec3 o1 = ro - c;
  o1 = vec3(o1.x * cs - o1.z * sn, o1.y, o1.x * sn + o1.z * cs);
  vec3 d1 = vec3(rd.x * cs - rd.z * sn, rd.y, rd.x * sn + rd.z * cs);
  Hit g = hit;
  if (!box(o1, d1, vec3(0.0), h, g, id)) return false;
  hit = g;
  hit.n = vec3(g.n.x * cs + g.n.z * sn, g.n.y, -g.n.x * sn + g.n.z * cs);
  return true;
}
void capsule(vec3 ro, vec3 rd, vec3 a, vec3 b, float r, inout Hit hit, int id) {
  vec3 ba = b - a, oa = ro - a;
  float baba = dot(ba, ba), bard = dot(ba, rd), baoa = dot(ba, oa), rdoa = dot(rd, oa), oaoa = dot(oa, oa);
  float A = baba - bard * bard, B = baba * rdoa - baoa * bard, C = baba * oaoa - baoa * baoa - r * r * baba;
  float h = B * B - A * C;
  if (h < 0.0) return;
  float t = (-B - sqrt(h)) / A;
  float y = baoa + t * bard;
  if (y < 0.0 || y > baba || t < 1e-3 || t > hit.t) return;
  float f = y / baba;
  hit.t = t;
  hit.id = id;
  vec3 p = ro + rd * t;
  hit.n = (p - a - ba * f) / r;
  hit.q = vec3(f, 0.0, 0.0);
}

const vec3 PA = vec3(13.0, 0.36, 15.4);
const vec3 PB = vec3(30.5, 0.36, 13.2);

Hit hitRoom(vec3 ro, vec3 rd) {
  Hit h;
  h.t = 1e6; h.id = 0; h.n = vec3(0.0, 1.0, 0.0); h.q = vec3(0.0);
  if (ro.z < WZ - 4.0 && rd.z < 0.0) { h.id = -1; return h; }
  if (rd.y < 0.0) {
    float t = -ro.y / rd.y;
    vec3 p = ro + rd * t;
    if (t > 1e-3 && p.x > -92.0 && p.x < 128.0 && p.z > WZ + 1.0 && p.z < 74.0) { h.t = t; h.id = 1; h.q = p; }
    float tp = (0.62 - ro.y) / rd.y;
    vec3 a = ro + rd * max(tp, 0.0);
    vec2 pa = toPage(a.xz), pb = toPage(p.xz);
    if (min(pa.x, pb.x) < NH.x + 0.4 && max(pa.x, pb.x) > -NH.x - 0.4 && min(pa.y, pb.y) < NH.y + 0.4 && max(pa.y, pb.y) > -NH.y - 0.4) {
      vec2 o2 = toPage(ro.xz);
      vec2 iv = 1.0 / vec2(rd.x * NYC - rd.z * NYS, rd.x * NYS + rd.z * NYC);
      vec2 sa = (-NH - o2) * iv, sb = (NH - o2) * iv;
      float t0 = max(max(tp, 1e-3), max(min(sa.x, sb.x), min(sa.y, sb.y)) + 1e-4), last = t0;
      float t9 = min(t, min(max(sa.x, sb.x), max(sa.y, sb.y)) - 1e-4);
      if (t9 > t0) for (int i = 0; i <= 28; i++) {
        float tt = mix(t0, t9, float(i) / 28.0);
        vec3 s = ro + rd * tt;
        vec2 q = toPage(s.xz);
        bool in1 = onPage(q) && s.y < pageH(q);
        if (in1) {
          float lo = last, hi = tt;
          for (int j = 0; j < 7; j++) {
            float m = 0.5 * (lo + hi);
            vec3 e = ro + rd * m;
            vec2 eq = toPage(e.xz);
            if (onPage(eq) && e.y < pageH(eq)) hi = m; else lo = m;
          }
          vec3 e = ro + rd * hi;
          vec2 eq = toPage(e.xz);
          float gap = pageH(eq) - e.y;
          h.t = hi;
          h.q = vec3(eq.x, e.y, eq.y);
          vec2 d = NH - abs(eq);
          if (gap > 0.03 && min(d.x, d.y) < 0.05) {
            vec2 sn = d.x < d.y ? vec2(sign(eq.x), 0.0) : vec2(0.0, sign(eq.y));
            vec2 wn = fromPageDir(sn);
            h.n = vec3(wn.x, 0.0, wn.y);
            h.id = 3;
          } else {
            vec2 ep = vec2(0.03, 0.0);
            float dx = (pageH(eq + ep) - pageH(eq - ep)) / 0.06;
            float dz = (pageH(eq + ep.yx) - pageH(eq - ep.yx)) / 0.06;
            vec2 g = fromPageDir(vec2(-dx, -dz));
            h.n = normalize(vec3(g.x, 1.0, g.y));
            h.id = 2;
          }
          break;
        }
        last = tt;
      }
      vec2 cq = toPage((ro + rd * (0.13 - ro.y) / rd.y).xz);
      float tc = (0.13 - ro.y) / rd.y;
      if (tc > 1e-3 && tc < h.t && abs(cq.x) < NH.x + 0.42 && abs(cq.y) < NH.y + 0.42) { h.t = tc; h.id = 4; h.n = vec3(0.0, 1.0, 0.0); h.q = vec3(cq.x, 0.0, cq.y); }
    }
  }
  capsule(ro, rd, PA, PB, 0.36, h, 5);
  rbox(ro, rd, vec3(-49.0, 1.7, -27.0), 0.42, vec3(12.0, 1.7, 8.6), h, 6);
  rbox(ro, rd, vec3(-47.5, 4.9, -27.6), 0.18, vec3(10.4, 1.5, 7.6), h, 7);
  rbox(ro, rd, vec3(-48.6, 7.5, -26.6), 0.62, vec3(8.6, 1.1, 6.2), h, 8);
  if (rd.z < 0.0) {
    float cx = 0.5 * (OPEN.x + OPEN.y);
    float hw = 0.5 * (OPEN.y - OPEN.x);
    float cy = 0.5 * (OPEN.z + OPEN.w), hh = 0.5 * (OPEN.w - OPEN.z);
    float ts = (SZ + 2.0 - ro.z) / rd.z;
    if (ts > -20.0) {
      float sl = uSlitX - uSlit, sr = uSlitX + uSlit;
      float mid = 0.5 * (OPEN.z + STOP), sh = 0.5 * (STOP - OPEN.z);
      box(ro, rd, vec3(0.5 * (OPEN.x - 3.0 + sl), mid, SZ), vec3(0.5 * (sl - OPEN.x + 3.0), sh, SDEP * 0.5), h, 10);
      box(ro, rd, vec3(0.5 * (OPEN.y + 3.0 + sr), mid, SZ), vec3(0.5 * (OPEN.y + 3.0 - sr), sh, SDEP * 0.5), h, 10);
      box(ro, rd, vec3(MX.x, cy, WZ - 1.0), vec3(1.1, hh, 1.6), h, 11);
      box(ro, rd, vec3(MX.y, cy, WZ - 1.0), vec3(1.1, hh, 1.6), h, 11);
      box(ro, rd, vec3(cx, 50.0, WZ - 1.0), vec3(hw, 1.5, 1.8), h, 11);
      box(ro, rd, vec3(cx, 77.0, WZ - 1.0), vec3(hw, 1.0, 1.4), h, 11);
      box(ro, rd, vec3(cx, 0.6, WZ + 3.0), vec3(hw + 5.0, 0.6, 6.0), h, 11);
      box(ro, rd, vec3(OPEN.x - 2.5, cy, WZ), vec3(2.5, hh + 5.0, 3.4), h, 11);
      box(ro, rd, vec3(OPEN.y + 2.5, cy, WZ), vec3(2.5, hh + 5.0, 3.4), h, 11);
      box(ro, rd, vec3(cx, OPEN.w + 2.5, WZ), vec3(hw + 5.0, 2.5, 3.4), h, 11);
    }
    float t = (WZ - ro.z) / rd.z;
    vec3 p = ro + rd * t;
    if (t > 1e-3 && t < h.t) {
      if (p.x > OPEN.x && p.x < OPEN.y && p.y > OPEN.z && p.y < OPEN.w) { h.t = t; h.id = -1; h.q = p; }
      else { h.t = t; h.id = 12; h.n = vec3(0.0, 0.0, 1.0); h.q = p; }
    }
  }
  vec3 inv = 1.0 / rd;
  vec3 lo = vec3(-230.0, -75.0, -1e5), hi = vec3(270.0, 230.0, 330.0);
  vec3 tt = max((lo - ro) * inv, (hi - ro) * inv);
  float t = min(tt.x, min(tt.y, tt.z));
  if (ro.z < WZ && rd.z < 0.0) { if (h.id < 1) h.id = -1; }
  else if (t < h.t && t > 0.0) {
    h.t = t;
    h.id = 13;
    h.n = t == tt.x ? vec3(-sign(rd.x), 0.0, 0.0) : t == tt.y ? vec3(0.0, -sign(rd.y), 0.0) : vec3(0.0, 0.0, -1.0);
    h.q = ro + rd * t;
  }
  return h;
}

vec3 skyView(vec3 rd) {
  float m = smoothstep(-0.05, 0.55, rd.y);
  vec3 c = mix(uSkyLow, uSkyHigh, pow(m, 0.6));
  float cs = max(dot(rd, uSun), 0.0);
  return c * (rd.y < -0.01 ? 0.55 : 1.0) + uSunE * (0.10 * pow(cs, 60.0) + 14.0 * smoothstep(0.99996, 0.999985, cs));
}
vec3 skyFill(vec3 p, vec3 n) {
  vec3 c = vec3(-26.0, 76.0, WZ);
  vec3 d = c - p;
  float r2 = dot(d, d);
  d /= sqrt(r2);
  float up = max(dot(n, d) * 0.86 + 0.14, 0.0) * max(-d.z, 0.0) * 3700.0 / (r2 + 900.0);
  return mix(uSkyHigh, uSkyLow, 0.45) * up * 0.60;
}
float contact(vec3 p, vec3 n) {
  float ao = 1.0;
  vec2 e = abs(toPage(p.xz)) - NH;
  float d = length(max(e, 0.0));
  if (p.y < 0.1) ao *= 1.0 - 0.55 * exp(-d / 0.5) * step(0.001, max(e.x, e.y));
  float pr = length(p.xz);
  ao *= 1.0 - 0.45 * exp(-max(pr - 2.2, 0.0) / 0.9) * exp(-max(p.y, 0.0) / 2.0) * step(0.5, n.y);
  vec3 ba = PB - PA;
  float f = clamp(dot(p - PA, ba) / dot(ba, ba), 0.0, 1.0);
  float pd = length((p - PA - ba * f).xz);
  ao *= 1.0 - 0.6 * exp(-pd * pd / 0.35) * step(0.5, n.y);
  vec2 bk = p.xz - vec2(-49.0, -27.0);
  bk = vec2(bk.x * cos(0.42) - bk.y * sin(0.42), bk.x * sin(0.42) + bk.y * cos(0.42));
  float bd = length(max(abs(bk) - vec2(12.0, 8.6), 0.0));
  if (p.y < 0.1) ao *= 1.0 - 0.75 * exp(-bd / 1.8);
  float wd = p.z - SZ;
  if (p.y < 0.1) ao *= 1.0 - 0.5 * exp(-max(wd, 0.0) / 7.0);
  return ao;
}

vec3 oak(vec2 p, float foot, out float gloss, out vec2 bump) {
  float plank = floor((p.y + 61.0) / 15.5);
  float v = fract((p.y + 61.0) / 15.5);
  vec3 h = hash3i(ivec3(int(plank), 3, 8));
  vec2 g = vec2(p.x + h.x * 170.0, p.y * (h.y > 0.5 ? 1.0 : -1.0) + h.z * 60.0);
  vec4 w = n3(vec3(g.x * 0.0035, g.y * 0.021, h.x));
  float bow = (w.r - 0.5) * 9.0 + (n3(vec3(g.x * 0.011, g.y * 0.05, h.y)).a - 0.5) * 2.4;
  float ring = (g.y + bow) * (1.15 + 0.5 * h.z);
  float fr = fract(ring);
  float late = smoothstep(0.25, 0.92, fr) * (1.0 - smoothstep(0.92, 1.0, fr));
  float fade = smoothstep(0.55, 0.10, foot);
  late = mix(0.42, late, fade);
  float fine = n3(vec3(g.x * 0.018, g.y * 0.75, 0.3 + h.x)).r;
  float streak = n3(vec3(g.x * 0.006, g.y * 0.23, 0.6 + h.y)).a;
  float pore = 0.0;
  vec2 pc = vec2(g.x * 0.62 + 7.0 * hash3i(ivec3(int(floor(g.y * 19.0)), 4, int(plank))).x, g.y * 19.0);
  vec3 ph = hash3i(ivec3(ivec2(floor(pc)), int(plank)));
  vec2 pf = fract(pc) - vec2(0.5, 0.5);
  pore = step(0.60, ph.x) * smoothstep(0.5, 0.12 + 0.3 * ph.z, abs(pf.x)) * smoothstep(0.36, 0.08, abs(pf.y + (ph.y - 0.5) * 0.4)) * (1.0 - late * 0.8) * smoothstep(0.055, 0.018, foot);
  float ray = smoothstep(0.66, 0.80, n3(vec3(g.x * 0.055, g.y * 0.16, 0.12 + h.z)).b) * 0.4 * h.y;
  vec3 light = vec3(0.47, 0.285, 0.135), dark = vec3(0.225, 0.115, 0.047);
  vec3 c = mix(light, dark, late * 0.62 + (fine - 0.5) * 0.55 + (streak - 0.5) * 0.75);
  c *= 0.82 + 0.32 * h.z;
  c = mix(c, vec3(0.60, 0.40, 0.21), ray);
  c = mix(c, vec3(0.075, 0.036, 0.015), pore * 0.85);
  float seam = min(v, 1.0 - v) * 15.5;
  float s = smoothstep(max(0.055, foot), 0.02, seam);
  c *= 1.0 - 0.85 * s;
  gloss = clamp(0.75 - pore * 0.6 - s * 0.7 + (fine - 0.5) * 0.3, 0.05, 1.0);
  bump = vec2((fine - 0.5) * 0.008 + (w.g - 0.45) * 0.03, (late - 0.4) * 0.020 + (fine - 0.5) * 0.10 + pore * 0.05 + (0.5 - v) * s * 0.5);
  return c;
}

vec3 windowGloss(vec3 p, vec3 r, float rough) {
  if (r.z >= -1e-3) return vec3(0.0);
  float t = (WZ - p.z) / r.z;
  vec3 q = p + r * t;
  float w = 0.4 + rough * t;
  float a = bar(q.x, 0.5 * (OPEN.x + OPEN.y), 0.5 * (OPEN.y - OPEN.x), w) * bar(q.y, 0.5 * (STOP + OPEN.w), 0.5 * (OPEN.w - STOP), w);
  a *= 1.0 - 0.9 * bar(q.x, MX.x, 1.1, w) * clamp(1.6 / w, 0.0, 1.0);
  a *= 1.0 - 0.9 * bar(q.x, MX.y, 1.1, w) * clamp(1.6 / w, 0.0, 1.0);
  a *= 1.0 - 0.9 * bar(q.y, 50.0, 1.5, w) * clamp(1.6 / w, 0.0, 1.0);
  a *= 1.0 - 0.9 * bar(q.y, 77.0, 1.0, w) * clamp(1.6 / w, 0.0, 1.0);
  float slit = bar(q.x, uSlitX, uSlit, w * 0.6) * bar(q.y, 0.5 * (OPEN.z + STOP), 0.5 * (STOP - OPEN.z), w) * clamp(uSlit * 2.0 / w, 0.0, 1.0);
  return mix(uSkyLow, uSkyHigh, smoothstep(40.0, 110.0, q.y) * 0.8) * a + uSkyLow * 1.4 * slit;
}

vec3 caustic(vec2 p) {
  vec2 uv = (p - uMap.xy) / uMap.z;
  if (any(lessThan(uv, vec2(0.002))) || any(greaterThan(uv, vec2(0.998)))) return vec3(0.0);
  vec2 e = vec2(0.75 / float(textureSize(uCaustic, 0).x));
  vec3 c = texture(uCaustic, uv).rgb * 0.28;
  c += (texture(uCaustic, uv + e).rgb + texture(uCaustic, uv - e).rgb + texture(uCaustic, uv + vec2(e.x, -e.y)).rgb + texture(uCaustic, uv + vec2(-e.x, e.y)).rgb) * 0.11;
  vec2 e2 = e * 2.2;
  c += (texture(uCaustic, uv + vec2(e2.x, 0.0)).rgb + texture(uCaustic, uv - vec2(e2.x, 0.0)).rgb + texture(uCaustic, uv + vec2(0.0, e2.y)).rgb + texture(uCaustic, uv - vec2(0.0, e2.y)).rgb) * 0.07;
  return max(c, vec3(0.0)) * uCausticGain * uSunE;
}

vec3 surface(vec3 ro, vec3 rd, Hit h, bool detail) {
  vec3 p = ro + rd * h.t;
  vec3 n = h.n;
  float foot = h.t * uPix / max(0.12, abs(dot(n, rd)));
  if (h.id == -1) return skyView(rd);
  vec3 alb = vec3(0.5);
  float ks = 0.0, rough = 0.2;
  vec3 direct = vec3(0.0);
  vec3 spectral = vec3(0.0);
  float below;
  if (h.id == 1) {
    float gloss; vec2 bump;
    alb = oak(p.xz, foot, gloss, bump);
    n = normalize(vec3(bump.x, 1.0, bump.y));
    ks = 0.045 * gloss;
    rough = mix(0.16, 0.05, gloss);
    spectral = caustic(p.xz) * (1.0 + (n.x * 0.9 + n.z * 0.2) * 3.0);
  } else if (h.id == 2) {
    vec2 uv = (h.q.xz + NH) / (2.0 * NH);
    vec3 ink = texture(uPageTex, uv).rgb;
    float fib = n3(vec3(h.q.xz * 0.21, 0.2)).r - 0.5;
    float fib2 = n3(vec3(h.q.xz * vec2(0.9, 0.6), 0.7)).a - 0.5;
    alb = pow(ink, vec3(2.2)) * (0.96 + 0.10 * fib);
    float fd = smoothstep(0.12, 0.02, foot);
    n = normalize(n + vec3(fib * 0.030 + fib2 * 0.030 * fd, 0.0, fib2 * 0.030 * fd));
    ks = 0.012;
    rough = 0.4;
    spectral = caustic(p.xz) * clamp(1.0 + (n.x - h.n.x) * -6.0, 0.6, 1.5) + uAmb * PI * vec3(1.30, 1.06, 0.76);
  } else if (h.id == 3) {
    float leaf = 0.5 + 0.5 * sin(h.q.y * 150.0 + n3(vec3(h.q.xz * 0.05, h.q.y)).r * 8.0);
    alb = vec3(0.80, 0.72, 0.58) * mix(0.72, 1.0, mix(0.6, leaf, smoothstep(0.05, 0.01, foot)));
    spectral = fan(p, 1) * uSunE * max(dot(n, vec3(-0.995, 0.0, 0.05)), 0.0);
  } else if (h.id == 4) {
    alb = vec3(0.090, 0.034, 0.020);
    ks = 0.03;
    rough = 0.25;
    spectral = caustic(p.xz) * 0.8;
  } else if (h.id == 5) {
    float f1 = h.q.x;
    alb = f1 < 0.10 ? (f1 < 0.022 ? vec3(0.05) : vec3(0.62, 0.42, 0.24)) : f1 > 0.93 ? vec3(0.60, 0.46, 0.22) : vec3(0.33, 0.055, 0.030);
    ks = 0.05;
    rough = 0.08;
    vec3 ax = normalize(PB - PA);
    float hx = atan(dot(n, cross(ax, vec3(0.0, 1.0, 0.0))), n.y);
    float st = PI / 3.0;
    float hh = (floor(hx / st) + 0.5) * st;
    n = normalize(mix(n, cos(hh) * vec3(0.0, 1.0, 0.0) + sin(hh) * cross(ax, vec3(0.0, 1.0, 0.0)), 0.75));
    spectral = caustic(p.xz) * 0.5;
  } else if (h.id >= 6 && h.id <= 8) {
    alb = h.id == 6 ? vec3(0.055, 0.075, 0.095) : h.id == 7 ? vec3(0.20, 0.052, 0.032) : vec3(0.20, 0.15, 0.085);
    float edge = h.id == 6 ? 1.7 : h.id == 7 ? 1.5 : 1.1;
    if (abs(n.y) < 0.5 && abs(h.q.y) < edge - 0.28 && h.q.x > (h.id == 6 ? -11.5 : h.id == 7 ? -9.9 : -8.1)) alb = vec3(0.62, 0.52, 0.38) * (0.75 + 0.25 * sin(h.q.y * 60.0));
    ks = 0.03;
    rough = 0.25;
  } else if (h.id == 10) {
    float half1 = p.x < uSlitX ? 0.5 * (uSlitX - uSlit - OPEN.x + 3.0) : 0.5 * (OPEN.y + 3.0 - uSlitX - uSlit);
    float leafs = 2.0;
    float lx = fract((h.q.x + half1) / (2.0 * half1) * leafs);
    float wx = min(lx, 1.0 - lx) * 2.0 * half1 / leafs;
    float wy = min(p.y - OPEN.z, STOP - p.y);
    float panel = smoothstep(3.0, 3.25, wx) * smoothstep(4.0, 4.25, wy) * step(0.5, n.z);
    float v = fract(p.y / 2.9);
    alb = vec3(0.150, 0.135, 0.115) * (0.8 + 0.4 * n3(vec3(p.x * 0.12, p.y * 0.012, 0.4)).r);
    alb *= mix(1.0, 0.35 + 0.75 * smoothstep(0.0, 0.5, v), panel);
    alb *= 1.0 - 0.7 * smoothstep(0.35, 0.0, abs(wx - 3.0)) * step(0.5, n.z) - 0.6 * smoothstep(0.18, 0.0, wx) * step(0.5, n.z);
    spectral += (uSkyLow * (0.9 * smoothstep(0.86, 0.985, v) + 0.12 * smoothstep(0.45, 0.95, v)) * 9.0) * panel;
    ks = 0.025;
    rough = 0.3;
  } else if (h.id == 11) {
    alb = vec3(0.20, 0.185, 0.16) * (0.85 + 0.3 * n3(p * 0.06).r);
    ks = 0.03;
    rough = 0.2;
  } else if (h.id == 12) {
    float pl = n3(vec3(p.xy * 0.012, 0.3)).r * 0.6 + n3(vec3(p.xy * 0.06, 0.6)).a * 0.4;
    alb = vec3(0.30, 0.275, 0.235) * (0.75 + 0.5 * pl);
  } else if (h.id == 13) {
    alb = vec3(0.24, 0.215, 0.18);
    if (n.y > 0.5) alb = vec3(0.10, 0.055, 0.028);
  }
  float s = panes(p + n * 0.02, below);
  float nl = max(dot(n, uSun), 0.0);
  float sh = prismShadow(p);
  direct = uSunE * s * sh * nl;
  float ao = contact(p, h.n);
  vec3 amb = (skyFill(p, n) + uAmb * (0.7 + 0.3 * n.y)) * ao;
  vec3 col = alb / PI * (direct + spectral + amb * PI);
  if (ks > 0.0) {
    vec3 r = reflect(rd, n);
    float F = ks + (1.0 - ks) * pow(1.0 - max(dot(n, -rd), 0.0), 5.0) * (1.0 - rough) * 0.75;
    col += F * (windowGloss(p, r, rough) + uAmb * 0.6) * mix(0.5, 1.0, ao);
    vec3 hv = normalize(uSun - rd);
    float a2 = rough * rough * 0.5 + 0.0006;
    float nh = max(dot(n, hv), 0.0);
    float D = a2 / (PI * pow(nh * nh * (a2 - 1.0) + 1.0, 2.0));
    col += uSunE * s * sh * nl * D * F * 0.25 / max(0.15, dot(n, -rd) + nl);
  }
  return col;
}

vec3 radiance(vec3 ro, vec3 rd) {
  Hit h = hitRoom(ro, rd);
  return surface(ro, rd, h, false);
}

vec3 faceDust(vec3 p, vec3 n) {
  float d = n3(vec3(p.x + p.z, p.y, p.x - p.z) * 0.6).b;
  float g = smoothstep(0.62, 0.9, n3(p * 1.7).r) * 0.7 + 0.12 * d;
  vec3 e = uSunE * shaft(p) * max(dot(n, uSun), 0.0);
  return e * g * 0.010;
}

vec3 rounded(vec3 p, vec3 rd, vec3 n) {
  vec3 m = vec3(0.0);
  for (int i = 0; i < 11; i++) {
    vec4 q = uPlanes[i];
    m += q.xyz * exp(-abs(q.w - dot(q.xyz, p)) / 0.045);
  }
  m = normalize(m);
  return dot(m, rd) < -0.04 ? m : n;
}

vec3 glass(vec3 ro, vec3 rd, float t, vec3 face) {
  vec3 p = ro + rd * t;
  vec3 n = rounded(p, rd, face);
  float ci = -dot(rd, n);
  float R0 = fresnelR(ci, 1.0, index(560.0));
  vec3 col = R0 * radiance(p + n * 1e-3, reflect(rd, n));
  col += faceDust(p, face);
  float rim = 1.0 - smoothstep(0.90, 0.999, dot(n, face));
  vec3 hv = normalize(uSun - rd);
  col += uSunE * shaft(p) * (rim * 0.05 + 0.5 * pow(max(dot(n, hv), 0.0), 90.0)) * (0.05 + R0);
  col += rim * R0 * uSkyLow * 0.8;
  int L = int(uLambdas);
  float jitter = fract(uSeed * 0.61803398875);
  for (int i = 0; i < L; i++) {
    float nm = 400.0 + 290.0 * (float(i) + jitter) / float(L);
    float ni = index(nm);
    vec3 weight = rgbOf(nm) * 290.0 / 360.0;
    vec3 q = p;
    vec3 d = refract(rd, n, 1.0 / ni);
    float w = 1.0 - R0;
    vec3 sum = vec3(0.0);
    for (int b = 0; b < 5; b++) {
      float tt; vec3 nn;
      if (!convex(q, d, true, tt, nn)) break;
      q += d * tt;
      if (nn.y < -0.5) {
        vec3 a = oak(q.xz, 0.05, R0, R0 > 2.0 ? sumDummy() : gBump) * 0.0;
        sum += w * a;
        break;
      }
      float c = dot(d, nn);
      float R = fresnelR(c, ni, 1.0);
      if (R < 0.995) sum += w * (1.0 - R) * radiance(q + nn * 1e-3, refract(d, -nn, ni));
      w *= R;
      if (w < 0.03) break;
      d = reflect(d, nn);
      q -= nn * 1e-4;
    }
    col += weight * sum;
  }
  return max(col, vec3(0.0));
}

void main() {
  vec3 rd = rayDir();
  vec3 ro = uCam;
  if (uLens.x > 0.0) {
    float a = TAU * dither();
    float r = sqrt(fract(pixelStart(1) + uSeed * 0.75487766)) * uLens.x;
    vec3 fp = ro + rd * (uFocus / dot(rd, uF));
    ro += (uR * cos(a) + uU * sin(a)) * r;
    rd = normalize(fp - ro);
  }
  Hit h = hitRoom(ro, rd);
  float t; vec3 n;
  bool prism = convex(ro, rd, false, t, n) && t < h.t;
  vec3 col;
  float alpha = 0.0;
  float far = h.t;
  if (prism) { col = glass(ro, rd, t, n); far = t; }
  else if (h.id == -1) {
    float R = 0.03 + 0.6 * pow(1.0 - abs(rd.z), 5.0);
    col = uAmb * R;
    alpha = 1.0 - R;
  } else col = surface(ro, rd, h, true);

  if (uDust > 0.0) {
    float dn = dither();
    float cs = dot(rd, uSun);
    float ph = 0.72 * hg(cs, 0.72) + 0.28 * hg(cs, 0.0);
    float zEnd = rd.z < 0.0 ? min(far, (WZ - ro.z) / rd.z) : far;
    float tMax = min(max(zEnd, 0.0), 230.0);
    int N = int(uVol);
    vec3 vol = vec3(0.0);
    float dt = tMax / float(N);
    for (int i = 0; i < N; i++) {
      vec3 p = ro + rd * (float(i) + dn) * dt;
      if (p.y < 0.0 || p.z < WZ) continue;
      float haze = 0.55 + 0.9 * n3(p * 0.011 + vec3(uTime * 0.0025, -uTime * 0.0012, 0.0)).r;
      float below;
      float v = panes(p, below);
      if (p.z > SZ) v *= 1.0 - below;
      vol += uSunE * v * haze * dt;
    }
    vec2 rp = ro.xz - uBeam.xy;
    float w0 = dot(rp, uBeamDir.zw), wd = dot(rd.xz, uBeamDir.zw);
    float hw = uSlit * abs(uBeamDir.z);
    if (abs(wd) > 1e-5) {
      float a = (-hw - w0) / wd, b = (hw - w0) / wd;
      float lo = max(min(a, b), 0.0), hi = min(max(a, b), tMax);
      if (hi > lo) {
        vec3 acc = vec3(0.0);
        for (int i = 0; i < 4; i++) {
          vec3 p = ro + rd * mix(lo, hi, (float(i) + dn) / 4.0);
          if (p.z < SZ || p.y < 0.0) continue;
          vec2 q = p.xy + uSun.xy / uSun.z * (SZ - p.z);
          float v = (1.0 - smoothstep(STOP - 0.4, STOP + 0.4, q.y)) * smoothstep(OPEN.z - 0.2, OPEN.z + 0.2, q.y);
          float haze = 0.35 + 1.3 * n3(p * 0.030 + vec3(uTime * 0.006, -uTime * 0.003, 0.0)).r;
          acc += v * haze * prismShadow(p) * mix(7.0, 2.0, smoothstep(8.0, 40.0, p.y));
        }
        vol += uSunE * acc * uSlitGain * (hi - lo) * 0.25;
      }
    }
    vol *= ph;
    if (rd.y < -0.01 || ro.y < PH) {
      float a = rd.y < 0.0 ? max(0.0, (PH - ro.y) / rd.y) : 0.0;
      float b = min(far, rd.y < 0.0 ? -ro.y / rd.y : tMax);
      if (b > a) {
        int M = max(4, N / 2);
        float ds = (b - a) / float(M);
        vec3 vf = vec3(0.0);
        for (int i = 0; i < M; i++) {
          vec3 p = ro + rd * (a + (float(i) + dn) * ds);
          if (p.x < 0.0) continue;
          vf += fan(p, int(uStride)) * ds;
        }
        vol += uSunE * vf * (0.72 * hg(rd.x, 0.45) + 0.28 / (4.0 * PI)) * 2.4;
      }
    }
    col += max(vol, vec3(0.0)) * uDust;
    alpha *= exp(-tMax * uDust * 2.0);
  }
  o = vec4(col, alpha);
}`.replace(/        vec3 a = oak\(q\.xz[^\n]*\n        sum \+= w \* a;\n/, `        float gl0; vec2 bp;
        sum += w * oak(q.xz, 0.05, gl0, bp) / PI * (caustic(q.xz) + uAmb * 0.8);
`);

const MOTE_VERT = `
precision highp int;
precision highp sampler2D;
in vec3 position;
in vec4 seed;
#define PI 3.14159265358979
#define TAU 6.28318530717959
${COMMON}
${LIGHT}
uniform mat4 uViewProj;
uniform vec3 uCam;
uniform vec3 uF;
uniform vec2 uJit;
uniform float uTime;
uniform float uFocus;
uniform float uPxPerRad;
uniform float uAperture;
uniform float uMote;
out vec3 vC;
out float vSoft;
float hgv(float c, float g) { float g2 = g * g; return (1.0 - g2) / (4.0 * PI * pow(max(1e-4, 1.0 + g2 - 2.0 * g * c), 1.5)); }
void main() {
  vec3 p = position;
  float t = uTime;
  p += vec3(sin(t * 0.21 * seed.x + seed.y * TAU) * 1.6 + sin(t * 0.53 + seed.z * TAU) * 0.5, sin(t * 0.17 * seed.z + seed.x * TAU) * 1.3, cos(t * 0.19 * seed.y + seed.w * TAU) * 1.5);
  p.y += -0.18 * (t - 85.0) * (0.4 + seed.w);
  p.y = mod(p.y, 74.0) + 0.4;
  vec3 d = p - uCam;
  float z = dot(d, uF);
  gl_Position = uViewProj * vec4(d, 1.0);
  gl_Position.xy += uJit * gl_Position.w;
  vC = vec3(0.0);
  gl_PointSize = 1.0;
  vSoft = 0.0;
  if (z < 1.5 || p.z < WZ + 2.0) { gl_Position = vec4(9.0, 9.0, 0.0, 1.0); return; }
  float cs = dot(normalize(d), uSun);
  vec3 L = uSunE * shaft(p) * prismShadow(p) * (0.72 * hgv(cs, 0.72) + 0.28 * hgv(cs, 0.0));
  if (p.y < PH && p.x > 0.0) L += uSunE * max(fan(p, 1), vec3(0.0)) * 0.30;
  float coc = uAperture * abs(z - uFocus) / (z * uFocus) * uPxPerRad;
  float r = 0.012 * (0.5 + seed.w) / z * uPxPerRad;
  float size = max(1.0, 0.7 + r + coc);
  float tw = 0.45 + 0.55 * sin(t * (1.0 + 3.0 * seed.x) + seed.y * 40.0);
  gl_PointSize = min(size * 2.6, 44.0);
  vSoft = clamp(1.2 / size, 0.02, 1.0);
  float area = 0.012 * 0.012 * (0.5 + seed.w) / (z * z) * uPxPerRad * uPxPerRad;
  vC = L * uMote * tw * area / (size * size) / (1.0 + pow(size / 7.0, 2.0));
}`;

const MOTE_FRAG = `
in vec3 vC;
in float vSoft;
out vec4 o;
void main() {
  float r = length(gl_PointCoord * 2.0 - 1.0);
  float a = exp(-r * r * 3.6) * smoothstep(1.0, 0.8, r) * 1.7;
  o = vec4(vC * a, 1.0);
}`;

class RoomWorld {
  constructor(shared, screen, sun) {
    this.screen = screen;
    const { texture } = drawNotebook(sun.az, sun.el);
    this.page = texture;
    const list = spectralSamples(360);
    const white = whiteFromSamples(list);
    const mean = list.reduce((s, q) => s + q.xyz[1], 0) / list.length;
    const spectrum = new Float32Array(360 * 4);
    list.forEach((q, i) => xyzToLinearSrgb(q.xyz).forEach((v, k) => { spectrum[i * 4 + k] = v / mean / white[k]; }));
    const st = new T.DataTexture(spectrum, 360, 1, T.RGBAFormat, T.FloatType);
    st.minFilter = T.LinearFilter;
    st.magFilter = T.LinearFilter;
    st.needsUpdate = true;
    const common = {
      uPlanes: { value: Array.from({ length: 13 }, () => new T.Vector4()) }, uSell: { value: [new T.Vector3(), new T.Vector3()] }, uSun: { value: new T.Vector3() },
      uSlitX: { value: 0 }, uSlit: { value: SLIT }, uSpectrum: { value: st },
    };
    const light = {
      uSunE: { value: new T.Vector3() }, uSkyLow: { value: new T.Vector3() }, uSkyHigh: { value: new T.Vector3() }, uAmb: { value: new T.Vector3() },
      uFanA: { value: Array.from({ length: FAN }, () => new T.Vector4()) }, uFanB: { value: Array.from({ length: FAN }, () => new T.Vector4()) },
      uBeam: { value: new T.Vector4() }, uBeamDir: { value: new T.Vector4() }, uTanEl: { value: 0.1 }, uCaustic: { value: null }, uMap: { value: new T.Vector4(CAUSTIC.x, CAUSTIC.z, CAUSTIC.size, 0) },
      uCausticGain: { value: 1 }, uSlitGain: { value: 1 }, uPageTex: { value: this.page },
    };
    this.uniforms = {
      ...shared, ...common, ...light, uCam: { value: new T.Vector3() }, uLens: { value: new T.Vector2() }, uFocus: { value: 50 }, uLambdas: { value: 6 }, uVol: { value: 16 }, uDust: { value: 0 }, uStride: { value: 2 },
    };
    this.material = pass(FRAG, this.uniforms, { blend: 'over' });

    this.size = 0;
    this.photonUniforms = { ...common, uMap: light.uMap, uBatch: { value: 0 }, uPower: { value: 1 }, uSpan: { value: new T.Vector2(6.6, 14.6) } };
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(new Uint8Array(BATCH), 1));
    g.boundingSphere = new T.Sphere(new T.Vector3(), 1e9);
    const points = new T.Points(g, pass(PHOTON_FRAG, this.photonUniforms, { blend: 'add', vertex: PHOTON_VERT }));
    points.frustumCulled = false;
    this.photonScene = new T.Scene();
    this.photonScene.add(points);
    this.key = '';
    this.batches = 0;

    const n = 5200;
    const pos = new Float32Array(n * 3);
    const seed = new Float32Array(n * 4);
    let a = 77;
    const r = () => { a = (Math.imul(a, 1664525) + 1013904223) >>> 0; return a / 4294967296; };
    for (let i = 0; i < n; i++) {
      const lane = i % 3;
      const z = -60 + 118 * r();
      const x = lane === 0 ? -24.5 + (z + 57) * 0.404 + (r() - 0.5) * 3.2 : -75 + 150 * r();
      pos.set([x, 74 * r(), z], i * 3);
      seed.set([r(), r(), r(), r()], i * 4);
    }
    const mg = new T.BufferGeometry();
    mg.setAttribute('position', new T.BufferAttribute(pos, 3));
    mg.setAttribute('seed', new T.BufferAttribute(seed, 4));
    this.moteUniforms = {
      ...common, ...light, uViewProj: { value: new T.Matrix4() }, uCam: this.uniforms.uCam, uF: shared.uF, uJit: shared.uJit, uTime: shared.uTime, uFocus: this.uniforms.uFocus,
      uPxPerRad: { value: 1000 }, uAperture: { value: 0 }, uMote: { value: 1 },
    };
    const motes = new T.Points(mg, pass(MOTE_FRAG, this.moteUniforms, { blend: 'add', vertex: MOTE_VERT }));
    motes.frustumCulled = false;
    this.motes = new T.Scene();
    this.motes.add(motes);
  }

  photons(b, wanted, perFrame, size) {
    const u = this.photonUniforms;
    if (this.size !== size) {
      this.map?.dispose();
      this.map = target(size, size, { type: T.FloatType });
      this.size = size;
      this.key = '';
    }
    if (this.key !== b.key) {
      this.key = b.key;
      this.batches = 0;
      this.screen.renderer.setRenderTarget(this.map);
      this.screen.renderer.setClearColor(0x000000, 0);
      this.screen.renderer.clear();
    }
    const todo = Math.min(perFrame, wanted - this.batches);
    for (let i = 0; i < todo; i++) {
      u.uBatch.value = this.batches;
      this.screen.renderer.setRenderTarget(this.map);
      this.screen.renderer.render(this.photonScene, this.screen.camera);
      this.batches += 1;
    }
    this.uniforms.uCaustic.value = this.map.texture;
  }

  update(s, quality, film) {
    const u = this.uniforms;
    const b = s.bench;
    b.prism.planes.forEach((p, i) => u.uPlanes.value[i].set(p.n[0], p.n[1], p.n[2], p.d));
    const g = GLASS[b.glass];
    u.uSell.value[0].fromArray(g.B);
    u.uSell.value[1].fromArray(g.C);
    u.uSun.value.fromArray(b.sun);
    u.uSlitX.value = b.slitX;
    u.uSunE.value.fromArray(s.sunE);
    u.uSkyLow.value.fromArray(s.skyLow);
    u.uSkyHigh.value.fromArray(s.skyHigh);
    u.uAmb.value.fromArray(s.ambient);
    b.fan.forEach((q, i) => {
      u.uFanA.value[i].set(q.e[0], q.e[1], q.d[0], q.d[1]);
      u.uFanB.value[i].set(...q.rgb.map((v) => v * q.lit * s.spectrum), q.half);
    });
    u.uBeam.value.set(b.through[0], b.through[1], b.silhouette[0], b.silhouette[1]);
    u.uBeamDir.value.set(b.flat[0], b.flat[1], b.perp[0], b.perp[1]);
    u.uTanEl.value = b.tanEl;
    u.uCam.value.fromArray(s.cam);
    u.uFocus.value = s.focus;
    u.uLens.value.set(quality.dof ? s.aperture : 0, 0);
    u.uLambdas.value = quality.room;
    u.uVol.value = quality.roomVol;
    u.uStride.value = quality.fan;
    u.uDust.value = s.dust;
    this.moteUniforms.uAperture.value = s.aperture;
    this.moteUniforms.uMote.value = s.motes;
    this.photonUniforms.uSpan.value.set(56 * b.tanEl - 0.4, PRISM.height + 10 * b.tanEl + 0.8);
    u.uSlitGain.value = s.beam;
    this.photons(b, quality.photons, film ? quality.photons : 1, quality.causticMap);
    const emitted = Math.max(1, this.batches) * BATCH;
    const area = 2 * SLIT * this.photonUniforms.uSpan.value.y * Math.abs(b.dir[2]);
    const texel = (CAUSTIC.size / this.size) ** 2;
    this.photonUniforms.uPower.value = 1;
    u.uCausticGain.value = s.spectrum * area / emitted / texel;
  }
}
});
__def("src/engine.js", (__exp) => {
Object.defineProperties(__exp, Object.getOwnPropertyDescriptors({ get QUALITY() { return QUALITY; }, get Engine() { return Engine; } }));
const { Screen, target } = __req("src/gl/passes.js");
const { bakeNoise } = __req("src/gl/noise.js");
const { Post } = __req("src/gl/post.js");
const { Thread, Spark, IceGrain } = __req("src/gl/thread.js");
const { StarWorld } = __req("src/worlds/star.js");
const { NebulaWorld } = __req("src/worlds/nebula.js");
const { SkyWorld } = __req("src/worlds/sky.js");
const { CometWorld } = __req("src/worlds/comet.js");
const { AirWorld } = __req("src/worlds/air.js");
const { RoomWorld } = __req("src/worlds/room.js");
const { direct, SOURCE_BASIS, DEFAULTS, SUN_AZ, SUN_EL } = __req("src/director.js");

const T = globalThis.THREE;

const QUALITY = {
  low: { scale: 0.6, star: 34, nebula: 40, far: 0.7, comet: 26, air: 14, cloud: 44, cloudLight: 1, room: 3, roomVol: 10, fan: 3, dof: false, photons: 12, causticMap: 1024 },
  medium: { scale: 0.75, star: 44, nebula: 56, far: 0.95, comet: 34, air: 18, cloud: 60, cloudLight: 2, room: 4, roomVol: 14, fan: 2, dof: false, photons: 20, causticMap: 1024 },
  high: { scale: 1.0, star: 56, nebula: 76, far: 1.45, comet: 44, air: 24, cloud: 84, cloudLight: 2, room: 5, roomVol: 20, fan: 2, dof: true, photons: 32, causticMap: 1536 },
  cinema: { scale: 1.0, star: 72, nebula: 104, far: 1.45, comet: 60, air: 32, cloud: 128, cloudLight: 3, room: 6, roomVol: 28, fan: 1, dof: true, photons: 96, causticMap: 2048 },
};

const halton = (i, b) => {
  let f = 1;
  let r = 0;
  while (i > 0) {
    f /= b;
    r += f * (i % b);
    i = Math.floor(i / b);
  }
  return r;
};

const SHUTTER = 0.5 / 30;

class Engine {
  constructor(canvas) {
    this.renderer = new T.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
    this.renderer.autoClear = false;
    this.renderer.toneMapping = T.NoToneMapping;
    this.renderer.outputColorSpace = T.LinearSRGBColorSpace;
    this.renderer.debug.checkShaderErrors = true;
    const gl = this.renderer.getContext();
    if (!(gl instanceof WebGL2RenderingContext) || !gl.getExtension('EXT_color_buffer_float')) throw new Error('WebGL2 with float render targets is required');
    gl.getExtension('OES_texture_float_linear');
    gl.getExtension('EXT_float_blend');
    this.screen = new Screen(this.renderer);
    this.post = new Post(this.screen);
    this.viewProj = new T.Matrix4();
    this.quality = QUALITY.high;
    this.params = { ...DEFAULTS };
    this.rig = { yaw: 0, pitch: 0, zoom: 1 };
    this.count = 0;
    this.film = false;
  }

  async init(progress = () => {}) {
    const step = async (label, fn) => {
      progress(label);
      await new Promise((r) => setTimeout(r, 0));
      return fn();
    };
    this.noise = await step('Condensing noise', () => bakeNoise(this.screen));
    this.shared = {
      uR: { value: new T.Vector3() }, uU: { value: new T.Vector3() }, uF: { value: new T.Vector3() }, uTan: { value: new T.Vector2() },
      uJit: { value: new T.Vector2() }, uPix: { value: 0.001 }, uSeed: { value: 0 }, uFine: { value: 0 }, uTime: { value: 0 }, uNoise: { value: this.noise },
    };
    const m = new T.Matrix3();
    const { R, U, F } = SOURCE_BASIS;
    m.set(R[0], U[0], F[0], R[1], U[1], F[1], R[2], U[2], F[2]);
    this.sky = await step('Scattering stars', () => new SkyWorld(this.shared, F));
    this.star = await step('Igniting the core', () => new StarWorld(this.shared));
    this.nebula = await step('Carving the nebula', () => new NebulaWorld(this.shared, this.screen, this.noise, m));
    this.comet = await step('Freezing the comet', () => new CometWorld(this.shared, this.screen));
    this.air = await step('Filling the sky', () => new AirWorld(this.shared, this.screen));
    this.room = await step('Polishing the prism', () => new RoomWorld(this.shared, this.screen, { az: SUN_AZ, el: SUN_EL }));
    this.thread = new Thread(this.shared);
    this.trail = new Thread(this.shared);
    this.spark = new Spark(this.shared);
    this.ice = new IceGrain(this.shared);
  }

  resize(width, height, scale = 1) {
    const w = Math.max(16, Math.round(width * scale));
    const h = Math.max(16, Math.round(height * scale));
    if (this.width === width && this.height === height && this.w === w && this.h === h) return;
    this.width = width;
    this.height = height;
    this.w = w;
    this.h = h;
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(width, height, false);
    this.hdr?.dispose();
    this.hdr = target(w, h);
    this.post.resize(w, h);
    this.count = 0;
    this.last = null;
  }

  setView(s, w, h, view = s) {
    const u = this.shared;
    u.uF.value.fromArray(view.F);
    u.uR.value.fromArray(view.R);
    u.uU.value.fromArray(view.U);
    u.uTan.value.set(view.tan[0], view.tan[1]);
    u.uPix.value = (2 * view.tan[1]) / h;
    const { F, R, U, tan } = view;
    const n = 1e-4;
    const f = 1e5;
    const a = -(f + n) / (f - n);
    const bz = (-2 * f * n) / (f - n);
    this.viewProj.set(
      R[0] / tan[0], R[1] / tan[0], R[2] / tan[0], 0,
      U[0] / tan[1], U[1] / tan[1], U[2] / tan[1], 0,
      -F[0] * a, -F[1] * a, -F[2] * a, bz,
      F[0], F[1], F[2], 0,
    );
  }

  async probe() {
    const s = this.state;
    if (!s?.nebula || this.probing) return null;
    this.probing = true;
    if (!this.probeTarget) {
      this.probeTarget = target(1, 1, { type: T.FloatType });
      this.probePixel = new Float32Array(4);
    }
    const view = s.nebula.offscreen ? s.nebula.view : s;
    this.setView(s, 1, 1, { ...view, tan: [1e-5, 1e-5] });
    this.nebula.update(s.nebula, this.quality);
    this.screen.draw(this.nebula.probeMaterial, this.probeTarget);
    await this.renderer.readRenderTargetPixelsAsync(this.probeTarget, 0, 0, 1, 1, this.probePixel);
    this.probing = false;
    return { tau: -Math.log(Math.max(1e-5, this.probePixel[3])) };
  }

  drawScene(scene, dest) {
    this.renderer.setRenderTarget(dest);
    this.renderer.render(scene, this.screen.camera);
  }

  sample(t, index, seed, reuse = false) {
    const s = direct(t, { params: this.params, rig: this.rig, aspect: this.width / this.height });
    const q = this.quality;
    const u = this.shared;
    const jx = index === 0 && seed === 0 ? 0 : halton(index + 1, 2) - 0.5;
    const jy = index === 0 && seed === 0 ? 0 : halton(index + 1, 3) - 0.5;
    u.uTime.value = t;
    u.uSeed.value = index + seed;

    if (s.nebula?.offscreen && !(reuse && this.nebTarget)) {
      const size = Math.min(1536, Math.round(this.height * q.far));
      if (!this.nebTarget || this.nebTarget.width !== size) {
        this.nebTarget?.dispose();
        this.nebTarget = target(size, size);
      }
      this.setView(s, size, size, s.nebula.view);
      u.uJit.value.set((2 * jx) / size, (2 * jy) / size);
      this.renderer.setRenderTarget(this.nebTarget);
      this.renderer.setClearColor(0x000000, 1);
      this.renderer.clear();
      this.drawNebula(s, this.nebTarget, (this.h / 804) * (s.tan[1] / this.h) / (s.nebula.view.tan[1] / size));
      this.sky.uniforms.uNeb.value = this.nebTarget.texture;
    }

    this.setView(s, this.w, this.h);
    u.uJit.value.set((2 * jx) / this.w, (2 * jy) / this.h);
    this.sky.update(s.sky);
    this.screen.draw(this.sky.material, this.hdr);
    if (s.star && !(s.nebula && !s.nebula.offscreen)) this.drawStar(s);
    if (s.nebula && !s.nebula.offscreen) {
      this.drawNebula(s, this.hdr, this.h / 804);
      if (s.star) this.drawStar(s);
    }
    if (s.thread) {
      this.thread.update(s.thread, this.viewProj, [2 / this.w, 2 / this.h]);
      this.drawScene(this.thread.scene, this.hdr);
    }
    if (s.air && s.air.visible) {
      this.air.update(s.air, this.quality);
      this.setView(s, this.w, this.h);
      this.screen.draw(this.air.material, this.hdr);
    }
    if (s.room) this.drawRoom(s);
    if (s.comet) this.drawComet(s);
    if (s.photon) this.drawPhoton(s.photon);
    return s;
  }

  drawPhoton(p) {
    if (p.grain) {
      this.ice.update(p.grain, this.viewProj, this.h);
      this.drawScene(this.ice.scene, this.hdr);
    }
    const size = Math.hypot(p.head[0], p.head[1], p.head[2]);
    const trail = p.trail ?? p.power;
    if (p.points.length > 1 && trail > 0.002) {
      const points = p.points.map(([x, y, z, g]) => [x, y, z, g * trail * 2.4]);
      this.trail.update({ points, color: p.color, width: 0.0021 * size * (this.state?.tan?.[1] ?? 0.25) * 4 }, this.viewProj, [2 / this.w, 2 / this.h]);
      this.drawScene(this.trail.scene, this.hdr);
    }
    this.spark.update(p, this.viewProj, this.h);
    this.drawScene(this.spark.scene, this.hdr);
  }

  drawComet(s) {
    this.comet.update(s.comet, this.quality);
    this.screen.draw(this.comet.material, this.hdr);
    if (s.comet.grains > 0.001) {
      this.comet.grainUniforms.uViewProj.value.copy(this.viewProj);
      this.comet.grainUniforms.uPxPerRad.value = 1 / this.shared.uPix.value;
      this.drawScene(this.comet.grains, this.hdr);
    }
  }

  drawRoom(s) {
    this.room.update(s.room, this.quality, this.film);
    this.setView(s, this.w, this.h);
    this.screen.draw(this.room.material, this.hdr);
    this.room.moteUniforms.uViewProj.value.copy(this.viewProj);
    this.room.moteUniforms.uPxPerRad.value = 1 / this.shared.uPix.value;
    this.drawScene(this.room.motes, this.hdr);
  }

  drawStar(s) {
    this.star.update(s.star, this.quality);
    this.screen.draw(this.star.material, this.hdr);
  }

  drawNebula(s, dest, pointScale) {
    this.nebula.update(s.nebula, this.quality);
    this.screen.draw(this.nebula.material, dest);
    this.nebula.starUniforms.uViewProj.value.copy(this.viewProj);
    this.nebula.starUniforms.uPxScale.value = Math.max(0.6, pointScale);
    this.drawScene(this.nebula.scene, dest);
  }

  steps(t, base, cap = 96) {
    const at = (x) => direct(x, { params: this.params, rig: this.rig, aspect: this.width / this.height });
    const a = at(t - SHUTTER / 2);
    const b = at(t + SHUTTER / 2);
    const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
    const swing = Math.hypot(dot(b.F, a.R) / a.tan[0], dot(b.F, a.U) / a.tan[0], dot(b.R, a.U) * 0.6) * this.w * 0.5;
    let slide = 0;
    if (a.comet && b.comet && a.comet.grains > 0.001) {
      const move = Math.hypot(...a.comet.cam.map((v, k) => b.comet.cam[k] - v));
      slide = ((move / Math.max(2, a.comet.d * 0.35)) / a.tan[0]) * this.w * 0.5;
    }
    const span = Math.min(this.w * 0.5, this.h);
    if (a.star && b.star && a.star.d > 60) slide += Math.abs(Math.log(b.star.d / a.star.d)) * span * Math.min(1, 60 / a.star.d / a.tan[1]);
    if (a.nebula && b.nebula && !a.nebula.offscreen) slide += Math.hypot(...a.nebula.cam.map((v, k) => b.nebula.cam[k] - v)) / Math.max(0.12, a.nebula.d) * span * 0.5;
    if (a.air && b.air && a.air.cloud > 0) slide += Math.hypot(...a.air.cam.map((v, k) => b.air.cam[k] - v)) / Math.max(1.2, a.air.h - 6) / a.tan[0] * this.w * 0.5;
    const least = Math.round(base * (a.star?.inside > 0.002 ? 1.75 : a.room && t > 89 ? 2.5 : 1));
    return Math.min(cap, Math.max(least, Math.ceil((swing + slide) * 1.1)));
  }

  live(t) {
    this.beat = ((this.beat ?? 0) + 1) % 1024;
    this.shared.uFine.value = 0;
    const s = this.sample(t, (this.beat % 16) + 1, 0, this.beat % 2 === 1);
    const near = this.last && Math.abs(this.last.t - t) < 0.12;
    this.post.resolve(this.hdr, s, near ? this.last : null, 0.86);
    this.last = { t, R: s.R, U: s.U, F: s.F, tan: s.tan };
    this.present(s, this.beat);
    return s;
  }

  render(t, { samples = 1, adaptive = false, shutter = true, progressive = false, frame = 0, target: dest = null } = {}) {
    if (!progressive) this.count = 0;
    this.shared.uFine.value = 1;
    if (adaptive) samples = this.steps(t, samples);
    let state;
    for (let i = 0; i < samples; i++) {
      const dt = shutter && samples > 1 ? ((i + 0.5) / samples - 0.5) * SHUTTER : 0;
      const st = this.sample(t + dt, progressive ? this.count : i, progressive ? 0 : frame * 7);
      if (i === samples >> 1 || !state) state = st;
      this.count += 1;
      this.post.add(this.hdr, this.count, st.soft);
    }
    this.present(state, frame, dest);
    return state;
  }

  present(state, frame, dest = null) {
    this.post.finish(dest, {
      exposure: state.exposure, tight: state.bloom.tight, veil: state.bloom.veil, vignette: state.vignette, grain: 1.1, frame,
      fade: state.fade, aspect: this.width / this.height, upscale: this.w < this.width,
    });
    this.state = state;
  }
}
});
__def("src/telemetry.js", (__exp) => {
Object.defineProperties(__exp, Object.getOwnPropertyDescriptors({ get sup() { return sup; }, get sci() { return sci; }, get length() { return length; }, get photonWavelength() { return photonWavelength; }, get telemetry() { return telemetry; } }));
const { STAR, meanFreePathAt, opticalDepthToSurface, scatteringCount, quadraticLimbDarkening } = __req("src/physics/star.js");
const { henyeyGreenstein, extinctionRatio, extinctionMagnitudes, LINES } = __req("src/physics/nebula.js");
const { imagePositions, totalMagnification, massFromLength } = __req("src/physics/lens.js");
const { grainFromBeta, tailSeparation, netAcceleration } = __req("src/physics/comet.js");
const { airmass, opticalDepthToSpace, rayleighRatio, miePhase } = __req("src/physics/atmosphere.js");
const { bandName, wavelengthRgb } = __req("src/physics/spectrum.js");
const { AU, LIGHT_YEAR, M_SUN, RAD, clamp, mix } = __req("src/physics/constants.js");
const { smooth } = __req("src/timeline.js");
const { SCATTER, RULER, dot, radiusFraction } = __req("src/director.js");

const SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹', '.': '·' };
const sup = (n) => String(n).split('').map((c) => SUP[c] ?? c).join('');

function sci(v, digits = 2) {
  if (!Number.isFinite(v)) return '∞';
  if (v === 0) return '0';
  const e = Math.floor(Math.log10(Math.abs(v)));
  if (e >= -2 && e < 4) return v.toFixed(Math.max(0, digits - e));
  return `${(v / 10 ** e).toFixed(digits)} × 10${sup(e)}`;
}

function length(m) {
  if (m >= LIGHT_YEAR * 0.1) return `${sci(m / LIGHT_YEAR, 2)} ly`;
  if (m >= AU * 0.1) return `${sci(m / AU, 2)} au`;
  if (m >= 1e3) return `${sci(m / 1e3, 2)} km`;
  if (m >= 1) return `${sci(m, 2)} m`;
  if (m >= 1e-2) return `${(m * 100).toFixed(1)} cm`;
  if (m >= 1e-3) return `${(m * 1e3).toFixed(1)} mm`;
  return `${sci(m, 2)} m`;
}

function photonWavelength(t) {
  if (t < 10.6) {
    const f = radiusFraction(t);
    const kelvin = 10 ** mix(Math.log10(2.1e7), Math.log10(11000), f ** 1.6);
    return { nm: 2.897771955e6 / kelvin, kelvin };
  }
  return { nm: mix(263.4, LINES.oIII, smooth(10.6, 18.5, t)), kelvin: 11000 };
}

const memo = new Map();
const once = (key, fn) => {
  if (!memo.has(key)) {
    if (memo.size > 400) memo.clear();
    memo.set(key, fn());
  }
  return memo.get(key);
};
const deg = (r) => r / RAD;
const r2 = (v, n = 2) => (Number.isFinite(v) ? v.toFixed(n) : '—');

function telemetry(state, params, probe = {}) {
  const t = state.t;
  const id = ['core', 'nebula', 'lens', 'comet', 'air', 'prism'][state.phase];
  const { nm, kelvin } = photonWavelength(t);
  const out = { id, nm, band: bandName(nm), rgb: nm > 380 && nm < 740 ? wavelengthRgb(nm) : null, rows: [], equation: '', note: '' };
  const row = (label, value, unit = '') => out.rows.push({ label, value, unit });

  if (id === 'core') {
    const f = radiusFraction(t);
    const free = meanFreePathAt(f) / params.coreDensity;
    const seen = SCATTER.filter((s) => s.t <= t).length;
    if (t < 10.6) {
      out.equation = '⟨R²⟩ = N ℓ²';
      row('Mean free path ℓ', length(free));
      row('Optical depth to surface τ', sci(once(`tau${f.toFixed(3)}`, () => opticalDepthToSurface(f)) * params.coreDensity));
      row('Scatterings to escape N', sci(scatteringCount(STAR.radius, STAR.coreMeanFreePath / params.coreDensity)));
      row('Scatterings shown', String(seen));
      row('Radiation temperature', `${sci(kelvin)} K`);
    } else {
      const d = state.star?.d ?? 70;
      const mu = Math.sqrt(Math.max(0, 1 - Math.min(1, 60 / d) ** 2));
      out.equation = 'I(μ) = I₀ [1 − u₁(1−μ) − u₂(1−μ)²]';
      row('Mean free path ℓ', 'free flight');
      row('Limb darkening at μ = 0.3', r2(quadraticLimbDarkening(0.3), 2));
      row('Horizon angle cosine μ', r2(mu, 3));
      row('Photosphere', '11,000 K');
      row('Altitude', length(Math.max(0, d - 60) * RULER.star));
    }
  } else if (id === 'nebula') {
    const tau = probe.tau ?? NaN;
    const toStar = state.nebula ? state.sky.source.dir : [0, 0, 1];
    const c = -dot(toStar, state.F);
    out.equation = 'I = I₀ e^−τ ,  p(θ) ∝ (1 − g²) / (1 + g² − 2g cos θ)^³ᐟ²';
    row('Sight-line optical depth τ', r2(tau));
    row('Extinction A', r2(extinctionMagnitudes(tau)), 'mag');
    row('Reddening 486 : 656 nm', r2(extinctionRatio(LINES.hBeta, params.extinctionRv) / extinctionRatio(LINES.hAlpha, params.extinctionRv)));
    row('Phase function p(θ)', r2(henyeyGreenstein(-c, params.scatteringG)));
    row('Lines in view', 'Hα 656, [O III] 501', 'nm');
  } else if (id === 'lens') {
    const L = state.sky.lens;
    const beta = Math.acos(clamp(dot(L.dir, state.sky.source.dir), -1, 1));
    const u = beta / Math.max(L.thetaE, 1e-9);
    const [plus, minus] = imagePositions(beta, L.thetaE);
    out.equation = 'β = θ − θ_E² / θ ,  α̂ = 4GM / c²b';
    row('Lens mass M', `${sci(massFromLength(L.length * RULER.galaxy) / M_SUN, 1)} M☉`);
    row('Einstein radius θ_E', `${r2(deg(L.thetaE))}°`);
    row('Source offset β', `${r2(deg(beta))}°`);
    row('Image positions θ₊, θ₋', `${r2(deg(plus), 1)}°, ${r2(deg(minus), 1)}°`);
    row('Total magnification μ', u < 0.004 ? '> 250' : r2(totalMagnification(u)));
    row('Deflection α̂ at the ring', `${r2(deg(L.length / (L.thetaE * L.dist)))}°`);
    out.note = 'This is the mass of a cluster of galaxies in one dark body, chosen so the ring is wide enough to see.';
  } else if (id === 'comet') {
    const beta = params.dustBeta;
    out.equation = 'β = F_rad / F_grav = 0.57 Q / ρa';
    row('Radiation-pressure ratio β', r2(beta));
    row('Grain radius a', r2(grainFromBeta(beta)), 'µm');
    row('Net solar pull on grain', r2(netAcceleration(AU, beta) * 1e3), 'mm s⁻²');
    row('Dust to ion tail angle', `${r2(deg(once(`sep${beta}|${params.windAngle}`, () => tailSeparation(beta, 1e10, -params.windAngle * RAD))), 1)}°`);
    row('Solar-wind aberration', `${r2(params.windAngle, 1)}°`);
    row('Range to nucleus', length(state.comet.d * RULER.comet));
  } else if (id === 'air') {
    const h = state.air?.h ?? 1;
    const el = state.air?.localSun ?? params.sunElevation;
    const key = `${h > 100 ? 100 : h.toFixed(1)}|${el.toFixed(1)}|${params.turbidity}`;
    const tau = once(key, () => (h >= 100 ? null : opticalDepthToSpace(h, el, 200, params.turbidity)));
    const ground = once(`g${el.toFixed(1)}|${params.turbidity}`, () => opticalDepthToSpace(0.01, Math.max(el, 0.05), 300, params.turbidity));
    const cs = dot(state.F, state.air?.sun ?? [0, 1, 0]);
    out.equation = 'σ_R ∝ λ⁻⁴ ,  I = I₀ e^−τ(λ)';
    row('Altitude', length(h * 1e3));
    row('Sun elevation at the ground', `${r2(el, 1)}°`);
    row('Air mass at sea level', el > -0.5 ? r2(airmass(el), 1) : 'night side');
    row('τ to the Sun, 440 / 680 nm', tau ? (Number.isFinite(tau[0]) ? `${r2(tau[2])} / ${r2(tau[0])}` : 'eclipsed') : 'vacuum');
    row('Same at sea level', el > 0 ? `${r2(ground[2])} / ${r2(ground[0])}` : 'night side');
    row('Rayleigh ratio 440 : 680', r2(rayleighRatio(440, 680)));
    row('Mie phase toward Sun', r2(miePhase(cs)));
  } else {
    const b = state.room?.bench;
    out.equation = 'n₁ sin θ₁ = n₂ sin θ₂ ,  n² = 1 + Σ Bλ² / (λ² − C)';
    if (b) {
      row('Glass', b.glass);
      row('Index at 500.7 nm', r2(b.nPhoton, 4));
      row('Incidence θ₁', `${r2(b.incidenceDeg, 1)}°`);
      if (b.transmitted) {
        row('Deviation δ', `${r2(b.deviationDeg, 1)}°`);
        row('Minimum at this slope', `${r2(b.minimumDeviationDeg, 1)}°`);
        row('Dispersion Δθ, visible', `${r2(b.dispersionDeg)}°`);
        row('Fresnel transmission', `${(b.throughput * 100).toFixed(0)} %`);
      } else {
        row('Critical angle', `${r2(deg(Math.asin(1 / b.nEff)), 1)}°`);
        row('Exit face', 'total internal reflection');
        out.note = 'No spectrum leaves this prism directly. Narrow the apex angle to let the light out.';
      }
    }
  }
  return out;
}
});
__def("src/ui/diagram.js", (__exp) => {
Object.defineProperties(__exp, Object.getOwnPropertyDescriptors({ get Diagram() { return Diagram; } }));
const { SCATTER } = __req("src/director.js");
const { imagePositions } = __req("src/physics/lens.js");
const { grainPosition } = __req("src/physics/comet.js");
const { opticalDepthToSpace, ATMOSPHERE } = __req("src/physics/atmosphere.js");
const { henyeyGreenstein } = __req("src/physics/nebula.js");
const { wavelengthRgb } = __req("src/physics/spectrum.js");
const { sellmeier } = __req("src/physics/prism.js");
const { AU, RAD, clamp } = __req("src/physics/constants.js");
const { radiusFraction } = __req("src/director.js");
const { dot } = __req("src/director.js");

const INK = 'rgba(244,236,220,';
const GOLD = '#efc074';
const css = (rgb, gain = 1) => {
  const m = Math.max(...rgb, 1e-6);
  return `rgb(${rgb.map((v) => Math.round(255 * clamp((v / m) * gain, 0, 1) ** (1 / 2.2))).join(',')})`;
};

class Diagram {
  constructor(canvas) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.cache = new Map();
  }

  once(key, fn) {
    if (!this.cache.has(key)) {
      if (this.cache.size > 80) this.cache.clear();
      this.cache.set(key, fn());
    }
    return this.cache.get(key);
  }

  size() {
    const r = this.canvas.getBoundingClientRect();
    const d = Math.min(2, devicePixelRatio || 1);
    const w = Math.max(10, Math.round(r.width * d));
    const h = Math.max(10, Math.round(r.height * d));
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    this.g.setTransform(d, 0, 0, d, 0, 0);
    this.g.clearRect(0, 0, r.width, r.height);
    this.g.lineCap = 'round';
    this.g.lineJoin = 'round';
    this.g.font = '13px "IBM Plex Sans Condensed", sans-serif';
    return [r.width, r.height];
  }

  path(pts, style, width = 1, dash = null) {
    const g = this.g;
    g.strokeStyle = style;
    g.lineWidth = width;
    g.setLineDash(dash ?? []);
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
    g.setLineDash([]);
  }

  dot(x, y, r, style) {
    this.g.fillStyle = style;
    this.g.beginPath();
    this.g.arc(x, y, r, 0, 7);
    this.g.fill();
  }

  ring(x, y, r, style, width = 1) {
    this.g.strokeStyle = style;
    this.g.lineWidth = width;
    this.g.beginPath();
    this.g.arc(x, y, r, 0, 7);
    this.g.stroke();
  }

  label(s, x, y, align = 'left', style = `${INK}0.94)`) {
    this.g.fillStyle = style;
    this.g.textAlign = align;
    this.g.fillText(s, x, y);
  }

  draw(id, state, params, readout) {
    const [w, h] = this.size();
    this[id]?.(w, h, state, params, readout);
  }

  core(w, h, s) {
    const cx = w * 0.36;
    const cy = h * 0.52;
    const R = h * 0.43;
    const f = radiusFraction(s.t);
    for (let i = 1; i <= 5; i++) this.ring(cx, cy, (R * i) / 5, `${INK}${i === 5 ? 0.6 : 0.16})`);
    const pts = SCATTER.map(({ t, w: v }) => {
      const q = radiusFraction(t) * R;
      const a = Math.atan2(v[1], v[0]) * 0.55 + t * 0.12 - 0.9;
      return { t, x: cx + Math.cos(a) * q, y: cy + Math.sin(a) * q };
    }).filter((p) => p.t >= -0.2);
    const seen = pts.filter((p) => p.t <= s.t);
    const next = pts[seen.length];
    if (seen.length && next) {
      const l = seen[seen.length - 1];
      const k = clamp((s.t - l.t) / (next.t - l.t), 0, 1);
      seen.push({ x: l.x + (next.x - l.x) * k, y: l.y + (next.y - l.y) * k });
    }
    if (!next && pts.length) seen.push({ x: cx + R * 1.5, y: seen[seen.length - 1].y - 10 });
    this.path(seen.map((p) => [p.x, p.y]), GOLD, 1.3);
    seen.slice(0, -1).forEach((p) => this.dot(p.x, p.y, 1.8, GOLD));
    const l = seen[seen.length - 1];
    if (l) this.dot(l.x, l.y, 3, '#fff');
    const x0 = w * 0.70;
    this.label('Random walk', x0, 24);
    this.label(`r / R  ${f.toFixed(2)}`, x0, h - 40);
    this.label(f < 1 ? 'still scattering' : 'free flight', x0, h - 22, 'left', GOLD);
  }

  nebula(w, h, s, params, r) {
    const cx = w * 0.30;
    const cy = h * 0.54;
    const R = h * 0.34;
    const g = this.g;
    const grad = g.createRadialGradient(cx, cy, 2, cx, cy, R);
    grad.addColorStop(0, 'rgba(120,205,220,0.42)');
    grad.addColorStop(0.55 * clamp(params.hardness, 0.4, 1.5), 'rgba(110,190,200,0.22)');
    grad.addColorStop(1, 'rgba(240,96,82,0.34)');
    g.fillStyle = grad;
    g.beginPath();
    g.arc(cx, cy, R, 0, 7);
    g.fill();
    this.ring(cx, cy, R, 'rgba(240,120,100,0.8)', 1.2);
    this.dot(cx, cy, 2.6, '#fff');
    this.label('Strömgren sphere', 12, 18);
    const o = s.nebula?.cam ?? [0, 0, 1];
    const k = Math.min(1.45, Math.hypot(o[0], o[2])) / Math.max(1e-6, Math.hypot(o[0], o[2]));
    const ex = cx + o[0] * k * R;
    const ey = cy + o[2] * k * R;
    const L = Math.hypot(s.F[0], s.F[2]);
    this.path([[ex, ey], [ex + (s.F[0] / L) * R * 2.1, ey + (s.F[2] / L) * R * 2.1]], GOLD, 1.2, [3, 4]);
    this.dot(ex, ey, 3, GOLD);
    const px = w * 0.76;
    const py = h * 0.58;
    const lobe = [];
    let m = 0;
    for (let i = 0; i <= 120; i++) m = Math.max(m, henyeyGreenstein(Math.cos((i / 120) * Math.PI * 2), params.scatteringG));
    for (let i = 0; i <= 120; i++) {
      const a = (i / 120) * Math.PI * 2;
      const q = (henyeyGreenstein(Math.cos(a), params.scatteringG) / m) ** 0.5 * h * 0.30;
      lobe.push([px - 12 + Math.cos(a) * q, py + Math.sin(a) * q]);
    }
    this.path(lobe, 'rgba(150,190,255,0.95)', 1.3);
    this.path([[px - 62, py], [px - 16, py]], `${INK}0.6)`, 1);
    this.dot(px - 12, py, 2, '#fff');
    this.label('Dust scattering', w - 12, 18, 'right');
    if (r?.tau) this.label(`τ = ${r.tau}`, 12, h - 8, 'left', GOLD);
  }

  lens(w, h, s) {
    const L = s.sky.lens;
    const beta = Math.acos(clamp(dot(L.dir, s.sky.source.dir), -1, 1));
    const [p, m] = imagePositions(beta, L.thetaE);
    const ox = 22;
    const lx = w * 0.52;
    const sx = w - 26;
    const cy = h * 0.52;
    const k = Math.min(150, (h * 0.36) / Math.max(0.05, p));
    const sy = cy - beta * k * 1.9;
    this.path([[ox, cy], [sx, cy]], `${INK}0.28)`, 1, [2, 5]);
    for (const [th, a] of [[p, 1], [m, clamp(0.35 + L.thetaE / Math.max(beta, 0.01), 0.25, 1)]]) {
      const y = cy - th * k;
      if (Math.abs(y - cy) < 1) continue;
      this.g.globalAlpha = a;
      this.path([[sx, sy], [lx + 7, y - (y - sy) * (7 / (sx - lx))], [lx, y], [lx - 7, y + ((cy - y) * 7) / (lx - ox)], [ox, cy]], GOLD, 1.4);
      this.path([[lx, y], [sx, cy - th * k * ((sx - ox) / (lx - ox))]], `${INK}0.35)`, 1, [3, 4]);
      this.g.globalAlpha = 1;
    }
    const re = L.thetaE * k;
    this.path([[lx, cy - re], [lx, cy + re]], 'rgba(150,190,255,0.8)', 1.2);
    this.dot(lx, cy, 4.5, '#000');
    this.ring(lx, cy, 4.5, `${INK}0.9)`, 1.2);
    this.dot(sx, sy, 3, '#bcd3ff');
    this.dot(ox, cy, 3, '#fff');
    this.label('observer', 8, cy + 20);
    this.label('lens', lx, clamp(cy + re + 18, 24, h - 8), 'center');
    this.label('source', w - 8, clamp(sy + 20, 20, h - 8), 'right');
    const top = clamp(cy - re - 6, 14, h - 8);
    this.label('θ', lx - 14, top, 'left', 'rgba(170,200,255,0.95)');
    this.g.font = '9.5px "IBM Plex Sans Condensed", sans-serif';
    this.label('E', lx - 7, top + 3, 'left', 'rgba(170,200,255,0.95)');
    this.g.font = '13px "IBM Plex Sans Condensed", sans-serif';
  }

  comet(w, h, s, params) {
    const x0 = 46;
    const y0 = h * 0.60;
    const sun = [12, y0];
    this.dot(sun[0], sun[1], 4, '#ffe9b0');
    this.path([[18, y0], [40, y0]], '#ffe9b0', 1, [2, 4]);
    const scale = (w - x0 - 16) / 7.5e10;
    const tail = (beta) => this.once(`syn${beta.toFixed(3)}`, () => {
      const pts = [[0, 0]];
      for (let i = 1; i <= 26; i++) {
        const [x, y] = grainPosition(beta, 86400 * 60 * (i / 26) ** 1.2, undefined, 40);
        if (x < 0 || x > 1.1e11) break;
        pts.push([x, y]);
      }
      return pts;
    });
    const plot = (pts, style, width, dash) => this.path(pts.map(([x, y]) => [x0 + x * scale, y0 + y * scale]).filter(([x, y]) => x < w && y > 4 && y < h - 4), style, width, dash);
    for (const b of [0.1, 0.25, 0.6, 1.2]) plot(tail(b), 'rgba(239,192,116,0.30)', 1);
    plot(tail(params.dustBeta), GOLD, 2);
    const a = params.windAngle * RAD;
    this.path([[x0, y0], [w - 14, y0 + Math.tan(a) * (w - 14 - x0)]], 'rgba(110,200,255,0.95)', 1.6);
    this.dot(x0, y0, 3, '#fff');
    this.label('ions, anti-solar', w - 12, clamp(y0 + Math.tan(a) * (w - 14 - x0) + 16, 30, h - 6), 'right', 'rgba(140,210,255,0.95)');
    this.label(`dust, β = ${params.dustBeta.toFixed(2)}`, w - 12, 18, 'right', GOLD);
    this.label('Syndynes from orbital integration', 12, 18);
  }

  air(w, h, s, params) {
    const el = s.air?.localSun ?? params.sunElevation;
    const alt = Math.min(s.air?.h ?? 0, 100);
    const gx = 14;
    const base = h - 30;
    const top = 30;
    const width = w - 28;
    const spectrum = this.once(`${el.toFixed(1)}|${alt.toFixed(1)}|${params.turbidity}`, () => {
      const at = (hh) => (el < -1 ? null : opticalDepthToSpace(hh, Math.max(el, 0.02), 220, params.turbidity));
      const here = at(Math.max(0.01, alt));
      const sea = at(0.01);
      const curve = (tau) => tau && Array.from({ length: 73 }, (_, i) => {
        const nm = 380 + i * 5;
        const [r, g, b] = tau;
        const x = Math.log(nm);
        const [a0, a1, a2] = ATMOSPHERE.wavelengths.map(Math.log);
        const L = (x - a0) * (x - a1) / ((a2 - a0) * (a2 - a1)) * Math.log(b + 1e-9) + (x - a0) * (x - a2) / ((a1 - a0) * (a1 - a2)) * Math.log(g + 1e-9) + (x - a1) * (x - a2) / ((a0 - a1) * (a0 - a2)) * Math.log(r + 1e-9);
        return [nm, Math.exp(-Math.exp(L))];
      });
      return { here: curve(here), sea: curve(sea) };
    });
    const X = (nm) => gx + ((nm - 380) / 360) * width;
    const Y = (v) => base - v * (base - top);
    if (spectrum.here) {
      const g = this.g;
      spectrum.here.forEach(([nm, v], i) => {
        if (!i) return;
        const c = wavelengthRgb(nm);
        const m = Math.max(...c, 0.16);
        g.fillStyle = `rgba(${c.map((q) => Math.round(255 * clamp(q / m, 0, 1) ** 0.45)).join(',')},0.55)`;
        g.fillRect(X(nm - 5), Y(v), width / 72 + 0.6, base - Y(v));
      });
      this.path(spectrum.here.map(([nm, v]) => [X(nm), Y(v)]), '#fff', 1.4);
      this.path(spectrum.sea.map(([nm, v]) => [X(nm), Y(v)]), GOLD, 1.2, [4, 4]);
    } else this.label('The Sun is below the horizon under the camera', w / 2, h / 2, 'center', GOLD);
    this.path([[gx, base], [w - gx, base]], `${INK}0.5)`, 1);
    [400, 500, 600, 700].forEach((nm) => this.label(String(nm), X(nm), base + 15, 'center'));
    this.label('nm', w - 12, base + 15, 'right');
    this.label('Sunlight after the air', 12, 18);
    this.label('here', w - 70, 18, 'right', '#fff');
    this.label('sea level', w - 12, 18, 'right', GOLD);
  }

  prism(w, h, s) {
    const b = s.room?.bench;
    if (!b) return;
    const cx = w * 0.36;
    const cy = h * 0.52;
    const k = h / 13;
    const P = (x, z) => [cx + x * k, cy + z * k];
    const pts = b.prism.points.map(([x, z]) => P(x, z));
    const first = b.ray.points[1];
    const from = [first[0] - b.flat[0] * 9, first[2] - b.flat[1] * 9];
    this.path([P(from[0], from[1]), P(first[0], first[2])], '#fff', 2);
    b.fan.forEach((f, i) => {
      if (!f.lit) return;
      const c = css(f.rgb.map((v) => Math.max(v, 0)));
      this.g.globalAlpha = 0.8;
      this.path([P(first[0], first[2]), P(f.e[0], f.e[1]), P(f.e[0] + f.d[0] * 16, f.e[1] + f.d[1] * 16)], c, 1.3);
      this.g.globalAlpha = 1;
    });
    if (!b.transmitted) this.path(b.ray.points.slice(1).map((p) => P(p[0], p[2])), GOLD, 1.6);
    this.g.fillStyle = 'rgba(190,220,255,0.10)';
    this.g.beginPath();
    pts.forEach(([x, y], i) => (i ? this.g.lineTo(x, y) : this.g.moveTo(x, y)));
    this.g.closePath();
    this.g.fill();
    this.path([...pts, pts[0]], `${INK}0.85)`, 1.3);
    const n = b.prism.planes[b.ray.planesHit?.[0] ?? 0].n;
    this.path([P(first[0] + n[0] * 3, first[2] + n[2] * 3), P(first[0] - n[0] * 1.8, first[2] - n[2] * 1.8)], `${INK}0.4)`, 1, [2, 4]);
    this.label('Plan view, traced rays', 12, h - 10);
    this.label(`${b.glass}, apex ${b.apex}°`, w - 12, 18, 'right');
    this.label(b.transmitted ? `δ ${b.deviationDeg.toFixed(1)}°   Δθ ${b.dispersionDeg.toFixed(1)}°` : 'totally reflected inside', w - 12, h - 10, 'right', GOLD);
  }
}
});
__def("src/ui/hud.js", (__exp) => {
Object.defineProperties(__exp, Object.getOwnPropertyDescriptors({ get Hud() { return Hud; } }));
const { PHASES, TRANSITIONS, DURATION, phaseIndexAt, segmentAt } = __req("src/timeline.js");
const { scaleProfile, DEFAULTS, SUN_EL } = __req("src/director.js");
const { telemetry, sup, length } = __req("src/telemetry.js");
const { GLASS } = __req("src/physics/prism.js");
const { Diagram } = __req("src/ui/diagram.js");
const { clamp } = __req("src/physics/constants.js");

const MARKER_ROW = 24;

const CONTROLS = {
  core: [['coreDensity', 'Plasma density', 0.4, 2.5, 0.01, (v) => `${v.toFixed(2)} ×`]],
  nebula: [
    ['scatteringG', 'Dust asymmetry g', -0.3, 0.9, 0.01, (v) => v.toFixed(2)],
    ['dustLoad', 'Dust load', 0, 2.2, 0.01, (v) => `${v.toFixed(2)} ×`],
    ['extinctionRv', 'Extinction law R_V', 2.1, 5.8, 0.05, (v) => v.toFixed(2)],
    ['hardness', 'Hardness of the ionising star', 0.5, 1.5, 0.01, (v) => `${v.toFixed(2)} ×`],
  ],
  lens: [
    ['lensMass', 'Lens mass', 0, 3, 0.01, (v) => `${v.toFixed(2)} ×`],
    ['lensShift', 'Lens alignment', -30, 30, 0.1, (v) => `${v.toFixed(1)}°`],
  ],
  comet: [
    ['dustBeta', 'Dust β', 0.05, 1.4, 0.01, (v) => v.toFixed(2)],
    ['windAngle', 'Solar-wind angle', -20, 20, 0.5, (v) => `${v.toFixed(1)}°`],
  ],
  air: [
    ['sunElevation', 'Sun elevation at landfall', -5, 45, 0.1, (v) => `${v.toFixed(1)}°`],
    ['turbidity', 'Aerosol load', 0, 6, 0.05, (v) => `${v.toFixed(2)} ×`],
  ],
  prism: [
    ['glass', 'Glass', Object.keys(GLASS)],
    ['incidence', 'Prism rotation', -30, 14, 0.1, (v) => `${v.toFixed(1)}°`],
    ['apex', 'Apex angle', 20, 72, 0.5, (v) => `${v.toFixed(1)}°`],
  ],
};

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
};

const scripts = (s) => s.replace(/_([A-Za-z]+|₊)/g, '<sub>$1</sub>').replace(/\^([−\d./ᐟ³²()λτ]+)/g, (_, x) => `<sup>${x}</sup>`);

class Hud {
  constructor(app) {
    this.app = app;
    this.root = document.getElementById('hud');
    this.phase = '';
    this.at = 0;
    this.build();
  }

  build() {
    const left = el('section', 'reading');
    this.numeral = el('span', 'numeral');
    this.name = el('h1');
    const head = el('div', 'head');
    head.append(this.numeral, this.name);
    this.wave = el('div', 'wave');
    this.swatch = el('i');
    this.waveText = el('span');
    this.wave.append(this.swatch, this.waveText);
    this.equation = el('p', 'equation');
    this.rows = el('dl');
    this.note = el('p', 'note');
    left.append(head, this.wave, this.equation, this.rows, this.note);

    const right = el('section', 'bench');
    const canvas = el('canvas', 'diagram');
    canvas.setAttribute('role', 'img');
    this.diagram = new Diagram(canvas);
    this.canvas = canvas;
    this.controls = el('div', 'controls');
    this.reset = el('button', 'plain', 'Restore defaults');
    this.reset.addEventListener('click', () => { this.app.resetParams(); this.phase = ''; });
    right.append(canvas, this.controls, this.reset);

    const foot = el('footer');
    const bar = el('div', 'transport');
    this.play = el('button', 'play');
    this.play.addEventListener('click', () => this.app.toggle());
    this.clock = el('span', 'clock');
    this.scaleText = el('span', 'scale');
    this.sound = el('button', 'plain');
    this.sound.addEventListener('click', () => this.app.toggleSound());
    this.hint = el('span', 'hint');
    this.perf = el('span', 'perf');
    bar.append(this.play, this.clock, this.scaleText, this.hint, this.perf, this.sound);
    this.scrub = el('canvas', 'scrub');
    this.scrub.tabIndex = 0;
    this.scrub.setAttribute('role', 'slider');
    this.scrub.setAttribute('aria-label', 'Journey timeline and spatial scale');
    this.scrub.setAttribute('aria-valuemin', '0');
    this.scrub.setAttribute('aria-valuemax', String(DURATION));
    foot.append(bar, this.scrub);
    this.root.append(left, right, foot);

    const seek = (e) => {
      const r = this.scrub.getBoundingClientRect();
      this.app.seek(this.timeAt(e.clientX - r.left, r.width));
    };
    this.pad = 46;
    this.scrub.addEventListener('pointerdown', (e) => {
      const r = this.scrub.getBoundingClientRect();
      if (e.clientY - r.top <= r.height - MARKER_ROW) return;
      e.stopImmediatePropagation();
      this.app.seek(segmentAt(this.timeAt(e.clientX - r.left, r.width)).start + 0.01);
    });
    this.scrub.addEventListener('pointerdown', (e) => { this.scrub.setPointerCapture(e.pointerId); this.dragging = true; this.app.beginScrub(); seek(e); });
    this.scrub.addEventListener('pointermove', (e) => { this.hover = e.offsetX; this.scrub.style.cursor = e.offsetY > this.scrub.clientHeight - MARKER_ROW ? 'pointer' : ''; if (this.dragging) seek(e); });
    this.scrub.addEventListener('pointerleave', () => { this.hover = null; });
    const end = () => { if (this.dragging) { this.dragging = false; this.app.endScrub(); } };
    this.scrub.addEventListener('pointerup', end);
    this.scrub.addEventListener('pointercancel', end);
  }

  timeAt(x, width) {
    return clamp((x - this.pad) / (width - this.pad - 12), 0, 1) * DURATION;
  }

  mount(id) {
    this.controls.replaceChildren();
    this.inputs = {};
    for (const [key, label, a, b, step, show] of CONTROLS[id]) {
      const line = el('label', 'control');
      line.append(el('span', 'k', label.replace('_V', 'ᵥ')));
      if (Array.isArray(a)) {
        const group = el('div', 'choice');
        group.setAttribute('role', 'radiogroup');
        for (const name of a) {
          const btn = el('button', '', name);
          btn.dataset.param = key;
          btn.dataset.value = name;
          btn.setAttribute('role', 'radio');
          btn.addEventListener('click', (e) => { e.preventDefault(); this.app.setParam(key, name); });
          group.append(btn);
        }
        const wrap = el('div', 'control stack');
        wrap.append(line.firstChild, group);
        this.controls.append(wrap);
        this.inputs[key] = { group };
        continue;
      }
      const out = el('span', 'v');
      const input = el('input');
      Object.assign(input, { type: 'range', min: a, max: b, step });
      input.dataset.param = key;
      input.setAttribute('aria-label', label);
      input.addEventListener('input', () => this.app.setParam(key, Number(input.value)));
      line.append(out, input);
      this.controls.append(line);
      this.inputs[key] = { input, out, show, a, b };
    }
  }

  update(state, params, probe, force) {
    const now = performance.now();
    this.timeline(state);
    if (!force && now - this.at < 90) return;
    this.at = now;
    const data = telemetry(state, params, probe);
    this.data = data;
    const phase = PHASES[phaseIndexAt(state.t)];
    if (this.phase !== phase.id) {
      this.phase = phase.id;
      this.numeral.textContent = phase.numeral;
      this.name.textContent = phase.name;
      this.mount(phase.id);
      this.rows.replaceChildren();
      this.canvas.setAttribute('aria-label', `Ray diagram: ${phase.name}`);
    }
    this.equation.innerHTML = scripts(data.equation);
    this.waveText.textContent = `${data.nm < 1 ? data.nm.toFixed(3) : data.nm.toFixed(1)} nm, ${data.band}`;
    this.swatch.style.background = data.rgb ? `rgb(${data.rgb.map((v) => Math.round(255 * clamp(v / Math.max(...data.rgb), 0, 1) ** 0.45)).join(',')})` : 'transparent';
    if (this.rows.children.length !== data.rows.length * 2) {
      this.rows.replaceChildren(...data.rows.flatMap(() => [el('dt'), el('dd')]));
    }
    data.rows.forEach((r, i) => {
      const dt = this.rows.children[i * 2];
      const dd = this.rows.children[i * 2 + 1];
      const label = scripts(r.label);
      if (dt.dataset.s !== label) { dt.innerHTML = label; dt.dataset.s = label; }
      const value = r.unit ? `${r.value} ${r.unit}` : r.value;
      if (dd.textContent !== value) dd.textContent = value;
    });
    this.note.textContent = data.note;
    for (const [key, c] of Object.entries(this.inputs)) {
      if (c.group) for (const b of c.group.children) b.setAttribute('aria-checked', String(b.dataset.value === params[key]));
      else {
        if (document.activeElement !== c.input || Number(c.input.value) !== params[key]) c.input.value = params[key];
        const at = (v) => ((v - c.a) / (c.b - c.a)) * 100;
        const from = c.a < 0 ? at(0) : 0;
        const to = at(params[key]);
        c.input.style.setProperty('--a', `${Math.min(from, to)}%`);
        c.input.style.setProperty('--f', `${Math.max(from, to)}%`);
        c.out.textContent = c.show(params[key]);
      }
    }
    this.reset.hidden = CONTROLS[phase.id].every(([k]) => params[k] === DEFAULTS[k]);
    this.diagram.draw(phase.id, state, params, { tau: Number.isFinite(probe.tau) ? probe.tau.toFixed(2) : '' });
  }

  timeline(state) {
    const c = this.scrub;
    const r = c.getBoundingClientRect();
    const d = Math.min(2, devicePixelRatio || 1);
    const w = r.width;
    const h = r.height;
    if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); this.curve = null; }
    const g = c.getContext('2d');
    g.setTransform(d, 0, 0, d, 0, 0);
    g.clearRect(0, 0, w, h);
    const X = (t) => this.pad + (t / DURATION) * (w - this.pad - 12);
    const top = 12;
    const base = h - 22;
    const Y = (e) => base - ((e + 3) / 24) * (base - top);
    if (!this.curve) this.curve = scaleProfile().map((e, i) => [X((i / 260) * DURATION), Y(e)]);
    g.font = '11px "IBM Plex Mono", monospace';
    g.textAlign = 'right';
    for (const e of [20, 10, 0]) {
      g.strokeStyle = 'rgba(244,236,220,0.14)';
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(this.pad, Y(e)); g.lineTo(w - 12, Y(e)); g.stroke();
      g.fillStyle = 'rgba(244,236,220,0.66)';
      g.fillText(e === 0 ? '1 m' : `10${sup(e)}`, this.pad - 8, Y(e) + 4);
    }
    for (const q of TRANSITIONS) {
      g.fillStyle = 'rgba(244,236,220,0.07)';
      g.fillRect(X(q.start), top - 6, X(q.end) - X(q.start), base - top + 6);
    }
    const x = X(state.t);
    const trace = (limit) => { g.beginPath(); this.curve.forEach(([a, b], i) => { if (a <= limit) (i ? g.lineTo(a, b) : g.moveTo(a, b)); }); };
    trace(1e9);
    g.strokeStyle = 'rgba(244,236,220,0.42)';
    g.lineWidth = 1.2;
    g.stroke();
    trace(x);
    g.lineTo(x, Y(state.scale));
    g.strokeStyle = '#efc074';
    g.lineWidth = 2;
    g.stroke();
    const active = phaseIndexAt(state.t);
    PHASES.forEach((p, i) => {
      const m = X((p.start + p.end) / 2);
      g.strokeStyle = 'rgba(244,236,220,0.35)';
      g.beginPath(); g.moveTo(X(p.start), base + 5); g.lineTo(X(p.start), base); g.lineTo(X(p.end), base); g.lineTo(X(p.end), base + 5); g.stroke();
      g.fillStyle = i === active ? '#efc074' : 'rgba(244,236,220,0.76)';
      g.textAlign = 'center';
      g.font = '12.5px "IBM Plex Sans Condensed", sans-serif';
      const short = ['Core', 'Nebula', 'Lens', 'Comet', 'Atmosphere', 'Prism'][i];
      g.fillText(w > 620 ? `${p.numeral}  ${short}` : p.numeral, m, h - 5);
    });
    TRANSITIONS.forEach((q, i) => {
      const m = X((q.start + q.end) / 2);
      g.fillStyle = segmentAt(state.t) === q ? '#efc074' : 'rgba(244,236,220,0.76)';
      if (w > 620) g.fillText(`T${i + 1}`, m, h - 5);
      g.beginPath(); g.moveTo(m, base - 3.5); g.lineTo(m + 3.5, base); g.lineTo(m, base + 3.5); g.lineTo(m - 3.5, base); g.fill();
    });
    if (this.hover != null && !this.dragging) {
      const t = this.timeAt(this.hover, w);
      g.strokeStyle = 'rgba(244,236,220,0.4)';
      g.beginPath(); g.moveTo(X(t), top - 6); g.lineTo(X(t), base); g.stroke();
      const name = `${segmentAt(t).name}, ${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
      g.textAlign = X(t) > w - 190 ? 'right' : 'left';
      g.font = '12.5px "IBM Plex Sans Condensed", sans-serif';
      g.fillStyle = '#fff6e2';
      g.fillText(name, X(t) + (g.textAlign === 'right' ? -7 : 7), top + 4);
    }
    const y = Y(state.scale);
    g.strokeStyle = 'rgba(239,192,116,0.7)';
    g.lineWidth = 1;
    g.beginPath(); g.moveTo(x, top - 6); g.lineTo(x, base); g.stroke();
    g.fillStyle = '#fff6e2';
    g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill();
    c.setAttribute('aria-valuenow', state.t.toFixed(1));
    c.setAttribute('aria-valuetext', `${length(10 ** state.scale)}, ${PHASES[active].name}`);
    const mm = String(Math.floor(state.t / 60)).padStart(1, '0');
    this.clock.textContent = `${mm}:${(state.t % 60).toFixed(1).padStart(4, '0')}`;
    this.scaleText.innerHTML = `Camera distance 10<sup>${state.scale.toFixed(1).replace('-', '−')}</sup> m`;
  }

  status({ playing, sound, perf }) {
    this.play.textContent = playing ? 'Pause' : 'Play';
    this.sound.textContent = sound;
    const hint = playing ? 'Space: pause and take the camera.  1–6: phases.  Shift 1–5: transitions.  H: hide.' : 'Drag: look around.  Scroll: move.  Space: resume.  1–6: phases.  Shift 1–5: transitions.  H: hide.';
    if (this.hint.textContent !== hint) this.hint.textContent = hint;
    if (perf) this.perf.textContent = perf;
  }
}
});
__def("src/ui/pacer.js", (__exp) => {
Object.defineProperties(__exp, Object.getOwnPropertyDescriptors({ get Pacer() { return Pacer; } }));
const { clamp } = __req("src/physics/constants.js");
const { track } = __req("src/timeline.js");

const COST = track([[0, 14], [10, 14], [13, 17], [17, 20], [18.5, 49], [31, 49], [33, 42], [36, 16], [49.5, 16], [50.5, 4], [55, 8], [60, 12], [64, 14], [67, 10], [69, 4], [77, 6], [79, 20], [82, 30], [86, 38], [88, 34], [89.4, 8], [104, 6]]);
const WEIGHT = { low: 0.6, medium: 0.8, high: 1 };
const FEWEST_PIXELS = 0.21e6;

class Pacer {
  constructor(engine, quality) {
    this.engine = engine;
    this.quality = quality;
    this.budget = 11.5;
    this.k = 1;
    this.scale = 0.7;
    this.tier = 'medium';
    this.changed = 0;
    this.times = [];
    this.gpu = [];
    const gl = engine.renderer.getContext();
    this.gl = gl;
    this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    this.pending = [];
    this.locked = null;
  }

  begin(work) {
    if (!this.ext || this.pending.length > 4) return;
    const q = this.gl.createQuery();
    this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, q);
    this.open = { q, work };
  }

  end() {
    if (!this.open) return;
    this.gl.endQuery(this.ext.TIME_ELAPSED_EXT);
    this.pending.push(this.open);
    this.open = null;
  }

  collect(delta) {
    this.times.push(delta);
    if (this.times.length > 90) this.times.shift();
    const disjoint = this.ext && this.gl.getParameter(this.ext.GPU_DISJOINT_EXT);
    while (this.pending.length && this.gl.getQueryParameter(this.pending[0].q, this.gl.QUERY_RESULT_AVAILABLE)) {
      const { q, work } = this.pending.shift();
      const ms = this.gl.getQueryParameter(q, this.gl.QUERY_RESULT) / 1e6;
      this.gl.deleteQuery(q);
      if (disjoint || !(ms > 0) || !work) continue;
      this.gpu.push(ms);
      if (this.gpu.length > 60) this.gpu.shift();
      this.k += (clamp(Math.max(0.1, ms - 1.2) / work, 0.02, 20) - this.k) * 0.08;
    }
    if (!this.ext) {
      const mean = this.frame();
      if (mean > 19) this.k *= 1.02;
      else if (mean < 17.2) this.k *= 0.997;
    }
  }

  frame() { return this.times.reduce((a, b) => a + b, 0) / Math.max(1, this.times.length); }
  gpuTime() { return this.gpu.reduce((a, b) => a + b, 0) / Math.max(1, this.gpu.length); }

  plan(t, pixels, now) {
    const cost = Math.max(COST(t), COST(t + 0.5));
    const room = (this.budget - 1.2) / (this.k * cost * (pixels / 1e6));
    let tier = 'medium';
    if (room / WEIGHT.medium < 0.28) tier = 'low';
    else if (room / WEIGHT.high > 1.05) tier = 'high';
    const area = room / WEIGHT[tier];
    const floor = clamp(Math.sqrt(FEWEST_PIXELS / pixels), 0.2, 0.4);
    const scale = clamp(Math.sqrt(Math.min(1, area)), floor, 1);
    const step = Math.round(scale * 20) / 20;
    if (now - this.changed > 350 && (Math.abs(step - this.scale) > 0.055 || tier !== this.tier || (step === 1 && this.scale < 1))) {
      this.scale = step;
      this.tier = tier;
      this.changed = now;
    }
    return { scale: this.scale, tier: this.tier, work: cost * (pixels / 1e6) * this.scale ** 2 * WEIGHT[this.tier] };
  }
}
});
__def("src/ui/titles.js", (__exp) => {
Object.defineProperties(__exp, Object.getOwnPropertyDescriptors({ get Titles() { return Titles; } }));
const { window01 } = __req("src/timeline.js");

const CAPTIONS = [
  { a: 5.8, b: 9.6, n: 'I', name: 'The Stellar Core', line: 'A photon is scattered every centimetre.' },
  { a: 19.2, b: 24.0, n: 'II', name: 'The Emission Nebula', line: 'Free at last, through ionised gas and dust.' },
  { a: 36.4, b: 40.6, n: 'III', name: 'The Gravitational Lens', line: 'Mass bends the road. The nebula becomes a ring.' },
  { a: 54.4, b: 58.8, n: 'IV', name: 'The Comet’s Tails', line: 'Sunlight pushes dust one way, the solar wind another.' },
  { a: 71.4, b: 75.6, n: 'V', name: 'Earth’s Atmosphere', line: 'Air scatters the blue out of a sunbeam first.' },
  { a: 88.8, b: 92.2, n: 'VI', name: 'The Prism & the Notebook', line: 'Glass sorts what is left.' },
];

const show = (node, amount) => {
  node.style.opacity = amount;
  node.style.setProperty('--shade', amount * amount);
};

class Titles {
  constructor(root) {
    this.root = root;
    root.innerHTML = `
      <div class="opening"><p class="big">Cartography of Light</p></div>
      <div class="caption"><p class="name"></p><p class="line"></p></div>
      <div class="closing"><p class="big">Cartography of Light</p><p class="line">One photon, from 10<sup>−2</sup> metres to 10<sup>20</sup> and home</p></div>`;
    this.opening = root.querySelector('.opening');
    this.caption = root.querySelector('.caption');
    this.closing = root.querySelector('.closing');
    this.current = null;
  }

  update(t, captions = true) {
    show(this.opening, window01(1.2, 2.4, 4.0, 5.2, t));
    show(this.closing, window01(98.9, 100.6, 103.1, 103.9, t));
    const c = captions ? CAPTIONS.find((q) => t >= q.a && t <= q.b) : null;
    if (c && c !== this.current) {
      this.current = c;
      this.caption.querySelector('.name').innerHTML = `<span>${c.n}</span>${c.name}`;
      this.caption.querySelector('.line').textContent = c.line;
    }
    show(this.caption, c ? window01(c.a, c.a + 0.8, c.b - 0.9, c.b, t) : 0);
  }
}
});
__def("src/audio/score.js", (__exp) => {
Object.defineProperties(__exp, Object.getOwnPropertyDescriptors({ get renderScore() { return renderScore; } }));
function renderScore({ sampleRate: SR, duration, cues }) {
  const N = Math.round(duration * SR);
  const dryL = new Float32Array(N);
  const dryR = new Float32Array(N);
  const wetL = new Float32Array(N);
  const wetR = new Float32Array(N);
  const TAU = Math.PI * 2;
  const BLOCK = 64;
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const mix = (a, b, t) => a + (b - a) * t;
  const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);
  const NOTE = { C: 0, 'C#': 1, D: 2, Eb: 3, E: 4, F: 5, 'F#': 6, G: 7, 'G#': 8, A: 9, Bb: 10, B: 11 };
  const n = (s) => { const m = /^([A-G][#b]?)(-?\d)$/.exec(s); return hz(12 + NOTE[m[1]] + 12 * Number(m[2])); };
  let seed = 90210;
  const rnd = () => {
    seed = (seed + 0x6d2b79f5) >>> 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const cue = (name, t) => {
    const c = cues.tracks[name];
    const x = clamp(t * cues.rate, 0, c.length - 1.001);
    const i = Math.floor(x);
    return c[i] + (c[i + 1] - c[i]) * (x - i);
  };
  const curve = (keys) => (t) => {
    if (t <= keys[0][0]) return keys[0][1];
    for (let i = 1; i < keys.length; i++) {
      if (t <= keys[i][0]) {
        const [a, va] = keys[i - 1];
        const [b, vb] = keys[i];
        return mix(va, vb, smooth(a, b, t));
      }
    }
    return keys[keys.length - 1][1];
  };

  function voice(t0, t1, freq, amp, { pan = () => 0, wet = 0.4, shape = null, phase = rnd() * TAU } = {}) {
    const a = Math.max(0, Math.round(t0 * SR));
    const b = Math.min(N, Math.round(t1 * SR));
    let ph = phase;
    let f = freq(t0);
    let g = 0;
    let p = pan(t0);
    for (let i = a; i < b; i += BLOCK) {
      const te = (i + BLOCK) / SR;
      const f1 = freq(te);
      const g1 = te >= t1 - 1e-4 ? 0 : amp(te);
      const p1 = pan(te);
      const m = Math.min(BLOCK, b - i);
      if (g1 < 1e-6 && g < 1e-6) {
        ph = (ph + (TAU * (f + f1) * 0.5 * m) / SR) % TAU;
      } else {
        const df = (f1 - f) / BLOCK;
        const dg = (g1 - g) / BLOCK;
        const dp = (p1 - p) / BLOCK;
        for (let k = 0; k < m; k++) {
          ph += (TAU * (f + df * k)) / SR;
          const s = (shape ? shape(ph) : Math.sin(ph)) * (g + dg * k);
          const q = p + dp * k;
          const l = s * Math.sqrt(0.5 * (1 - q));
          const r = s * Math.sqrt(0.5 * (1 + q));
          dryL[i + k] += l * (1 - wet * 0.5);
          dryR[i + k] += r * (1 - wet * 0.5);
          wetL[i + k] += l * wet;
          wetR[i + k] += r * wet;
        }
        ph %= TAU;
      }
      f = f1;
      g = g1;
      p = p1;
    }
  }

  function noise(t0, t1, cutoff, q, amp, { mode = 'bp', pan = () => 0, wet = 0.3, width = 1, brown = false } = {}) {
    const a = Math.max(0, Math.round(t0 * SR));
    const b = Math.min(N, Math.round(t1 * SR));
    const st = [[0, 0, 0], [0, 0, 0]];
    let g = amp(t0);
    for (let i = a; i < b; i += BLOCK) {
      const t = (i + BLOCK) / SR;
      const fc = clamp(cutoff(t), 18, SR * 0.42);
      const w = Math.tan((Math.PI * fc) / SR);
      const k = 1 / q(t);
      const a1 = 1 / (1 + w * (w + k));
      const a2 = w * a1;
      const a3 = w * a2;
      const g1 = amp(t);
      const dg = (g1 - g) / BLOCK;
      const p = pan(t);
      const gl = Math.sqrt(0.5 * (1 - p));
      const gr = Math.sqrt(0.5 * (1 + p));
      const m = Math.min(BLOCK, b - i);
      for (let j = 0; j < m; j++) {
        const x0 = rnd() * 2 - 1;
        const x1 = mix(x0, rnd() * 2 - 1, width);
        const out = [0, 0];
        for (let c = 0; c < 2; c++) {
          const s = st[c];
          let x = c ? x1 : x0;
          if (brown) { s[2] = s[2] * 0.996 + x * 0.09; x = s[2]; }
          const v3 = x - s[1];
          const v1 = a1 * s[0] + a2 * v3;
          const v2 = s[1] + a2 * s[0] + a3 * v3;
          s[0] = 2 * v1 - s[0];
          s[1] = 2 * v2 - s[1];
          out[c] = mode === 'lp' ? v2 : mode === 'hp' ? x - k * v1 - v2 : v1 * k;
        }
        const e = g + dg * j;
        const l = out[0] * e * gl;
        const r = out[1] * e * gr;
        dryL[i + j] += l * (1 - wet * 0.5);
        dryR[i + j] += r * (1 - wet * 0.5);
        wetL[i + j] += l * wet;
        wetR[i + j] += r * wet;
      }
      g = g1;
    }
  }

  const hit = (t0, attack, decay) => (t) => (t < t0 ? 0 : t < t0 + attack ? (t - t0) / attack : Math.exp(-(t - t0 - attack) / decay));

  function bell(t0, f, amp, pan, { decay = 2.4, partials = [[1, 1, 1], [2.756, 0.52, 0.55], [5.404, 0.26, 0.32], [8.933, 0.13, 0.18]], wet = 0.75, attack = 0.002 } = {}) {
    for (const [r, g, d] of partials) {
      if (f * r > SR * 0.42) continue;
      const e = hit(t0, attack, decay * d);
      voice(t0, t0 + attack + decay * d * 6, () => f * r, (t) => amp * g * e(t), { pan: () => pan, wet });
    }
  }

  function glass(t0, t1, f, amp, pan, { attack = 0.9, release = 1.8, wet = 0.8 } = {}) {
    const env = (t) => smooth(t0, t0 + attack, t) * (1 - smooth(t1 - release, t1, t));
    const rate = 4.3 + rnd() * 0.8;
    const ph = rnd() * TAU;
    [[1, 1], [2.0, 0.16], [3.01, 0.07], [4.02, 0.018]].forEach(([r, g], i) => {
      const drift = 1 + (rnd() - 0.5) * 0.0008;
      voice(t0, t1, (t) => f * r * drift * (1 + 0.0011 * Math.sin(TAU * rate * t + ph) * smooth(t0 + 0.4, t0 + 1.6, t)), (t) => amp * g * env(t) * (0.86 + 0.14 * Math.sin(TAU * (rate * 0.5) * t + ph + i)), { pan: () => pan, wet });
    });
  }

  function pad(t0, t1, freqs, amp, { attack = 2, release = 2.5, spread = 0.7, partials = [1, 0.42, 0.2, 0.09, 0.045], cents = 5, wet = 0.55, bend = null, motion = 0.25 } = {}) {
    const env = (t) => smooth(t0, t0 + attack, t) * (1 - smooth(t1 - release, t1, t));
    freqs.forEach((f, j) => {
      for (let u = 0; u < 2; u++) {
        const det = 2 ** (((u ? 1 : -1) * cents * (0.7 + 0.6 * rnd())) / 1200);
        const pan = clamp((freqs.length > 1 ? (j / (freqs.length - 1)) * 2 - 1 : 0) * spread * (u ? 1 : -0.8), -0.95, 0.95);
        const w = 0.07 + 0.16 * rnd();
        const ph = rnd() * TAU;
        partials.forEach((g, i) => {
          const h = i + 1;
          if (f * h > 9000) return;
          voice(t0, t1, (t) => f * h * det * (bend ? bend(t, j, u) : 1), (t) => (amp * g * env(t) * (1 - motion + motion * Math.sin(TAU * w * (1 + i * 0.37) * t + ph))) / Math.sqrt(freqs.length), { pan: () => pan, wet });
        });
      }
    });
  }

  function strings(t0, t1, freqs, amp, bright, { attack = 1.6, release = 2.2 } = {}) {
    const env = (t) => smooth(t0, t0 + attack, t) * (1 - smooth(t1 - release, t1, t));
    const a = Math.round(t0 * SR);
    const b = Math.min(N, Math.round(t1 * SR));
    const DESKS = 5;
    freqs.forEach((f, j) => {
      const base = freqs.length > 1 ? (j / (freqs.length - 1)) * 1.3 - 0.65 : 0;
      const L = new Float32Array(b - a);
      const R = new Float32Array(b - a);
      for (let d = 0; d < DESKS; d++) {
        const det = 2 ** ((((d - 2) * 5.5) + (rnd() - 0.5) * 3) / 1200);
        const rate = 4.8 + rnd() * 1.1;
        const vp = rnd() * TAU;
        const pan = clamp(base * -1 + (d - 2) * 0.2, -0.95, 0.95);
        const gl = Math.sqrt(0.5 * (1 - pan));
        const gr = Math.sqrt(0.5 * (1 + pan));
        let p = rnd();
        for (let i = 0; i < b - a; i++) {
          const t = t0 + i / SR;
          const inc = (f * det * (1 + 0.0030 * Math.sin(TAU * rate * t + vp) * smooth(t0 + 0.6, t0 + 2, t))) / SR;
          p += inc;
          if (p >= 1) p -= 1;
          let s = 2 * p - 1;
          if (p < inc) { const x = p / inc; s -= x + x - x * x - 1; } else if (p > 1 - inc) { const x = (p - 1) / inc; s -= x * x + x + x + 1; }
          L[i] += s * gl;
          R[i] += s * gr;
        }
      }
      const s = [0, 0, 0, 0, 0, 0, 0, 0];
      let g = 0;
      for (let i = 0; i < b - a; i += BLOCK) {
        const t = t0 + (i + BLOCK) / SR;
        const fc = clamp(bright(t) * (0.7 + 0.3 * env(t)) + f * 1.2, 60, 12000);
        const w = 1 - Math.exp((-TAU * fc) / SR);
        const g1 = (amp * env(t)) / Math.sqrt(freqs.length) / 2.2;
        const dg = (g1 - g) / BLOCK;
        const m = Math.min(BLOCK, b - a - i);
        for (let k = 0; k < m; k++) {
          s[0] += w * (L[i + k] - s[0]); s[1] += w * (s[0] - s[1]); s[2] += w * (s[1] - s[2]);
          s[4] += w * (R[i + k] - s[4]); s[5] += w * (s[4] - s[5]); s[6] += w * (s[5] - s[6]);
          const e = g + dg * k;
          dryL[a + i + k] += s[2] * e * 0.75;
          dryR[a + i + k] += s[6] * e * 0.75;
          wetL[a + i + k] += s[2] * e * 0.5;
          wetR[a + i + k] += s[6] * e * 0.5;
        }
        g = g1;
      }
    });
  }

  const boom = (t0, amp, { from = 96, to = 31, fall = 0.35, decay = 1.5 } = {}) => {
    voice(t0, t0 + decay * 5, (t) => to + (from - to) * Math.exp(-(t - t0) / fall), (t) => amp * hit(t0, 0.008, decay)(t), { wet: 0.25, phase: 0 });
    noise(t0, t0 + 1.6, () => 160, () => 0.7, (t) => amp * 0.7 * hit(t0, 0.004, 0.22)(t), { mode: 'lp', wet: 0.4 });
  };

  const D4 = n('D4');
  const core = curve([[0, 0], [2.4, 1], [9.5, 1], [11.2, 0.72], [14.5, 0.55], [17.4, 0]]);
  [2, 3, 4, 5, 6, 8].forEach((k, i) => {
    const f = D4 / k;
    const g = [0.040, 0.054, 0.088, 0.036, 0.060, 0.096][i];
    for (let u = 0; u < 2; u++) {
      const det = 1 + (u ? 1 : -1) * (0.0012 + 0.0011 * rnd());
      const w = 0.05 + 0.10 * rnd();
      const ph = rnd() * TAU;
      const keep = k === 5 || k === 3 || k === 6 ? (t) => 1 - smooth(9.6, 11.6, t) : () => 1;
      voice(0, 18, () => f * det, (t) => g * core(t) * keep(t) * (0.72 + 0.28 * Math.sin(TAU * w * t + ph)), { pan: () => (u ? 0.35 : -0.35) * (k < 6 ? 1 : 0.3), wet: 0.25, shape: (p) => Math.sin(p) + 0.28 * Math.sin(2 * p) + 0.12 * Math.sin(3 * p) });
    }
  });
  noise(0, 14.5, (t) => 120 + 70 * Math.sin(t * 0.9) + 260 * smooth(8.5, 10.6, t) * (1 - smooth(10.7, 12.5, t)), () => 0.8, (t) => 0.34 * smooth(0, 2, t) * (1 - smooth(10.8, 14, t)) * (0.75 + 0.25 * Math.sin(t * 1.7)), { mode: 'lp', brown: true, wet: 0.2 });
  noise(0.3, 13, (t) => 900 + 500 * Math.sin(t * 0.53), () => 2.2, (t) => 0.022 * smooth(1, 4, t) * (1 - smooth(10.5, 12.5, t)), { wet: 0.5 });

  const walk = ['G2', 'D3', 'F3', 'C3', 'G3', 'A3', 'D3', 'C4', 'F3', 'D4', 'G3', 'A3'].map(n);
  cues.scatter.forEach(({ t, pan }, i) => {
    if (t < 0.2) return;
    const f = walk[(i * 5) % walk.length] * (i % 7 === 6 ? 2 : 1);
    const g = 0.105 * smooth(0.2, 3, t);
    voice(t, t + 1.4, (x) => f * (1 + 0.05 * Math.exp(-(x - t) / 0.02)), (x) => g * hit(t, 0.004, 0.24)(x), { pan: () => clamp(pan, -0.8, 0.8), wet: 0.6, phase: 0, shape: (p) => Math.sin(p) + 0.35 * Math.sin(2 * p) * Math.cos(p * 0.5) });
    noise(t, t + 0.12, () => 2600 + 180 * i, () => 1.6, (x) => 0.05 * g / 0.105 * hit(t, 0.001, 0.02)(x), { pan: () => clamp(pan, -0.8, 0.8), wet: 0.6 });
  });

  const turns = { ice: [['D4', 'A4', 'E5', 'A5'], 0.2], cloud: [['D4', 'F#4', 'B4', 'F#5'], 0.15], glass: [['D4', 'A4', 'D5', 'A5'], 0], page: [['D5', 'F#5', 'A5', 'D6'], 0.25] };
  cues.events.forEach(({ id, t }) => {
    const [notes, pan] = turns[id];
    const f = n(notes[0]);
    voice(t, t + 1.8, (x) => f * (1 + 0.05 * Math.exp(-(x - t) / 0.02)), (x) => 0.135 * hit(t, 0.004, 0.34)(x), { pan: () => pan, wet: 0.6, phase: 0, shape: (p) => Math.sin(p) + 0.35 * Math.sin(2 * p) * Math.cos(p * 0.5) });
    noise(t, t + 0.14, () => 3600, () => 1.6, (x) => 0.06 * hit(t, 0.001, 0.025)(x), { pan: () => pan, wet: 0.7 });
    notes.forEach((k, i) => bell(t + i * 0.045, n(k) * 2, 0.040 / (1 + i * 0.3), pan + (i - 1.5) * 0.25, { decay: 2.6 }));
  });

  noise(7.6, 11.2, (t) => mix(240, 5200, smooth(7.8, 10.6, t) ** 2), () => 1.4, (t) => 0.13 * smooth(7.8, 10.5, t) ** 2 * (1 - smooth(10.55, 11.1, t)), { wet: 0.5 });
  boom(10.56, 0.42, { from: 110, to: 36.7, decay: 1.9 });
  pad(10.4, 18.6, ['D2', 'A2', 'D3', 'A3', 'E4', 'F#4'].map(n), 0.19, { attack: 1.4, release: 3.4 });
  noise(14.2, 19.4, (t) => mix(300, 7800, smooth(14.4, 16.7, t) ** 1.6) * (1 - 0.72 * smooth(16.7, 18.8, t)), () => 0.9, (t) => 0.20 * smooth(14.4, 16.5, t) ** 2 * (1 - smooth(16.7, 19.2, t)), { wet: 0.6, pan: (t) => 0.3 * Math.sin(t * 1.4) });
  boom(16.3, 0.30, { from: 70, to: 30, decay: 1.6 });

  const air = curve([[16.4, 0], [19.5, 1], [30.5, 1], [35.2, 0.28], [39, 0]]);
  ['D4', 'A4', 'E5', 'F#5', 'A5', 'B5', 'C#6', 'E6', 'F#6', 'A6', 'B6', 'E7'].map(n).forEach((f, i) => {
    for (let u = 0; u < 2; u++) {
      const w1 = 0.09 + 0.22 * rnd();
      const w2 = 0.31 + 0.5 * rnd();
      const p1 = rnd() * TAU;
      const p2 = rnd() * TAU;
      const side = (u ? 1 : -1) * (0.35 + 0.6 * rnd());
      const g = 0.030 / (1 + i * 0.16);
      voice(16.4, 39, () => f * (1 + (u ? 0.0011 : -0.0011)), (t) => g * air(t) * Math.max(0, 0.45 + 0.55 * Math.sin(TAU * w1 * t + p1)) * (0.7 + 0.3 * Math.sin(TAU * w2 * t + p2)), { pan: () => side, wet: 0.85 });
    }
  });
  noise(16.8, 36, (t) => 3400 + 1500 * Math.sin(t * 0.41), () => 1.1, (t) => 0.034 * air(t) * (0.7 + 0.3 * Math.sin(t * 0.77)), { wet: 0.7, pan: (t) => 0.5 * Math.sin(t * 0.31) });
  pad(17.2, 26, ['D2', 'A2', 'E3', 'F#3', 'A3', 'C#4'].map(n), 0.18, { attack: 2.4, release: 3 });
  pad(24, 33.4, ['B1', 'F#2', 'D3', 'A3', 'C#4', 'E4'].map(n), 0.18, { attack: 2.6, release: 3 });
  [[19.6, 'A4', 1.7], [21.0, 'D5', 1.9], [22.5, 'E5', 1.9], [24.0, 'F#5', 3.4], [26.9, 'E5', 1.9], [28.4, 'D5', 1.9], [29.9, 'B4', 3.6]].forEach(([t, k, d], i) => glass(t, t + d + 1.2, n(k), 0.052, i % 2 ? 0.3 : -0.3, { attack: 0.5, release: 1.5 }));
  for (let i = 0; i < 30; i++) {
    const t = 18.4 + 14 * ((i * 0.61803) % 1);
    const k = ['F#6', 'A6', 'B6', 'D7', 'E7', 'C#7'][(i * 7) % 6];
    bell(t, n(k), 0.0085 + 0.006 * rnd(), rnd() * 1.6 - 0.8, { decay: 1.1, partials: [[1, 1, 1], [2.0, 0.3, 0.5]], wet: 0.95, attack: 0.006 });
  }

  const lensOn = curve([[30.6, 0], [33.9, 1], [46.5, 1], [50.6, 0.45], [53.5, 0]]);
  const miss = (t) => clamp(Math.abs(cue('lens', t)) / 40, 0, 1.4);
  const ring = (t) => Math.exp(-((cue('lens', t) / 3.2) ** 2));
  ['D2', 'A2', 'D3', 'F3', 'A3', 'C4', 'E4', 'A4'].map(n).forEach((f, j) => {
    for (let u = 0; u < 3; u++) {
      const dir = u - 1;
      const lag = 0.12 * j;
      const w = 0.06 + 0.11 * rnd();
      const ph = rnd() * TAU;
      const bend = (t) => 2 ** ((dir * 190 * miss(t - lag) - 60 * miss(t - lag) * (j / 8)) / 1200);
      [1, 0.34, 0.15].forEach((g, i) => voice(30.6, 53.5, (t) => f * (i + 1) * bend(t), (t) => 0.034 * g * lensOn(t) * (0.8 + 0.2 * Math.sin(TAU * w * t + ph)) * (1 + 0.55 * ring(t)) / (1 + 0.05 * j), { pan: () => clamp(dir * 0.75 + (j % 2 ? 0.12 : -0.12), -0.95, 0.95), wet: 0.6 }));
    }
  });
  voice(31, 52, (t) => 36.71 * 2 ** ((-7 * miss(t)) / 12), (t) => 0.20 * lensOn(t) * (0.55 + 0.45 * ring(t)), { wet: 0.15, shape: (p) => Math.sin(p) + 0.2 * Math.sin(2 * p) });
  [['A5', -1], ['D6', 1]].forEach(([k, s]) => voice(35, 50.5, (t) => n(k) * 2 ** ((s * 700 * miss(t) ** 0.8) / 1200), (t) => 0.021 * lensOn(t) * (0.35 + 1.5 * ring(t)), { pan: (t) => clamp(s * miss(t) * 1.6, -0.9, 0.9), wet: 0.9 }));
  [['D5', 41.0], ['A5', 41.5], ['D6', 42.0], ['F6', 42.5]].forEach(([k, t], i) => glass(t, t + 4.4, n(k), 0.034, (i - 1.5) * 0.4, { attack: 0.8, release: 2.6 }));
  boom(41.6, 0.20, { from: 48, to: 36.7, decay: 2.6, fall: 0.8 });

  const zip = (t0, f0, f1, amp, pan0, pan1, len) => {
    voice(t0 - 0.5, t0 + len, (t) => mix(f0, f1, smooth(t0 - 0.35, t0 + 0.5, t)), (t) => amp * smooth(t0 - 0.5, t0, t) * Math.exp(-Math.max(0, t - t0) / (len * 0.3)), { pan: (t) => mix(pan0, pan1, smooth(t0 - 0.4, t0 + 0.6, t)), wet: 0.8 });
  };
  zip(48.5, n('A5') * 1.12, n('A5') * 0.89, 0.05, 0.8, -0.6, 2.6);
  zip(48.5, n('D5') * 1.12, n('D5') * 0.89, 0.05, 0.8, -0.6, 2.8);
  noise(48.9, 54, (t) => mix(500, 4200, smooth(49.2, 51.4, t)) * (1 - 0.6 * smooth(51.6, 53.4, t)), () => 1.7, (t) => 0.24 * smooth(49, 51.2, t) ** 2 * (1 - smooth(51.6, 53.6, t)), { wet: 0.55, pan: (t) => mix(0.7, -0.6, smooth(50, 52.6, t)) });

  const cold = curve([[51.6, 0], [54.5, 1], [64.5, 1], [69.5, 0]]);
  pad(51.8, 61.6, ['D2', 'A2', 'C3', 'G3', 'D4', 'E4'].map(n), 0.155, { attack: 2.2, release: 3 });
  pad(59.4, 69.4, ['Bb1', 'F2', 'C3', 'G3', 'D4', 'A4'].map(n), 0.165, { attack: 2.6, release: 3 });
  noise(52, 69.5, (t) => 1500 + 800 * Math.sin(t * 0.62) + 500 * Math.sin(t * 1.31), () => 5, (t) => 0.050 * cold(t) * (0.6 + 0.4 * Math.sin(t * 0.9)), { wet: 0.6, pan: (t) => 0.6 * Math.sin(t * 0.47) });
  noise(52, 69.5, (t) => 6800 + 1500 * Math.sin(t * 0.8), () => 1.2, (t) => 0.016 * cold(t), { wet: 0.7 });
  const ice = ['D6', 'A5', 'E6', 'G5', 'C6', 'A6', 'D5', 'E6', 'C7', 'G6', 'A5', 'D7'];
  let ti = 52.55;
  let step = 0;
  while (ti < 68) {
    const close = Math.exp(-(((ti - 62.5) / 3.6) ** 2));
    const k = ice[(step * 5 + (step >> 2)) % ice.length];
    bell(ti, n(k), (0.030 + 0.022 * close) * (0.7 + 0.6 * rnd()) * (ti < 53 ? 2 : 1), clamp(Math.sin(step * 2.4) * 0.85, -0.85, 0.85), { decay: 1.9 + rnd() * 1.4 });
    if (close > 0.5 && step % 3 === 0) bell(ti + 0.11, n(k) * 1.4983, 0.013, -Math.sin(step * 2.4) * 0.8, { decay: 1.6 });
    ti += mix(0.92, 0.36, close) * (0.75 + 0.5 * rnd());
    step += 1;
  }
  [[55.2, 'A4', 2.2], [57.2, 'D5', 2.2], [59.2, 'E5', 3.2]].forEach(([t, k, d]) => glass(t, t + d, n(k), 0.030, 0.2, { attack: 0.7, release: 1.4 }));

  const lift = curve([[66.8, 280], [70, 900], [74, 1100], [78.5, 1700], [82, 3200], [85.4, 3600], [87, 1500], [88.6, 520], [90.5, 300]]);
  const swell = curve([[66.6, 0], [69, 0.75], [73, 0.72], [78, 0.95], [82, 1.35], [85.2, 1.5], [86.8, 1.0], [88.6, 0.45], [91, 0]]);
  const chord = (a, b, list, amp, o) => strings(a, b, list.map(n), amp, lift, o);
  chord(66.6, 72.2, ['Bb1', 'F2', 'D3', 'A3', 'C4', 'F4'], 0.235, { attack: 2.4, release: 2 });
  chord(70.6, 75.8, ['C2', 'G2', 'E3', 'G3', 'C4', 'G4'], 0.235, { attack: 1.8, release: 1.9 });
  chord(74.4, 79.2, ['G1', 'D2', 'Bb2', 'F3', 'A3', 'D4', 'F4'], 0.26, { attack: 1.7, release: 1.8 });
  chord(77.9, 81.7, ['A1', 'E2', 'A2', 'D3', 'E3', 'A3', 'E4'], 0.38, { attack: 1.4, release: 1.2 });
  chord(80.7, 85.9, ['D2', 'A2', 'D3', 'F#3', 'A3', 'D4', 'F#4', 'A4'], 0.56, { attack: 1.2, release: 1.9 });
  chord(84.4, 88.4, ['G1', 'D2', 'G2', 'B2', 'F#3', 'A3', 'D4', 'B4'], 0.50, { attack: 1.4, release: 2.2 });
  chord(86.6, 91.6, ['D2', 'A2', 'F#3', 'A3', 'D4'], 0.20, { attack: 1.8, release: 3.2 });
  [[71.2, 'A4', 1.9], [73.0, 'D5', 1.9], [74.7, 'E5', 2.0], [76.6, 'F5', 2.1], [78.4, 'E5', 2.2], [80.9, 'F#5', 2.4], [82.9, 'A5', 2.4], [84.9, 'B5', 1.8], [86.3, 'A5', 2.6]].forEach(([t, k, d]) => {
    const env = (x) => smooth(t, t + 0.55, x) * (1 - smooth(t + d - 0.5, t + d + 0.5, x)) * swell(x);
    [1, 0.5, 0.33, 0.2, 0.1].forEach((g, i) => voice(t, t + d + 0.5, (x) => n(k) * (i + 1) * (1 + 0.0042 * Math.sin(TAU * 5.1 * x) * smooth(t + 0.4, t + 1, x)), (x) => 0.088 * g * env(x), { pan: () => -0.15, wet: 0.6 }));
  });
  voice(66.6, 91, () => 36.71, (t) => 0.10 * swell(t) * smooth(79, 82, t) * (1 - smooth(85, 88, t)), { wet: 0.1 });
  noise(77, 88.6, (t) => mix(500, 1500, smooth(77, 80.4, t)) + 280 * Math.sin(t * 1.9), () => 0.9, (t) => 0.115 * smooth(77.4, 80.2, t) * (1 - 0.35 * smooth(81, 83, t)) * (1 - smooth(86.2, 87.9, t)), { wet: 0.35, pan: (t) => 0.4 * Math.sin(t * 0.9) });
  noise(79.6, 81.4, () => 2600, () => 0.8, (t) => 0.10 * smooth(79.7, 80.35, t) * (1 - smooth(80.5, 81.3, t)), { wet: 0.5 });
  boom(80.95, 0.26, { from: 60, to: 36.7, decay: 2.0, fall: 0.5 });

  noise(86.6, 104, () => 320, () => 0.7, (t) => 0.010 * smooth(87, 89, t) * (1 - smooth(101.5, 103.6, t)), { mode: 'lp', wet: 0.3 });
  pad(87.4, 97.6, ['D2', 'A2', 'D3', 'F#3', 'A3'].map(n), 0.15, { attack: 2.6, release: 3.2, partials: [1, 0.3, 0.12, 0.05] });
  pad(95.2, 100.8, ['G2', 'D3', 'F#3', 'B3'].map(n), 0.14, { attack: 2, release: 2.4, partials: [1, 0.3, 0.12, 0.05] });
  pad(98.8, 104, ['D2', 'A2', 'D3', 'F#3', 'A3', 'E4'].map(n), 0.16, { attack: 1.8, release: 3.4, partials: [1, 0.3, 0.12, 0.05] });
  const visible = [[420, 'E5'], [460, 'D5'], [490, 'C#5'], [560, 'B4'], [620, 'A4'], [700, 'G4']];
  visible.forEach(([nm, k], i) => {
    const t = 91.7 + i * 0.24;
    glass(t, t + 4.8, n(k), 0.044, mix(0.85, -0.1, i / 5), { attack: 0.35, release: 3.4 });
    bell(t, n(k) * 2, 0.010, mix(0.85, -0.1, i / 5), { decay: 1.5, partials: [[1, 1, 1], [2.0, 0.25, 0.5]], wet: 0.9, attack: 0.004 });
  });
  [[88.9, 'D5', 2.2], [90.4, 'A5', 2.2], [95.4, 'A4', 1.8], [96.8, 'D5', 1.8], [98.2, 'E5', 1.9], [99.8, 'F#5', 3.9], [100.2, 'A5', 3.4]].forEach(([t, k, d], i) => glass(t, Math.min(103.9, t + d + 0.8), n(k), i > 4 ? 0.046 : 0.058, i % 2 ? 0.25 : -0.25, { attack: 0.7, release: 2.0 }));
  for (let i = 0; i < 12; i++) bell(88 + i * 1.12 + rnd() * 0.5, n(['A6', 'D7', 'F#6', 'E7'][i % 4]), 0.0055, rnd() * 1.4 - 0.7, { decay: 1.0, partials: [[1, 1, 1]], wet: 0.95, attack: 0.005 });

  const scale = SR / 48000;
  const lens = [2143, 2477, 2791, 3109, 3467, 3863, 4241, 4657].map((v) => Math.round(v * scale));
  const lines = lens.map((l) => new Float32Array(l));
  const pos = new Int32Array(8);
  const low = new Float64Array(8);
  const gain = lens.map((l) => 10 ** ((-3 * l) / SR / 4.6));
  const pre = Math.round(0.023 * SR);
  const damp = 1 - Math.exp((-TAU * 5200) / SR);
  const cutL = [0, 0];
  const hp = 1 - Math.exp((-TAU * 90) / SR);
  for (let i = 0; i < N; i++) {
    const il = i >= pre ? wetL[i - pre] : 0;
    const ir = i >= pre ? wetR[i - pre] : 0;
    let sum = 0;
    const o = [0, 0, 0, 0, 0, 0, 0, 0];
    for (let k = 0; k < 8; k++) {
      low[k] += damp * (lines[k][pos[k]] - low[k]);
      o[k] = low[k] * gain[k];
      sum += o[k];
    }
    sum *= 0.25;
    for (let k = 0; k < 8; k++) {
      lines[k][pos[k]] = (k & 1 ? ir : il) * 0.5 + o[k] - sum;
      pos[k] = pos[k] + 1 === lens[k] ? 0 : pos[k] + 1;
    }
    let l = o[0] - o[2] + o[4] - o[6];
    let r = o[1] - o[3] + o[5] - o[7];
    cutL[0] += hp * (l - cutL[0]);
    cutL[1] += hp * (r - cutL[1]);
    l -= cutL[0];
    r -= cutL[1];
    dryL[i] += l * 0.62;
    dryR[i] += r * 0.62;
  }

  let peak = 0;
  const dc = [0, 0];
  const block = 1 - Math.exp((-TAU * 16) / SR);
  for (let i = 0; i < N; i++) {
    const t = i / SR;
    const fade = smooth(0, 0.6, t) * (1 - smooth(duration - 2.2, duration - 0.05, t));
    dc[0] += block * (dryL[i] - dc[0]);
    dc[1] += block * (dryR[i] - dc[1]);
    const l = Math.tanh((dryL[i] - dc[0]) * 1.55) * fade;
    const r = Math.tanh((dryR[i] - dc[1]) * 1.55) * fade;
    dryL[i] = l;
    dryR[i] = r;
    peak = Math.max(peak, Math.abs(l), Math.abs(r));
  }
  const norm = 0.84 / Math.max(peak, 1e-6);
  for (let i = 0; i < N; i++) {
    dryL[i] *= norm;
    dryR[i] *= norm;
  }
  return { left: dryL, right: dryR, sampleRate: SR, peak };
}
});
__def("src/audio/cues.js", (__exp) => {
Object.defineProperties(__exp, Object.getOwnPropertyDescriptors({ get scoreCues() { return scoreCues; } }));
const { DURATION } = __req("src/timeline.js");
const { LENS_AZ, SCATTER } = __req("src/director.js");
const { EVENTS } = __req("src/photon.js");

function scoreCues() {
  const rate = 50;
  const n = Math.ceil(DURATION * rate) + 2;
  const lens = new Float32Array(n);
  for (let i = 0; i < n; i++) lens[i] = LENS_AZ(i / rate);
  return { rate, tracks: { lens }, scatter: SCATTER.map(({ t, w }) => ({ t, pan: w[0] })), events: EVENTS };
}
});
__def("src/audio/player.js", (__exp) => {
Object.defineProperties(__exp, Object.getOwnPropertyDescriptors({ get Player() { return Player; } }));
const { renderScore } = __req("src/audio/score.js");
const { scoreCues } = __req("src/audio/cues.js");
const { DURATION } = __req("src/timeline.js");

const LOOKAHEAD = 0.25;
const GRAIN = 1.5;

class Player {
  constructor() {
    this.muted = false;
    this.state = 'idle';
    this.playing = false;
    this.grainAt = 0;
    this.grainIndex = 0;
  }

  async start() {
    if (this.ctx) return this.ctx.resume();
    this.ctx = new AudioContext({ sampleRate: 48000, latencyHint: 'interactive' });
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    this.master.connect(this.ctx.destination);
    this.bus = this.ctx.createGain();
    this.bus.connect(this.master);
    this.still = this.ctx.createGain();
    this.still.gain.value = 0;
    this.still.connect(this.master);
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 1024;
    this.master.connect(this.analyser);
    await this.ctx.resume();
    this.state = 'rendering';
    const job = { sampleRate: this.ctx.sampleRate, duration: DURATION, cues: scoreCues() };
    const result = await this.render(job).catch(() => renderScore(job));
    this.buffer = this.ctx.createBuffer(2, result.left.length, this.ctx.sampleRate);
    this.buffer.copyToChannel(result.left, 0);
    this.buffer.copyToChannel(result.right, 1);
    this.state = 'ready';
  }

  render(job) {
    return new Promise((resolve, reject) => {
      const source = `const renderScore = ${renderScore.toString()};\nonmessage = (e) => { const r = renderScore(e.data); postMessage(r, [r.left.buffer, r.right.buffer]); };`;
      const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
      const worker = new Worker(url);
      const done = (fn) => (v) => { worker.terminate(); URL.revokeObjectURL(url); fn(v); };
      worker.onmessage = (e) => done(resolve)(e.data);
      worker.onerror = done(reject);
      worker.postMessage(job);
    });
  }

  setMuted(m) {
    this.muted = m;
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.06);
  }

  time() {
    return this.playing && this.source ? this.offset + (this.ctx.currentTime - this.startedAt) : null;
  }

  play(t) {
    if (this.state !== 'ready') return;
    this.halt(0.12);
    const now = this.ctx.currentTime;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(1, now + 0.12);
    g.connect(this.bus);
    const s = this.ctx.createBufferSource();
    s.buffer = this.buffer;
    s.connect(g);
    s.start(now, Math.max(0, Math.min(DURATION - 0.01, t)));
    this.source = s;
    this.sourceGain = g;
    this.startedAt = now;
    this.offset = t;
    this.playing = true;
    this.held = false;
    this.still.gain.cancelScheduledValues(now);
    this.still.gain.setTargetAtTime(0, now, 0.15);
  }

  halt(fade = 0.25) {
    if (!this.source) return;
    const now = this.ctx.currentTime;
    this.sourceGain.gain.cancelScheduledValues(now);
    this.sourceGain.gain.setValueAtTime(this.sourceGain.gain.value, now);
    this.sourceGain.gain.linearRampToValueAtTime(0, now + fade);
    this.source.stop(now + fade + 0.02);
    this.source = null;
    this.playing = false;
  }

  hold() {
    if (this.state !== 'ready') return;
    this.halt(0.5);
    this.held = true;
    const now = this.ctx.currentTime;
    this.still.gain.cancelScheduledValues(now);
    this.still.gain.setTargetAtTime(0.8, now, 0.4);
    this.grainAt = Math.max(this.grainAt, now);
  }

  sync(t, playing) {
    if (this.state !== 'ready') return;
    if (playing) {
      if (!this.playing) this.play(t);
      else if (Math.abs(this.time() - t) > 0.12) this.play(t);
      return;
    }
    if (this.playing || !this.held) this.hold();
    const now = this.ctx.currentTime;
    if (this.grainAt < now) this.grainAt = now;
    while (this.grainAt < now + LOOKAHEAD) {
      const at = this.grainAt;
      const spread = [0, 0.31, -0.22, 0.17, -0.38, 0.08][this.grainIndex % 6];
      const from = Math.max(0, Math.min(DURATION - GRAIN - 0.05, t + spread - GRAIN / 2));
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(0.7, at + GRAIN / 2);
      g.gain.linearRampToValueAtTime(0, at + GRAIN);
      const s = this.ctx.createBufferSource();
      s.buffer = this.buffer;
      s.connect(g);
      g.connect(this.still);
      s.start(at, from, GRAIN);
      this.grainAt = at + GRAIN / 2.5;
      this.grainIndex += 1;
    }
  }

  level() {
    if (!this.analyser) return 0;
    const d = new Float32Array(this.analyser.fftSize);
    this.analyser.getFloatTimeDomainData(d);
    return Math.sqrt(d.reduce((s, v) => s + v * v, 0) / d.length);
  }
}
});
__def("src/main.js", (__exp) => {
Object.defineProperties(__exp, Object.getOwnPropertyDescriptors({  }));
const { Engine, QUALITY } = __req("src/engine.js");
const timeline = __req("src/timeline.js");
const director = __req("src/director.js");
const physics = __req("src/physics/index.js");
const { telemetry } = __req("src/telemetry.js");
const { Hud } = __req("src/ui/hud.js");
const { Pacer } = __req("src/ui/pacer.js");
const { Titles } = __req("src/ui/titles.js");
const { Player } = __req("src/audio/player.js");
const { clamp, mix } = __req("src/physics/constants.js");

const { DURATION, PHASES, TRANSITIONS } = timeline;
const canvas = document.getElementById('view');
const query = new URLSearchParams(location.search);
const film = query.has('film');
const app = { ready: false, timeline, director, physics, QUALITY, telemetry };
globalThis.CARTOGRAPHY = app;
const REST = 102.6;

async function boot() {
  const titles = new Titles(document.getElementById('titles'));
  await Promise.all(['italic 40px "Instrument Serif"', '40px "Instrument Serif"', '14px "IBM Plex Sans Condensed"', '14px "IBM Plex Mono"'].map((f) => document.fonts.load(f)));
  const engine = new Engine(canvas);
  app.engine = engine;
  const status = document.getElementById('status');
  await engine.init((label) => { status.textContent = `${label}…`; });
  app.renderAt = (t, options) => engine.render(t, options);

  if (film) {
    document.body.classList.add('film');
    engine.film = true;
    engine.quality = QUALITY.cinema;
    engine.resize(innerWidth, innerHeight, 1);
    app.titles = (t) => titles.update(t);
    if (!query.has('titles')) document.getElementById('titles').hidden = true;
    app.ready = true;
    return;
  }
  observatory(engine, titles);
  status.textContent = '';
  app.ready = true;
}

function observatory(engine, titles) {
  const body = document.body;
  const intro = document.getElementById('intro');
  const player = new Player();
  const pacer = new Pacer(engine, QUALITY);
  app.player = player;
  app.pacer = pacer;
  app.state = null;
  app.params = engine.params;
  let t = 3;
  let playing = false;
  let started = false;
  let ended = false;
  let sound = false;
  let resume = false;
  let touched = 0;
  let last = performance.now();
  let probe = {};
  let probed = 0;
  let boost = false;
  const rig = { yaw: 0, pitch: 0, zoom: 1 };
  const goal = { yaw: 0, pitch: 0, zoom: 1 };

  const wake = () => { touched = performance.now(); };
  app.time = () => t;
  app.playing = () => playing;
  app.toggle = () => {
    if (!started) return begin(false);
    if (ended) { ended = false; t = 0; }
    playing = !playing;
    if (playing) { goal.yaw = 0; goal.pitch = 0; goal.zoom = 1; } else wake();
  };
  app.seek = (x) => { t = clamp(x, 0, REST); ended = false; wake(); };
  app.beginScrub = () => { resume = playing; playing = false; };
  app.endScrub = () => { playing = resume; };
  app.setParam = (k, v) => { engine.params[k] = v; wake(); };
  app.resetParams = () => { Object.assign(engine.params, director.DEFAULTS); wake(); };
  app.setHud = (on) => { body.classList.toggle('bare', !on); };
  app.toggleSound = () => {
    sound = !sound;
    if (sound) player.start();
    player.setMuted(!sound);
  };
  const begin = (withSound) => {
    started = true;
    intro.classList.add('gone');
    body.classList.add('live');
    t = 0;
    playing = true;
    if (withSound) app.toggleSound();
  };
  app.begin = begin;
  document.getElementById('begin').addEventListener('click', () => begin(true));
  document.getElementById('silent').addEventListener('click', () => begin(false));

  const hud = new Hud(app);
  app.hud = hud;

  const pointers = new Map();
  let pinch = 0;
  canvas.addEventListener('pointerdown', (e) => {
    if (!started) return;
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    playing = false;
    body.classList.add('grabbing');
    wake();
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p[0];
    const dy = e.clientY - p[1];
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinch) goal.zoom = clamp(goal.zoom * (pinch / d), 0.35, 4);
      pinch = d;
    } else {
      goal.yaw -= dx * 0.14;
      goal.pitch = clamp(goal.pitch + dy * 0.12, -80, 80);
    }
    wake();
  });
  const lift = (e) => { pointers.delete(e.pointerId); pinch = 0; if (!pointers.size) body.classList.remove('grabbing'); };
  canvas.addEventListener('pointerup', lift);
  canvas.addEventListener('pointercancel', lift);
  canvas.addEventListener('wheel', (e) => {
    if (!started) return;
    e.preventDefault();
    playing = false;
    goal.zoom = clamp(goal.zoom * Math.exp(e.deltaY * 0.0012), 0.35, 4);
    wake();
  }, { passive: false });
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const slider = e.target.matches?.('input[type=range]');
    if (e.code === 'Space') { e.preventDefault(); if (e.target.matches?.('button')) e.target.blur(); app.toggle(); }
    else if (e.key === 'h' || e.key === 'H') app.setHud(body.classList.contains('bare'));
    else if (e.key === 'm' || e.key === 'M') app.toggleSound();
    else if (e.key === 'r' || e.key === 'R') { goal.yaw = 0; goal.pitch = 0; goal.zoom = 1; wake(); }
    else if (e.key === 'f' || e.key === 'F') { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.(); }
    else if (e.shiftKey && /^Digit[1-5]$/.test(e.code) && started) app.seek(TRANSITIONS[Number(e.code.slice(5)) - 1].start + 0.01);
    else if (/^[1-6]$/.test(e.key) && started) app.seek(PHASES[Number(e.key) - 1].start + 0.01);
    else if (!slider && e.key === 'ArrowRight') app.seek(t + (e.shiftKey ? 0.1 : 1));
    else if (!slider && e.key === 'ArrowLeft') app.seek(t - (e.shiftKey ? 0.1 : 1));
  });

  const size = () => {
    const d = Math.min(devicePixelRatio || 1, 2);
    const cap = Math.min(1, Math.sqrt(3.7e6 / (innerWidth * innerHeight * d * d)));
    return [Math.round(innerWidth * d * cap), Math.round(innerHeight * d * cap)];
  };

  const loop = (now) => {
    const dt = Math.min(100, now - last);
    last = now;
    pacer.collect(dt);
    if (!started) t = 4.5 + 2.6 * Math.sin(now * 0.00022);
    else if (playing) {
      const heard = sound ? player.time() : null;
      t = heard !== null && Math.abs(heard - t) < 0.25 ? mix(t + dt / 1000, heard, 0.08) : t + dt / 1000;
      if (t >= REST) { t = REST; playing = false; ended = true; }
    }
    if (sound) player.sync(t, playing);
    const ease = 1 - Math.exp(-dt / (playing ? 420 : 70));
    let moving = false;
    for (const k of ['yaw', 'pitch', 'zoom']) {
      const d = goal[k] - rig[k];
      if (Math.abs(d) > (k === 'zoom' ? 1e-4 : 2e-3)) { rig[k] += d * ease; moving = true; } else rig[k] = goal[k];
    }
    if (moving) touched = now;
    Object.assign(engine.rig, rig);

    const [w, h] = size();
    const still = started && !playing && now - touched > 260 && !hud.dragging;
    if (still) {
      if (!boost) {
        boost = true;
        engine.quality = QUALITY.high;
        engine.count = 0;
      }
      engine.resize(w, h, 1);
      if (engine.count < 64) engine.render(t, { samples: 1, progressive: true, shutter: false });
    } else {
      boost = false;
      const plan = pacer.locked ?? pacer.plan(t, w * h, now);
      engine.quality = QUALITY[plan.tier];
      engine.resize(w, h, plan.scale);
      pacer.begin(plan.work);
      engine.live(t);
      pacer.end();
    }
    app.state = engine.state;
    if (now - probed > 240 && engine.state.nebula) { probed = now; engine.probe().then((r) => { if (r) probe = r; }); }
    const bare = body.classList.contains('bare');
    titles.update(started ? t : 50, bare);
    if (started && !bare) {
      hud.update(engine.state, engine.params, probe, false);
      hud.status({
        playing,
        sound: `Sound: ${!sound ? 'off' : player.state === 'rendering' ? 'composing…' : 'on'}`,
        perf: still ? engine.count < 64 ? 'refining still' : 'still, full quality' : `${(1000 / pacer.frame()).toFixed(0)} fps, ${Math.round(pacer.scale * 100)} %`,
      });
    }
    app.frame = (app.frame ?? 0) + 1;
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

boot().catch((e) => {
  app.error = String(e?.stack ?? e);
  document.getElementById('status').textContent = `This piece needs WebGL2 with floating-point render targets. ${e?.message ?? ''}`;
  document.body.classList.add('failed');
  console.error(e);
});
});
__req("src/main.js");
})();
