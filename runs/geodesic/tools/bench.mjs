import { parseArgs } from 'node:util';
import { openPage } from './session.mjs';

/** Times whole frames of the interactive renderer, waiting for the GPU after each one, for every quality level. */
const { values } = parseArgs({
  options: {
    width: { type: 'string', default: '1920' },
    height: { type: 'string', default: '1080' },
    frames: { type: 'string', default: '60' },
    levels: { type: 'string', default: 'low,medium,high,ultra' },
  },
});
const [width, height, frames] = [values.width, values.height, values.frames].map(Number);
const views = { 'opening view': 16, 'low skim': 27, 'spinning hole': 53, 'last window': 66 };
const { browser, page } = await openPage({ width: 640, height: 360, query: '?still&galaxy=512' });
await page.waitForFunction(() => window.geodesic?.ready, null, { timeout: 300000 });
const device = await page.evaluate(() => {
  const { gl } = window.geodesic.engine;
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'unknown';
});
console.log(`${device}\n${width}x${height}, ${frames} frames per view, median ms (95th percentile)\n`);
console.log(['level', 'pixels', ...Object.keys(views)].map((v) => v.padEnd(18)).join(''));
for (const level of values.levels.split(',')) {
  const cells = [];
  let pixels = '';
  for (const t of Object.values(views)) {
    const result = await page.evaluate(
      ({ level, t, width, height, frames }) => {
        const { engine, filmShot, QUALITY } = window.geodesic;
        const quality = QUALITY[level];
        engine.setSize(width, height, quality.cap);
        const probe = new Uint8Array(4);
        const times = [];
        for (let i = -2; i < frames; i++) {
          const shot = filmShot(t + Math.max(i, 0) / 60);
          const began = performance.now();
          engine.renderFrame(() => shot, quality, i + 2);
          engine.gl.readPixels(0, 0, 1, 1, engine.gl.RGBA, engine.gl.UNSIGNED_BYTE, probe);
          if (i >= 0) times.push(performance.now() - began);
        }
        times.sort((a, b) => a - b);
        return { median: times[times.length >> 1], slow: times[Math.floor(times.length * 0.95)], pixels: `${engine.targets.w}x${engine.targets.h}` };
      },
      { level, t, width, height, frames },
    );
    pixels = result.pixels;
    cells.push(`${result.median.toFixed(1)} (${result.slow.toFixed(1)})`);
  }
  console.log([level, pixels, ...cells].map((v) => v.padEnd(18)).join(''));
}
await browser.close();
