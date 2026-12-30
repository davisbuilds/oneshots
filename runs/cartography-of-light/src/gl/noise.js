import { HASH } from './common.js';
import { pass, volume } from './passes.js';

export const NOISE_SIZE = 128;

const FRAG = `
in vec2 vNdc;
out vec4 o;
uniform float uSlice;
${HASH}
ivec3 wrapi(ivec3 p, int n) { return ((p % n) + n) % n; }
vec3 grad(ivec3 c, int n, int s) {
  vec3 h = hash3i(wrapi(c, n) + ivec3(s, s * 3, s * 7));
  float z = h.x * 2.0 - 1.0;
  float a = h.y * TAU;
  float r = sqrt(max(0.0, 1.0 - z * z));
  return vec3(r * cos(a), r * sin(a), z);
}
float perlin(vec3 p, int n, int s) {
  p *= float(n);
  ivec3 i = ivec3(floor(p));
  vec3 f = fract(p);
  vec3 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  float v[8];
  for (int k = 0; k < 8; k++) {
    ivec3 d = ivec3(k & 1, (k >> 1) & 1, (k >> 2) & 1);
    v[k] = dot(grad(i + d, n, s), f - vec3(d));
  }
  float a = mix(mix(v[0], v[1], u.x), mix(v[2], v[3], u.x), u.y);
  float b = mix(mix(v[4], v[5], u.x), mix(v[6], v[7], u.x), u.y);
  return mix(a, b, u.z);
}
float worley(vec3 p, int n, int s) {
  p *= float(n);
  ivec3 i = ivec3(floor(p));
  vec3 f = fract(p);
  float m = 9.0;
  for (int x = -1; x <= 1; x++) for (int y = -1; y <= 1; y++) for (int z = -1; z <= 1; z++) {
    ivec3 d = ivec3(x, y, z);
    vec3 q = vec3(d) + hash3i(wrapi(i + d, n) + ivec3(s * 11, s, s * 5)) - f;
    m = min(m, dot(q, q));
  }
  return 1.0 - clamp(sqrt(m), 0.0, 1.0);
}
float pfbm(vec3 p, int n, int s) {
  float a = 0.5, v = 0.0;
  for (int i = 0; i < 5; i++) { v += a * perlin(p, n, s + i); n *= 2; a *= 0.5; }
  return v;
}
float wfbm(vec3 p, int n, int s) {
  return worley(p, n, s) * 0.625 + worley(p, n * 2, s + 1) * 0.25 + worley(p, n * 4, s + 2) * 0.125;
}
void main() {
  vec3 p = vec3(vNdc * 0.5 + 0.5, uSlice);
  float a = pfbm(p, 4, 3);
  float b = pfbm(p, 4, 37);
  float w = wfbm(p, 4, 5);
  float w2 = wfbm(p, 8, 23);
  float pw = clamp((a * 1.6 + 0.5 - (1.0 - w)) / max(w, 1e-3), 0.0, 1.0);
  o = vec4(clamp(a * 1.35 + 0.5, 0.0, 1.0), pw, w2, clamp(b * 1.35 + 0.5, 0.0, 1.0));
}`;

export function bakeNoise(screen) {
  const rt = volume(NOISE_SIZE, NOISE_SIZE, NOISE_SIZE, { repeat: true });
  const m = pass(FRAG, { uSlice: { value: 0 } });
  for (let i = 0; i < NOISE_SIZE; i++) {
    m.uniforms.uSlice.value = (i + 0.5) / NOISE_SIZE;
    screen.draw(m, rt, i);
  }
  m.dispose();
  const { renderer } = screen;
  const gl = renderer.getContext();
  renderer.setRenderTarget(null);
  renderer.state.bindTexture(gl.TEXTURE_3D, renderer.properties.get(rt.texture).__webglTexture);
  gl.generateMipmap(gl.TEXTURE_3D);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_NEAREST);
  renderer.state.unbindTexture();
  return rt.texture;
}
