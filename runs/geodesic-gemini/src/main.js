import {
  clampSpin,
  sphericalToKerrSchild,
  kerrToWorld,
  worldToKerr,
  kerrRadius,
  kerrHorizonRadius,
} from './physics.js';
import {
  FILM_DURATION,
  CAMERA_PRESETS,
  evaluateFilmTimeline,
} from './timeline.js';
import { GeodesicAudioPlayer, resolveFilmPlaybackTime } from './audio.js';
import { GeodesicRayVisualizer } from './rays3d.js';
import { GeodesicRenderer } from './renderer.js';
import { ObservatoryUI } from './ui.js';

function boot() {
  const params = new URLSearchParams(window.location.search);
  const filmCaptureMode = params.get('film') === '1';
  const stillMode = params.get('still') === '1';
  if (filmCaptureMode || stillMode) {
    document.body.classList.add('instant-hud');
  }

  const canvas = document.getElementById('stage');
  const engine = new GeodesicRenderer(canvas);
  const rays = new GeodesicRayVisualizer(engine.getForegroundScene());
  const audio = new GeodesicAudioPlayer();

  const appState = {
    mode: 'film',
    playing: !stillMode && !filmCaptureMode,
    filmTime: 0.0,
    exploreTime: 0.0,
    takeoverBlend: 1.0,
    takeoverFromTarget: [0, 0, 0],
    takeoverFromUp: [0, 1, 0],
    fps: 60,
    orbit: {
      r: 22.0,
      theta: 1.41,
      phi: -1.57,
      fov: 44,
      spin: 0.85,
      infallBlend: 0.0,
      diskTemp: 6400,
      diskTurb: 0.86,
      diskIntensity: 1.05,
      diskOpacity: 1.0,
      diskRadiusFrac: 1.0,
      skyBoost: 1.05,
      exposure: 1.04,
      bloomStrength: 0.46,
    },
    overrides: {
      spin: null,
      diskTemp: null,
      diskTurb: null,
    },
  };

  let dragging = false;
  let lastPtrX = 0;
  let lastPtrY = 0;
  let lastFrameTs = performance.now();
  let filmAnchorTs = lastFrameTs;
  let filmAnchorTime = 0.0;
  let smoothFrameMs = 16.6;
  let lastHudTs = 0;

  function anchorFilmClock(timeSec, nowMs = performance.now()) {
    filmAnchorTs = nowMs;
    filmAnchorTime = timeSec;
  }

  function enterExploreFromCurrent(frameState) {
    if (appState.mode === 'explore') return;
    const posK = worldToKerr(frameState.camPos);
    const r = Math.max(kerrHorizonRadius(frameState.spin) + 0.35, kerrRadius(posK[0], posK[1], posK[2], frameState.spin));
    const theta = Math.acos(Math.max(-0.98, Math.min(0.98, posK[2] / Math.max(1e-4, r))));
    const phi = Math.atan2(posK[1], posK[0]);
    appState.orbit.r = r;
    appState.orbit.theta = theta;
    appState.orbit.phi = phi;
    appState.orbit.fov = frameState.fov;
    appState.orbit.spin = frameState.spin;
    appState.orbit.infallBlend = frameState.infallBlend;
    appState.orbit.diskTemp = frameState.diskTemp;
    appState.orbit.diskTurb = frameState.diskTurb;
    appState.orbit.diskIntensity = Math.max(0.92, frameState.diskIntensity);
    appState.orbit.diskOpacity = Math.max(0.85, frameState.diskOpacity ?? 1.0);
    appState.orbit.diskRadiusFrac = Math.max(0.85, frameState.diskRadiusFrac ?? 1.0);
    appState.orbit.skyBoost = frameState.skyBoost;
    appState.exploreTime = appState.filmTime;
    appState.takeoverBlend = 0.0;
    appState.takeoverFromTarget = [...frameState.camTarget];
    appState.takeoverFromUp = [...frameState.camUp];
    appState.mode = 'explore';
    appState.playing = false;
    audio.stopSource();
  }

  function buildFrameState() {
    const bgDim = rays.isVisible() ? 0.36 : 1.0;
    if (appState.mode === 'film') {
      const st = evaluateFilmTimeline(appState.filmTime);
      if (appState.overrides.spin !== null) st.spin = appState.overrides.spin;
      if (appState.overrides.diskTemp !== null) st.diskTemp = appState.overrides.diskTemp;
      if (appState.overrides.diskTurb !== null) st.diskTurb = appState.overrides.diskTurb;
      st.bgDim = bgDim;
      return st;
    }

    const o = appState.orbit;
    const camK = sphericalToKerrSchild(o.r, o.theta, o.phi, o.spin);
    const camPos = kerrToWorld(camK);
    const b = appState.takeoverBlend;
    const s = b * b * (3 - 2 * b);
    const camTarget = [
      appState.takeoverFromTarget[0] * (1 - s),
      appState.takeoverFromTarget[1] * (1 - s),
      appState.takeoverFromTarget[2] * (1 - s),
    ];
    const ux = appState.takeoverFromUp[0] * (1 - s);
    const uy = appState.takeoverFromUp[1] * (1 - s) + s;
    const uz = appState.takeoverFromUp[2] * (1 - s);
    const uLen = Math.hypot(ux, uy, uz) || 1;
    return {
      time: appState.exploreTime,
      act: null,
      spin: o.spin,
      fov: o.fov,
      camPos,
      camTarget,
      camUp: [ux / uLen, uy / uLen, uz / uLen],
      infallBlend: o.infallBlend,
      diskTemp: o.diskTemp,
      diskTurb: o.diskTurb,
      diskIntensity: o.diskIntensity,
      diskOpacity: o.diskOpacity,
      diskRadiusFrac: o.diskRadiusFrac,
      skyBoost: o.skyBoost,
      exposure: o.exposure,
      bloomStrength: o.bloomStrength,
      bgDim,
      plungeFade: 0.0,
      openTitleAlpha: 0.0,
      closeTitleAlpha: 0.0,
    };
  }

  const ui = new ObservatoryUI({
    onTogglePlay() {
      if (appState.mode === 'explore') {
        appState.mode = 'film';
        appState.overrides.spin = null;
        appState.playing = true;
      } else {
        appState.playing = !appState.playing;
      }
      anchorFilmClock(appState.filmTime);
      audio.sync(appState.filmTime, appState.playing && appState.mode === 'film');
      renderNow(true);
    },
    onToggleMode() {
      if (appState.mode === 'film') {
        enterExploreFromCurrent(buildFrameState());
      } else {
        appState.mode = 'film';
        appState.overrides.spin = null;
        appState.playing = true;
        anchorFilmClock(appState.filmTime);
        audio.sync(appState.filmTime, true);
      }
      renderNow(true);
    },
    onToggleAudio() {
      anchorFilmClock(appState.filmTime);
      audio.setMuted(!audio.muted, appState.filmTime, appState.playing && appState.mode === 'film');
      renderNow(true);
    },
    onToggleRays() {
      const next = !rays.isVisible();
      rays.setVisible(next);
      if (next) rays.rebuild(buildFrameState().spin);
      renderNow(true);
    },
    onSeek(sec) {
      appState.filmTime = Math.max(0, Math.min(FILM_DURATION, sec));
      appState.mode = 'film';
      anchorFilmClock(appState.filmTime);
      audio.sync(appState.filmTime, appState.playing);
      renderNow(true);
    },
    onParam(key, val) {
      if (key === 'spin') {
        const s = clampSpin(val);
        appState.orbit.spin = s;
        appState.overrides.spin = s;
        if (rays.isVisible()) rays.rebuild(s);
      } else if (key === 'inclinationDeg') {
        enterExploreFromCurrent(buildFrameState());
        appState.orbit.theta = Math.max(0.12, Math.min(Math.PI - 0.12, val * (Math.PI / 180)));
      } else if (key === 'diskTemp') {
        appState.orbit.diskTemp = val;
        appState.overrides.diskTemp = val;
      } else if (key === 'diskTurb') {
        appState.orbit.diskTurb = val;
        appState.overrides.diskTurb = val;
      }
      renderNow(true);
    },
    onPreset(name) {
      const p = CAMERA_PRESETS[name];
      if (!p) return;
      appState.mode = 'explore';
      appState.playing = false;
      appState.takeoverBlend = 1.0;
      audio.stopSource();
      appState.orbit.r = p.r;
      appState.orbit.theta = p.theta;
      appState.orbit.phi = p.phi;
      appState.orbit.fov = p.fov;
      appState.orbit.spin = p.spin;
      appState.orbit.infallBlend = p.infallBlend;
      appState.orbit.diskIntensity = p.diskIntensity;
      appState.orbit.diskOpacity = p.diskOpacity ?? 1.0;
      appState.orbit.diskRadiusFrac = 1.0;
      appState.orbit.skyBoost = p.skyBoost;
      if (rays.isVisible()) rays.rebuild(p.spin);
      renderNow(true);
    },
    onQuality(q) {
      engine.setQuality(q);
      renderNow(true);
    },
  });

  if (filmCaptureMode) {
    ui.setHudVisible(false);
    engine.setQuality('cinema');
  }

  function renderNow(forceHud = false) {
    const frameState = buildFrameState();
    if (rays.isVisible()) {
      rays.rebuild(frameState.spin);
      rays.animate(frameState.time);
    }
    engine.renderState(frameState);

    const now = performance.now();
    if (forceHud || now - lastHudTs > 60) {
      lastHudTs = now;
      const posK = worldToKerr(frameState.camPos);
      const r = Math.max(0.1, kerrRadius(posK[0], posK[1], posK[2], frameState.spin));
      const incDeg = Math.acos(Math.max(-1, Math.min(1, posK[2] / r))) * (180 / Math.PI);
      ui.update(frameState, {
        mode: appState.mode,
        playing: appState.playing,
        muted: audio.muted,
        raysVisible: rays.isVisible(),
        fps: appState.fps,
        filmTime: appState.filmTime,
        inclinationDeg: incDeg,
      });
    }
    return frameState;
  }

  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    dragging = true;
    lastPtrX = e.clientX;
    lastPtrY = e.clientY;
    canvas.setPointerCapture(e.pointerId);
    enterExploreFromCurrent(buildFrameState());
  });

  canvas.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    const dx = e.clientX - lastPtrX;
    const dy = e.clientY - lastPtrY;
    lastPtrX = e.clientX;
    lastPtrY = e.clientY;
    appState.orbit.phi -= dx * 0.0055;
    appState.orbit.theta = Math.max(0.12, Math.min(Math.PI - 0.12, appState.orbit.theta - dy * 0.005));
    renderNow(true);
  });

  const endDrag = () => {
    dragging = false;
  };
  canvas.addEventListener('pointerup', endDrag);
  canvas.addEventListener('pointercancel', endDrag);

  canvas.addEventListener('wheel', (e) => {
    e.preventDefault();
    enterExploreFromCurrent(buildFrameState());
    const minR = kerrHorizonRadius(appState.orbit.spin) + 0.42;
    appState.orbit.r = Math.max(minR, Math.min(48.0, appState.orbit.r * Math.exp(e.deltaY * 0.0012)));
    renderNow(true);
  }, { passive: false });

  window.addEventListener('keydown', (e) => {
    if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT')) return;
    if (e.code === 'Space') {
      e.preventDefault();
      if (appState.mode === 'film') {
        appState.playing = !appState.playing;
        anchorFilmClock(appState.filmTime);
        audio.sync(appState.filmTime, appState.playing);
      } else {
        appState.mode = 'film';
        appState.overrides.spin = null;
        appState.playing = true;
        anchorFilmClock(appState.filmTime);
        audio.sync(appState.filmTime, true);
      }
      renderNow(true);
    } else if (e.key === 'h' || e.key === 'H') {
      ui.setHudVisible(!ui.hudVisible);
      renderNow(true);
    } else if (e.key === 'r' || e.key === 'R') {
      const next = !rays.isVisible();
      rays.setVisible(next);
      if (next) rays.rebuild(buildFrameState().spin);
      renderNow(true);
    } else if (e.key === 'm' || e.key === 'M') {
      anchorFilmClock(appState.filmTime);
      audio.setMuted(!audio.muted, appState.filmTime, appState.playing && appState.mode === 'film');
      renderNow(true);
    }
  });

  window.addEventListener('resize', () => {
    engine.resize(window.innerWidth, window.innerHeight);
    renderNow(true);
  });

  let rafId = 0;
  function tick(now) {
    rafId = requestAnimationFrame(tick);
    const dtMs = Math.min(100, Math.max(1, now - lastFrameTs));
    lastFrameTs = now;
    smoothFrameMs = smoothFrameMs * 0.9 + dtMs * 0.1;
    appState.fps = 1000 / Math.max(1, smoothFrameMs);

    if (!filmCaptureMode && !stillMode) {
      if (smoothFrameMs > 28 && engine.adaptiveScale > 0.65) {
        engine.adaptiveScale = Math.max(0.65, engine.adaptiveScale - 0.05);
        engine.resize(window.innerWidth, window.innerHeight);
      } else if (smoothFrameMs < 14 && engine.adaptiveScale < 1.0) {
        engine.adaptiveScale = Math.min(1.0, engine.adaptiveScale + 0.04);
        engine.resize(window.innerWidth, window.innerHeight);
      }
    }

    const dtSec = dtMs * 0.001;
    if (appState.mode === 'film' && appState.playing) {
      const audioTime = audio.getPlaybackTime();
      appState.filmTime = resolveFilmPlaybackTime({
        nowMs: now,
        anchorMs: filmAnchorTs,
        anchorTime: filmAnchorTime,
        audioTime,
        duration: FILM_DURATION,
      });
      if (audioTime !== null) {
        anchorFilmClock(appState.filmTime, now);
      }
    } else if (appState.mode === 'explore') {
      appState.exploreTime += dtSec;
      if (appState.takeoverBlend < 1.0) {
        appState.takeoverBlend = Math.min(1.0, appState.takeoverBlend + dtSec / 0.55);
      }
    }
    renderNow(false);
  }

  renderNow(true);
  if (!stillMode && !filmCaptureMode) {
    rafId = requestAnimationFrame(tick);
  }

  window.GEODESIC = {
    ready: true,
    duration: FILM_DURATION,
    engine,
    appState,
    stopLoop() {
      cancelAnimationFrame(rafId);
      appState.playing = false;
      audio.stopSource();
    },
    setHudVisible(visible) {
      ui.setHudVisible(visible);
    },
    setDrawerOpen(open) {
      ui.setDrawerOpen(open);
    },
    setRaysVisible(visible) {
      rays.setVisible(visible);
      if (visible) rays.rebuild(buildFrameState().spin);
      renderNow(true);
    },
    setQuality(q) {
      engine.setQuality(q);
      renderNow(true);
    },
    renderAtTime(sec) {
      appState.mode = 'film';
      appState.overrides.spin = null;
      appState.overrides.diskTemp = null;
      appState.overrides.diskTurb = null;
      appState.filmTime = Math.max(0, Math.min(FILM_DURATION, sec));
      return renderNow(true);
    },
    applyPreset(name, spinOverride = null) {
      const p = CAMERA_PRESETS[name];
      if (!p) return null;
      appState.mode = 'explore';
      appState.playing = false;
      appState.takeoverBlend = 1.0;
      appState.orbit.r = p.r;
      appState.orbit.theta = p.theta;
      appState.orbit.phi = p.phi;
      appState.orbit.fov = p.fov;
      appState.orbit.spin = spinOverride !== null ? clampSpin(spinOverride) : p.spin;
      appState.orbit.infallBlend = p.infallBlend;
      appState.orbit.diskIntensity = p.diskIntensity;
      appState.orbit.diskOpacity = p.diskOpacity ?? 1.0;
      appState.orbit.diskRadiusFrac = 1.0;
      appState.orbit.skyBoost = p.skyBoost;
      if (rays.isVisible()) rays.rebuild(appState.orbit.spin);
      return renderNow(true);
    },
    renderCustom(overrides) {
      appState.mode = 'explore';
      appState.takeoverBlend = 1.0;
      if (overrides.spin !== undefined) appState.orbit.spin = clampSpin(overrides.spin);
      if (overrides.r !== undefined) appState.orbit.r = overrides.r;
      if (overrides.theta !== undefined) appState.orbit.theta = overrides.theta;
      if (overrides.phi !== undefined) appState.orbit.phi = overrides.phi;
      if (overrides.time !== undefined) appState.exploreTime = overrides.time;
      if (rays.isVisible()) rays.rebuild(appState.orbit.spin);
      return renderNow(true);
    },
  };
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
