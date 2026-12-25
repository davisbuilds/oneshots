import { blackbodyTable } from '../physics/blackbody.js';
import { azimuthOffset, circularOrbit, horizonRadius, iscoRadius, pageThorneFlux, photonOrbitRadius } from '../physics/kerr.js';
import { criticalDirections } from '../physics/critical.js';
import { cameraLegs, observerRates } from '../physics/observer.js';
import { blueNoise } from './blue-noise.js';
import { GALAXY_FACE, NOISE_SLICE, PLASMA_LAYER } from './shaders/bake.js';
import { FULLSCREEN_VERTEX } from './shaders/common.js';
import { GEODESIC } from './shaders/geodesic.js';
import { COPY, DOWNSAMPLE, FINISH, RESOLVE, STREAK, UPSAMPLE } from './shaders/post.js';

const HALF = {
  type: THREE.HalfFloatType,
  format: THREE.RGBAFormat,
  minFilter: THREE.LinearFilter,
  magFilter: THREE.LinearFilter,
  depthBuffer: false,
  stencilBuffer: false,
  generateMipmaps: false,
  colorSpace: THREE.LinearSRGBColorSpace,
};

const BLOOM_LEVELS = 8;
/** Picture height, in pixels, at which the bloom pyramid has no extra levels. Taller pictures add levels, so the glow keeps its size on screen. */
const BLOOM_HEIGHT = 402;
const PLASMA_LAYERS = 6;
const RING_SAMPLES = 96;
const RING_POINTS = 2 * RING_SAMPLES - 2;

/** Orthonormal view basis in the local (radial, polar, axial) triad. Yaw, pitch and roll are offsets from facing the hole. */
export function orientation({ yaw = 0, pitch = 0, roll = 0 }) {
  const cy = Math.cos(yaw);
  const sy = Math.sin(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  const forward = [-cp * cy, -sp, cp * sy];
  const right0 = [sy, 0, cy];
  const up0 = [
    right0[1] * forward[2] - right0[2] * forward[1],
    right0[2] * forward[0] - right0[0] * forward[2],
    right0[0] * forward[1] - right0[1] * forward[0],
  ];
  const cr = Math.cos(roll);
  const sr = Math.sin(roll);
  return {
    forward,
    right: right0.map((v, i) => cr * v + sr * up0[i]),
    up: up0.map((v, i) => cr * v - sr * right0[i]),
  };
}

/** Radial contrast of the photographed disk: 1 is the exact Page-Thorne flux, lower values compress it. */
export const FLUX_CONTRAST = 1;
/** Radial contrast of the disk's temperature: 1 is the exact effective temperature, flux ^ ¼. */
export const TEMPERATURE_CONTRAST = 2;
const IRRADIATED_FRACTION = 0.05;
const REFERENCE_FLUX = Math.max(...Array.from({ length: 200 }, (_, i) => pageThorneFlux(0, 6 + i * 0.1)));

/**
 * Disk state over x = r_in / r at fixed accretion rate. The flux is Page-Thorne
 * dissipation plus inner-disk light reprocessed by the outer disk (∝ η / r²),
 * in units of the Schwarzschild peak. Red holds the photographed brightness,
 * flux ^ FLUX_CONTRAST; green the uncompressed effective temperature, flux ^ ¼.
 */
export function fluxTable(a, size) {
  const rin = iscoRadius(a);
  const efficiency = 1 - circularOrbit(a, rin).energy;
  const data = new Float32Array(size * 4);
  for (let i = 0; i < size; i++) {
    const x = Math.max(i / (size - 1), 1e-3);
    const r = rin / x;
    const flux = pageThorneFlux(a, r) + (IRRADIATED_FRACTION * efficiency) / (r * r);
    const edge = Math.min(1, (1 - x) * 18);
    data[i * 4] = (flux / REFERENCE_FLUX) ** FLUX_CONTRAST * edge;
    data[i * 4 + 1] = Math.max(flux / REFERENCE_FLUX, 1e-6) ** (0.25 * TEMPERATURE_CONTRAST);
    data[i * 4 + 3] = 1;
  }
  return data;
}

function halton(index, base) {
  let f = 1;
  let r = 0;
  for (let i = index; i > 0; i = Math.floor(i / base)) {
    f /= base;
    r += f * (i % base);
  }
  return r;
}

export class Engine {
  constructor(canvas, { galaxySize = 1024, galaxySheets = 16 } = {}) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      depth: false,
      stencil: false,
      preserveDrawingBuffer: true,
      powerPreference: 'high-performance',
    });
    const gl = this.renderer.getContext();
    this.gl = gl;
    if (!gl.getExtension('EXT_color_buffer_float')) throw new Error('EXT_color_buffer_float is required');
    gl.getExtension('OES_texture_float_linear');
    this.renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.autoClear = false;
    this.renderer.setPixelRatio(1);

    this.screenCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const triangle = new THREE.BufferGeometry();
    triangle.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this.quad = new THREE.Mesh(triangle, null);
    this.quad.frustumCulled = false;
    this.screen = new THREE.Scene();
    this.screen.add(this.quad);

    this.galaxySize = galaxySize;
    this.galaxySheets = galaxySheets;
    this.noise = null;
    this.galaxy = null;
    this.planck = this.table(blackbodyTable(256));
    this.fluxSpin = -1;
    this.flux = null;

    this.passes = {
      geodesic: this.pass(GEODESIC, {
        uResolution: new THREE.Vector2(),
        uJitter: new THREE.Vector2(),
        uScatter: false,
        uStratum: 0,
        uDither: this.ditherTile(),
        uTanHalfFov: 0.4,
        uE0: new THREE.Vector4(),
        uRight: new THREE.Vector4(),
        uUp: new THREE.Vector4(),
        uForward: new THREE.Vector4(),
        uCamera: new THREE.Vector4(),
        uSpin: 0,
        uCaptureU: 0.5,
        uStepQuality: 1,
        uMaxSteps: 160,
        uInside: false,
        uTime: 0,
        uDiskGain: 1,
        uDiskT: 7000,
        uFront: new THREE.Vector2(0, 0),
        uDiskOpacity: 2,
        uDiskHeight: 0.05,
        uDiskTurbulence: 0.6,
        uDiskRadii: new THREE.Vector2(6, 18),
        uDiskSampling: 1,
        uDiskDetail: 1,
        uPixelAngle: 0.001,
        uFlux: null,
        uPlanck: this.planck,
        uNoise: null,
        uPlasma: null,
        uPlasmaTime: 0,
        uDiskLogScale: 1,
        uGalaxy: null,
        uSkyFrame: null,
        uSkyGain: 1,
        uStarGain: 1,
        uTurn: new THREE.Vector3(),
        uPan: new THREE.Vector4(),
        uTitle: new THREE.Vector4(),
        uTitleFrame: null,
        uHasForeground: false,
        uForeColor: null,
        uForeDepth: null,
        uForeGlow: null,
        uForeAveraged: false,
        uForeDefaultDepth: 1e6,
        uExposure: 1,
        uDebug: 0,
        uWeight: 1,
      }),
      plasma: this.pass(PLASMA_LAYER, {
        uNoise: null,
        uLayer: 0,
        uSpin: 0,
        uTime: 0,
        uDiskRadii: new THREE.Vector2(6, 18),
        uGrid: new THREE.Vector2(1024, 320),
      }),
      copy: this.pass(COPY, { uSource: null, uWeight: 1 }, true),
      resolve: this.pass(RESOLVE, { uSource: null, uExposure: 1 }),
      down: this.pass(DOWNSAMPLE, { uSource: null, uTexel: new THREE.Vector2(), uFirst: false }),
      up: this.pass(UPSAMPLE, {
        uSource: null,
        uBase: null,
        uTexel: new THREE.Vector2(),
        uSpread: 1,
        uBaseWeight: 1,
      }),
      streak: this.pass(STREAK, { uSource: null, uReach: 0.2 }),
      finish: this.pass(FINISH, {
        uScene: null,
        uTight: null,
        uWide: null,
        uStreak: null,
        uResolution: new THREE.Vector2(),
        uBloom: new THREE.Vector4(),
        uFringe: 0,
        uVignette: 0,
        uGrain: 0,
        uFade: 1,
        uFlash: 0,
        uSaturation: 1,
        uHueKeep: 0.55,
        uFrame: 0,
        uCard: new THREE.Vector4(),
        uReadout: new THREE.Vector4(),
        uSpin: 0,
      }),
    };
    const rays = this.passes.geodesic;
    const ringMaterial = rays.material.clone();
    ringMaterial.uniforms = rays.uniforms;
    Object.assign(ringMaterial, {
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.ConstantAlphaFactor,
      side: THREE.DoubleSide,
    });
    this.ring = { material: ringMaterial, uniforms: rays.uniforms };
    this.ringPositions = new THREE.BufferAttribute(new Float32Array(RING_POINTS * 6), 3);
    const strip = new THREE.BufferGeometry();
    strip.setAttribute('position', this.ringPositions);
    strip.setIndex(
      Array.from({ length: RING_POINTS }, (_, i) => {
        const j = (i + 1) % RING_POINTS;
        return [2 * i, 2 * i + 1, 2 * j, 2 * j, 2 * i + 1, 2 * j + 1];
      }).flat(),
    );
    this.ringMesh = new THREE.Mesh(strip, ringMaterial);
    this.ringMesh.frustumCulled = false;
    this.ringScene = new THREE.Scene();
    this.ringScene.add(this.ringMesh);
    this.targets = null;
    this.foreground = null;
    this.band = 1;
    this.meter = { value: 0, sync: null, buffer: null, bytes: 0 };
  }

  pass(fragmentShader, uniforms, additive = false) {
    const wrapped = Object.fromEntries(Object.entries(uniforms).map(([k, value]) => [k, { value }]));
    const material = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader: FULLSCREEN_VERTEX,
      fragmentShader,
      uniforms: wrapped,
      depthTest: false,
      depthWrite: false,
      blending: additive ? THREE.CustomBlending : THREE.NoBlending,
      ...(additive && {
        blendEquation: THREE.AddEquation,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneFactor,
        blendSrcAlpha: THREE.OneFactor,
        blendDstAlpha: THREE.OneFactor,
      }),
    });
    return { material, uniforms: wrapped };
  }

  draw(pass, target, layer = 0) {
    this.quad.material = pass.material;
    this.renderer.setRenderTarget(target, layer);
    this.renderer.render(this.screen, this.screenCamera);
  }

  table(data) {
    const texture = new THREE.DataTexture(data, data.length / 4, 1, THREE.RGBAFormat, THREE.FloatType);
    texture.minFilter = THREE.LinearFilter;
    texture.magFilter = THREE.LinearFilter;
    texture.needsUpdate = true;
    return texture;
  }

  ditherTile() {
    const size = 64;
    const texture = new THREE.DataTexture(blueNoise(size), size, size, THREE.RedFormat, THREE.FloatType);
    texture.minFilter = THREE.NearestFilter;
    texture.magFilter = THREE.NearestFilter;
    texture.needsUpdate = true;
    return texture;
  }

  /** Bakes the turbulence volume and the sky in slices, yielding between them so the page stays responsive. */
  async bake(onProgress = () => {}) {
    const tiles = this.galaxySize > 512 ? 4 : 2;
    const total = 16 + 6 * tiles * tiles;
    let done = 0;
    const tick = async () => {
      this.gl.flush();
      done += 1;
      onProgress(done / total);
      await new Promise((ok) => setTimeout(ok, 0));
    };
    await this.bakeNoise(tick);
    await this.bakeGalaxy(tiles, tick);
    const u = this.passes.geodesic.uniforms;
    u.uNoise.value = this.noise.texture;
    u.uGalaxy.value = this.galaxy.texture;
    this.passes.plasma.uniforms.uNoise.value = this.noise.texture;
  }

  async bakeNoise(tick) {
    const size = 128;
    this.noise = new THREE.WebGL3DRenderTarget(size, size, size, {
      ...HALF,
      minFilter: THREE.LinearMipmapLinearFilter,
    });
    const t = this.noise.texture;
    t.wrapS = t.wrapT = t.wrapR = THREE.RepeatWrapping;
    const pass = this.pass(NOISE_SLICE, { uSlice: 0 });
    for (let i = 0; i < size; i++) {
      pass.uniforms.uSlice.value = (i + 0.5) / size;
      this.draw(pass, this.noise, i);
      if (i % 8 === 7) await tick();
    }
    this.mipmap(this.gl.TEXTURE_3D, t);
    pass.material.dispose();
  }

  async bakeGalaxy(tiles, tick) {
    const size = this.galaxySize;
    this.galaxy = new THREE.WebGLCubeRenderTarget(size, { ...HALF, minFilter: THREE.LinearMipmapLinearFilter });
    const pass = this.pass(GALAXY_FACE, { uFace: 0, uSheets: this.galaxySheets, uNoise: this.noise.texture });
    const step = size / tiles;
    this.galaxy.scissorTest = true;
    for (let face = 0; face < 6; face++) {
      pass.uniforms.uFace.value = face;
      for (let i = 0; i < tiles * tiles; i++) {
        this.galaxy.scissor.set((i % tiles) * step, Math.floor(i / tiles) * step, step, step);
        this.draw(pass, this.galaxy, face);
        await tick();
      }
    }
    this.galaxy.scissorTest = false;
    this.mipmap(this.gl.TEXTURE_CUBE_MAP, this.galaxy.texture);
    pass.material.dispose();
  }

  mipmap(target, texture) {
    this.renderer.setRenderTarget(null);
    const handle = this.renderer.properties.get(texture).__webglTexture;
    this.renderer.state.bindTexture(target, handle);
    this.gl.generateMipmap(target);
    this.renderer.state.unbindTexture();
  }

  setSize(width, height, scale = 1) {
    const w = Math.max(16, Math.round(width * scale));
    const h = Math.max(16, Math.round(height * scale));
    if (this.width === width && this.height === height && this.targets?.w === w && this.targets?.h === h) return;
    if (this.width !== width || this.height !== height) this.renderer.setSize(width, height, false);
    this.width = width;
    this.height = height;
    if (this.targets) this.targets.all.forEach((t) => t.dispose());
    const all = [];
    const make = (tw, th, options = HALF) => {
      const t = new THREE.WebGLRenderTarget(Math.max(1, tw), Math.max(1, th), options);
      all.push(t);
      return t;
    };
    const targets = { w, h, all };
    targets.sample = make(w, h, { ...HALF, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    targets.sum = make(w, h);
    targets.scene = make(w, h);
    targets.down = [];
    targets.up = [];
    targets.extra = Math.max(0, Math.round(Math.log2(h / BLOOM_HEIGHT)));
    const levels = BLOOM_LEVELS + targets.extra;
    for (let i = 0; i < levels; i++) {
      const lw = Math.ceil(w / 2 ** (i + 1));
      const lh = Math.ceil(h / 2 ** (i + 1));
      targets.down.push(make(lw, lh));
      targets.up.push(make(lw, lh));
    }
    targets.tight = make(targets.up[targets.extra].width, targets.up[targets.extra].height);
    targets.streak = make(Math.ceil(w / 4), Math.ceil(h / 4));
    this.targets = targets;
    this.foreground?.setSize(w, h);
  }

  attachForeground(foreground) {
    this.foreground = foreground;
    if (this.targets) foreground.setSize(this.targets.w, this.targets.h);
  }

  useSpin(a) {
    if (Math.abs(a - this.fluxSpin) < 1e-5) return;
    this.fluxSpin = a;
    const data = fluxTable(a, 256);
    if (this.flux) {
      this.flux.image.data.set(data);
      this.flux.needsUpdate = true;
    } else {
      this.flux = this.table(data);
    }
    this.passes.geodesic.uniforms.uFlux.value = this.flux;
  }

  fillMipmaps(texture) {
    const { gl } = this;
    this.renderer.setRenderTarget(null);
    this.renderer.state.bindTexture(gl.TEXTURE_3D, this.renderer.properties.get(texture).__webglTexture);
    gl.generateMipmap(gl.TEXTURE_3D);
    this.renderer.state.unbindTexture();
  }

  /** Evaluates the plasma volume for one instant. Rays reach other instants by rotating the lookup with Ω(r). */
  renderPlasma(shot, [width, height]) {
    if (!this.plasma || this.plasma.width !== width || this.plasma.height !== height) {
      this.plasma?.dispose();
      this.plasma = new THREE.WebGL3DRenderTarget(width, height, PLASMA_LAYERS, HALF);
      this.plasma.texture.wrapS = THREE.RepeatWrapping;
      this.plasma.texture.minFilter = THREE.LinearMipmapLinearFilter;
    }
    const { uniforms } = this.passes.plasma;
    const inner = iscoRadius(shot.spin);
    uniforms.uSpin.value = shot.spin;
    uniforms.uGrid.value.set(width, height);
    uniforms.uTime.value = shot.time;
    uniforms.uDiskRadii.value.set(inner, shot.diskOuter);
    for (let i = 0; i < PLASMA_LAYERS; i++) {
      uniforms.uLayer.value = 6 * ((i + 0.5) / PLASMA_LAYERS) - 3;
      this.draw(this.passes.plasma, this.plasma, i);
    }
    this.fillMipmaps(this.plasma.texture);
    const u = this.passes.geodesic.uniforms;
    u.uPlasma.value = this.plasma.texture;
    u.uPlasmaTime.value = shot.time;
  }

  /** Uploads a shot. Returns the camera data that telemetry and the foreground share. */
  applyShot(shot, quality) {
    const u = this.passes.geodesic.uniforms;
    const a = shot.spin;
    this.useSpin(a);
    const observer = { a, r: shot.r, theta: shot.theta, hover: shot.hover, beta: shot.beta };
    const view = orientation(shot);
    const legs = cameraLegs(observer, view);
    const horizon = horizonRadius(a);
    const inside = shot.r <= horizon;
    const azimuth = shot.azimuth ?? shot.phi + (inside ? 0 : azimuthOffset(a, shot.r));
    u.uE0.value.fromArray(legs.e0);
    u.uRight.value.fromArray(legs.right);
    u.uUp.value.fromArray(legs.up);
    u.uForward.value.fromArray(legs.forward);
    u.uCamera.value.set(shot.r, Math.sin(shot.theta), Math.cos(shot.theta), azimuth);
    u.uSpin.value = a;
    u.uCaptureU.value = 1 / photonOrbitRadius(a, true);
    u.uInside.value = inside;
    const tan = Math.tan((shot.fov * Math.PI) / 360);
    u.uTanHalfFov.value = tan;
    u.uPixelAngle.value = (2 * tan) / this.targets.h;
    u.uTime.value = shot.time;
    u.uExposure.value = shot.exposure;
    u.uDiskGain.value = shot.diskGain;
    u.uDiskT.value = shot.diskTemperature;
    u.uFront.value.set(shot.diskFront ?? 0, shot.diskFrontGain ?? 0);
    u.uDiskOpacity.value = shot.diskOpacity;
    u.uDiskHeight.value = shot.diskHeight;
    u.uDiskTurbulence.value = shot.diskTurbulence;
    u.uDiskRadii.value.set(iscoRadius(a), shot.diskOuter);
    u.uDiskLogScale.value = 1 / Math.log(shot.diskOuter / iscoRadius(a));
    u.uDiskDetail.value = shot.diskDetail ?? 1;
    u.uSkyFrame.value = shot.skyFrame;
    u.uSkyGain.value = shot.skyGain;
    u.uStarGain.value = shot.starGain;
    u.uTitle.value.set(shot.titleAlpha, shot.titleSize, shot.titleStroke, shot.titleGlow);
    u.uTitleFrame.value = shot.titleFrame;
    u.uStepQuality.value = quality.step;
    u.uMaxSteps.value = quality.maxSteps;
    u.uDiskSampling.value = quality.diskSampling;
    const camera = { observer, legs, orientation: view, azimuth, inside, tan, aspect: this.targets.w / this.targets.h };
    camera.rates = observerRates(observer, legs.e0);
    return camera;
  }

  renderSample(shot, quality, { jitter = [0, 0], stratum = 0, target = this.targets.sample, debug = 0, ring = false, keep = false, layer = null, scatter = false } = {}) {
    const u = this.passes.geodesic.uniforms;
    const camera = this.applyShot(shot, quality);
    this.lastCamera = camera;
    u.uResolution.value.set(this.targets.w, this.targets.h);
    u.uJitter.value.set(jitter[0], jitter[1]);
    u.uScatter.value = scatter;
    u.uStratum.value = stratum;
    u.uDebug.value = debug;
    const fore = layer ?? (!debug && this.foreground?.render(shot, camera, jitter) ? this.foreground.layer() : null);
    u.uHasForeground.value = Boolean(fore);
    if (fore) {
      u.uForeColor.value = fore.color;
      u.uForeDepth.value = fore.distance;
      u.uForeGlow.value = fore.glow;
      u.uForeAveraged.value = fore.averaged;
      u.uForeDefaultDepth.value = fore.defaultDistance;
    }
    if (this.band < 1 && !ring) {
      target.scissorTest = false;
      this.renderer.setRenderTarget(target);
      this.renderer.setClearColor(0x000000, 1);
      if (!keep) this.renderer.clear(true, false, false);
      const tall = Math.ceil(this.targets.h * this.band) + 2;
      target.scissor.set(0, Math.floor((this.targets.h - tall) / 2), this.targets.w, tall);
    }
    target.scissorTest = this.band < 1;
    if (ring) {
      this.renderer.setRenderTarget(target);
      this.renderer.render(this.ringScene, this.screenCamera);
    } else {
      this.draw(this.passes.geodesic, target);
    }
    return camera;
  }

  /** Pixel positions of the critical curve, or null when it is not wholly in front of the camera. */
  criticalPixels(camera) {
    if (camera.inside) return null;
    const { h } = this.targets;
    const points = criticalDirections(camera.observer, camera.legs, RING_SAMPLES).map(
      (d) => d && d[2] > 0.08 && [((d[0] / d[2]) * 0.5 * h) / camera.tan, ((d[1] / d[2]) * 0.5 * h) / camera.tan],
    );
    return points.some((p) => !p || !Number.isFinite(p[0] + p[1])) ? null : points;
  }

  /** Centre of the shadow's bounding box in display pixels from the middle of the picture, for lettering set inside it. */
  shadowCentre(shot) {
    const points = shot.readoutAlpha > 0 && this.criticalPixels(this.lastCamera);
    if (!points) return [0, 0];
    const scale = this.height / this.targets.h / 2;
    return [shot.readoutSide, shot.readoutLift].map((lift, k) => {
      const v = points.map((p) => p[k]);
      const low = Math.min(...v);
      const high = Math.max(...v);
      return scale * (low + high + lift * (high - low));
    });
  }

  /**
   * Lays a ribbon a few pixels wide over the exact critical curve. Higher-order
   * images pile up there in rings thinner than a pixel, so that is where extra
   * samples go. One ribbon serves the whole frame and covers the curve's motion
   * while the shutter is open: every pixel in it must receive every extra
   * sample. Returns false when there is no usable curve on screen.
   */
  placeRing([open, middle, shut]) {
    const { w, h } = this.targets;
    const points = this.criticalPixels(middle);
    const ends = [open, shut].map((camera) => this.criticalPixels(camera));
    if (!points || ends.includes(null)) return false;
    const xs = points.map((p) => p[0]);
    const ys = points.map((p) => p[1]);
    const radius = 0.25 * (Math.max(...xs) - Math.min(...xs) + Math.max(...ys) - Math.min(...ys));
    if (radius < 10) return false;
    const drift = Math.max(...points.map((p, i) => Math.max(...ends.map((e) => Math.hypot(e[i][0] - p[0], e[i][1] - p[1])))));
    const reach = Math.min(2.5 + 0.02 * radius, 10, 0.3 * radius) + drift;
    if (reach > 0.6 * radius) return false;
    const data = this.ringPositions.array;
    points.forEach((p, i) => {
      const before = points[(i + RING_POINTS - 1) % RING_POINTS];
      const after = points[(i + 1) % RING_POINTS];
      const tx = after[0] - before[0];
      const ty = after[1] - before[1];
      const l = Math.hypot(tx, ty) || 1;
      const nx = (ty / l) * reach;
      const ny = (-tx / l) * reach;
      data.set([(2 * (p[0] - nx)) / w, (2 * (p[1] - ny)) / h, 0, (2 * (p[0] + nx)) / w, (2 * (p[1] + ny)) / h, 0], i * 6);
    });
    this.ringPositions.needsUpdate = true;
    return true;
  }

  /** Refines the ribbon in place: the target already holds the mean of n samples and ends as the mean of n + extra. */
  refineRing(shotAt, quality, n, extra, target, frame, layer = null) {
    if (!this.placeRing([0, 0.5, 1].map((x) => this.applyShot(shotAt(x), quality)))) return;
    for (let i = 0; i < extra; i++) {
      const shot = shotAt((i + 0.5) / extra);
      this.ring.material.blendAlpha = i === 0 ? n / (n + extra) : 1;
      this.passes.geodesic.uniforms.uWeight.value = 1 / (n + extra);
      const jitter = [halton(n + i + 1, 2) - 0.5, halton(n + i + 1, 3) - 0.5];
      this.renderSample(shot, quality, { jitter, stratum: ((i + 0.5) / extra + frame * 0.61803398875) % 1, target, ring: true, layer, scatter: true });
      this.passes.geodesic.uniforms.uWeight.value = 1;
    }
  }

  /** Camera rotation during one of n samples: about the hole (world axes) and of the lens itself (camera axes, then zoom). */
  setFlow(open, shut, n) {
    const u = this.passes.geodesic.uniforms;
    const wrap = (x) => x - 2 * Math.PI * Math.round(x / (2 * Math.PI));
    const at = (s) => s.azimuth ?? s.phi;
    const dPhi = wrap(at(shut) - at(open)) / n;
    const dTheta = (shut.theta - open.theta) / n;
    const azimuth = at(open) + (open.azimuth === undefined && open.r > horizonRadius(open.spin) ? azimuthOffset(open.spin, open.r) : 0);
    u.uTurn.value.set(-dTheta * Math.sin(azimuth), dTheta * Math.cos(azimuth), dPhi);
    const p = orientation(open);
    const q = orientation(shut);
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    const zoom = Math.log(Math.tan((shut.fov * Math.PI) / 360) / Math.tan((open.fov * Math.PI) / 360));
    u.uPan.value.set(dot(q.up, p.forward) / n, dot(q.right, p.forward) / -n, dot(q.right, p.up) / n, zoom / n);
  }

  /** The cameras of the finer time steps that the foreground takes within light sample i of n. */
  moments(shotAt, quality, i, n, count) {
    return Array.from({ length: count }, (_, k) => {
      const shot = shotAt((i + (k + 0.5) / count) / n);
      const at = i * count + k + 1;
      return { shot, camera: this.applyShot(shot, quality), jitter: [halton(at, 2) - 0.5, halton(at, 3) - 0.5] };
    });
  }

  /** Renders one displayed frame from samples of shotAt(x), x in [0, 1) across the shutter. */
  renderFrame(shotAt, quality, frame = 0) {
    const n = quality.samples;
    let camera;
    let shot = shotAt(0.5);
    if (shot.fade <= 0) {
      this.renderer.setRenderTarget(this.targets.sum);
      this.renderer.setClearColor(0x000000, 1);
      this.renderer.clear(true, false, false);
      this.finish(shot, this.targets.sum, frame);
      return { shot, camera: this.applyShot(shot, quality) };
    }
    if (shot.diskGain > 0) this.renderPlasma(shot, quality.plasma ?? [768, 256]);
    if (n === 1) {
      this.setFlow(shotAt(0), shotAt(1), 1);
      camera = this.renderSample(shot, quality, { stratum: (frame * 0.61803398875) % 1 });
      if (quality.ring) this.refineRing(shotAt, quality, 1, quality.ring, this.targets.sample, frame);
      this.finish(shot, this.targets.sample, frame);
      return { shot, camera };
    }
    this.renderer.setRenderTarget(this.targets.sum);
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.clear(true, false, false);
    this.setFlow(shotAt(0), shotAt(1), n);
    const { copy } = this.passes;
    this.targets.sum.scissorTest = false;
    const moments = shot.moon > 0 ? (quality.moments ?? 1) : 0;
    if (moments) this.foreground.open();
    for (let i = 0; i < n; i++) {
      shot = shotAt((i + 0.5) / n);
      const jitter = [halton(i + 1, 2) - 0.5, halton(i + 1, 3) - 0.5];
      const layer = moments ? this.foreground.renderMoments(this.moments(shotAt, quality, i, n, moments), 1 / n) : null;
      camera = this.renderSample(shot, quality, { jitter, layer, scatter: true, stratum: ((i + 0.5) / n + frame * 0.61803398875) % 1 });
      copy.uniforms.uSource.value = this.targets.sample.texture;
      copy.uniforms.uWeight.value = 1 / n;
      this.draw(copy, this.targets.sum);
    }
    if (quality.ring) this.refineRing(shotAt, quality, n, quality.ring, this.targets.sum, frame, moments ? this.foreground.layer(this.foreground.means[1]) : null);
    shot = shotAt(0.5);
    this.finish(shot, this.targets.sum, frame);
    return { shot, camera };
  }

  /**
   * Adds sample k (counted from 0) of a still picture to the running mean, so
   * a paused view keeps refining instead of being rendered once at low quality.
   */
  refineStill(shot, quality, k, frame) {
    const { sum } = this.targets;
    if (k === 0 && shot.diskGain > 0) this.renderPlasma(shot, quality.plasma ?? [768, 256]);
    const jitter = k === 0 ? [0, 0] : [halton(k, 2) - 0.5, halton(k, 3) - 0.5];
    const { uWeight } = this.passes.geodesic.uniforms;
    this.ring.material.blendAlpha = k / (k + 1);
    uWeight.value = 1 / (k + 1);
    const plain = this.passes.geodesic;
    if (k > 0) this.passes.geodesic = this.ring;
    const camera = this.renderSample(shot, quality, { jitter, stratum: (k * 0.61803398875) % 1, target: sum, keep: k > 0, scatter: k > 0 });
    this.passes.geodesic = plain;
    uWeight.value = 1;
    this.finish(shot, sum, frame);
    return { shot, camera };
  }

  /** Mean displayed luminance of an earlier frame, read back without stalling the GPU. */
  readMeter() {
    const { gl, meter } = this;
    const source = this.targets.down.at(-1);
    if (meter.sync) {
      const state = gl.clientWaitSync(meter.sync, 0, 0);
      if (state === gl.TIMEOUT_EXPIRED) return meter.value;
      gl.deleteSync(meter.sync);
      meter.sync = null;
      const data = new Float32Array(meter.bytes / 4);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, meter.buffer);
      gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, data);
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
      let sum = 0;
      for (let i = 0; i < data.length; i += 4) sum += Math.min(0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2], 8) ** 0.5;
      meter.value = (sum / (data.length / 4)) ** 2;
      meter.serial = (meter.serial ?? 0) + 1;
    }
    const bytes = source.width * source.height * 16;
    if (!meter.buffer || meter.bytes !== bytes) {
      if (meter.buffer) gl.deleteBuffer(meter.buffer);
      meter.buffer = gl.createBuffer();
      meter.bytes = bytes;
      gl.bindBuffer(gl.PIXEL_PACK_BUFFER, meter.buffer);
      gl.bufferData(gl.PIXEL_PACK_BUFFER, bytes, gl.STREAM_COPY);
    }
    this.renderer.setRenderTarget(source);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, meter.buffer);
    gl.readPixels(0, 0, source.width, source.height, gl.RGBA, gl.FLOAT, 0);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null);
    meter.sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    this.renderer.setRenderTarget(null);
    return meter.value;
  }

  finish(shot, source, frame) {
    const { resolve, down, up, streak, finish } = this.passes;
    const t = this.targets;
    resolve.uniforms.uSource.value = source.texture;
    resolve.uniforms.uExposure.value = shot.exposure;
    this.draw(resolve, t.scene);
    let from = t.scene;
    for (let i = 0; i < t.down.length; i++) {
      down.uniforms.uSource.value = from.texture;
      down.uniforms.uTexel.value.set(1 / from.width, 1 / from.height);
      down.uniforms.uFirst.value = i === 0;
      this.draw(down, t.down[i]);
      from = t.down[i];
    }
    const climb = (start, end, out, spread) => {
      let current = t.down[start];
      for (let i = start - 1; i >= end; i--) {
        up.uniforms.uSource.value = current.texture;
        up.uniforms.uBase.value = t.down[i].texture;
        up.uniforms.uTexel.value.set(1 / current.width, 1 / current.height);
        up.uniforms.uSpread.value = spread;
        up.uniforms.uBaseWeight.value = 1;
        const target = i === end ? out : t.up[i];
        this.draw(up, target);
        current = target;
      }
    };
    const wide = t.up[2 + t.extra];
    climb(3 + t.extra, t.extra, t.tight, 0.72);
    climb(t.down.length - 1, 2 + t.extra, wide, 1.02);
    streak.uniforms.uSource.value = t.down[3 + t.extra].texture;
    streak.uniforms.uReach.value = 0.24;
    this.draw(streak, t.streak);

    const f = finish.uniforms;
    f.uScene.value = t.scene.texture;
    f.uTight.value = t.tight.texture;
    f.uWide.value = wide.texture;
    f.uStreak.value = t.streak.texture;
    f.uResolution.value.set(this.width, this.height);
    f.uBloom.value.set(0.042 * shot.bloom, 0.009 * shot.veil, shot.streak, 1);
    f.uFringe.value = shot.fringe;
    f.uVignette.value = shot.vignette;
    f.uGrain.value = shot.grain;
    f.uFade.value = shot.fade;
    f.uFlash.value = shot.flash;
    f.uSaturation.value = shot.saturation;
    f.uHueKeep.value = shot.hueKeep;
    f.uFrame.value = frame % 65536;
    f.uCard.value.set(shot.cardAlpha, shot.cardSize, shot.cardOffset, shot.titleStroke);
    f.uSpin.value = shot.spin;
    f.uReadout.value.set(shot.readoutAlpha, shot.readoutSize, ...this.shadowCentre(shot));
    this.draw(finish, null);
  }

  /** Reads the raw exit direction (xyz) and escape flag of every ray, for tests against the CPU integrator. */
  readDirections(shot, quality) {
    const { w, h } = this.targets;
    if (!this.plasma) this.renderPlasma(shot, [64, 32]);
    const target = new THREE.WebGLRenderTarget(w, h, {
      ...HALF,
      type: THREE.FloatType,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
    });
    this.renderSample(shot, quality, { target, debug: 1 });
    const data = new Float32Array(w * h * 4);
    this.renderer.readRenderTargetPixels(target, 0, 0, w, h, data);
    target.dispose();
    return { w, h, data };
  }
}
