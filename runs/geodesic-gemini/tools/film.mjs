import { spawn, execFileSync } from 'node:child_process';
import { mkdirSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { launchBrowser } from '../../../scripts/browser.mjs';
import { FILM_DURATION } from '../src/timeline.js';

const args = process.argv.slice(2);
const opt = (flag, def) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : def;
};

const outPath = opt('--out', fileURLToPath(new URL('../output/geodesic.mp4', import.meta.url)));
const scorePath = opt('--score', fileURLToPath(new URL('../output/geodesic_score.wav', import.meta.url)));
const fps = Number(opt('--fps', 30));
const [width, height] = opt('--size', '1920x804').split('x').map(Number);
const startSec = Number(opt('--start', 0));
const duration = Number(opt('--duration', FILM_DURATION));
const quality = opt('--quality', 'cinema');
const crf = opt('--crf', '18');
const preset = opt('--preset', 'medium');
const softwareGl = args.includes('--swiftshader') || (process.platform === 'linux' && !args.includes('--hardware-gl'));

const outDir = fileURLToPath(new URL('../output/', import.meta.url));
mkdirSync(outDir, { recursive: true });

if (!existsSync(scorePath) || args.includes('--rebuild-score')) {
  execFileSync(
    process.execPath,
    [fileURLToPath(new URL('./render_score.mjs', import.meta.url)), '--out', scorePath, '--duration', String(FILM_DURATION)],
    { stdio: 'inherit' },
  );
}

const chromeArgs = softwareGl
  ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist']
  : ['--use-gl=angle', '--enable-webgl', '--ignore-gpu-blocklist'];

const browser = await launchBrowser({ headless: true, args: chromeArgs });

try {
  const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(`console.error: ${m.text()}`);
  });

  await page.goto(new URL('../index.html?film=1', import.meta.url).href);
  await page.waitForFunction(() => window.GEODESIC && window.GEODESIC.ready, null, { timeout: 120000 });
  await page.evaluate((q) => {
    window.GEODESIC.stopLoop();
    window.GEODESIC.setHudVisible(false);
    window.GEODESIC.setQuality(q);
  }, quality);

  const totalFrames = Math.round(duration * fps);
  const ffmpegBin = process.env.FFMPEG || 'ffmpeg';
  const ffArgs = [
    '-y',
    '-loglevel', 'error',
    '-f', 'image2pipe',
    '-vcodec', 'mjpeg',
    '-framerate', String(fps),
    '-i', '-',
    '-ss', String(startSec),
    '-t', String(duration),
    '-i', scorePath,
    '-map', '0:v:0',
    '-map', '1:a:0',
    '-c:v', 'libx264',
    '-preset', preset,
    '-crf', String(crf),
    '-pix_fmt', 'yuv420p',
    '-c:a', 'aac',
    '-b:a', '256k',
    '-ar', '48000',
    '-ac', '2',
    '-movflags', '+faststart',
    '-shortest',
    outPath,
  ];

  const ff = spawn(ffmpegBin, ffArgs, { stdio: ['pipe', 'inherit', 'inherit'] });
  const ffDone = new Promise((resolve, reject) => {
    ff.on('error', reject);
    ff.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited ${code}`))));
  });

  const tStart = Date.now();
  for (let frame = 0; frame < totalFrames; frame++) {
    const t = startSec + frame / fps;
    await page.evaluate((sec) => {
      window.GEODESIC.renderAtTime(sec);
    }, t);
    const buf = await page.screenshot({ type: 'jpeg', quality: 94, timeout: 600000 });
    if (!ff.stdin.write(buf)) {
      await new Promise((resolve) => ff.stdin.once('drain', resolve));
    }
    if ((frame + 1) % 150 === 0 || frame + 1 === totalFrames) {
      const elapsed = (Date.now() - tStart) / 1000;
      const msPerFrame = (elapsed * 1000) / (frame + 1);
      console.log(`Rendered ${frame + 1}/${totalFrames} frames (${msPerFrame.toFixed(1)} ms/frame, ${elapsed.toFixed(1)}s elapsed)`);
    }
  }

  ff.stdin.end();
  await ffDone;

  if (errors.length) {
    throw new Error(errors.join('\n'));
  }
  console.log(`Wrote ${outPath}: ${totalFrames} frames, ${duration.toFixed(2)}s @ ${fps} fps (${width}x${height})`);
} finally {
  await browser.close();
}
