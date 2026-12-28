import { clamp, mix } from './physics/constants.js';
import { track, smooth, window01 } from './timeline.js';

export const EVENTS = [
  { id: 'ice', t: 62.4 },
  { id: 'cloud', t: 84.9 },
  { id: 'glass', t: 91.6 },
];
const [ICE, CLOUD, GLASS] = EVENTS.map((e) => e.t);

const SPLIT = [0.16, 0.30, 0.42, 0.52, 0.62, 0.76];
const vivid = (rgb) => { const m = Math.max(...rgb, 1e-6); return rgb.map((v) => Math.max(0.03, v / m)); };

const X = track([[13, 0.514], [14.6, 0.51], [16, 0.50], [17.5, 0.47], [19, 0.44], [25, 0.40], [30, 0.45], [32, 0.50], [33, 0.46]]);
const Y = track([[13, 0.478], [14.6, 0.47], [16, 0.24], [17.5, -0.18], [19, -0.36], [25, -0.31], [30, -0.30], [32, -0.34], [33, -0.30]]);
const X2 = track([[52.3, -0.455], [53.2, -0.36], [54.6, -0.02], [57, 0.20], [60, 0.26], [ICE, 0.17], [63.1, -0.16], [64.6, -0.42], [66.4, -0.40], [68, -0.16], [70, 0.10], [72, 0.24], [75, 0.25], [78, 0.22], [81, 0.19], [83.4, 0.17], [CLOUD, 0.15], [85.5, 0.145], [86.4, 0.20]]);
const Y2 = track([[52.3, -0.235], [53.2, -0.14], [54.6, 0.10], [57, 0.26], [60, 0.25], [ICE, 0.18], [63.1, 0.24], [64.6, 0.22], [66.4, 0.12], [68, 0.00], [70, -0.12], [72, -0.10], [75, -0.16], [78, -0.22], [81, -0.26], [83.4, -0.13], [CLOUD, -0.06], [85.5, -0.30], [86.4, -1.6]]);

const BACK = track([[84.8, 1100], [85.6, 620], [86.4, 360], [87.2, 230], [88.2, 125], [89.3, 66], [90.5, 31], [91.6, 0], [92, 0]]);

const STREAM = [
  [0, -0.46, -0.70], [14.4, -0.46, -0.70], [15.6, -0.62, -0.30], [17.5, -0.60, 0.30], [19, -0.62, 0.52], [32, -0.62, 0.50],
  [52, 0.30, 0.25], [55, 0.50, 0.42], [ICE - 0.01, 0.58, 0.44], [ICE, 0.95, -0.16], [66, 0.80, 0.02], [69, 0.55, -0.45], [72, 0.52, -0.55], [80, 0.50, -0.62], [CLOUD - 0.01, 0.42, -0.50], [CLOUD, -0.02, 0.75], [90, -0.02, 0.75],
];
const stream = (t) => {
  let k = 0;
  while (k < STREAM.length - 2 && t >= STREAM[k + 1][0]) k++;
  const [a, ax, ay] = STREAM[k];
  const [b, bx, by] = STREAM[k + 1];
  const f = clamp((t - a) / (b - a), 0, 1);
  return [mix(ax, bx, f), mix(ay, by, f)];
};

const at = (t) => (t < 40 ? [X(t), Y(t)] : [X2(t), Y2(t)]);
const flash = (t, when) => (t < when ? 0 : Math.exp(-(t - when) * 3.6) * smooth(when, when + 0.05, t));

const blend = (a, b, f) => a.map((v, k) => mix(v, b[k], f));

export function photonAt(t, { F, R, U, tan, image, beam, beamHead }) {
  const point = (x, y) => [0, 1, 2].map((k) => F[k] + x * tan[0] * R[k] + y * tan[1] * U[k]);
  const warm = smooth(74, 85, t);
  const color = [1, mix(0.965, 0.86, warm), mix(0.93, 0.62, warm)];

  if (beamHead && !(t > 40 && t < 46)) return { head: beamHead, points: [], power: beamHead[3], color, burst: 0 };

  if (beam && t > CLOUD) {
    const back = BACK(t);
    const join = smooth(CLOUD, CLOUD + 1.3, t);
    const ray = (d) => {
      const p = beam(d);
      if (join >= 1) return p;
      const r = Math.hypot(...p);
      return blend(point(X2(CLOUD), Y2(CLOUD)).map((v) => v * r), p, join);
    };
    const head = ray(back);
    const points = Array.from({ length: 32 }, (_, i) => {
      const u = i / 31;
      return [...ray(back + u * Math.max(28, back * 0.55)), Math.exp(-u * 3.4) * (1 - u)];
    });
    const lit = (1 - smooth(GLASS, GLASS + 0.12, t)) * beam.seen(back);
    const x = (t - GLASS - 0.06) * 17;
    const glow = smooth(GLASS + 0.06, GLASS + 0.2, t) * (1 - smooth(GLASS + 1.35, GLASS + 1.9, t));
    const split = glow > 0 ? SPLIT.map((f) => beam.fan[Math.min(beam.fan.length - 1, Math.round(f * (beam.fan.length - 1)))]).filter(Boolean).map((q) => ({
      head: beam.after(q, x), power: 0.9 * glow, burst: 0, pure: 1, color: vivid(q.rgb),
      points: Array.from({ length: 16 }, (_, i) => [...beam.after(q, Math.max(0, x - i * 0.55)), Math.exp(-i * 0.24)]),
    })) : [];
    return { head, points, power: lit, color, burst: 1.6 * flash(t, GLASS) + 2.4 * flash(t, CLOUD) * beam.seen(back), split };
  }

  const power = Math.max(window01(14.0, 14.7, 46, 46.1, t), window01(52.3, 52.42, 90, 91, t));
  const burst = 1.7 * flash(t, ICE) + 2.4 * flash(t, CLOUD);
  if (power <= 0 && burst < 0.01) return null;

  const [x, y] = at(t);
  const way = stream(t);
  const since = t < ICE ? 1e3 : t < CLOUD ? t - ICE : t - CLOUD;
  const before = stream((t < CLOUD ? ICE : CLOUD) - 0.02);
  const arrive = image ? smooth(32.2, 34.6, t) : 0;
  const leave = beamHead ? smooth(44, 46, t) : 0;
  const length = mix(1.18, 0.95, smooth(80, 84, t));
  const points = [];
  for (let i = 0; i < 48; i++) {
    const u = (i / 47) ** 1.35;
    const lag = u * length;
    const near = Math.min(lag, since);
    const far = lag - near;
    let p = point(x + way[0] * near + before[0] * far, y + way[1] * near + before[1] * far);
    if (arrive > 0) p = blend(p, image(t - lag * 0.8), arrive);
    if (leave > 0) p = blend(p, beamHead.slice(0, 3).map((v) => v / Math.hypot(...beamHead.slice(0, 3))), leave);
    points.push([...p, Math.exp(-u * 3.8) * (1 - u)]);
  }
  return { head: points[0].slice(0, 3), points, power: power * mix(1, 0.8, leave), color, burst };
}
