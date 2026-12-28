/** Planck spectrum integrated against the CIE 1931 observer, in linear sRGB. */

const H = 6.62607015e-34;
const C = 299792458;
const K = 1.380649e-23;

export function planck(wavelengthNm, temperature) {
  const l = wavelengthNm * 1e-9;
  return (2 * H * C * C) / l ** 5 / Math.expm1((H * C) / (l * K * temperature));
}

const lobe = (x, mu, s1, s2) => Math.exp(-0.5 * ((x - mu) / (x < mu ? s1 : s2)) ** 2);

/** Wyman, Sloan & Shirley (2013) multi-lobe fit to the CIE 1931 colour matching functions. */
export function cieXYZ(nm) {
  return [
    1.056 * lobe(nm, 599.8, 37.9, 31.0) + 0.362 * lobe(nm, 442.0, 16.0, 26.7) - 0.065 * lobe(nm, 501.1, 20.4, 26.2),
    0.821 * lobe(nm, 568.8, 46.9, 40.5) + 0.286 * lobe(nm, 530.9, 16.3, 31.1),
    1.217 * lobe(nm, 437.0, 11.8, 36.0) + 0.681 * lobe(nm, 459.0, 26.0, 13.8),
  ];
}

export function blackbodyXYZ(temperature) {
  const out = [0, 0, 0];
  for (let nm = 380; nm <= 780; nm += 5) {
    const p = planck(nm, temperature);
    const m = cieXYZ(nm);
    for (let i = 0; i < 3; i++) out[i] += p * m[i] * 5e-9;
  }
  return out;
}

export function chromaticity(temperature) {
  const [x, y, z] = blackbodyXYZ(temperature);
  return { x: x / (x + y + z), y: y / (x + y + z) };
}

export function xyzToLinearSrgb([x, y, z]) {
  return [
    3.2404542 * x - 1.5371385 * y - 0.4985314 * z,
    -0.969266 * x + 1.8760108 * y + 0.041556 * z,
    0.0556434 * x - 0.2040259 * y + 1.0572252 * z,
  ];
}

/** Blackbody colour scaled to unit luminance, with out-of-gamut blue pulled toward white rather than clipped. */
export function blackbodyColor(temperature) {
  const xyz = blackbodyXYZ(temperature);
  const rgb = xyzToLinearSrgb(xyz.map((v) => v / xyz[1]));
  const low = Math.min(...rgb);
  if (low >= 0) return rgb;
  const t = 1 / (1 - low);
  return rgb.map((v) => 1 + (v - 1) * t);
}

export const LUT_MIN_T = 800;
export const LUT_MAX_T = 60000;

/** Camera white balance: the temperature that photographs as neutral white. */
export const WHITE_BALANCE = 5200;

/**
 * Log-spaced table of unit-luminance colours under the camera white balance.
 * The shader multiplies by (g T / T0)^4.
 */
export function blackbodyTable(size = 256, whiteBalance = WHITE_BALANCE) {
  const white = blackbodyColor(whiteBalance);
  const data = new Float32Array(size * 4);
  for (let i = 0; i < size; i++) {
    const t = LUT_MIN_T * (LUT_MAX_T / LUT_MIN_T) ** (i / (size - 1));
    const rgb = blackbodyColor(t).map((v, j) => v / white[j]);
    const luminance = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
    data.set([...rgb.map((v) => v / luminance), 1], i * 4);
  }
  return data;
}
