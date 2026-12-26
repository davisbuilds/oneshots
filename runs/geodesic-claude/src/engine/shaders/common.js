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
const float LETTER_AT[8] = float[8](-4.75, -3.21, -1.69, -0.13, 1.27, 2.60, 3.65, 4.85);
float titleD(vec2 p) {
  int k = 0;
  float nearest = 1e3;
  for (int i = 0; i < 8; i++) {
    float off = abs(p.x - LETTER_AT[i]);
    if (off < nearest) { nearest = off; k = i; }
  }
  vec2 q = p - vec2(LETTER_AT[k], 0.0);
  float d = 1e3;
  if (k == 0) {
    d = min(arcD(q, vec2(0.0), 0.5, 3.4907, 2.7925), segD(q, vec2(0.13, 0.0), vec2(0.5, 0.0)));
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

/** Numerals and the few signs of the spin readout, in the same stroke. */
export const NUMERALS = /* glsl */ `
float numeralD(vec2 q, int k) {
  if (k == 0) return abs(length(vec2(q.x, q.y - clamp(q.y, -0.21, 0.21))) - 0.29);
  if (k == 1) return min(segD(q, vec2(0.06, -0.5), vec2(0.06, 0.5)), segD(q, vec2(0.06, 0.5), vec2(-0.16, 0.33)));
  if (k == 2) return min(arcD(q, vec2(0.0, 0.22), 0.28, 1.12, 1.75), min(segD(q, vec2(0.226, 0.055), vec2(-0.28, -0.5)), segD(q, vec2(-0.28, -0.5), vec2(0.29, -0.5))));
  if (k == 3) return min(arcD(q, vec2(0.0, 0.25), 0.25, 0.55, 2.1), arcD(q, vec2(0.0, -0.225), 0.275, -0.55, 2.1));
  if (k == 4) return min(segD(q, vec2(0.12, -0.5), vec2(0.12, 0.5)), min(segD(q, vec2(0.12, 0.5), vec2(-0.32, -0.22)), segD(q, vec2(-0.32, -0.22), vec2(0.32, -0.22))));
  if (k == 5) return min(arcD(q, vec2(-0.02, -0.19), 0.31, -0.25, 2.3), min(segD(q, vec2(-0.2, 0.07), vec2(-0.16, 0.5)), segD(q, vec2(-0.16, 0.5), vec2(0.25, 0.5))));
  if (k == 6) return min(abs(length(q - vec2(0.0, -0.21)) - 0.29), segD(q, vec2(-0.255, -0.07), vec2(0.10, 0.5)));
  if (k == 7) return min(segD(q, vec2(-0.28, 0.5), vec2(0.28, 0.5)), segD(q, vec2(0.28, 0.5), vec2(-0.1, -0.5)));
  if (k == 8) return min(abs(length(q - vec2(0.0, 0.265)) - 0.235), abs(length(q - vec2(0.0, -0.235)) - 0.265));
  if (k == 9) return min(abs(length(q - vec2(0.0, 0.21)) - 0.29), segD(q, vec2(0.255, 0.07), vec2(-0.10, -0.5)));
  if (k == 10) return length(q - vec2(0.0, -0.47));
  if (k == 11) return min(arcD(q * vec2(0.9, 1.0), vec2(0.0, 0.25), 0.25, 2.53, 2.182), arcD(q * vec2(0.9, 1.0), vec2(0.0, -0.25), 0.25, -0.611, 2.182));
  if (k == 12) return min(segD(q, vec2(-0.26, -0.5), vec2(-0.26, 0.5)), min(arcD(q, vec2(0.0, 0.23), 0.27, 0.0, 1.5707963), min(segD(q, vec2(-0.26, 0.5), vec2(0.0, 0.5)), segD(q, vec2(-0.26, -0.04), vec2(0.0, -0.04)))));
  if (k == 13) return segD(q, vec2(0.0, -0.5), vec2(0.0, 0.5));
  return min(segD(q, vec2(-0.32, -0.5), vec2(-0.32, 0.5)), min(segD(q, vec2(-0.32, 0.5), vec2(0.32, -0.5)), segD(q, vec2(0.32, -0.5), vec2(0.32, 0.5))));
}
/** Distance to the text SPIN 00.0 % centred on the origin, with cap height 1; the leading zero is left out. */
float readoutD(vec2 p, int tenths) {
  float d = min(numeralD(p - vec2(-4.35, 0.0), 11), numeralD(p - vec2(-3.27, 0.0), 12));
  d = min(d, min(numeralD(p - vec2(-2.51, 0.0), 13), numeralD(p - vec2(-1.67, 0.0), 14)));
  if (tenths >= 100) d = min(d, numeralD(p - vec2(0.35, 0.0), tenths / 100 % 10));
  d = min(d, numeralD(p - vec2(1.32, 0.0), tenths / 10 % 10));
  d = min(d, numeralD(p - vec2(1.95, 0.0), 10) - 0.025);
  d = min(d, numeralD(p - vec2(2.58, 0.0), tenths % 10));
  vec2 q = p - vec2(4.05, 0.0);
  d = min(d, segD(q, vec2(-0.27, -0.5), vec2(0.27, 0.5)));
  return min(d, min(abs(length(q - vec2(-0.33, 0.29)) - 0.19), abs(length(q - vec2(0.33, -0.29)) - 0.19)));
}
`;
