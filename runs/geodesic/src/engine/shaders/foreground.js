import { HEADER } from './common.js';

const ICE = /* glsl */ `
uniform sampler3D uNoise;
uniform samplerCube uGalaxy;
uniform mat3 uToSky;
uniform vec3 uSun[3];
uniform vec3 uSunColor[3];
uniform float uAmbient;
uniform float uGain;

float relief(vec3 p) {
  return textureLod(uNoise, p * 0.45, 0.0).g * 0.55 + textureLod(uNoise, p * 1.37 + 0.2, 0.0).g * 0.24
    + textureLod(uNoise, p * 3.9 + 0.5, 0.0).g * 0.11 + textureLod(uNoise, p * 10.7, 0.0).g * 0.05;
}
vec3 bumped(vec3 n, vec3 p, float strength) {
  const float e = 0.006;
  float c = relief(p);
  vec3 g = vec3(relief(p + vec3(e, 0, 0)), relief(p + vec3(0, e, 0)), relief(p + vec3(0, 0, e))) - c;
  g -= n * dot(g, n);
  return normalize(n - g / e * strength);
}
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
    float lit = max(nl, 0.0);
    float through = pow(clamp(dot(-v, l) * 0.5 + 0.5, 0.0, 1.0), 6.0);
    float wrap = pow(clamp((nl + 0.35) / 1.35, 0.0, 1.0), 2.0);
    sum += uSunColor[i] * (albedo * lit + min(d * f, 8.0) * lit * 0.8 + deep * (wrap * 0.05 + 0.018 * through) * glow) * open;
  }
  vec3 sky = textureLod(uGalaxy, uToSky * n, 6.0).rgb;
  return (sum + albedo * sky * uAmbient * (0.3 + 0.7 * open)) * uGain;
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
  vec3 n = bumped(normalize(vNormal), vHome, mix(0.10, 0.13, skin));
  vec4 broad = textureLod(uNoise, vHome * 0.31 + 0.11, 0.0);
  vec4 patchy = textureLod(uNoise, vHome * 0.83 + (broad.rgb - 0.5) * 0.4, 0.0);
  vec4 grit = textureLod(uNoise, vHome * 4.1, 0.0);
  float dirt = smoothstep(0.40, 0.72, broad.g * 0.5 + patchy.g * 0.35 + grit.g * 0.2);
  float veins = pow(smoothstep(0.80, 0.97, 1.0 - abs(patchy.a - 0.5) * 3.2), 3.0);
  vec3 old = mix(vec3(0.70, 0.75, 0.82), vec3(0.21, 0.205, 0.215), dirt);
  old = mix(old, vec3(0.70, 0.82, 0.95), veins * 0.7);
  vec3 fresh = mix(vec3(0.42, 0.56, 0.74), vec3(0.80, 0.88, 0.98), smoothstep(0.35, 0.8, patchy.g));
  vec3 albedo = mix(fresh, old, skin);
  float open = mix(exp(-depth * 7.0), 1.0, skin);
  float glow = mix(exp(-depth * 6.0) * (0.3 + 1.4 * patchy.r), 0.0, skin);
  float rough = mix(0.30, 0.55, skin) + 0.18 * (grit.r - 0.5);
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
  vHome = position * 0.35 + spin.xyz;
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
  vec3 n = bumped(normalize(vNormal), vHome, 0.05);
  float tone = textureLod(uNoise, vHome, 0.0).g;
  outColor = vec4(shade(n, view, mix(vec3(0.30, 0.32, 0.36), vec3(0.74, 0.82, 0.92), tone), 0.42, 1.0, 0.35, vec3(0.46, 0.47, 0.50)), 1.0);
  outDistance = vec4(length(vView), 0.0, 0.0, 1.0);
}`;

export const TAIL_VERTEX = /* glsl */ `
precision highp float;
in vec3 position;
in vec2 grain;
uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;
uniform vec2 uResolution;
uniform float uDrift;
uniform vec3 uSun[3];
uniform vec3 uSunColor[3];
uniform float uGain;
uniform mat3 uEyeToBody;
out vec3 vLight;
out float vDistance;
void main() {
  vec3 p = position;
  p += vec3(0.05, -0.10, 0.03) * sin(uDrift * (0.6 + grain.y) + grain.y * 40.0) * (0.2 + grain.x);
  vec4 view = modelViewMatrix * vec4(p, 1.0);
  gl_Position = projectionMatrix * view;
  float size = length(modelViewMatrix[0].xyz) * mix(0.004, 0.020, grain.x) * (0.4 + 1.6 * grain.y * grain.y);
  float pixels = size * projectionMatrix[1][1] / max(-view.z, 1e-5) * uResolution.y;
  float drawn = clamp(pixels, 1.5, 40.0);
  gl_PointSize = drawn;
  vDistance = length(view.xyz);
  vec3 toEye = normalize(uEyeToBody * -view.xyz);
  vec3 sum = vec3(0.0);
  for (int i = 0; i < 3; i++) {
    float forward = max(dot(-toEye, uSun[i]), 0.0);
    sum += uSunColor[i] * (0.10 + 0.9 * pow(forward, 5.0));
  }
  float thin = pow(1.0 - grain.x, 1.3) * smoothstep(1.2, 4.2, vDistance);
  vLight = sum * vec3(0.72, 0.90, 1.12) * thin * min(1.0, pixels * pixels / (drawn * drawn)) * uGain
    * mix(0.20, 0.10, smoothstep(0.0, 0.35, grain.x)) * (grain.y > 0.99 ? 5.0 : 1.0);
}`;

export const TAIL_FRAGMENT = /* glsl */ `${HEADER}
out vec4 outColor;
in vec3 vLight;
in float vDistance;
uniform sampler2D uSolid;
void main() {
  float solid = texelFetch(uSolid, ivec2(gl_FragCoord.xy), 0).r;
  if (solid > 0.0 && solid < vDistance) discard;
  vec2 q = gl_PointCoord * 2.0 - 1.0;
  float fall = max(1.0 - dot(q, q), 0.0);
  outColor = vec4(vLight * fall * fall, 0.0);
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
