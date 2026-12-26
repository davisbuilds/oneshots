import { horizonRadius, zamo } from './kerr.js';

/**
 * Local observers. The reference frame is the "rain" frame: free fall from
 * rest at infinity, whose orthonormal coframe (Doran form of Kerr) is regular
 * at the horizon. With w = sqrt(r²+a²), ρ² = r²+a²cos²θ, b = sqrt(2r)/ρ:
 *
 *   ω0 = dT
 *   ω1 = (ρ/w) dr + b (dT - a sin²θ dφ)
 *   ω2 = ρ dθ
 *   ω3 = w sinθ dφ
 *
 * A camera is the fall triad boosted radially outward (hover = 1 gives the
 * zero-angular-momentum observer) and then by any local velocity. Its legs are
 * returned as rows of rain-frame components (e0, right, up, forward).
 */

const dot4 = (p, q) => -p[0] * q[0] + p[1] * q[1] + p[2] * q[2] + p[3] * q[3];

export function frameScalars(a, r, theta) {
  const s = Math.sin(theta);
  const c = Math.cos(theta);
  const w = Math.sqrt(r * r + a * a);
  const rho = Math.sqrt(r * r + a * a * c * c);
  return { s, c, w, rho, b: Math.sqrt(2 * r) / rho };
}

/** Free-fall triad aligned with the radial, polar and axial directions of the hovering observer. */
export function fallTriad(a, r, theta) {
  const { s, w, b } = frameScalars(a, r, theta);
  const n = Math.hypot(w, b * a * s);
  return {
    e0: [1, 0, 0, 0],
    er: [0, w / n, 0, (b * a * s) / n],
    eth: [0, 0, 1, 0],
    eph: [0, (-b * a * s) / n, 0, w / n],
  };
}

function boost(frame, beta) {
  const v2 = beta[0] ** 2 + beta[1] ** 2 + beta[2] ** 2;
  if (v2 < 1e-24) return frame;
  const g = 1 / Math.sqrt(1 - v2);
  const legs = [frame.er, frame.eth, frame.eph];
  const e0 = frame.e0.map((x, i) => g * (x + beta[0] * legs[0][i] + beta[1] * legs[1][i] + beta[2] * legs[2][i]));
  const out = legs.map((leg, j) =>
    leg.map((x, i) => {
      let value = x + g * beta[j] * frame.e0[i];
      for (let k = 0; k < 3; k++) value += ((g - 1) * beta[j] * beta[k] * legs[k][i]) / v2;
      return value;
    }),
  );
  return { e0, er: out[0], eth: out[1], eph: out[2] };
}

export const MAX_HOVER_RAPIDITY = 7;

/** hover in [0, 1] interpolates rapidity from free fall to the hovering observer; beta is a further local velocity. */
export function observerFrame({ a, r, theta, hover = 1, beta = [0, 0, 0] }) {
  const lapse = r > horizonRadius(a) ? zamo(a, r, theta).lapse : 0;
  const escape = Math.min(Math.atanh(Math.sqrt(Math.max(1 - lapse * lapse, 0))), MAX_HOVER_RAPIDITY);
  const outward = Math.tanh(hover * escape);
  return boost(boost(fallTriad(a, r, theta), [outward, 0, 0]), beta);
}

export function cameraLegs(observer, orientation) {
  const frame = observerFrame(observer);
  const mix = ([x, y, z]) => frame.er.map((_, i) => x * frame.er[i] + y * frame.eth[i] + z * frame.eph[i]);
  return {
    e0: frame.e0,
    right: mix(orientation.right),
    up: mix(orientation.up),
    forward: mix(orientation.forward),
  };
}

/** dt/dτ, dr/dτ and dφ/dτ of the observer in Boyer-Lindquist time (ingoing regular azimuth for φ). */
export function observerRates({ a, r, theta }, e0) {
  const { s, w, rho, b } = frameScalars(a, r, theta);
  const dphi = s > 1e-9 ? e0[3] / (w * s) : 0;
  const dr = ((e0[1] - b * (e0[0] - a * s * s * dphi)) * w) / rho;
  const delta = r * r - 2 * r + a * a;
  return { dT: e0[0], dr, dphi, dt: e0[0] - ((Math.sqrt(2 * r) * w) / delta) * dr };
}

export { dot4 };
