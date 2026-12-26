import { criticalCurve } from './kerr.js';
import { dot4, frameScalars } from './observer.js';

/**
 * The critical curve as a finite, possibly moving, observer sees it: the
 * directions whose rays wind onto a spherical photon orbit. Each orbit fixes
 * L/E and Q/E²; the null condition then fixes the local momentum up to the
 * sign of dr, which is outward for a camera outside that orbit.
 * Returns unit vectors (right, up, forward) in order around the closed curve.
 */
export function criticalDirections({ a, r, theta }, legs, samples = 96) {
  const { s, c, w, rho, b } = frameScalars(a, r, theta);
  const root = Math.sqrt(2 * r);
  const delta = r * r - 2 * r + a * a;
  const half = criticalCurve(a, theta, samples);
  const loop = [...half.map((p) => [p, 1]), ...half.slice(1, -1).reverse().map((p) => [p, -1])];
  const out = [];
  for (const [p, sign] of loop) {
    const twist = -p.alpha;
    const L = twist * s;
    const k2 = (sign * p.beta) / rho;
    const drag = (b * a * s) / w;
    const A = delta / (w * w);
    const B = -b + (twist * drag) / w;
    const C = -1 + k2 * k2 + (twist / w) ** 2;
    const disc = B * B - A * C;
    if (disc < 0) {
      out.push(null);
      continue;
    }
    const q = -(B + (B < 0 ? -1 : 1) * Math.sqrt(disc));
    const wanted = r > p.radius ? 1 : -1;
    const speed = (y) => (delta * y * rho) / w - root * w + (L * a * root) / w;
    const roots = [q / A, C / q].filter(Number.isFinite);
    const y = roots.reduce((best, x) => (wanted * speed(x) > wanted * speed(best) ? x : best));
    const k = [1 + b * y, y, k2, twist / w + drag * y];
    const energy = -dot4(k, legs.e0);
    out.push([legs.right, legs.up, legs.forward].map((leg) => -dot4(k, leg) / energy));
  }
  return out;
}
