import test from 'node:test';
import assert from 'node:assert/strict';
import * as K from '../src/physics/kerr.js';
import * as G from '../src/physics/geodesic.js';
import * as O from '../src/physics/observer.js';
import { criticalDirections } from '../src/physics/critical.js';
import * as B from '../src/physics/blackbody.js';
import * as KS from './kerr-schild.js';

const HALF_PI = Math.PI / 2;
const close = (x, y, tol, label = '') => assert.ok(Math.abs(x - y) <= tol, `${label} ${x} vs ${y} (tol ${tol})`);
const angle = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
const escapes = (a, theta, alpha, beta, quality = 0.5) =>
  G.tracePhoton(G.photonFromInfinity(a, theta, alpha, beta), { quality }).outcome === 'escaped';

function shadowEdge(a, theta, centre, direction, quality = 0.5) {
  let inside = 0;
  let outside = 12;
  for (let i = 0; i < 46; i++) {
    const m = 0.5 * (inside + outside);
    if (escapes(a, theta, centre + m * Math.cos(direction), m * Math.sin(direction), quality)) outside = m;
    else inside = m;
  }
  return 0.5 * (inside + outside);
}

test('Schwarzschild: critical impact parameter found by shooting rays is 3√3 M', () => {
  const measured = shadowEdge(0, HALF_PI, 0, 0);
  close(measured, 3 * Math.sqrt(3), 2e-5, 'b_crit');
  close(shadowEdge(0, 0.7, 0, 1.1), 3 * Math.sqrt(3), 2e-5, 'b_crit off axis');
});

test('Schwarzschild: the ray at b_crit winds onto the photon sphere at r = 3M', () => {
  let b = shadowEdge(0, HALF_PI, 0, 0, 0.2);
  let nearest = Infinity;
  let hovered = 0;
  G.tracePhoton(G.photonFromInfinity(0, HALF_PI, b, 0), {
    quality: 0.2,
    onStep: (p, q) => {
      const r = 1 / p.y[3];
      if (Math.abs(p.v[3]) < 1e-3 && Math.abs(r - 3) < Math.abs(nearest - 3)) nearest = r;
      if (Math.abs(r - 3) < 0.03) hovered += Math.acos(Math.min(1, p.y[0] * q.y[0] + p.y[1] * q.y[1]));
    },
  });
  close(nearest, 3, 1e-3, 'r_ph');
  assert.ok(hovered > 2 * Math.PI, `the ray only circled ${hovered} rad near 3M`);
  close(K.photonOrbitRadius(0), 3, 1e-12);
});

test('Schwarzschild: weak-field deflection approaches 4M/b with the known second-order term', () => {
  for (const b of [80, 200, 800]) {
    const { direction, end } = G.tracePhoton(G.photonFromInfinity(0, HALF_PI, b, 0), { quality: 0.1 });
    const swept = Math.atan2(direction[1], direction[0]);
    const deflection = (swept < 0 ? swept + 2 * Math.PI : swept) - Math.PI;
    close(deflection, 4 / b + (15 * Math.PI) / (4 * b * b), 60 / b ** 3, `b=${b}`);
    assert.ok(end.s > 0);
  }
});

test('Horizon and ISCO radii match the closed forms and their limits', () => {
  close(K.horizonRadius(0), 2, 0);
  close(K.horizonRadius(0.6), 1.8, 1e-15);
  close(K.horizonRadius(0.998), 1 + Math.sqrt(1 - 0.998 ** 2), 1e-15);
  close(K.iscoRadius(0), 6, 1e-12);
  close(K.iscoRadius(0, false), 6, 1e-12);
  close(K.iscoRadius(1 - 1e-12), 1, 2e-3);
  close(K.iscoRadius(1, false), 9, 1e-9);
  close(K.iscoRadius(0.998), 1.237, 5e-4);
  close(K.photonOrbitRadius(1 - 1e-12), 1, 1e-4);
  close(K.photonOrbitRadius(1, false), 4, 1e-9);
});

test('ISCO is where the circular-orbit energy is stationary', () => {
  for (const a of [0, 0.3, 0.7, 0.95, 0.998]) {
    let best = [Infinity, 0];
    const guess = K.iscoRadius(a);
    for (let i = -2000; i <= 2000; i++) {
      const r = guess * (1 + i * 1e-5);
      const e = K.circularOrbit(a, r).energy;
      if (e < best[0]) best = [e, r];
    }
    close(best[1], guess, guess * 2e-4, `a=${a}`);
  }
});

test('Capture by the integrator happens at the spin-dependent horizon', () => {
  for (const a of [0, 0.5, 0.9, 0.998]) {
    const { outcome, end } = G.tracePhoton(G.photonFromInfinity(a, 1.0, 0.3, 0.4), { quality: 0.02 });
    assert.equal(outcome, 'captured');
    close(1 / end.y[3], K.horizonRadius(a), 0.02, `a=${a}`);
  }
});

test('Shadow outline agrees with the Bardeen critical curve at every spin and inclination', () => {
  for (const a of [0.3, 0.7, 0.94, 0.998]) {
    for (const theta of [HALF_PI, 1.2, 0.5]) {
      const curve = K.criticalCurve(a, theta, 1500);
      const min = Math.min(...curve.map((p) => p.alpha));
      const max = Math.max(...curve.map((p) => p.alpha));
      const centre = 0.5 * (min + max);
      for (const dir of [0, 0.6, 1.4, 2.3, 2.9, Math.PI]) {
        const measured = shadowEdge(a, theta, centre, dir, 0.4);
        let expected = Infinity;
        for (let i = 1; i < curve.length; i++) {
          const p = curve[i - 1];
          const q = curve[i];
          const cross = (o) => (o.alpha - centre) * Math.sin(dir) - o.beta * Math.cos(dir);
          const cp = cross(p);
          const cq = cross(q);
          if (cp * cq > 0 && Math.abs(cp) > 1e-9 && Math.abs(cq) > 1e-9) continue;
          const t = cp === cq ? 0 : cp / (cp - cq);
          const x = p.alpha + t * (q.alpha - p.alpha) - centre;
          const y = p.beta + t * (q.beta - p.beta);
          if (x * Math.cos(dir) + y * Math.sin(dir) > 0) expected = Math.min(expected, Math.hypot(x, y));
        }
        if (dir === 0) expected = max - centre;
        if (dir === Math.PI) expected = centre - min;
        close(measured, expected, 4e-3, `a=${a} θ=${theta} dir=${dir}`);
      }
    }
  }
});

test('The critical curve of a finite observer separates capture from escape', () => {
  const rot = (d, axis, angle) => {
    const c = Math.cos(angle);
    const sn = Math.sin(angle);
    const x = [axis[1] * d[2] - axis[2] * d[1], axis[2] * d[0] - axis[0] * d[2], axis[0] * d[1] - axis[1] * d[0]];
    const k = (axis[0] * d[0] + axis[1] * d[1] + axis[2] * d[2]) * (1 - c);
    return d.map((v, i) => v * c + x[i] * sn + axis[i] * k);
  };
  const cameras = [
    { a: 0, r: 20, theta: 1.4, hover: 1, beta: [0, 0, 0] },
    { a: 0.6, r: 14, theta: 1.1, hover: 1, beta: [0, 0, 0] },
    { a: 0.998, r: 7, theta: 1.45, hover: 1, beta: [0, 0, 0.3] },
    { a: 0.998, r: 3, theta: 0.4, hover: 0.8, beta: [0, 0, 0] },
    { a: 0.9, r: 1.6, theta: 1.2, hover: 1, beta: [0, 0, 0] },
  ];
  for (const camera of cameras) {
    const legs = O.cameraLegs(camera, { forward: [-1, 0, 0], right: [0, 0, 1], up: [0, -1, 0] });
    const curve = criticalDirections(camera, legs, 40);
    const fate = (d) => {
      const k = legs.e0.map((v, i) => v - d[0] * legs.right[i] - d[1] * legs.up[i] - d[2] * legs.forward[i]);
      return G.tracePhoton(G.photonFromFrame(camera.a, camera.r, camera.theta, k), { quality: 0.4 }).outcome === 'escaped';
    };
    for (let i = 3; i < curve.length; i += 9) {
      const d = curve[i];
      assert.ok(d, 'every critical photon reaches this camera');
      close(Math.hypot(...d), 1, 1e-9, 'unit direction');
      const next = curve[(i + 1) % curve.length];
      const t = [next[0] - d[0], next[1] - d[1], next[2] - d[2]];
      const l = Math.hypot(...t);
      const axis = t.map((v) => v / l);
      assert.notEqual(fate(rot(d, axis, 1.5e-3)), fate(rot(d, axis, -1.5e-3)), `a=${camera.a} r=${camera.r} point ${i}`);
    }
  }
});

test('Spin shifts the shadow centroid and flattens the prograde edge', () => {
  let lastShift = -1;
  let lastFlat = 0;
  for (const a of [0, 0.25, 0.5, 0.75, 0.9, 0.998]) {
    const prograde = -shadowEdge(a, HALF_PI, 0, Math.PI);
    const retrograde = shadowEdge(a, HALF_PI, 0, 0);
    const shift = 0.5 * (prograde + retrograde);
    const height = shadowEdge(a, HALF_PI, shift, HALF_PI);
    const flat = 1 - (retrograde - prograde) / (2 * height);
    assert.ok(shift > lastShift, `centroid shift grows: ${shift} after ${lastShift}`);
    assert.ok(flat >= lastFlat - 1e-6, `flattening grows: ${flat} after ${lastFlat}`);
    [lastShift, lastFlat] = [shift, flat];
  }
  assert.ok(lastShift > 2.3 && lastFlat > 0.1);
});

test('First integrals are conserved and the residual converges at fourth order', () => {
  const start = () => G.photonFromInfinity(0.9, 1.25, -3.1, 2.2);
  const errors = [1, 0.5, 0.25].map((quality) => {
    let worst = 0;
    G.tracePhoton(start(), {
      quality,
      onStep: (p) => {
        const e = G.nullResidual(p);
        worst = Math.max(worst, Math.abs(e.angular), Math.abs(e.radial), Math.abs(e.sphere));
      },
    });
    return worst;
  });
  assert.ok(errors[0] < 5e-4, `worst residual at interactive quality ${errors[0]}`);
  const order = Math.log2(errors[1] / errors[2]);
  assert.ok(order > 3.3, `observed order ${order} from ${errors}`);
});

test('Exit directions converge under step refinement', () => {
  const run = (quality) => G.tracePhoton(G.photonFromInfinity(0.95, 1.3, -4.2, 4.1), { quality }).direction;
  const exact = run(0.02);
  const [e1, e2, e3] = [1, 0.5, 0.25].map((q) => angle(run(q), exact));
  assert.ok(e1 < 2e-3 && e2 < e1 / 8 && e3 < e2 / 8, `${e1} ${e2} ${e3}`);
});

test('At a = 0 the optics are spherically symmetric', () => {
  const reference = G.tracePhoton(G.photonFromInfinity(0, HALF_PI, 7, 0), { quality: 0.3 });
  const turn = (d, theta) => d[0] * Math.sin(theta) + d[2] * Math.cos(theta);
  for (const theta of [0.2, 0.9, 1.5, 2.6]) {
    for (const dir of [0, 0.7, 1.9, 4.4]) {
      const ray = G.tracePhoton(G.photonFromInfinity(0, theta, 7 * Math.cos(dir), 7 * Math.sin(dir)), { quality: 0.3 });
      close(turn(ray.direction, theta), turn(reference.direction, HALF_PI), 1e-9, `θ=${theta} dir=${dir}`);
    }
  }
});

test('Kerr rays agree with an independent Kerr-Schild Hamiltonian integrator', () => {
  const rand = K.mulberry32(7);
  let compared = 0;
  for (let i = 0; i < 14; i++) {
    const a = [0, 0.4, 0.8, 0.998][i % 4];
    const r = 6 + 18 * rand();
    const theta = 0.3 + 2.5 * rand();
    const frame = O.observerFrame({ a, r, theta, hover: rand(), beta: [0.2 * rand(), -0.2 * rand(), 0.1] });
    const polar = 0.15 + 0.9 * rand();
    const spin = 2 * Math.PI * rand();
    const d = [-Math.cos(polar), Math.sin(polar) * Math.cos(spin), Math.sin(polar) * Math.sin(spin)];
    const k = frame.e0.map((v, j) => v - d[0] * frame.er[j] - d[1] * frame.eth[j] - d[2] * frame.eph[j]);
    const photon = G.photonFromFrame(a, r, theta, k);
    const start = KS.fromEngine(photon);
    close(KS.hamiltonian(a, start, start.slice(3)), 0, 1e-9 * photon.E ** 2, 'null start');
    const rStop = 120;
    let crossing = null;
    const mine = G.tracePhoton(photon, {
      quality: 0.05,
      onStep: (next, prev) => {
        if (next.y[3] < 1 / rStop && prev.y[3] >= 1 / rStop) {
          let h = next.s - prev.s;
          let at = next;
          for (let j = 0; j < 6; j++) {
            h -= (at.y[3] - 1 / rStop) / at.v[3];
            at = G.nystromStep(prev, h);
          }
          crossing = G.pointDirection(at);
          return true;
        }
        return false;
      },
    });
    const theirs = KS.traceBack(a, start, { rStop });
    if (theirs.outcome === 'captured') {
      assert.equal(mine.outcome, 'captured', `ray ${i}`);
      continue;
    }
    compared += 1;
    assert.ok(angle(crossing, KS.anglesOf(a, theirs.state)) < 2e-5, `ray ${i} differs by ${angle(crossing, KS.anglesOf(a, theirs.state))}`);
  }
  assert.ok(compared >= 8, `only ${compared} escaping rays`);
});

test('Observer tetrads are orthonormal outside and inside the horizon', () => {
  for (const a of [0, 0.6, 0.998]) {
    for (const r of [30, 4, 2.05, K.horizonRadius(a) + 1e-3, 0.5 * (K.horizonRadius(a) + K.cauchyRadius(a)) + 0.1]) {
      const f = O.observerFrame({ a, r, theta: 0.8, hover: 0.4, beta: [0.3, -0.2, 0.4] });
      const legs = [f.e0, f.er, f.eth, f.eph];
      legs.forEach((p, i) =>
        legs.forEach((q, j) => close(O.dot4(p, q), i === j ? (i === 0 ? -1 : 1) : 0, 1e-8, `a=${a} r=${r} ${i}${j}`)),
      );
    }
  }
});

test('Hovering observers keep time with the Kerr lapse; free fall keeps Doran time', () => {
  for (const a of [0, 0.7, 0.998]) {
    for (const r of [2.2, 5, 20]) {
      const hover = O.observerFrame({ a, r, theta: 1.1 });
      const rates = O.observerRates({ a, r, theta: 1.1 }, hover.e0);
      close(1 / rates.dt, K.zamo(a, r, 1.1).lapse, 1e-9);
      close(rates.dr, 0, 1e-9);
      close(rates.dphi / rates.dt, K.zamo(a, r, 1.1).omega, 1e-9);
      const rain = O.observerRates({ a, r, theta: 1.1 }, O.observerFrame({ a, r, theta: 1.1, hover: 0 }).e0);
      close(rain.dT, 1, 1e-12);
      const sigma = r * r + (a * Math.cos(1.1)) ** 2;
      close(rain.dr, -Math.sqrt(2 * r * (r * r + a * a)) / sigma, 1e-12);
    }
  }
});

test('Aberration near the horizon gathers the sky overhead and blue-shifts it by 1/lapse', () => {
  const skyFraction = (r) => {
    const f = O.observerFrame({ a: 0, r, theta: HALF_PI });
    let edge = 0;
    for (let lo = 0, hi = Math.PI, i = 0; i < 40; i++) {
      const psi = 0.5 * (lo + hi);
      const k = f.e0.map((v, j) => v - Math.cos(psi) * f.er[j] - Math.sin(psi) * f.eph[j]);
      if (G.tracePhoton(G.photonFromFrame(0, r, HALF_PI, k), { quality: 0.4 }).outcome === 'escaped') lo = psi;
      else hi = psi;
      edge = lo;
    }
    return edge;
  };
  for (const r of [2.05, 2.3, 3, 6, 15]) {
    const sin = Math.min((Math.sqrt(27) * Math.sqrt(1 - 2 / r)) / r, 1);
    const expected = r < 3 ? Math.asin(sin) : Math.PI - Math.asin(sin);
    close(skyFraction(r), expected, 2e-3, `r=${r}`);
    const f = O.observerFrame({ a: 0, r, theta: HALF_PI });
    const k = f.e0.map((v, j) => v - f.er[j]);
    close(1 / G.photonFromFrame(0, r, HALF_PI, k).E, 1 / Math.sqrt(1 - 2 / r), 1e-9);
  }
});

test('Approaching disk matter has higher g and bluer blackbody colour than receding matter', () => {
  for (const a of [0, 0.6, 0.998]) {
    for (const r of [K.iscoRadius(a) * 1.05, 8, 15]) {
      const z = K.zamo(a, r, HALF_PI);
      const impact = (cosine) => (z.radius * cosine) / (z.lapse + z.omega * z.radius * cosine);
      const tilt = Math.min(0.35, (0.5 * z.lapse) / (z.omega * z.radius + 1e-9));
      const approaching = K.diskRedshift(a, r, impact(tilt));
      const receding = K.diskRedshift(a, r, impact(-tilt));
      assert.ok(approaching > receding);
      const face = K.diskRedshift(a, r, 0);
      assert.ok(face < 1, 'face-on light is redshifted by gravity and time dilation');
      if (a === 0) close(face, Math.sqrt(1 - 3 / r), 1e-12);
      const hot = B.chromaticity(12000 * approaching);
      const cool = B.chromaticity(12000 * receding);
      assert.ok(hot.x < cool.x, 'chromaticity moves toward blue');
      assert.ok(approaching ** 4 > receding ** 4);
    }
  }
});

test('Four-velocity of disk matter is normalised and matches g from the full photon contraction', () => {
  for (const a of [0, 0.5, 0.998]) {
    for (const r of [K.iscoRadius(a) + 0.2, 10]) {
      const { ut, omega, energy, angularMomentum } = K.circularOrbit(a, r);
      const gtt = -(1 - 2 / r);
      const gtp = (-2 * a) / r;
      const gpp = r * r + a * a + (2 * a * a) / r;
      close(ut * ut * (gtt + 2 * gtp * omega + gpp * omega * omega), -1, 1e-10);
      close(-ut * (gtt + gtp * omega), energy, 1e-10);
      close(ut * (gtp + gpp * omega), angularMomentum, 1e-9);
      const v = K.orbitalSpeed(a, r);
      assert.ok(v > 0 && v < 1);
    }
  }
  close(K.orbitalSpeed(0, 6), 0.5, 1e-12, 'v = c/2 at the Schwarzschild ISCO');
});

test('Page-Thorne flux solves the disk conservation integral and vanishes at the ISCO', () => {
  for (const a of [0, 0.5, 0.9, 0.998]) {
    const r0 = K.iscoRadius(a);
    const numeric = (r) => {
      const n = 4000;
      let sum = 0;
      const f = (x) => {
        const q = K.circularOrbit(a, x);
        const e = 1e-4 * x;
        const dL = (K.circularOrbit(a, x + e).angularMomentum - K.circularOrbit(a, x - e).angularMomentum) / (2 * e);
        return (q.energy - q.omega * q.angularMomentum) * dL;
      };
      for (let i = 0; i < n; i++) {
        const x0 = r0 + ((r - r0) * i) / n;
        const x1 = r0 + ((r - r0) * (i + 1)) / n;
        sum += ((x1 - x0) / 6) * (f(x0) + 4 * f(0.5 * (x0 + x1)) + f(x1));
      }
      const q = K.circularOrbit(a, r);
      const dOmega = -1.5 * Math.sqrt(r) * q.omega ** 2;
      return ((-dOmega / (q.energy - q.omega * q.angularMomentum) ** 2) * sum) / r;
    };
    const ratio = [1.3, 2, 5, 12].map((m) => K.pageThorneFlux(a, r0 * m) / numeric(r0 * m));
    for (const q of ratio) close(q / ratio[0], 1, 2e-3, `a=${a} ratios ${ratio}`);
    close(K.pageThorneFlux(a, r0), 0, 1e-12);
  }
});

test('Planck colours: known chromaticities and monotone blueing', () => {
  close(B.chromaticity(6500).x, 0.3135, 0.004);
  close(B.chromaticity(6500).y, 0.3237, 0.006);
  close(B.chromaticity(3000).x, 0.4369, 0.006);
  let last = 1;
  for (const t of [1200, 2000, 3500, 6000, 10000, 20000, 50000]) {
    const { x } = B.chromaticity(t);
    assert.ok(x < last);
    last = x;
    assert.ok(Math.min(...B.blackbodyColor(t)) >= -1e-9);
  }
});
