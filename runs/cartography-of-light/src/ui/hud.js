import { PHASES, TRANSITIONS, DURATION, phaseIndexAt, segmentAt } from '../timeline.js';
import { LOG_SCALE, DEFAULTS, SUN_EL } from '../director.js';
import { telemetry, sup, length } from '../telemetry.js';
import { GLASS } from '../physics/prism.js';
import { Diagram } from './diagram.js';
import { clamp } from '../physics/constants.js';

const MARKER_ROW = 24;

const CONTROLS = {
  core: [['coreDensity', 'Plasma density', 0.4, 2.5, 0.01, (v) => `${v.toFixed(2)} ×`]],
  nebula: [
    ['scatteringG', 'Dust asymmetry g', -0.3, 0.9, 0.01, (v) => v.toFixed(2)],
    ['dustLoad', 'Dust load', 0, 2.2, 0.01, (v) => `${v.toFixed(2)} ×`],
    ['extinctionRv', 'Extinction law R_V', 2.1, 5.8, 0.05, (v) => v.toFixed(2)],
    ['hardness', 'Hardness of the ionising star', 0.5, 1.5, 0.01, (v) => `${v.toFixed(2)} ×`],
  ],
  lens: [
    ['lensMass', 'Lens mass', 0, 3, 0.01, (v) => `${v.toFixed(2)} ×`],
    ['lensShift', 'Lens alignment', -30, 30, 0.1, (v) => `${v.toFixed(1)}°`],
  ],
  comet: [
    ['dustBeta', 'Dust β', 0.05, 1.4, 0.01, (v) => v.toFixed(2)],
    ['windAngle', 'Solar-wind angle', -20, 20, 0.5, (v) => `${v.toFixed(1)}°`],
  ],
  air: [
    ['sunElevation', 'Sun elevation at landfall', -5, 45, 0.1, (v) => `${v.toFixed(1)}°`],
    ['turbidity', 'Aerosol load', 0, 6, 0.05, (v) => `${v.toFixed(2)} ×`],
  ],
  prism: [
    ['glass', 'Glass', Object.keys(GLASS)],
    ['incidence', 'Prism rotation', -30, 14, 0.1, (v) => `${v.toFixed(1)}°`],
    ['apex', 'Apex angle', 20, 72, 0.5, (v) => `${v.toFixed(1)}°`],
  ],
};

const el = (tag, cls, text) => {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
};

const scripts = (s) => s.replace(/_([A-Za-z]+|₊)/g, '<sub>$1</sub>').replace(/\^([−\d./ᐟ³²()λτ]+)/g, (_, x) => `<sup>${x}</sup>`);

export class Hud {
  constructor(app) {
    this.app = app;
    this.root = document.getElementById('hud');
    this.phase = '';
    this.at = 0;
    this.build();
  }

  build() {
    const left = el('section', 'reading');
    this.numeral = el('span', 'numeral');
    this.name = el('h1');
    const head = el('div', 'head');
    head.append(this.numeral, this.name);
    this.wave = el('div', 'wave');
    this.swatch = el('i');
    this.waveText = el('span');
    this.wave.append(this.swatch, this.waveText);
    this.equation = el('p', 'equation');
    this.rows = el('dl');
    this.note = el('p', 'note');
    left.append(head, this.wave, this.equation, this.rows, this.note);

    const right = el('section', 'bench');
    const canvas = el('canvas', 'diagram');
    canvas.setAttribute('role', 'img');
    this.diagram = new Diagram(canvas);
    this.canvas = canvas;
    this.controls = el('div', 'controls');
    this.reset = el('button', 'plain', 'Restore defaults');
    this.reset.addEventListener('click', () => { this.app.resetParams(); this.phase = ''; });
    right.append(canvas, this.controls, this.reset);

    const foot = el('footer');
    const bar = el('div', 'transport');
    this.play = el('button', 'play');
    this.play.addEventListener('click', () => this.app.toggle());
    this.clock = el('span', 'clock');
    this.scaleText = el('span', 'scale');
    this.sound = el('button', 'plain');
    this.sound.addEventListener('click', () => this.app.toggleSound());
    this.hint = el('span', 'hint');
    this.perf = el('span', 'perf');
    bar.append(this.play, this.clock, this.scaleText, this.hint, this.perf, this.sound);
    this.scrub = el('canvas', 'scrub');
    this.scrub.tabIndex = 0;
    this.scrub.setAttribute('role', 'slider');
    this.scrub.setAttribute('aria-label', 'Journey timeline and spatial scale');
    this.scrub.setAttribute('aria-valuemin', '0');
    this.scrub.setAttribute('aria-valuemax', String(DURATION));
    foot.append(bar, this.scrub);
    this.root.append(left, right, foot);

    const seek = (e) => {
      const r = this.scrub.getBoundingClientRect();
      this.app.seek(this.timeAt(e.clientX - r.left, r.width));
    };
    this.pad = 46;
    this.scrub.addEventListener('pointerdown', (e) => {
      const r = this.scrub.getBoundingClientRect();
      if (e.clientY - r.top <= r.height - MARKER_ROW) return;
      e.stopImmediatePropagation();
      this.app.seek(segmentAt(this.timeAt(e.clientX - r.left, r.width)).start + 0.01);
    });
    this.scrub.addEventListener('pointerdown', (e) => { this.scrub.setPointerCapture(e.pointerId); this.dragging = true; this.app.beginScrub(); seek(e); });
    this.scrub.addEventListener('pointermove', (e) => { this.hover = e.offsetX; this.scrub.style.cursor = e.offsetY > this.scrub.clientHeight - MARKER_ROW ? 'pointer' : ''; if (this.dragging) seek(e); });
    this.scrub.addEventListener('pointerleave', () => { this.hover = null; });
    const end = () => { if (this.dragging) { this.dragging = false; this.app.endScrub(); } };
    this.scrub.addEventListener('pointerup', end);
    this.scrub.addEventListener('pointercancel', end);
  }

  timeAt(x, width) {
    return clamp((x - this.pad) / (width - this.pad - 12), 0, 1) * DURATION;
  }

  mount(id) {
    this.controls.replaceChildren();
    this.inputs = {};
    for (const [key, label, a, b, step, show] of CONTROLS[id]) {
      const line = el('label', 'control');
      line.append(el('span', 'k', label.replace('_V', 'ᵥ')));
      if (Array.isArray(a)) {
        const group = el('div', 'choice');
        group.setAttribute('role', 'radiogroup');
        for (const name of a) {
          const btn = el('button', '', name);
          btn.dataset.param = key;
          btn.dataset.value = name;
          btn.setAttribute('role', 'radio');
          btn.addEventListener('click', (e) => { e.preventDefault(); this.app.setParam(key, name); });
          group.append(btn);
        }
        const wrap = el('div', 'control stack');
        wrap.append(line.firstChild, group);
        this.controls.append(wrap);
        this.inputs[key] = { group };
        continue;
      }
      const out = el('span', 'v');
      const input = el('input');
      Object.assign(input, { type: 'range', min: a, max: b, step });
      input.dataset.param = key;
      input.setAttribute('aria-label', label);
      input.addEventListener('input', () => this.app.setParam(key, Number(input.value)));
      line.append(out, input);
      this.controls.append(line);
      this.inputs[key] = { input, out, show, a, b };
    }
  }

  update(state, params, probe, force) {
    const now = performance.now();
    this.timeline(state);
    if (!force && now - this.at < 90) return;
    this.at = now;
    const data = telemetry(state, params, probe);
    this.data = data;
    const phase = PHASES[phaseIndexAt(state.t)];
    if (this.phase !== phase.id) {
      this.phase = phase.id;
      this.numeral.textContent = phase.numeral;
      this.name.textContent = phase.name;
      this.mount(phase.id);
      this.rows.replaceChildren();
      this.canvas.setAttribute('aria-label', `Ray diagram: ${phase.name}`);
    }
    this.equation.innerHTML = scripts(data.equation);
    this.waveText.textContent = `${data.nm < 1 ? data.nm.toFixed(3) : data.nm.toFixed(1)} nm, ${data.band}`;
    this.swatch.style.background = data.rgb ? `rgb(${data.rgb.map((v) => Math.round(255 * clamp(v / Math.max(...data.rgb), 0, 1) ** 0.45)).join(',')})` : 'transparent';
    if (this.rows.children.length !== data.rows.length * 2) {
      this.rows.replaceChildren(...data.rows.flatMap(() => [el('dt'), el('dd')]));
    }
    data.rows.forEach((r, i) => {
      const dt = this.rows.children[i * 2];
      const dd = this.rows.children[i * 2 + 1];
      const label = scripts(r.label);
      if (dt.dataset.s !== label) { dt.innerHTML = label; dt.dataset.s = label; }
      const value = r.unit ? `${r.value} ${r.unit}` : r.value;
      if (dd.textContent !== value) dd.textContent = value;
    });
    this.note.textContent = data.note;
    for (const [key, c] of Object.entries(this.inputs)) {
      if (c.group) for (const b of c.group.children) b.setAttribute('aria-checked', String(b.dataset.value === params[key]));
      else {
        if (document.activeElement !== c.input || Number(c.input.value) !== params[key]) c.input.value = params[key];
        const at = (v) => ((v - c.a) / (c.b - c.a)) * 100;
        const from = c.a < 0 ? at(0) : 0;
        const to = at(params[key]);
        c.input.style.setProperty('--a', `${Math.min(from, to)}%`);
        c.input.style.setProperty('--f', `${Math.max(from, to)}%`);
        c.out.textContent = c.show(params[key]);
      }
    }
    this.reset.hidden = CONTROLS[phase.id].every(([k]) => params[k] === DEFAULTS[k]);
    this.diagram.draw(phase.id, state, params, { tau: Number.isFinite(probe.tau) ? probe.tau.toFixed(2) : '' });
  }

  timeline(state) {
    const c = this.scrub;
    const r = c.getBoundingClientRect();
    const d = Math.min(2, devicePixelRatio || 1);
    const w = r.width;
    const h = r.height;
    if (c.width !== Math.round(w * d) || c.height !== Math.round(h * d)) { c.width = Math.round(w * d); c.height = Math.round(h * d); this.curve = null; }
    const g = c.getContext('2d');
    g.setTransform(d, 0, 0, d, 0, 0);
    g.clearRect(0, 0, w, h);
    const X = (t) => this.pad + (t / DURATION) * (w - this.pad - 12);
    const top = 12;
    const base = h - 22;
    const Y = (e) => base - ((e + 3) / 24) * (base - top);
    if (!this.curve) this.curve = Array.from({ length: 261 }, (_, i) => { const t = (i / 260) * DURATION; return [X(t), Y(LOG_SCALE(t))]; });
    g.font = '11px "IBM Plex Mono", monospace';
    g.textAlign = 'right';
    for (const e of [20, 10, 0]) {
      g.strokeStyle = 'rgba(244,236,220,0.14)';
      g.lineWidth = 1;
      g.beginPath(); g.moveTo(this.pad, Y(e)); g.lineTo(w - 12, Y(e)); g.stroke();
      g.fillStyle = 'rgba(244,236,220,0.66)';
      g.fillText(e === 0 ? '1 m' : `10${sup(e)}`, this.pad - 8, Y(e) + 4);
    }
    for (const q of TRANSITIONS) {
      g.fillStyle = 'rgba(244,236,220,0.07)';
      g.fillRect(X(q.start), top - 6, X(q.end) - X(q.start), base - top + 6);
    }
    const x = X(state.t);
    const trace = (limit) => { g.beginPath(); this.curve.forEach(([a, b], i) => { if (a <= limit) (i ? g.lineTo(a, b) : g.moveTo(a, b)); }); };
    trace(1e9);
    g.strokeStyle = 'rgba(244,236,220,0.42)';
    g.lineWidth = 1.2;
    g.stroke();
    trace(x);
    g.lineTo(x, Y(LOG_SCALE(state.t)));
    g.strokeStyle = '#efc074';
    g.lineWidth = 2;
    g.stroke();
    const active = phaseIndexAt(state.t);
    PHASES.forEach((p, i) => {
      const m = X((p.start + p.end) / 2);
      g.strokeStyle = 'rgba(244,236,220,0.35)';
      g.beginPath(); g.moveTo(X(p.start), base + 5); g.lineTo(X(p.start), base); g.lineTo(X(p.end), base); g.lineTo(X(p.end), base + 5); g.stroke();
      g.fillStyle = i === active ? '#efc074' : 'rgba(244,236,220,0.76)';
      g.textAlign = 'center';
      g.font = '12.5px "IBM Plex Sans Condensed", sans-serif';
      const short = ['Core', 'Nebula', 'Lens', 'Comet', 'Atmosphere', 'Prism'][i];
      g.fillText(w > 620 ? `${p.numeral}  ${short}` : p.numeral, m, h - 5);
    });
    TRANSITIONS.forEach((q, i) => {
      const m = X((q.start + q.end) / 2);
      g.fillStyle = segmentAt(state.t) === q ? '#efc074' : 'rgba(244,236,220,0.76)';
      if (w > 620) g.fillText(`T${i + 1}`, m, h - 5);
      g.beginPath(); g.moveTo(m, base - 3.5); g.lineTo(m + 3.5, base); g.lineTo(m, base + 3.5); g.lineTo(m - 3.5, base); g.fill();
    });
    if (this.hover != null && !this.dragging) {
      const t = this.timeAt(this.hover, w);
      g.strokeStyle = 'rgba(244,236,220,0.4)';
      g.beginPath(); g.moveTo(X(t), top - 6); g.lineTo(X(t), base); g.stroke();
      const name = `${segmentAt(t).name}, ${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
      g.textAlign = X(t) > w - 190 ? 'right' : 'left';
      g.font = '12.5px "IBM Plex Sans Condensed", sans-serif';
      g.fillStyle = '#fff6e2';
      g.fillText(name, X(t) + (g.textAlign === 'right' ? -7 : 7), top + 4);
    }
    const y = Y(LOG_SCALE(state.t));
    g.strokeStyle = 'rgba(239,192,116,0.7)';
    g.lineWidth = 1;
    g.beginPath(); g.moveTo(x, top - 6); g.lineTo(x, base); g.stroke();
    g.fillStyle = '#fff6e2';
    g.beginPath(); g.arc(x, y, 4, 0, 7); g.fill();
    c.setAttribute('aria-valuenow', state.t.toFixed(1));
    c.setAttribute('aria-valuetext', `${length(10 ** state.scale)}, ${PHASES[active].name}`);
    const mm = String(Math.floor(state.t / 60)).padStart(1, '0');
    this.clock.textContent = `${mm}:${(state.t % 60).toFixed(1).padStart(4, '0')}`;
    this.scaleText.innerHTML = `Scale 10<sup>${state.scale.toFixed(1).replace('-', '−')}</sup> m`;
  }

  status({ playing, sound, perf }) {
    this.play.textContent = playing ? 'Pause' : 'Play';
    this.sound.textContent = sound;
    const hint = playing ? 'Space: pause and take the camera.  1–6: phases.  Shift 1–5: transitions.  H: hide.' : 'Drag: look around.  Scroll: move.  Space: resume.  1–6: phases.  Shift 1–5: transitions.  H: hide.';
    if (this.hint.textContent !== hint) this.hint.textContent = hint;
    if (perf) this.perf.textContent = perf;
  }
}
