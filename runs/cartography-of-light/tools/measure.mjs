import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { launchBrowser } from '../../../scripts/browser.mjs';

const args = process.argv.slice(2);
if (args.includes('--help')) {
  console.log(`Frame times of the live page while it plays

  node tools/measure.mjs                     1440x900 at pixel ratio 1
  node tools/measure.mjs 1440x900 2          the same window on a high-density screen`);
  process.exit(0);
}
const [width, height] = (args[0] ?? '1440x900').split('x').map(Number);
const deviceScaleFactor = Number(args[1] ?? 1);
const TIMES = [3, 8, 13, 16, 20, 26, 31, 33.5, 38, 42, 47, 51, 56, 63, 66, 69, 73, 78, 81, 84, 86.5, 90, 95, 101];

const browser = await launchBrowser({ headless: true, args: ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor });
await page.goto(pathToFileURL(resolve(import.meta.dirname, '../index.html')).href);
await page.waitForFunction(() => globalThis.CARTOGRAPHY?.ready, null, { timeout: 120000 });
console.log(await page.evaluate(() => {
  const gl = CARTOGRAPHY.engine.renderer.getContext();
  const info = gl.getExtension('WEBGL_debug_renderer_info');
  return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : 'unknown GPU';
}));
await page.click('#silent');

const rows = [];
for (const t of TIMES) {
  const row = await page.evaluate(async (time) => {
    const app = CARTOGRAPHY;
    app.seek(time);
    if (!app.playing()) app.toggle();
    const gaps = [];
    const start = performance.now();
    let last = start;
    while (performance.now() - start < 2200) {
      await new Promise(requestAnimationFrame);
      const now = performance.now();
      gaps.push(now - last);
      last = now;
    }
    const settled = gaps.slice(Math.floor(gaps.length * 0.45)).sort((a, b) => a - b);
    return {
      t: time,
      mean: settled.reduce((a, b) => a + b, 0) / settled.length,
      p95: settled[Math.floor(settled.length * 0.95)],
      gpu: app.pacer.gpuTime(),
      scale: app.pacer.scale,
    };
  }, t);
  rows.push(row);
  console.log(`${String(t).padStart(5)} s  mean ${row.mean.toFixed(1)} ms  p95 ${row.p95.toFixed(1)} ms  GPU ${row.gpu.toFixed(1)} ms  internal scale ${row.scale.toFixed(2)}`);
}
const range = (key, digits) => `${Math.min(...rows.map((r) => r[key])).toFixed(digits)} to ${Math.max(...rows.map((r) => r[key])).toFixed(digits)}`;
console.log(`${width}x${height} at pixel ratio ${deviceScaleFactor}: mean ${range('mean', 1)} ms, p95 ${range('p95', 1)} ms, GPU ${range('gpu', 1)} ms, internal scale ${range('scale', 2)}`);
await browser.close();
