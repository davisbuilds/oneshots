import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import '../vendor/three.global.js';

export const SAMPLE_RATE = 48000;

export async function renderWav(file) {
  const { renderScore } = await import('../src/audio/score.js');
  const { scoreCues } = await import('../src/audio/cues.js');
  const { DURATION } = await import('../src/timeline.js');
  const started = Date.now();
  const { left, right } = renderScore({ sampleRate: SAMPLE_RATE, duration: DURATION, cues: scoreCues() });
  const frames = left.length;
  const data = Buffer.alloc(44 + frames * 6);
  data.write('RIFF', 0);
  data.writeUInt32LE(36 + frames * 6, 4);
  data.write('WAVEfmt ', 8);
  data.writeUInt32LE(16, 16);
  data.writeUInt16LE(1, 20);
  data.writeUInt16LE(2, 22);
  data.writeUInt32LE(SAMPLE_RATE, 24);
  data.writeUInt32LE(SAMPLE_RATE * 6, 28);
  data.writeUInt16LE(6, 32);
  data.writeUInt16LE(24, 34);
  data.write('data', 36);
  data.writeUInt32LE(frames * 6, 40);
  let o = 44;
  for (let i = 0; i < frames; i++) {
    data.writeIntLE(Math.round(left[i] * 8388607), o, 3);
    data.writeIntLE(Math.round(right[i] * 8388607), o + 3, 3);
    o += 6;
  }
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, data);
  console.log(`score ${frames / SAMPLE_RATE} s in ${((Date.now() - started) / 1000).toFixed(1)} s -> ${path.basename(file)}`);
  return file;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (process.argv[2]?.startsWith('-')) {
    console.log('Usage: node tools/render_score.mjs [score.wav]');
    process.exit(process.argv[2] === '--help' ? 0 : 2);
  }
  await renderWav(process.argv[2] ? path.resolve(process.argv[2]) : fileURLToPath(new URL('../output/cartography_of_light_score.wav', import.meta.url)));
}
