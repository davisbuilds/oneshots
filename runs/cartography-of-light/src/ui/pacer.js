import { clamp } from '../physics/constants.js';
import { track } from '../timeline.js';

const COST = track([[0, 14], [10, 14], [13, 17], [17, 20], [18.5, 49], [31, 49], [33, 42], [36, 16], [49.5, 16], [50.5, 4], [55, 8], [60, 12], [64, 14], [67, 10], [69, 4], [77, 6], [79, 20], [82, 30], [86, 38], [88, 34], [89.4, 8], [104, 6]]);
const WEIGHT = { low: 0.6, medium: 0.8, high: 1 };
const FEWEST_PIXELS = 0.21e6;

export class Pacer {
  constructor(engine, quality) {
    this.engine = engine;
    this.quality = quality;
    this.budget = 11.5;
    this.k = 1;
    this.scale = 0.7;
    this.tier = 'medium';
    this.changed = 0;
    this.times = [];
    this.gpu = [];
    const gl = engine.renderer.getContext();
    this.gl = gl;
    this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2');
    this.pending = [];
    this.locked = null;
  }

  begin(work) {
    if (!this.ext || this.pending.length > 4) return;
    const q = this.gl.createQuery();
    this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, q);
    this.open = { q, work };
  }

  end() {
    if (!this.open) return;
    this.gl.endQuery(this.ext.TIME_ELAPSED_EXT);
    this.pending.push(this.open);
    this.open = null;
  }

  collect(delta) {
    this.times.push(delta);
    if (this.times.length > 90) this.times.shift();
    const disjoint = this.ext && this.gl.getParameter(this.ext.GPU_DISJOINT_EXT);
    while (this.pending.length && this.gl.getQueryParameter(this.pending[0].q, this.gl.QUERY_RESULT_AVAILABLE)) {
      const { q, work } = this.pending.shift();
      const ms = this.gl.getQueryParameter(q, this.gl.QUERY_RESULT) / 1e6;
      this.gl.deleteQuery(q);
      if (disjoint || !(ms > 0) || !work) continue;
      this.gpu.push(ms);
      if (this.gpu.length > 60) this.gpu.shift();
      this.k += (clamp(Math.max(0.1, ms - 1.2) / work, 0.02, 20) - this.k) * 0.08;
    }
    if (!this.ext) {
      const mean = this.frame();
      if (mean > 19) this.k *= 1.02;
      else if (mean < 17.2) this.k *= 0.997;
    }
  }

  frame() { return this.times.reduce((a, b) => a + b, 0) / Math.max(1, this.times.length); }
  gpuTime() { return this.gpu.reduce((a, b) => a + b, 0) / Math.max(1, this.gpu.length); }

  plan(t, pixels, now) {
    const cost = Math.max(COST(t), COST(t + 0.5));
    const room = (this.budget - 1.2) / (this.k * cost * (pixels / 1e6));
    let tier = 'medium';
    if (room / WEIGHT.medium < 0.28) tier = 'low';
    else if (room / WEIGHT.high > 1.05) tier = 'high';
    const area = room / WEIGHT[tier];
    const floor = clamp(Math.sqrt(FEWEST_PIXELS / pixels), 0.2, 0.4);
    const scale = clamp(Math.sqrt(Math.min(1, area)), floor, 1);
    const step = Math.round(scale * 20) / 20;
    if (now - this.changed > 350 && (Math.abs(step - this.scale) > 0.055 || tier !== this.tier || (step === 1 && this.scale < 1))) {
      this.scale = step;
      this.tier = tier;
      this.changed = now;
    }
    return { scale: this.scale, tier: this.tier, work: cost * (pixels / 1e6) * this.scale ** 2 * WEIGHT[this.tier] };
  }
}
