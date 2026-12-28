export function henyeyGreenstein(cosTheta, g) {
  const g2 = g * g;
  return (1 - g2) / Math.pow(1 + g2 - 2 * g * cosTheta, 1.5);
}

export function integrateOverSphere(phase, steps = 20000) {
  let sum = 0;
  for (let i = 0; i < steps; i++) {
    const mu = -1 + (2 * (i + 0.5)) / steps;
    sum += phase(mu);
  }
  return 2 * Math.PI * sum * (2 / steps);
}

export function meanCosine(phase, steps = 20000) {
  let sum = 0;
  let norm = 0;
  for (let i = 0; i < steps; i++) {
    const mu = -1 + (2 * (i + 0.5)) / steps;
    const p = phase(mu);
    sum += p * mu;
    norm += p;
  }
  return sum / norm;
}

export function extinctionRatio(nm, rv = 3.1) {
  const x = 1000 / nm;
  if (x < 1.1) {
    const p = x ** 1.61;
    return 0.574 * p - (0.527 * p) / rv;
  }
  const y = Math.min(x, 3.3) - 1.82;
  const a = 1 + y * (0.17699 + y * (-0.50447 + y * (-0.02427 + y * (0.72085 + y * (0.01979 + y * (-0.7753 + y * 0.32999))))));
  const b = y * (1.41338 + y * (2.28305 + y * (1.07233 + y * (-5.38434 + y * (-0.62251 + y * (5.3026 - y * 2.09002))))));
  return a + b / rv;
}

export const transmittance = (tauV, nm, rv = 3.1) => Math.exp(-tauV * extinctionRatio(nm, rv));
export const extinctionMagnitudes = (tau) => 1.0857362 * tau;

export const LINES = {
  hAlpha: 656.28,
  hBeta: 486.13,
  oIII: 500.68,
  sII: 671.6,
};

export const RGB_WAVELENGTHS = [612, 549, 465];
export const extinctionRgb = (rv = 3.1) => RGB_WAVELENGTHS.map((nm) => extinctionRatio(nm, rv));

export function stromgrenRadius(ionizingRate, density, alphaB = 2.6e-13) {
  return Math.cbrt((3 * ionizingRate) / (4 * Math.PI * density * density * alphaB));
}
