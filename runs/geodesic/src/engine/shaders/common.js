export const FULLSCREEN_VERTEX = /* glsl */ `
precision highp float;
in vec3 position;
out vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

export const HEADER = /* glsl */ `
precision highp float;
precision highp int;
precision highp sampler3D;
precision highp samplerCube;
`;

/** PCG integer hashing: identical on every GPU, unlike sin-based hashes. */
export const HASH = /* glsl */ `
uvec3 pcg3(uvec3 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return v;
}
vec3 hash3(ivec3 p) { return vec3(pcg3(uvec3(p)) >> 8u) * (1.0 / 16777216.0); }
`;

/** Stroke lettering for the title, drawn as signed distances to lines and arcs. Cap height 1. */
export const LETTERS = /* glsl */ `
float segD(vec2 p, vec2 a, vec2 b) {
  vec2 q = p - a, d = b - a;
  return length(q - d * clamp(dot(q, d) / dot(d, d), 0.0, 1.0));
}
float arcD(vec2 p, vec2 c, float r, float mid, float halfSpan) {
  vec2 q = p - c;
  float s = sin(mid), k = cos(mid);
  q = vec2(k * q.x + s * q.y, abs(k * q.y - s * q.x));
  return atan(q.y, q.x) < halfSpan ? abs(length(q) - r) : length(q - r * vec2(cos(halfSpan), sin(halfSpan)));
}
const float LETTER_PITCH = 1.42;
float titleD(vec2 p) {
  p.x += 3.5 * LETTER_PITCH;
  float cell = clamp(floor(p.x / LETTER_PITCH + 0.5), 0.0, 7.0);
  vec2 q = p - vec2(cell * LETTER_PITCH, 0.0);
  int k = int(cell);
  float d = 1e3;
  if (k == 0) {
    d = arcD(q, vec2(0.0), 0.5, 3.185, 2.485);
    d = min(d, segD(q, vec2(0.1, 0.0), vec2(0.5, 0.0)));
    d = min(d, segD(q, vec2(0.5, 0.0), vec2(0.408, -0.29)));
  } else if (k == 1 || k == 4) {
    d = segD(q, vec2(-0.3, -0.5), vec2(-0.3, 0.5));
    d = min(d, segD(q, vec2(-0.3, 0.5), vec2(0.32, 0.5)));
    d = min(d, segD(q, vec2(-0.3, 0.0), vec2(0.22, 0.0)));
    d = min(d, segD(q, vec2(-0.3, -0.5), vec2(0.32, -0.5)));
  } else if (k == 2) {
    d = abs(length(q) - 0.5);
  } else if (k == 3) {
    d = arcD(q, vec2(-0.1, 0.0), 0.5, 0.0, 1.5707963);
    d = min(d, segD(q, vec2(-0.36, 0.5), vec2(-0.1, 0.5)));
    d = min(d, segD(q, vec2(-0.36, -0.5), vec2(-0.1, -0.5)));
    d = min(d, segD(q, vec2(-0.36, -0.5), vec2(-0.36, 0.5)));
  } else if (k == 5) {
    q.x *= 0.8;
    d = min(arcD(q, vec2(0.0, 0.25), 0.25, 2.53, 2.182), arcD(q, vec2(0.0, -0.25), 0.25, -0.611, 2.182));
  } else if (k == 6) {
    d = segD(q, vec2(0.0, -0.5), vec2(0.0, 0.5));
  } else {
    d = arcD(q, vec2(0.0), 0.5, 3.1415927, 2.41);
  }
  return d;
}
`;
