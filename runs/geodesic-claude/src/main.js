import { Engine, orientation } from './engine/engine.js';
import { Foreground } from './engine/foreground.js';
import { aimAtMoon } from './film/orbit.js';
import { BASE_SHOT } from './film/shot.js';
import { CHAPTERS, CUES, DURATION, SHUTTER, filmQuality, filmShot } from './film/timeline.js';
import { Observatory, QUALITY } from './ui/observatory.js';

const params = new URLSearchParams(location.search);
const still = params.has('still');
const canvas = document.getElementById('view');

function fail(text) {
  const boot = document.getElementById('boot');
  boot.classList.add('failed');
  document.getElementById('boot-text').textContent = text;
}

/**
 * ?still leaves the page's own loop off, so tools can ask for exact frames.
 * ?galaxy=N sets the size of each face of the baked sky.
 */
async function boot() {
  let engine;
  try {
    engine = new Engine(canvas, { galaxySize: Number(params.get('galaxy')) || 1024 });
  } catch {
    fail('Geodesic needs WebGL 2 with floating-point render targets. Turn on hardware acceleration in this browser, or open the page in a current version of Chrome, Edge, Firefox or Safari.');
    return;
  }
  const api = { engine, BASE_SHOT, CHAPTERS, CUES, DURATION, QUALITY, filmShot, orientation, aimAtMoon, ready: false };
  window.geodesic = api;

  /** Renders film frame i exactly: the only inputs are the frame number, the frame rate and the sample count. */
  api.renderFilmFrame = (index, { fps, samples }) => {
    const t = index / fps;
    return engine.renderFrame((x) => filmShot(t + ((x - 0.5) * SHUTTER) / fps), filmQuality(filmShot(t), samples), index);
  };

  const began = performance.now();
  const fill = document.getElementById('boot-fill');
  await engine.bake((f) => (fill.style.transform = `scaleX(${f})`));
  const foreground = new Foreground(engine);
  engine.attachForeground(foreground);
  api.bakeMs = performance.now() - began;
  if (still) document.body.dataset.mode = 'still';
  else {
    api.observatory = new Observatory(engine, foreground);
    api.observatory.start();
  }
  api.ready = true;
}

boot();
