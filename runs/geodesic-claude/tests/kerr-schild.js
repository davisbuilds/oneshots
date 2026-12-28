/**
 * An independent geodesic integrator for the tests. It shares no equations
 * with the engine: Cartesian Kerr-Schild coordinates, the Hamiltonian
 * H = (η^{μν} p_μ p_ν - f (l·p)²) / 2, numerical metric gradients and RK4.
 */
export function radius(a, [x, y, z]) {
  const w = x * x + y * y + z * z - a * a;
  return Math.sqrt(0.5 * (w + Math.sqrt(w * w + 4 * a * a * z * z)));
}

export function hamiltonian(a, x, p) {
  const r = radius(a, x);
  const f = (2 * r ** 3) / (r ** 4 + a * a * x[2] * x[2]);
  const d = r * r + a * a;
  const l = [(r * x[0] + a * x[1]) / d, (r * x[1] - a * x[0]) / d, x[2] / r];
  const lp = -p[0] + l[0] * p[1] + l[1] * p[2] + l[2] * p[3];
  return 0.5 * (-p[0] * p[0] + p[1] * p[1] + p[2] * p[2] + p[3] * p[3] - f * lp * lp);
}

function flow(a, s) {
  const x = s.slice(0, 3);
  const p = s.slice(3);
  const out = new Array(7).fill(0);
  const e = 1e-5;
  for (let i = 0; i < 3; i++) {
    const hi = p.slice();
    const lo = p.slice();
    hi[i + 1] += e;
    lo[i + 1] -= e;
    out[i] = (hamiltonian(a, x, hi) - hamiltonian(a, x, lo)) / (2 * e);
    const xh = x.slice();
    const xl = x.slice();
    const step = e * Math.max(1, Math.abs(x[i]));
    xh[i] += step;
    xl[i] -= step;
    out[i + 4] = -(hamiltonian(a, xh, p) - hamiltonian(a, xl, p)) / (2 * step);
  }
  return out;
}

export function rk4(a, s, h) {
  const add = (q, k, c) => q.map((v, i) => v + c * k[i]);
  const k1 = flow(a, s);
  const k2 = flow(a, add(s, k1, h / 2));
  const k3 = flow(a, add(s, k2, h / 2));
  const k4 = flow(a, add(s, k3, h));
  return s.map((v, i) => v + (h / 6) * (k1[i] + 2 * k2[i] + 2 * k3[i] + k4[i]));
}

/** Converts an engine photon state (Mino-time constants) at azimuth 0 to Cartesian Kerr-Schild position and covector. */
export function fromEngine(photon) {
  const { a, E, L } = photon;
  const [nx, , nz, u] = photon.y;
  const r = 1 / u;
  const s = nx;
  const c = nz;
  const delta = r * r - 2 * r + a * a;
  const prBL = photon.v[3] / (u * u) / delta;
  const pr = prBL + (2 * r * E - a * L) / delta;
  const pth = -(photon.v[0] * c - photon.v[2] * s);
  const rows = [
    [s, 0, c],
    [r * c, a * c, -r * s],
    [-a * s, r * s, 0],
  ];
  const rhs = [pr, pth, L];
  const det = (m) =>
    m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) -
    m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) +
    m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
  const base = det(rows);
  const p = [0, 1, 2].map((j) => det(rows.map((row, i) => row.map((v, k) => (k === j ? rhs[i] : v)))) / base);
  return [r * s, a * s, r * c, -E, ...p];
}

export function traceBack(a, state, { rStop, step = 0.01, maxSteps = 200000 }) {
  let s = state;
  const rHorizon = 1 + Math.sqrt(1 - a * a);
  for (let i = 0; i < maxSteps; i++) {
    const r = radius(a, s);
    if (r < rHorizon * 1.01) return { outcome: 'captured', state: s };
    const h = step * Math.min(r * 0.4, 20, 2 * (r - rHorizon));
    const next = rk4(a, s, -h);
    const rn = radius(a, next);
    if (rn > rStop && rn > r) {
      let cut = h;
      let end = next;
      for (let k = 0; k < 6; k++) {
        const slope = (radius(a, rk4(a, s, -cut * 1.0001)) - radius(a, end)) / (cut * 0.0001);
        cut -= (radius(a, end) - rStop) / slope;
        end = rk4(a, s, -cut);
      }
      return { outcome: 'escaped', state: end };
    }
    s = next;
  }
  return { outcome: 'trapped', state: s };
}

export function anglesOf(a, s) {
  const r = radius(a, s);
  const cos = s[2] / r;
  const phi = Math.atan2(s[1], s[0]) - Math.atan2(a, r);
  const sin = Math.sqrt(1 - cos * cos);
  return [sin * Math.cos(phi), sin * Math.sin(phi), cos];
}
