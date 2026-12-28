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
