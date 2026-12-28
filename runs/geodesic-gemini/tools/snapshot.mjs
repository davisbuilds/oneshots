import { mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { launchBrowser } from '../../../scripts/browser.mjs';

const args = process.argv.slice(2);
const opt = (flag, def) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : def;
};

const outName = opt('--out', '01_schwarzschild_baseline.webp');
const width = Number(opt('--width', 1200));
const height = Number(opt('--height', 502));
const spin = Number(opt('--spin', 0.0));
const time = opt('--time', null);
const preset = opt('--preset', null);
const hud = opt('--hud', '0') === '1';
const rays = opt('--rays', '0') === '1';
const crop = opt('--crop', null);
const outDir = opt('--dir', fileURLToPath(new URL('../process/snapshots/', import.meta.url)));

mkdirSync(outDir, { recursive: true });
const pngPath = `${outDir}/${outName.replace(/\.webp$/i, '.png')}`;
const webpPath = `${outDir}/${outName}`;

const browser = await launchBrowser({
  headless: true,
  args: ['--use-gl=angle', '--enable-webgl', '--ignore-gpu-blocklist'],
});

try {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => {
    errors.push(`pageerror: ${e.message}`);
    console.error(`pageerror: ${e.message}`);
  });
  page.on('console', (m) => {
    if (m.type() === 'error') {
      errors.push(`console.error: ${m.text()}`);
      console.error(`console.error: ${m.text()}`);
    }
  });

  await page.goto(new URL('../index.html?still=1', import.meta.url).href);
  await page.waitForFunction(() => window.GEODESIC && window.GEODESIC.ready, null, { timeout: 60000 });

  await page.evaluate(({ spinVal, timeVal, presetVal, showHud, showRays }) => {
    const app = window.GEODESIC;
    if (app.setHudVisible) app.setHudVisible(showHud);
    if (app.setRaysVisible) app.setRaysVisible(showRays);
    if (timeVal !== null && app.renderAtTime) {
      app.renderAtTime(Number(timeVal));
    } else if (presetVal && app.applyPreset) {
      app.applyPreset(presetVal, spinVal);
    } else if (app.renderCustom) {
      app.renderCustom({ spin: spinVal });
    }
  }, { spinVal: spin, timeVal: time, presetVal: preset, showHud: hud, showRays: rays });

  await page.waitForTimeout(80);
  await page.screenshot({ path: pngPath, type: 'png' });

  let sourcePng = pngPath;
  const croppedPng = `${outDir}/${outName.replace(/\.webp$/i, '.crop.png')}`;
  if (crop) {
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', pngPath, '-vf', `crop=${crop}`, croppedPng]);
    sourcePng = croppedPng;
  }
  execFileSync('cwebp', ['-quiet', '-q', '90', sourcePng, '-o', webpPath]);
  execFileSync('rm', ['-f', pngPath, croppedPng]);

  if (errors.length) {
    throw new Error(errors.join('\n'));
  }
  console.log(`Captured ${webpPath} (${width}x${height})`);
} finally {
  await browser.close();
}
