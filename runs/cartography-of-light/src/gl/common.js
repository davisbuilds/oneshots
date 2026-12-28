export const VERT = `
in vec3 position;
out vec2 vNdc;
void main() {
  vNdc = position.xy;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

export const HEAD = `
precision highp float;
precision highp int;
precision highp sampler3D;
precision highp sampler2D;
#define PI 3.14159265358979
#define TAU 6.28318530717959
`;

export const CAMERA = `
in vec2 vNdc;
uniform vec3 uR, uU, uF;
uniform vec2 uTan;
uniform vec2 uJit;
uniform float uPix;
uniform float uSeed;
uniform float uFine;
uniform float uTime;
vec3 rayDir() {
  vec2 p = vNdc + uJit;
  return normalize(uF + p.x * uTan.x * uR + p.y * uTan.y * uU);
}
float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
float glare(vec2 q, float reach) {
  vec2 a = abs(q);
  float w = uPix * 0.95;
  return exp(-a.x / reach) * exp(-a.y / w) + exp(-a.y / reach) * exp(-a.x / w);
}
float speck(ivec2 p) {
  uint h = uint(p.x) * 374761393u + uint(p.y) * 668265263u;
  h = (h ^ (h >> 13u)) * 1274126177u;
  return float((h ^ (h >> 16u)) & 0xffffffu) / 16777216.0;
}
float fineGrain(ivec2 p) {
  return speck(p) - 0.25 * (speck(p + ivec2(1, 0)) + speck(p - ivec2(1, 0)) + speck(p + ivec2(0, 1)) + speck(p - ivec2(0, 1)));
}
float pixelStart(int k) {
  ivec2 p = ivec2(gl_FragCoord.xy) + 1 + 911 * k;
  return uFine > 0.5 ? fineGrain(p) : ign(vec2(k == 0 ? p : p.yx) - 1.0);
}
float dither() { return fract(pixelStart(0) + uSeed * 0.61803398875); }
`;

export const HASH = `
uvec3 pcg3(uvec3 v) {
  v = v * 1664525u + 1013904223u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  v ^= v >> 16u;
  v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y;
  return v;
}
vec3 hash33(vec3 p) { return vec3(pcg3(uvec3(ivec3(floor(p)) + 32768))) * (1.0 / 4294967295.0); }
vec3 hash3i(ivec3 p) { return vec3(pcg3(uvec3(p + 32768))) * (1.0 / 4294967295.0); }
float hash1(float n) { return hash3i(ivec3(int(floor(n)), 17, 91)).x; }
`;

export const NOISE = `
uniform sampler3D uNoise;
vec4 n3(vec3 p) { return textureLod(uNoise, p, 0.0); }
vec4 n3l(vec3 p, float lod) { return textureLod(uNoise, p, lod); }
float hg(float c, float g) {
  float g2 = g * g;
  return (1.0 - g2) / (4.0 * PI * pow(max(1e-4, 1.0 + g2 - 2.0 * g * c), 1.5));
}
float sat(float x) { return clamp(x, 0.0, 1.0); }
float remap(float x, float a, float b, float c, float d) { return c + (x - a) * (d - c) / (b - a); }
mat2 rot2(float a) { float c = cos(a), s = sin(a); return mat2(c, -s, s, c); }
`;

export const BLACKBODY = `
vec3 blackbody(float k) {
  float t = clamp(k, 1200.0, 40000.0) / 100.0;
  vec3 c;
  if (t <= 66.0) {
    c.r = 1.0;
    c.g = clamp((99.4708 * log(t) - 161.1196) / 255.0, 0.0, 1.0);
    c.b = t <= 19.0 ? 0.0 : clamp((138.5177 * log(t - 10.0) - 305.0448) / 255.0, 0.0, 1.0);
  } else {
    c.r = clamp(329.6987 * pow(t - 60.0, -0.1332) / 255.0, 0.0, 1.0);
    c.g = clamp(288.1222 * pow(t - 60.0, -0.0755) / 255.0, 0.0, 1.0);
    c.b = 1.0;
  }
  return pow(c, vec3(2.2));
}
`;

export const SEGMENT = `
vec2 segmentClosest(vec3 ro, vec3 rd, vec3 a, vec3 b) {
  vec3 u = b - a;
  vec3 w = ro - a;
  float uu = dot(u, u), ud = dot(u, rd), uw = dot(u, w), dw = dot(rd, w);
  float den = uu - ud * ud;
  float s = den > 1e-9 * uu ? clamp((uw - ud * dw) / den, 0.0, 1.0) : 0.0;
  float t = max(0.0, s * ud - dw);
  s = clamp((uw + t * ud) / max(uu, 1e-12), 0.0, 1.0);
  t = max(0.0, s * ud - dw);
  return vec2(t, s);
}
`;
