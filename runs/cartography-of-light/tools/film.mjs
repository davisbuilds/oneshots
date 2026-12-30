import { spawn, execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync, renameSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { openStage } from './stage.mjs';
import { renderWav } from './render_score.mjs';
import { DURATION, FPS, PHASES, TRANSITIONS } from '../src/timeline.js';

const HELP = `Cartography of Light, film tool

  node tools/film.mjs                     final film: 1920x804, cinema quality, with score
  node tools/film.mjs --quick             fast low-resolution pass of the whole film
  node tools/film.mjs --strip all         one filmstrip per transition
  node tools/film.mjs --strip limb        one transition: breakout, veil, downbeam, limb, window
  node tools/film.mjs --contact           contact sheet of the six phases

  --size WxH        frame size
  --samples N       least sub-frames per frame over a 180 degree shutter (raised automatically on fast moves)
  --quality NAME    low, medium, high, cinema
  --crf N           x264 quality
  --from S --to S   render only this range, in seconds
  --frames N        frames per strip or contact sheet
  --cell PX         cell width in strips and sheets
  --cols N          columns in strips
  --out PATH        output file, or folder for strips
  --fresh           ignore segments left by an interrupted render
  --silent          leave the score out`;

const args = process.argv.slice(2);
if (args.includes('--help')) {
  console.log(HELP);
  process.exit(0);
}
const has = (f) => args.includes(f);
const opt = (f, d) => (has(f) ? args[args.indexOf(f) + 1] : d);
const root = fileURLToPath(new URL('../', import.meta.url));
const output = path.join(root, 'output');
mkdirSync(output, { recursive: true });

const quick = has('--quick');
const still = has('--strip') || has('--contact');
const [width, height] = opt('--size', quick ? '960x402' : still ? '1280x536' : '1920x804').split('x').map(Number);
const quality = opt('--quality', quick ? 'medium' : 'cinema');
const samples = Number(opt('--samples', quick ? 3 : 16));
const crf = opt('--crf', quick ? '22' : '16');

execFileSync(process.execPath, [path.join(root, 'tools/build.mjs')], { stdio: 'inherit' });

const run = (cmd, list) => execFileSync(cmd, ['-y', '-loglevel', 'error', ...list]);

async function sheet(stage, times, file, cols, cell) {
  const dir = path.join(output, `.sheet-${process.pid}`);
  mkdirSync(dir, { recursive: true });
  let i = 0;
  for (const t of times) writeFileSync(path.join(dir, `${String(i++).padStart(3, '0')}.png`), (await stage.shot(t, { samples })).png);
  const rows = Math.ceil(times.length / cols);
  const png = path.join(dir, 'sheet.png');
  run('ffmpeg', ['-framerate', '1', '-i', path.join(dir, '%03d.png'), '-vf', `scale=${cell}:-2:flags=lanczos,tile=${cols}x${rows}:padding=4:color=0x101010`, '-frames:v', '1', png]);
  execFileSync('cwebp', ['-quiet', '-q', '86', png, '-o', file]);
  rmSync(dir, { recursive: true });
  console.log(file);
}

async function strips() {
  const name = opt('--strip', 'all');
  const list = name === 'all' ? TRANSITIONS : TRANSITIONS.filter((x) => x.id === name);
  if (!list.length) throw new Error(`Unknown transition ${name}`);
  const dir = path.resolve(opt('--out', output));
  mkdirSync(dir, { recursive: true });
  const n = Number(opt('--frames', 8));
  const stage = await openStage({ width, height, quality });
  try {
    for (const x of list) {
      const a = x.start - 0.25;
      const b = x.end + 0.25;
      const times = Array.from({ length: n }, (_, i) => Math.round((a + ((b - a) * i) / (n - 1)) * FPS) / FPS);
      const cols = Number(opt('--cols', n > 5 ? Math.ceil(n / 2) : n));
      await sheet(stage, times, path.join(dir, `strip-${TRANSITIONS.indexOf(x) + 1}-${x.id}.webp`), cols, Number(opt('--cell', 480)));
    }
    if (stage.errors.length) throw new Error(stage.errors.join('\n'));
  } finally {
    await stage.close();
  }
}

async function contact() {
  const n = Number(opt('--frames', 18));
  const per = Math.max(1, Math.round(n / 6));
  const times = PHASES.flatMap((p) => Array.from({ length: per }, (_, i) => {
    const pad = p.id === 'core' ? 2.2 : 1.2;
    const last = p.id === 'prism' ? 101.6 : p.end - 0.8;
    return per === 1 ? (p.start + p.end) / 2 : p.start + pad + ((last - p.start - pad) * i) / (per - 1);
  }));
  const stage = await openStage({ width, height, quality, titles: has('--titles') });
  try {
    await sheet(stage, times, path.resolve(opt('--out', path.join(output, 'contact.webp'))), per === 1 ? 2 : per, Number(opt('--cell', 640)));
    if (stage.errors.length) throw new Error(stage.errors.join('\n'));
  } finally {
    await stage.close();
  }
}

function encoder(file) {
  const child = spawn('ffmpeg', [
    '-y', '-loglevel', 'error', '-f', 'image2pipe', '-c:v', 'png', '-framerate', String(FPS), '-i', '-',
    '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
    '-c:v', 'libx264', '-preset', quick ? 'veryfast' : 'slow', '-crf', String(crf), '-profile:v', 'high', '-g', String(FPS * 2), '-bf', '2', '-aq-mode', '3',
    '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-color_range', 'tv', '-video_track_timescale', '30000', file,
  ], { stdio: ['pipe', 'inherit', 'inherit'] });
  const done = new Promise((resolve, reject) => {
    child.on('error', reject);
    child.on('exit', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exited with ${code}`))));
  });
  return {
    write: (png) => new Promise((resolve, reject) => child.stdin.write(png, (e) => (e ? reject(e) : resolve()))),
    end: () => { child.stdin.end(); return done; },
  };
}

async function film() {
  const first = Math.round(Number(opt('--from', 0)) * FPS);
  const last = Math.round(Number(opt('--to', DURATION)) * FPS);
  const whole = first === 0 && last === DURATION * FPS;
  const name = quick ? 'cartography_of_light_quick' : 'cartography_of_light';
  const target = path.resolve(opt('--out', path.join(output, whole ? `${name}.mp4` : `${name}_${first}-${last}.mp4`)));
  const code = ['dist/cartography.js', 'style.css', 'index.html'].map((f) => readFileSync(path.join(root, f)));
  const key = createHash('sha256').update(Buffer.concat(code)).update([width, height, quality, samples, crf].join()).digest('hex').slice(0, 12);
  const dir = path.join(output, `segments-${key}`);
  if (has('--fresh')) rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  const SEGMENT = FPS * 4;
  const parts = [];
  for (let a = first; a < last; a += SEGMENT) parts.push({ a, b: Math.min(last, a + SEGMENT) });
  const started = Date.now();
  let done = 0;
  let stage = null;
  try {
    for (const p of parts) {
      p.file = path.join(dir, `${String(p.a).padStart(5, '0')}-${String(p.b).padStart(5, '0')}.mp4`);
      if (existsSync(p.file)) continue;
      stage ??= await openStage({ width, height, quality, titles: true });
      const partial = p.file.replace('.mp4', '.part.mp4');
      const enc = encoder(partial);
      let most = 0;
      for (let f = p.a; f < p.b; f++) {
        const s = await stage.shot(f / FPS, { samples, frame: f });
        most = Math.max(most, s.samples);
        await enc.write(s.png);
        done += 1;
      }
      await enc.end();
      if (stage.errors.length) throw new Error(stage.errors.join('\n'));
      renameSync(partial, p.file);
      const rate = (Date.now() - started) / done;
      console.log(`${(p.b / FPS).toFixed(1)} s, ${(rate / 1000).toFixed(2)} s per frame, up to ${most} sub-frames, ${(((last - p.b) * rate) / 60000).toFixed(1)} min left`);
    }
  } finally {
    await stage?.close();
  }
  const list = path.join(dir, 'list.txt');
  writeFileSync(list, parts.map((p) => `file '${p.file}'`).join('\n'));
  const input = ['-f', 'concat', '-safe', '0', '-i', list];
  if (has('--silent')) run('ffmpeg', [...input, '-c', 'copy', '-movflags', '+faststart', target]);
  else {
    const wav = path.join(output, 'cartography_of_light_score.wav');
    await renderWav(wav);
    run('ffmpeg', [...input, '-ss', String(first / FPS), '-t', String((last - first) / FPS), '-i', wav, '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '320k', '-ar', '48000', '-ac', '2', '-movflags', '+faststart', target]);
  }
  console.log(`${target}, ${last - first} frames in ${((Date.now() - started) / 60000).toFixed(1)} min`);
}

if (has('--strip')) await strips();
else if (has('--contact')) await contact();
else await film();
