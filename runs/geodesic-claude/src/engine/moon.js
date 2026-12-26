import { mulberry32 } from '../physics/kerr.js';

/** Geometry of the shepherd moon: an old cratered globe that has lost one flank. The broken pieces are convex and drift off along the wound's axis. */
const WOUND = [-0.62, 0.42, 0.66].map((v, i, all) => v / Math.hypot(...all));
const along = (d) => d[0] * WOUND[0] + d[1] * WOUND[1] + d[2] * WOUND[2];

function lattice(seed) {
  const rand = mulberry32(seed);
  const table = new Float32Array(4096);
  for (let i = 0; i < 4096; i++) table[i] = rand() * 2 - 1;
  const at = (x, y, z) => table[((x * 73856093) ^ (y * 19349663) ^ (z * 83492791)) & 4095];
  return (x, y, z) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const iz = Math.floor(z);
    const fade = (t) => t * t * t * (t * (t * 6 - 15) + 10);
    const u = fade(x - ix);
    const v = fade(y - iy);
    const w = fade(z - iz);
    const mix = (p, q, t) => p + (q - p) * t;
    return mix(
      mix(mix(at(ix, iy, iz), at(ix + 1, iy, iz), u), mix(at(ix, iy + 1, iz), at(ix + 1, iy + 1, iz), u), v),
      mix(mix(at(ix, iy, iz + 1), at(ix + 1, iy, iz + 1), u), mix(at(ix, iy + 1, iz + 1), at(ix + 1, iy + 1, iz + 1), u), v),
      w,
    );
  };
}

const normalizeTo = (p) => {
  const l = Math.hypot(...p) || 1;
  return p.map((v) => v / l);
};

function icosphere(detail) {
  const source = new THREE.IcosahedronGeometry(1, detail).getAttribute('position');
  const index = [];
  const points = [];
  const seen = new Map();
  for (let i = 0; i < source.count; i++) {
    const p = [source.getX(i), source.getY(i), source.getZ(i)];
    const key = p.map((v) => Math.round(v * 1e5)).join();
    if (!seen.has(key)) {
      seen.set(key, points.length);
      points.push(p);
    }
    index.push(seen.get(key));
  }
  return { points, index };
}

/** Pieces of a power diagram: one heavy core and a crushed cap where the flank came off. */
function fracture(rand) {
  const onSphere = () => {
    const z = rand() * 2 - 1;
    const p = rand() * 2 * Math.PI;
    const s = Math.sqrt(1 - z * z);
    return [s * Math.cos(p), s * Math.sin(p), z];
  };
  const seeds = [{ p: WOUND.map((v) => v * -0.22), w: 0.70, detail: 104 }];
  const scatter = (count, spacing, weight, detail, place) => {
    for (let tries = 0, made = 0; made < count && tries < 6000; tries++) {
      const p = place(onSphere());
      if (!p || Math.hypot(...p) > 0.985) continue;
      const near = seeds.some((q, i) => i > 0 && Math.hypot(p[0] - q.p[0], p[1] - q.p[1], p[2] - q.p[2]) < spacing);
      if (near) continue;
      seeds.push({ p, w: weight * (0.4 + rand()), detail });
      made += 1;
    }
  };
  scatter(7, 0.30, 0.016, 20, (d) => (along(d) > 0.70 ? d.map((v) => v * (0.74 + 0.16 * rand())) : null));
  scatter(380, 0.058, 0.0020, 7, (d) => (along(d) > 0.60 ? d.map((v) => v * (0.60 + 0.38 * rand())) : null));
  return seeds;
}

export function buildMoon({ seed = 11 } = {}) {
  const rand = mulberry32(seed);
  const noise = lattice(seed + 1);
  const fbm = (x, y, z, octaves) => {
    let sum = 0;
    let amp = 0.5;
    for (let o = 0; o < octaves; o++) {
      sum += amp * noise(x, y, z);
      x = x * 2.03 + 17;
      y = y * 2.03 + 5;
      z = z * 2.03 + 11;
      amp *= 0.5;
    }
    return sum;
  };
  const craters = Array.from({ length: 620 }, () => {
    const p = [rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1];
    const l = Math.hypot(...p) || 1;
    const size = Math.min(0.022 * (rand() + 1e-3) ** -0.52, 0.34);
    return { d: p.map((v) => v / l), size, fresh: 0.45 + 0.6 * rand(), cut: Math.cos(Math.min(2 * size, 3)) };
  });
  const surface = (d) => {
    let h = 0.055 * fbm(d[0] * 1.1 + 3, d[1] * 1.1, d[2] * 1.1, 2) + 0.022 * fbm(d[0] * 5 + 3, d[1] * 5, d[2] * 5, 5);
    for (const c of craters) {
      const cosine = d[0] * c.d[0] + d[1] * c.d[1] + d[2] * c.d[2];
      if (cosine < c.cut) continue;
      const q = Math.acos(Math.min(1, cosine)) / c.size;
      h += c.size ** 0.85 * c.fresh * (q < 1 ? 0.17 * (q ** 3 - 0.78) : 0.0374 * Math.exp(-(q - 1) * 4.5) * (2 - q));
    }
    return 1 + h;
  };

  const seeds = fracture(rand);
  const position = [];
  const home = [];
  const skin = [];
  const indices = [];
  const meshes = new Map();
  for (const { p: s, w, detail } of seeds) {
    if (!meshes.has(detail)) meshes.set(detail, icosphere(detail));
    const { points, index } = meshes.get(detail);
    const planes = seeds
      .filter((q) => q.p !== s)
      .map((q) => {
        const n = [q.p[0] - s[0], q.p[1] - s[1], q.p[2] - s[2]];
        const l = Math.hypot(...n);
        return { n: n.map((v) => v / l), reach: (l * l + w - q.w) / (2 * l) - 0.002 };
      });
    if (planes.some(({ reach }) => reach < 0.012)) continue;
    const loose = Math.max(0, along(s) - 0.44) / 0.54;
    const pull = detail > 50 ? 0 : 0.42 * loose ** 1.4;
    const shift = [
      ...[0, 1, 2].map((k) => pull * (WOUND[k] * (0.45 + 0.9 * rand()) + s[k] * 0.55 + 0.35 * (rand() - 0.5)) + 0.004 * (rand() - 0.5)),
    ];
    const axis = normalizeTo([rand() - 0.5, rand() - 0.5, rand() - 0.5]);
    const twist = (rand() - 0.5) * (detail > 50 ? 0 : 0.05 + pull * 3.2);
    const base = position.length / 3;
    const ss = s[0] ** 2 + s[1] ** 2 + s[2] ** 2;
    const ct = Math.cos(twist);
    const st = Math.sin(twist);
    for (const d of points) {
      const sd = s[0] * d[0] + s[1] * d[1] + s[2] * d[2];
      let face = Infinity;
      for (const { n, reach } of planes) {
        const c = d[0] * n[0] + d[1] * n[1] + d[2] * n[2];
        if (c > 1e-4) face = Math.min(face, reach / c);
      }
      let outer = -sd + Math.sqrt(sd * sd + 1 - ss);
      for (let pass = 0; pass < 2; pass++) {
        const q = [s[0] + outer * d[0], s[1] + outer * d[1], s[2] + outer * d[2]];
        const l = Math.hypot(...q);
        const height = surface(q.map((v) => v / l));
        outer = -sd + Math.sqrt(Math.max(sd * sd + height * height - ss, 0.0004));
      }
      const isSkin = outer < face;
      let t = Math.min(outer, face);
      const near = Math.max(0.03 - Math.abs(outer - face), 0) / 0.03;
      t -= near * near * 0.008;
      const p = [s[0] + t * d[0], s[1] + t * d[1], s[2] + t * d[2]];
      if (!isSkin) {
        const rough = Math.min(0.045, t * 0.3) * (1.1 * fbm(p[0] * 6, p[1] * 6, p[2] * 6, 4) - 0.35);
        for (let k = 0; k < 3; k++) p[k] += d[k] * rough;
      }
      home.push(...p);
      const v = [p[0] - s[0], p[1] - s[1], p[2] - s[2]];
      const kv = (axis[0] * v[0] + axis[1] * v[1] + axis[2] * v[2]) * (1 - ct);
      position.push(
        v[0] * ct + (axis[1] * v[2] - axis[2] * v[1]) * st + axis[0] * kv + s[0] + shift[0],
        v[1] * ct + (axis[2] * v[0] - axis[0] * v[2]) * st + axis[1] * kv + s[1] + shift[1],
        v[2] * ct + (axis[0] * v[1] - axis[1] * v[0]) * st + axis[2] * kv + s[2] + shift[2],
      );
      skin.push(isSkin ? 1 : 0);
    }
    for (const j of index) indices.push(base + j);
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(position), 3));
  geometry.setAttribute('home', new THREE.BufferAttribute(new Float32Array(home), 3));
  geometry.setAttribute('skin', new THREE.BufferAttribute(new Float32Array(skin), 1));
  geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(indices), 1));
  geometry.computeVertexNormals();
  return geometry;
}

/** Instanced shards along the tidal streams: inner debris runs ahead, outer debris falls behind, as Kepler shear requires. */
export function buildDebris({ count = 1500, seed = 5 } = {}) {
  const rand = mulberry32(seed);
  const noise = lattice(seed);
  const { points, index } = icosphere(3);
  const position = new Float32Array(points.length * 3);
  const breaks = Array.from({ length: 11 }, () => {
    const z = 2 * rand() - 1;
    const around = 2 * Math.PI * rand();
    const s = Math.sqrt(1 - z * z);
    return [s * Math.cos(around), s * Math.sin(around), z, 0.62 + 0.42 * rand()];
  });
  points.forEach((d, i) => {
    const cut = breaks.reduce((least, [x, y, z, h]) => Math.min(least, h / Math.max(d[0] * x + d[1] * y + d[2] * z, 1e-3)), 1.35);
    const r = cut * (1 + 0.10 * noise(d[0] * 5, d[1] * 5, d[2] * 5));
    position.set([d[0] * r * 1.1, d[1] * r * 0.74, d[2] * r * 0.9], i * 3);
  });
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  const place = new Float32Array(count * 4);
  const spin = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const inner = rand() < 0.86;
    const age = rand() ** 1.7 * 7;
    const radial = (inner ? -1 : 1) * (1.02 + 0.42 * rand() + 0.10 * age);
    const along = -radial * age * 0.62 + (rand() - 0.5) * (0.9 + age * 0.35);
    const height = (rand() + rand() - 1) * (0.62 + 0.12 * age);
    const size = Math.min(0.0042 * (rand() + 1e-3) ** -0.62, 0.13);
    place.set([radial + (rand() - 0.5) * 0.5, along, height, size], i * 4);
    spin.set([rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1, rand() * 6.283], i * 4);
  }
  geometry.setAttribute('place', new THREE.InstancedBufferAttribute(place, 4));
  geometry.setAttribute('spin', new THREE.InstancedBufferAttribute(spin, 4));
  geometry.instanceCount = count;
  return geometry;
}

/** Bounds of the vapour tail in the moon's frame, in moon radii. */
export const TAIL_BOX = { low: [-3.4, -12.6, -2.9], high: [6.4, 3.0, 2.9] };

export function buildTail() {
  const { low, high } = TAIL_BOX;
  const position = [];
  for (let i = 0; i < 8; i++) for (let k = 0; k < 3; k++) position.push((i >> k) & 1 ? high[k] : low[k]);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(position), 3));
  geometry.setIndex([0, 2, 1, 1, 2, 3, 4, 5, 6, 5, 7, 6, 0, 1, 4, 1, 5, 4, 2, 6, 3, 3, 6, 7, 0, 4, 2, 2, 4, 6, 1, 3, 5, 3, 7, 5]);
  return geometry;
}
