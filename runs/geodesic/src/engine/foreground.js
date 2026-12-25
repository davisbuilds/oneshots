import { blackbodyColor, WHITE_BALANCE } from '../physics/blackbody.js';
import { connectNull } from '../physics/geodesic.js';
import { azimuthOffset, circularOrbit } from '../physics/kerr.js';
import { MOON_ORBIT, moonAzimuth } from '../film/orbit.js';
import { cross, dot, normalize } from '../film/shot.js';
import { buildDebris, buildMoon, buildTail, TAIL_BOX } from './moon.js';
import {
  DEBRIS_FRAGMENT,
  DEBRIS_VERTEX,
  GATHER_FRAGMENT,
  MOON_FRAGMENT,
  MOON_VERTEX,
  TAIL_FRAGMENT,
  TAIL_VERTEX,
} from './shaders/foreground.js';

const add = (p, q, s = 1) => p.map((v, i) => v + s * q[i]);

/** Flat drawing frame of a camera at azimuth 0: eye position and view axes. */
/** The vapour is soft, so within one light sample only every so many moments march it again. */
const VAPOUR_STRIDE = 5;

export function drawingCamera({ observer, orientation }) {
  const { r, theta } = observer;
  const s = Math.sin(theta);
  const c = Math.cos(theta);
  const er = [s, 0, c];
  const eth = [c, 0, -s];
  const eph = [0, 1, 0];
  const mix = ([x, y, z]) => er.map((v, i) => x * v + y * eth[i] + z * eph[i]);
  return {
    eye: er.map((v) => v * r),
    right: mix(orientation.right),
    up: mix(orientation.up),
    forward: mix(orientation.forward),
  };
}

function rotationBetween(from, to) {
  const axis = cross(from, to);
  const c = dot(from, to);
  const k = 1 / (1 + Math.max(c, -0.9999));
  return (v) => {
    const av = dot(axis, v);
    const x = cross(axis, v);
    return v.map((q, i) => q * c + x[i] + axis[i] * av * k);
  };
}

export class Foreground {
  constructor(engine) {
    this.engine = engine;
    this.renderer = engine.renderer;
    this.camera = new THREE.PerspectiveCamera(40, 1, 0.01, 4000);
    this.camera.matrixAutoUpdate = false;
    this.scene = new THREE.Scene();
    this.body = new THREE.Group();
    this.body.matrixAutoUpdate = false;
    this.scene.add(this.body);
    this.glowScene = new THREE.Scene();
    this.tailBody = new THREE.Group();
    this.tailBody.matrixAutoUpdate = false;
    this.glowScene.add(this.tailBody);
    const value = (v) => ({ value: v });
    this.shared = {
      uNoise: value(engine.noise.texture),
      uGalaxy: value(engine.galaxy.texture),
      uToSky: value({ isMatrix3: true, elements: new Array(9).fill(0) }),
      uEyeToBody: value({ isMatrix3: true, elements: new Array(9).fill(0) }),
      uSun: value([new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]),
      uSunColor: value([new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()]),
      uAmbient: value(1.2),
      uGain: value(1),
      uResolution: value(new THREE.Vector2()),
      uTumble: value(0),
      uDrift: value(0),
      uSolid: value(null),
      uDither: engine.passes.geodesic.uniforms.uDither,
      uStratum: engine.passes.geodesic.uniforms.uStratum,
      uOrigin: value(new THREE.Vector4()),
      uBoxLow: value(new THREE.Vector3(...TAIL_BOX.low)),
      uBoxHigh: value(new THREE.Vector3(...TAIL_BOX.high)),
    };
    this.gather = engine.pass(GATHER_FRAGMENT, { uColor: null, uDistance: null, uGlow: null, uWeight: 1 }, true);
    this.extras = [];
    this.built = false;
  }

  /** Adds an object with a visible flag and a place(shot, camera, view) method, drawn with the moon. */
  add(extra) {
    this.extras.push(extra);
    this.scene.add(extra.group);
  }

  material(vertexShader, fragmentShader, options = {}) {
    return new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3,
      vertexShader,
      fragmentShader,
      uniforms: this.shared,
      blending: THREE.NoBlending,
      ...options,
    });
  }

  build() {
    if (this.built) return;
    this.built = true;
    const add3 = (geometry, material, parent) => {
      const mesh = new THREE.Mesh(geometry, material);
      mesh.frustumCulled = false;
      parent.add(mesh);
      return mesh;
    };
    add3(buildMoon(), this.material(MOON_VERTEX, MOON_FRAGMENT), this.body);
    add3(buildDebris(), this.material(DEBRIS_VERTEX, DEBRIS_FRAGMENT), this.body);
    add3(
      buildTail(),
      this.material(TAIL_VERTEX, TAIL_FRAGMENT, {
        depthTest: false,
        depthWrite: false,
        side: THREE.BackSide,
        transparent: true,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneFactor,
      }),
      this.tailBody,
    );
  }

  setSize(w, h) {
    this.solid?.dispose();
    this.glowTarget?.dispose();
    this.means?.forEach((mean) => mean.dispose());
    const common = {
      type: THREE.HalfFloatType,
      format: THREE.RGBAFormat,
      minFilter: THREE.NearestFilter,
      magFilter: THREE.NearestFilter,
      colorSpace: THREE.LinearSRGBColorSpace,
    };
    const layers = (options) => {
      const target = new THREE.WebGLRenderTarget(w, h, { ...common, ...options, count: 2 });
      target.textures[1].format = THREE.RedFormat;
      return target;
    };
    this.solid = layers({ depthBuffer: true });
    this.means = [0, 1].map(() => layers({ depthBuffer: false }));
    this.glowTarget = new THREE.WebGLRenderTarget(w, h, { ...common, depthBuffer: false });
    this.shared.uSolid.value = this.solid.textures[1];
    this.shared.uResolution.value.set(w, h);
    this.w = w;
    this.h = h;
  }

  /** Puts the moon where its light arrives from: on the direction of the null geodesic that joins it to the camera. */
  placeMoon(shot, camera, view) {
    const { radius } = MOON_ORBIT;
    const a = shot.spin;
    const azimuth = moonAzimuth(a, shot.time) + azimuthOffset(a, radius) - camera.azimuth;
    const radial = [Math.cos(azimuth), Math.sin(azimuth), 0];
    const target = radial.map((v) => v * radius);
    const offset = add(target, view.eye, -1);
    const range = Math.hypot(...offset);
    const flat = normalize(offset);
    const local = [dot(flat, view.right), dot(flat, view.up), dot(flat, view.forward)];
    const link = connectNull(camera.observer, camera.legs, target, local);
    const seen = link ? link.direction : local;
    const turn = rotationBetween(local, seen);
    const toView = (v) => {
      const [x, y, z] = turn([dot(v, view.right), dot(v, view.up), dot(v, view.forward)]);
      return [x, y, -z];
    };
    const axes = [radial, [-radial[1], radial[0], 0], [0, 0, 1]].map(toView);
    const size = shot.moonSize;
    const at = [seen[0] * range, seen[1] * range, -seen[2] * range];
    const m = this.body.matrix;
    m.set(
      axes[0][0] * size, axes[1][0] * size, axes[2][0] * size, at[0],
      axes[0][1] * size, axes[1][1] * size, axes[2][1] * size, at[1],
      axes[0][2] * size, axes[1][2] * size, axes[2][2] * size, at[2],
      0, 0, 0, 1,
    );
    this.tailBody.matrix.copy(m);
    this.body.matrixWorldNeedsUpdate = true;
    this.tailBody.matrixWorldNeedsUpdate = true;

    this.shared.uEyeToBody.value.elements = [
      axes[0][0], axes[1][0], axes[2][0],
      axes[0][1], axes[1][1], axes[2][1],
      axes[0][2], axes[1][2], axes[2][2],
    ];
    this.shared.uOrigin.value.set(...axes.map((axis) => -dot(axis, at) / size), size);
    const bodyWorld = (azimuth + camera.azimuth) % (2 * Math.PI);
    const cw = Math.cos(bodyWorld);
    const sw = Math.sin(bodyWorld);
    const e = shot.skyFrame.elements;
    const column = (x, y) => [0, 1, 2].map((i) => e[i] * x + e[3 + i] * y);
    this.shared.uToSky.value.elements = [...column(cw, sw), ...column(-sw, cw), e[6], e[7], e[8]];

    const { ut, omega } = circularOrbit(a, radius);
    const g = link ? 1 / (ut * (link.photon.E - omega * link.photon.L)) : 1;
    this.lightMoon(shot, g);
    this.moon = { range, seen, g, solved: Boolean(link) };
    this.defaultDistance = range;
  }

  /** The disk as three broad sources seen from the moon: the inner glow, the approaching limb and the receding limb. */
  lightMoon(shot, g) {
    const { uSun, uSunColor, uGain, uAmbient, uTumble, uDrift } = this.shared;
    const white = blackbodyColor(WHITE_BALANCE);
    const tint = (t) => blackbodyColor(Math.max(t, 900)).map((v, i) => v / white[i]);
    const t = shot.diskTemperature;
    const set = (i, d, temperature, power) => {
      uSun.value[i].fromArray(normalize(d));
      const p = power * shot.diskGain * shot.moonLight;
      uSunColor.value[i].fromArray(tint(temperature).map((v) => (0.24 + 0.76 * v) * p));
    };
    set(0, [-1, 0, 0.16], t * 1.45, 1.9);
    set(1, [-0.86, -0.5, 0.10], t * 1.75, 1.3);
    set(2, [-0.86, 0.5, 0.05], t * 1.1, 0.8);
    uGain.value = Math.min(g ** 4, 4);
    uAmbient.value = 5.0 * shot.skyGain;
    uTumble.value = shot.time * 0.05;
    uDrift.value = shot.time * 0.06;
  }

  /** What the geodesic pass reads: the latest moment by itself, or one of the running means. */
  layer(mean) {
    const [color, distance] = (mean ?? this.solid).textures;
    return { color, distance, glow: this.glowTarget.texture, averaged: Boolean(mean), defaultDistance: this.defaultDistance };
  }

  /** Empties the running mean over the whole frame. */
  open() {
    this.clear(this.means[1]);
  }

  clear(target) {
    this.renderer.setRenderTarget(target);
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.clear(true, false, false);
  }

  /** Averages several moments of the shutter, so that near rocks blur smoothly without more light samples. */
  renderMoments(moments, share) {
    const [now, frame] = this.means;
    const { uniforms } = this.gather;
    this.clear(now);
    for (const [i, { shot, camera, jitter }] of moments.entries()) {
      if (!this.render(shot, camera, jitter, i % VAPOUR_STRIDE === 0)) return null;
      const { color, distance, glow } = this.layer();
      uniforms.uColor.value = color;
      uniforms.uDistance.value = distance;
      uniforms.uGlow.value = glow;
      [[now, 1], [frame, share]].forEach(([target, weight]) => {
        uniforms.uWeight.value = weight / moments.length;
        this.engine.draw(this.gather, target);
      });
    }
    return this.layer(now);
  }

  render(shot, camera, jitter, vapour = true) {
    const showMoon = shot.moon > 0;
    this.extras.forEach((x) => (x.group.visible = x.visible));
    const extras = this.extras.filter((x) => x.visible);
    if (!showMoon && !extras.length) return false;
    if (showMoon) this.build();
    const view = drawingCamera(camera);
    this.view = view;
    const { tan, aspect } = camera;
    const near = showMoon ? 0.004 : 0.05;
    const jx = (-2 * jitter[0]) / this.w;
    const jy = (-2 * jitter[1]) / this.h;
    const far = 4000;
    this.camera.projectionMatrix.set(
      1 / (tan * aspect), 0, -jx, 0,
      0, 1 / tan, -jy, 0,
      0, 0, -(far + near) / (far - near), (-2 * far * near) / (far - near),
      0, 0, -1, 0,
    );
    this.camera.projectionMatrixInverse.copy(this.camera.projectionMatrix).invert();
    this.body.visible = showMoon;
    if (showMoon) this.placeMoon(shot, camera, view);
    else this.defaultDistance = 1e6;
    extras.forEach((x) => x.place(shot, camera, view));
    this.renderer.setRenderTarget(this.solid);
    this.renderer.setClearColor(0x000000, 0);
    this.renderer.clear(true, true, false);
    this.renderer.render(this.scene, this.camera);
    if (!vapour) return true;
    this.renderer.setRenderTarget(this.glowTarget);
    this.renderer.clear(true, false, false);
    if (showMoon) this.renderer.render(this.glowScene, this.camera);
    return true;
  }
}
