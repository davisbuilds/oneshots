import { Engine, orientation } from './engine/engine.js';
import { Foreground } from './engine/foreground.js';
import { aimAtMoon } from './film/orbit.js';
import { BASE_SHOT } from './film/shot.js';
import { CHAPTERS, CUES, DURATION, SHUTTER, filmQuality, filmShot } from './film/timeline.js';

const canvas = document.getElementById('view');
const params = new URLSearchParams(location.search);
const engine = new Engine(canvas, { galaxySize: Number(params.get('galaxy')) || 1024 });
window.geodesic = { engine, BASE_SHOT, CHAPTERS, CUES, DURATION, filmShot, orientation, aimAtMoon, ready: false };
/** Renders film frame i exactly: the only inputs are the frame number, the frame rate and the sample count. */
window.geodesic.renderFilmFrame = (index, { fps, samples }) => {
  const t = index / fps;
  return engine.renderFrame((x) => filmShot(t + ((x - 0.5) * SHUTTER) / fps), filmQuality(filmShot(t), samples), index);
};
const t0 = performance.now();
engine.bake((f) => (window.geodesic.progress = [f, performance.now() - t0])).then(() => {
  engine.attachForeground(new Foreground(engine));
  window.geodesic.ready = true;
  window.geodesic.bakeMs = performance.now() - t0;
});
