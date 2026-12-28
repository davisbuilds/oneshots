import { HEAD } from './common.js';

const T = globalThis.THREE;
const MAX = 128;

const VERT = `
precision highp float;
in vec3 position;
in vec3 aNext;
in vec3 aPrev;
in vec2 aSide;
in float aGlow;
uniform mat4 uViewProj;
uniform vec2 uPxNdc;
uniform float uWidth;
uniform vec2 uJit;
out float vSide;
out float vGlow;
void main() {
  vec4 c = uViewProj * vec4(position, 1.0);
  vec4 n = uViewProj * vec4(aNext, 1.0);
  vec4 p = uViewProj * vec4(aPrev, 1.0);
  float near = 0.02;
  vec2 a = p.xy / max(p.w, near);
  vec2 b = n.xy / max(n.w, near);
  vec2 dir = (b - a) / uPxNdc;
  float l = length(dir);
  dir = l > 1e-5 ? dir / l : vec2(1.0, 0.0);
  vec2 nrm = vec2(-dir.y, dir.x);
  float px = uWidth / max(c.w, near) / uPxNdc.y;
  float w = clamp(px, 1.1, 26.0);
  float dim = min(1.0, px / 1.1);
  c.xy += (nrm * aSide.x * w * 3.2 * uPxNdc - uJit) * c.w;
  gl_Position = c;
  vSide = aSide.x * 3.2;
  vGlow = c.w > near ? aGlow * mix(0.55, 1.0, dim) : 0.0;
}`;

const FRAG = `
in float vSide;
in float vGlow;
out vec4 o;
uniform vec3 uColor;
void main() {
  float g = exp(-vSide * vSide * 1.6) + 0.06 * exp(-abs(vSide) * 1.1);
  o = vec4(uColor * vGlow * g, 1.0);
}`;

export class Thread {
  constructor(shared) {
    const g = new T.BufferGeometry();
    this.attr = {};
    for (const [name, size] of [['position', 3], ['aNext', 3], ['aPrev', 3], ['aSide', 2], ['aGlow', 1]]) {
      const a = new T.BufferAttribute(new Float32Array(MAX * 2 * size), size);
      a.setUsage(T.DynamicDrawUsage);
      g.setAttribute(name, a);
      this.attr[name] = a;
    }
    const idx = [];
    for (let i = 0; i < MAX - 1; i++) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 2, i * 2 + 1, i * 2 + 3);
    g.setIndex(idx);
    this.uniforms = {
      uViewProj: { value: new T.Matrix4() }, uPxNdc: { value: new T.Vector2() }, uWidth: { value: 0.01 }, uJit: shared.uJit, uColor: { value: new T.Vector3(1, 1, 1) },
    };
    const m = new T.RawShaderMaterial({
      glslVersion: T.GLSL3, vertexShader: VERT, fragmentShader: HEAD + FRAG, uniforms: this.uniforms, depthTest: false, depthWrite: false, side: T.DoubleSide,
      blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
    });
    this.mesh = new T.Mesh(g, m);
    this.mesh.frustumCulled = false;
    this.scene = new T.Scene();
    this.scene.add(this.mesh);
    this.geometry = g;
  }

  update(s, viewProj, pxNdc) {
    const n = Math.min(MAX, s.points.length);
    const { position, aNext, aPrev, aSide, aGlow } = this.attr;
    for (let i = 0; i < n; i++) {
      const p = s.points[i];
      const q = s.points[Math.min(n - 1, i + 1)];
      const r = s.points[Math.max(0, i - 1)];
      for (let k = 0; k < 2; k++) {
        const v = i * 2 + k;
        position.setXYZ(v, p[0], p[1], p[2]);
        aNext.setXYZ(v, q[0], q[1], q[2]);
        aPrev.setXYZ(v, r[0], r[1], r[2]);
        aSide.setXY(v, k ? 1 : -1, 0);
        aGlow.setX(v, p[3]);
      }
    }
    for (const a of Object.values(this.attr)) a.needsUpdate = true;
    this.geometry.setDrawRange(0, (n - 1) * 6);
    this.uniforms.uViewProj.value.copy(viewProj);
    this.uniforms.uPxNdc.value.set(...pxNdc);
    this.uniforms.uWidth.value = s.width;
    this.uniforms.uColor.value.fromArray(s.color);
  }
}

const SPARK_VERT = `
precision highp float;
in vec3 position;
uniform mat4 uViewProj;
uniform vec3 uHead;
uniform vec2 uJit;
uniform float uSize;
void main() {
  vec4 c = uViewProj * vec4(uHead, 1.0);
  c.xy -= uJit * c.w;
  gl_Position = c.w > 0.0 ? c : vec4(9.0, 9.0, 9.0, 1.0);
  gl_PointSize = uSize;
}`;

const SPARK_FRAG = `
out vec4 o;
uniform vec3 uColor;
uniform float uPower;
uniform float uBurst;
uniform float uSize;
uniform float uK;
uniform float uPure;
void main() {
  vec2 q = (gl_PointCoord - 0.5) * uSize / uK;
  float r = length(q);
  vec2 a = abs(q);
  float core = 11.0 * exp(-r * r / 9.0) + 0.60 * exp(-r / 6.5) + 0.080 * exp(-r / 24.0);
  float ray = exp(-a.x / 26.0) * exp(-a.y / 0.8) + exp(-a.y / 26.0) * exp(-a.x / 0.8);
  float bloom = 6.0 * exp(-r * r / 60.0) + 0.75 * exp(-r / 26.0) + 0.9 * ray;
  float rim = smoothstep(uSize / uK * 0.5, uSize / uK * 0.32, r);
  vec3 cool = mix(uColor, vec3(0.80, 0.90, 1.12), 0.35 * (1.0 - uPure));
  o = vec4((mix(cool, vec3(1.0), exp(-r / 5.0) * (1.0 - 0.85 * uPure)) * (core + 0.35 * ray) * uPower + uColor * bloom * uBurst) * rim, 1.0);
}`;

export class Spark {
  constructor(shared) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(3), 3));
    this.uniforms = {
      uViewProj: { value: new T.Matrix4() }, uHead: { value: new T.Vector3() }, uJit: shared.uJit, uSize: { value: 200 }, uK: { value: 1 },
      uColor: { value: new T.Vector3(1, 1, 1) }, uPower: { value: 1 }, uBurst: { value: 0 }, uPure: { value: 0 },
    };
    const m = new T.RawShaderMaterial({
      glslVersion: T.GLSL3, vertexShader: SPARK_VERT, fragmentShader: HEAD + SPARK_FRAG, uniforms: this.uniforms, depthTest: false, depthWrite: false,
      blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.OneFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
    });
    const points = new T.Points(g, m);
    points.frustumCulled = false;
    this.scene = new T.Scene();
    this.scene.add(points);
  }

  update(s, viewProj, height) {
    const u = this.uniforms;
    u.uViewProj.value.copy(viewProj);
    u.uHead.value.set(s.head[0], s.head[1], s.head[2]);
    u.uK.value = height / 804;
    u.uSize.value = Math.min(500, 230 * u.uK.value);
    u.uColor.value.fromArray(s.color);
    u.uPower.value = s.power;
    u.uBurst.value = s.burst;
    u.uPure.value = s.pure ?? 0;
  }
}

const GRAIN_FRAG = `
out vec4 o;
uniform float uSize;
uniform float uTurn;
uniform float uLit;
uniform float uPower;
void main() {
  vec2 q = (gl_PointCoord - 0.5) * 2.0;
  q.y = -q.y;
  float tilt = 0.62 + 0.30 * sin(uTurn * 0.7);
  float c = cos(uTurn * 0.35), s = sin(uTurn * 0.35);
  q = mat2(c, -s, s, c) * q;
  q.y /= tilt;
  float a = atan(q.y, q.x), r = length(q);
  float side = PI / 3.0;
  float k = floor(a / side);
  float mid = (k + 0.5) * side;
  float edge = r * cos(a - mid) / cos(side * 0.5);
  float aa = 3.0 / uSize;
  float inside = 1.0 - smoothstep(0.62 - aa, 0.62 + aa, edge);
  float inner = 1.0 - smoothstep(0.34 - aa, 0.34 + aa, edge);
  float facet = 0.30 + 0.70 * pow(0.5 + 0.5 * cos(mid - 2.1 + uTurn * 0.22), 3.0);
  float rim = smoothstep(0.62 - 3.5 * aa, 0.62 - aa, edge) * inside;
  float spoke = exp(-abs(r * sin(a - k * side)) * uSize * 0.22) * inside * (1.0 - inner);
  vec3 ice = mix(vec3(0.46, 0.66, 0.86) * facet, vec3(0.62, 0.80, 0.95) * 0.42, inner);
  vec3 col = ice * inside + vec3(1.0, 0.97, 0.92) * (rim * 0.7 + spoke * 0.35);
  col += vec3(1.0, 0.96, 0.88) * exp(-r * r * 5.0) * uLit * 0.55;
  float cover = inside * 0.86 * uPower;
  o = vec4(col * (0.22 + uLit) * uPower, 1.0 - cover);
}`;

export class IceGrain {
  constructor(shared) {
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(3), 3));
    this.uniforms = {
      uViewProj: { value: new T.Matrix4() }, uHead: { value: new T.Vector3() }, uJit: shared.uJit, uSize: { value: 40 }, uTurn: { value: 0 }, uLit: { value: 0 }, uPower: { value: 1 },
    };
    const m = new T.RawShaderMaterial({
      glslVersion: T.GLSL3, vertexShader: SPARK_VERT, fragmentShader: HEAD + GRAIN_FRAG, uniforms: this.uniforms, depthTest: false, depthWrite: false,
      blending: T.CustomBlending, blendSrc: T.OneFactor, blendDst: T.SrcAlphaFactor, blendSrcAlpha: T.ZeroFactor, blendDstAlpha: T.OneFactor,
    });
    const points = new T.Points(g, m);
    points.frustumCulled = false;
    this.scene = new T.Scene();
    this.scene.add(points);
  }

  update(s, viewProj, height) {
    const u = this.uniforms;
    u.uViewProj.value.copy(viewProj);
    u.uHead.value.set(s.at[0], s.at[1], s.at[2]);
    u.uSize.value = (s.size * 2 * height) / 804;
    u.uTurn.value = s.turn;
    u.uLit.value = s.lit;
    u.uPower.value = s.power;
  }
}
