import { STAR, meanFreePathAt, opticalDepthToSurface, scatteringCount, quadraticLimbDarkening } from './physics/star.js';
import { henyeyGreenstein, extinctionRatio, extinctionMagnitudes, LINES } from './physics/nebula.js';
import { imagePositions, totalMagnification } from './physics/lens.js';
import { grainFromBeta, tailSeparation, netAcceleration } from './physics/comet.js';
import { airmass, opticalDepthToSpace, rayleighRatio, miePhase } from './physics/atmosphere.js';
import { sellmeier } from './physics/prism.js';
import { bandName, wavelengthRgb } from './physics/spectrum.js';
import { AU, LIGHT_YEAR, RAD, clamp, mix } from './physics/constants.js';
import { smooth } from './timeline.js';
import { SCATTER, dot } from './director.js';

const SUP = { '-': '⁻', 0: '⁰', 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶', 7: '⁷', 8: '⁸', 9: '⁹', '.': '·' };
export const sup = (n) => String(n).split('').map((c) => SUP[c] ?? c).join('');

export function sci(v, digits = 2) {
  if (!Number.isFinite(v)) return '∞';
  if (v === 0) return '0';
  const e = Math.floor(Math.log10(Math.abs(v)));
  if (e >= -2 && e < 4) return v.toFixed(Math.max(0, digits - e));
  return `${(v / 10 ** e).toFixed(digits)} × 10${sup(e)}`;
}

export function length(m) {
  if (m >= LIGHT_YEAR * 0.1) return `${sci(m / LIGHT_YEAR, 2)} ly`;
  if (m >= AU * 0.1) return `${sci(m / AU, 2)} au`;
  if (m >= 1e3) return `${sci(m / 1e3, 2)} km`;
  if (m >= 1) return `${sci(m, 2)} m`;
  if (m >= 1e-2) return `${(m * 100).toFixed(1)} cm`;
  if (m >= 1e-3) return `${(m * 1e3).toFixed(1)} mm`;
  return `${sci(m, 2)} m`;
}

export const radiusFraction = (t) => clamp(t / 10.6, 0, 1) ** 0.55;

export function photonWavelength(t) {
  if (t < 10.6) {
    const f = radiusFraction(t);
    const kelvin = 10 ** mix(Math.log10(2.1e7), Math.log10(11000), f ** 1.6);
    return { nm: 2.897771955e6 / kelvin, kelvin };
  }
  return { nm: mix(263.4, LINES.oIII, smooth(10.6, 18.5, t)), kelvin: 11000 };
}

const memo = new Map();
const once = (key, fn) => {
  if (!memo.has(key)) {
    if (memo.size > 400) memo.clear();
    memo.set(key, fn());
  }
  return memo.get(key);
};
const deg = (r) => r / RAD;
const r2 = (v, n = 2) => (Number.isFinite(v) ? v.toFixed(n) : '—');

export function telemetry(state, params, probe = {}) {
  const t = state.t;
  const id = ['core', 'nebula', 'lens', 'comet', 'air', 'prism'][state.phase];
  const { nm, kelvin } = photonWavelength(t);
  const out = { id, nm, band: bandName(nm), rgb: nm > 380 && nm < 740 ? wavelengthRgb(nm) : null, rows: [], equation: '', note: '' };
  const row = (label, value, unit = '') => out.rows.push({ label, value, unit });

  if (id === 'core') {
    const f = radiusFraction(t);
    const free = meanFreePathAt(f) / params.coreDensity;
    const seen = SCATTER.filter((s) => s.t <= t).length;
    if (t < 10.6) {
      out.equation = '⟨R²⟩ = N ℓ²';
      row('Mean free path ℓ', length(free));
      row('Optical depth to surface τ', sci(once(`tau${f.toFixed(3)}`, () => opticalDepthToSurface(f)) * params.coreDensity));
      row('Scatterings to escape N', sci(scatteringCount(STAR.radius, STAR.coreMeanFreePath / params.coreDensity)));
      row('Scatterings shown', String(seen));
      row('Radiation temperature', `${sci(kelvin)} K`);
    } else {
      const d = state.star?.d ?? 70;
      const mu = Math.sqrt(Math.max(0, 1 - Math.min(1, 60 / d) ** 2));
      out.equation = 'I(μ) = I₀ [1 − u₁(1−μ) − u₂(1−μ)²]';
      row('Mean free path ℓ', 'free flight');
      row('Limb darkening at μ = 0.3', r2(quadraticLimbDarkening(0.3), 2));
      row('Horizon angle cosine μ', r2(mu, 3));
      row('Photosphere', '11,000 K');
      row('Altitude', length(Math.max(0, d - 60) * 5.8e7));
    }
  } else if (id === 'nebula') {
    const tau = probe.tau ?? NaN;
    const toStar = state.nebula ? state.sky.source.dir : [0, 0, 1];
    const c = -dot(toStar, state.F);
    out.equation = 'I = I₀ e^−τ ,  p(θ) ∝ (1 − g²) / (1 + g² − 2g cos θ)^³ᐟ²';
    row('Sight-line optical depth τ', r2(tau));
    row('Extinction A', r2(extinctionMagnitudes(tau)), 'mag');
    row('Reddening A(486) / A(656)', r2(extinctionRatio(LINES.hBeta, params.extinctionRv) / extinctionRatio(LINES.hAlpha, params.extinctionRv)));
    row('Phase function p(θ)', r2(henyeyGreenstein(-c, params.scatteringG)));
    row('Asymmetry g', r2(params.scatteringG));
    row('Lines in view', 'Hα 656, [O III] 501', 'nm');
  } else if (id === 'lens') {
    const L = state.sky.lens;
    const beta = Math.acos(clamp(dot(L.dir, state.sky.source.dir), -1, 1));
    const u = beta / Math.max(L.thetaE, 1e-9);
    const [plus, minus] = imagePositions(beta, L.thetaE);
    out.equation = 'β = θ − θ_E² / θ ,  α̂ = 4GM / c²b';
    row('Einstein radius θ_E', `${r2(deg(L.thetaE))}°`);
    row('Source offset β', `${r2(deg(beta))}°`);
    row('Image positions θ₊, θ₋', `${r2(deg(plus), 1)}°, ${r2(deg(minus), 1)}°`);
    row('Total magnification μ', u < 0.004 ? '> 250' : r2(totalMagnification(u)));
    row('Deflection α̂ at the ring', `${r2(deg(L.length / (L.thetaE * L.dist)))}°`);
    row('Lens mass', `${r2(params.lensMass)} × reference`);
  } else if (id === 'comet') {
    const beta = params.dustBeta;
    out.equation = 'β = F_rad / F_grav = 0.57 Q / ρa';
    row('Radiation-pressure ratio β', r2(beta));
    row('Grain radius a', r2(grainFromBeta(beta)), 'µm');
    row('Net solar pull on grain', r2(netAcceleration(AU, beta) * 1e3), 'mm s⁻²');
    row('Dust to ion tail angle', `${r2(deg(once(`sep${beta}|${params.windAngle}`, () => tailSeparation(beta, 1e10, -params.windAngle * RAD))), 1)}°`);
    row('Solar-wind aberration', `${r2(params.windAngle, 1)}°`);
    row('Range to nucleus', length(10 ** state.scale));
  } else if (id === 'air') {
    const h = state.air?.h ?? 1;
    const el = state.air?.localSun ?? params.sunElevation;
    const key = `${h > 100 ? 100 : h.toFixed(1)}|${el.toFixed(1)}|${params.turbidity}`;
    const tau = once(key, () => (h >= 100 ? null : opticalDepthToSpace(h, el, 200, params.turbidity)));
    const ground = once(`g${el.toFixed(1)}|${params.turbidity}`, () => opticalDepthToSpace(0.01, Math.max(el, 0.05), 300, params.turbidity));
    const cs = dot(state.F, state.air?.sun ?? [0, 1, 0]);
    out.equation = 'σ_R ∝ λ⁻⁴ ,  I = I₀ e^−τ(λ)';
    row('Altitude', length(h * 1e3));
    row('Sun elevation below camera', `${r2(el, 1)}°`);
    row('Air mass at sea level', el > -0.5 ? r2(airmass(el), 1) : 'night side');
    row('τ to the Sun, 440 / 680 nm', tau ? (Number.isFinite(tau[0]) ? `${r2(tau[2])} / ${r2(tau[0])}` : 'eclipsed') : 'vacuum');
    row('Same at sea level', el > 0 ? `${r2(ground[2])} / ${r2(ground[0])}` : 'night side');
    row('Rayleigh ratio 440 : 680', r2(rayleighRatio(440, 680)));
    row('Mie phase toward Sun', r2(miePhase(cs)));
  } else {
    const b = state.room?.bench;
    out.equation = 'n₁ sin θ₁ = n₂ sin θ₂ ,  n² = 1 + Σ Bλ² / (λ² − C)';
    if (b) {
      row('Glass', b.glass);
      row('n at 440 / 588 / 656 nm', [440, 587.56, 656.27].map((w) => r2(sellmeier(b.glass, w), 4)).join(' / '));
      row('Incidence θ₁', `${r2(b.incidenceDeg, 1)}°`);
      if (b.transmitted) {
        row('Deviation δ', `${r2(b.deviationDeg, 1)}°`);
        row('Minimum deviation', `${r2(b.minimumDeviationDeg, 1)}°`);
        row('Dispersion Δθ, 380–740 nm', `${r2(b.dispersionDeg)}°`);
        row('Fresnel transmission', `${(b.throughput * 100).toFixed(0)} %`);
      } else {
        row('Critical angle', `${r2(deg(Math.asin(1 / b.nEff)), 1)}°`);
        row('Exit face', 'total internal reflection');
        out.note = 'No spectrum leaves this prism directly. Narrow the apex angle to let the light out.';
      }
    }
  }
  return out;
}
