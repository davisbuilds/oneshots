/**
 * Kerr geometry in units G = c = M = 1, spin a = a* in [0, 0.998].
 *
 * Photon paths use Mino time s (ds = dλ/Σ) and the variables u = 1/r and
 * n = the unit vector (sinθ cosψ, sinθ sinψ, cosθ), where ψ' = L/sin²θ:
 *
 *   u'' = (a²E² - L² - Q) u + 3 C u² - 2 a² Q u³,       C = (L - aE)² + Q
 *   n'' = -(K + 2 a²E² n_z²) n + a²E² n_z ẑ,            K = L² + Q
 *   φ'  = ψ' - aE + a (p̂ + w) / D,   p̂ = E(1 + a²u²) - aLu²,  D = 1 - 2u + a²u²
 *
 * These are the exact Carter equations differentiated once. They are
 * polynomial, with no square-root turning points, no polar singularity and no
 * horizon singularity in u and n. φ here is the ingoing Kerr azimuth.
 */

export const M_PER_RS = 0.5;

export const horizonRadius = (a) => 1 + Math.sqrt(1 - a * a);
export const cauchyRadius = (a) => 1 - Math.sqrt(1 - a * a);
export const ergosphereRadius = (a, mu) => 1 + Math.sqrt(1 - a * a * mu * mu);

export function iscoRadius(a, prograde = true) {
  const z1 = 1 + Math.cbrt(1 - a * a) * (Math.cbrt(1 + a) + Math.cbrt(1 - a));
  const z2 = Math.sqrt(3 * a * a + z1 * z1);
  const root = Math.sqrt((3 - z1) * (3 + z1 + 2 * z2));
  return prograde ? 3 + z2 - root : 3 + z2 + root;
}

export function photonOrbitRadius(a, prograde = true) {
  return 2 * (1 + Math.cos((2 / 3) * Math.acos(prograde ? -a : a)));
}

/** Impact parameter in the equatorial plane at which light is just captured: it settles on the circular photon orbit. */
export function captureEdge(a, prograde = true) {
  return 3 * Math.sqrt(photonOrbitRadius(a, prograde)) + (prograde ? -a : a);
}

export function sphericalPhotonConstants(a, r) {
  const xi = -(r * r * r - 3 * r * r + a * a * r + a * a) / (a * (r - 1));
  const eta = (-(r ** 3) * (r ** 3 - 6 * r * r + 9 * r - 4 * a * a)) / (a * a * (r - 1) ** 2);
  return { xi, eta };
}

/** Bardeen's critical curve: celestial coordinates (alpha, beta >= 0) seen from inclination theta at infinity, with the photon-orbit radius of each point. */
export function criticalCurve(a, theta, samples = 400) {
  if (a < 1e-5) {
    return Array.from({ length: samples }, (_, i) => {
      const t = (Math.PI * i) / (samples - 1);
      return { alpha: -Math.sqrt(27) * Math.cos(t), beta: Math.sqrt(27) * Math.sin(t), radius: 3 };
    });
  }
  const s = Math.sin(theta);
  const c = Math.cos(theta);
  const at = (r) => {
    const { xi, eta } = sphericalPhotonConstants(a, r);
    return { alpha: -xi / s, beta2: eta + a * a * c * c - (xi * xi * c * c) / (s * s) };
  };
  const lo = photonOrbitRadius(a, true);
  const hi = photonOrbitRadius(a, false);
  let mid = lo;
  let best = -Infinity;
  for (let i = 1; i < 400; i++) {
    const r = lo + ((hi - lo) * i) / 400;
    const v = at(r).beta2;
    if (v > best) [best, mid] = [v, r];
  }
  const edge = (outside, inside) => {
    if (at(outside).beta2 >= 0) return outside;
    for (let i = 0; i < 80; i++) {
      const m = 0.5 * (outside + inside);
      if (at(m).beta2 >= 0) inside = m;
      else outside = m;
    }
    return inside;
  };
  const r0 = edge(lo, mid);
  const r1 = edge(hi, mid);
  return Array.from({ length: samples }, (_, i) => {
    const r = r0 + (r1 - r0) * 0.5 * (1 - Math.cos((Math.PI * i) / (samples - 1)));
    const p = at(r);
    return { alpha: p.alpha, beta: Math.sqrt(Math.max(p.beta2, 0)), radius: r };
  });
}

export const keplerOmega = (a, r) => 1 / (r ** 1.5 + a);

/** Prograde circular equatorial geodesic: 4-velocity u^t(1, 0, 0, Ω), energy and angular momentum per unit mass. */
export function circularOrbit(a, r) {
  const x = r ** -1.5;
  const norm = Math.sqrt(1 - 3 / r + 2 * a * x);
  return {
    omega: keplerOmega(a, r),
    ut: (1 + a * x) / norm,
    energy: (1 - 2 / r + a * x) / norm,
    angularMomentum: (Math.sqrt(r) * (1 - 2 * a * x + (a * a) / (r * r))) / norm,
  };
}

/** Frequency ratio received-at-infinity / emitted for disk matter at r and photon impact parameter xi = L/E. */
export function diskRedshift(a, r, xi) {
  const { ut, omega } = circularOrbit(a, r);
  return 1 / (ut * (1 - omega * xi));
}

/** Boyer-Lindquist metric pieces: lapse, frame-drag rate and proper circumference radius. */
export function zamo(a, r, theta) {
  const s2 = Math.sin(theta) ** 2;
  const sigma = r * r + a * a * (1 - s2);
  const delta = r * r - 2 * r + a * a;
  const big = (r * r + a * a) ** 2 - delta * a * a * s2;
  return {
    lapse: Math.sqrt(Math.max((sigma * delta) / big, 0)),
    omega: (2 * a * r) / big,
    radius: Math.sqrt((big / sigma) * s2),
  };
}

/** Speed of the circular equatorial geodesic at r measured by the local zero-angular-momentum observer. */
export function orbitalSpeed(a, r) {
  const z = zamo(a, r, Math.PI / 2);
  return ((keplerOmega(a, r) - z.omega) * z.radius) / z.lapse;
}

/** Page & Thorne (1974) flux F(r) up to the constant Mdot/(4π), zero torque at the ISCO. */
export function pageThorneFlux(spin, r) {
  const a = Math.max(spin, 1e-6);
  const x0 = Math.sqrt(iscoRadius(a));
  const x = Math.sqrt(r);
  if (x <= x0) return 0;
  const third = Math.acos(a) / 3;
  const roots = [2 * Math.cos(third - Math.PI / 3), 2 * Math.cos(third + Math.PI / 3), -2 * Math.cos(third)];
  let bracket = x - x0 - 1.5 * a * Math.log(x / x0);
  for (let i = 0; i < 3; i++) {
    const p = roots[i];
    const q = roots[(i + 1) % 3];
    const s = roots[(i + 2) % 3];
    bracket -= ((3 * (p - a) ** 2) / (p * (p - q) * (p - s))) * Math.log((x - p) / (x0 - p));
  }
  return (1.5 * bracket) / (x ** 4 * (x ** 3 - 3 * x + 2 * a));
}

/** ∫ a dr/Δ from infinity: the offset between ingoing Kerr and Boyer-Lindquist azimuth. */
export function azimuthOffset(a, r) {
  if (a < 1e-9) return 0;
  const p = horizonRadius(a);
  const m = cauchyRadius(a);
  return (a / (p - m)) * Math.log(Math.abs((r - p) / (r - m)));
}

export function mulberry32(seed) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
