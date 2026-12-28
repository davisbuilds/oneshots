import { Player } from '../audio/player.js';
import { gasPeak } from '../engine/disk.js';
import { RayFan } from '../engine/rays.js';
import { azimuthOffset, captureEdge, cauchyRadius, horizonRadius, orbitalSpeed, photonOrbitRadius, zamo } from '../physics/kerr.js';
import { observerFrame, observerRates } from '../physics/observer.js';
import { BASE_SHOT } from '../film/shot.js';
import { CHAPTERS, CUES, DURATION, SHUTTER, SIM_RATE, filmShot } from '../film/timeline.js';
import { describe, farTime } from './words.js';

const FILM_ASPECT = 1920 / 804;
const TAU = 2 * Math.PI;
const clamp = (x, lo, hi) => Math.min(hi, Math.max(lo, x));
const ease = (x) => x * x * x * (x * (6 * x - 15) + 10);
const $ = (id) => document.getElementById(id);

/** Per-frame work at each setting; the cap limits internal resolution relative to the window. */
export const QUALITY = {
  low: { cap: 0.5, samples: 1, step: 1.5, maxSteps: 90, diskSampling: 0.55, ring: 2, plasma: [512, 160] },
  medium: { cap: 0.75, samples: 1, step: 1.2, maxSteps: 120, diskSampling: 0.75, ring: 2, plasma: [768, 256] },
  high: { cap: 1, samples: 1, step: 1, maxSteps: 170, diskSampling: 1, ring: 3, plasma: [1024, 320] },
  ultra: { cap: 1, samples: 3, step: 0.8, maxSteps: 220, diskSampling: 1, ring: 6, plasma: [1536, 448] },
};
const SCALES = [1, 0.86, 0.74, 0.63, 0.54, 0.46, 0.38, 0.31, 0.25, 0.2];
const TARGET_METER = 0.15;
/** Film second whose framing opens the page. */
const HERO_TIME = 16;
/** From here on the film floods to white, so a camera taken over later starts from the last clear view. */
const LAST_CLEAR = CUES.horizon - 5;

const PRESETS = {
  deep: { temperature: 1760, r: 82, theta: 1.47, yaw: 0, pitch: 0, roll: 0, fov: 38 },
  plane: { temperature: 1000, r: 12.2, theta: 1.485, yaw: -0.08, pitch: -0.12, roll: -0.1, fov: 58 },
  polar: { temperature: 1320, r: 25, theta: 0.13, yaw: 0, pitch: 0, roll: 0.2, fov: 42 },
  skim: { temperature: 1200, theta: 1.2, yaw: -1.12, pitch: 0.1, roll: 0.16, fov: 78 },
  plunge: { temperature: 1200, r: 7, theta: 0.62, yaw: 0, pitch: 0, roll: 0, fov: 74 },
};

/** Where a line to each landmark label ends, in pixels from the landmark. */
const NOTE_OFFSETS = [[-30, -150], [-150, -92], [110, -128], [170, -70]];

/** A label under a panel tries shorter lines, and is left out if none of them clears it. */
const NOTE_REACHES = [1, 0.85, 0.7, 0.55, 0.4];

const CAMERA_KEYS = ['theta', 'azimuth', 'yaw', 'pitch', 'roll', 'fov', 'hover', 'spin', 'time', 'diskTemperature', 'diskTurbulence', 'diskGain', 'diskOuter', 'diskOpacity', 'skyGain', 'starGain', 'bloom', 'veil', 'streak'];

export class Observatory {
  constructor(engine, foreground) {
    this.engine = engine;
    this.player = new Player();
    this.rays = new RayFan(foreground);
    foreground.add(this.rays);
    this.mode = 'boot';
    this.film = { t: 0, playing: false };
    this.free = null;
    this.motion = 'hover';
    this.flow = true;
    this.blend = null;
    this.travel = null;
    this.velocity = { azimuth: 0, theta: 0, zoom: 0, yaw: 0, pitch: 0 };
    this.quality = 'auto';
    this.scaleIndex = 3;
    this.pace = { mean: 16, since: 0, stalls: 0, blockedUntil: 0 };
    this.still = { key: '', count: 0 };
    this.frame = 0;
    this.rayMix = 0;
    this.rayClock = 0;
    this.heroClock = 0;
    this.telemetry = {};
    this.lastInput = 0;
    this.manualScale = null;
    this.open = { film: false, explore: true };
    this.folded = new Set();
    this.latest = null;
    this.view = null;
    this.moved = false;
    this.bind();
    this.resize();
  }

  setMode(mode) {
    this.mode = mode;
    document.body.dataset.mode = mode;
    document.body.classList.toggle('playing', this.film.playing);
    this.showTools();
    $('play').setAttribute('aria-label', this.film.playing ? 'Pause film' : 'Play film');
    this.refreshControls();
  }

  resize() {
    this.w = Math.max(2, window.innerWidth);
    this.h = Math.max(2, window.innerHeight);
    this.density = Math.min(window.devicePixelRatio || 1, 2);
    const band = Math.min(1, this.w / FILM_ASPECT / this.h);
    this.bandClosed = band;
    document.documentElement.style.setProperty('--letterbox', `${Math.round(((1 - band) * this.h) / 2)}px`);
    this.still.key = '';
    this.fitPanel();
  }

  /** Field of view for this window that keeps the film's framing inside the 2.39:1 band. */
  windowFov(fov, exact) {
    const stretch = 1 / Math.min(1, this.w / FILM_ASPECT / this.h);
    const factor = exact ? stretch : Math.min(stretch, 1.7);
    return (Math.atan(Math.tan((fov * Math.PI) / 360) * factor) * 360) / Math.PI;
  }

  heroShot() {
    const base = filmShot(HERO_TIME);
    const s = this.heroClock;
    return { ...base, time: base.time + s * SIM_RATE, phi: base.phi + 0.04 * Math.sin(s * 0.09), theta: base.theta - 0.012 * (1 - Math.cos(s * 0.13)), yaw: -0.16, fade: Math.min(1, s / 1.2) };
  }

  freeFrom(shot) {
    const inside = shot.r <= horizonRadius(shot.spin);
    return {
      ...shot,
      azimuth: shot.azimuth ?? shot.phi + (inside ? 0 : azimuthOffset(shot.spin, shot.r)),
      beta: [0, 0, 0],
      titleAlpha: 0,
      cardAlpha: 0,
      fade: 1,
      moon: 1,
      grain: 0.008,
      readoutAlpha: 0,
      diskFront: 0,
      moonLight: BASE_SHOT.moonLight,
      bloom: Math.min(shot.bloom, 1),
      veil: Math.min(shot.veil, 1),
      streak: Math.min(shot.streak, 0.05),
    };
  }

  current() {
    if (this.mode === 'film') return filmShot(this.film.t);
    if (this.mode === 'hero' || this.mode === 'boot') return this.heroShot();
    return this.free;
  }

  playFilm(from = this.film.t) {
    this.player.unlock();
    if (this.mode === 'hero') {
      document.body.classList.add('dark');
      setTimeout(() => {
        document.body.classList.remove('dark');
        this.startFilm(0);
      }, 460);
      return;
    }
    if (this.mode === 'explore') {
      if (from >= DURATION - 0.05 || from > CUES.black) from = 0;
      this.blend = { from: { ...this.free }, start: performance.now(), seconds: 1.5 };
    } else if (from >= DURATION - 0.05) {
      from = 0;
    }
    this.startFilm(from);
  }

  startFilm(t) {
    this.travel = null;
    this.setRays(false);
    this.film = { t, playing: true };
    this.wall = { at: performance.now(), t };
    this.setMode('film');
    this.lastInput = performance.now();
    if (this.player.samples) this.player.play(t);
    else this.player.prepare().then(() => this.film.playing && this.player.play(this.film.t));
  }

  pauseFilm() {
    this.film.playing = false;
    this.player.stop(0.35);
  }

  /** Hands the camera over exactly where the film left it. The film time stays, so Play picks up from here. */
  takeOver({ flow = false } = {}) {
    if (this.mode === 'explore') return;
    const shot = this.current();
    const fromFilm = this.mode === 'film';
    this.pauseFilm();
    this.free = this.freeFrom(shot);
    if (fromFilm && this.film.t > LAST_CLEAR) this.free = this.freeFrom(filmShot(LAST_CLEAR));
    this.flow = flow;
    this.motion = 'hover';
    this.blend = null;
    this.exposure = { hold: null };
    this.view = null;
    this.setMode('explore');
    if (fromFilm) this.toast('The camera is yours. Space resumes the film.');
  }

  seek(t) {
    const target = clamp(t, 0, DURATION);
    const playing = this.film.playing;
    this.film.t = target;
    this.wall = { at: performance.now(), t: target };
    if (this.mode !== 'film') {
      this.blend = null;
      this.setRays(false);
      this.setMode('film');
    }
    if (playing) this.player.play(target);
    this.lastInput = performance.now();
    this.refreshControls();
  }

  preset(name) {
    if (this.mode !== 'explore') this.takeOver({ flow: true });
    const { temperature, ...p } = PRESETS[name];
    const a = this.free.spin;
    if (!this.ownTemperature) p.diskTemperature = temperature * (1 - 0.55 * a ** 6);
    p.diskOpacity = (p.r ?? 0) < 20 ? 40 : 16;
    p.diskGain = BASE_SHOT.diskGain;
    p.diskDim = 1;
    const goal = { ...p, r: p.r ?? Math.max(3.05, photonOrbitRadius(a, true) * 1.03) };
    this.motion = 'hover';
    this.flow = true;
    this.travel = { from: { ...this.free }, goal, start: performance.now(), seconds: 3.2, then: name === 'plunge' ? () => this.setMotion('fall') : null };
    this.view = name;
    this.refreshControls();
  }

  setMotion(motion) {
    if (this.mode !== 'explore') this.takeOver({ flow: true });
    this.motion = motion;
    this.flow = true;
    this.travel = null;
    this.refreshControls();
  }

  setRays(on) {
    if (on && this.mode !== 'explore') this.takeOver({ flow: true });
    if (on && !this.rays.visible) {
      this.rays.configure({ azimuth: this.free.azimuth - 1.25 });
      if (!this.ownAim) this.rays.configure({ centre: -captureEdge(this.free.spin, false) });
      this.rayClock = 0;
      const goal = { r: 36, theta: 0.92, yaw: 0, pitch: 0, roll: 0, fov: 40 };
      this.motion = 'hover';
      this.view = null;
      this.latest = 'light';
      this.folded.delete('light');
      this.travel = { from: { ...this.free }, goal, start: performance.now(), seconds: 2.4 };
    }
    this.rayTarget = on ? 1 : 0;
    if (on) this.rays.visible = true;
    $('rays').setAttribute('aria-pressed', String(Boolean(on)));
    $('rays').textContent = on ? 'Hide light rays' : 'Show light rays';
    $('ray-tools').classList.toggle('on', Boolean(on));
    this.fitPanel();
  }

  toast(text) {
    const node = $('toast');
    node.textContent = text;
    node.classList.add('on');
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => node.classList.remove('on'), 3600);
  }

  bind() {
    const view = $('view');
    const pointers = new Map();
    let pinch = 0;
    const touch = () => {
      this.lastInput = performance.now();
      document.body.classList.remove('idle');
    };
    window.addEventListener('pointermove', touch);
    window.addEventListener('resize', () => this.resize());
    view.addEventListener('pointerdown', (e) => {
      if (this.mode === 'boot') return;
      view.setPointerCapture(e.pointerId);
      pointers.set(e.pointerId, [e.clientX, e.clientY]);
      this.dragStart = [e.clientX, e.clientY];
    });
    view.addEventListener('pointermove', (e) => {
      const last = pointers.get(e.pointerId);
      if (!last) return;
      const dx = e.clientX - last[0];
      const dy = e.clientY - last[1];
      if (this.mode !== 'explore') {
        if (Math.hypot(e.clientX - this.dragStart[0], e.clientY - this.dragStart[1]) < 4) return;
        this.takeOver({ flow: this.mode === 'hero' });
      }
      pointers.set(e.pointerId, [e.clientX, e.clientY]);
      this.travel = null;
      this.steered();
      if (pointers.size === 2) {
        const [p, q] = [...pointers.values()];
        const span = Math.hypot(p[0] - q[0], p[1] - q[1]);
        if (pinch) this.velocity.zoom -= Math.log(span / pinch) * 6;
        pinch = span;
        return;
      }
      const look = e.shiftKey || (e.buttons & 2) !== 0;
      const gain = this.windowFov(this.free.fov) / 42 / this.h;
      if (look) {
        this.velocity.yaw -= dx * gain * 9;
        this.velocity.pitch += dy * gain * 9;
      } else {
        this.velocity.azimuth -= dx * gain * 26;
        this.velocity.theta -= dy * gain * 20;
      }
    });
    const release = (e) => {
      pointers.delete(e.pointerId);
      pinch = 0;
    };
    view.addEventListener('pointerup', release);
    view.addEventListener('pointercancel', release);
    view.addEventListener('contextmenu', (e) => e.preventDefault());
    view.addEventListener('dblclick', () => {
      if (this.mode === 'explore') this.travel = { from: { ...this.free }, goal: { yaw: 0, pitch: 0, roll: 0 }, start: performance.now(), seconds: 0.9 };
    });
    view.addEventListener('wheel', (e) => {
      e.preventDefault();
      if (this.mode === 'boot') return;
      if (this.mode !== 'explore') this.takeOver({ flow: this.mode === 'hero' });
      this.travel = null;
      this.steered();
      this.velocity.zoom += clamp(e.deltaY * (e.deltaMode === 1 ? 30 : 1), -240, 240) * 0.0042;
    }, { passive: false });

    $('play-film').onclick = () => this.playFilm(0);
    $('explore').onclick = () => {
      this.player.unlock();
      this.takeOver({ flow: true });
    };
    $('home').onclick = () => this.goHome();
    $('play').onclick = () => this.toggle();
    $('mute').onclick = () => this.mute(!this.player.muted);
    $('hide').onclick = () => this.bare(true);
    $('tools').onclick = () => this.tools(document.body.classList.contains('closed'));
    document.querySelectorAll('[data-fold] legend').forEach((legend) => {
      const { id } = legend.parentElement;
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = legend.textContent;
      b.onclick = () => this.fold(id, !legend.parentElement.classList.contains('folded'));
      legend.replaceChildren(b);
    });
    $('rays').onclick = () => this.setRays(!this.rayTarget);
    $('ray-fire').onclick = () => (this.rayClock = 0);
    document.querySelectorAll('[data-preset]').forEach((b) => (b.onclick = () => this.preset(b.dataset.preset)));
    document.querySelectorAll('[data-motion]').forEach((b) => (b.onclick = () => this.setMotion(b.dataset.motion)));
    $('quality').onchange = (e) => this.setQuality(e.target.value);

    const free = (id, apply) =>
      $(id).addEventListener('input', (e) => {
        if (this.mode !== 'explore') this.takeOver({ flow: true });
        this.travel = null;
        apply(Number(e.target.value));
        this.refreshControls();
      });
    free('spin', (v) => (this.free.spin = v));
    free('inclination', (v) => {
      this.view = null;
      this.free.theta = this.free.theta > Math.PI / 2 ? Math.PI - (v * Math.PI) / 180 : (v * Math.PI) / 180;
    });
    free('temperature', (v) => {
      this.free.diskTemperature = v;
      this.ownTemperature = true;
      if (this.free.diskGain < BASE_SHOT.diskGain) {
        this.free.diskGain = BASE_SHOT.diskGain;
        this.free.diskDim = 1;
      }
    });
    free('turbulence', (v) => {
      this.free.diskTurbulence = v;
      if (this.free.diskGain < BASE_SHOT.diskGain) {
        this.free.diskGain = BASE_SHOT.diskGain;
        this.free.diskDim = 1;
      }
    });
    const aim = () => {
      this.ownAim = true;
      this.rays.configure({ centre: Number($('ray-aim').value), spread: Number($('ray-spread').value), tilt: (Number($('ray-tilt').value) * Math.PI) / 180 });
      this.refreshControls();
    };
    ['ray-aim', 'ray-spread', 'ray-tilt'].forEach((id) => $(id).addEventListener('input', aim));

    $('scrub').max = DURATION;
    $('scrub').addEventListener('input', (e) => this.seek(Number(e.target.value)));
    for (const chapter of CHAPTERS) {
      const li = document.createElement('li');
      li.style.left = `${(100 * chapter.at) / DURATION}%`;
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = chapter.title;
      b.onclick = () => this.seek(chapter.at + 0.01);
      li.append(b);
      $('chapters').append(li);
    }

    window.addEventListener('keydown', (e) => {
      if (this.mode === 'boot' || e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key.toLowerCase();
      const typing = e.target instanceof HTMLSelectElement;
      const sliding = e.target instanceof HTMLInputElement;
      if (key === ' ' && !typing) {
        e.preventDefault();
        this.toggle();
      } else if (key === 'h') this.bare(!document.body.classList.contains('bare'));
      else if (key === 'r') this.setRays(!this.rayTarget);
      else if (key === 'm') this.mute(!this.player.muted);
      else if (key === 'f') (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen?.());
      else if ('12345'.includes(key)) this.preset(Object.keys(PRESETS)[Number(key) - 1]);
      else if (key === 'escape') this.bare(false);
      else if ((key === 'arrowleft' || key === 'arrowright') && !sliding) this.seek(this.film.t + (key === 'arrowleft' ? -2 : 2));
      else return;
      touch();
    });
    window.addEventListener('keyup', (e) => {
      if (e.key === ' ' && e.target instanceof HTMLButtonElement) e.preventDefault();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden && this.film.playing) this.takeOverPause();
      this.lastTick = null;
    });
  }

  takeOverPause() {
    this.pauseFilm();
    this.setMode('film');
  }

  goHome() {
    this.pauseFilm();
    this.setRays(false);
    this.bare(false);
    this.heroClock = 0;
    this.film.t = 0;
    this.setMode('hero');
  }

  /** Space: pause the film and take the camera, or give it back. */
  toggle() {
    if (this.mode === 'hero') this.playFilm(0);
    else if (this.mode === 'film' && this.film.playing) this.takeOver();
    else this.playFilm();
  }

  bare(on) {
    document.body.classList.toggle('bare', on);
    if (on) this.toast('H brings the instruments back');
  }

  /** The instruments stay out of the film unless they are asked for. */
  tools(open) {
    this.open[this.mode === 'film' ? 'film' : 'explore'] = open;
    this.showTools();
  }

  showTools() {
    const open = this.open[this.mode === 'film' ? 'film' : 'explore'];
    document.body.classList.toggle('closed', !open);
    $('tools').setAttribute('aria-pressed', String(open));
    this.fitPanel();
  }

  fold(id, folded) {
    if (folded) this.folded.add(id);
    else {
      this.folded.delete(id);
      this.latest = id;
    }
    this.fitPanel();
  }

  /** Folds sections, last first and never the one just opened, then tightens the spacing, until no control is cut off. */
  fitPanel() {
    const panel = $('panel');
    const sections = [...panel.querySelectorAll('[data-fold]')];
    const apply = (node, folded) => {
      node.classList.toggle('folded', folded);
      node.querySelector('legend button')?.setAttribute('aria-expanded', String(!folded));
    };
    const full = () => panel.scrollHeight > panel.clientHeight;
    panel.classList.remove('tight');
    sections.forEach((node) => apply(node, this.folded.has(node.id)));
    for (const node of [...sections].reverse()) {
      if (!full()) break;
      if (node.id !== this.latest) apply(node, true);
    }
    panel.classList.toggle('tight', full());
  }

  steered() {
    this.moved = true;
    this.view = null;
  }

  mute(muted) {
    this.player.mute(muted);
    $('mute').setAttribute('aria-pressed', String(muted));
  }

  setQuality(name) {
    this.quality = name;
    $('quality').value = name;
    this.pace.blockedUntil = 0;
    if (name !== 'auto') this.scaleIndex = 0;
    this.still.key = '';
  }

  refreshControls() {
    const shot = this.current();
    const set = (id, value, text) => {
      const input = $(id);
      if (document.activeElement !== input || input.type !== 'range') input.value = value;
      input.style.setProperty('--fill', `${(100 * (value - input.min)) / (input.max - input.min)}%`);
      const out = $(`${id}-out`);
      if (out && out.innerHTML !== text) out.innerHTML = text;
    };
    set('spin', shot.spin, shot.spin.toFixed(3));
    const tilt = (Math.min(shot.theta, Math.PI - shot.theta) * 180) / Math.PI;
    set('inclination', tilt, `${tilt.toFixed(1)}°`);
    set('temperature', shot.diskTemperature, `${(Math.round((shot.diskTemperature * gasPeak(shot.spin)) / 50) * 50).toLocaleString('en')} K`);
    set('turbulence', shot.diskTurbulence, shot.diskTurbulence.toFixed(2));
    const { centre, spread, tilt: plane } = this.rays.settings;
    const inRadii = (v) => `${(v / 2).toFixed(2)} r<sub>s</sub>`;
    set('ray-aim', centre, inRadii(centre).replace('-', '−'));
    set('ray-spread', spread, `±${inRadii(spread)}`);
    set('ray-tilt', (plane * 180) / Math.PI, `${Math.round((plane * 180) / Math.PI)}°`);
    set('scrub', this.film.t, '');
    document.querySelectorAll('[data-motion]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.motion === this.motion)));
    document.querySelectorAll('[data-preset]').forEach((b) => b.classList.toggle('on', this.mode === 'explore' && b.dataset.preset === this.view));
  }

  /** Numbers read from the observer that the renderer is using for this very frame. */
  measure(shot) {
    const { spin: a, r, theta } = shot;
    const horizon = horizonRadius(a);
    const outside = r > horizon * 1.00001;
    const frame = observerFrame({ a, r, theta, hover: shot.hover, beta: shot.beta });
    const { dt, dr } = observerRates({ a, r, theta }, frame.e0);
    const { lapse } = outside ? zamo(a, r, theta) : { lapse: 0 };
    return {
      radius: r / 2,
      spin: a,
      speed: r > photonOrbitRadius(a, true) * 1.0001 ? orbitalSpeed(a, r) : null,
      redshift: outside ? 1 / lapse - 1 : null,
      clock: outside ? 1 / dt : null,
      inward: dr,
      outside,
    };
  }

  showTelemetry(shot) {
    const m = this.measure(shot);
    this.telemetry = m;
    $('t-r').textContent = m.radius < 10 ? m.radius.toFixed(3) : m.radius.toFixed(1);
    $('t-a').textContent = m.spin.toFixed(3);
    $('t-v').textContent = m.speed === null ? 'no orbit' : m.speed.toFixed(3);
    $('t-z').textContent = m.redshift === null ? '∞' : m.redshift < 100 ? m.redshift.toFixed(3) : m.redshift.toExponential(1);
    $('t-c').textContent = m.clock === null ? 'inside' : m.clock.toFixed(m.clock < 0.1 ? 4 : 3);
    $('n-v').textContent = this.mode === 'explore' && this.motion === 'orbit' ? 'Your orbital speed' : 'Speed to orbit here';
    $('t-far').textContent = farTime(m.clock);
    const s = this.film.t;
    const clock = (x) => `${Math.floor(x / 60)}:${String(Math.floor(x % 60)).padStart(2, '0')}`;
    $('clock').textContent = `${clock(s)} / ${clock(DURATION)}`;
    const chapter = CHAPTERS.filter((c) => c.at <= s).at(-1);
    const free = !m.outside ? 'Inside the event horizon' : this.flow || !this.film.t ? 'Observatory' : 'Film paused';
    $('where').textContent = this.mode !== 'film' ? free : chapter.numeral ? `Act ${chapter.numeral}: ${chapter.title}` : chapter.title;
    this.explain(m);
    [...$('chapters').children].forEach((li, i) => li.classList.toggle('on', CHAPTERS[i] === chapter && this.mode === 'film'));
    if (this.rays.visible) {
      const { escaped, captured, orbited } = this.rays.tally;
      const text = `<li><b class="e">${escaped}</b> escape</li><li><b class="o">${orbited}</b><div>swing round<span>, then escape</span></div></li><li><b class="c">${captured}</b> fall in</li>`;
      if ($('ray-tally').innerHTML !== text) {
        const first = !$('ray-tally').childElementCount;
        $('ray-tally').innerHTML = text;
        if (first) this.fitPanel();
      }
    }
  }

  explain(m) {
    const node = $('caption');
    const text = this.mode === 'explore' ? describe({ inside: !m.outside, rays: Boolean(this.rayTarget), motion: this.motion, view: this.view }) : '';
    const hint = text && !this.moved ? 'Drag to orbit, scroll to move closer.' : '';
    if (this.said === text + hint) return;
    this.said = text + hint;
    node.textContent = text;
    if (hint) node.append(Object.assign(document.createElement('span'), { textContent: hint }));
  }

  /** Names the horizon and the special orbits in the picture while light rays are shown. */
  annotate(shot) {
    const svg = $('notes');
    const camera = this.engine.lastCamera;
    const shown = this.rays.visible && this.mode === 'explore' && camera && !this.travel;
    svg.style.opacity = shown ? this.rayMix : 0;
    if (!shown) return;
    const marks = this.rays.landmarks(shot.spin, camera.azimuth);
    const make = (tag) => document.createElementNS('http://www.w3.org/2000/svg', tag);
    while (svg.childElementCount < marks.length) {
      const g = make('g');
      g.append(make('line'), make('circle'), make('text'));
      svg.append(g);
    }
    const plates = ['#hud header', '#panel', '#telemetry', '#hud footer'].map((q) => document.querySelector(q).getBoundingClientRect()).filter((b) => b.width);
    const widths = [...svg.children].map((g) => g.lastChild.getComputedTextLength());
    const clear = (x, y, width) => x > 8 && x + width < this.w - 8 && y > 20 && plates.every((b) => x > b.right + 8 || x + width < b.left - 8 || y - 14 > b.bottom || y + 6 < b.top);
    [...svg.children].forEach((g, i) => {
      const mark = marks[i];
      const ahead = mark && mark.at[2] < -0.1;
      g.style.display = ahead ? '' : 'none';
      if (!ahead) return;
      const [x, y, z] = mark.at;
      const px = this.w * (0.5 - (0.5 * x) / z / (camera.tan * camera.aspect));
      const py = this.h * (0.5 + (0.5 * y) / z / camera.tan);
      const [far, up] = NOTE_OFFSETS[i];
      const reach = NOTE_REACHES.find((k) => clear(px + k * far + (far < 0 ? -6 - widths[i] : 6), py + k * up, widths[i]));
      g.style.visibility = reach ? 'visible' : 'hidden';
      const [ox, oy] = [far * (reach ?? 1), up * (reach ?? 1)];
      const [line, dot, text] = g.children;
      const at = (node, values) => Object.entries(values).forEach(([k, v]) => node.setAttribute(k, v));
      at(line, { x1: px, y1: py, x2: px + ox, y2: py + oy });
      at(dot, { cx: px, cy: py, r: 2.5 });
      at(text, { x: px + ox + (ox < 0 ? -6 : 6), y: py + oy + 1, 'text-anchor': ox < 0 ? 'end' : 'start' });
      if (text.textContent !== mark.name) text.textContent = mark.name;
    });
  }

  advanceFree(dt) {
    const f = this.free;
    const v = this.velocity;
    if (this.travel) {
      const { from, goal, start, seconds, then } = this.travel;
      const s = Math.min(1, (performance.now() - start) / 1000 / seconds);
      const e = ease(s);
      for (const [key, target] of Object.entries(goal)) {
        if (typeof target !== 'number') continue;
        const begin = key === 'yaw' || key === 'roll' || key === 'pitch' ? from[key] - TAU * Math.round((from[key] - target) / TAU) : from[key];
        f[key] = key === 'r' ? Math.exp(Math.log(begin) + e * (Math.log(target) - Math.log(begin))) : begin + e * (target - begin);
      }
      f.hover = from.hover + e * (1 - from.hover);
      if (s >= 1) {
        this.travel = null;
        then?.();
      }
    }
    f.azimuth += v.azimuth * dt;
    f.theta = clamp(f.theta + v.theta * dt, 0.03, Math.PI - 0.03);
    f.yaw += v.yaw * dt;
    f.pitch += v.pitch * dt;
    const floor = horizonRadius(f.spin) * 1.004 + 0.004;
    if (this.motion !== 'fall') {
      f.r = clamp(floor + (f.r - floor) * Math.exp(v.zoom * dt), floor + 0.002, 160);
      if (f.r < floor) f.r = floor + 0.002;
    }
    const damp = Math.exp(-dt * 7.5);
    for (const key of Object.keys(v)) v[key] = Math.abs(v[key]) < 1e-4 ? 0 : v[key] * damp;

    const a = f.spin;
    f.beta = [0, 0, 0];
    if (this.motion === 'fall') {
      f.hover += (0 - f.hover) * Math.min(1, dt * 1.6);
      const { e0 } = observerFrame({ a, r: f.r, theta: f.theta, hover: f.hover });
      const { dr, dphi } = observerRates({ a, r: f.r, theta: f.theta }, e0);
      const pace = 0.9;
      f.r += dr * pace * dt;
      f.azimuth += dphi * pace * dt;
      const turn = clamp((5.2 - f.r) / 3, 0, 1);
      if (!v.pitch && !v.yaw) f.pitch += (Math.PI * ease(turn) - f.pitch) * Math.min(1, dt * 1.4);
      const end = Math.max(cauchyRadius(a) * 1.02, 0.16);
      if (f.r < end) {
        f.r = end;
        this.motion = 'hover';
        document.body.classList.add('dark');
        this.toast(a > 0.05 ? 'The inner horizon. The classical solution cannot be trusted past here.' : 'The singularity. No path leads anywhere else.');
        setTimeout(() => {
          document.body.classList.remove('dark');
          if (this.mode === 'explore') {
            Object.assign(this.free, { r: 40, theta: 1.35, yaw: 0, pitch: 0, roll: 0, hover: 1, fov: 42, exposure: 0.6 });
            this.view = null;
            this.refreshControls();
          }
        }, 1700);
      }
    } else if (!this.travel) {
      f.hover = Math.min(1, f.hover + dt * 1.2);
    }
    if (this.motion === 'orbit') {
      const legal = f.r > photonOrbitRadius(a, true) * 1.02 && f.r > horizonRadius(a) * 1.05;
      const speed = legal ? Math.min(orbitalSpeed(a, f.r), 0.9) : 0;
      const z = zamo(a, f.r, f.theta);
      f.beta = [0, 0, speed];
      if (legal) f.azimuth += (z.omega + (speed * z.lapse) / z.radius) * SIM_RATE * dt;
    }
    if (this.flow) f.time += SIM_RATE * dt;
  }

  /** Meters the last frame and steers exposure toward it, holding the film's exposure until the view changes. */
  expose(dt) {
    if (this.still.count >= 48) return;
    const meter = this.frame % 3 ? this.engine.meter.value : this.engine.readMeter();
    const f = this.free;
    if (!meter || !this.exposure) return;
    const view = [Math.log(f.r) * 3, f.theta * 2, f.yaw, f.pitch, f.spin * 2, f.diskTemperature / 1500];
    if (!this.exposure.view) this.exposure.view = view;
    const moved = clamp(Math.hypot(...view.map((x, i) => x - this.exposure.view[i])) * 1.4, 0, 1);
    this.exposure.moved = Math.max(this.exposure.moved ?? 0, moved);
    if (this.exposure.moved < 0.02) return;
    this.exposure.waited = (this.exposure.waited ?? 0) + dt;
    if (this.exposure.serial === this.engine.meter.serial) return;
    this.exposure.serial = this.engine.meter.serial;
    const share = Math.min(0.45, this.exposure.waited * 2.4) * this.exposure.moved;
    this.exposure.waited = 0;
    const pull = clamp(Math.log(TARGET_METER / Math.max(meter, 1e-4)), -2, 1.6);
    if (Math.abs(pull) < 0.02 && Math.abs(1.2 - f.skyGain) < 0.005 && Math.abs(0.9 - f.starGain) < 0.005 && Math.abs(1 - f.diskDim) < 0.005) {
      f.skyGain = 1.2;
      f.starGain = 0.9;
      f.diskDim = 1;
      return;
    }
    f.exposure = clamp(f.exposure * Math.exp(pull * share), 0.0006, 1.3);
    f.skyGain += (1.2 - f.skyGain) * share * 0.5;
    f.starGain += (0.9 - f.starGain) * share * 0.5;
    f.diskDim += (1 - f.diskDim) * share * 0.5;
  }

  /** Chooses internal resolution from measured frame times: down quickly, up cautiously. One long pause is not slowness; two in a row are. */
  adapt(elapsed) {
    if (this.manualScale) return this.manualScale;
    const cap = this.quality === 'auto' ? 1 : QUALITY[this.quality].cap;
    if (this.quality === 'auto') {
      const p = this.pace;
      p.stalls = elapsed < 1200 ? 0 : p.stalls + 1;
      if (p.stalls !== 1) p.mean += (Math.min(elapsed, 1200) - p.mean) * 0.15;
      p.since += 1;
      const now = performance.now();
      const slow = p.mean > 21;
      if (slow && p.since > 8 && this.scaleIndex < SCALES.length - 1) {
        const jump = p.mean > 60 ? 3 : p.mean > 32 ? 2 : 1;
        this.scaleIndex = Math.min(SCALES.length - 1, this.scaleIndex + jump);
        p.blockedUntil = now + 9000;
        p.since = 0;
        p.mean = 17;
      } else if (p.mean < 17.4 && p.since > 90 && this.scaleIndex > 0 && now > p.blockedUntil) {
        this.scaleIndex -= 1;
        p.since = 0;
      }
    }
    return Math.min(cap, 1) * (this.quality === 'auto' ? SCALES[this.scaleIndex] : 1);
  }

  settings() {
    if (this.quality !== 'auto') return QUALITY[this.quality];
    if (this.scaleIndex <= 1) return QUALITY.high;
    return this.scaleIndex <= 5 ? QUALITY.medium : { ...QUALITY.low, cap: 1 };
  }

  mixShots(p, q, s) {
    const out = { ...q };
    for (const key of [...CAMERA_KEYS, 'exposure', 'r']) {
      const from = p[key];
      const to = q[key];
      if (typeof from !== 'number' || typeof to !== 'number') continue;
      if (key === 'r' || key === 'exposure') out[key] = Math.exp(Math.log(from) + s * (Math.log(to) - Math.log(from)));
      else if (key === 'azimuth' || key === 'yaw' || key === 'pitch' || key === 'roll') out[key] = to + (1 - s) * (from - to - TAU * Math.round((from - to) / TAU));
      else out[key] = from + s * (to - from);
    }
    return out;
  }

  tick(now) {
    const elapsed = this.lastTick ? now - this.lastTick : 16;
    this.lastTick = now;
    const dt = Math.min(elapsed / 1000, 0.1);
    this.heroClock += dt;

    if (this.film.playing) {
      const t = this.player.running ? this.player.time : this.wall.t + (now - this.wall.at) / 1000;
      if (this.player.running) this.wall = { at: now, t };
      this.film.t = Math.max(0, t);
      if (this.film.t >= DURATION) {
        this.film.t = DURATION;
        this.pauseFilm();
        this.goHome();
      }
    }
    if (this.mode === 'explore') {
      this.advanceFree(dt);
      this.expose(dt);
    }

    let shot = { ...this.current() };
    if (this.blend) {
      const s = (now - this.blend.start) / 1000 / this.blend.seconds;
      if (s >= 1 || this.mode !== 'film') this.blend = null;
      else {
        const target = { ...shot, azimuth: shot.phi + azimuthOffset(shot.spin, shot.r) };
        shot = this.mixShots(this.blend.from, target, ease(clamp(s, 0, 1)));
        shot.fade = 1;
      }
    }
    const step = Math.min(1, dt * 2.4);
    this.rayMix += ((this.rayTarget ?? 0) - this.rayMix) * step;
    if (this.rayMix < 0.01 && !this.rayTarget) this.rays.visible = false;
    if (this.rays.visible) {
      this.rayClock += dt * 15;
      shot.rayClock = this.rayClock;
      shot.diskGain *= 1 - 0.3 * this.rayMix;
      shot.diskOpacity *= 1 - 0.9994 * this.rayMix;
      shot.skyGain *= 1 - 0.72 * this.rayMix;
      shot.starGain *= 1 - 0.6 * this.rayMix;
      shot.moon = 0;
      shot.exposure = Math.exp(Math.log(shot.exposure) * (1 - this.rayMix));
    }
    if (shot.r < 4 || shot.r > 130) shot.moon = 0;
    shot.fov = this.windowFov(shot.fov, this.mode === 'film');
    this.render(shot, elapsed);
    this.annotate(shot);

    if (!this.lastReadout || now - this.lastReadout > 120) {
      this.lastReadout = now;
      this.showTelemetry(shot);
      if (this.film.playing || this.travel || this.motion !== 'hover' || this.velocity.theta) this.refreshControls();
      if (this.mode === 'film' && this.film.playing && now - this.lastInput > 2600) document.body.classList.add('idle');
      else document.body.classList.remove('idle');
    }
  }

  render(shot, elapsed) {
    const { engine } = this;
    const W = Math.round(this.w * this.density);
    const H = Math.round(this.h * this.density);
    const settings = this.settings();
    const calm = this.mode === 'film' ? !this.film.playing && !this.blend : this.mode === 'explore' && !this.flow && !this.travel && !this.rays.visible && Object.values(this.velocity).every((x) => x === 0);
    const key = calm ? JSON.stringify([shot.r, shot.theta, shot.azimuth ?? shot.phi, shot.yaw, shot.pitch, shot.roll, shot.fov, shot.spin, shot.time, shot.diskTemperature, shot.diskTurbulence, shot.diskGain, Math.round(shot.exposure * 1e4), Math.round(shot.skyGain * 1e3), Math.round(shot.starGain * 1e3), W, H]) : '';
    engine.band = this.mode === 'film' ? this.bandClosed : 1;
    this.frame += 1;
    if (calm && key === this.still.key) {
      if (this.still.count < 48) {
        const full = Math.min(1, this.stillScale);
        engine.setSize(W, H, full);
        engine.refineStill(shot, { ...QUALITY.high }, this.still.count, 0);
        this.still.count += 1;
      }
      this.pace.since = 0;
      return;
    }
    this.still = { key, count: 0 };
    const scale = this.adapt(elapsed);
    this.scale = scale;
    this.stillScale = Math.min(1, scale * Math.max(1, Math.sqrt(90 / Math.max(this.pace.mean, 8))));
    engine.setSize(W, H, scale);
    const rate = clamp(elapsed / 1000, 0.004, 0.05);
    const shutter = (x) => (settings.samples > 1 && this.film.playing && !this.blend ? { ...filmShot(this.film.t + (x - 0.5) * SHUTTER * rate), fov: shot.fov } : shot);
    engine.renderFrame(shutter, settings, this.frame);
  }

  start() {
    this.setMode('hero');
    this.heroClock = 0;
    this.open.explore = window.innerWidth > 900;
    this.showTools();
    document.fonts?.ready.then(() => this.fitPanel());
    const loop = (now) => {
      if (!this.stopped) this.tick(now);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
    setTimeout(() => this.player.prepare(), 1500);
  }
}
