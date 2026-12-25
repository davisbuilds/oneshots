import { mulberry32 } from '../physics/kerr.js';

/** Geometry of the shepherd moon: a cratered body cut into convex pieces, with the side that faces the hole pulled away along the tidal stream. */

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

/** Pieces of a power diagram: one heavy core, broad plates around it, and a crushed cap on the side that faces the hole. */
function fracture(rand) {
  const onSphere = () => {
    const z = rand() * 2 - 1;
    const p = rand() * 2 * Math.PI;
    const s = Math.sqrt(1 - z * z);
    return [s * Math.cos(p), s * Math.sin(p), z];
  };
  const seeds = [{ p: [0.24, 0.02, 0], w: 0.62, detail: 60 }];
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
  scatter(60, 0.16, 0.014, 11, (d) => (d[0] < -0.44 ? d.map((v) => v * (0.62 + 0.36 * rand())) : null));
  scatter(5, 0.62, 0.05, 24, (d) => (d[0] > -0.42 && d[0] < 0.55 ? d.map((v) => v * 0.84) : null));
  scatter(16, 0.11, 0.004, 9, (d) => (Math.abs(d[1] * 0.8 + d[2] * 0.6 - 0.25 * d[0]) < 0.07 && d[0] > -0.5 ? d.map((v) => v * 0.94) : null));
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
  const craters = Array.from({ length: 90 }, () => {
    const p = [rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1];
    const l = Math.hypot(...p) || 1;
    return { d: p.map((v) => v / l), size: 0.05 + 0.5 * rand() ** 3.4 };
  });
  const surface = (d) => {
    let h = 0.11 * fbm(d[0] * 1.4 + 3, d[1] * 1.4, d[2] * 1.4, 6);
    h -= 0.05 * Math.abs(fbm(d[0] * 2.6 + 9, d[1] * 2.6, d[2] * 2.6, 5)) ** 0.7;
    for (const c of craters) {
      const q = Math.acos(Math.min(1, d[0] * c.d[0] + d[1] * c.d[1] + d[2] * c.d[2])) / c.size;
      if (q < 1.6) h += c.size * (q < 1 ? 0.30 * (q * q - 0.74) : 0.078 * Math.exp(-(q - 1) * 6));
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
    const loose = Math.max(0, -s[0] - 0.36) / 0.62;
    const pull = 0.62 * loose ** 1.5;
    const shift = [
      -pull * (0.55 + 0.9 * rand()) + 0.008 * (rand() - 0.5),
      s[1] * pull * 0.7 + pull * (0.35 + 0.75 * rand()),
      s[2] * pull * 0.8 + pull * 0.4 * (rand() - 0.5),
    ];
    const axis = normalizeTo([rand() - 0.5, rand() - 0.5, rand() - 0.5]);
    const twist = (rand() - 0.5) * (detail > 30 ? 0 : 0.035 + pull * 3.2);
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
export function buildDebris({ count = 900, seed = 5 } = {}) {
  const rand = mulberry32(seed);
  const noise = lattice(seed);
  const { points, index } = icosphere(3);
  const position = new Float32Array(points.length * 3);
  points.forEach((d, i) => {
    const r = 1 + 0.55 * noise(d[0] * 1.7 + 4, d[1] * 1.7, d[2] * 1.7) + 0.16 * noise(d[0] * 5, d[1] * 5, d[2] * 5);
    position.set([d[0] * r, d[1] * r * 0.72, d[2] * r * 0.86], i * 3);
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
    const size = 0.005 + 0.07 * rand() ** 7;
    place.set([radial + (rand() - 0.5) * 0.5, along, height, size], i * 4);
    spin.set([rand() * 2 - 1, rand() * 2 - 1, rand() * 2 - 1, rand() * 6.283], i * 4);
  }
  geometry.setAttribute('place', new THREE.InstancedBufferAttribute(place, 4));
  geometry.setAttribute('spin', new THREE.InstancedBufferAttribute(spin, 4));
  geometry.instanceCount = count;
  return geometry;
}

/** Ice dust: sublimated grains leave the lit cracks, are pushed away from the disk's light and shear into a curved tail. */
export function buildTail({ count = 90000, seed = 23 } = {}) {
  const rand = mulberry32(seed);
  const position = new Float32Array(count * 3);
  const grain = new Float32Array(count * 2);
  for (let i = 0; i < count; i++) {
    const age = rand() ** 1.35;
    const a = rand() * 6.2832;
    const z = rand() * 2 - 1;
    const s = Math.sqrt(1 - z * z);
    const shell = 0.9 + 0.25 * rand();
    const spread = 0.22 + 1.5 * age ** 1.2;
    const gauss = () => rand() + rand() + rand() - 1.5;
    const strand = Math.floor(rand() * 26);
    const lane = [Math.sin(strand * 12.9) * 0.55, Math.sin(strand * 78.2) * 0.4, Math.sin(strand * 37.7) * 0.42];
    const tight = rand() < 0.62 ? 0.16 : 1;
    position.set(
      [
        s * Math.cos(a) * shell * (1 - 0.6 * age) + 3.4 * age * age + (lane[0] + gauss() * tight * 0.5) * spread,
        s * Math.sin(a) * shell * (1 - 0.6 * age) - 11.5 * age ** 1.25 + (lane[1] * 0.5 + gauss() * tight * 0.45) * spread,
        z * shell * (1 - 0.75 * age) + (lane[2] + gauss() * tight * 0.34) * spread,
      ],
      i * 3,
    );
    grain.set([age, rand()], i * 2);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(position, 3));
  geometry.setAttribute('grain', new THREE.BufferAttribute(grain, 2));
  return geometry;
}
