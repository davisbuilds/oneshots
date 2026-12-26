import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { before, test } from 'node:test';
import { runInThisContext } from 'node:vm';
import { horizonRadius, iscoRadius } from '../src/physics/kerr.js';
import { buildMoon } from '../src/engine/moon.js';
import { MOON_ORBIT, moonAzimuth } from '../src/film/orbit.js';
import { CHAPTERS, CUES, DURATION, filmShot } from '../src/film/timeline.js';

const FPS = 30;
const frames = Array.from({ length: DURATION * FPS }, (_, i) => filmShot(i / FPS));
const flat = (shot) => JSON.stringify(shot);

test('a film frame depends on its time and on nothing else', () => {
  const picks = [100, 1700, 733, 2260, 5];
  const first = picks.map((i) => flat(filmShot(i / FPS)));
  const again = [...picks].reverse().map((i) => flat(filmShot(i / FPS))).reverse();
  assert.deepEqual(again, first);
  assert.equal(new Set(first).size, picks.length);
});

test('the film lasts 75 to 90 seconds and its chapters and cues are in order', () => {
  assert.ok(DURATION >= 75 && DURATION <= 90);
  const starts = CHAPTERS.map((c) => c.at);
  assert.deepEqual(starts, [...starts].sort((a, b) => a - b));
  assert.equal(CHAPTERS.filter((c) => c.numeral).length, 4);
  const cues = Object.values(CUES);
  assert.deepEqual(cues, [...cues].sort((a, b) => a - b));
  assert.ok(cues.at(-1) < DURATION);
});

test('every quantity of every frame is finite, and the camera stays outside the horizon', () => {
  for (const [i, shot] of frames.entries()) {
    for (const [key, value] of Object.entries(shot)) if (typeof value === 'number') assert.ok(Number.isFinite(value), `${key} at frame ${i}`);
    assert.ok(shot.r > horizonRadius(shot.spin), `frame ${i}`);
    assert.ok(shot.spin >= 0 && shot.spin <= 0.998, `frame ${i}`);
  }
});

test('spin only ever rises, from Schwarzschild to 0.998', () => {
  assert.equal(frames[0].spin, 0);
  assert.equal(frames.at(-1).spin, 0.998);
  for (let i = 1; i < frames.length; i++) assert.ok(frames[i].spin >= frames[i - 1].spin - 1e-12);
});

test('the camera moves without jumps or jerks until the cut to black', () => {
  const end = Math.floor(CUES.black * FPS);
  const limits = { theta: [0.03, 0.003], phi: [0.03, 0.003], yaw: [0.03, 0.004], pitch: [0.05, 0.006], roll: [0.03, 0.003], fov: [0.6, 0.06] };
  for (const [key, [speed, change]] of Object.entries(limits)) {
    for (let i = 2; i < end; i++) {
      const [a, b, c] = [frames[i - 2][key], frames[i - 1][key], frames[i][key]];
      assert.ok(Math.abs(c - b) < speed, `${key} jumps at ${i / FPS} s: ${c - b}`);
      assert.ok(Math.abs(c - 2 * b + a) < change, `${key} jerks at ${i / FPS} s: ${c - 2 * b + a}`);
    }
  }
});

test('the camera never enters the plasma', () => {
  for (const [i, shot] of frames.entries()) {
    if (i >= CUES.black * FPS) break;
    const radial = shot.r < shot.diskOuter && shot.r > iscoRadius(shot.spin);
    const height = Math.abs(Math.cos(shot.theta)) / shot.diskHeight;
    assert.ok(!radial || height > 3, `frame ${i}: r = ${shot.r}, ${height} scale heights`);
  }
});

/** Camera position relative to the moon in its own axes: outward, along the orbit, north. */
const besideMoon = (shot) => {
  const turn = shot.phi - moonAzimuth(shot.spin, shot.time);
  const across = shot.r * Math.sin(shot.theta);
  return [across * Math.cos(turn) - MOON_ORBIT.radius, across * Math.sin(turn), shot.r * Math.cos(shot.theta)];
};

before(() => runInThisContext(readFileSync(new URL('../vendor/three.min.js', import.meta.url), 'utf8')));

test('the camera skims the moon without entering it, and the moon covers the lens just before its cue', () => {
  const points = buildMoon().getAttribute('position').array;
  const clearance = (p, size) => {
    const d = Math.hypot(...p);
    let reach = 0;
    for (let i = 0; i < points.length; i += 3) {
      const l = Math.hypot(points[i], points[i + 1], points[i + 2]);
      const along = (points[i] * p[0] + points[i + 1] * p[1] + points[i + 2] * p[2]) / (l * d);
      if (along > 0.98) reach = Math.max(reach, l * size);
    }
    return d - reach;
  };
  const passing = frames.map((shot, i) => ({ shot, t: i / FPS, p: besideMoon(shot) })).filter(({ shot, p }) => shot.moon && Math.hypot(...p) < 1.6);
  assert.ok(passing.length > 10);
  for (const { shot, t, p } of passing) assert.ok(clearance(p, shot.moonSize) > 0.03, `the lens is ${clearance(p, shot.moonSize).toFixed(3)} M from the ice at ${t.toFixed(2)} s`);
  const covers = passing.filter(({ shot, p }) => {
    const d = Math.hypot(...p);
    const corner = Math.atan(Math.tan((shot.fov * Math.PI) / 360) * Math.hypot(1, 1920 / 804));
    return Math.asin(Math.min(1, (0.97 * shot.moonSize) / d)) - Math.acos(p[0] / d) > corner;
  });
  assert.ok(covers.length >= 2 && covers.length <= 8, `${covers.length} frames are fully covered`);
  const last = covers.at(-1).t;
  assert.ok(CUES.moonClosest - last > 0 && CUES.moonClosest - last < 0.2, `uncovered at ${last}`);
});
