import { mulberry32 } from '../physics/kerr.js';

/**
 * Void-and-cluster dither tile (Ulichney 1993), size × size ranks in [0, 1).
 * Neighbouring pixels get well-separated values, so the residue of a stochastic
 * integral is fine isotropic grain instead of clumps.
 */
export function blueNoise(size = 64, sigma = 1.9, seed = 3) {
  const n = size * size;
  const rand = mulberry32(seed);
  const reach = Math.ceil(sigma * 3.2);
  const kernel = [];
  for (let y = -reach; y <= reach; y++) {
    for (let x = -reach; x <= reach; x++) kernel.push([x, y, Math.exp(-(x * x + y * y) / (2 * sigma * sigma))]);
  }
  const energy = new Float64Array(n);
  const on = new Uint8Array(n);
  const flip = (i, sign) => {
    on[i] = sign > 0 ? 1 : 0;
    const px = i % size;
    const py = (i - px) / size;
    for (const [x, y, w] of kernel) {
      energy[((py + y + size) % size) * size + ((px + x + size) % size)] += sign * w;
    }
  };
  const extreme = (state, sign) => {
    let best = -1;
    let value = -Infinity;
    for (let i = 0; i < n; i++) {
      if (on[i] === state && sign * energy[i] > value) {
        value = sign * energy[i];
        best = i;
      }
    }
    return best;
  };
  const initial = Math.floor(n / 10);
  for (let made = 0; made < initial; ) {
    const i = Math.floor(rand() * n);
    if (!on[i]) {
      flip(i, 1);
      made += 1;
    }
  }
  for (let pass = 0; pass < n; pass++) {
    const cluster = extreme(1, 1);
    flip(cluster, -1);
    const hole = extreme(0, -1);
    flip(hole, 1);
    if (hole === cluster) break;
  }
  const rank = new Float32Array(n);
  const start = Uint8Array.from(on);
  const saved = Float64Array.from(energy);
  for (let k = initial - 1; k >= 0; k--) {
    const i = extreme(1, 1);
    flip(i, -1);
    rank[i] = k;
  }
  on.set(start);
  energy.set(saved);
  for (let k = initial; k < n; k++) {
    const i = extreme(0, -1);
    flip(i, 1);
    rank[i] = k;
  }
  return rank.map((k) => (k + 0.5) / n);
}
