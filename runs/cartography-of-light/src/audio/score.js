export function renderScore({ sampleRate: SR, duration, cues }) {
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
