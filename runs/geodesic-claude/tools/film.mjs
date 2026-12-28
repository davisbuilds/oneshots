import { createHash } from 'node:crypto';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { openPage, outputRoot, run, runRoot } from './session.mjs';

/**
 * Frame-locked film renderer. The page's own loop is stopped; frame i is the
 * engine evaluated at i / fps, so wall-clock speed cannot affect the picture.
 * Frames go to H.264 in closed two-second segments that are joined without
 * re-encoding, which makes a long render resumable.
 */
const { values } = parseArgs({
  options: {
    width: { type: 'string', default: '1920' },
    height: { type: 'string', default: '804' },
    fps: { type: 'string', default: '30' },
    samples: { type: 'string', default: '4' },
    from: { type: 'string', default: '0' },
    to: { type: 'string' },
    crf: { type: 'string', default: '15' },
    preset: { type: 'string', default: 'slow' },
    galaxy: { type: 'string', default: '1024' },
    workers: { type: 'string', default: '1' },
    audio: { type: 'string', default: join(outputRoot, 'geodesic_score.wav') },
    silent: { type: 'boolean', default: false },
    out: { type: 'string', default: join(outputRoot, 'geodesic.mp4') },
  },
});
const [width, height, fps, samples] = [values.width, values.height, values.fps, values.samples].map(Number);
const SEGMENT_SECONDS = 2;

const settings = { width, height, fps, samples, crf: values.crf, preset: values.preset, galaxy: values.galaxy };
const page0 = readFileSync(join(runRoot, 'index.html'));
const key = createHash('sha256').update(page0).update(JSON.stringify(settings)).digest('hex').slice(0, 12);
const cache = join(outputRoot, 'segments', key);
mkdirSync(cache, { recursive: true });
writeFileSync(join(cache, 'settings.json'), `${JSON.stringify(settings, null, 2)}\n`);

function encoder(path) {
  const child = spawn(
    'ffmpeg',
    [
      '-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'png', '-i', '-',
      '-vf', 'scale=out_color_matrix=bt709:out_range=tv:flags=accurate_rnd+full_chroma_int,format=yuv420p',
      '-c:v', 'libx264', '-preset', values.preset, '-crf', values.crf, '-tune', 'film',
      '-g', String(fps * SEGMENT_SECONDS), '-flags', '+cgop', '-video_track_timescale', String(fps * 512),
      '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-color_range', 'tv', '-f', 'mp4', path,
    ],
    { stdio: ['pipe', 'inherit', 'inherit'] },
  );
  const closed = new Promise((ok, fail) => {
    child.on('error', fail);
    child.on('close', (code) => (code === 0 ? ok() : fail(new Error(`ffmpeg exited ${code}`))));
  });
  return {
    write: (buffer) => new Promise((ok) => (child.stdin.write(buffer) ? ok() : child.stdin.once('drain', ok))),
    end: () => {
      child.stdin.end();
      return closed;
    },
  };
}

const opened = await openPage({ width: 320, height: 180, query: `?still&galaxy=${values.galaxy}` });
const duration = await opened.page.evaluate(() => window.geodesic.DURATION);
const first = Math.round(Number(values.from) * fps);
const last = Math.round(Number(values.to ?? duration) * fps);
const size = fps * SEGMENT_SECONDS;
const jobs = [];
for (let start = first; start < last; start += size) {
  const end = Math.min(start + size, last);
  jobs.push({ start, end, path: join(cache, `${String(start).padStart(5, '0')}-${String(end).padStart(5, '0')}.mp4`) });
}
const pending = jobs.filter((j) => !existsSync(j.path));
const total = pending.reduce((n, j) => n + j.end - j.start, 0);
console.log(`${last - first} frames at ${width}x${height}, ${samples} samples; ${total} to render; cache ${key}`);

let done = 0;
const began = Date.now();
async function worker(session) {
  const { page, browser, problems } = session;
  try {
    await page.waitForFunction(() => window.geodesic?.ready, null, { timeout: 300000 });
    await page.evaluate(({ width, height }) => window.geodesic.engine.setSize(width, height, 1), { width, height });
    for (let job = pending.shift(); job; job = pending.shift()) {
      const partial = `${job.path}.part`;
      const out = encoder(partial);
      for (let i = job.start; i < job.end; i++) {
        const url = await page.evaluate(
          ({ i, fps, samples }) => {
            window.geodesic.renderFilmFrame(i, { fps, samples });
            return window.geodesic.engine.renderer.domElement.toDataURL('image/png');
          },
          { i, fps, samples },
        );
        await out.write(Buffer.from(url.slice(url.indexOf(',') + 1), 'base64'));
        done += 1;
      }
      await out.end();
      renameSync(partial, job.path);
      const spent = (Date.now() - began) / 1000;
      console.log(`${job.end}/${last}  ${(spent / done).toFixed(2)} s/frame  ${((spent / done) * (total - done) / 60).toFixed(1)} min left`);
    }
    const errors = problems.filter((p) => !p.includes('GPU stall due to ReadPixels'));
    if (errors.length) throw new Error(errors.join('\n').slice(0, 4000));
  } finally {
    await browser.close();
  }
}
if (total) {
  const extra = Math.max(0, Math.min(Number(values.workers), pending.length) - 1);
  const others = await Promise.all(Array.from({ length: extra }, () => openPage({ width: 320, height: 180, query: `?still&galaxy=${values.galaxy}` })));
  await Promise.all([opened, ...others].map(worker));
} else {
  await opened.browser.close();
}

const list = join(cache, 'list.txt');
writeFileSync(list, jobs.map((j) => `file '${j.path}'\n`).join(''));
const audio = !values.silent && existsSync(values.audio);
if (!audio && !values.silent) console.log(`No score at ${values.audio}; writing a silent film. Run tools/score.mjs first.`);
const seconds = (last - first) / fps;
await run('ffmpeg', [
  '-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list,
  ...(audio ? ['-ss', String(first / fps), '-t', String(seconds), '-i', values.audio] : []),
  '-map', '0:v:0', ...(audio ? ['-map', '1:a:0', '-c:a', 'aac', '-b:a', '320k', '-ar', '48000', '-ac', '2'] : []),
  '-c:v', 'copy', '-movflags', '+faststart', '-metadata', 'title=GEODESIC', resolve(values.out),
]);
console.log(`Wrote ${resolve(values.out)}`);
