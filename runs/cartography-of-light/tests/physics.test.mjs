import test from 'node:test';
import assert from 'node:assert/strict';
import { star, nebula, lens, comet, atmosphere, prism, spectrum, constants } from '../src/physics/index.js';

const near = (a, b, tol, msg) => assert.ok(Math.abs(a - b) <= tol, `${msg ?? ''} got ${a}, want ${b} ± ${tol}`);
const RAD = Math.PI / 180;

test('stellar core: <r²> = N l² for isotropic scattering', () => {
  for (const [n, l] of [[25, 1], [100, 1], [400, 0.5]]) {
    const msd = star.meanSquareDisplacement(n, l, 12000, 11);
    near(msd / (n * l * l), 1, 0.03, `N=${n}`);
  }
});

test('stellar core: exponential free paths give <r²> = 2 N l²', () => {
  near(star.meanSquareDisplacement(200, 1, 12000, 5, true) / 400, 1, 0.04);
});

test('stellar core: log-log slope of <r²> against N is one', () => {
  const ns = [10, 40, 160, 640];
  const pts = ns.map((n) => [Math.log(n), Math.log(star.meanSquareDisplacement(n, 1, 8000, n))]);
  const mx = pts.reduce((s, p) => s + p[0], 0) / pts.length;
  const my = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  const slope = pts.reduce((s, p) => s + (p[0] - mx) * (p[1] - my), 0) / pts.reduce((s, p) => s + (p[0] - mx) ** 2, 0);
  near(slope, 1, 0.02);
});

test('stellar core: scatterings to escape follow from <r²> = N l²', () => {
  const l = 0.7;
  const n = star.scatteringCount(14, l);
  near(star.meanSquareDisplacement(Math.round(n), l, 8000, 3), 14 * 14, 0.04 * 14 * 14);
  near(star.diffusionTime(14, l), (n * l) / constants.C, 1e-18);
});

test('stellar core: optical depth is large inside and falls monotonically to zero at the surface', () => {
  let last = Infinity;
  for (let f = 0; f <= 1.0001; f += 0.05) {
    const tau = star.opticalDepthToSurface(f);
    assert.ok(tau <= last, `tau rose at ${f}`);
    last = tau;
  }
  assert.ok(star.opticalDepthToSurface(0.1) > 1e6);
  near(star.opticalDepthToSurface(1), 0, 1e-9);
});

test('photosphere: limb darkening is monotonic, and stronger in blue than in red', () => {
  let grey = 0;
  let rgb = [0, 0, 0];
  for (let mu = 0; mu <= 1.0001; mu += 0.02) {
    const e = star.eddingtonLimbDarkening(mu);
    const c = star.limbDarkeningRgb(mu);
    assert.ok(e >= grey);
    c.forEach((v, i) => assert.ok(v >= rgb[i]));
    assert.ok(c[0] >= c[2] - 1e-9);
    grey = e;
    rgb = c;
  }
  near(star.eddingtonLimbDarkening(0) / star.eddingtonLimbDarkening(1), 0.4, 1e-12);
  near(star.limbDarkeningRgb(1)[1], 1, 1e-12);
});

test('nebula: Henyey-Greenstein integrates to 4 pi and has mean cosine g', () => {
  for (const g of [-0.5, 0, 0.3, 0.6, 0.85]) {
    near(nebula.integrateOverSphere((mu) => nebula.henyeyGreenstein(mu, g)), 4 * Math.PI, 2e-3, `g=${g}`);
    near(nebula.meanCosine((mu) => nebula.henyeyGreenstein(mu, g)), g, 1e-3, `<cos> g=${g}`);
  }
});

test('nebula: CCM89 extinction falls monotonically with wavelength and is one at V', () => {
  near(nebula.extinctionRatio(549.45), 1, 5e-3);
  for (const rv of [2.6, 3.1, 5.5]) {
    let last = Infinity;
    for (let nm = 350; nm <= 1600; nm += 10) {
      const a = nebula.extinctionRatio(nm, rv);
      assert.ok(a < last, `extinction rose at ${nm} nm for Rv=${rv}`);
      last = a;
    }
  }
  assert.ok(nebula.transmittance(2, 656) > nebula.transmittance(2, 500));
});

test('nebula: E(B-V) recovered from the curve gives back Rv', () => {
  const ebv = nebula.extinctionRatio(440) - nebula.extinctionRatio(549.45);
  near(1 / ebv, 3.1, 0.12);
});

test('lens: alpha = 4GM/c²b gives 1.75 arcsec at the solar limb', () => {
  const alpha = lens.deflectionAngle(constants.M_SUN, constants.R_SUN);
  near((alpha / RAD) * 3600, 1.75, 0.005);
  near(alpha, 2 * lens.schwarzschildRadius(constants.M_SUN) / constants.R_SUN, 1e-12);
});

test('lens: numerically integrated null geodesics converge on 4GM/c²b', () => {
  for (const b of [2000, 500, 200]) {
    const exact = lens.integrateNullDeflection(b);
    const weak = 2 / b;
    const second = weak * (1 + (15 * Math.PI) / (32 * b));
    near(exact / second, 1, 8 / (b * b) + 2e-6, `b=${b} rs`);
    assert.ok(Math.abs(exact / weak - 1) > 1 / b, 'the second-order term is resolved');
  }
  assert.equal(lens.integrateNullDeflection(2.5), Infinity);
});

test('lens: the dark disc is the black-hole shadow, 1.3 times the square of the Einstein angle', () => {
  const M = 4e6 * constants.M_SUN;
  const D = 8000 * constants.PARSEC;
  const critical = (3 * Math.sqrt(3) / 2) * lens.schwarzschildRadius(M);
  near(lens.shadowAngle(M, D) / (critical / D), 1, 1e-12);
  near(lens.shadowAngle(M, D) / lens.einsteinRadius(M, D, 1e9 * D) ** 2, 1.299, 1e-3);
});

test('lens: Einstein radius solves the lens equation for a perfectly aligned source', () => {
  const M = 1e12 * constants.M_SUN;
  const DL = 1e9 * constants.PARSEC;
  const DS = 2e9 * constants.PARSEC;
  const te = lens.einsteinRadius(M, DL, DS);
  const alpha = lens.deflectionAngle(M, te * DL);
  near(((DS - DL) / DS) * alpha / te, 1, 1e-12);
  near((te / RAD) * 3600, 2.02, 0.03);
});

test('lens: two images straddle the ring with opposite parity and the right magnification', () => {
  const thetaE = 1;
  for (const beta of [0.1, 0.5, 1, 2]) {
    const [outer, inner] = lens.imagePositions(beta, thetaE);
    assert.ok(outer > thetaE && inner < 0 && Math.abs(inner) < thetaE);
    near(outer * -inner, thetaE * thetaE, 1e-12);
    const one = [{ x: 0, y: 0, thetaE }];
    near(lens.sourceFromImage([outer, 0], one)[0], beta, 1e-9);
    near(lens.sourceFromImage([inner, 0], one)[0], beta, 1e-9);
    assert.equal(lens.parity([outer, 0], one), 1);
    assert.equal(lens.parity([inner, 0], one), -1);
    const total = Math.abs(lens.signedMagnification(outer, thetaE)) + Math.abs(lens.signedMagnification(inner, thetaE));
    near(total, lens.totalMagnification(beta), 1e-9);
  }
});

test('lens: images near the ring stretch tangentially, not radially', () => {
  const t = 1.05;
  assert.ok(lens.tangentialStretch(t, 1) > 8);
  near(lens.radialStretch(t, 1), 0.52, 0.02);
  const j = lens.lensJacobian([t, 0], [{ x: 0, y: 0, thetaE: 1 }]);
  near(1 / j[1][1], lens.tangentialStretch(t, 1), 0.01);
  near(1 / j[0][0], lens.radialStretch(t, 1), 0.01);
});

test('comet: a beta = 0 grain stays with the nucleus', () => {
  const [x, y] = comet.grainPosition(0, 20 * 86400, comet.cometState(), 400);
  assert.ok(Math.hypot(x, y) < 1e3, `drifted ${Math.hypot(x, y)} m`);
});

test('comet: beta = 1 cancels gravity and the grain leaves in a straight line', () => {
  assert.equal(comet.netAcceleration(constants.AU, 1), 0);
  const c = comet.cometState();
  const age = 10 * 86400;
  const release = comet.propagate(c, constants.GM_SUN, -age, 400);
  const grain = comet.grainPosition(1, age, c, 400);
  const coast = [0, 1].map((k) => release[k] + release[k + 2] * age - c[k]);
  grain.forEach((v, k) => near(v, coast[k], 10));
  const bound = comet.grainPosition(0.9, age, c, 400);
  assert.ok(Math.hypot(bound[0] - grain[0], bound[1] - grain[1]) > 1e8);
});

test('comet: at a given distance down-tail, heavier grains lag further behind the ion tail', () => {
  let last = Infinity;
  for (const beta of [0.1, 0.2, 0.4, 0.8, 1.2]) {
    const sep = comet.tailSeparation(beta, 1e10) / RAD;
    assert.ok(sep > 2 && sep < 60, `beta ${beta} separation ${sep}`);
    assert.ok(sep < last - 0.5, `separation should shrink as beta grows, beta=${beta}: ${sep} after ${last}`);
    const p = comet.syndynePoint(beta, 1e10);
    assert.ok(p.x > 0 && p.y < 0, 'dust drifts anti-sunward and trails the motion');
    last = sep;
  }
  const ion = comet.ionTailDirection(0);
  assert.deepEqual([ion[0], Math.abs(ion[1])], [1, 0]);
});

test('comet: grains released together stay on one synchrone whatever their beta', () => {
  const lags = [0.2, 0.6, 1.2].map((b) => {
    const [x, y] = comet.grainPosition(b, 14 * 86400);
    return Math.atan2(-y, x) / RAD;
  });
  assert.ok(Math.max(...lags) - Math.min(...lags) < 1.5, `synchrone spread ${lags}`);
});

test('comet: the dust tail curves and the grain size relation inverts', () => {
  assert.ok(comet.tailCurvature(0.5) / RAD > 5);
  near(comet.grainFromBeta(comet.betaFromGrain(0.7)), 0.7, 1e-12);
});

test('comet: beta follows from sunlight against gravity on a sphere', () => {
  const luminosity = 3.828e26;
  for (const [radius, density] of [[0.2, 3], [1, 3], [5, 1]]) {
    const a = radius * 1e-6;
    const push = (luminosity / (4 * Math.PI * constants.AU ** 2 * constants.C)) * Math.PI * a * a;
    const pull = (4 / 3) * Math.PI * a ** 3 * density * 1000 * (constants.GM_SUN / constants.AU ** 2);
    near(comet.betaFromGrain(radius, density) / (push / pull), 1, 0.012, `a=${radius}`);
  }
});

test('atmosphere: Rayleigh scattering follows lambda^-4', () => {
  near(atmosphere.rayleighRatio(450, 650), 4.353, 0.001);
  near((atmosphere.airIndex(589.3) - 1) * 1e4, 2.77, 0.01);
  near(atmosphere.rayleighCrossSection(450) / atmosphere.rayleighCrossSection(650), 4.49, 0.02);
  near(atmosphere.rayleighCrossSection(550) * 1e31, 4.5, 0.12);
  const [r, , b] = atmosphere.ATMOSPHERE.rayleigh;
  near(b / r, (680 / 440) ** 4, 0.03);
});

test('atmosphere: phase functions integrate to 4 pi', () => {
  near(nebula.integrateOverSphere(atmosphere.rayleighPhase), 4 * Math.PI, 1e-5);
  near(nebula.integrateOverSphere((mu) => atmosphere.miePhase(mu)), 4 * Math.PI, 5e-3);
});

test('atmosphere: sunlight reddens monotonically as the airmass grows', () => {
  let last = 0;
  let lastX = 0;
  for (const el of [90, 60, 30, 18, 10, 5, 2, 1, 0]) {
    const red = atmosphere.redness(el);
    const x = atmosphere.airmass(el);
    assert.ok(red > last, `not redder at ${el}°`);
    assert.ok(x > lastX);
    last = red;
    lastX = x;
  }
  near(atmosphere.airmass(90), 1, 0.001);
  near(atmosphere.airmass(0), 38, 1);
});

const CATALOGUE = {
  'N-BK7': { C: 1.51432, d: 1.5168, F: 1.52238, V: 64.17 },
  'N-SF11': { C: 1.77596, d: 1.78472, F: 1.80651, V: 25.68 },
  'Fused Silica': { C: 1.45637, d: 1.45846, F: 1.46313, V: 67.8 },
};

test('prism: Sellmeier indices match published Fraunhofer values', () => {
  for (const [glass, ref] of Object.entries(CATALOGUE)) {
    for (const line of ['C', 'd', 'F']) {
      near(prism.sellmeier(glass, prism.FRAUNHOFER[line]), ref[line], 1.5e-5, `${glass} n_${line}`);
    }
    near(prism.abbeNumber(glass), ref.V, 0.1, `${glass} Abbe number`);
  }
  near(prism.sellmeier('Diamond', 589.3), 2.417, 0.002);
});

test('prism: refraction conserves n sin(theta) and the Fresnel terms conserve energy', () => {
  for (const deg of [0, 10, 35, 60, 80]) {
    const i = deg * RAD;
    const out = prism.refract([Math.sin(i), -Math.cos(i), 0], [0, 1, 0], 1 / 1.7847);
    near(Math.sin(i), 1.7847 * out[0], 1e-12);
    near(Math.hypot(...out), 1, 1e-12);
    const f = prism.fresnel(Math.cos(i), 1, 1.7847);
    const cosT = Math.sqrt(1 - (Math.sin(i) / 1.7847) ** 2);
    const power = (1.7847 * cosT) / Math.cos(i);
    const ts = (2 * Math.cos(i)) / (Math.cos(i) + 1.7847 * cosT);
    const tp = (2 * Math.cos(i)) / (1.7847 * Math.cos(i) + cosT);
    near(f.Ts, power * ts * ts, 1e-12);
    near(f.Tp, power * tp * tp, 1e-12);
    near(f.Rs + f.Ts, 1, 1e-12);
    near(f.Rp + f.Tp, 1, 1e-12);
  }
  near(prism.fresnel(1, 1, 1.5168).R, 0.04216, 1e-4);
  const brewster = Math.atan(1.5168);
  near(prism.fresnel(Math.cos(brewster), 1, 1.5168).Rp, 0, 1e-12);
});

test('two refractions carry each polarisation separately', () => {
  const planes = prism.prismPlanes({ apexDeg: 60, side: 5.6, height: 6.6, bevel: 0.15, yaw: 0 }).planes;
  const n = 1.8;
  const side = planes[1].n;
  const tilt = 60 * RAD;
  const across = [-side[2], 0, side[0]];
  const run = (sign) => [0, 1, 2].map((k) => -Math.cos(tilt) * side[k] + sign * Math.sin(tilt) * across[k]);
  const hits = [1, -1].map((s) => {
    const dir = run(s);
    const at = [0, 1, 2].map((k) => side[k] * planes[1].d - dir[k] * 20);
    return prism.tracePrism([at[0], 3, at[2]], dir, planes, n);
  }).filter((r) => r.transmitted && r.internalReflections === 0);
  assert.ok(hits.length > 0);
  for (const r of hits) {
    const seen = r.points.slice(1, -1).length;
    assert.equal(seen, 1);
    assert.ok(r.throughput >= r.unpolarisedThroughput - 1e-12);
    assert.ok(r.throughput < 1);
  }
});

test('prism: the traced ray reaches minimum deviation at the symmetric incidence', () => {
  const n = prism.sellmeier('N-BK7', 587.56);
  const apexDeg = 60;
  const dMin = prism.minimumDeviation(n, apexDeg);
  const iMin = (dMin + apexDeg * RAD) / 2;
  near(prism.deviation(n, apexDeg, iMin), dMin, 1e-12);
  for (const off of [-0.15, -0.05, 0.05, 0.15]) assert.ok(prism.deviation(n, apexDeg, iMin + off) > dMin);
  const geo = prism.prismPlanes({ apexDeg, side: 1, height: 1, bevel: 0.01 });
  const face = geo.planes[0];
  const inward = prism.scale(face.n, -1);
  const tangent = [-face.n[2], 0, face.n[0]];
  let best = null;
  for (const sign of [1, -1]) {
    const dir = prism.normalize(prism.add(prism.scale(inward, Math.cos(iMin)), prism.scale(tangent, sign * Math.sin(iMin))));
    const mid = [(geo.points[0][0] + geo.points[1][0]) / 2, 0.5, (geo.points[0][1] + geo.points[1][1]) / 2];
    const r = prism.tracePrism(prism.add(mid, prism.scale(dir, -2)), dir, geo.planes, n);
    if (r.transmitted && r.internalReflections === 0) best = Math.acos(prism.dot(r.dir, dir));
  }
  near(best, dMin, 1e-9);
});

test('prism: both faces together pass (Ts² + Tp²) / 2 at minimum deviation', () => {
  const n = 1.8;
  const dMin = prism.minimumDeviation(n, 60);
  const iMin = (dMin + 60 * RAD) / 2;
  const geo = prism.prismPlanes({ apexDeg: 60, side: 1, height: 1, bevel: 0.01 });
  const face = geo.planes[0];
  const mid = [(geo.points[0][0] + geo.points[1][0]) / 2, 0.5, (geo.points[0][1] + geo.points[1][1]) / 2];
  const r = [1, -1].map((sign) => {
    const dir = prism.add(prism.scale(face.n, -Math.cos(iMin)), prism.scale([-face.n[2], 0, face.n[0]], sign * Math.sin(iMin)));
    return prism.tracePrism(prism.add(mid, prism.scale(dir, -2)), dir, geo.planes, n);
  }).find((q) => q.transmitted && q.internalReflections === 0);
  const cosT = Math.sqrt(1 - (Math.sin(iMin) / n) ** 2);
  const Ts = 1 - ((Math.cos(iMin) - n * cosT) / (Math.cos(iMin) + n * cosT)) ** 2;
  const Tp = 1 - ((cosT - n * Math.cos(iMin)) / (cosT + n * Math.cos(iMin))) ** 2;
  near(r.throughput, (Ts * Ts + Tp * Tp) / 2, 1e-9);
  near(r.unpolarisedThroughput, ((Ts + Tp) / 2) ** 2, 1e-9);
  assert.ok(r.throughput > r.unpolarisedThroughput + 0.005, `${r.throughput} against ${r.unpolarisedThroughput}`);
});

test('prism: skew rays follow the effective index sqrt(n² - sin²e)/cos e and keep their elevation', () => {
  const n = 1.6;
  const e = 15 * RAD;
  const ne = prism.skewIndex(n, e);
  const dMin = prism.minimumDeviation(ne, 60);
  const iMin = (dMin + 60 * RAD) / 2;
  const geo = prism.prismPlanes({ side: 1, height: 10, bevel: 0.001 });
  const face = geo.planes[0];
  const mid = [(geo.points[0][0] + geo.points[1][0]) / 2, 8, (geo.points[0][1] + geo.points[1][1]) / 2];
  const results = [1, -1].map((sign) => {
    const flat = prism.add(prism.scale(face.n, -Math.cos(iMin)), prism.scale([-face.n[2], 0, face.n[0]], sign * Math.sin(iMin)));
    const dir = [flat[0] * Math.cos(e), -Math.sin(e), flat[2] * Math.cos(e)];
    return { dir, r: prism.tracePrism(prism.add(mid, prism.scale(dir, -2)), dir, geo.planes, n) };
  }).filter(({ r }) => r.transmitted && r.internalReflections === 0);
  assert.ok(results.length > 0);
  const { dir, r } = results[0];
  near(r.dir[1], dir[1], 1e-9);
  const a = Math.atan2(dir[2], dir[0]);
  const b = Math.atan2(r.dir[2], r.dir[0]);
  const turn = Math.abs(((b - a + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);
  near(turn, dMin, 1e-9);
});

test('prism: blue bends more than red in every glass, and flint spreads more than crown', () => {
  const spread = (glass) => prism.minimumDeviation(prism.sellmeier(glass, 400), 45) - prism.minimumDeviation(prism.sellmeier(glass, 700), 45);
  for (const g of Object.keys(prism.GLASS)) assert.ok(spread(g) > 0, g);
  assert.ok(spread('N-SF11') > 2.5 * spread('N-BK7'));
  assert.ok(Number.isNaN(prism.minimumDeviation(prism.sellmeier('Diamond', 589), 60)), 'a 60° diamond prism traps the ray');
});

test('colour: CIE 1931 integration of an equal-energy spectrum sits at x = y = 1/3', () => {
  const [x, y] = spectrum.chromaticity(spectrum.integrateSpectrum(() => 1));
  near(x, 1 / 3, 1e-3);
  near(y, 1 / 3, 1e-3);
  const total = spectrum.CIE_1931.reduce((s, v) => s + v[1] * 10, 0);
  near(total, 106.86, 0.1);
});

test('colour: blackbodies land on the Planckian locus and the 32 samples recombine to near-white', () => {
  const xy = (T) => spectrum.chromaticity(spectrum.integrateSpectrum((nm) => spectrum.planck(nm, T) / spectrum.planck(560, T)));
  const a = xy(2856);
  near(a[0], 0.4476, 0.002);
  near(a[1], 0.4074, 0.002);
  const s = xy(6500);
  near(s[0], 0.3135, 0.002);
  near(s[1], 0.3237, 0.002);
  const white = prism.whiteFromSamples(spectrum.spectralSamples(32));
  const flat = spectrum.xyzToLinearSrgb([1, 1, 1]);
  const scaled = (c) => c.map((v) => v / c[1]);
  scaled(white).forEach((v, k) => near(v, scaled(flat)[k], 0.02, `channel ${k}`));
});

test('colour: spectral hues run violet to red', () => {
  const [r0, g0, b0] = spectrum.wavelengthRgb(440);
  assert.ok(b0 > r0 && b0 > g0);
  const g = spectrum.wavelengthRgb(530);
  assert.ok(g[1] > g[0] && g[1] > g[2]);
  const r = spectrum.wavelengthRgb(650);
  assert.ok(r[0] > r[1] && r[0] > r[2]);
});
