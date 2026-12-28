import { renderScore, SAMPLE_RATE } from './score.js';

/** Plays the score at any film time. The audio clock leads whenever it runs, so picture and sound cannot drift. */
export class Player {
  constructor() {
    this.muted = false;
    this.context = null;
    this.buffer = null;
    this.source = null;
    this.origin = 0;
    this.samples = null;
  }

  /** Renders the score off the main thread; falls back to slices on it where workers from file:// are refused. */
  prepare() {
    this.ready ??= new Promise((ok) => {
      const local = () => renderScore({ rest: () => new Promise((r) => setTimeout(r, 8)) }).then(ok);
      const code = document.getElementById('score-worker')?.textContent;
      if (!code) {
        local();
        return;
      }
      try {
        const url = URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
        const worker = new Worker(url);
        worker.onmessage = ({ data }) => {
          ok([data.left, data.right]);
          worker.terminate();
          URL.revokeObjectURL(url);
        };
        worker.onerror = (event) => {
          event.preventDefault();
          worker.terminate();
          local();
        };
      } catch {
        local();
      }
    }).then((samples) => {
      this.samples = samples;
      return samples;
    });
    return this.ready;
  }

  /** Must first be called from a user gesture. */
  unlock() {
    const Context = window.AudioContext ?? window.webkitAudioContext;
    if (!Context) return;
    this.context ??= new Context();
    if (this.context.state === 'suspended') this.context.resume();
    if (!this.gain) {
      this.gain = this.context.createGain();
      this.gain.gain.value = this.muted ? 0 : 1;
      this.gain.connect(this.context.destination);
    }
  }

  get running() {
    return Boolean(this.source) && this.context.state === 'running';
  }

  /** Film time that is audible right now. */
  get time() {
    const heard = this.context.currentTime - (this.context.outputLatency || this.context.baseLatency || 0);
    return heard - this.origin;
  }

  play(at) {
    this.stop();
    if (!this.context || !this.samples) return;
    if (!this.buffer) {
      this.buffer = this.context.createBuffer(2, this.samples[0].length, SAMPLE_RATE);
      this.buffer.copyToChannel(this.samples[0], 0);
      this.buffer.copyToChannel(this.samples[1], 1);
    }
    if (at >= this.buffer.duration) return;
    const fade = this.context.createGain();
    const now = this.context.currentTime;
    fade.gain.setValueAtTime(0, now);
    fade.gain.linearRampToValueAtTime(1, now + 0.06);
    fade.connect(this.gain);
    const source = this.context.createBufferSource();
    source.buffer = this.buffer;
    source.connect(fade);
    source.start(now, at);
    this.source = source;
    this.fade = fade;
    this.origin = now - at;
  }

  stop(seconds = 0.12) {
    if (!this.source) return;
    const now = this.context.currentTime;
    this.fade.gain.cancelScheduledValues(now);
    this.fade.gain.setValueAtTime(this.fade.gain.value, now);
    this.fade.gain.linearRampToValueAtTime(0, now + seconds);
    this.source.stop(now + seconds + 0.02);
    this.source = null;
  }

  mute(muted) {
    this.muted = muted;
    if (this.gain) this.gain.gain.setTargetAtTime(muted ? 0 : 1, this.context.currentTime, 0.04);
  }
}
