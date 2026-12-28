import { Screen, target } from './gl/passes.js';
import { bakeNoise } from './gl/noise.js';
import { Post } from './gl/post.js';
import { Thread, Spark, IceGrain } from './gl/thread.js';
import { StarWorld } from './worlds/star.js';
import { NebulaWorld } from './worlds/nebula.js';
import { SkyWorld } from './worlds/sky.js';
import { CometWorld } from './worlds/comet.js';
import { AirWorld } from './worlds/air.js';
import { RoomWorld } from './worlds/room.js';
import { direct, SOURCE_BASIS, DEFAULTS, SUN_AZ, SUN_EL } from './director.js';

const T = globalThis.THREE;

export const QUALITY = {
  low: { scale: 0.6, star: 34, nebula: 40, far: 0.7, comet: 26, air: 14, cloud: 44, cloudLight: 1, room: 3, roomVol: 10, fan: 3, dof: false, photons: 12, causticMap: 1024 },
  medium: { scale: 0.75, star: 44, nebula: 56, far: 0.95, comet: 34, air: 18, cloud: 60, cloudLight: 2, room: 4, roomVol: 14, fan: 2, dof: false, photons: 20, causticMap: 1024 },
  high: { scale: 1.0, star: 56, nebula: 76, far: 1.45, comet: 44, air: 24, cloud: 84, cloudLight: 2, room: 5, roomVol: 20, fan: 2, dof: true, photons: 32, causticMap: 1536 },
  cinema: { scale: 1.0, star: 72, nebula: 104, far: 1.45, comet: 60, air: 32, cloud: 128, cloudLight: 3, room: 6, roomVol: 28, fan: 1, dof: true, photons: 96, causticMap: 2048 },
};

const halton = (i, b) => {
  let f = 1;
  let r = 0;
  while (i > 0) {
    f /= b;
    r += f * (i % b);
    i = Math.floor(i / b);
  }
  return r;
};

const SHUTTER = 0.5 / 30;

export class Engine {
  constructor(canvas) {
    this.renderer = new T.WebGLRenderer({ canvas, antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance', preserveDrawingBuffer: true });
    this.renderer.autoClear = false;
    this.renderer.toneMapping = T.NoToneMapping;
    this.renderer.outputColorSpace = T.LinearSRGBColorSpace;
    this.renderer.debug.checkShaderErrors = true;
    const gl = this.renderer.getContext();
    if (!(gl instanceof WebGL2RenderingContext) || !gl.getExtension('EXT_color_buffer_float')) throw new Error('WebGL2 with float render targets is required');
    gl.getExtension('OES_texture_float_linear');
    gl.getExtension('EXT_float_blend');
    this.screen = new Screen(this.renderer);
    this.post = new Post(this.screen);
    this.viewProj = new T.Matrix4();
    this.quality = QUALITY.high;
    this.params = { ...DEFAULTS };
    this.rig = { yaw: 0, pitch: 0, zoom: 1 };
    this.count = 0;
    this.film = false;
  }

  async init(progress = () => {}) {
    const step = async (label, fn) => {
      progress(label);
      await new Promise((r) => setTimeout(r, 0));
      return fn();
    };
    this.noise = await step('Condensing noise', () => bakeNoise(this.screen));
    this.shared = {
      uR: { value: new T.Vector3() }, uU: { value: new T.Vector3() }, uF: { value: new T.Vector3() }, uTan: { value: new T.Vector2() },
      uJit: { value: new T.Vector2() }, uPix: { value: 0.001 }, uSeed: { value: 0 }, uFine: { value: 0 }, uTime: { value: 0 }, uNoise: { value: this.noise },
    };
    const m = new T.Matrix3();
    const { R, U, F } = SOURCE_BASIS;
    m.set(R[0], U[0], F[0], R[1], U[1], F[1], R[2], U[2], F[2]);
    this.sky = await step('Scattering stars', () => new SkyWorld(this.shared, F));
    this.star = await step('Igniting the core', () => new StarWorld(this.shared));
    this.nebula = await step('Carving the nebula', () => new NebulaWorld(this.shared, this.screen, this.noise, m));
    this.comet = await step('Freezing the comet', () => new CometWorld(this.shared, this.screen));
    this.air = await step('Filling the sky', () => new AirWorld(this.shared, this.screen));
    this.room = await step('Polishing the prism', () => new RoomWorld(this.shared, this.screen, { az: SUN_AZ, el: SUN_EL }));
    this.thread = new Thread(this.shared);
    this.trail = new Thread(this.shared);
    this.spark = new Spark(this.shared);
    this.ice = new IceGrain(this.shared);
  }

  resize(width, height, scale = 1) {
    const w = Math.max(16, Math.round(width * scale));
    const h = Math.max(16, Math.round(height * scale));
    if (this.width === width && this.height === height && this.w === w && this.h === h) return;
    this.width = width;
    this.height = height;
    this.w = w;
    this.h = h;
    this.renderer.setPixelRatio(1);
    this.renderer.setSize(width, height, false);
    this.hdr?.dispose();
    this.hdr = target(w, h);
    this.post.resize(w, h);
    this.count = 0;
    this.last = null;
  }

  setView(s, w, h, view = s) {
    const u = this.shared;
    u.uF.value.fromArray(view.F);
    u.uR.value.fromArray(view.R);
    u.uU.value.fromArray(view.U);
    u.uTan.value.set(view.tan[0], view.tan[1]);
    u.uPix.value = (2 * view.tan[1]) / h;
    const { F, R, U, tan } = view;
    const n = 1e-4;
    const f = 1e5;
    const a = -(f + n) / (f - n);
    const bz = (-2 * f * n) / (f - n);
    this.viewProj.set(
      R[0] / tan[0], R[1] / tan[0], R[2] / tan[0], 0,
      U[0] / tan[1], U[1] / tan[1], U[2] / tan[1], 0,
      -F[0] * a, -F[1] * a, -F[2] * a, bz,
      F[0], F[1], F[2], 0,
    );
  }

  async probe() {
    const s = this.state;
    if (!s?.nebula || this.probing) return null;
    this.probing = true;
    if (!this.probeTarget) {
      this.probeTarget = target(1, 1, { type: T.FloatType });
      this.probePixel = new Float32Array(4);
    }
    const view = s.nebula.offscreen ? s.nebula.view : s;
    this.setView(s, 1, 1, { ...view, tan: [1e-5, 1e-5] });
    this.nebula.update(s.nebula, this.quality);
    this.screen.draw(this.nebula.probeMaterial, this.probeTarget);
    await this.renderer.readRenderTargetPixelsAsync(this.probeTarget, 0, 0, 1, 1, this.probePixel);
    this.probing = false;
    return { tau: -Math.log(Math.max(1e-5, this.probePixel[3])) };
  }

  drawScene(scene, dest) {
    this.renderer.setRenderTarget(dest);
    this.renderer.render(scene, this.screen.camera);
  }

  sample(t, index, seed, reuse = false) {
    const s = direct(t, { params: this.params, rig: this.rig, aspect: this.width / this.height });
    const q = this.quality;
    const u = this.shared;
    const jx = index === 0 && seed === 0 ? 0 : halton(index + 1, 2) - 0.5;
    const jy = index === 0 && seed === 0 ? 0 : halton(index + 1, 3) - 0.5;
    u.uTime.value = t;
    u.uSeed.value = index + seed;

    if (s.nebula?.offscreen && !(reuse && this.nebTarget)) {
      const size = Math.min(1536, Math.round(this.height * q.far));
      if (!this.nebTarget || this.nebTarget.width !== size) {
        this.nebTarget?.dispose();
        this.nebTarget = target(size, size);
      }
      this.setView(s, size, size, s.nebula.view);
      u.uJit.value.set((2 * jx) / size, (2 * jy) / size);
      this.renderer.setRenderTarget(this.nebTarget);
      this.renderer.setClearColor(0x000000, 1);
      this.renderer.clear();
      this.drawNebula(s, this.nebTarget, (this.h / 804) * (s.tan[1] / this.h) / (s.nebula.view.tan[1] / size));
      this.sky.uniforms.uNeb.value = this.nebTarget.texture;
    }

    this.setView(s, this.w, this.h);
    u.uJit.value.set((2 * jx) / this.w, (2 * jy) / this.h);
    this.sky.update(s.sky);
    this.screen.draw(this.sky.material, this.hdr);
    if (s.star && !(s.nebula && !s.nebula.offscreen)) this.drawStar(s);
    if (s.nebula && !s.nebula.offscreen) {
      this.drawNebula(s, this.hdr, this.h / 804);
      if (s.star) this.drawStar(s);
    }
    if (s.thread) {
      this.thread.update(s.thread, this.viewProj, [2 / this.w, 2 / this.h]);
      this.drawScene(this.thread.scene, this.hdr);
    }
    if (s.air && s.air.visible) {
      this.air.update(s.air, this.quality);
      this.setView(s, this.w, this.h);
      this.screen.draw(this.air.material, this.hdr);
    }
    if (s.room) this.drawRoom(s);
    if (s.comet) this.drawComet(s);
    if (s.photon) this.drawPhoton(s.photon);
    return s;
  }

  drawPhoton(p) {
    if (p.grain) {
      this.ice.update(p.grain, this.viewProj, this.h);
      this.drawScene(this.ice.scene, this.hdr);
    }
    const size = Math.hypot(p.head[0], p.head[1], p.head[2]);
    const trail = p.trail ?? p.power;
    if (p.points.length > 1 && trail > 0.002) {
      const points = p.points.map(([x, y, z, g]) => [x, y, z, g * trail * 2.4]);
      this.trail.update({ points, color: p.color, width: 0.0021 * size * (this.state?.tan?.[1] ?? 0.25) * 4 }, this.viewProj, [2 / this.w, 2 / this.h]);
      this.drawScene(this.trail.scene, this.hdr);
    }
    this.spark.update(p, this.viewProj, this.h);
    this.drawScene(this.spark.scene, this.hdr);
  }

  drawComet(s) {
    this.comet.update(s.comet, this.quality);
    this.screen.draw(this.comet.material, this.hdr);
    if (s.comet.grains > 0.001) {
      this.comet.grainUniforms.uViewProj.value.copy(this.viewProj);
      this.comet.grainUniforms.uPxPerRad.value = 1 / this.shared.uPix.value;
      this.drawScene(this.comet.grains, this.hdr);
    }
  }

  drawRoom(s) {
    this.room.update(s.room, this.quality, this.film);
    this.setView(s, this.w, this.h);
    this.screen.draw(this.room.material, this.hdr);
    this.room.moteUniforms.uViewProj.value.copy(this.viewProj);
    this.room.moteUniforms.uPxPerRad.value = 1 / this.shared.uPix.value;
    this.drawScene(this.room.motes, this.hdr);
  }

  drawStar(s) {
    this.star.update(s.star, this.quality);
    this.screen.draw(this.star.material, this.hdr);
  }

  drawNebula(s, dest, pointScale) {
    this.nebula.update(s.nebula, this.quality);
    this.screen.draw(this.nebula.material, dest);
    this.nebula.starUniforms.uViewProj.value.copy(this.viewProj);
    this.nebula.starUniforms.uPxScale.value = Math.max(0.6, pointScale);
    this.drawScene(this.nebula.scene, dest);
  }

  steps(t, base, cap = 96) {
    const at = (x) => direct(x, { params: this.params, rig: this.rig, aspect: this.width / this.height });
    const a = at(t - SHUTTER / 2);
    const b = at(t + SHUTTER / 2);
    const dot = (p, q) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2];
    const swing = Math.hypot(dot(b.F, a.R) / a.tan[0], dot(b.F, a.U) / a.tan[0], dot(b.R, a.U) * 0.6) * this.w * 0.5;
    let slide = 0;
    if (a.comet && b.comet && a.comet.grains > 0.001) {
      const move = Math.hypot(...a.comet.cam.map((v, k) => b.comet.cam[k] - v));
      slide = ((move / Math.max(2, a.comet.d * 0.35)) / a.tan[0]) * this.w * 0.5;
    }
    const span = Math.min(this.w * 0.5, this.h);
    if (a.star && b.star && a.star.d > 60) slide += Math.abs(Math.log(b.star.d / a.star.d)) * span * Math.min(1, 60 / a.star.d / a.tan[1]);
    if (a.nebula && b.nebula && !a.nebula.offscreen) slide += Math.hypot(...a.nebula.cam.map((v, k) => b.nebula.cam[k] - v)) / Math.max(0.12, a.nebula.d) * span * 0.5;
    if (a.air && b.air && a.air.cloud > 0) slide += Math.hypot(...a.air.cam.map((v, k) => b.air.cam[k] - v)) / Math.max(1.2, a.air.h - 6) / a.tan[0] * this.w * 0.5;
    const least = Math.round(base * (a.star?.inside > 0.002 ? 1.75 : a.room && t > 89 ? 2.5 : 1));
    return Math.min(cap, Math.max(least, Math.ceil((swing + slide) * 1.1)));
  }

  live(t) {
    this.beat = ((this.beat ?? 0) + 1) % 1024;
    this.shared.uFine.value = 0;
    const s = this.sample(t, (this.beat % 16) + 1, 0, this.beat % 2 === 1);
    const near = this.last && Math.abs(this.last.t - t) < 0.12;
    this.post.resolve(this.hdr, s, near ? this.last : null, 0.86);
    this.last = { t, R: s.R, U: s.U, F: s.F, tan: s.tan };
    this.present(s, this.beat);
    return s;
  }

  render(t, { samples = 1, adaptive = false, shutter = true, progressive = false, frame = 0, target: dest = null } = {}) {
    if (!progressive) this.count = 0;
    this.shared.uFine.value = 1;
    if (adaptive) samples = this.steps(t, samples);
    let state;
    for (let i = 0; i < samples; i++) {
      const dt = shutter && samples > 1 ? ((i + 0.5) / samples - 0.5) * SHUTTER : 0;
      const st = this.sample(t + dt, progressive ? this.count : i, progressive ? 0 : frame * 7);
      if (i === samples >> 1 || !state) state = st;
      this.count += 1;
      this.post.add(this.hdr, this.count, st.soft);
    }
    this.present(state, frame, dest);
    return state;
  }

  present(state, frame, dest = null) {
    this.post.finish(dest, {
      exposure: state.exposure, tight: state.bloom.tight, veil: state.bloom.veil, vignette: state.vignette, grain: 1.1, frame,
      fade: state.fade, aspect: this.width / this.height, upscale: this.w < this.width,
    });
    this.state = state;
  }
}
