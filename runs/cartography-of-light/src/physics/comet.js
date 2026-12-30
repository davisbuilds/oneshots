import { AU, GM_SUN } from './constants.js';

export function betaFromGrain(radiusMicron, density = 3.0, qpr = 1.0) {
  return (0.57 * qpr) / (density * radiusMicron);
}

export function grainFromBeta(beta, density = 3.0, qpr = 1.0) {
  return (0.57 * qpr) / (density * beta);
}

export const solarGravity = (r) => GM_SUN / (r * r);
export const netAcceleration = (r, beta) => (1 - beta) * solarGravity(r);

const accel = (x, y, mu) => {
  const r2 = x * x + y * y;
  const k = -mu / (r2 * Math.sqrt(r2));
  return [k * x, k * y];
};

export function propagate(state, mu, duration, steps) {
  let [x, y, vx, vy] = state;
  const h = duration / steps;
  for (let i = 0; i < steps; i++) {
    const [a1x, a1y] = accel(x, y, mu);
    const x2 = x + 0.5 * h * vx;
    const y2 = y + 0.5 * h * vy;
    const vx2 = vx + 0.5 * h * a1x;
    const vy2 = vy + 0.5 * h * a1y;
    const [a2x, a2y] = accel(x2, y2, mu);
    const x3 = x + 0.5 * h * vx2;
    const y3 = y + 0.5 * h * vy2;
    const vx3 = vx + 0.5 * h * a2x;
    const vy3 = vy + 0.5 * h * a2y;
    const [a3x, a3y] = accel(x3, y3, mu);
    const x4 = x + h * vx3;
    const y4 = y + h * vy3;
    const vx4 = vx + h * a3x;
    const vy4 = vy + h * a3y;
    const [a4x, a4y] = accel(x4, y4, mu);
    x += (h / 6) * (vx + 2 * vx2 + 2 * vx3 + vx4);
    y += (h / 6) * (vy + 2 * vy2 + 2 * vy3 + vy4);
    vx += (h / 6) * (a1x + 2 * a2x + 2 * a3x + a4x);
    vy += (h / 6) * (a1y + 2 * a2y + 2 * a3y + a4y);
  }
  return [x, y, vx, vy];
}

export function cometState(distance = AU, trueAnomaly = 0.9) {
  const q = distance * Math.cos(trueAnomaly / 2) ** 2;
  const h = Math.sqrt(2 * GM_SUN * q);
  const vr = (GM_SUN / h) * Math.sin(trueAnomaly);
  const vt = (GM_SUN / h) * (1 + Math.cos(trueAnomaly));
  return [distance, 0, vr, vt];
}

export function grainPosition(beta, ageSeconds, comet = cometState(), steps = 48) {
  const release = propagate(comet, GM_SUN, -ageSeconds, steps);
  const now = propagate(release, GM_SUN * (1 - beta), ageSeconds, steps);
  return [now[0] - comet[0], now[1] - comet[1]];
}

export function tailGrid({ betaMin = 0.02, betaMax = 1.2, maxAgeDays = 40, betaCount = 32, ageCount = 48, comet = cometState() } = {}) {
  const day = 86400;
  const rows = [];
  for (let j = 0; j < ageCount; j++) {
    const age = maxAgeDays * day * (j / (ageCount - 1)) ** 1.5;
    const release = propagate(comet, GM_SUN, -age, 48);
    const row = [];
    for (let i = 0; i < betaCount; i++) {
      const beta = betaMin * (betaMax / betaMin) ** (i / (betaCount - 1));
      const now = age === 0 ? comet : propagate(release, GM_SUN * (1 - beta), age, 48);
      row.push({ beta, age, x: now[0] - comet[0], y: now[1] - comet[1] });
    }
    rows.push(row);
  }
  return rows;
}

export function antisolarDirection() {
  return [1, 0];
}

export function ionTailDirection(windAngle = 0) {
  return [Math.cos(windAngle), -Math.sin(windAngle)];
}

export function syndynePoint(beta, distance, comet = cometState()) {
  let lo = 0;
  let hi = 400 * 86400;
  for (let i = 0; i < 44; i++) {
    const mid = (lo + hi) / 2;
    const [x, y] = grainPosition(beta, mid, comet, 120);
    if (Math.hypot(x, y) < distance) lo = mid;
    else hi = mid;
  }
  const age = (lo + hi) / 2;
  const [x, y] = grainPosition(beta, age, comet, 120);
  return { x, y, age };
}

export function tailSeparation(beta, distance = 1e10, windAngle = 0, comet = cometState()) {
  const { x, y } = syndynePoint(beta, distance, comet);
  const ion = ionTailDirection(windAngle);
  return Math.acos(Math.min(1, (x * ion[0] + y * ion[1]) / Math.hypot(x, y)));
}

export function tailCurvature(beta, comet = cometState()) {
  const early = grainPosition(beta, 4 * 86400, comet, 200);
  const late = grainPosition(beta, 30 * 86400, comet, 200);
  return Math.atan2(-late[1], late[0]) - Math.atan2(-early[1], early[0]);
}
