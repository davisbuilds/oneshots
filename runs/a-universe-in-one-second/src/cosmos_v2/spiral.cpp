#include <algorithm>
#include <cmath>
#include <cstdint>
#include <cstdio>
#include <cstdlib>
#include <fstream>
#include <vector>
using namespace std;
constexpr float pi = 3.141592654f, tau = 2 * pi;
struct V {
  float x = 0, y = 0, z = 0;
  V operator+(V b) const { return {x + b.x, y + b.y, z + b.z}; }
  V operator-(V b) const { return {x - b.x, y - b.y, z - b.z}; }
  V operator*(V b) const { return {x * b.x, y * b.y, z * b.z}; }
  V operator*(float t) const { return {x * t, y * t, z * t}; }
  void operator+=(V b) {
    x += b.x;
    y += b.y;
    z += b.z;
  }
};
static float sq(float x) { return x * x; }
static float clamp1(float x) { return min(max(x, 0.f), 1.f); }
static V mix(V a, V b, float u) { return a * (1 - u) + b * u; }
static float smooth(float a, float b, float x) {
  float u = clamp1((x - a) / (b - a));
  return u * u * (3 - 2 * u);
}
static unsigned hash32(unsigned x) {
  x ^= x >> 16;
  x *= 0x7feb352d;
  x ^= x >> 15;
  x *= 0x846ca68b;
  x ^= x >> 16;
  return x;
}
static float ran(unsigned i) {
  return (hash32(i) >> 8) * 5.960464477539063e-8f;
}
static float ler(float a, float b, float t) { return a + t * (b - a); }
const int L = 256;
static float cube[L * L * L];
inline float at(int i, int j, int k) {
  return cube[((k & 255) << 16) + ((j & 255) << 8) + (i & 255)];
}
inline float val(float x, float y, float z) {
  int i = floorf(x), j = floorf(y), k = floorf(z);
  x -= i;
  y -= j;
  z -= k;
  x *= x * (3 - 2 * x);
  y *= y * (3 - 2 * y);
  z *= z * (3 - 2 * z);
  float a = ler(ler(at(i, j, k), at(i + 1, j, k), x),
                ler(at(i, j + 1, k), at(i + 1, j + 1, k), x), y);
  k++;
  float b = ler(ler(at(i, j, k), at(i + 1, j, k), x),
                ler(at(i, j + 1, k), at(i + 1, j + 1, k), x), y);
  return ler(a, b, z);
}
inline float fract(float x, float y, float z, int n = 5, float decay = .62f) {
  float s = 0, g = 1;
  for (int j = 0; j < n; ++j) {
    s += g * val(x, y, z);
    g *= decay;
    float a = x * 1.62f - y * 1.28f + 19.1f;
    y = x * 1.28f + y * 1.62f + 5.8f;
    x = a;
    z = z * 2.05f + .18f;
  }
  return s;
}
const V gold = {1, .49, .17}, white = {1, .96, .872}, baby = {.053, .439, 1.45},
        haze = {.023, .054, .18}, pearl = {.706, .788, 1},
        ruby = {2.2, .237, .14};
struct Sky {
  int w, h, N;
  float ca, sa, di, ci, s, cx, cy, roll, phi;
  vector<V> img;
  Sky(int W, int H, float inc, float r, float z, float a, float b, float p)
      : w(W), h(H), N(w * h), ca(cos(r)), sa(sin(r)), di(sin(inc)),
        ci(cos(inc)), s(w * z), cx(w * a), cy(h * b), roll(r), phi(p), img(N) {}
  void project(float x, float y, float z, float &ix, float &iy) const {
    float side = di * y + ci * z;
    ix = cx + s * (ca * x - sa * side);
    iy = cy - s * (sa * x + ca * side);
  }
  float arm(float x, float y, float rr, float swirl) const {
    return atan2f(y, x) + swirl - .5f + phi + .23f * val(x * 5, y * 5, 8);
  }
  void render(int layers, int detail) {
    for (int k = 0; k < layers; ++k) {
      const float dz = .218f / layers;
#pragma omp parallel for schedule(dynamic, 4)
      for (int j = 0; j < h; ++j)
        for (int i = 0; i < w; ++i) {
          float sx = (i + .5f - cx) / s, sy = (cy - j - .5f) / s;
          float x = sx * ca + sy * sa, v = -sx * sa + sy * ca;
          float z = (k + .5f) * dz - .109f, y = (v - ci * z) / di;
          float r2 = x * x + y * y;
          if (r2 > 1.3f)
            continue;
          float r = sqrtf(r2 + .000001f), theta = atan2f(y, x);
          float off =
              .018f *
              (.8f * val(x * 3 + 1, y * 2, 6) + .61f * val(x * 7, y * 7, 9)) *
              smooth(0, .56, r);
          float zz = z - off;
          float halo = expf(-sqrtf(r2 + .97f * z * z) * 6.95f);
          float swell = 1.f + .12f * val(x * 14, y * 14, 11);
          V add = gold * (halo * 3.8f * dz * swell) +
                  haze * (dz * .7f * expf(-r2 * 2));
          float dep = 0;
          if (fabsf(zz) < .067f && r < 1.07f) {
            float swipe = 3.15f * logf(.087f + r);
            float ang = arm(x, y, r, swipe);
            float twist =
                .31f * val(6 * x, 7 * y, 4) + .15f * val(17 * x, 19 * y, 12);
            float t = ang + twist;
            float cs = cosf(2 * t), ct = cosf(4 * t + .67f);
            float warm = expf(-r * 5.62f);
            float arm1 = powf(.5f + .5f * cs, 4.2f), arm2 = sq(.5f + .5f * ct);
            float frac =
                smooth(1.068f, .56f, r + .068f * val(x * 4, y * 4, 12));
            float belt = (.092f + arm1 * 1.08f + .224f * arm2) * frac;
            float warp = val(x * 34, y * 34, z * 23 + 75) * .009f;
            float u = x + .021f * cosf(t * 3) + warp,
                  b = y + .027f * sinf(t * 2) + warp;
            float noise = fract(u * 38, b * 38, z * 48, detail, .66f);
            float d2 = fract(x * 16, y * 16, z * 47 + 2, detail, .65f);
            float cs2 = cosf(2 * t + .52f + noise * .55f);
            float dB = smooth(-.43f, .91f, cs2) +
                       .39f * smooth(-.70f, .83f, cosf(4 * t + noise * .7f));
            float dZ = zz - .0031f * val(x * 24, y * 31, 8);
            float plane = expf(-fabsf(zz) * 48.f) * dz * 24.f;
            float shell = expf(-sq(dZ / .011f)) * dz * 52.f;
            float fuzz = expf(-fabsf(zz) * 33.f) * dz * 16.f;
            float dust = (.12f + dB) *
                         (1.f + .42f * cosf(theta * 5.f + r * 2.f)) *
                         smooth(1.03f, .54f, r) * smooth(.018f, .127f, r);
            dep =
                dust * expf(2.42f * noise + 1.85f * d2 - .67f) * shell * 1.44f;
            float cloud = fract(x * 18, y * 18, z * 26 + 5, detail - 1, .62f);
            float light = expf(.78f * noise + .98f * cloud - .48f);
            add += gold * ((1.1f + .4f * light) * warm * fuzz * .479f);
            add += pearl * (.071f * frac * fuzz * light);
            add += mix(white, baby, smooth(.09f, .68f, r)) *
                   (plane * belt * (.037f + .58f * light));
            float knot = expf(5.1f * cloud + 1.58f * noise - 4.21f);
            add += ruby * (knot * .22f * belt * shell * smooth(.16f, .42f, r));
          }
          V &c = img[j * w + i];
          V trans = {expf(-.78f * dep), expf(-dep), expf(-1.29f * dep)};
          c = c * trans + add * mix(white, trans, .5f);
          if ((k + 1) * 2 == layers) {
            float h2 = x * x * .91f + v * v * 3.24f;
            c += V{1.4f, .74f, .29f} *
                 (3.1f * expf(-h2 * 194.f) + 1.37f * expf(-h2 * 53.f));
            c += white *
                 (8.5f * expf(-h2 * 1780.f) + 18.f * expf(-h2 * 14000.f));
          }
        }
    }
  }
  void dustlanes() {
#pragma omp parallel for schedule(dynamic, 4)
    for (int j = 0; j < h; ++j)
      for (int i = 0; i < w; i++) {
        float sx = (i + .5f - cx) / s, sy = (cy - j - .5f) / s;
        float x = sx * ca + sy * sa, y = -sx * sa + sy * ca;
        float r = x * x + 15 * y * y;
        if (r > 1.08f)
          continue;
        float scale = .65f + .93f * expf(-sq((x + .23f) / .17f));
        float d = fract(x * 11.f, y * 25.f, 17, 6, .6f);
        float b = fract(x * 34.f, y * 88.f, 1.23, 5, .67f);
        float f = fract(x * 91.f, y * 190.f, 2.37, 4, .62f);
        float v = y - .024f * sinf(9 * x + .61f) + .043f - .077f * x +
                  (.019f * d + .006f * b + .002f * f) * scale;
        float t = scale * (.006f + .014f * smooth(.09f, .39f, fabsf(x)) +
                           .014f * fabsf(d));
        float t1 = expf(-sq(v / t));
        float t2 =
            .85f *
            expf(-sq((v - .064f + .058f * cosf(x * 11.1f + 1.44f) - d * .018f) /
                     (t * .81f)));
        float t3 =
            .67f *
            expf(-sq((v + .036f + .02f * cosf(x * 10.9f + 1.19f) - d * .011f) /
                     (t * .57f)));
        float shade = (t1 + t2 + t3) * scale *
                      expf(f * .72f + b * .92f + d * .192f) *
                      smooth(1.06f, .27f, r);
        float dep = shade * 2.31f;
        V &c = img[j * w + i];
        c = c * V{expf(-.64f * dep), expf(-.83f * dep), expf(-dep)};
        c += V{.042, .032, .032} * smooth(.09f, 2.f, dep);
      }
  }
  void star(float x, float y, V E) {
    int i = (int)x, j = (int)y;
    if (i < 0 || i + 1 >= w || j < 0 || j + 1 >= h)
      return;
    float a = x - i, b = y - j;
    V *q = &img[j * w + i];
    *q += E * ((1 - a) * (1 - b));
    q[1] += E * (a * (1 - b));
    q[w] += E * ((1 - a) * b);
    q[w + 1] += E * (a * b);
  }
  void stars(int count) {
    vector<float> gas(N);
    for (int i = 0; i < N; i++)
      gas[i] = (img[i].y + img[i].z) * .5f;
    float gain = powf(s / 840, 1.72f) * 1500000.f / count;
    for (int i = 0; i < count; i++) {
      unsigned u = i * 37 + 111;
      float radius = ran(u + 2) * 1.03f, a = ran(u) * tau;
      bool arm = ran(u + 6) < .60f;
      float z = (ran(u + 3) + ran(u + 4) + ran(u + 8) - 1.5f);
      if (arm) {
        float dev = ran(u + 15) + ran(u + 16) + ran(u + 17) - 1.5f;
        a = pi * floorf(ran(u + 7) * 2) + dev * .55f -
            3.15f * logf(radius + .087f) + .5f - phi;
        if (ran(u + 19) < .21f)
          a += 1.48f;
        a -= .24f * val(cosf(a) * radius * 5, sinf(a) * radius * 5, 8);
        z *= .034f;
      } else
        z *= .086f;
      float x = cosf(a) * radius, y = sinf(a) * radius;
      z += .016f * val(x * 3 + 1, y * 2, 6);
      float px, py;
      project(x, y, z, px, py);
      if (px < 1 || px >= w - 2 || py < 1 || py >= h - 2)
        continue;
      int ix = (int)px, iy = (int)py;
      float fx = px - ix, fy = py - iy;
      auto read = [&](int x, int y) { return gas[y * w + x]; };
      float l = ler(ler(read(ix, iy), read(ix + 1, iy), fx),
                    ler(read(ix, iy + 1), read(ix + 1, iy + 1), fx), fy);
      float strength =
          (.0022f + .077f * min(1.f, l)) *
          (.23f + min(420.f, .086f / powf(.00001f + ran(u + 11), 1.16f))) *
          gain;
      strength *= .68f * smooth(1.04f, .52f, radius) * (.22f + radius);
      float age = ran(u + 12);
      V c = age < .145f ? gold
                        : (age < .41f ? white : (age < .435f ? ruby : baby));
      star(px, py, c * strength);
    }
    for (int i = 0; i < 3200; i++) {
      unsigned q = i * 23 + 83282;
      float r = .18f + .765f * ran(q + 2);
      float a = pi * floorf(ran(q + 3) * 2) - 3.15f * logf(r + .087f) + .5f -
                phi + (ran(q + 4) - .5f) * .83f;
      float x = r * cosf(a), y = r * sinf(a);
      float z = .01f * (ran(q + 5) - .5f) + .016f * val(x * 3 + 1, y * 2, 6);
      float size = .002f + .012f * powf(ran(q + 9), 3);
      float energy = .12f + powf(ran(q + 10), 7) * 3;
      V c = ran(q + 15) < .245f
                ? ruby
                : (ran(q + 8) < .6f ? V{.044, .33, 1.5} : pearl);
      for (int j = 0; j < 130; j++) {
        unsigned p = q * 347 + j * 8;
        float dx = (ran(p + 1) + ran(p + 2) + ran(p + 3) - 1.5f) * size,
              dy = (ran(p + 4) + ran(p + 5) + ran(p + 6) - 1.5f) * size;
        float ix, iy;
        project(x + dx, y + dy, z + dy * .49f, ix, iy);
        float e = .095f * gain * energy * 1.30f * (size * 200.f) *
                  smooth(1.f, .66f, r);
        star(ix, iy, c * e);
      }
    }
  }
};
int main(int argc, char **argv) {
  int w = atoi(argv[1]), h = atoi(argv[2]);
  for (int i = 0; i < L * L * L; ++i)
    cube[i] = ran(i) * 2 - 1;
  Sky gl(w, h, atof(argv[4]), atof(argv[5]), atof(argv[6]), atof(argv[7]),
         atof(argv[8]), atof(argv[9]));
  gl.render(atoi(argv[10]), atoi(argv[11]));
  gl.dustlanes();
  gl.stars(1800000);
  ofstream out(argv[3], ios::binary);
  out.write((char *)gl.img.data(), gl.N * sizeof(V));
  return 0;
}
