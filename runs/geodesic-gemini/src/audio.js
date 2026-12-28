import { FILM_DURATION } from './timeline.js';

function clamp01(x) {
  return Math.max(0, Math.min(1, x));
}

function smoothstep(a, b, x) {
  const t = clamp01((x - a) / Math.max(1e-6, b - a));
  return t * t * (3 - 2 * t);
}

function softClip(x) {
  return Math.tanh(x * 0.92);
}

export function synthesizeScoreStereo(sampleRate = 48000, duration = FILM_DURATION) {
  const totalSamples = Math.round(sampleRate * duration);
  const left = new Float32Array(totalSamples);
  const right = new Float32Array(totalSamples);
  const TWO_PI = Math.PI * 2;

  const d1 = 36.708;
  const a1 = 55.0;
  const d2 = 73.416;
  const a2 = 110.0;
  const d3 = 146.832;
  const f3 = 174.614;
  const a3 = 220.0;
  const d4 = 293.665;
  const e4 = 329.628;
  const f4 = 349.228;
  const g4 = 391.995;
  const a4 = 440.0;

  let phSubL = 0;
  let phSubR = 0.7;
  let phFifthL = 0.3;
  let phFifthR = 1.1;
  let phOct = 0.2;
  let phChoir1 = 0;
  let phChoir2 = 0.9;
  let phChoir3 = 1.7;
  let phChoir4 = 2.4;
  let phShimmer = 0.5;
  let phTick = 0;
  let lpL = 0;
  let lpR = 0;
  let rng = 2463534242;

  const nextNoise = () => {
    rng ^= rng << 13;
    rng ^= rng >>> 17;
    rng ^= rng << 5;
    return ((rng >>> 0) / 4294967295) * 2 - 1;
  };

  const delayLenL = Math.floor(sampleRate * 0.173);
  const delayLenR = Math.floor(sampleRate * 0.229);
  const delayLenL2 = Math.floor(sampleRate * 0.311);
  const delayLenR2 = Math.floor(sampleRate * 0.379);
  const bufL = new Float32Array(delayLenL);
  const bufR = new Float32Array(delayLenR);
  const bufL2 = new Float32Array(delayLenL2);
  const bufR2 = new Float32Array(delayLenR2);
  let idxL = 0;
  let idxR = 0;
  let idxL2 = 0;
  let idxR2 = 0;

  const invSr = 1 / sampleRate;

  for (let i = 0; i < totalSamples; i++) {
    const t = i * invSr;

    const fadeIn = smoothstep(0.0, 1.6, t);
    const plungeCut = 1.0 - smoothstep(77.4, 79.1, t);
    const tailFade = 1.0 - smoothstep(82.4, duration, t);

    const act1Swell = smoothstep(0.5, 9.0, t) * (1.0 - 0.15 * smoothstep(17.0, 20.0, t));
    const act2Build = smoothstep(20.0, 36.0, t);
    const act3Spin = smoothstep(44.0, 62.0, t);
    const act4Plunge = smoothstep(65.0, 77.4, t);
    const closeChord = smoothstep(79.0, 80.2, t) * tailFade;

    const pitchDrop = 1.0 - 0.14 * act4Plunge * act4Plunge;
    const subFreqL = d1 * pitchDrop;
    const subFreqR = d1 * 1.0032 * pitchDrop;
    const fifthFreqL = a1 * pitchDrop;
    const fifthFreqR = a1 * 0.9972 * pitchDrop;

    phSubL += TWO_PI * subFreqL * invSr;
    phSubR += TWO_PI * subFreqR * invSr;
    phFifthL += TWO_PI * fifthFreqL * invSr;
    phFifthR += TWO_PI * fifthFreqR * invSr;
    phOct += TWO_PI * d2 * pitchDrop * invSr;

    const organBreath = 0.72 + 0.28 * Math.sin(t * 0.42);
    const subL = (Math.sin(phSubL) + 0.38 * Math.sin(phSubL * 2.0) + 0.16 * Math.sin(phSubL * 3.0)) * 0.28;
    const subR = (Math.sin(phSubR) + 0.38 * Math.sin(phSubR * 2.0) + 0.16 * Math.sin(phSubR * 3.0)) * 0.28;
    const fifthL = (Math.sin(phFifthL) + 0.24 * Math.sin(phFifthL * 2.0)) * 0.16 * (0.4 + 0.6 * act1Swell);
    const fifthR = (Math.sin(phFifthR) + 0.24 * Math.sin(phFifthR * 2.0)) * 0.16 * (0.4 + 0.6 * act1Swell);
    const oct = Math.sin(phOct + 0.4 * Math.sin(phSubL)) * 0.11 * (0.3 + 0.7 * act2Build);

    const chordShift = smoothstep(30.0, 34.0, t) * (1.0 - smoothstep(43.0, 46.0, t));
    const tension = smoothstep(46.0, 64.0, t);
    const fC1 = d3 + (e4 - d3) * 0.0 + tension * 8.0;
    const fC2 = (a3 * (1 - 0.15 * chordShift) + f3 * (0.15 * chordShift)) * (1 + 0.04 * act3Spin);
    const fC3 = (f4 * (1 - tension) + g4 * tension) * (1 + 0.06 * act4Plunge);
    const fC4 = (a4 * (1 - 0.5 * chordShift) + d4 * (0.5 * chordShift)) * (1 + 0.12 * act4Plunge);

    phChoir1 += TWO_PI * fC1 * invSr;
    phChoir2 += TWO_PI * fC2 * invSr;
    phChoir3 += TWO_PI * fC3 * invSr;
    phChoir4 += TWO_PI * fC4 * invSr;

    const choirEnv = (0.14 + 0.45 * act1Swell + 0.35 * act3Spin + 0.42 * act4Plunge) * plungeCut;
    const mod = 0.55 * Math.sin(t * 0.85 + phChoir1 * 0.5);
    const glassL = (
      Math.sin(phChoir1 + mod * 0.35) * 0.34 +
      Math.sin(phChoir2 + mod * 0.25) * 0.28 +
      Math.sin(phChoir3) * 0.22 * (0.25 + 0.75 * act2Build) +
      Math.sin(phChoir4) * 0.18 * (0.15 + 0.85 * act3Spin)
    ) * choirEnv * 0.32;
    const glassR = (
      Math.sin(phChoir1 * 1.002 + 0.4 + mod * 0.32) * 0.34 +
      Math.sin(phChoir2 * 0.998 + 0.8 + mod * 0.28) * 0.28 +
      Math.sin(phChoir3 * 1.003 + 0.2) * 0.22 * (0.25 + 0.75 * act2Build) +
      Math.sin(phChoir4 * 0.997 + 1.1) * 0.18 * (0.15 + 0.85 * act3Spin)
    ) * choirEnv * 0.32;

    const shimmerFreq = 660.0 + 980.0 * act3Spin + 1400.0 * act4Plunge * act4Plunge;
    phShimmer += TWO_PI * shimmerFreq * invSr;
    const shimmerEnv = (smoothstep(45.0, 60.0, t) * 0.12 + act4Plunge * 0.22) * plungeCut;
    const shimmer = Math.sin(phShimmer + 1.2 * Math.sin(phShimmer * 0.5)) * shimmerEnv;

    const pulseRate = t < 44.0 ? 1.25 : 1.25 + 3.2 * act3Spin + 3.5 * act4Plunge;
    const pulseActive = (
      smoothstep(19.5, 22.0, t) * (1.0 - smoothstep(34.5, 38.0, t)) * 0.75 +
      smoothstep(44.0, 48.0, t) * (1.0 - smoothstep(74.5, 77.2, t)) * 0.62
    );
    phTick += pulseRate * invSr;
    const fracTick = phTick - Math.floor(phTick);
    const tickEnv = Math.exp(-fracTick * 26.0) * pulseActive;
    const tickFreq = t < 40.0 ? 1174.66 : 880.0 + 440.0 * act3Spin;
    const tickTone = (Math.sin(TWO_PI * tickFreq * t) + 0.35 * Math.sin(TWO_PI * tickFreq * 2.0 * t)) * tickEnv * 0.16;
    const pan = 0.5 + 0.38 * Math.sin(t * 0.72);
    const tickL = tickTone * (1.0 - pan * 0.45);
    const tickR = tickTone * (0.55 + pan * 0.45);

    const rumble = nextNoise() * (0.014 + 0.055 * act2Build * (1 - 0.3 * act3Spin) + 0.11 * act4Plunge) * plungeCut;
    const lpCoeff = 0.012 + 0.055 * act3Spin + 0.09 * act4Plunge;
    lpL += (rumble - lpL) * lpCoeff;
    lpR += (rumble * 0.92 + nextNoise() * 0.008 * plungeCut - lpR) * lpCoeff;

    const closeToneL = (
      Math.sin(TWO_PI * d2 * t) * 0.22 +
      Math.sin(TWO_PI * a2 * t + 0.3) * 0.15 +
      Math.sin(TWO_PI * d4 * t) * 0.10 +
      Math.sin(TWO_PI * e4 * t) * 0.07
    ) * closeChord;
    const closeToneR = (
      Math.sin(TWO_PI * d2 * 1.0015 * t + 0.2) * 0.22 +
      Math.sin(TWO_PI * a2 * 0.9985 * t + 0.6) * 0.15 +
      Math.sin(TWO_PI * d4 * 1.001 * t + 0.5) * 0.10 +
      Math.sin(TWO_PI * a4 * t + 0.1) * 0.06
    ) * closeChord;

    const dryL = ((subL + fifthL + oct) * organBreath * plungeCut + glassL + shimmer * 0.8 + tickL + lpL * 1.8 + closeToneL) * fadeIn;
    const dryR = ((subR + fifthR + oct) * organBreath * plungeCut + glassR + shimmer * 0.95 + tickR + lpR * 1.8 + closeToneR) * fadeIn;

    const tapL = bufL[idxL];
    const tapR = bufR[idxR];
    const tapL2 = bufL2[idxL2];
    const tapR2 = bufR2[idxR2];

    const wetInL = (glassL + shimmer + tickL + closeToneL * 0.8) * 0.72;
    const wetInR = (glassR + shimmer + tickR + closeToneR * 0.8) * 0.72;
    bufL[idxL] = wetInL + tapR * 0.44 + tapL2 * 0.22;
    bufR[idxR] = wetInR + tapL * 0.44 + tapR2 * 0.22;
    bufL2[idxL2] = tapL * 0.58 - tapR2 * 0.28;
    bufR2[idxR2] = tapR * 0.58 + tapL2 * 0.28;

    idxL = (idxL + 1) % delayLenL;
    idxR = (idxR + 1) % delayLenR;
    idxL2 = (idxL2 + 1) % delayLenL2;
    idxR2 = (idxR2 + 1) % delayLenR2;

    const revL = (tapL + tapL2) * 0.42 * tailFade;
    const revR = (tapR + tapR2) * 0.42 * tailFade;

    left[i] = softClip((dryL + revL) * 0.88);
    right[i] = softClip((dryR + revR) * 0.88);
  }

  return { left, right, sampleRate, duration };
}

export function resolveFilmPlaybackTime({
  nowMs,
  anchorMs,
  anchorTime,
  audioTime = null,
  duration = FILM_DURATION,
}) {
  if (typeof audioTime === 'number' && Number.isFinite(audioTime)) {
    return ((audioTime % duration) + duration) % duration;
  }
  const elapsedSec = Math.max(0, (nowMs - anchorMs) * 0.001);
  return (((anchorTime + elapsedSec) % duration) + duration) % duration;
}

export class GeodesicAudioPlayer {
  constructor() {
    this.ctx = null;
    this.buffer = null;
    this.source = null;
    this.gain = null;
    this.muted = true;
    this.playing = false;
    this.startedAtCtxTime = 0;
    this.startedAtOffset = 0;
  }

  _ensureContext() {
    if (this.ctx) return;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();
    this.gain = this.ctx.createGain();
    this.gain.gain.value = 0.0;
    this.gain.connect(this.ctx.destination);

    const sr = 24000;
    const { left, right } = synthesizeScoreStereo(sr, FILM_DURATION);
    this.buffer = this.ctx.createBuffer(2, left.length, sr);
    this.buffer.copyToChannel(left, 0);
    this.buffer.copyToChannel(right, 1);
  }

  setMuted(muted, currentTime, isPlaying) {
    this.muted = muted;
    if (!muted) {
      this._ensureContext();
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume();
      }
    }
    if (this.gain && this.ctx) {
      this.gain.gain.setTargetAtTime(muted ? 0.0 : 0.82, this.ctx.currentTime, 0.06);
    }
    if (!muted && isPlaying) {
      this.sync(currentTime, true);
    } else if (muted) {
      this.stopSource();
    }
  }

  stopSource() {
    if (this.source) {
      try {
        this.source.stop();
      } catch (_err) {
      }
      this.source.disconnect();
      this.source = null;
    }
    this.playing = false;
  }

  sync(currentTime, isPlaying) {
    if (this.muted || !this.ctx || !this.buffer) {
      this.stopSource();
      return;
    }
    this.stopSource();
    if (!isPlaying) return;
    const wrapped = ((currentTime % FILM_DURATION) + FILM_DURATION) % FILM_DURATION;
    const offset = Math.min(FILM_DURATION - 0.05, wrapped);
    const src = this.ctx.createBufferSource();
    src.buffer = this.buffer;
    src.loop = true;
    src.connect(this.gain);
    src.start(0, offset);
    this.startedAtCtxTime = this.ctx.currentTime;
    this.startedAtOffset = offset;
    this.source = src;
    this.playing = true;
  }

  getPlaybackTime() {
    if (!this.playing || this.muted || !this.ctx || this.ctx.state !== 'running') {
      return null;
    }
    const elapsed = Math.max(0, this.ctx.currentTime - this.startedAtCtxTime);
    return (this.startedAtOffset + elapsed) % FILM_DURATION;
  }
}
