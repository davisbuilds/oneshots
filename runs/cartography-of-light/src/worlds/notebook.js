import { NOTE, bench } from './bench.js';
import { wavelengthRgb } from '../physics/spectrum.js';
import { scaleProfile } from '../director.js';

const T = globalThis.THREE;
const PX = 72;
const W = Math.round(NOTE.halfW * 2 * PX);
const H = Math.round(NOTE.halfD * 2 * PX);

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function worldToPage(x, z) {
  const c = Math.cos(NOTE.yaw);
  const s = Math.sin(NOTE.yaw);
  const dx = x - NOTE.x;
  const dz = z - NOTE.z;
  const u = dx * c - dz * s;
  const v = dx * s + dz * c;
  return [(u + NOTE.halfW) * PX, (v + NOTE.halfD) * PX];
}

export function drawNotebook(sunAz, sunEl) {
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const g = canvas.getContext('2d');
  const r = rng(1704);
  const ink = 'rgba(38,33,46,';
  const sepia = 'rgba(104,58,34,';
  g.fillStyle = '#f1e8d6';
  g.fillRect(0, 0, W, H);
  g.lineCap = 'round';
  g.lineJoin = 'round';

  const wob = (amp) => (r() + r() + r() - 1.5) * amp;
  const stroke = (pts, width, style) => {
    g.strokeStyle = style;
    g.lineWidth = width;
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
  };
  const line = (x0, y0, x1, y1, width = 2, style = `${ink}0.82)`, jitter = 0.9) => {
    const n = Math.max(2, Math.round(Math.hypot(x1 - x0, y1 - y0) / 26));
    const pts = [];
    for (let i = 0; i <= n; i++) {
      const f = i / n;
      pts.push([x0 + (x1 - x0) * f + wob(jitter), y0 + (y1 - y0) * f + wob(jitter)]);
    }
    stroke(pts, width, style);
  };
  const circle = (x, y, rad, width = 2, style = `${ink}0.8)`, a0 = 0, a1 = Math.PI * 2, squash = 1) => {
    const n = Math.max(12, Math.round(rad * 0.9));
    const pts = [];
    const p = r() * 6;
    for (let i = 0; i <= n; i++) {
      const a = a0 + ((a1 - a0) * i) / n;
      const q = rad * (1 + 0.008 * Math.sin(a * 2 + p));
      pts.push([x + Math.cos(a) * q, y + Math.sin(a) * q * squash]);
    }
    stroke(pts, width, style);
  };
  const text = (s, x, y, size, { font = 'Instrument Serif', italic = true, style = `${ink}0.86)`, align = 'left', angle = 0 } = {}) => {
    g.save();
    g.translate(x, y);
    g.rotate(angle);
    g.font = `${italic ? 'italic ' : ''}${size}px "${font}", serif`;
    g.fillStyle = style;
    g.textAlign = align;
    g.fillText(s, 0, 0);
    g.restore();
  };

  const rich = (parts, x, y, style = `${ink}0.80)`) => {
    let at = x;
    for (const [s, size, dy = 0, pad = 0] of parts) {
      text(s, at + pad, y + dy, size, { style });
      g.font = `italic ${size}px "Instrument Serif", serif`;
      at += pad + g.measureText(s).width;
    }
    return at;
  };

  for (let i = 0; i < 2600; i++) {
    g.fillStyle = `rgba(120,92,52,${0.012 + 0.03 * r()})`;
    g.fillRect(r() * W, r() * H, 1 + r() * 3, 1 + r() * 2);
  }
  const mid = W / 2;
  for (let y = 150; y < H - 60; y += 46) {
    g.fillStyle = 'rgba(86,112,140,0.10)';
    g.fillRect(70, y, mid - 150, 1.4);
    g.fillRect(mid + 80, y, mid - 150, 1.4);
  }

  text('Itinerary of one photon', 92, 116, 62);
  line(94, 136, 560, 133, 1.8, `${sepia}0.7)`);

  const power = (exponent, x, y, size = 37) => {
    const f = (px) => { g.font = `italic ${px}px "Instrument Serif", serif`; };
    f(size);
    const lead = g.measureText('10').width;
    const unit = g.measureText('m').width;
    f(size * 0.66);
    const top = g.measureText(exponent).width;
    const from = x - (lead + top + 9 + unit) / 2;
    const style = `${sepia}0.95)`;
    text('10', from, y, size, { style });
    text(exponent, from + lead + 2, y - size * 0.36, size * 0.66, { style });
    text('m', from + lead + top + 9, y, size, { style });
  };
  const stops = [
    { x: 150, y: 382, name: 'core', scale: '−2' },
    { x: 372, y: 328, name: 'nebula', scale: '17' },
    { x: 610, y: 392, name: 'lens', scale: '20' },
    { x: 826, y: 324, name: 'comet', scale: '4' },
    { x: 640, y: 590, name: 'air', scale: '4' },
    { x: 330, y: 610, name: 'prism', scale: '−1' },
  ];
  const route = (a, b, bow) => {
    const pts = [];
    for (let i = 0; i <= 30; i++) {
      const f = i / 30;
      const nx = -(b[1] - a[1]);
      const ny = b[0] - a[0];
      const k = Math.sin(f * Math.PI) * bow;
      pts.push([a[0] + (b[0] - a[0]) * f + nx * k, a[1] + (b[1] - a[1]) * f + ny * k]);
    }
    for (let i = 0; i < 30; i += 2) stroke([pts[i], pts[i + 1]], 2.4, `${sepia}0.85)`);
  };
  route([196, 280], [318, 250], -0.10);
  route([428, 244], [556, 286], 0.10);
  route([666, 286], [778, 244], -0.12);

  circle(150, 290, 40, 2.4);
  circle(150, 290, 14, 1.6);
  for (let i = 0; i < 26; i++) {
    const a = (i / 26) * Math.PI * 2;
    const q = i % 2 ? 60 : 52;
    line(150 + Math.cos(a) * 45, 290 + Math.sin(a) * 45, 150 + Math.cos(a) * q, 290 + Math.sin(a) * q, 1.6, `${ink}0.6)`, 0.4);
  }
  let wx = 150;
  let wy = 290;
  for (let i = 0; i < 20; i++) {
    const a = r() * 6.28;
    const nx = 150 + Math.max(-30, Math.min(30, wx - 150 + Math.cos(a) * 17));
    const ny = 290 + Math.max(-30, Math.min(30, wy - 290 + Math.sin(a) * 17));
    line(wx, wy, nx, ny, 1.4, `${sepia}0.9)`, 0.2);
    wx = nx;
    wy = ny;
  }
  for (let k = 0; k < 8; k++) circle(372 + wob(56), 236 + wob(40), 12 + r() * 26, 1.3, `${ink}0.38)`, r() * 6, r() * 6 + 3.4);
  for (let k = 0; k < 40; k++) { g.fillStyle = `${ink}0.6)`; g.fillRect(372 + wob(110), 236 + wob(80), 2.2, 2.2); }
  circle(610, 300, 46, 3.2, `${ink}0.85)`);
  circle(610, 300, 50, 1.2, `${ink}0.5)`);
  circle(610, 300, 7, 2);
  line(552, 262, 610, 252, 1.4, `${sepia}0.8)`);
  line(610, 252, 668, 266, 1.4, `${sepia}0.8)`);
  circle(806, 248, 9, 3);
  for (let k = 0; k < 7; k++) line(816, 246 - k * 1.4, 902, 214 - k * 9, 1.3, `${ink}${0.62 - k * 0.05})`, 0.8);
  line(816, 250, 912, 268, 1.8, `${ink}0.75)`);
  line(816, 253, 910, 276, 1.0, `${ink}0.5)`);
  const { land, ray } = bench({ glass: 'N-SF11', incidence: 0, apex: 60, sunAz, sunEl, designEl: sunEl });
  const end = worldToPage(land[0], land[2]);
  const exit = ray.points[ray.points.length - 1];
  const from = worldToPage(exit[0], exit[2]);
  const slope = (end[1] - from[1]) / (end[0] - from[0]);
  const onRay = (x) => [x, end[1] + (x - end[0]) * slope];
  route([842, 392], [762, 516], 0.22);
  circle(640, 700, 190, 2.4, `${ink}0.8)`, Math.PI * 1.22, Math.PI * 1.78);
  circle(640, 700, 202, 1.1, `${ink}0.45)`, Math.PI * 1.21, Math.PI * 1.79);
  for (let k = 0; k < 9; k++) line(550 + k * 22, 538 + Math.abs(k - 4) * 5, 546 + k * 22, 550 + Math.abs(k - 4) * 5, 1.2, `${ink}0.4)`, 0.4);
  route([510, 524], [396, 520], -0.18);
  line(330, 476, 284, 556, 2.6);
  line(284, 556, 376, 556, 2.6);
  line(376, 556, 330, 476, 2.6);
  route([272, 548], onRay(104), 0.13);
  for (let x = 118; x < end[0] - 26; x += 28) stroke([onRay(x), onRay(x + 15)], 2.8, `${sepia}0.85)`);
  circle(end[0], end[1], 17, 2.2, `${ink}0.75)`);
  text('500.7 nm', end[0] - 34, end[1] - 172, 30, { align: 'right', style: `${sepia}0.9)` });
  line(end[0] - 60, end[1] - 160, end[0] - 12, end[1] - 24, 1.3, `${sepia}0.7)`);
  stops.forEach((q) => {
    text(q.name, q.x, q.y, 40, { align: 'center' });
    power(q.scale, q.x, q.y + 40);
  });

  const px = (i) => 676 + i * 290;
  const py = (e) => 1330 - ((e + 2) / 22.5) * 210;
  line(px(0), py(21), px(0), py(-2), 2);
  line(px(0), py(-2), px(1.03), py(-2), 2);
  power('20', 634, py(20) + 10, 28);
  power('−2', 634, py(-2) + 10, 28);
  stroke(scaleProfile().map((e, i) => [px(i / 260), py(e)]), 2.4, `${sepia}0.9)`);
  text('how far away the eye was', px(0.5), 1386, 32, { align: 'center' });

  rich([['θ', 50], ['2', 28, -18, 3], ['=  4GM', 50, 0, 14], ['/ c', 50, 0, 6], ['2', 28, -18, 3], ['·  D', 50, 0, 12], ['ls', 28, 13, 2], ['/ D', 50, 0, 8], ['l', 28, 13, 2], ['D', 50, 0, 6], ['s', 28, 13, 2]], 92, 1126);
  const after = rich([['σ  ∝  λ', 50], ['−4', 30, -20, 4]], 92, 1202);
  text('blue sky, red dusk', after + 34, 1202, 40, { style: `${sepia}0.8)` });
  rich([['β  =  F', 50], ['rad', 28, 13, 3], ['/ F', 50, 0, 10], ['grav', 28, 13, 3]], 92, 1278);

  const b = bench({ glass: 'N-SF11', incidence: 0, apex: 60, sunAz, sunEl, designEl: sunEl });
  const marks = [420, 450, 480, 510, 540, 580, 620, 680];
  for (const nm of marks) {
    const f = b.fan.reduce((best, q) => (Math.abs(q.nm - nm) < Math.abs(best.nm - nm) ? q : best));
    const at = (s) => worldToPage(f.e[0] + f.d[0] * s, f.e[1] + f.d[1] * s);
    const p0 = at(11);
    const p1 = at(40.2);
    line(p0[0], p0[1], p1[0], p1[1], 1.5, `${ink}0.40)`, 0.25);
    const label = at(41.4);
    const lift = { 420: -8, 450: -4, 480: -2, 510: 0, 540: 4, 580: 8, 620: 14, 680: 22 }[nm];
    if (label[0] < W - 40) text(String(nm), label[0] - 50, label[1] + lift - 6, 25, { style: `${ink}0.72)` });
    const c = wavelengthRgb(nm);
    g.fillStyle = `${ink}0.5)`;
    if (c) g.fillRect(p1[0] - 2, p1[1] - 6, 2, 12);
  }

  const X = mid + 96;
  text('Of the refrangibility of rays', X, 116, 56);
  line(X, 136, X + 610, 133, 1.8, `${sepia}0.7)`);
  const ax = X + 150;
  const ay = 206;
  line(ax, ay, ax - 104, ay + 180, 2.6);
  line(ax - 104, ay + 180, ax + 104, ay + 180, 2.6);
  line(ax + 104, ay + 180, ax, ay, 2.6);
  line(ax - 156, ay + 150, ax - 56, ay + 98, 2, `${sepia}0.9)`);
  line(ax - 56, ay + 98, ax + 56, ay + 98, 2, `${sepia}0.9)`);
  [0.30, 0.42, 0.54, 0.66].forEach((q) => line(ax + 56, ay + 98, ax + 176, ay + 98 + 120 * q, 1.5, `${sepia}0.8)`));
  circle(ax, ay, 34, 1.4, `${ink}0.7)`, Math.PI * 0.35, Math.PI * 0.65);
  text('A', ax - 9, ay + 66, 30);
  text('i', ax - 108, ay + 98, 30);
  text('δ', ax + 128, ay + 124, 30);
  text('n sin r = sin i', X + 372, 230, 44);
  text('n² − 1 = Σ  Bλ² / (λ² − C)', X + 372, 296, 44);
  text('violet turns most, red least', X + 372, 356, 34, { style: `${sepia}0.8)` });

  text('index of the dense flint, n(λ)', X, 1066, 44);
  const gx = X + 10;
  const gy = 1300;
  line(gx, gy, gx + 560, gy, 2.2);
  line(gx, gy, gx, gy - 190, 2.2);
  const curve = [];
  for (let i = 0; i <= 60; i++) {
    const nm = 380 + (i / 60) * 360;
    const f = b.fan.reduce((best, q) => (Math.abs(q.nm - nm) < Math.abs(best.nm - nm) ? q : best));
    curve.push([gx + 14 + (i / 60) * 530, gy - 10 - (f.n - 1.75) * 1500]);
  }
  stroke(curve.map(([x, y], i) => [x, i && i < 60 ? (curve[i - 1][1] + y + curve[i + 1][1]) / 3 : y]), 2.6, `${sepia}0.95)`);
  text('n', gx - 34, gy - 160, 36);
  text('λ', gx + 566, gy + 8, 36);
  [400, 500, 600, 700].forEach((nm) => {
    const x = gx + 14 + ((nm - 380) / 360) * 530;
    line(x, gy - 6, x, gy + 7, 1.6);
    text(String(nm), x, gy + 36, 26, { align: 'center' });
  });

  const shade = g.createLinearGradient(mid - 90, 0, mid + 90, 0);
  shade.addColorStop(0, 'rgba(80,58,34,0)');
  shade.addColorStop(0.5, 'rgba(60,42,26,0.55)');
  shade.addColorStop(1, 'rgba(80,58,34,0)');
  g.fillStyle = shade;
  g.fillRect(mid - 90, 0, 180, H);
  for (let i = 0; i < 9; i++) line(mid, 60 + i * 172, mid, 128 + i * 172, 3, 'rgba(226,214,188,0.9)', 0.3);

  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.NoColorSpace;
  texture.minFilter = T.LinearMipmapLinearFilter;
  texture.magFilter = T.LinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 8;
  texture.flipY = false;
  return { texture, canvas };
}
