import assert from 'node:assert/strict';
import { test } from 'node:test';
import { nystromStep, photonFromFrame, stepLength, widenBundle } from '../src/physics/geodesic.js';
import { azimuthOffset, horizonRadius } from '../src/physics/kerr.js';
import { cameraLegs } from '../src/physics/observer.js';

const OUTER = 18;
const EPS = 1e-5;

/** Boyer-Lindquist event reached by a backward ray, azimuth and time relative to the camera. */
function event(p) {
  const [x, y, z, u] = p.y;
  return { t: -p.delay, r: 1 / u, theta: Math.atan2(Math.hypot(x, y), z), phi: Math.atan2(y, x) + p.drag - azimuthOffset(p.a, 1 / u) };
}

function product(a, { r, theta }, p, q) {
  const s2 = Math.sin(theta) ** 2;
  const sigma = r * r + a * a * (1 - s2);
  const delta = r * r - 2 * r + a * a;
  return (
    -(1 - (2 * r) / sigma) * p.t * q.t -
    ((2 * a * r * s2) / sigma) * (p.t * q.phi + p.phi * q.t) +
    (sigma / delta) * p.r * q.r +
    sigma * p.theta * q.theta +
    (r * r + a * a + (2 * a * a * r * s2) / sigma) * s2 * p.phi * q.phi
  );
}

const between = (p, q) => {
  const turn = p.phi - q.phi;
  return {
    t: (p.t - q.t) / (2 * EPS),
    r: (p.r - q.r) / (2 * EPS),
    theta: (p.theta - q.theta) / (2 * EPS),
    phi: (turn - 2 * Math.PI * Math.round(turn / (2 * Math.PI))) / (2 * EPS),
  };
};

/** Formula against the longer axis of the bundle spanned by four real neighbours, at every step inside the disk's edge. */
function compare(a, r, theta, across, up) {
  const legs = cameraLegs({ a, r, theta, hover: 1 }, { right: [0, 0, 1], up: [0, -1, 0], forward: [-1, 0, 0] });
  const ray = (x, y) =>
    photonFromFrame(a, r, theta, legs.e0.map((e, i) => e - Math.cos(x) * Math.cos(y) * legs.forward[i] - Math.sin(x) * Math.cos(y) * legs.right[i] - Math.sin(y) * legs.up[i]));
  const side = EPS / Math.cos(up);
  let rays = [ray(across, up), ray(across + side, up), ray(across - side, up), ray(across, up + EPS), ray(across, up - EPS)];
  let bundle = { width: 0, rate: 1 };
  const ratios = [];
  for (let i = 0; i < 400; i++) {
    const [p] = rays;
    const h = stepLength(p, 0.4);
    const next = rays.map((q) => nystromStep(q, h));
    const here = 1 / next[0].y[3];
    if (!(here > horizonRadius(a) * 1.2 && here < 40)) break;
    bundle = widenBundle(bundle, p, next[0], h);
    rays = next;
    if (here > OUTER) continue;
    const at = rays.map(event);
    const [x, y] = [between(at[1], at[2]), between(at[3], at[4])];
    const [xx, yy, xy] = [product(a, at[0], x, x), product(a, at[0], y, y), product(a, at[0], x, y)];
    ratios.push(bundle.width / Math.sqrt((xx + yy) / 2 + Math.hypot((xx - yy) / 2, xy)));
  }
  assert.ok(ratios.length > 2);
  return [Math.min(...ratios), Math.max(...ratios)];
}

test('the light bundle has the width its neighbouring rays give it in the full metric', () => {
  for (const [a, r, theta] of [[0, 30, 1.5], [0, 8, 1.4], [0.998, 12, 1.39], [0.998, 8, 1.39]]) {
    for (const [across, up] of [[0.1, 0.02], [0.25, -0.1], [-0.5, 0.2]]) {
      const [low, high] = compare(a, r, theta, across, up);
      assert.ok(low > 0.997 && high < (a ? 1.05 : 1.005), `spin ${a}, r ${r}, (${across}, ${up}): ratio ${low} to ${high}`);
    }
  }
});

test('close to a fast hole the bundle is never taken for thinner than it is', () => {
  for (const [r, theta] of [[2.2, 0.72], [1.6, 0.4]]) {
    for (const [across, up] of [[0.1, 0.02], [1, 0.3], [-1.6, 0.2], [2.2, -0.2]]) {
      const [low] = compare(0.998, r, theta, across, up);
      assert.ok(low > 0.99, `r ${r}, (${across}, ${up}): ratio ${low}`);
    }
  }
});
