import assert from 'node:assert/strict';
import { test } from 'node:test';
import { describe as say, farTime } from '../src/ui/words.js';
import { orbitalSpeed, zamo } from '../src/physics/kerr.js';
import { gasPeak } from '../src/engine/disk.js';

test('the clock sentence states the real ratio', () => {
  assert.equal(farTime(1), 'One hour here is 1 h 0 min far away');
  assert.equal(farTime(0.622), 'One hour here is 1 h 36 min far away');
  assert.equal(farTime(zamo(0, 8 / 3, Math.PI / 2).lapse), 'One hour here is 2 h 0 min far away');
  assert.equal(farTime(1 / 240), 'One hour here is 10 days far away');
  assert.equal(farTime(null), 'No signal from here gets out');
});

test('every state has its own sentence', () => {
  const said = [{ inside: true }, { rays: true }, { motion: 'fall' }, { motion: 'orbit' }, { view: 'deep' }, { view: 'plane' }, { view: 'polar' }, { view: 'skim' }, {}].map(say);
  assert.equal(new Set(said).size, said.length);
  assert.ok(said.every((s) => s.length < 115));
});

test('the hottest gas is the reference at zero spin and hotter around a fast hole', () => {
  assert.ok(gasPeak(0) >= 1 && gasPeak(0) < 1.1);
  assert.ok(gasPeak(0.998) > 3);
  assert.ok(orbitalSpeed(0, 6) > 0.49 && orbitalSpeed(0, 6) < 0.51);
});
