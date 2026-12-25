import { photonFromFrame, tracePhoton } from '../physics/geodesic.js';
import { azimuthOffset, horizonRadius, iscoRadius, photonOrbitRadius } from '../physics/kerr.js';
import { cameraLegs } from '../physics/observer.js';
import { RAY_FRAGMENT, RAY_VERTEX, SHELL_FRAGMENT, SHELL_VERTEX } from './shaders/foreground.js';

export const RAY_KINDS = { escaped: 0, captured: 1, orbited: 2 };
const TAU = 2 * Math.PI;

/** The point at distance reach from the origin on the straight line from p (inside) to q (outside). */
function cutAt(p, q, reach) {
  const d = q.map((v, i) => v - p[i]);
  const dd = d.reduce((sum, v) => sum + v * v, 0);
  const pd = p.reduce((sum, v, i) => sum + v * d[i], 0);
  const pp = p.reduce((sum, v) => sum + v * v, 0);
  const t = (-pd + Math.sqrt(Math.max(pd * pd - dd * (pp - reach * reach), 0))) / dd;
  return p.map((v, i) => v + t * d[i]);
}

/**
 * One light ray launched forward in time from a drawing-space point.
 * The integrator runs photons backwards; Kerr is unchanged by reversing t and φ
 * together, so the mirrored backward ray is the forward ray. Azimuths are the
 * ingoing Kerr coordinate, in which infalling light crosses the horizon smoothly.
 */
export function launchRay(a, from, heading, { reach = 60, quality = 0.22 } = {}) {
  const r = Math.hypot(...from);
  const theta = Math.acos(from[2] / r);
  const phi = Math.atan2(from[1], from[0]);
  const [st, ct, sp, cp] = [Math.sin(theta), Math.cos(theta), Math.sin(phi), Math.cos(phi)];
  const er = [st * cp, st * sp, ct];
  const eth = [ct * cp, ct * sp, -st];
  const eph = [-sp, cp, 0];
  const along = (e) => heading[0] * e[0] + heading[1] * e[1] + heading[2] * e[2];
  const local = [along(er), along(eth), -along(eph)];
  const legs = cameraLegs({ a, r, theta, hover: 1 }, { right: [0, 0, 1], up: [0, -1, 0], forward: [1, 0, 0] });
  const k = legs.e0.map((v, i) => v - local[0] * legs.forward[i] + local[1] * legs.up[i] - local[2] * legs.right[i]);
  const start = azimuthOffset(a, r);
  const edge = horizonRadius(a) * 1.012;
  const points = [from];
  let swept = 0;
  let last = 0;
  let previous = from.map((v) => v / r);
  const { outcome } = tracePhoton(photonFromFrame(a, r, theta, k), {
    quality,
    maxSteps: 1200,
    onStep: (p) => {
      const here = 1 / Math.max(p.y[3], 1e-6);
      if (here < edge) return true;
      const turn = Math.atan2(p.y[1], p.y[0]) + p.drag;
      last = turn + TAU * Math.round((last - turn) / TAU);
      const at = phi - last + 2 * (azimuthOffset(a, here) - start);
      const s = Math.sqrt(Math.max(1 - p.y[2] ** 2, 0));
      const n = [s * Math.cos(at), s * Math.sin(at), p.y[2]];
      swept += Math.acos(Math.min(1, Math.max(-1, n[0] * previous[0] + n[1] * previous[1] + n[2] * previous[2])));
      previous = n;
      const point = n.map((v) => v * Math.min(here, 1e5));
      points.push(here > reach ? cutAt(points[points.length - 1], point, reach) : point);
      return here > reach;
    },
  });
  const fell = outcome === 'captured' || Math.hypot(...points[points.length - 1]) < 4;
  const kind = fell ? RAY_KINDS.captured : swept > 1.5 * Math.PI ? RAY_KINDS.orbited : RAY_KINDS.escaped;
  return { points, kind, swept };
}

/** A fan of parallel light rays and the surfaces that decide their fate, drawn in the coordinate space r n. */
export class RayFan {
  constructor(foreground) {
    this.visible = false;
    this.group = new THREE.Group();
    this.group.matrixAutoUpdate = false;
    this.settings = { count: 49, centre: -5.2, spread: 1.8, tilt: 0.18, azimuth: 0, distance: 30 };
    this.tally = { escaped: 0, captured: 0, orbited: 0 };
    this.key = '';
    this.uniforms = {
      uResolution: foreground.shared.uResolution,
      uClock: { value: 0 },
      uPeriod: { value: 46 },
      uWidth: { value: 1.1 },
    };
    const material = (vertexShader, fragmentShader, options) =>
      new THREE.RawShaderMaterial({
        glslVersion: THREE.GLSL3,
        vertexShader,
        fragmentShader,
        uniforms: this.uniforms,
        transparent: true,
        blending: THREE.CustomBlending,
        blendSrc: THREE.OneFactor,
        blendDst: THREE.OneMinusSrcAlphaFactor,
        side: THREE.DoubleSide,
        ...options,
      });
    this.rays = new THREE.Mesh(new THREE.BufferGeometry(), material(RAY_VERTEX, RAY_FRAGMENT, { depthWrite: false }));
    this.shell = new THREE.Mesh(new THREE.BufferGeometry(), material(SHELL_VERTEX, SHELL_FRAGMENT, { transparent: false, blending: THREE.NoBlending }));
    this.wires = new THREE.LineSegments(new THREE.BufferGeometry(), material(SHELL_VERTEX, SHELL_FRAGMENT, { depthWrite: false }));
    [this.shell, this.wires, this.rays].forEach((mesh, i) => {
      mesh.frustumCulled = false;
      mesh.renderOrder = i;
      this.group.add(mesh);
    });
  }

  configure(settings) {
    Object.assign(this.settings, settings);
  }

  rebuild(a) {
    const key = JSON.stringify([a, this.settings]);
    if (key === this.key) return;
    this.key = key;
    const { count, centre, spread, tilt, azimuth, distance } = this.settings;
    const source = [Math.cos(azimuth), Math.sin(azimuth), 0];
    const across = [-Math.sin(azimuth) * Math.cos(tilt), Math.cos(azimuth) * Math.cos(tilt), Math.sin(tilt)];
    const position = [];
    const ahead = [];
    const trail = [];
    const index = [];
    this.tally = { escaped: 0, captured: 0, orbited: 0 };
    for (let i = 0; i < count; i++) {
      const b = centre + spread * (count > 1 ? (2 * i) / (count - 1) - 1 : 0);
      const from = source.map((v, k) => v * distance + across[k] * b);
      const { points, kind } = launchRay(a, from, source.map((v) => -v));
      this.tally[Object.keys(RAY_KINDS)[kind]] += 1;
      let length = 0;
      for (let j = 0; j < points.length; j++) {
        const here = points[j];
        const next = points[j + 1] ?? here.map((v, k) => 2 * v - points[j - 1][k]);
        const base = position.length / 3;
        for (const side of [-1, 1]) {
          position.push(...here);
          ahead.push(...next);
          trail.push(length, kind, 1, side);
        }
        if (j + 1 < points.length) index.push(base, base + 1, base + 2, base + 2, base + 1, base + 3);
        length += Math.hypot(next[0] - here[0], next[1] - here[1], next[2] - here[2]);
      }
    }
    const { geometry } = this.rays;
    geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(position), 3));
    geometry.setAttribute('ahead', new THREE.BufferAttribute(new Float32Array(ahead), 3));
    geometry.setAttribute('trail', new THREE.BufferAttribute(new Float32Array(trail), 4));
    geometry.setIndex(new THREE.BufferAttribute(new Uint32Array(index), 1));
    this.rebuildShells(a);
  }

  rebuildShells(a) {
    const horizon = horizonRadius(a);
    const ball = new THREE.SphereGeometry(horizon, 64, 40);
    const n = ball.getAttribute('position').count;
    const tint = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) tint[i * 4 + 3] = 1;
    ball.setAttribute('tint', new THREE.BufferAttribute(tint, 4));
    this.shell.geometry.dispose();
    this.shell.geometry = ball;
    const points = [];
    const colours = [];
    const ring = (at, colour, dash = 1, segments = 256) => {
      for (let i = 0; i < segments; i++) {
        if (i % dash >= Math.max(1, dash * 0.6)) continue;
        points.push(...at((TAU * i) / segments), ...at((TAU * (i + 1)) / segments));
        colours.push(...colour, ...colour);
      }
    };
    const flat = (radius) => (t) => [radius * Math.cos(t), radius * Math.sin(t), 0];
    const skin = horizon * 1.004;
    for (let i = 1; i < 8; i++) {
      const th = (Math.PI * i) / 8;
      ring((t) => [skin * Math.sin(th) * Math.cos(t), skin * Math.sin(th) * Math.sin(t), skin * Math.cos(th)], [0.17, 0.155, 0.14, 0.3], 1, 96);
    }
    for (let i = 0; i < 8; i++) {
      const p = (Math.PI * i) / 8;
      ring((t) => [skin * Math.sin(t) * Math.cos(p), skin * Math.sin(t) * Math.sin(p), skin * Math.cos(t)], [0.17, 0.155, 0.14, 0.3], 1, 96);
    }
    ring(flat(photonOrbitRadius(a, true)), [0.95, 0.72, 0.30, 0.9]);
    ring(flat(photonOrbitRadius(a, false)), [0.80, 0.56, 0.22, 0.7], 6);
    ring(flat(iscoRadius(a)), [0.24, 0.30, 0.34, 0.5], 10);
    for (const radius of [10, 20, 30]) ring(flat(radius), [0.05, 0.06, 0.07, 0.2]);
    const wires = new THREE.BufferGeometry();
    wires.setAttribute('position', new THREE.BufferAttribute(new Float32Array(points), 3));
    wires.setAttribute('tint', new THREE.BufferAttribute(new Float32Array(colours), 4));
    this.wires.geometry.dispose();
    this.wires.geometry = wires;
  }

  /** Points worth naming, in view space, for the spin and camera of the last frame drawn. */
  landmarks(a, azimuth) {
    const prograde = photonOrbitRadius(a, true);
    const retrograde = photonOrbitRadius(a, false);
    const on = (radius, turn) => [radius * Math.cos(azimuth + turn), radius * Math.sin(azimuth + turn), 0];
    const marks = [
      { name: 'Event horizon', at: [0, 0, horizonRadius(a)] },
      { name: 'Last stable orbit', at: on(iscoRadius(a), 4.0) },
      { name: retrograde - prograde > 0.5 ? 'Light can circle here, with the spin' : 'Light can circle here', at: on(prograde, 2.2) },
    ];
    if (retrograde - prograde > 0.5) marks.push({ name: 'and here, against it', at: on(retrograde, 1.75) });
    const point = new THREE.Vector3();
    return marks.map(({ name, at }) => ({ name, at: point.set(...at).applyMatrix4(this.group.matrix).toArray() }));
  }

  place(shot, camera, view) {
    this.rebuild(shot.spin);
    this.uniforms.uClock.value = shot.rayClock ?? 0;
    const c = Math.cos(-camera.azimuth);
    const s = Math.sin(-camera.azimuth);
    const { eye, right, up, forward } = view;
    const row = (e, flip = 1) => {
      const turned = [e[0] * c + e[1] * s, -e[0] * s + e[1] * c, e[2]].map((v) => v * flip);
      return [...turned, -flip * (e[0] * eye[0] + e[1] * eye[1] + e[2] * eye[2])];
    };
    this.group.matrix.set(...row(right), ...row(up), ...row(forward, -1), 0, 0, 0, 1);
    this.group.matrixWorldNeedsUpdate = true;
  }
}
