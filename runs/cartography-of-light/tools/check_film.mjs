import { execFileSync, spawnSync } from 'node:child_process';
import { statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { DURATION, FPS, PHASES } from '../src/timeline.js';

if (process.argv.includes('--help')) {
  console.log('Usage: node tools/check_film.mjs [film.mp4] [score.wav]\n\nChecks the finished film and score: format, exact frame count, sync, loudness, silence, black and frozen stretches, sudden jumps.');
  process.exit(0);
}
const output = fileURLToPath(new URL('../output/', import.meta.url));
const [film = path.join(output, 'cartography_of_light.mp4'), score = path.join(output, 'cartography_of_light_score.wav')] = process.argv.slice(2);

let failed = 0;
let total = 0;
const check = (name, ok, detail = '') => {
  total += 1;
  if (!ok) failed += 1;
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? `, ${detail}` : ''}`);
};
const probe = (file, ...extra) => JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', ...extra, '-of', 'json', file], { maxBuffer: 1 << 28 }));
const analyse = (file, ...args) => {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', file, ...args, '-f', 'null', '-'], { encoding: 'utf8', maxBuffer: 1 << 28 });
  if (r.status !== 0) throw new Error(r.stderr.slice(-2000));
  return r.stdout + r.stderr;
};
const numbers = (text, expression) => [...text.matchAll(expression)].map((m) => Number(m[1]));

const info = probe(film, '-count_frames');
const video = info.streams.find((s) => s.codec_type === 'video');
const audio = info.streams.find((s) => s.codec_type === 'audio');
const size = `${video.width}x${video.height}`;
const frames = Number(video.nb_read_frames);
check('picture size', ['1920x1080', '1920x804'].includes(size), size);
check('H.264, 8-bit 4:2:0', video.codec_name === 'h264' && video.pix_fmt === 'yuv420p', `${video.codec_name} ${video.profile} ${video.pix_fmt}`);
check('30 frames per second, constant', video.r_frame_rate === `${FPS}/1` && video.avg_frame_rate === `${FPS}/1`, video.avg_frame_rate);
check('exact frame count', frames === DURATION * FPS, `${frames} of ${DURATION * FPS}`);
check('running time between 90 and 105 s', DURATION >= 90 && DURATION <= 105, `${DURATION} s`);
check('AAC stereo at 48 kHz', audio.codec_name === 'aac' && audio.channels === 2 && audio.sample_rate === '48000', `${audio.codec_name} ${audio.channels} channels ${audio.sample_rate} Hz`);
const skew = Math.abs(Number(video.duration) - Number(audio.duration));
check('picture and sound end together', skew < 0.05, `${(skew * 1000).toFixed(0)} ms apart`);
check('picture and sound start together', Math.abs(Number(video.start_time) - Number(audio.start_time)) < 0.03);
check('file size', statSync(film).size > 5e6, `${(statSync(film).size / 1e6).toFixed(1)} MB`);

const wav = probe(score).streams[0];
check('score is 48 kHz stereo PCM', wav.sample_rate === '48000' && wav.channels === 2 && wav.codec_name.startsWith('pcm'), wav.codec_name);
check('score is as long as the film', Math.abs(Number(wav.duration) - DURATION) < 0.002, `${wav.duration} s`);

const loud = analyse(film, '-map', '0:a', '-af', 'ebur128=peak=true');
const summary = loud.slice(loud.lastIndexOf('Summary:'));
const lufs = numbers(summary, /I:\s+(-?[\d.]+) LUFS/g)[0];
const peak = numbers(summary, /Peak:\s+(-?[\d.]+) dBFS/g)[0];
check('loudness', lufs > -24 && lufs < -12, `${lufs} LUFS`);
check('true peak below 0 dB', peak < -0.1, `${peak} dBFS`);
const silence = numbers(analyse(film, '-map', '0:a', '-af', 'silencedetect=noise=-60dB:d=0.75'), /silence_duration: ([\d.]+)/g).filter((s) => s > 1);
check('no silent stretch over one second', silence.length === 0, silence.join(', '));
const side = numbers(analyse(film, '-map', '0:a', '-af', 'pan=mono|c0=0.5*c0-0.5*c1,volumedetect'), /mean_volume: (-?[\d.]+) dB/g)[0];
check('channels differ', side > -50, `side signal ${side} dB`);

const black = numbers(analyse(film, '-map', '0:v', '-vf', 'blackdetect=d=0.4:pix_th=0.04:pic_th=0.995'), /black_duration:([\d.]+)/g);
check('no black stretch', black.length === 0, black.join(', '));
const frozen = numbers(analyse(film, '-map', '0:v', '-vf', 'freezedetect=n=0.0003:d=0.5'), /freeze_duration: ([\d.]+)/g);
check('no frozen stretch', frozen.length === 0, frozen.join(', '));

const stats = analyse(film, '-map', '0:v', '-vf', 'scale=320:-2,signalstats,metadata=print:file=-');
const change = numbers(stats, /signalstats\.YDIF=([\d.]+)/g);
const level = numbers(stats, /signalstats\.YAVG=([\d.]+)/g);
const jumps = [];
for (let i = 4; i < change.length - 4; i++) {
  const near = [...change.slice(i - 3, i), ...change.slice(i + 1, i + 4)].sort((a, b) => a - b);
  const usual = (near[2] + near[3]) / 2;
  if (change[i] > 9 && change[i] > 2.5 * usual) jumps.push(`${(i / FPS).toFixed(2)} s`);
}
check('no cut or single-frame jump', change.length === frames && jumps.length === 0, jumps.length ? jumps.join(', ') : `largest change ${Math.max(...change.slice(1)).toFixed(1)} of 255`);
for (const p of PHASES) {
  const part = level.slice(p.start * FPS, p.end * FPS);
  const mean = part.reduce((a, b) => a + b, 0) / part.length;
  check(`${p.name} has a picture`, mean > 18, `mean luma ${mean.toFixed(0)}`);
}
console.log(`${total - failed} of ${total} checks passed`);
process.exit(failed ? 1 : 0);
