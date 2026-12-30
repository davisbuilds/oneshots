import test from 'node:test';
import { Pacer } from '../src/ui/pacer.js';
import assert from 'node:assert/strict';
import '../vendor/three.global.js';

const { DURATION, FPS, PHASES, TRANSITIONS, SEGMENTS } = await import('../src/timeline.js');
const { direct, dot, DEFAULTS, RULER } = await import('../src/director.js');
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

test('the journey starts at centimetres, peaks past 10^20 m and ends at arm\'s length', () => {
  const at = (t) => direct(t).scale;
  assert.ok(at(0) > -2.2 && at(0) < -1.2, String(at(0)));
  assert.ok(at(DURATION) > -0.5 && at(DURATION) < 0, String(at(DURATION)));
  const peak = Math.max(...Array.from({ length: 1040 }, (_, i) => at(i / 10)));
  assert.ok(peak > 20 && peak < 20.6, String(peak));
});

test('the distance readout is the camera\'s own distance in each world\'s metres', () => {
  const far = (v) => Math.hypot(...v);
  const cases = [
    [13.2, (s) => (s.star.d - 60) * RULER.star],
    [25, (s) => far(s.nebula.cam) * RULER.nebula],
    [42, (s) => s.sky.lens.dist * RULER.galaxy],
    [60, (s) => far(s.comet.cam) * RULER.comet],
    [78, (s) => s.air.h * 1000],
    [98, (s) => s.room.focus * 0.01],
  ];
  for (const zoom of [1, 0.6]) {
    for (const [t, metres] of cases) {
      const s = direct(t, { rig: { yaw: 0, pitch: 0, zoom } });
      assert.ok(Math.abs(10 ** s.scale / metres(s) - 1) < 0.02, `${t} s at zoom ${zoom}: ${10 ** s.scale} against ${metres(s)}`);
      if (t > 20) assert.ok(Math.abs(s.scale - direct(t).scale - Math.log10(zoom)) < 0.02, `${t} s ignores the zoom`);
    }
  }
});

test('the ray drawn past the lens bends as much as the ring says', () => {
  const s = direct(46);
  const pts = s.thread.points.map((p) => p.slice(0, 3));
  const leg = (a, b) => { const d = b.map((v, k) => v - a[k]); const l = Math.hypot(...d); return d.map((v) => v / l); };
  const bend = Math.acos(Math.min(1, dot(leg(pts[0], pts[1]), leg(pts.at(-2), pts.at(-1))))) / RAD;
  const ring = s.sky.lens.length / (s.sky.lens.thetaE * s.sky.lens.dist) / RAD;
  assert.ok(Math.abs(bend / ring - 1) < 0.06, `${bend.toFixed(2)} against ${ring.toFixed(2)} degrees`);
});

test('the camera never cuts: direction, exposure and scale move continuously', () => {
  let last = direct(0);
  let swing = 0;
  let roll = 0;
  let last2 = null;
  let jerk = 0;
  for (let f = 1; f < DURATION * FPS; f++) {
    const s = direct(f / FPS);
    swing = Math.max(swing, Math.acos(Math.min(1, dot(s.F, last.F))) / RAD);
    roll = Math.max(roll, Math.abs(Math.asin(Math.max(-1, Math.min(1, dot(s.R, last.U))))) / RAD);
    if (last2) jerk = Math.max(jerk, Math.hypot(...s.F.map((v, k) => v - 2 * last.F[k] + last2.F[k])) / RAD);
    last2 = last;
    assert.ok(Math.abs(Math.log2(s.exposure / last.exposure)) < 0.2, `exposure at ${f / FPS}`);
    assert.ok(Math.abs(s.scale - last.scale) < 0.35, `scale at ${f / FPS}`);
    assert.ok(Math.abs(s.tan[0] / last.tan[0] - 1) < 0.06, `lens at ${f / FPS}`);
    last = s;
  }
  assert.ok(swing < 2, `largest turn in one frame ${swing.toFixed(2)} degrees`);
  assert.ok(roll < 1, `largest roll in one frame ${roll.toFixed(2)} degrees`);
  assert.ok(jerk < 0.15, `largest change of turning speed ${jerk.toFixed(2)} degrees per frame squared`);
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
  const ringRow = (params) => telemetry(direct(42, { params }), params, {}).rows.find((r) => /Einstein radius/.test(r.label));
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

const onScreen = (t, least = 0.3) => {
  const s = direct(t, { aspect: 1920 / 804 });
  if (!s.photon || s.photon.power < least) return null;
  const h = s.photon.head;
  const z = dot(h, s.F);
  return { x: dot(h, s.R) / z / s.tan[0], y: dot(h, s.U) / z / s.tan[1], z };
};

test('photon: always in front of the camera, and it never jumps between frames', () => {
  let last = null;
  const jumps = [];
  for (let i = 0; i < DURATION * FPS; i++) {
    const t = i / FPS;
    const p = onScreen(t);
    if (p) assert.ok(p.z > 0, `behind the camera at ${t.toFixed(2)} s`);
    if (p && last) {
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

test('photon: stays inside the picture from the first second to the glass', () => {
  const lost = [];
  for (let t = 1; t < 91.7; t += 0.1) {
    const p = onScreen(t, 0);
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

test('live view: a dense screen may drop to as few real pixels as a normal one', () => {
  const engine = { renderer: { getContext: () => ({ getExtension: () => null }) } };
  const fewest = (pixels) => {
    const pacer = new Pacer(engine, {});
    pacer.k = 100;
    return pacer.plan(26, pixels, 1e4).scale ** 2 * pixels;
  };
  const normal = fewest(1440 * 900);
  const dense = fewest(3.7e6);
  assert.ok(dense < normal * 1.25, `${Math.round(dense)} against ${Math.round(normal)} pixels`);
});
