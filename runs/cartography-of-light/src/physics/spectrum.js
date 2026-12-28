import { C, H_PLANCK, K_BOLTZMANN } from './constants.js';

export const CIE_START = 380;
export const CIE_STEP = 10;

export const CIE_1931 = [
  [0.001368, 0.000039, 0.00645], [0.004243, 0.00012, 0.02005], [0.01431, 0.000396, 0.06785],
  [0.04351, 0.00121, 0.2074], [0.13438, 0.004, 0.6456], [0.2839, 0.0116, 1.3856],
  [0.34828, 0.023, 1.74706], [0.3362, 0.038, 1.77211], [0.2908, 0.06, 1.6692],
  [0.19536, 0.09098, 1.28764], [0.09564, 0.13902, 0.81295], [0.03201, 0.20802, 0.46518],
  [0.0049, 0.323, 0.272], [0.0093, 0.503, 0.1582], [0.06327, 0.71, 0.07825],
  [0.1655, 0.862, 0.04216], [0.2904, 0.954, 0.0203], [0.43345, 0.99495, 0.00875],
  [0.5945, 0.995, 0.0039], [0.7621, 0.952, 0.0021], [0.9163, 0.87, 0.00165],
  [1.0263, 0.757, 0.0011], [1.0622, 0.631, 0.0008], [1.0026, 0.503, 0.00034],
  [0.85445, 0.381, 0.00019], [0.6424, 0.265, 0.00005], [0.4479, 0.175, 0.00002],
  [0.2835, 0.107, 0], [0.1649, 0.061, 0], [0.0874, 0.032, 0], [0.04677, 0.017, 0],
  [0.0227, 0.00821, 0], [0.011359, 0.004102, 0], [0.00579, 0.002091, 0], [0.002899, 0.001047, 0],
  [0.00144, 0.00052, 0], [0.00069, 0.000249, 0], [0.000332, 0.00012, 0], [0.000166, 0.00006, 0],
  [0.000083, 0.00003, 0], [0.000042, 0.000015, 0],
];

export function cie1931(nm) {
  const x = (nm - CIE_START) / CIE_STEP;
  const last = CIE_1931.length - 1;
  if (x < 0 || x > last) return [0, 0, 0];
  const i = Math.min(last - 1, Math.floor(x));
  const f = x - i;
  const p0 = CIE_1931[Math.max(0, i - 1)];
  const p1 = CIE_1931[i];
  const p2 = CIE_1931[i + 1];
  const p3 = CIE_1931[Math.min(last, i + 2)];
  return [0, 1, 2].map((k) => {
    const v = p1[k] + 0.5 * f * (p2[k] - p0[k] + f * (2 * p0[k] - 5 * p1[k] + 4 * p2[k] - p3[k]
      + f * (3 * (p1[k] - p2[k]) + p3[k] - p0[k])));
    return Math.max(0, v);
  });
}

export function xyzToLinearSrgb([x, y, z]) {
  return [
    3.2404542 * x - 1.5371385 * y - 0.4985314 * z,
    -0.969266 * x + 1.8760108 * y + 0.041556 * z,
    0.0556434 * x - 0.2040259 * y + 1.0572252 * z,
  ];
}

export function linearSrgbToXyz([r, g, b]) {
  return [
    0.4124564 * r + 0.3575761 * g + 0.1804375 * b,
    0.2126729 * r + 0.7151522 * g + 0.072175 * b,
    0.0193339 * r + 0.119192 * g + 0.9503041 * b,
  ];
}

export function gamutFit(rgb) {
  const lum = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  const low = Math.min(...rgb);
  if (low >= 0) return rgb.slice();
  const s = lum / Math.max(1e-9, lum - low);
  return rgb.map((v) => Math.max(0, lum + (v - lum) * s));
}

export function wavelengthRgb(nm) {
  return gamutFit(xyzToLinearSrgb(cie1931(nm)));
}

export function planck(nm, kelvin) {
  const l = nm * 1e-9;
  const a = (2 * H_PLANCK * C * C) / l ** 5;
  return a / Math.expm1((H_PLANCK * C) / (l * K_BOLTZMANN * kelvin));
}

export function integrateSpectrum(spd, start = 380, end = 780, step = 5) {
  const xyz = [0, 0, 0];
  let norm = 0;
  for (let nm = start; nm <= end + 1e-9; nm += step) {
    const w = (nm === start || nm + step > end) ? 0.5 : 1;
    const cmf = cie1931(nm);
    const s = spd(nm) * w * step;
    norm += cmf[1] * w * step;
    for (let k = 0; k < 3; k++) xyz[k] += s * cmf[k];
  }
  return xyz.map((v) => v / norm);
}

export function chromaticity([x, y, z]) {
  const s = x + y + z;
  return [x / s, y / s];
}

export function blackbodyRgb(kelvin) {
  const peak = planck(560, kelvin);
  const rgb = gamutFit(xyzToLinearSrgb(integrateSpectrum((nm) => planck(nm, kelvin) / peak)));
  const m = Math.max(...rgb);
  return rgb.map((v) => v / m);
}

export function spectralSamples(count, start = 380, end = 740) {
  const step = (end - start) / count;
  const out = [];
  for (let i = 0; i < count; i++) {
    const nm = start + (i + 0.5) * step;
    out.push({ nm, step, xyz: cie1931(nm), rgb: wavelengthRgb(nm) });
  }
  return out;
}

export function bandName(nm) {
  if (nm < 0.01) return 'gamma ray';
  if (nm < 10) return 'X-ray';
  if (nm < 121) return 'extreme ultraviolet';
  if (nm < 380) return 'ultraviolet';
  if (nm < 450) return 'violet';
  if (nm < 485) return 'blue';
  if (nm < 512) return 'blue-green';
  if (nm < 565) return 'green';
  if (nm < 590) return 'yellow';
  if (nm < 625) return 'orange';
  if (nm < 750) return 'red';
  return 'infrared';
}
