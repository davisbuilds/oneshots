import test from 'node:test';
import assert from 'node:assert/strict';
import { FILM_DURATION, evaluateFilmTimeline } from '../src/timeline.js';
import { GeodesicAudioPlayer, resolveFilmPlaybackTime } from '../src/audio.js';
import { computeTelemetry, observerFourVelocity, worldToKerr } from '../src/physics.js';

test('Film timeline is C1-continuous across all 2520 frames with zero jumps or view flips', () => {
  const fps = 30;
  const totalFrames = Math.round(FILM_DURATION * fps);
  let prev = evaluateFilmTimeline(0);
  let maxPosStep = 0;
  let maxViewAngleDeg = 0;
  let maxSpin = 0;
  let minDiskOpacity = 1;

  for (let i = 1; i <= totalFrames; i++) {
    const t = i / fps;
    const cur = evaluateFilmTimeline(t);
    const posStep = Math.hypot(
      cur.camPos[0] - prev.camPos[0],
      cur.camPos[1] - prev.camPos[1],
      cur.camPos[2] - prev.camPos[2],
    );
    if (posStep > maxPosStep) maxPosStep = posStep;

    const dot = Math.max(
      -1,
      Math.min(
        1,
        cur.viewDir[0] * prev.viewDir[0] +
          cur.viewDir[1] * prev.viewDir[1] +
          cur.viewDir[2] * prev.viewDir[2],
      ),
    );
    const angDeg = Math.acos(dot) * (180 / Math.PI);
    if (angDeg > maxViewAngleDeg) maxViewAngleDeg = angDeg;

    if (cur.spin > maxSpin) maxSpin = cur.spin;
    if (cur.diskOpacity < minDiskOpacity) minDiskOpacity = cur.diskOpacity;

    assert.ok(Number.isFinite(cur.camPos[0]) && Number.isFinite(cur.fov));
    prev = cur;
  }

  assert.ok(maxPosStep < 0.25, `Camera position jump too large: ${maxPosStep.toFixed(4)} M/frame`);
  assert.ok(maxViewAngleDeg < 2.8, `Camera view flip detected: ${maxViewAngleDeg.toFixed(2)} deg/frame`);
  assert.ok(Math.abs(maxSpin - 0.998) < 1e-4, `Peak spin should reach 0.998, got ${maxSpin}`);
  assert.ok(minDiskOpacity < 0.01, 'Act I cold open should begin without disk to showcase Einstein ring');
});

test('Observer 4-velocity u[0] varies continuously without single-frame flashes across all 2520 frames', () => {
  const fps = 30;
  const totalFrames = Math.round(FILM_DURATION * fps);
  let prevU0 = null;
  let maxRelJump = 0;
  for (let i = 0; i <= totalFrames; i++) {
    const st = evaluateFilmTimeline(i / fps);
    const uObs = observerFourVelocity(worldToKerr(st.camPos), st.spin, st.infallBlend);
    assert.ok(Number.isFinite(uObs[0]) && uObs[0] >= 1.0, `Invalid u[0] at frame ${i}: ${uObs[0]}`);
    if (prevU0 !== null && st.plungeFade < 0.99) {
      const relJump = Math.abs(uObs[0] - prevU0) / Math.max(1.0, prevU0);
      if (relJump > maxRelJump) maxRelJump = relJump;
    }
    prevU0 = uObs[0];
  }
  assert.ok(maxRelJump < 0.12, `Observer u[0] discontinuity detected: max relative jump ${maxRelJump.toFixed(4)}`);
});

test('Exact Schwarzschild ISCO orbital speed equals 0.500 c in telemetry', () => {
  const tel = computeTelemetry([6.0, 0.0, 0.0], 0.0, 0.0);
  assert.ok(
    Math.abs(tel.vOverC - 0.5) < 1e-4,
    `Schwarzschild ISCO v/c should be 0.500, got ${tel.vOverC}`,
  );
});

test('Film playback clock stays synchronized with audio and wall time across large frame gaps', () => {
  const wallAfterGap = resolveFilmPlaybackTime({
    nowMs: 6000,
    anchorMs: 1000,
    anchorTime: 10.0,
    audioTime: null,
    duration: FILM_DURATION,
  });
  assert.ok(Math.abs(wallAfterGap - 15.0) < 1e-6, `Expected 15.0s after 5s gap, got ${wallAfterGap}`);

  const player = new GeodesicAudioPlayer();
  player.muted = false;
  player.playing = true;
  player.ctx = { state: 'running', currentTime: 105.0 };
  player.startedAtCtxTime = 100.0;
  player.startedAtOffset = 12.5;

  const synced = resolveFilmPlaybackTime({
    nowMs: 1200,
    anchorMs: 1000,
    anchorTime: 12.5,
    audioTime: player.getPlaybackTime(),
    duration: FILM_DURATION,
  });
  assert.ok(Math.abs(synced - 17.5) < 1e-6, `Expected audio-locked 17.5s, got ${synced}`);

  player.ctx.currentTime = 100.0 + FILM_DURATION + 2.25;
  const wrapped = resolveFilmPlaybackTime({
    nowMs: 2000,
    anchorMs: 1000,
    anchorTime: 12.5,
    audioTime: player.getPlaybackTime(),
    duration: FILM_DURATION,
  });
  assert.ok(Math.abs(wrapped - 14.75) < 1e-6, `Expected wrapped 14.75s, got ${wrapped}`);
});
