import assert from 'node:assert/strict';
import { test } from 'node:test';
import { launchRay, RAY_KINDS } from '../src/engine/rays.js';
import { captureEdge } from '../src/physics/kerr.js';

const unit = (v) => v.map((x) => x / Math.hypot(...v));
const step = (points, i) => unit(points[i + 1].map((x, k) => x - points[i][k]));
const bend = (points, i) => Math.acos(Math.min(1, step(points, i).reduce((s, x, k) => s + x * step(points, i + 1)[k], 0)));

test('a drawn ray bends smoothly near the hole and leaves the picture in a straight line', () => {
  for (const spin of [0, 0.998]) {
    for (const b of [6.5, 7.5, 9, -8.5, -10]) {
      const { points, kind } = launchRay(spin, [30, b, 0], [-1, 0, 0]);
      assert.equal(kind, RAY_KINDS.escaped, `spin ${spin}, b ${b}`);
      const last = points.at(-1);
      assert.ok(Math.abs(Math.hypot(...last) - 60) < 1e-6, `ends at ${Math.hypot(...last)} M`);
      assert.ok(bend(points, points.length - 3) < 0.02, `spin ${spin}, b ${b}: the last segment turns by ${bend(points, points.length - 3)} rad`);
    }
  }
});

test('the drawn deflection is the one general relativity gives in the weak field', () => {
  const b = 30;
  const { points } = launchRay(0, [2000, b, 0], [-1, 0, 0], { reach: 3000 });
  const out = step(points, points.length - 2);
  const deflection = Math.atan2(-out[1], -out[0]);
  const expected = 4 / b + (15 * Math.PI) / (4 * b * b);
  assert.ok(Math.abs(deflection / expected - 1) < 0.02, `${deflection} rad, expected ${expected}`);
});

test('the fan opens on the edge of capture: just inside falls, just outside escapes, on both sides', () => {
  assert.ok(Math.abs(captureEdge(0) - 3 * Math.sqrt(3)) < 1e-12);
  for (const spin of [0, 0.5, 0.998]) {
    for (const prograde of [true, false]) {
      const edge = captureEdge(spin, prograde) * (prograde ? 1 : -1);
      const fate = (b) => launchRay(spin, [2000, b, 0], [-1, 0, 0], { reach: 2100 }).kind === RAY_KINDS.captured;
      assert.ok(fate(edge * 0.985), `inside at spin ${spin}, prograde ${prograde}`);
      assert.ok(!fate(edge * 1.015), `outside at spin ${spin}, prograde ${prograde}`);
    }
  }
});
