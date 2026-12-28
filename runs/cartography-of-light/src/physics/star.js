import { C, R_SUN, mulberry32 } from './constants.js';

export function isotropicDirection(rng) {
  const z = 2 * rng() - 1;
  const phi = 2 * Math.PI * rng();
  const s = Math.sqrt(1 - z * z);
  return [s * Math.cos(phi), s * Math.sin(phi), z];
}

export function randomWalkEnd(steps, meanFreePath, rng, exponential = false) {
  const p = [0, 0, 0];
  for (let i = 0; i < steps; i++) {
    const d = isotropicDirection(rng);
    const l = exponential ? -meanFreePath * Math.log(1 - rng()) : meanFreePath;
    p[0] += d[0] * l;
    p[1] += d[1] * l;
    p[2] += d[2] * l;
  }
  return p;
}

export function meanSquareDisplacement(steps, meanFreePath, walkers, seed = 7, exponential = false) {
  const rng = mulberry32(seed);
  let sum = 0;
  for (let i = 0; i < walkers; i++) {
    const p = randomWalkEnd(steps, meanFreePath, rng, exponential);
    sum += p[0] ** 2 + p[1] ** 2 + p[2] ** 2;
  }
  return sum / walkers;
}

export const scatteringCount = (radius, meanFreePath) => 3 * (radius / meanFreePath) ** 2;
export const diffusionTime = (radius, meanFreePath) => (scatteringCount(radius, meanFreePath) * meanFreePath) / C;

export function eddingtonLimbDarkening(mu) {
  return (2 + 3 * Math.max(0, mu)) / 5;
}

export function quadraticLimbDarkening(mu, u1 = 0.44, u2 = 0.23) {
  const q = 1 - Math.max(0, mu);
  return 1 - u1 * q - u2 * q * q;
}

export function limbDarkeningRgb(mu) {
  return [
    quadraticLimbDarkening(mu, 0.34, 0.24),
    quadraticLimbDarkening(mu, 0.47, 0.24),
    quadraticLimbDarkening(mu, 0.68, 0.17),
  ];
}

export const STAR = {
  radius: 5 * R_SUN,
  coreMeanFreePath: 0.01,
  photosphereMeanFreePath: 1e5,
};

export function meanFreePathAt(fraction) {
  const x = Math.min(1, Math.max(0, fraction));
  const a = Math.log10(STAR.coreMeanFreePath);
  const b = Math.log10(STAR.photosphereMeanFreePath);
  return 10 ** (a + (b - a) * x ** 3.2);
}

export function opticalDepthToSurface(fraction, steps = 256) {
  const f = Math.min(1, Math.max(0, fraction));
  let tau = 0;
  const dx = (1 - f) / steps;
  for (let i = 0; i < steps; i++) {
    tau += (dx * STAR.radius) / meanFreePathAt(f + (i + 0.5) * dx);
  }
  return tau;
}

export function trackedWalk({ seed, scatterings, start, end, wander, growth = 1.09 }) {
  const rng = mulberry32(seed);
  const axis = [end[0] - start[0], end[1] - start[1], end[2] - start[2]];
  const raw = [[0, 0, 0]];
  let l = 1;
  for (let i = 0; i < scatterings; i++) {
    const d = isotropicDirection(rng);
    const p = raw[raw.length - 1];
    raw.push([p[0] + d[0] * l, p[1] + d[1] * l, p[2] + d[2] * l]);
    l *= growth;
  }
  const last = raw[raw.length - 1];
  const reach = l / growth;
  return raw.map((p, i) => {
    const s = i / scatterings;
    const lift = s ** 1.35;
    const bridge = [p[0] - last[0] * s, p[1] - last[1] * s, p[2] - last[2] * s];
    return [0, 1, 2].map((k) => start[k] + axis[k] * lift + (bridge[k] / reach) * wander);
  });
}
