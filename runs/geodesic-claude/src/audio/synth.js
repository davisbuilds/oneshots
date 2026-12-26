import { mulberry32 } from '../physics/kerr.js';

/** Deterministic building blocks for the score. Every voice adds into plain Float32 buses; nothing reads a clock. */

const TAU = 2 * Math.PI;

/** Piecewise envelope through [time, level] points with cosine easing. */
export function envelope(points) {
  let i = 0;
  return (t) => {
    if (t <= points[0][0]) {
      i = 0;
      return points[0][1];
    }
    const n = points.length;
    if (t >= points[n - 1][0]) return points[n - 1][1];
    if (t < points[i][0]) i = 0;
    while (t > points[i + 1][0]) i++;
    const [t0, v0] = points[i];
    const [t1, v1] = points[i + 1];
    const s = (t - t0) / (t1 - t0);
    return v0 + (v1 - v0) * (0.5 - 0.5 * Math.cos(Math.PI * s));
  };
}

const CONTROL = 32;

export class Mixer {
  constructor(sampleRate, seconds, { saws = 1, glass = 1, drop = 1, air = 1, open = 1 } = {}) {
    this.level = { saws, glass, drop, air, open };
    this.rate = sampleRate;
    this.length = Math.round(sampleRate * seconds);
    this.dry = [new Float32Array(this.length), new Float32Array(this.length)];
    this.wet = [new Float32Array(this.length), new Float32Array(this.length)];
  }

  /** Runs a voice from t0 to t1. control(t) returns { gain, pan, ...state } every 32 samples; tick(state) returns one sample. */
  voice(t0, t1, send, control, tick) {
    const { rate, dry, wet } = this;
    const from = Math.max(0, Math.round(t0 * rate));
    const to = Math.min(this.length, Math.round(t1 * rate));
    let state = control(from / rate);
    let gl = state.gain * Math.cos(((state.pan + 1) * Math.PI) / 4);
    let gr = state.gain * Math.sin(((state.pan + 1) * Math.PI) / 4);
    for (let n = from; n < to; n += CONTROL) {
      const count = Math.min(CONTROL, to - n);
      const next = control((n + count) / rate);
      const hl = next.gain * Math.cos(((next.pan + 1) * Math.PI) / 4);
      const hr = next.gain * Math.sin(((next.pan + 1) * Math.PI) / 4);
      const dl = (hl - gl) / count;
      const dr = (hr - gr) / count;
      for (let k = 0; k < count; k++) {
        const x = tick(state);
        const l = x * (gl + dl * k);
        const r = x * (gr + dr * k);
        dry[0][n + k] += l;
        dry[1][n + k] += r;
        wet[0][n + k] += l * send;
        wet[1][n + k] += r * send;
      }
      gl = hl;
      gr = hr;
      state = next;
    }
  }

  /** Sine with slow independent drift in level: the partials of a drone. */
  partial({ from, to, freq, gain, pan = 0, send = 0.4, drift = 0.3, phase = 0, rate = 0.07 }) {
    let p = phase;
    const inc = TAU / this.rate;
    const f = typeof freq === 'function' ? freq : () => freq;
    const g = typeof gain === 'function' ? gain : () => gain;
    this.voice(
      from,
      to,
      send,
      (t) => ({ gain: g(t) * (1 - drift * (0.5 + 0.5 * Math.sin(TAU * rate * t + phase * 3.1))), pan, step: f(t) * inc }),
      (s) => Math.sin((p += s.step)),
    );
  }

  /** Detuned band-limited saws through a two-pole low-pass: brass when the filter opens fast, strings when slow. */
  saws({ from, to, freq, gain, cutoff, pan = 0, send = 0.45, detune = 0.004, count = 3, q = 0.7, seed = 1, vibrato = 0 }) {
    const rand = mulberry32(seed);
    const phases = Array.from({ length: count }, () => rand());
    const ratios = Array.from({ length: count }, (_, i) => 1 + detune * (count > 1 ? (2 * i) / (count - 1) - 1 : 0) + 0.0006 * (rand() - 0.5));
    const g = typeof gain === 'function' ? gain : () => gain;
    const c = typeof cutoff === 'function' ? cutoff : () => cutoff;
    const f = typeof freq === 'function' ? freq : () => freq;
    const { rate } = this;
    let low = 0;
    let band = 0;
    this.voice(
      from,
      to,
      send,
      (t) => {
        const w = Math.tan((Math.PI * Math.min(c(t) * this.level.open, rate * 0.42)) / rate);
        const k = 1 / q;
        return {
          gain: (g(t) * this.level.saws) / Math.sqrt(count),
          pan,
          dp: (f(t) * (1 + vibrato * Math.sin(TAU * 5.1 * t + seed))) / rate,
          w,
          k,
          a: 1 / (1 + w * (w + k)),
        };
      },
      (s) => {
        let x = 0;
        for (let i = 0; i < count; i++) {
          const dp = s.dp * ratios[i];
          let ph = phases[i] + dp;
          if (ph >= 1) ph -= 1;
          phases[i] = ph;
          let y = 2 * ph - 1;
          if (ph < dp) {
            const v = ph / dp;
            y -= v + v - v * v - 1;
          } else if (ph > 1 - dp) {
            const v = (ph - 1) / dp;
            y -= v * v + v + v + 1;
          }
          x += y;
        }
        const hp = x - low;
        const v1 = s.a * (band + s.w * hp);
        const v2 = low + s.w * v1;
        band = 2 * v1 - band;
        low = 2 * v2 - low;
        return v2;
      },
    );
  }

  /** Struck glass: a few inharmonic partials, the high ones dying first. */
  glass({ at, freq, gain, pan = 0, decay = 2.4, send = 0.7, bright = 1 }) {
    const { rate } = this;
    const modes = [
      [1, 1, 1],
      [2.0018, 0.32, 0.62],
      [2.756, 0.30 * bright, 0.42],
      [5.404, 0.16 * bright, 0.22],
      [8.933, 0.07 * bright, 0.11],
    ].filter(([m]) => m * freq < rate * 0.45);
    const from = Math.max(0, Math.round(at * rate));
    const to = Math.min(this.length, Math.round((at + decay * 3.2) * rate));
    const gl = Math.cos(((pan + 1) * Math.PI) / 4);
    const gr = Math.sin(((pan + 1) * Math.PI) / 4);
    for (const [m, level, life] of modes) {
      const w = (TAU * freq * m) / rate;
      const damp = Math.exp(-1 / (decay * life * rate));
      const c = 2 * Math.cos(w) * damp;
      const d = damp * damp;
      let y1 = Math.sin(-w) / damp;
      let y2 = Math.sin(-2 * w) / d;
      const rise = Math.round(0.004 * rate);
      for (let n = from; n < to; n++) {
        const y = c * y1 - d * y2;
        y2 = y1;
        y1 = y;
        const x = y * level * gain * this.level.glass * Math.min(1, (n - from) / rise);
        this.dry[0][n] += x * gl;
        this.dry[1][n] += x * gr;
        this.wet[0][n] += x * gl * send;
        this.wet[1][n] += x * gr * send;
      }
    }
  }

  /** Sub drop: a sine whose pitch falls exponentially, with a soft knock on top. */
  drop({ at, high, low, fall = 0.18, gain, decay = 2.2, send = 0.25, knock = 0.2, pan = 0 }) {
    let p = 0;
    let lp = 0;
    const rand = mulberry32(Math.round(at * 977) + 5);
    this.voice(
      at,
      at + decay * 4,
      send,
      (t) => {
        const s = t - at;
        return {
          gain: gain * this.level.drop * Math.min(1, s / 0.006) * Math.exp(-s / decay),
          pan,
          step: (TAU * (low + (high - low) * Math.exp(-s / fall))) / this.rate,
          tap: knock * Math.exp(-s / 0.03),
        };
      },
      (s) => {
        lp += 0.12 * (rand() * 2 - 1 - lp);
        return Math.sin((p += s.step)) + lp * s.tap * 5;
      },
    );
  }

  /** Filtered noise with moving centre and pan: air, passes and risers. */
  air({ from, to, gain, centre, width = 0.8, pan = () => 0, send = 0.35, seed = 9 }) {
    const rand = mulberry32(seed);
    const { rate } = this;
    let low = 0;
    let band = 0;
    this.voice(
      from,
      to,
      send,
      (t) => {
        const w = Math.tan((Math.PI * Math.min(centre(t), rate * 0.42)) / rate);
        return { gain: gain(t) * this.level.air, pan: pan(t), w, a: 1 / (1 + w * (w + width)), width };
      },
      (s) => {
        const x = rand() * 2 - 1;
        const v1 = s.a * (band + s.w * (x - low));
        const v2 = low + s.w * v1;
        band = 2 * v1 - band;
        low = 2 * v2 - low;
        return v1 * s.width;
      },
    );
  }

  /** Scales everything mixed so far, so sounds added afterwards stand clear of it. */
  dip({ from, to, gain }) {
    const first = Math.max(0, Math.round(from * this.rate));
    const last = Math.min(this.length, Math.round(to * this.rate));
    for (let n = first; n < last; n++) {
      const g = gain(n / this.rate);
      for (const ch of [...this.dry, ...this.wet]) ch[n] *= g;
    }
  }

  /** Eight-line feedback delay network with damping: a very large, dark room. */
  reverb({ seconds = 6.5, damping = 0.28, level = 0.9, duck = null }) {
    const { rate, length } = this;
    const sizes = [1553, 1867, 2293, 2741, 3271, 3847, 4447, 5153].map((n) => Math.round((n * rate) / 48000));
    const lines = sizes.map((n) => new Float32Array(n));
    const gains = sizes.map((n) => 10 ** ((-3 * n) / (seconds * rate)));
    const tone = new Float64Array(8);
    const at = new Int32Array(8);
    const pre = Math.round(0.028 * rate);
    const x = new Float64Array(8);
    for (let n = 0; n < length; n++) {
      const inL = n >= pre ? this.wet[0][n - pre] : 0;
      const inR = n >= pre ? this.wet[1][n - pre] : 0;
      let sum = 0;
      for (let i = 0; i < 8; i++) {
        const y = lines[i][at[i]];
        tone[i] += (1 - damping) * (y - tone[i]);
        x[i] = tone[i] * gains[i];
        sum += x[i];
      }
      sum *= 0.25;
      for (let i = 0; i < 8; i++) {
        lines[i][at[i]] = x[i] - sum + (i & 1 ? inR : inL) * 0.5 + 1e-18;
        at[i] = at[i] + 1 === sizes[i] ? 0 : at[i] + 1;
      }
      const g = duck ? level * duck(n / rate) : level;
      this.dry[0][n] += g * 0.6 * (x[0] + x[2] - x[4] + x[6]);
      this.dry[1][n] += g * 0.6 * (x[1] + x[3] - x[5] + x[7]);
    }
  }

  /** DC block, gentle saturation, look-ahead limiter, and a fixed peak. */
  master({ drive = 1, ceiling = 0.89 }) {
    const { rate, length, dry } = this;
    for (const ch of dry) {
      let xp = 0;
      let yp = 0;
      for (let n = 0; n < length; n++) {
        const x = ch[n];
        const y = x - xp + 0.9992 * yp;
        xp = x;
        yp = y;
        ch[n] = Math.tanh(y * drive);
      }
    }
    const look = Math.round(0.004 * rate);
    const release = Math.exp(-1 / (0.25 * rate));
    let gain = 1;
    const queue = [];
    const out = [new Float32Array(length), new Float32Array(length)];
    let head = 0;
    for (let n = 0; n < length; n++) {
      const ahead = Math.min(n + look, length - 1);
      const peak = Math.max(Math.abs(dry[0][ahead]), Math.abs(dry[1][ahead]));
      while (queue.length > head && queue[queue.length - 1][1] <= peak) queue.pop();
      queue.push([ahead, peak]);
      while (queue[head][0] < n) head++;
      if (head > 4096) {
        queue.splice(0, head);
        head = 0;
      }
      const want = Math.min(1, ceiling / Math.max(queue[head][1], 1e-9));
      gain = want < gain ? gain + (want - gain) * 0.02 : 1 - (1 - gain) * release;
      const g = Math.min(gain, want < gain ? want : gain);
      out[0][n] = Math.max(-ceiling, Math.min(ceiling, dry[0][n] * g));
      out[1][n] = Math.max(-ceiling, Math.min(ceiling, dry[1][n] * g));
    }
    return out;
  }
}
