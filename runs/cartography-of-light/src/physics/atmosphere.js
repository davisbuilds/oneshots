import { clamp } from './constants.js';

export const ATMOSPHERE = {
  planetRadius: 6360,
  topRadius: 6460,
  rayleigh: [5.802e-3, 13.558e-3, 33.1e-3],
  rayleighScale: 8,
  mieScattering: 3.996e-3,
  mieExtinction: 4.44e-3,
  mieScale: 1.2,
  mieG: 0.8,
  ozone: [0.65e-3, 1.881e-3, 0.085e-3],
  wavelengths: [680, 550, 440],
};

export const rayleighRatio = (a, b) => (b / a) ** 4;

export function airIndex(nm) {
  const s2 = (1000 / nm) ** 2;
  return 1 + 1e-8 * (8060.51 + 2480990 / (132.274 - s2) + 17455.7 / (39.32957 - s2));
}

export function rayleighCrossSection(nm, n = airIndex(nm), numberDensity = 2.5469e25, king = 1.05) {
  const l = nm * 1e-9;
  return ((24 * Math.PI ** 3 * (n * n - 1) ** 2) / (l ** 4 * numberDensity ** 2 * (n * n + 2) ** 2)) * king;
}

export const rayleighPhase = (mu) => (3 / 4) * (1 + mu * mu);

export function miePhase(mu, g = ATMOSPHERE.mieG) {
  const g2 = g * g;
  return (3 / 2) * ((1 - g2) / (2 + g2)) * ((1 + mu * mu) / (1 + g2 - 2 * g * mu) ** 1.5);
}

export function airmass(elevationDeg) {
  const h = Math.max(elevationDeg, -0.5);
  return 1 / (Math.sin((h * Math.PI) / 180) + 0.50572 * (h + 6.07995) ** -1.6364);
}

export const ozoneDensity = (h) => Math.max(0, 1 - Math.abs(h - 25) / 15);

export function opticalDepthToSpace(altitudeKm, elevationDeg, steps = 400, turbidity = 1) {
  const A = ATMOSPHERE;
  const r0 = A.planetRadius + altitudeKm;
  const mu = Math.sin((elevationDeg * Math.PI) / 180);
  const b = r0 * mu;
  const length = -b + Math.sqrt(Math.max(0, b * b - r0 * r0 + A.topRadius ** 2));
  const closest = r0 * r0 * (1 - mu * mu);
  if (mu < 0 && closest < A.planetRadius ** 2) return [Infinity, Infinity, Infinity];
  const dt = length / steps;
  const tau = [0, 0, 0];
  for (let i = 0; i < steps; i++) {
    const t = (i + 0.5) * dt;
    const h = Math.sqrt(r0 * r0 + t * t + 2 * b * t) - A.planetRadius;
    const dr = Math.exp(-h / A.rayleighScale) * dt;
    const dm = Math.exp(-h / A.mieScale) * dt * turbidity;
    const dz = ozoneDensity(h) * dt;
    for (let k = 0; k < 3; k++) tau[k] += A.rayleigh[k] * dr + A.mieExtinction * dm + A.ozone[k] * dz;
  }
  return tau;
}

export function sunlightAtGround(elevationDeg, altitudeKm = 0, turbidity = 1) {
  return opticalDepthToSpace(altitudeKm, elevationDeg, 400, turbidity).map((t) => Math.exp(-t));
}

export function redness(elevationDeg) {
  const [r, , b] = sunlightAtGround(elevationDeg);
  return r / Math.max(b, 1e-30);
}

export const horizonDip = (altitudeKm) => Math.acos(ATMOSPHERE.planetRadius / (ATMOSPHERE.planetRadius + altitudeKm));

export function visibleAirmass(elevationDeg) {
  return airmass(clamp(elevationDeg, -0.5, 90));
}
