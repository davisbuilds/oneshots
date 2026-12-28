import { C, G } from './constants.js';

export const schwarzschildRadius = (mass) => (2 * G * mass) / (C * C);
export const deflectionAngle = (mass, impact) => (4 * G * mass) / (C * C * impact);

export const shadowAngle = (mass, dLens) => (1.5 * Math.sqrt(3) * schwarzschildRadius(mass)) / dLens;
export const SHADOW_PER_LENGTH = 0.75 * Math.sqrt(3);
export const massFromLength = (length) => (length * C * C) / (4 * G);

export function einsteinRadius(mass, dLens, dSource, dLensSource = dSource - dLens) {
  return Math.sqrt(((4 * G * mass) / (C * C)) * (dLensSource / (dLens * dSource)));
}

export function imagePositions(beta, thetaE) {
  const root = Math.sqrt(beta * beta + 4 * thetaE * thetaE);
  return [(beta + root) / 2, (beta - root) / 2];
}

export function signedMagnification(theta, thetaE) {
  const q = (thetaE / theta) ** 4;
  return 1 / (1 - q);
}

export function totalMagnification(u) {
  const v = Math.abs(u);
  return (v * v + 2) / (v * Math.sqrt(v * v + 4));
}

export function sourceFromImage([x, y], lenses) {
  let bx = x;
  let by = y;
  for (const l of lenses) {
    const dx = x - l.x;
    const dy = y - l.y;
    const r2 = dx * dx + dy * dy + 1e-18;
    bx -= (l.thetaE * l.thetaE * dx) / r2;
    by -= (l.thetaE * l.thetaE * dy) / r2;
  }
  return [bx, by];
}

export function lensJacobian(p, lenses, h = 1e-5) {
  const xp = sourceFromImage([p[0] + h, p[1]], lenses);
  const xm = sourceFromImage([p[0] - h, p[1]], lenses);
  const yp = sourceFromImage([p[0], p[1] + h], lenses);
  const ym = sourceFromImage([p[0], p[1] - h], lenses);
  return [
    [(xp[0] - xm[0]) / (2 * h), (yp[0] - ym[0]) / (2 * h)],
    [(xp[1] - xm[1]) / (2 * h), (yp[1] - ym[1]) / (2 * h)],
  ];
}

export function parity(p, lenses) {
  const j = lensJacobian(p, lenses);
  return Math.sign(j[0][0] * j[1][1] - j[0][1] * j[1][0]);
}

export function tangentialStretch(theta, thetaE) {
  return 1 / Math.abs(1 - (thetaE / theta) ** 2);
}

export function radialStretch(theta, thetaE) {
  return 1 / Math.abs(1 + (thetaE / theta) ** 2);
}

export function integrateNullDeflection(impactInRs, steps = 40000) {
  const b = impactInRs * 2;
  const dphi = (2 * Math.PI) / steps;
  let u = 0;
  let v = 1 / b;
  let phi = 0;
  const acc = (x) => 3 * x * x - x;
  while (phi < 4 * Math.PI) {
    const k1u = v;
    const k1v = acc(u);
    const k2u = v + 0.5 * dphi * k1v;
    const k2v = acc(u + 0.5 * dphi * k1u);
    const k3u = v + 0.5 * dphi * k2v;
    const k3v = acc(u + 0.5 * dphi * k2u);
    const k4u = v + dphi * k3v;
    const k4v = acc(u + dphi * k3u);
    const next = u + (dphi / 6) * (k1u + 2 * k2u + 2 * k3u + k4u);
    const nextV = v + (dphi / 6) * (k1v + 2 * k2v + 2 * k3v + k4v);
    if (next > 0.5) return Infinity;
    if (next <= 0 && phi > 0.1) {
      const f = u / (u - next);
      return phi + f * dphi - Math.PI;
    }
    u = next;
    v = nextV;
    phi += dphi;
  }
  return NaN;
}

export function bentPath({ impact, deflection, before, after, softness, count = 48 }) {
  const pts = [];
  for (let i = 0; i <= count; i++) {
    const s = -before + ((before + after) * i) / count;
    const y = impact - (deflection / 2) * (s + Math.sqrt(s * s + softness * softness)) ;
    pts.push([s, y]);
  }
  return pts;
}
