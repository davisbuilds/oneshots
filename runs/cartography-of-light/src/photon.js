import { clamp, mix } from './physics/constants.js';
import { track, smooth, window01 } from './timeline.js';

export const EVENTS = [
  { id: 'ice', t: 62.4 },
  { id: 'cloud', t: 84.9 },
  { id: 'glass', t: 91.6 },
  { id: 'page', t: 95.9 },
];
const [ICE, CLOUD, GLASS, PAGE] = EVENTS.map((e) => e.t);
export const PHOTON_RGB = [0.10, 1.0, 0.74];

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

export function photonAt(t, view) {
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
