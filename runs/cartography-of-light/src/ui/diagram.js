import { SCATTER } from '../director.js';
import { imagePositions } from '../physics/lens.js';
import { grainPosition } from '../physics/comet.js';
import { opticalDepthToSpace, ATMOSPHERE } from '../physics/atmosphere.js';
import { henyeyGreenstein } from '../physics/nebula.js';
import { wavelengthRgb } from '../physics/spectrum.js';
import { sellmeier } from '../physics/prism.js';
import { AU, RAD, clamp } from '../physics/constants.js';
import { radiusFraction } from '../telemetry.js';
import { dot } from '../director.js';

const INK = 'rgba(244,236,220,';
const GOLD = '#efc074';
const css = (rgb, gain = 1) => {
  const m = Math.max(...rgb, 1e-6);
  return `rgb(${rgb.map((v) => Math.round(255 * clamp((v / m) * gain, 0, 1) ** (1 / 2.2))).join(',')})`;
};

export class Diagram {
  constructor(canvas) {
    this.canvas = canvas;
    this.g = canvas.getContext('2d');
    this.cache = new Map();
  }

  once(key, fn) {
    if (!this.cache.has(key)) {
      if (this.cache.size > 80) this.cache.clear();
      this.cache.set(key, fn());
    }
    return this.cache.get(key);
  }

  size() {
    const r = this.canvas.getBoundingClientRect();
    const d = Math.min(2, devicePixelRatio || 1);
    const w = Math.max(10, Math.round(r.width * d));
    const h = Math.max(10, Math.round(r.height * d));
    if (this.canvas.width !== w || this.canvas.height !== h) { this.canvas.width = w; this.canvas.height = h; }
    this.g.setTransform(d, 0, 0, d, 0, 0);
    this.g.clearRect(0, 0, r.width, r.height);
    this.g.lineCap = 'round';
    this.g.lineJoin = 'round';
    this.g.font = '13px "IBM Plex Sans Condensed", sans-serif';
    return [r.width, r.height];
  }

  path(pts, style, width = 1, dash = null) {
    const g = this.g;
    g.strokeStyle = style;
    g.lineWidth = width;
    g.setLineDash(dash ?? []);
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
    g.setLineDash([]);
  }

  dot(x, y, r, style) {
    this.g.fillStyle = style;
    this.g.beginPath();
    this.g.arc(x, y, r, 0, 7);
    this.g.fill();
  }

  ring(x, y, r, style, width = 1) {
    this.g.strokeStyle = style;
    this.g.lineWidth = width;
    this.g.beginPath();
    this.g.arc(x, y, r, 0, 7);
    this.g.stroke();
  }

  label(s, x, y, align = 'left', style = `${INK}0.94)`) {
    this.g.fillStyle = style;
    this.g.textAlign = align;
    this.g.fillText(s, x, y);
  }

  draw(id, state, params, readout) {
    const [w, h] = this.size();
    this[id]?.(w, h, state, params, readout);
  }

  core(w, h, s) {
    const cx = w * 0.36;
    const cy = h * 0.52;
    const R = h * 0.43;
    const f = radiusFraction(s.t);
    for (let i = 1; i <= 5; i++) this.ring(cx, cy, (R * i) / 5, `${INK}${i === 5 ? 0.6 : 0.16})`);
    const pts = SCATTER.map(({ t, w: v }) => {
      const q = radiusFraction(t) * R;
      const a = Math.atan2(v[1], v[0]) * 0.55 + t * 0.12 - 0.9;
      return { t, x: cx + Math.cos(a) * q, y: cy + Math.sin(a) * q };
    }).filter((p) => p.t >= -0.2);
    const seen = pts.filter((p) => p.t <= s.t);
    const next = pts[seen.length];
    if (seen.length && next) {
      const l = seen[seen.length - 1];
      const k = clamp((s.t - l.t) / (next.t - l.t), 0, 1);
      seen.push({ x: l.x + (next.x - l.x) * k, y: l.y + (next.y - l.y) * k });
    }
    if (!next && pts.length) seen.push({ x: cx + R * 1.5, y: seen[seen.length - 1].y - 10 });
    this.path(seen.map((p) => [p.x, p.y]), GOLD, 1.3);
    seen.slice(0, -1).forEach((p) => this.dot(p.x, p.y, 1.8, GOLD));
    const l = seen[seen.length - 1];
    if (l) this.dot(l.x, l.y, 3, '#fff');
    const x0 = w * 0.70;
    this.label('Random walk', x0, 24);
    this.label(`r / R  ${f.toFixed(2)}`, x0, h - 40);
    this.label(f < 1 ? 'still scattering' : 'free flight', x0, h - 22, 'left', GOLD);
  }

  nebula(w, h, s, params, r) {
    const cx = w * 0.30;
    const cy = h * 0.54;
    const R = h * 0.34;
    const g = this.g;
    const grad = g.createRadialGradient(cx, cy, 2, cx, cy, R);
    grad.addColorStop(0, 'rgba(120,205,220,0.42)');
    grad.addColorStop(0.55 * clamp(params.hardness, 0.4, 1.5), 'rgba(110,190,200,0.22)');
    grad.addColorStop(1, 'rgba(240,96,82,0.34)');
    g.fillStyle = grad;
    g.beginPath();
    g.arc(cx, cy, R, 0, 7);
    g.fill();
    this.ring(cx, cy, R, 'rgba(240,120,100,0.8)', 1.2);
    this.dot(cx, cy, 2.6, '#fff');
    this.label('Strömgren sphere', 12, 18);
    const o = s.nebula?.cam ?? [0, 0, 1];
    const k = Math.min(1.45, Math.hypot(o[0], o[2])) / Math.max(1e-6, Math.hypot(o[0], o[2]));
    const ex = cx + o[0] * k * R;
    const ey = cy + o[2] * k * R;
    const L = Math.hypot(s.F[0], s.F[2]);
    this.path([[ex, ey], [ex + (s.F[0] / L) * R * 2.1, ey + (s.F[2] / L) * R * 2.1]], GOLD, 1.2, [3, 4]);
    this.dot(ex, ey, 3, GOLD);
    const px = w * 0.76;
    const py = h * 0.58;
    const lobe = [];
    let m = 0;
    for (let i = 0; i <= 120; i++) m = Math.max(m, henyeyGreenstein(Math.cos((i / 120) * Math.PI * 2), params.scatteringG));
    for (let i = 0; i <= 120; i++) {
      const a = (i / 120) * Math.PI * 2;
      const q = (henyeyGreenstein(Math.cos(a), params.scatteringG) / m) ** 0.5 * h * 0.30;
      lobe.push([px - 12 + Math.cos(a) * q, py + Math.sin(a) * q]);
    }
    this.path(lobe, 'rgba(150,190,255,0.95)', 1.3);
    this.path([[px - 62, py], [px - 16, py]], `${INK}0.6)`, 1);
    this.dot(px - 12, py, 2, '#fff');
    this.label('Dust scattering', w - 12, 18, 'right');
    if (r?.tau) this.label(`τ = ${r.tau}`, 12, h - 8, 'left', GOLD);
  }

  lens(w, h, s) {
    const L = s.sky.lens;
    const beta = Math.acos(clamp(dot(L.dir, s.sky.source.dir), -1, 1));
    const [p, m] = imagePositions(beta, L.thetaE);
    const ox = 22;
    const lx = w * 0.52;
    const sx = w - 26;
    const cy = h * 0.52;
    const k = Math.min(150, (h * 0.36) / Math.max(0.05, p));
    const sy = cy - beta * k * 1.9;
    this.path([[ox, cy], [sx, cy]], `${INK}0.28)`, 1, [2, 5]);
    for (const [th, a] of [[p, 1], [m, clamp(0.35 + L.thetaE / Math.max(beta, 0.01), 0.25, 1)]]) {
      const y = cy - th * k;
      if (Math.abs(y - cy) < 1) continue;
      this.g.globalAlpha = a;
      this.path([[sx, sy], [lx + 7, y - (y - sy) * (7 / (sx - lx))], [lx, y], [lx - 7, y + ((cy - y) * 7) / (lx - ox)], [ox, cy]], GOLD, 1.4);
      this.path([[lx, y], [sx, cy - th * k * ((sx - ox) / (lx - ox))]], `${INK}0.35)`, 1, [3, 4]);
      this.g.globalAlpha = 1;
    }
    const re = L.thetaE * k;
    this.path([[lx, cy - re], [lx, cy + re]], 'rgba(150,190,255,0.8)', 1.2);
    this.dot(lx, cy, 4.5, '#000');
    this.ring(lx, cy, 4.5, `${INK}0.9)`, 1.2);
    this.dot(sx, sy, 3, '#bcd3ff');
    this.dot(ox, cy, 3, '#fff');
    this.label('observer', 8, cy + 20);
    this.label('lens', lx, clamp(cy + re + 18, 24, h - 8), 'center');
    this.label('source', w - 8, clamp(sy + 20, 20, h - 8), 'right');
    const top = clamp(cy - re - 6, 14, h - 8);
    this.label('θ', lx - 14, top, 'left', 'rgba(170,200,255,0.95)');
    this.g.font = '9.5px "IBM Plex Sans Condensed", sans-serif';
    this.label('E', lx - 7, top + 3, 'left', 'rgba(170,200,255,0.95)');
    this.g.font = '13px "IBM Plex Sans Condensed", sans-serif';
  }

  comet(w, h, s, params) {
    const x0 = 46;
    const y0 = h * 0.60;
    const sun = [12, y0];
    this.dot(sun[0], sun[1], 4, '#ffe9b0');
    this.path([[18, y0], [40, y0]], '#ffe9b0', 1, [2, 4]);
    const scale = (w - x0 - 16) / 7.5e10;
    const tail = (beta) => this.once(`syn${beta.toFixed(3)}`, () => {
      const pts = [[0, 0]];
      for (let i = 1; i <= 26; i++) {
        const [x, y] = grainPosition(beta, 86400 * 60 * (i / 26) ** 1.2, undefined, 40);
        if (x < 0 || x > 1.1e11) break;
        pts.push([x, y]);
      }
      return pts;
    });
    const plot = (pts, style, width, dash) => this.path(pts.map(([x, y]) => [x0 + x * scale, y0 + y * scale]).filter(([x, y]) => x < w && y > 4 && y < h - 4), style, width, dash);
    for (const b of [0.1, 0.25, 0.6, 1.2]) plot(tail(b), 'rgba(239,192,116,0.30)', 1);
    plot(tail(params.dustBeta), GOLD, 2);
    const a = params.windAngle * RAD;
    this.path([[x0, y0], [w - 14, y0 + Math.tan(a) * (w - 14 - x0)]], 'rgba(110,200,255,0.95)', 1.6);
    this.dot(x0, y0, 3, '#fff');
    this.label('ions, anti-solar', w - 12, clamp(y0 + Math.tan(a) * (w - 14 - x0) + 16, 30, h - 6), 'right', 'rgba(140,210,255,0.95)');
    this.label(`dust, β = ${params.dustBeta.toFixed(2)}`, w - 12, 18, 'right', GOLD);
    this.label('Syndynes from orbital integration', 12, 18);
  }

  air(w, h, s, params) {
    const el = s.air?.localSun ?? params.sunElevation;
    const alt = Math.min(s.air?.h ?? 0, 100);
    const gx = 14;
    const base = h - 30;
    const top = 30;
    const width = w - 28;
    const spectrum = this.once(`${el.toFixed(1)}|${alt.toFixed(1)}|${params.turbidity}`, () => {
      const at = (hh) => (el < -1 ? null : opticalDepthToSpace(hh, Math.max(el, 0.02), 220, params.turbidity));
      const here = at(Math.max(0.01, alt));
      const sea = at(0.01);
      const curve = (tau) => tau && Array.from({ length: 73 }, (_, i) => {
        const nm = 380 + i * 5;
        const [r, g, b] = tau;
        const x = Math.log(nm);
        const [a0, a1, a2] = ATMOSPHERE.wavelengths.map(Math.log);
        const L = (x - a0) * (x - a1) / ((a2 - a0) * (a2 - a1)) * Math.log(b + 1e-9) + (x - a0) * (x - a2) / ((a1 - a0) * (a1 - a2)) * Math.log(g + 1e-9) + (x - a1) * (x - a2) / ((a0 - a1) * (a0 - a2)) * Math.log(r + 1e-9);
        return [nm, Math.exp(-Math.exp(L))];
      });
      return { here: curve(here), sea: curve(sea) };
    });
    const X = (nm) => gx + ((nm - 380) / 360) * width;
    const Y = (v) => base - v * (base - top);
    if (spectrum.here) {
      const g = this.g;
      spectrum.here.forEach(([nm, v], i) => {
        if (!i) return;
        const c = wavelengthRgb(nm);
        const m = Math.max(...c, 0.16);
        g.fillStyle = `rgba(${c.map((q) => Math.round(255 * clamp(q / m, 0, 1) ** 0.45)).join(',')},0.55)`;
        g.fillRect(X(nm - 5), Y(v), width / 72 + 0.6, base - Y(v));
      });
      this.path(spectrum.here.map(([nm, v]) => [X(nm), Y(v)]), '#fff', 1.4);
      this.path(spectrum.sea.map(([nm, v]) => [X(nm), Y(v)]), GOLD, 1.2, [4, 4]);
    } else this.label('The Sun is below the horizon under the camera', w / 2, h / 2, 'center', GOLD);
    this.path([[gx, base], [w - gx, base]], `${INK}0.5)`, 1);
    [400, 500, 600, 700].forEach((nm) => this.label(String(nm), X(nm), base + 15, 'center'));
    this.label('nm', w - 12, base + 15, 'right');
    this.label('Sunlight after the air', 12, 18);
    this.label('here', w - 70, 18, 'right', '#fff');
    this.label('sea level', w - 12, 18, 'right', GOLD);
  }

  prism(w, h, s) {
    const b = s.room?.bench;
    if (!b) return;
    const cx = w * 0.36;
    const cy = h * 0.52;
    const k = h / 13;
    const P = (x, z) => [cx + x * k, cy + z * k];
    const pts = b.prism.points.map(([x, z]) => P(x, z));
    const first = b.ray.points[1];
    const from = [first[0] - b.flat[0] * 9, first[2] - b.flat[1] * 9];
    this.path([P(from[0], from[1]), P(first[0], first[2])], '#fff', 2);
    b.fan.forEach((f, i) => {
      if (!f.lit) return;
      const c = css(f.rgb.map((v) => Math.max(v, 0)));
      this.g.globalAlpha = 0.8;
      this.path([P(first[0], first[2]), P(f.e[0], f.e[1]), P(f.e[0] + f.d[0] * 16, f.e[1] + f.d[1] * 16)], c, 1.3);
      this.g.globalAlpha = 1;
    });
    if (!b.transmitted) this.path(b.ray.points.slice(1).map((p) => P(p[0], p[2])), GOLD, 1.6);
    this.g.fillStyle = 'rgba(190,220,255,0.10)';
    this.g.beginPath();
    pts.forEach(([x, y], i) => (i ? this.g.lineTo(x, y) : this.g.moveTo(x, y)));
    this.g.closePath();
    this.g.fill();
    this.path([...pts, pts[0]], `${INK}0.85)`, 1.3);
    const n = b.prism.planes[b.ray.planesHit?.[0] ?? 0].n;
    this.path([P(first[0] + n[0] * 3, first[2] + n[2] * 3), P(first[0] - n[0] * 1.8, first[2] - n[2] * 1.8)], `${INK}0.4)`, 1, [2, 4]);
    this.label('Plan view, traced rays', 12, h - 10);
    this.label(`${b.glass}, apex ${b.apex}°`, w - 12, 18, 'right');
    this.label(b.transmitted ? `δ ${b.deviationDeg.toFixed(1)}°   Δθ ${b.dispersionDeg.toFixed(1)}°` : 'totally reflected inside', w - 12, h - 10, 'right', GOLD);
  }
}
