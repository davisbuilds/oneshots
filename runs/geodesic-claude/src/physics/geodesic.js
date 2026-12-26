import { horizonRadius } from './kerr.js';
import { frameScalars } from './observer.js';

/** Constants of motion and initial data for the photon received from local direction k (rain-frame components, future directed). */
export function photonFromFrame(a, r, theta, k) {
  const { s, c, w, rho, b } = frameScalars(a, r, theta);
  const energy = k[0] - b * k[1];
  const pth = rho * k[2];
  const lOverSin = w * k[3] - b * a * s * k[1];
  const n = [s, 0, c];
  const dn = [pth * c, lOverSin, -pth * s];
  const L = s * lOverSin;
  const K = pth * pth + lOverSin * lOverSin - (a * energy * c) ** 2;
  const pr = (k[1] * rho) / w;
  const delta = r * r - 2 * r + a * a;
  const root = Math.sqrt(2 * r);
  const dr = delta * pr - energy * root * w + (L * a * root) / w;
  return photonState({ a, E: energy, L, K, u: 1 / r, n, du: dr / (r * r), dn: dn.map((x) => -x) });
}

/** Photon arriving at a distant observer at inclination theta with Bardeen coordinates (alpha, beta); traced backwards. */
export function photonFromInfinity(a, theta, alpha, beta) {
  const s = Math.sin(theta);
  const c = Math.cos(theta);
  const L = -alpha * s;
  const Q = beta * beta + c * c * (alpha * alpha - a * a);
  return photonState({ a, E: 1, L, K: L * L + Q, u: 0, n: [s, 0, c], du: 1, dn: [-beta * c, alpha, beta * s] });
}

function photonState({ a, E, L, K, u, n, du, dn }) {
  const Q = K - L * L;
  return {
    a,
    E,
    L,
    K,
    Q,
    C: (L - a * E) ** 2 + Q,
    aE2: (a * E) ** 2,
    y: [n[0], n[1], n[2], u],
    v: [dn[0], dn[1], dn[2], du],
    drag: 0,
    delay: 0,
    s: 0,
  };
}

function acceleration(p, y) {
  const z = y[2];
  const u = y[3];
  const f = -(p.K + 2 * p.aE2 * z * z);
  return [
    f * y[0],
    f * y[1],
    f * z + p.aE2 * z,
    u * (p.aE2 - p.K + u * (3 * p.C - 2 * p.a * p.a * p.Q * u)),
  ];
}

/** dφ/ds beyond ψ, and dt/ds, along the backward ray (w = du/ds backward). */
export function dragRates(p, y, w) {
  const u2 = y[3] * y[3];
  const a = p.a;
  const hat = p.E * (1 + a * a * u2) - a * p.L * u2;
  const D = 1 - 2 * y[3] + a * a * u2;
  const phi = w < 0 ? (p.C * u2) / (hat - w) : (hat + w) / D;
  return {
    phi: a * (p.E - phi),
    time: u2 > 1e-12 ? ((1 + a * a * u2) * hat) / (D * u2) + a * (p.L - a * p.E * (1 - y[2] * y[2])) : 0,
  };
}

/**
 * One Runge-Kutta-Nyström step (4th order, 3 evaluations; the force does not
 * depend on velocity). Azimuth and time are Simpson quadratures whose midpoint
 * comes from the quadratic through the three force evaluations.
 */
export function nystromStep(p, h) {
  const { y, v } = p;
  const k1 = acceleration(p, y);
  const y2 = y.map((q, i) => q + 0.5 * h * v[i] + 0.125 * h * h * k1[i]);
  const k2 = acceleration(p, y2);
  const y3 = y.map((q, i) => q + h * v[i] + 0.5 * h * h * k2[i]);
  const k3 = acceleration(p, y3);
  const yn = y.map((q, i) => q + h * v[i] + ((h * h) / 6) * (k1[i] + 2 * k2[i]));
  const vn = v.map((q, i) => q + (h / 6) * (k1[i] + 4 * k2[i] + k3[i]));
  const r0 = dragRates(p, y, v[3]);
  const ym = y.map((q, i) => q + 0.5 * h * v[i] + ((h * h) / 96) * (7 * k1[i] + 6 * k2[i] - k3[i]));
  const rm = dragRates(p, ym, v[3] + (h / 24) * (5 * k1[3] + 8 * k2[3] - k3[3]));
  const r1 = dragRates(p, yn, vn[3]);
  return {
    ...p,
    y: yn,
    v: vn,
    drag: p.drag + (h / 6) * (r0.phi + 4 * rm.phi + r1.phi),
    delay: p.delay + (h / 6) * (r0.time + 4 * rm.time + r1.time),
    s: p.s + h,
  };
}

export const STEP_FAR = 0.34;
export const STEP_NEAR = 0.13;
export const RADIAL_STIFFNESS = 9;

export function stepLength(p, quality = 1) {
  const t = Math.min(Math.max((p.y[3] - 0.02) / 0.18, 0), 1);
  const angle = STEP_FAR + (STEP_NEAR - STEP_FAR) * t * t * (3 - 2 * t);
  return (quality * angle) / Math.sqrt(p.K + RADIAL_STIFFNESS * p.E * p.E);
}

/**
 * Width of a thin light bundle after the step p → next, per radian at the camera.
 * Geodesic deviation ξ″ = 3 C Σ^(−5/2) ξ along the affine parameter (dλ = Σ ds),
 * the stretching eigenvalue of the Kerr tidal field for a null ray. The geodesic
 * shader integrates the same two lines. Start from { width: 0, rate: 1 }.
 */
export function widenBundle({ width, rate }, p, next, h) {
  const a2 = p.a * p.a;
  const travel = 0.5 * h * (1 / (p.y[3] * next.y[3]) + a2 * p.y[2] * next.y[2]);
  const middle = 4 / (p.y[3] + next.y[3]) ** 2 + (a2 * (p.y[2] + next.y[2]) ** 2) / 4;
  const half = width + travel * rate;
  const turned = rate + (h * 3 * p.C * half) / middle ** 1.5;
  return { width: half + travel * turned, rate: turned };
}

/** Relative violation of the first integrals (dn/ds)² = K + a²E² n_z² and (du/ds)² = U(u). */
export function nullResidual(p) {
  const [x, y, z, u] = p.y;
  const [vx, vy, vz, w] = p.v;
  const angular = vx * vx + vy * vy + vz * vz - (p.K + p.aE2 * z * z);
  const radial =
    w * w - (p.E * p.E + (p.aE2 - p.K) * u * u + 2 * p.C * u ** 3 - p.a * p.a * p.Q * u ** 4);
  const scale = p.K + p.E * p.E;
  return { angular: angular / scale, radial: radial / scale, sphere: x * x + y * y + z * z - 1 };
}

const rotate = (n, phi) => {
  const c = Math.cos(phi);
  const s = Math.sin(phi);
  return [c * n[0] - s * n[1], s * n[0] + c * n[1], n[2]];
};

/** Direction on the sphere at the current point, frame dragging included, relative to the start azimuth. */
export const pointDirection = (p) => rotate(p.y.slice(0, 3), p.drag);

/** Integrates until escape (u = 0) or capture. onStep(state, previous) may return true to stop early. */
export function tracePhoton(start, { quality = 1, maxSteps = 4000, onStep } = {}) {
  const uHorizon = 1 / horizonRadius(start.a);
  const inside = start.y[3] > uHorizon;
  let p = start;
  for (let i = 1; i <= maxSteps; i++) {
    const h = stepLength(p, quality);
    let next = nystromStep(p, h);
    if (next.y[3] < 0) {
      let cut = h;
      for (let k = 0; k < 4; k++) {
        cut -= next.y[3] / next.v[3];
        next = nystromStep(p, cut);
      }
      onStep?.(next, p);
      return { outcome: 'escaped', steps: i, end: next, direction: pointDirection(next) };
    }
    if (onStep?.(next, p)) return { outcome: 'stopped', steps: i, end: next };
    if (next.y[3] >= uHorizon && (!inside || next.v[3] > 0)) {
      return { outcome: 'captured', steps: i, end: next };
    }
    p = next;
  }
  return { outcome: 'trapped', steps: maxSteps, end: p };
}

/** Flat drawing coordinates used for foreground geometry and the ray visualiser: r n. */
export function drawingPoint(p, phi0 = 0) {
  const d = rotate(p.y.slice(0, 3), p.drag + phi0);
  const r = 1 / Math.max(p.y[3], 1e-9);
  return [d[0] * r, d[1] * r, d[2] * r];
}

const sub = (p, q) => [p[0] - q[0], p[1] - q[1], p[2] - q[2]];
const dot3 = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
const scale3 = (p, s) => [p[0] * s, p[1] * s, p[2] * s];
const unit = (p) => scale3(p, 1 / Math.hypot(...p));
const cross3 = (p, q) => [p[1] * q[2] - p[2] * q[1], p[2] * q[0] - p[0] * q[2], p[0] * q[1] - p[1] * q[0]];

/**
 * Solves for the null geodesic that joins a camera to a nearby point.
 * legs: camera tetrad in rain-frame components. target: drawing coordinates
 * with the camera at azimuth 0. guess: starting direction (right, up, forward).
 * Returns the apparent direction in the camera frame and the photon that arrives.
 */
export function connectNull({ a, r, theta }, legs, target, guess) {
  const eye = [r * Math.sin(theta), 0, r * Math.cos(theta)];
  const sight = unit(sub(target, eye));
  const side = unit(Math.abs(sight[2]) < 0.9 ? cross3(sight, [0, 0, 1]) : cross3(sight, [1, 0, 0]));
  const lift = cross3(side, sight);
  const range = dot3(sub(target, eye), sight);
  const shoot = (d) => {
    const k = legs.e0.map((v, i) => v - d[0] * legs.right[i] - d[1] * legs.up[i] - d[2] * legs.forward[i]);
    const photon = photonFromFrame(a, r, theta, k);
    let miss = null;
    let last = eye;
    tracePhoton(photon, {
      quality: 0.35,
      maxSteps: 400,
      onStep: (p) => {
        const here = drawingPoint(p);
        const f0 = dot3(sub(last, eye), sight);
        const f1 = dot3(sub(here, eye), sight);
        if (f0 < range && f1 >= range) {
          const t = (range - f0) / (f1 - f0);
          const off = sub(last.map((v, i) => v + t * (here[i] - v)), target);
          miss = [dot3(off, side), dot3(off, lift)];
          return true;
        }
        last = here;
        return false;
      },
    });
    return miss && { miss, photon };
  };
  const bend = (d, x, y) => {
    const s = unit(Math.abs(d[1]) < 0.9 ? cross3(d, [0, 1, 0]) : cross3(d, [1, 0, 0]));
    const l = cross3(s, d);
    return unit(d.map((v, i) => v + x * s[i] + y * l[i]));
  };
  let d = unit(guess);
  let best = null;
  const e = 1e-4;
  for (let i = 0; i < 8; i++) {
    const at = shoot(d);
    const px = at && shoot(bend(d, e, 0));
    const py = at && shoot(bend(d, 0, e));
    if (!px || !py) break;
    const error = Math.hypot(...at.miss);
    if (!best || error < best.error) best = { direction: d, photon: at.photon, error };
    if (error < 1e-6 * range) break;
    const j = [(px.miss[0] - at.miss[0]) / e, (py.miss[0] - at.miss[0]) / e, (px.miss[1] - at.miss[1]) / e, (py.miss[1] - at.miss[1]) / e];
    const det = j[0] * j[3] - j[1] * j[2];
    if (Math.abs(det) < 1e-12) break;
    let x = -(j[3] * at.miss[0] - j[1] * at.miss[1]) / det;
    let y = -(j[0] * at.miss[1] - j[2] * at.miss[0]) / det;
    const size = Math.hypot(x, y);
    if (size > 0.4) [x, y] = [(x * 0.4) / size, (y * 0.4) / size];
    d = bend(d, x, y);
  }
  return best;
}
