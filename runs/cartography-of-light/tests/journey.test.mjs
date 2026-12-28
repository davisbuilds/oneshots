import test from 'node:test';
import assert from 'node:assert/strict';
import '../vendor/three.global.js';

const { DURATION, FPS, PHASES, TRANSITIONS, SEGMENTS } = await import('../src/timeline.js');
const { direct, dot, LOG_SCALE, DEFAULTS } = await import('../src/director.js');
const { bench } = await import('../src/worlds/bench.js');
const { telemetry } = await import('../src/telemetry.js');
const { minimumDeviation, sellmeier, skewIndex } = await import('../src/physics/prism.js');
const { scoreCues } = await import('../src/audio/cues.js');
const { renderScore } = await import('../src/audio/score.js');
const RAD = Math.PI / 180;

test('six phases and five transitions tile the film without gaps', () => {
  assert.equal(PHASES.length, 6);
  assert.equal(TRANSITIONS.length, 5);
  assert.ok(DURATION >= 90 && DURATION <= 105);
  assert.equal(SEGMENTS[0].start, 0);
  assert.equal(SEGMENTS.at(-1).end, DURATION);
  SEGMENTS.slice(1).forEach((s, i) => assert.equal(s.start, SEGMENTS[i].end));
  PHASES.forEach((p) => assert.ok(p.end - p.start >= 14 && p.end - p.start <= 17, p.id));
  TRANSITIONS.forEach((p) => assert.ok(p.end - p.start >= 2.5 && p.end - p.start <= 4, p.id));
});

test('the journey starts and ends at a centimetre and peaks near 10^20 m', () => {
  assert.ok(Math.abs(LOG_SCALE(0) + 2) < 0.7);
  assert.ok(Math.abs(LOG_SCALE(DURATION) + 2) < 0.7);
  const peak = Math.max(...Array.from({ length: 1040 }, (_, i) => LOG_SCALE(i / 10)));
  assert.ok(peak > 19.5 && peak < 20.5, String(peak));
});

test('the camera never cuts: direction, exposure and scale move continuously', () => {
  let last = direct(0);
  let swing = 0;
  for (let f = 1; f < DURATION * FPS; f++) {
    const s = direct(f / FPS);
    swing = Math.max(swing, Math.acos(Math.min(1, dot(s.F, last.F))) / RAD);
    assert.ok(Math.abs(Math.log2(s.exposure / last.exposure)) < 0.2, `exposure at ${f / FPS}`);
    assert.ok(Math.abs(s.scale - last.scale) < 0.35, `scale at ${f / FPS}`);
    assert.ok(Math.abs(s.tan[0] / last.tan[0] - 1) < 0.06, `lens at ${f / FPS}`);
    last = s;
  }
  assert.ok(swing < 4.5, `largest turn in one frame ${swing.toFixed(2)} degrees`);
});

test('state is a pure function of time', () => {
  const strip = (s) => JSON.stringify(s, (k, v) => (typeof v === 'function' ? undefined : v));
  for (const t of [3, 16, 27, 42, 51, 60, 69, 80, 87, 99]) {
    const a = strip(direct(t));
    direct(t + 20);
    assert.equal(strip(direct(t)), a);
  }
});

test('the bench ray obeys the analytic prism deviation law', () => {
  const b = bench({ glass: 'N-SF11', incidence: 0, apex: 60, sunAz: -22, sunEl: 7, designEl: 7 });
  const n = skewIndex(sellmeier('N-SF11', b.photonNm), 7 * RAD);
  const i1 = b.incidenceDeg * RAD;
  const r1 = Math.asin(Math.sin(i1) / n);
  const i2 = Math.asin(n * Math.sin(60 * RAD - r1));
  assert.ok(Math.abs((i1 + i2) / RAD - 60 - b.deviationDeg) < 0.05);
  assert.ok(b.deviationDeg >= minimumDeviation(n, 60) / RAD - 1e-6);
  assert.ok(b.fan.every((f) => f.lit > 0));
  assert.ok(b.fan.length >= 24);
});

test('glasses order by dispersion, and diamond traps the beam at 60 degrees', () => {
  const at = (glass, apex = 60) => bench({ glass, incidence: 0, apex, sunAz: -22, sunEl: 7, designEl: 7 });
  assert.ok(at('N-SF11').dispersionDeg > 4 * at('N-BK7').dispersionDeg);
  assert.ok(at('N-BK7').dispersionDeg > at('Fused Silica').dispersionDeg);
  assert.equal(at('Diamond').transmitted, false);
  assert.equal(at('Diamond', 36).transmitted, true);
});

test('telemetry reads every phase from live state', () => {
  const seen = new Set();
  for (const p of PHASES) {
    const s = direct((p.start + p.end) / 2);
    const d = telemetry(s, DEFAULTS, { tau: 1 });
    seen.add(d.id);
    assert.ok(d.equation.length > 3 && d.rows.length >= 5, p.id);
    d.rows.forEach((r) => assert.ok(!/NaN|undefined/.test(r.value), `${p.id}: ${r.label} = ${r.value}`));
  }
  assert.equal(seen.size, 6);
  const ringRow = (params) => telemetry(direct(42, { params }), params, {}).rows[0];
  const [light, heavy] = [ringRow(DEFAULTS), ringRow({ ...DEFAULTS, lensMass: 2 })];
  assert.match(light.label, /Einstein radius/);
  assert.ok(Math.abs(parseFloat(heavy.value) / parseFloat(light.value) - Math.SQRT2) < 0.02);
});

test('the score is deterministic, stereo, unclipped and never silent', () => {
  const job = { sampleRate: 24000, duration: DURATION, cues: scoreCues() };
  const a = renderScore(job);
  const b = renderScore(job);
  assert.equal(a.left.length, 24000 * DURATION);
  assert.deepEqual(a.left.subarray(480000, 480400), b.left.subarray(480000, 480400));
  assert.ok(a.peak <= 1);
  let side = 0;
  for (let s = 1; s < DURATION - 2; s++) {
    let e = 0;
    for (let i = s * 24000; i < (s + 1) * 24000; i++) {
      e += a.left[i] ** 2;
      side += (a.left[i] - a.right[i]) ** 2;
    }
    assert.ok(Math.sqrt(e / 24000) > 0.004, `second ${s}`);
  }
  assert.ok(side > 100);
});

const onScreen = (t) => {
  const s = direct(t, { aspect: 1920 / 804 });
  if (!s.photon || s.photon.power < 0.3) return null;
  const h = s.photon.head;
  const z = dot(h, s.F);
  return { x: dot(h, s.R) / z / s.tan[0], y: dot(h, s.U) / z / s.tan[1], z };
};

test('photon: always in front of the camera, and it never jumps between frames', () => {
  let last = null;
  const jumps = [];
  for (let i = 0; i < 87.8 * 30; i++) {
    const t = i / 30;
    const p = onScreen(t);
    if (p) assert.ok(p.z > 0, `behind the camera at ${t.toFixed(2)} s`);
    if (p && last && t > 12) {
      const step = Math.hypot(p.x - last.x, p.y - last.y);
      if (step > 0.075) jumps.push(`${t.toFixed(2)} s moves ${step.toFixed(3)}`);
    }
    last = p;
  }
  assert.deepEqual(jumps, []);
});

test('photon: travels one way along the lensed ray', () => {
  let last = -Infinity;
  for (let i = 0; i <= 8 * 30; i++) {
    const t = 44 + i / 30;
    const s = direct(t, { aspect: 1920 / 804 });
    assert.ok(s.ride >= last - 1e-6, `runs backwards at ${t.toFixed(2)} s: ${last.toFixed(2)} to ${s.ride.toFixed(2)}`);
    last = s.ride;
  }
});

test('photon: stays inside the picture from the photosphere to the last cloud', () => {
  const lost = [];
  for (let t = 11.5; t < 85.4; t += 0.1) {
    const p = onScreen(t);
    if (!p || Math.abs(p.x) > 1 || Math.abs(p.y) > 1) lost.push(t.toFixed(1));
  }
  assert.deepEqual(lost, []);
});

test('the photon leaves the glass as one 500.7 nm ray and ends on the page', () => {
  const landed = direct(DURATION - 1.2);
  const { bench } = landed.room;
  assert.equal(bench.photonNm, 500.7);
  assert.ok(bench.land[1] > 0.2 && bench.land[1] < 0.6);
  const flight = [0, 1, 2].map((k) => bench.land[k] - bench.ray.points.at(-1)[k]);
  const along = Math.hypot(...flight);
  flight.forEach((v, k) => assert.ok(Math.abs(v / along - bench.ray.dir[k]) < 1e-6));
  const world = landed.photon.head.map((v, k) => v + landed.room.cam[k]);
  world.forEach((v, k) => assert.ok(Math.abs(v - bench.land[k]) < 1e-6));
  assert.equal(landed.photon.split, undefined);
});

test('the photon stays on screen from the glass to the closing card', () => {
  for (let t = 91.6; t < 103; t += 0.1) {
    const s = direct(t);
    const z = dot(s.photon.head, s.F);
    assert.ok(z > 0, `behind the camera at ${t.toFixed(1)}`);
    const x = dot(s.photon.head, s.R) / z / s.tan[0];
    const y = dot(s.photon.head, s.U) / z / s.tan[1];
    assert.ok(Math.abs(x) < 0.94 && Math.abs(y) < 0.94, `${t.toFixed(1)} at ${x.toFixed(2)}, ${y.toFixed(2)}`);
  }
});

test('the comet is in frame a second before the camera reaches it', () => {
  const s = direct(51.7);
  const to = s.comet.cam.map((v) => -v);
  const z = dot(to, s.F);
  assert.ok(z > 0 && Math.abs(dot(to, s.R) / z / s.tan[0]) < 0.95);
  assert.ok(s.comet.gain > 0.5);
});

test('Sun, comet and Earth share the frame on the way to the limb', () => {
  const inside = (s, v) => { const z = dot(v, s.F); return z > 0 && Math.abs(dot(v, s.R) / z / s.tan[0]) < 1 && Math.abs(dot(v, s.U) / z / s.tan[1]) < 1; };
  let shared = 0;
  for (let t = 65.5; t < 68.5; t += 0.1) {
    const s = direct(t);
    if (!s.air) continue;
    const earth = [-s.air.cam[0], -6360 - s.air.cam[1], -s.air.cam[2]];
    if (inside(s, s.sky.sun.dir) && inside(s, s.comet.cam.map((v) => -v)) && inside(s, earth)) shared += 0.1;
  }
  assert.ok(shared > 0.8, `${shared.toFixed(1)} s`);
});
