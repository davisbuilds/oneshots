import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { renderScore, SAMPLE_RATE } from '../src/audio/score.js';

/** Writes the score as 24-bit stereo WAV. No clock, no randomness beyond fixed seeds: the same bytes every time. */
const path = resolve(process.argv[2] ?? join(import.meta.dirname, '../output/geodesic_score.wav'));
const began = performance.now();
const [left, right] = await renderScore();
const bytes = left.length * 6;
const wav = Buffer.alloc(44 + bytes);
wav.write('RIFF', 0);
wav.writeUInt32LE(36 + bytes, 4);
wav.write('WAVEfmt ', 8);
wav.writeUInt32LE(16, 16);
wav.writeUInt16LE(1, 20);
wav.writeUInt16LE(2, 22);
wav.writeUInt32LE(SAMPLE_RATE, 24);
wav.writeUInt32LE(SAMPLE_RATE * 6, 28);
wav.writeUInt16LE(6, 32);
wav.writeUInt16LE(24, 34);
wav.write('data', 36);
wav.writeUInt32LE(bytes, 40);
for (let i = 0; i < left.length; i++) {
  wav.writeIntLE(Math.round(Math.max(-1, Math.min(1, left[i])) * 8388607), 44 + i * 6, 3);
  wav.writeIntLE(Math.round(Math.max(-1, Math.min(1, right[i])) * 8388607), 47 + i * 6, 3);
}
mkdirSync(dirname(path), { recursive: true });
writeFileSync(path, wav);
const digest = createHash('sha256').update(wav).digest('hex');
console.log(`Wrote ${path}: ${left.length} samples, ${(left.length / SAMPLE_RATE).toFixed(3)} s, sha256 ${digest.slice(0, 16)}, ${((performance.now() - began) / 1000).toFixed(1)} s`);
