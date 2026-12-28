import { mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { openStage } from './stage.mjs';

const args = process.argv.slice(2);
const opt = (flag, def) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : def;
};
const times = opt('--t', '5').split(',').flatMap((s) => {
  const m = /^([\d.]+)-([\d.]+)x(\d+)$/.exec(s);
  if (!m) return [Number(s)];
  const [a, b, n] = m.slice(1).map(Number);
  return Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1));
});
const [width, height] = opt('--size', '1200x502').split('x').map(Number);
const samples = Number(opt('--samples', 4));
const quality = opt('--quality', 'high');
const out = path.resolve(opt('--out', fileURLToPath(new URL('../output/shots', import.meta.url))));
const sheet = opt('--sheet', '');
const cols = Number(opt('--cols', 2));
const cellWidth = Number(opt('--cell', 800));
const params = JSON.parse(opt('--params', '{}'));
const rig = JSON.parse(opt('--rig', '{}'));
const hud = args.includes('--titles');
const crop = opt('--crop', '');
mkdirSync(out, { recursive: true });

const stage = await openStage({ width, height, quality, titles: hud, params, rig });
const { errors } = stage;
try {
  const files = [];
  for (const t of times) {
    const a = Date.now();
    const r = await stage.shot(t, { samples, adaptive: samples > 1 });
    const name = path.join(out, `t${t.toFixed(2).padStart(6, '0')}.png`);
    writeFileSync(name, r.png);
    files.push(name);
    console.log(`${t.toFixed(2)} s: ${((Date.now() - a) / r.samples).toFixed(1)} ms x ${r.samples}`);
  }
  if (crop) {
    for (const f of files) execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-i', f, '-vf', `crop=${crop}`, f.replace('.png', '.crop.png')]);
  }
  if (sheet) {
    const rows = Math.ceil(files.length / cols);
    const list = path.join(out, 'list.txt');
    writeFileSync(list, files.map((f) => `file '${f}'\nduration 1`).join('\n'));
    execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'concat', '-safe', '0', '-i', list, '-vf', `scale=${cellWidth}:-2:flags=lanczos,tile=${cols}x${rows}:padding=6:color=0x202020`, '-frames:v', '1', path.join(out, 'sheet.png')]);
    execFileSync('cwebp', ['-quiet', '-q', opt('--q', '84'), path.join(out, 'sheet.png'), '-o', path.resolve(sheet)]);
    rmSync(list);
    console.log(`sheet ${sheet}`);
  }
} finally {
  await stage.close();
}
if (errors.length) {
  console.error([...new Set(errors)].join('\n---\n'));
  process.exitCode = 1;
}
