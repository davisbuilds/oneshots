/** Complete description of one picture. The film timeline and the observatory both produce these. */

const normalize = (v) => {
  const l = Math.hypot(...v);
  return v.map((x) => x / l);
};
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

/** Column-major mat3 whose rows are the given axes, i.e. it maps world vectors to components along them. */
export const rowsToMat3 = (x, y, z) => ({
  isMatrix3: true,
  elements: [x[0], y[0], z[0], x[1], y[1], z[1], x[2], y[2], z[2]],
});

export const direction = (theta, phi) => [Math.sin(theta) * Math.cos(phi), Math.sin(theta) * Math.sin(phi), Math.cos(theta)];

/** Frame with +x at the galactic core and +z toward the galactic pole, tilted by roll about the core direction. */
export function skyFrame(theta, phi, roll) {
  const core = direction(theta, phi);
  const north = [0, 0, 1];
  const side = normalize(cross(north, core));
  const up = cross(core, side);
  const c = Math.cos(roll);
  const s = Math.sin(roll);
  const pole = up.map((v, i) => c * v + s * side[i]);
  return rowsToMat3(core, cross(pole, core), pole);
}

/** Tangent frame for lettering in the sky: x toward its centre, y to the reader's right, z up. */
export function titleFrame(theta, phi, roll = 0) {
  const centre = direction(theta, phi);
  const right = normalize(cross(centre, [0, 0, 1]));
  const up = cross(right, centre);
  const c = Math.cos(roll);
  const s = Math.sin(roll);
  return rowsToMat3(
    centre,
    right.map((v, i) => c * v + s * up[i]),
    up.map((v, i) => c * v - s * right[i]),
  );
}

export const SKY = { theta: Math.PI / 2 + 0.06, phi: Math.PI, roll: 1.05 };

export const BASE_SHOT = {
  time: 0,
  spin: 0,
  r: 30,
  theta: 1.45,
  phi: 0,
  hover: 1,
  beta: [0, 0, 0],
  yaw: 0,
  pitch: 0,
  roll: 0,
  fov: 32,
  diskGain: 0.34,
  diskTemperature: 1760,
  diskFront: 0,
  diskFrontGain: 0,
  diskOpacity: 16,
  diskHeight: 0.014,
  diskTurbulence: 0.85,
  diskOuter: 18,
  diskDetail: 1,
  skyFrame: skyFrame(SKY.theta, SKY.phi, SKY.roll),
  skyGain: 1,
  starGain: 1,
  titleAlpha: 0,
  titleSize: 0.05,
  titleStroke: 0.026,
  titleGlow: 0.03,
  titleFrame: titleFrame(Math.PI / 2, Math.PI),
  exposure: 1,
  bloom: 1,
  veil: 1,
  streak: 0.05,
  fringe: 0.0004,
  vignette: 0.35,
  grain: 0.012,
  saturation: 1.18,
  hueKeep: 0.92,
  fade: 1,
  flash: 0,
  cardAlpha: 0,
  cardSize: 0.075,
  cardOffset: 0,
  readoutAlpha: 0,
  readoutSize: 0.026,
  readoutSide: 0,
  readoutLift: 0,
  moon: 0,
  moonSize: 0.6,
  moonLight: 9,
};

export { cross, dot, normalize };
