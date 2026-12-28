import { clamp } from './physics/constants.js';

export const FPS = 30;
export const DURATION = 104;

export const PHASES = [
  { id: 'core', numeral: 'I', name: 'The Stellar Core', start: 0, end: 14.5 },
  { id: 'nebula', numeral: 'II', name: 'The Emission Nebula', start: 18, end: 32 },
  { id: 'lens', numeral: 'III', name: 'The Gravitational Lens', start: 35.5, end: 49.5 },
  { id: 'comet', numeral: 'IV', name: 'The Comet’s Tails', start: 53, end: 67 },
  { id: 'air', numeral: 'V', name: 'Earth’s Atmosphere', start: 70.5, end: 85 },
  { id: 'prism', numeral: 'VI', name: 'The Prism & the Notebook', start: 88.6, end: 104 },
];

export const TRANSITIONS = [
  { id: 'breakout', from: 'I', to: 'II', name: 'Photosphere breakout', start: 14.5, end: 18 },
  { id: 'veil', from: 'II', to: 'III', name: 'Clearing the veil', start: 32, end: 35.5 },
  { id: 'downbeam', from: 'III', to: 'IV', name: 'Down the bent ray', start: 49.5, end: 53 },
  { id: 'limb', from: 'IV', to: 'V', name: 'Dust stream to limb', start: 67, end: 70.5 },
  { id: 'window', from: 'V', to: 'VI', name: 'Cloud-break sunbeam', start: 85, end: 88.6 },
];

export const SEGMENTS = [...PHASES, ...TRANSITIONS].sort((a, b) => a.start - b.start);

export function segmentAt(t) {
  const x = clamp(t, 0, DURATION - 1e-6);
  return SEGMENTS.find((s) => x >= s.start && x < s.end) ?? SEGMENTS[SEGMENTS.length - 1];
}

export function phaseIndexAt(t) {
  let best = 0;
  PHASES.forEach((p, i) => {
    const mid = i === 0 ? 0 : (PHASES[i - 1].end + p.start) / 2;
    if (t >= mid) best = i;
  });
  return best;
}

export const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const smoother = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * t * (t * (t * 6 - 15) + 10);
};
export const window01 = (a, b, c, d, x) => smooth(a, b, x) * (1 - smooth(c, d, x));

export function track(keys) {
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

export function glide(keys, width = 0.7) {
  const base = track(keys);
  const fn = (t) => {
    let s = 0;
    for (let i = 0; i < 13; i++) s += KERNEL[i] * base(t + ((i - 6) / 6) * width);
    return s / KERNEL_SUM;
  };
  fn.keys = keys;
  return fn;
}
