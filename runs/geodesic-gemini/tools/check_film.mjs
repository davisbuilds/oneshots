import assert from 'node:assert/strict';
import { existsSync, statSync } from 'node:fs';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const args = process.argv.slice(2);
const opt = (flag, def) => {
  const i = args.indexOf(flag);
  return i >= 0 ? args[i + 1] : def;
};

const mp4Path = opt('--video', fileURLToPath(new URL('../output/geodesic.mp4', import.meta.url)));
const wavPath = opt('--score', fileURLToPath(new URL('../output/geodesic_score.wav', import.meta.url)));
const expectedWidth = Number(opt('--width', 1920));
const expectedHeight = Number(opt('--height', 804));
const expectedFrames = Number(opt('--frames', 2520));
const expectedFps = Number(opt('--fps', 30));

assert.ok(existsSync(mp4Path), `Missing film output: ${mp4Path}`);
assert.ok(existsSync(wavPath), `Missing score WAV output: ${wavPath}`);
assert.ok(statSync(mp4Path).size > 500000, 'MP4 file is unexpectedly tiny');
assert.ok(statSync(wavPath).size > 1000000, 'WAV file is unexpectedly tiny');

const mp4Probe = JSON.parse(
  execFileSync(
    'ffprobe',
    ['-v', 'error', '-show_format', '-show_streams', '-print_format', 'json', mp4Path],
    { encoding: 'utf8' },
  ),
);

const vStream = mp4Probe.streams.find((s) => s.codec_type === 'video');
const aStream = mp4Probe.streams.find((s) => s.codec_type === 'audio');
assert.ok(vStream, 'Missing video stream in MP4');
assert.ok(aStream, 'Missing audio stream in MP4');
assert.equal(vStream.codec_name, 'h264', `Expected h264 video, got ${vStream.codec_name}`);
assert.equal(aStream.codec_name, 'aac', `Expected aac audio, got ${aStream.codec_name}`);
assert.equal(vStream.width, expectedWidth, `Expected width ${expectedWidth}, got ${vStream.width}`);
assert.equal(vStream.height, expectedHeight, `Expected height ${expectedHeight}, got ${vStream.height}`);
assert.equal(aStream.channels, 2, `Expected stereo audio (2 ch), got ${aStream.channels}`);
assert.equal(Number(aStream.sample_rate), 48000, `Expected 48 kHz audio, got ${aStream.sample_rate}`);

const nbFrames = Number(vStream.nb_frames);
assert.equal(nbFrames, expectedFrames, `Expected exact ${expectedFrames} frames, got ${nbFrames}`);

const vDur = Number(vStream.duration);
const aDur = Number(aStream.duration);
const expectedDur = expectedFrames / expectedFps;
assert.ok(Math.abs(vDur - expectedDur) < 0.15, `Video duration ${vDur}s differs from ${expectedDur}s`);
assert.ok(Math.abs(vDur - aDur) < 0.15, `Audio/video sync drift: video=${vDur}s, audio=${aDur}s`);

const wavProbe = JSON.parse(
  execFileSync(
    'ffprobe',
    ['-v', 'error', '-show_format', '-show_streams', '-print_format', 'json', wavPath],
    { encoding: 'utf8' },
  ),
);
const wavStream = wavProbe.streams.find((s) => s.codec_type === 'audio');
assert.ok(wavStream, 'Missing audio stream in WAV');
assert.equal(wavStream.channels, 2, 'WAV must be stereo');
assert.equal(Number(wavStream.sample_rate), 48000, 'WAV must be 48 kHz');
const wavDur = Number(wavProbe.format.duration);
assert.ok(Math.abs(wavDur - expectedDur) < 0.1, `WAV duration ${wavDur}s differs from ${expectedDur}s`);

const volRes = spawnSync(
  'ffmpeg',
  ['-hide_banner', '-i', mp4Path, '-af', 'volumedetect', '-f', 'null', '-'],
  { encoding: 'utf8' },
);
const volLog = `${volRes.stdout || ''}\n${volRes.stderr || ''}`;
const meanMatch = volLog.match(/mean_volume:\s*([-\d.]+)\s*dB/);
const maxMatch = volLog.match(/max_volume:\s*([-\d.]+)\s*dB/);
assert.ok(meanMatch && maxMatch, `Could not parse volumedetect output:\n${volLog}`);
const meanDb = Number(meanMatch[1]);
const maxDb = Number(maxMatch[1]);
assert.ok(meanDb > -40 && meanDb < -3, `Audio mean volume out of healthy range: ${meanDb} dB`);
assert.ok(maxDb > -12 && maxDb <= 0.1, `Audio peak volume out of healthy range: ${maxDb} dB`);

console.log(
  `Film integrity passed: ${expectedWidth}x${expectedHeight} H.264 + 48kHz stereo AAC, ${nbFrames} frames (${vDur.toFixed(2)}s video / ${aDur.toFixed(2)}s audio / ${wavDur.toFixed(2)}s WAV), mean=${meanDb} dB, peak=${maxDb} dB`,
);
