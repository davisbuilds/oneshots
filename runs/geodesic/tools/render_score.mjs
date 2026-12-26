import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { FILM_DURATION } from '../src/timeline.js';
import { synthesizeScoreStereo } from '../src/audio.js';

const args = process.argv.slice(2);
const opt = (flag, def) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : def;
};

const sampleRate = Number(opt('--rate', 48000));
const duration = Number(opt('--duration', FILM_DURATION));
const outPath = opt('--out', fileURLToPath(new URL('../output/geodesic_score.wav', import.meta.url)));

function encodeWav16Stereo(left, right, sr) {
  const numFrames = left.length;
  const numChannels = 2;
  const bytesPerSample = 2;
  const dataSize = numFrames * numChannels * bytesPerSample;
  const buffer = Buffer.alloc(44 + dataSize);

  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(numChannels, 22);
  buffer.writeUInt32LE(sr, 24);
  buffer.writeUInt32LE(sr * numChannels * bytesPerSample, 28);
  buffer.writeUInt16LE(numChannels * bytesPerSample, 32);
  buffer.writeUInt16LE(16, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);

  let offset = 44;
  for (let i = 0; i < numFrames; i++) {
    const l = Math.max(-1, Math.min(1, left[i]));
    const r = Math.max(-1, Math.min(1, right[i]));
    buffer.writeInt16LE(Math.round(l * 32767), offset);
    buffer.writeInt16LE(Math.round(r * 32767), offset + 2);
    offset += 4;
  }
  return buffer;
}

const t0 = Date.now();
const { left, right } = synthesizeScoreStereo(sampleRate, duration);
const wav = encodeWav16Stereo(left, right, sampleRate);
mkdirSync(fileURLToPath(new URL('../output/', import.meta.url)), { recursive: true });
writeFileSync(outPath, wav);

let sumSq = 0;
let peak = 0;
for (let i = 0; i < left.length; i++) {
  const v = Math.max(Math.abs(left[i]), Math.abs(right[i]));
  if (v > peak) peak = v;
  sumSq += 0.5 * (left[i] * left[i] + right[i] * right[i]);
}
const rmsDb = 20 * Math.log10(Math.max(1e-9, Math.sqrt(sumSq / left.length)));
console.log(
  `Wrote ${outPath} (${wav.length.toLocaleString()} bytes, ${duration.toFixed(2)}s @ ${sampleRate} Hz, peak=${peak.toFixed(3)}, rms=${rmsDb.toFixed(1)} dBFS, ${Date.now() - t0}ms)`,
);
