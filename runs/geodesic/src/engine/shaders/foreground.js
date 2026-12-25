import { HEADER } from './common.js';

const ICE = /* glsl */ `
uniform sampler3D uNoise;
uniform samplerCube uGalaxy;
uniform mat3 uToSky;
uniform vec3 uSun[3];
uniform vec3 uSunColor[3];
uniform float uAmbient;
uniform float uGain;

float relief(vec3 p, float fine) {
  return textureLod(uNoise, p * 0.45, 0.0).g * 0.30 + textureLod(uNoise, p * 1.37 + 0.2, 0.0).g * 0.22
    + textureLod(uNoise, p * 3.9 + 0.5, 0.0).g * 0.10 * fine + textureLod(uNoise, p * 10.7, 0.0).g * 0.034 * fine * fine;
}
vec3 bumped(vec3 n, vec3 p, float strength) {
  float pixel = length(fwidth(p));
  float fine = smoothstep(0.03, 0.004, pixel);
  float e = clamp(pixel, 0.004, 0.03);
  float c = relief(p, fine);
  vec3 g = vec3(relief(p + vec3(e, 0, 0), fine), relief(p + vec3(0, e, 0), fine), relief(p + vec3(0, 0, e), fine)) - c;
  g -= n * dot(g, n);
  return normalize(n - g / e * strength);
}
/** Three broad sources stand for the disk, which fills tens of degrees of the moon's sky, so the terminator is soft. */
vec3 shade(vec3 n, vec3 v, vec3 albedo, float rough, float open, float glow, vec3 deep) {
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 3; i++) {
    vec3 l = uSun[i];
    float nl = dot(n, l);
    vec3 h = normalize(l + v);
    float a = rough * rough;
    float nh = max(dot(n, h), 0.0);
    float d = a * a / (3.1416 * pow(nh * nh * (a * a - 1.0) + 1.0, 2.0));
    float f = 0.03 + 0.97 * pow(1.0 - max(dot(h, v), 0.0), 5.0);
    float lit = pow(clamp((nl + 0.42) / 1.42, 0.0, 1.0), 1.7);
    float through = pow(clamp(dot(-v, l) * 0.5 + 0.5, 0.0, 1.0), 6.0);
    sum += uSunColor[i] * (albedo * lit + min(d * f, 3.0) * lit * 0.35 + deep * (lit * 0.05 + 0.012 * through) * glow) * open;
  }
  vec3 sky = textureLod(uGalaxy, uToSky * n, 6.0).rgb + vec3(0.0016, 0.0021, 0.0032);
  float core = pow(clamp((uToSky * n).x * 0.62 + 0.38, 0.0, 1.0), 1.6);
  return (sum + albedo * (sky + vec3(0.062, 0.056, 0.050) * core) * uAmbient * (0.3 + 0.7 * open)) * uGain;
}
`;

export const MOON_VERTEX = /* glsl */ `
precision highp float;
in vec3 position;
in vec3 normal;
in vec3 home;
in float skin;
uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;
out vec3 vView;
out vec3 vNormal;
out vec3 vHome;
out float vSkin;
void main() {
  vec4 view = modelViewMatrix * vec4(position, 1.0);
  vView = view.xyz;
  vNormal = normal;
  vHome = home;
  vSkin = skin;
  gl_Position = projectionMatrix * view;
}`;

export const MOON_FRAGMENT = /* glsl */ `${HEADER}
layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outDistance;
in vec3 vView;
in vec3 vNormal;
in vec3 vHome;
in float vSkin;
uniform mat3 uEyeToBody;
${ICE}
void main() {
  vec3 view = normalize(uEyeToBody * -vView);
  float depth = clamp(1.0 - length(vHome), 0.0, 1.0);
  float skin = smoothstep(0.35, 0.65, vSkin);
  vec3 n = bumped(normalize(vNormal), vHome, mix(0.13, 0.12, skin));
  vec4 broad = textureLod(uNoise, vHome * 0.31 + 0.11, 0.0);
  vec4 patchy = textureLod(uNoise, vHome * 0.83 + (broad.rgb - 0.5) * 0.4, 0.0);
  vec4 grit = textureLod(uNoise, vHome * 4.1, 0.0);
  float dirt = smoothstep(0.40, 0.70, broad.g * 0.5 + patchy.g * 0.3 + grit.g * 0.2);
  float veins = pow(smoothstep(0.86, 0.99, 1.0 - abs(patchy.a - 0.5) * 3.2), 3.0);
  vec3 old = mix(vec3(0.62, 0.62, 0.63), vec3(0.25, 0.235, 0.225), dirt);
  old = mix(old, vec3(0.80, 0.86, 0.94), veins * 0.6);
  float bed = dot(vHome, normalize(vec3(0.35, 0.25, 0.9))) * 26.0 + (broad.r - 0.5) * 9.0 + (patchy.r - 0.5) * 2.0;
  float strata = smoothstep(-0.6, 0.7, sin(bed) + 0.6 * sin(bed * 2.7 + 1.0));
  vec3 fresh = mix(vec3(0.46, 0.48, 0.52), vec3(0.84, 0.90, 0.97), 0.65 * strata + 0.35 * smoothstep(0.35, 0.8, patchy.g));
  vec3 albedo = mix(fresh, old, skin) * (0.86 + 0.28 * grit.r);
  float open = mix(exp(-depth * 4.0), 1.0, skin);
  float glow = mix(exp(-depth * 6.0) * (0.3 + 1.4 * patchy.r), 0.0, skin);
  float rough = mix(0.42, 0.66, skin) + 0.14 * (grit.r - 0.5);
  outColor = vec4(shade(n, view, albedo, rough, open, glow, vec3(0.46, 0.47, 0.50)), 1.0);
  outDistance = vec4(length(vView), 0.0, 0.0, 1.0);
}`;

export const DEBRIS_VERTEX = /* glsl */ `
precision highp float;
in vec3 position;
in vec3 normal;
in vec4 place;
in vec4 spin;
uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;
uniform float uTumble;
out vec3 vView;
out vec3 vNormal;
out vec3 vHome;
vec3 turn(vec3 v, vec3 k, float t) {
  float c = cos(t), s = sin(t);
  return v * c + cross(k, v) * s + k * dot(k, v) * (1.0 - c);
}
void main() {
  vec3 axis = normalize(spin.xyz);
  float t = spin.w + uTumble * (0.3 + 1.2 * abs(spin.x));
  vec3 p = turn(position, axis, t) * place.w + place.xyz;
  vNormal = turn(normal, axis, t);
  vHome = position * 0.8 + spin.xyz;
  vec4 view = modelViewMatrix * vec4(p, 1.0);
  vView = view.xyz;
  gl_Position = projectionMatrix * view;
}`;

export const DEBRIS_FRAGMENT = /* glsl */ `${HEADER}
layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outDistance;
in vec3 vView;
in vec3 vNormal;
in vec3 vHome;
uniform mat3 uEyeToBody;
${ICE}
void main() {
  vec3 view = normalize(uEyeToBody * -vView);
  vec3 facet = normalize(uEyeToBody * cross(dFdx(vView), dFdy(vView)));
  vec3 n = bumped(normalize(mix(normalize(vNormal), facet, 0.55)), vHome, 0.15);
  float tone = smoothstep(0.35, 0.8, 0.6 * textureLod(uNoise, vHome * 0.6, 0.0).g + 0.4 * textureLod(uNoise, vHome * 2.3, 0.0).g);
  outColor = vec4(shade(n, view, mix(vec3(0.13, 0.12, 0.115), vec3(0.50, 0.50, 0.51), tone), 0.6, 1.0, 0.35, vec3(0.46, 0.47, 0.50)), 1.0);
  outDistance = vec4(length(vView), 0.0, 0.0, 1.0);
}`;

export const TAIL_VERTEX = /* glsl */ `
precision highp float;
in vec3 position;
uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;
out vec3 vView;
void main() {
  vec4 view = modelViewMatrix * vec4(position, 1.0);
  vView = view.xyz;
  gl_Position = projectionMatrix * view;
}`;

/**
 * Vapour and ice dust leaving the moon, marched in the moon's own frame (unit = one moon radius).
 * Light arrives along +x from the disk, so grains between the lens and the hole scatter it forward,
 * and the moon draws its shadow through them.
 */
export const TAIL_FRAGMENT = /* glsl */ `${HEADER}
out vec4 outColor;
in vec3 vView;
uniform mat3 uEyeToBody;
uniform vec4 uOrigin;
uniform vec3 uBoxLow;
uniform vec3 uBoxHigh;
uniform sampler2D uSolid;
uniform sampler2D uDither;
uniform sampler3D uNoise;
uniform float uStratum;
uniform float uDrift;
uniform float uGain;
uniform vec3 uSun[3];
uniform vec3 uSunColor[3];

float vapour(vec3 p) {
  float behind = max(-p.y, 0.0);
  float s = pow(behind / 11.5, 0.8);
  float width = 0.62 + 1.15 * s;
  vec2 q = vec2(p.x - 2.6 * s * s + 0.15, p.z * 1.7) / width;
  float d2 = dot(q, q);
  vec3 w = vec3(q.x * 0.17 + 0.1 * sin(p.y * 0.23), p.y * 0.034 + uDrift * 0.03, q.y * 0.17 + 0.4);
  vec4 broad = textureLod(uNoise, w, 0.0);
  vec4 fine = textureLod(uNoise, w * vec3(3.1, 2.3, 3.1) + (broad.rga - 0.5) * 0.35, 0.0);
  float strands = 0.55 * (broad.g - 0.586) + 0.75 * (fine.g - 0.586) + 0.35 * (broad.a - 0.5);
  float envelope = exp(-1.5 * d2) * smoothstep(5.0, 3.5, d2) * pow(max(1.0 - s, 0.0), 1.6) * smoothstep(1.2, -0.9, p.y);
  float stream = max(envelope * (1.0 + 7.5 * strands) - 0.10 * (1.0 - 3.0 * strands), 0.0) / (width * width);
  vec3 room = min(p - uBoxLow, uBoxHigh - p);
  float feather = smoothstep(0.0, 1.0, room.x) * smoothstep(0.0, 1.2, room.y) * smoothstep(0.0, 0.8, room.z);
  float r = length(p);
  float coma = 0.12 * exp(-max(r - 1.0, 0.0) * 2.6) * smoothstep(2.8, 1.8, r) * (0.4 + 1.6 * fine.r);
  return (stream + coma) * feather;
}

void main() {
  vec3 ray = normalize(vView);
  vec3 d = uEyeToBody * ray;
  vec3 o = uOrigin.xyz;
  vec3 inv = 1.0 / (d + vec3(equal(d, vec3(0.0))) * 1e-6);
  vec3 a = (uBoxLow - o) * inv, b = (uBoxHigh - o) * inv;
  vec3 lo = min(a, b), hi = max(a, b);
  float t0 = max(max(lo.x, max(lo.y, lo.z)), 0.0);
  float t1 = min(hi.x, min(hi.y, hi.z));
  float solid = texelFetch(uSolid, ivec2(gl_FragCoord.xy), 0).r;
  if (solid > 0.0) t1 = min(t1, solid / uOrigin.w);
  if (t1 <= t0) discard;
  const int STEPS = 22;
  float dither = fract(texelFetch(uDither, ivec2(gl_FragCoord.xy) & 63, 0).r + uStratum);
  float dt = (t1 - t0) / float(STEPS);
  float sum = 0.0;
  for (int i = 0; i < STEPS; i++) {
    float t = t0 + (float(i) + dither) * dt;
    vec3 p = o + d * t;
    float shadow = p.x > 0.0 ? smoothstep(0.86, 1.06 + 0.10 * p.x, length(p.yz)) : 1.0;
    sum += vapour(p) * (0.08 + 0.92 * shadow) * smoothstep(0.4, 4.0, t);
  }
  vec3 light = vec3(0.0);
  for (int i = 0; i < 3; i++) light += uSunColor[i] * (0.10 + 0.55 * pow(max(dot(d, uSun[i]), 0.0), 4.0));
  outColor = vec4(light * vec3(1.06, 0.98, 0.88) * sum * dt * 0.055 * uGain, 0.0);
}`;

/** Adds one moment of the foreground to a running mean. Distances are weighted by coverage and divided out by the reader. */
export const GATHER_FRAGMENT = /* glsl */ `${HEADER}
layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outDistance;
uniform sampler2D uColor;
uniform sampler2D uDistance;
uniform sampler2D uGlow;
uniform float uWeight;
void main() {
  ivec2 at = ivec2(gl_FragCoord.xy);
  vec4 c = texelFetch(uColor, at, 0);
  c.rgb += texelFetch(uGlow, at, 0).rgb;
  outColor = c * uWeight;
  outDistance = vec4(texelFetch(uDistance, at, 0).r * c.a * uWeight, 0.0, 0.0, 0.0);
}`;

export const RAY_VERTEX = /* glsl */ `
precision highp float;
in vec3 position;
in vec3 ahead;
in vec4 trail;
uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;
uniform vec2 uResolution;
uniform float uWidth;
out vec4 vTrail;
out float vSide;
out vec3 vView;
void main() {
  vec4 v0 = modelViewMatrix * vec4(position, 1.0);
  vec4 v1 = modelViewMatrix * vec4(ahead, 1.0);
  vec4 c0 = projectionMatrix * v0;
  vec4 c1 = projectionMatrix * v1;
  vec2 s0 = c0.xy / max(c0.w, 1e-4) * uResolution;
  vec2 s1 = c1.xy / max(c1.w, 1e-4) * uResolution;
  vec2 along = s1 - s0;
  along = length(along) > 1e-4 ? normalize(along) : vec2(1.0, 0.0);
  float pixels = uWidth * uResolution.y / 900.0 * clamp(22.0 / max(-v0.z, 1.0), 0.55, 1.8) + 1.5;
  c0.xy += vec2(-along.y, along.x) * trail.w * pixels / uResolution * c0.w * 2.0;
  vTrail = trail;
  vSide = trail.w * pixels;
  vView = v0.xyz;
  gl_Position = v0.z > -0.05 ? vec4(0.0, 0.0, 2.0, 1.0) : c0;
}`;

export const RAY_FRAGMENT = /* glsl */ `${HEADER}
layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outDistance;
in vec4 vTrail;
in float vSide;
in vec3 vView;
uniform float uClock;
uniform float uPeriod;
uniform float uWidth;
void main() {
  float edge = clamp(uWidth + 1.0 - abs(vSide), 0.0, 1.0);
  if (edge <= 0.0) discard;
  float t = vTrail.x;
  float kind = vTrail.y;
  float head = mod(uClock, uPeriod);
  float behind = head - t;
  float wave = 0.0;
  for (int i = -1; i <= 1; i++) {
    float d = behind + float(i) * uPeriod;
    if (d > 0.0) wave += exp(-d * 0.16);
  }
  float spark = exp(-abs(behind) * 1.4);
  vec3 colour = kind > 1.5 ? vec3(1.0, 0.80, 0.36) : (kind > 0.5 ? vec3(1.0, 0.24, 0.10) : vec3(0.36, 0.78, 1.0));
  float level = (0.10 + 0.95 * wave + 4.0 * spark) * vTrail.z;
  outColor = vec4(colour * level * edge * 1.35, edge * clamp(0.25 + wave, 0.0, 0.9) * vTrail.z);
  outDistance = vec4(length(vView), 0.0, 0.0, 1.0);
}`;

export const SHELL_VERTEX = /* glsl */ `
precision highp float;
in vec3 position;
in vec4 tint;
uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;
out vec4 vTint;
out vec3 vView;
void main() {
  vec4 view = modelViewMatrix * vec4(position, 1.0);
  vTint = tint;
  vView = view.xyz;
  gl_Position = projectionMatrix * view;
}`;

export const SHELL_FRAGMENT = /* glsl */ `${HEADER}
layout(location = 0) out vec4 outColor;
layout(location = 1) out vec4 outDistance;
in vec4 vTint;
in vec3 vView;
void main() {
  outColor = vTint;
  outDistance = vec4(length(vView), 0.0, 0.0, 1.0);
}`;
