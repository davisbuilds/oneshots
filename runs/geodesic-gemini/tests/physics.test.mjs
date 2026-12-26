import test from 'node:test';
import assert from 'node:assert/strict';
import {
  kerrHorizonRadius,
  kerrInnerHorizonRadius,
  kerrIscoRadius,
  kerrPhotonOrbitRadius,
  kerrRadius,
  sphericalToKerrSchild,
  kerrHamiltonian,
  kerrGeodesicRhs,
  observerFourVelocity,
  buildCameraTetrad,
  initializePhoton,
  diskFourVelocity,
  computeRedshiftFactor,
  traceGeodesic,
  bardeenCriticalCurve,
  planckBlackbodyLinearRGB,
  computeTelemetry,
} from '../src/physics.js';

function makeObserverAt(camPos, a) {
  const len = Math.hypot(camPos[0], camPos[1], camPos[2]);
  const fwd = [-camPos[0] / len, -camPos[1] / len, -camPos[2] / len];
  const worldUp = [0, 0, 1];
  const rx = fwd[1] * worldUp[2] - fwd[2] * worldUp[1];
  const ry = fwd[2] * worldUp[0] - fwd[0] * worldUp[2];
  const rz = fwd[0] * worldUp[1] - fwd[1] * worldUp[0];
  const rLen = Math.hypot(rx, ry, rz);
  const right = [rx / rLen, ry / rLen, rz / rLen];
  const up = [
    right[1] * fwd[2] - right[2] * fwd[1],
    right[2] * fwd[0] - right[0] * fwd[2],
    right[0] * fwd[1] - right[1] * fwd[0],
  ];
  const uObs = observerFourVelocity(camPos, a, 0);
  const tetrad = buildCameraTetrad(camPos, right, up, fwd, uObs, a);
  return { tetrad, uObs, right, up, fwd };
}

function shootImpactParameter(camDist, alpha, beta, a, opts = {}) {
  const camPos = [0, -camDist, 0];
  const { tetrad } = makeObserverAt(camPos, a);
  const norm = Math.hypot(alpha, beta, camDist);
  const dirLocal = [alpha / norm, beta / norm, camDist / norm];
  return traceGeodesic(camPos, dirLocal, tetrad, a, opts);
}

function bisectCriticalImpact(camDist, dirX, dirY, a, bLow, bHigh, iters = 22) {
  let lo = bLow;
  let hi = bHigh;
  for (let i = 0; i < iters; i++) {
    const mid = 0.5 * (lo + hi);
    const res = shootImpactParameter(camDist, dirX * mid, dirY * mid, a, {
      maxSteps: 1400,
      stepScale: 0.04,
      escapeRadius: camDist * 1.4,
    });
    if (res.status === 'captured') lo = mid;
    else hi = mid;
  }
  return 0.5 * (lo + hi);
}

test('Kerr event horizon and ISCO radii match analytical general relativity', () => {
  assert.ok(Math.abs(kerrHorizonRadius(0) - 2.0) < 1e-12);
  assert.ok(Math.abs(kerrHorizonRadius(0.5) - (1 + Math.sqrt(0.75))) < 1e-12);
  assert.ok(Math.abs(kerrHorizonRadius(0.998) - (1 + Math.sqrt(1 - 0.998 * 0.998))) < 1e-12);
  assert.ok(Math.abs(kerrInnerHorizonRadius(0.998) - (1 - Math.sqrt(1 - 0.998 * 0.998))) < 1e-12);

  assert.ok(Math.abs(kerrIscoRadius(0, true) - 6.0) < 1e-9);
  assert.ok(Math.abs(kerrIscoRadius(0, false) - 6.0) < 1e-9);
  assert.ok(kerrIscoRadius(0.998, true) < 1.25 && kerrIscoRadius(0.998, true) > 1.0);
  assert.ok(kerrIscoRadius(0.998, false) > 8.95 && kerrIscoRadius(0.998, false) < 9.0);
  assert.ok(Math.abs(kerrPhotonOrbitRadius(0, true) - 3.0) < 1e-9);
  assert.ok(kerrPhotonOrbitRadius(0.998, true) < 1.1 && kerrPhotonOrbitRadius(0.998, true) > 1.0);
  assert.ok(kerrPhotonOrbitRadius(0.998, false) > 3.99 && kerrPhotonOrbitRadius(0.998, false) <= 4.0);
});

test('Cartesian Kerr-Schild Hamiltonian derivatives match finite differences', () => {
  const a = 0.92;
  const pos = [2.7, -1.9, 1.4];
  const p = [-1.0, 0.35, 0.82, -0.41];
  const rhs = kerrGeodesicRhs(pos, p, a);
  assert.ok(Math.hypot(...rhs.dPos) > 0.1, 'dPos should be non-trivial');
  assert.ok(Math.hypot(...rhs.dP) > 1e-4, 'dP should be non-trivial');
  const eps = 1e-6;
  for (let i = 0; i < 3; i++) {
    const posPlus = [...pos];
    const posMinus = [...pos];
    posPlus[i] += eps;
    posMinus[i] -= eps;
    const dHdx = (kerrHamiltonian(posPlus, p, a) - kerrHamiltonian(posMinus, p, a)) / (2 * eps);
    assert.ok(
      Math.abs(rhs.dP[i] - dHdx) < 1e-6,
      `dP[${i}] mismatch: got ${rhs.dP[i]}, expected ${dHdx}`,
    );

    const pPlus = [...p];
    const pMinus = [...p];
    pPlus[i + 1] += eps;
    pMinus[i + 1] -= eps;
    const dHdp = (kerrHamiltonian(pos, pPlus, a) - kerrHamiltonian(pos, pMinus, a)) / (2 * eps);
    assert.ok(
      Math.abs(rhs.dPos[i] + dHdp) < 1e-6,
      `dPos[${i}] mismatch: got ${rhs.dPos[i]}, expected ${-dHdp}`,
    );
  }
});

test('Schwarzschild photon sphere (r_ph = 3M) and critical shadow radius (b_crit = 3*sqrt(3) M)', () => {
  const camDist = 60;
  const bExact = 3 * Math.sqrt(3);
  const alphaMeasured = bisectCriticalImpact(camDist, 1, 0, 0.0, 4.0, 6.5, 24);
  const sinPsi = alphaMeasured / Math.hypot(alphaMeasured, camDist);
  const bAsymptotic = (camDist * sinPsi) / Math.sqrt(1 - 2 / camDist);
  assert.ok(
    Math.abs(bAsymptotic - bExact) < 1e-3,
    `Schwarzschild b_crit measured ${bAsymptotic} vs exact ${bExact}`,
  );

  const grazing = shootImpactParameter(camDist, alphaMeasured + 0.002, 0, 0.0, {
    maxSteps: 1600,
    stepScale: 0.035,
    escapeRadius: camDist * 1.4,
  });
  assert.equal(grazing.status, 'escaped');
  assert.ok(
    Math.abs(grazing.rMin - 3.0) < 0.08,
    `Grazing photon rMin ${grazing.rMin} should approach r_ph = 3M`,
  );

  const bVertical = bisectCriticalImpact(camDist, 0, 1, 0.0, 4.0, 6.5, 22);
  const bDiag = bisectCriticalImpact(camDist, Math.SQRT1_2, Math.SQRT1_2, 0.0, 4.0, 6.5, 22);
  assert.ok(Math.abs(bVertical - alphaMeasured) < 1e-3, 'Schwarzschild shadow must be radially symmetric');
  assert.ok(Math.abs(bDiag - alphaMeasured) < 1e-3, 'Schwarzschild diagonal shadow must match');
});

test('Kerr shadow shifts rightward and flattens on prograde side matching Bardeen critical curve', () => {
  const a = 0.96;
  const camDist = 60;
  const curve = bardeenCriticalCurve(a, Math.PI / 2, 256);
  assert.ok(curve.length > 64, 'Bardeen curve should contain boundary points');

  let minAlpha = Infinity;
  let maxAlpha = -Infinity;
  let maxBeta = 0;
  for (const pt of curve) {
    if (pt.alpha < minAlpha) minAlpha = pt.alpha;
    if (pt.alpha > maxAlpha) maxAlpha = pt.alpha;
    if (pt.beta > maxBeta) maxBeta = pt.beta;
  }

  const progradeEdge = -bisectCriticalImpact(camDist, -1, 0, a, 1.5, 5.5, 20);
  const retrogradeEdge = bisectCriticalImpact(camDist, 1, 0, a, 5.0, 7.5, 20);
  const centroidMeasured = 0.5 * (progradeEdge + retrogradeEdge);
  const centroidBardeen = 0.5 * (minAlpha + maxAlpha);

  assert.ok(centroidMeasured > 1.5, `Kerr shadow centroid should shift rightward, got ${centroidMeasured}`);
  assert.ok(
    Math.abs(progradeEdge - minAlpha) < 0.12,
    `Prograde shadow edge ${progradeEdge} vs Bardeen ${minAlpha}`,
  );
  assert.ok(
    Math.abs(retrogradeEdge - maxAlpha) < 0.12,
    `Retrograde shadow edge ${retrogradeEdge} vs Bardeen ${maxAlpha}`,
  );
  assert.ok(
    Math.abs(centroidMeasured - centroidBardeen) < 0.1,
    `Shadow centroid ${centroidMeasured} vs Bardeen ${centroidBardeen}`,
  );

  const flatTestTop = -bisectCriticalImpact(camDist, -0.95, 0.312, a, 1.5, 5.5, 18);
  assert.ok(
    Math.abs(flatTestTop * 0.95 - progradeEdge) < 0.35,
    'Prograde edge should exhibit Bardeen D-shape flattening',
  );
});

test('Relativistic Doppler + gravitational g-factor and Planck blackbody chromaticity', () => {
  const a = 0.85;
  const camPos = [0, -30, 3];
  const { tetrad } = makeObserverAt(camPos, a);
  const rDisk = 8.0;

  const leftPos = [-rDisk, 0, 0];
  const rightPos = [rDisk, 0, 0];
  const uLeft = diskFourVelocity(leftPos, a);
  const uRight = diskFourVelocity(rightPos, a);

  const shootAt = (target) => {
    const dx = target[0] - camPos[0];
    const dy = target[1] - camPos[1];
    const dz = target[2] - camPos[2];
    const len = Math.hypot(dx, dy, dz);
    const dirW = [dx / len, dy / len, dz / len];
    const fwd = [-camPos[0] / Math.hypot(...camPos), -camPos[1] / Math.hypot(...camPos), -camPos[2] / Math.hypot(...camPos)];
    const rVec = [fwd[1], -fwd[0], 0];
    const rLen = Math.hypot(rVec[0], rVec[1], rVec[2]);
    const right = [rVec[0] / rLen, rVec[1] / rLen, rVec[2] / rLen];
    const up = [
      right[1] * fwd[2] - right[2] * fwd[1],
      right[2] * fwd[0] - right[0] * fwd[2],
      right[0] * fwd[1] - right[1] * fwd[0],
    ];
    const dirLocal = [
      dirW[0] * right[0] + dirW[1] * right[1] + dirW[2] * right[2],
      dirW[0] * up[0] + dirW[1] * up[1] + dirW[2] * up[2],
      dirW[0] * fwd[0] + dirW[1] * fwd[1] + dirW[2] * fwd[2],
    ];
    return traceGeodesic(camPos, dirLocal, tetrad, a, { maxSteps: 600, stepScale: 0.05 });
  };

  const approachRay = shootAt(leftPos);
  const recedeRay = shootAt(rightPos);
  assert.ok(approachRay.diskCrossings.length > 0, 'Approaching ray must cross disk');
  assert.ok(recedeRay.diskCrossings.length > 0, 'Receding ray must cross disk');

  const gApproach = approachRay.diskCrossings[0].g;
  const gRecede = recedeRay.diskCrossings[0].g;
  assert.ok(gApproach > 1.05, `Approaching disk side should be blueshifted (g=${gApproach})`);
  assert.ok(gRecede < 0.85, `Receding disk side should be redshifted (g=${gRecede})`);
  assert.ok(gApproach > gRecede * 1.4, `Approaching g (${gApproach}) must greatly exceed receding g (${gRecede})`);

  const baseT = 5500;
  const rgbApproach = planckBlackbodyLinearRGB(baseT * gApproach);
  const rgbRecede = planckBlackbodyLinearRGB(baseT * gRecede);
  const blueRedApproach = rgbApproach[2] / rgbApproach[0];
  const blueRedRecede = rgbRecede[2] / rgbRecede[0];
  assert.ok(
    blueRedApproach > blueRedRecede * 1.6,
    `Approaching chromaticity B/R (${blueRedApproach}) must be much bluer than receding (${blueRedRecede})`,
  );

  const gDirectLeft = computeRedshiftFactor(approachRay.diskCrossings[0].p, uLeft);
  const gDirectRight = computeRedshiftFactor(recedeRay.diskCrossings[0].p, uRight);
  assert.ok(gDirectLeft > gDirectRight);
});

test('Geodesic integrator preserves null condition and converges under step refinement', () => {
  const a = 0.9;
  const camDist = 35;
  const coarse = shootImpactParameter(camDist, 7.6, 1.5, a, { maxSteps: 800, stepScale: 0.08, escapeRadius: 50 });
  const fine = shootImpactParameter(camDist, 7.6, 1.5, a, { maxSteps: 1600, stepScale: 0.04, escapeRadius: 50 });
  const ultra = shootImpactParameter(camDist, 7.6, 1.5, a, { maxSteps: 3200, stepScale: 0.02, escapeRadius: 50 });

  assert.equal(coarse.status, 'escaped');
  assert.equal(fine.status, 'escaped');
  assert.equal(ultra.status, 'escaped');
  assert.ok(fine.maxNullDrift < 1e-4, `Null condition drift too large: ${fine.maxNullDrift}`);
  assert.ok(ultra.maxNullDrift < fine.maxNullDrift, 'Step refinement should reduce null drift');

  const diffCoarse = Math.hypot(
    coarse.finalP[1] - ultra.finalP[1],
    coarse.finalP[2] - ultra.finalP[2],
    coarse.finalP[3] - ultra.finalP[3],
  );
  const diffFine = Math.hypot(
    fine.finalP[1] - ultra.finalP[1],
    fine.finalP[2] - ultra.finalP[2],
    fine.finalP[3] - ultra.finalP[3],
  );
  assert.ok(diffFine < diffCoarse * 0.25, `RK4 convergence failed: coarse=${diffCoarse}, fine=${diffFine}`);

  const rCheck = kerrRadius(2.0, 3.0, 1.5, 0.95);
  const lhs = (4.0 + 9.0) / (rCheck * rCheck + 0.95 * 0.95) + 2.25 / (rCheck * rCheck);
  assert.ok(Math.abs(lhs - 1.0) < 1e-12, `Oblate spheroidal radius identity failed: ${lhs}`);

  const tel = computeTelemetry([0, 0, 10], 0.0, 0);
  assert.ok(Math.abs(tel.rOverRs - 5.0) < 1e-6);
  assert.ok(Math.abs(tel.timeDilation - Math.sqrt(1 - 2 / 10)) < 1e-5);
});

test('Plunging observer tetrad remains timelike and traces escaping overhead rays across horizon', () => {
  const a = 0.95;
  const rPlus = kerrHorizonRadius(a);
  const camOutside = sphericalToKerrSchild(rPlus + 0.12, Math.PI / 2 - 0.1, -Math.PI / 2, a);
  const uOutside = observerFourVelocity(camOutside, a, 1.0);
  const tetradOut = buildCameraTetrad(camOutside, [1, 0, 0], [0, 0, 1], [0, 1, 0], uOutside, a);

  const overheadOut = traceGeodesic(camOutside, [0, 0, -1], tetradOut, a, {
    maxSteps: 600,
    stepScale: 0.05,
    escapeRadius: 40,
  });
  assert.equal(overheadOut.status, 'escaped', 'Looking outward just outside horizon must escape');
  assert.ok(overheadOut.maxNullDrift < 1e-3, `Plunge null drift too high: ${overheadOut.maxNullDrift}`);

  const inwardOut = traceGeodesic(camOutside, [0, 0, 1], tetradOut, a, {
    maxSteps: 400,
    stepScale: 0.05,
    escapeRadius: 40,
  });
  assert.equal(inwardOut.status, 'captured', 'Looking inward just outside horizon must be captured');

  const camInside = sphericalToKerrSchild(rPlus * 0.88, Math.PI / 2 - 0.1, -Math.PI / 2, a);
  const uInside = observerFourVelocity(camInside, a, 1.0);
  const tetradIn = buildCameraTetrad(camInside, [1, 0, 0], [0, 0, 1], [0, 1, 0], uInside, a);
  const overheadIn = traceGeodesic(camInside, [0, 0, -1], tetradIn, a, {
    maxSteps: 600,
    stepScale: 0.05,
    escapeRadius: 40,
  });
  assert.equal(overheadIn.status, 'escaped', 'Ingoing horizon-crossing observer still sees escaping overhead sky');
});
