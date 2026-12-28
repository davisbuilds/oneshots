export const C = 2.99792458e8;
export const G = 6.6743e-11;
export const H_PLANCK = 6.62607015e-34;
export const K_BOLTZMANN = 1.380649e-23;
export const M_SUN = 1.98841e30;
export const R_SUN = 6.957e8;
export const AU = 1.495978707e11;
export const PARSEC = 3.0856775814913673e16;
export const LIGHT_YEAR = 9.4607304725808e15;
export const R_EARTH = 6.36e6;
export const GM_SUN = 1.32712440018e20;
export const RAD = Math.PI / 180;

export const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
export const mix = (a, b, t) => a + (b - a) * t;

export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
