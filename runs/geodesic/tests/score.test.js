import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cameraLapse, receivedPulses, renderScore, SAMPLE_RATE } from '../src/audio/score.js';
import { CUES, DURATION } from '../src/film/timeline.js';

const score = renderScore();

const level = async (from, to) => {
  const [left, right] = await score;
  let sum = 0;
  const a = Math.round(from * SAMPLE_RATE);
  const b = Math.round(to * SAMPLE_RATE);
  for (let i = a; i < b; i++) sum += left[i] ** 2 + right[i] ** 2;
  return 10 * Math.log10(sum / (2 * (b - a)) + 1e-12);
};

test('the score is exactly as long as the film, in two channels that differ', async () => {
  const [left, right] = await score;
  assert.equal(left.length, DURATION * SAMPLE_RATE);
  assert.equal(right.length, left.length);
  let ll = 0;
  let rr = 0;
  let lr = 0;
  for (let i = 0; i < left.length; i++) {
    ll += left[i] ** 2;
    rr += right[i] ** 2;
    lr += left[i] * right[i];
  }
  const correlation = lr / Math.sqrt(ll * rr);
  assert.ok(correlation > 0.3 && correlation < 0.95, `correlation ${correlation}`);
});

test('no sample clips and no second before the title card is silent', async () => {
  const [left, right] = await score;
  let peak = 0;
  for (let i = 0; i < left.length; i++) peak = Math.max(peak, Math.abs(left[i]), Math.abs(right[i]));
  assert.ok(peak < 0.98 && peak > 0.5, `peak ${peak}`);
  for (let t = 0; t < CUES.black; t++) assert.ok((await level(t, t + 1)) > -50, `second ${t}`);
});

test('the score lands on the cues of the picture', async () => {
  const step = async (t, width = 0.7) => (await level(t, t + width)) - (await level(t - width, t));
  assert.ok((await step(CUES.ringCloses)) > 6);
  assert.ok((await step(CUES.moonClosest)) > 4);
  assert.ok((await step(CUES.diskSkim)) > 1.5);
  assert.ok((await step(CUES.black)) < -4);
  assert.ok((await level(CUES.dark + 0.4, CUES.turnOutward)) < (await level(CUES.ringSkim, CUES.ringSkim + 2)) - 12);
});

test('the pulse of a distant clock crowds together as 1 / lapse at the camera', () => {
  const pulses = receivedPulses(CUES.ringSkim + 2, CUES.black, 2.6);
  for (const t of [64, 68, 71]) {
    const k = pulses.findIndex((p) => p > t);
    const gap = pulses[k + 1] - pulses[k];
    const expected = 2.6 * cameraLapse((pulses[k] + pulses[k + 1]) / 2);
    assert.ok(Math.abs(gap / expected - 1) < 0.12, `${t} s: ${gap} against ${expected}`);
  }
});
