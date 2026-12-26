import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { openPage } from './session.mjs';

/** Writes selected film frames as PNG files, rendered exactly as the film renders them. Times are seconds or from:to:step. */
const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    out: { type: 'string', default: 'output/strip' },
    width: { type: 'string', default: '960' },
    height: { type: 'string', default: '402' },
    samples: { type: 'string', default: '2' },
    galaxy: { type: 'string', default: '1024' },
  },
});
const FPS = 30;
const frames = positionals.flatMap((text) => {
  const [from, to = from, step = 1] = text.split(':').map(Number);
  return Array.from({ length: Math.floor((to - from) / step + 1e-6) + 1 }, (_, i) => Math.round((from + i * step) * FPS));
});
const [width, height, samples] = [values.width, values.height, values.samples].map(Number);
const folder = resolve(values.out);
mkdirSync(folder, { recursive: true });
const { browser, page, problems } = await openPage({ width: 320, height: 180, query: `?still&galaxy=${values.galaxy}` });
try {
  await page.waitForFunction(() => window.geodesic?.ready, null, { timeout: 300000 });
  await page.evaluate(({ width, height }) => window.geodesic.engine.setSize(width, height, 1), { width, height });
  for (const i of frames) {
    const url = await page.evaluate(
      ({ i, fps, samples }) => {
        window.geodesic.renderFilmFrame(i, { fps, samples });
        return window.geodesic.engine.renderer.domElement.toDataURL('image/png');
      },
      { i, fps: FPS, samples },
    );
    writeFileSync(join(folder, `${(i / FPS).toFixed(2).padStart(5, '0')}.png`), Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
  }
  const errors = problems.filter((p) => !p.includes('GPU stall due to ReadPixels'));
  if (errors.length) console.log(errors.join('\n').slice(0, 4000));
} finally {
  await browser.close();
}
console.log(`${frames.length} frames in ${folder}`);
