import { Engine, QUALITY } from './engine.js';
import * as timeline from './timeline.js';
import * as director from './director.js';
import * as physics from './physics/index.js';
import { telemetry } from './telemetry.js';
import { Hud } from './ui/hud.js';
import { Pacer } from './ui/pacer.js';
import { Titles } from './ui/titles.js';
import { Player } from './audio/player.js';
import { clamp, mix } from './physics/constants.js';

const { DURATION, PHASES, TRANSITIONS } = timeline;
const canvas = document.getElementById('view');
const query = new URLSearchParams(location.search);
const film = query.has('film');
const app = { ready: false, timeline, director, physics, QUALITY, telemetry };
globalThis.CARTOGRAPHY = app;
const REST = 102.6;

async function boot() {
  const titles = new Titles(document.getElementById('titles'));
  await Promise.all(['italic 40px "Instrument Serif"', '40px "Instrument Serif"', '14px "IBM Plex Sans Condensed"', '14px "IBM Plex Mono"'].map((f) => document.fonts.load(f)));
  const engine = new Engine(canvas);
  app.engine = engine;
  const status = document.getElementById('status');
  await engine.init((label) => { status.textContent = `${label}…`; });
  app.renderAt = (t, options) => engine.render(t, options);

  if (film) {
    document.body.classList.add('film');
    engine.film = true;
    engine.quality = QUALITY.cinema;
    engine.resize(innerWidth, innerHeight, 1);
    app.titles = (t) => titles.update(t);
    if (!query.has('titles')) document.getElementById('titles').hidden = true;
    app.ready = true;
    return;
  }
  observatory(engine, titles);
  status.textContent = '';
  app.ready = true;
}

function observatory(engine, titles) {
  const body = document.body;
  const intro = document.getElementById('intro');
  const player = new Player();
  const pacer = new Pacer(engine, QUALITY);
  app.player = player;
  app.pacer = pacer;
  app.state = null;
  app.params = engine.params;
  let t = 3;
  let playing = false;
  let started = false;
  let ended = false;
  let sound = false;
  let resume = false;
  let touched = 0;
  let last = performance.now();
  let probe = {};
  let probed = 0;
  let boost = false;
  const rig = { yaw: 0, pitch: 0, zoom: 1 };
  const goal = { yaw: 0, pitch: 0, zoom: 1 };

  const wake = () => { touched = performance.now(); };
  app.time = () => t;
  app.playing = () => playing;
  app.toggle = () => {
    if (!started) return begin(false);
    if (ended) { ended = false; t = 0; }
    playing = !playing;
    if (playing) { goal.yaw = 0; goal.pitch = 0; goal.zoom = 1; } else wake();
  };
  app.seek = (x) => { t = clamp(x, 0, REST); ended = false; wake(); };
  app.beginScrub = () => { resume = playing; playing = false; };
  app.endScrub = () => { playing = resume; };
  app.setParam = (k, v) => { engine.params[k] = v; wake(); };
  app.resetParams = () => { Object.assign(engine.params, director.DEFAULTS); wake(); };
  app.setHud = (on) => { body.classList.toggle('bare', !on); };
  app.toggleSound = () => {
    sound = !sound;
    if (sound) player.start();
    player.setMuted(!sound);
  };
  const begin = (withSound) => {
    started = true;
    intro.classList.add('gone');
    body.classList.add('live');
    t = 0;
    playing = true;
    if (withSound) app.toggleSound();
  };
  app.begin = begin;
  document.getElementById('begin').addEventListener('click', () => begin(true));
  document.getElementById('silent').addEventListener('click', () => begin(false));

  const hud = new Hud(app);
  app.hud = hud;

  const pointers = new Map();
  let pinch = 0;
  canvas.addEventListener('pointerdown', (e) => {
    if (!started) return;
    canvas.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    playing = false;
    body.classList.add('grabbing');
    wake();
  });
  canvas.addEventListener('pointermove', (e) => {
    const p = pointers.get(e.pointerId);
    if (!p) return;
    const dx = e.clientX - p[0];
    const dy = e.clientY - p[1];
    pointers.set(e.pointerId, [e.clientX, e.clientY]);
    if (pointers.size === 2) {
      const [a, b] = [...pointers.values()];
      const d = Math.hypot(a[0] - b[0], a[1] - b[1]);
      if (pinch) goal.zoom = clamp(goal.zoom * (pinch / d), 0.35, 4);
      pinch = d;
    } else {
      goal.yaw -= dx * 0.14;
      goal.pitch = clamp(goal.pitch + dy * 0.12, -80, 80);
    }
    wake();
  });
  const lift = (e) => { pointers.delete(e.pointerId); pinch = 0; if (!pointers.size) body.classList.remove('grabbing'); };
  canvas.addEventListener('pointerup', lift);
  canvas.addEventListener('pointercancel', lift);
  canvas.addEventListener('wheel', (e) => {
    if (!started) return;
    e.preventDefault();
    playing = false;
    goal.zoom = clamp(goal.zoom * Math.exp(e.deltaY * 0.0012), 0.35, 4);
    wake();
  }, { passive: false });
  addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const slider = e.target.matches?.('input[type=range]');
    if (e.code === 'Space') { e.preventDefault(); if (e.target.matches?.('button')) e.target.blur(); app.toggle(); }
    else if (e.key === 'h' || e.key === 'H') app.setHud(body.classList.contains('bare'));
    else if (e.key === 'm' || e.key === 'M') app.toggleSound();
    else if (e.key === 'r' || e.key === 'R') { goal.yaw = 0; goal.pitch = 0; goal.zoom = 1; wake(); }
    else if (e.key === 'f' || e.key === 'F') { if (document.fullscreenElement) document.exitFullscreen(); else document.documentElement.requestFullscreen?.(); }
    else if (e.shiftKey && /^Digit[1-5]$/.test(e.code) && started) app.seek(TRANSITIONS[Number(e.code.slice(5)) - 1].start + 0.01);
    else if (/^[1-6]$/.test(e.key) && started) app.seek(PHASES[Number(e.key) - 1].start + 0.01);
    else if (!slider && e.key === 'ArrowRight') app.seek(t + (e.shiftKey ? 0.1 : 1));
    else if (!slider && e.key === 'ArrowLeft') app.seek(t - (e.shiftKey ? 0.1 : 1));
  });

  const size = () => {
    const d = Math.min(devicePixelRatio || 1, 2);
    const cap = Math.min(1, Math.sqrt(3.7e6 / (innerWidth * innerHeight * d * d)));
    return [Math.round(innerWidth * d * cap), Math.round(innerHeight * d * cap)];
  };

  const loop = (now) => {
    const dt = Math.min(100, now - last);
    last = now;
    pacer.collect(dt);
    if (!started) t = 4.5 + 2.6 * Math.sin(now * 0.00022);
    else if (playing) {
      const heard = sound ? player.time() : null;
      t = heard !== null && Math.abs(heard - t) < 0.25 ? mix(t + dt / 1000, heard, 0.08) : t + dt / 1000;
      if (t >= REST) { t = REST; playing = false; ended = true; }
    }
    if (sound) player.sync(t, playing);
    const ease = 1 - Math.exp(-dt / (playing ? 420 : 70));
    let moving = false;
    for (const k of ['yaw', 'pitch', 'zoom']) {
      const d = goal[k] - rig[k];
      if (Math.abs(d) > (k === 'zoom' ? 1e-4 : 2e-3)) { rig[k] += d * ease; moving = true; } else rig[k] = goal[k];
    }
    if (moving) touched = now;
    Object.assign(engine.rig, rig);

    const [w, h] = size();
    const still = started && !playing && now - touched > 260 && !hud.dragging;
    if (still) {
      if (!boost) {
        boost = true;
        engine.quality = QUALITY.high;
        engine.resize(w, h, 1);
        engine.count = 0;
      }
      if (engine.count < 64) engine.render(t, { samples: 1, progressive: true, shutter: false });
    } else {
      boost = false;
      const plan = pacer.locked ?? pacer.plan(t, w * h, now);
      engine.quality = QUALITY[plan.tier];
      engine.resize(w, h, plan.scale);
      pacer.begin(plan.work);
      engine.live(t);
      pacer.end();
    }
    app.state = engine.state;
    if (now - probed > 240 && engine.state.nebula) { probed = now; engine.probe().then((r) => { if (r) probe = r; }); }
    const bare = body.classList.contains('bare');
    titles.update(started ? t : 50, bare);
    if (started && !bare) {
      hud.update(engine.state, engine.params, probe, false);
      hud.status({
        playing,
        sound: `Sound: ${!sound ? 'off' : player.state === 'rendering' ? 'composing…' : 'on'}`,
        perf: still ? engine.count < 64 ? 'refining still' : 'still, full quality' : `${(1000 / pacer.frame()).toFixed(0)} fps, ${Math.round(pacer.scale * 100)} %`,
      });
    }
    app.frame = (app.frame ?? 0) + 1;
    requestAnimationFrame(loop);
  };
  requestAnimationFrame(loop);
}

boot().catch((e) => {
  app.error = String(e?.stack ?? e);
  document.getElementById('status').textContent = `This piece needs WebGL2 with floating-point render targets. ${e?.message ?? ''}`;
  document.body.classList.add('failed');
  console.error(e);
});
