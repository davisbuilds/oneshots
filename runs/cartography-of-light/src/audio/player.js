import { renderScore } from './score.js';
import { scoreCues } from './cues.js';
import { DURATION } from '../timeline.js';

const LOOKAHEAD = 0.25;
const GRAIN = 1.5;

export class Player {
  constructor() {
    this.muted = false;
    this.state = 'idle';
    this.playing = false;
    this.grainAt = 0;
    this.grainIndex = 0;
  }

  async start() {
    if (this.ctx) return this.ctx.resume();
    this.ctx = new AudioContext({ sampleRate: 48000, latencyHint: 'interactive' });
    this.master = this.ctx.createGain();
    this.master.gain.value = this.muted ? 0 : 0.9;
    this.master.connect(this.ctx.destination);
    this.bus = this.ctx.createGain();
    this.bus.connect(this.master);
    this.still = this.ctx.createGain();
    this.still.gain.value = 0;
    this.still.connect(this.master);
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 1024;
    this.master.connect(this.analyser);
    await this.ctx.resume();
    this.state = 'rendering';
    const job = { sampleRate: this.ctx.sampleRate, duration: DURATION, cues: scoreCues() };
    const result = await this.render(job).catch(() => renderScore(job));
    this.buffer = this.ctx.createBuffer(2, result.left.length, this.ctx.sampleRate);
    this.buffer.copyToChannel(result.left, 0);
    this.buffer.copyToChannel(result.right, 1);
    this.state = 'ready';
  }

  render(job) {
    return new Promise((resolve, reject) => {
      const source = `const renderScore = ${renderScore.toString()};\nonmessage = (e) => { const r = renderScore(e.data); postMessage(r, [r.left.buffer, r.right.buffer]); };`;
      const url = URL.createObjectURL(new Blob([source], { type: 'text/javascript' }));
      const worker = new Worker(url);
      const done = (fn) => (v) => { worker.terminate(); URL.revokeObjectURL(url); fn(v); };
      worker.onmessage = (e) => done(resolve)(e.data);
      worker.onerror = done(reject);
      worker.postMessage(job);
    });
  }

  setMuted(m) {
    this.muted = m;
    if (this.ctx) this.master.gain.setTargetAtTime(m ? 0 : 0.9, this.ctx.currentTime, 0.06);
  }

  time() {
    return this.playing && this.source ? this.offset + (this.ctx.currentTime - this.startedAt) : null;
  }

  play(t) {
    if (this.state !== 'ready') return;
    this.halt(0.12);
    const now = this.ctx.currentTime;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0, now);
    g.gain.linearRampToValueAtTime(1, now + 0.12);
    g.connect(this.bus);
    const s = this.ctx.createBufferSource();
    s.buffer = this.buffer;
    s.connect(g);
    s.start(now, Math.max(0, Math.min(DURATION - 0.01, t)));
    this.source = s;
    this.sourceGain = g;
    this.startedAt = now;
    this.offset = t;
    this.playing = true;
    this.held = false;
    this.still.gain.cancelScheduledValues(now);
    this.still.gain.setTargetAtTime(0, now, 0.15);
  }

  halt(fade = 0.25) {
    if (!this.source) return;
    const now = this.ctx.currentTime;
    this.sourceGain.gain.cancelScheduledValues(now);
    this.sourceGain.gain.setValueAtTime(this.sourceGain.gain.value, now);
    this.sourceGain.gain.linearRampToValueAtTime(0, now + fade);
    this.source.stop(now + fade + 0.02);
    this.source = null;
    this.playing = false;
  }

  hold() {
    if (this.state !== 'ready') return;
    this.halt(0.5);
    this.held = true;
    const now = this.ctx.currentTime;
    this.still.gain.cancelScheduledValues(now);
    this.still.gain.setTargetAtTime(0.8, now, 0.4);
    this.grainAt = Math.max(this.grainAt, now);
  }

  sync(t, playing) {
    if (this.state !== 'ready') return;
    if (playing) {
      if (!this.playing) this.play(t);
      else if (Math.abs(this.time() - t) > 0.12) this.play(t);
      return;
    }
    if (this.playing || !this.held) this.hold();
    const now = this.ctx.currentTime;
    if (this.grainAt < now) this.grainAt = now;
    while (this.grainAt < now + LOOKAHEAD) {
      const at = this.grainAt;
      const spread = [0, 0.31, -0.22, 0.17, -0.38, 0.08][this.grainIndex % 6];
      const from = Math.max(0, Math.min(DURATION - GRAIN - 0.05, t + spread - GRAIN / 2));
      const g = this.ctx.createGain();
      g.gain.setValueAtTime(0, at);
      g.gain.linearRampToValueAtTime(0.7, at + GRAIN / 2);
      g.gain.linearRampToValueAtTime(0, at + GRAIN);
      const s = this.ctx.createBufferSource();
      s.buffer = this.buffer;
      s.connect(g);
      g.connect(this.still);
      s.start(at, from, GRAIN);
      this.grainAt = at + GRAIN / 2.5;
      this.grainIndex += 1;
    }
  }

  level() {
    if (!this.analyser) return 0;
    const d = new Float32Array(this.analyser.fftSize);
    this.analyser.getFloatTimeDomainData(d);
    return Math.sqrt(d.reduce((s, v) => s + v * v, 0) / d.length);
  }
}
