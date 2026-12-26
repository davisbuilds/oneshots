import { circularOrbit, iscoRadius, pageThorneFlux } from '../physics/kerr.js';

/** Radial contrast of the photographed disk: 1 is the exact Page-Thorne flux, lower values compress it. */
export const FLUX_CONTRAST = 1;
/** Radial contrast of the disk's temperature: 1 is the exact effective temperature, flux ^ ¼. */
export const TEMPERATURE_CONTRAST = 2;
const IRRADIATED_FRACTION = 0.05;
const REFERENCE_FLUX = Math.max(...Array.from({ length: 200 }, (_, i) => pageThorneFlux(0, 6 + i * 0.1)));

/**
 * Disk state over x = r_in / r at fixed accretion rate. The flux is Page-Thorne
 * dissipation plus inner-disk light reprocessed by the outer disk (∝ η / r²),
 * in units of the Schwarzschild peak. Red holds the photographed brightness,
 * flux ^ FLUX_CONTRAST; green the temperature, flux ^ (¼ TEMPERATURE_CONTRAST).
 */
export function fluxTable(a, size) {
  const rin = iscoRadius(a);
  const efficiency = 1 - circularOrbit(a, rin).energy;
  const data = new Float32Array(size * 4);
  for (let i = 0; i < size; i++) {
    const x = Math.max(i / (size - 1), 1e-3);
    const r = rin / x;
    const flux = pageThorneFlux(a, r) + (IRRADIATED_FRACTION * efficiency) / (r * r);
    const edge = Math.min(1, (1 - x) * 18);
    data[i * 4] = (flux / REFERENCE_FLUX) ** FLUX_CONTRAST * edge;
    data[i * 4 + 1] = Math.max(flux / REFERENCE_FLUX, 1e-6) ** (0.25 * TEMPERATURE_CONTRAST);
    data[i * 4 + 3] = 1;
  }
  return data;
}

let known = { a: null, peak: 1 };
/** Hottest gas of the disk at spin a, as a multiple of the shot's disk temperature. */
export function gasPeak(a) {
  if (known.a !== a) known = { a, peak: Math.max(...fluxTable(a, 256).filter((_, i) => i % 4 === 1)) };
  return known.peak;
}
