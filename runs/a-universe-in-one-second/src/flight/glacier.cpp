#define main stellar_population
#include "../cosmos_v2/spiral.cpp"
#undef main
#include <array>
struct N {
  float x, y, z;
  N operator+(N a) const { return {x + a.x, y + a.y, z + a.z}; }
  N operator-(N a) const { return {x - a.x, y - a.y, z - a.z}; }
  N operator*(float b) const { return {x * b, y * b, z * b}; }
  float dot(N a) const { return x * a.x + y * a.y + z * a.z; }
  float len() const { return sqrtf(dot(*this)); }
  N unit() const { return (*this) * (1.f / len()); }
  N cross(N a) const {
    return {y * a.z - z * a.y, z * a.x - x * a.z, x * a.y - y * a.x};
  }
};
float absn(float v) { return 1.f - fabsf(v); }
static int ready = 0;
static N sun = N{-.82f, -.71f, -.27f}.unit();
static N edge = N{.23f, -.41f, .857f}.unit();
static N fill_light = N{.786f, .51f, .39f}.unit();
float noise(N p, float r, float seed) {
  return val(p.x * r + seed, p.y * r, p.z * r);
}
float rock(N p, float seed, float detail = 0) {
  float q0 = noise(p, 2.7, seed);
  float q1 = noise(p, 5.9, 2 * seed);
  float a = .714f + .14f * q0 + .093f * q1;
  a += .05f * absn(noise(p, 11.41f, seed + 7));
  a -= .028f * fabsf(noise(p, 23.07f, seed + 11));
  if (detail > 0) {
    a += .017f * absn(noise(p, 47.1f, seed + 25)) -
         .008f * fabsf(noise(p, 94.1f, seed + 2)) +
         .004f * absn(noise(p, 189, seed + 84));
    a += .0023f * noise(p, 377, seed + 52) + .0011f * noise(p, 757, seed + 1);
  }
  return a;
}
float map(N p, N sh, float seed, float detail = 0) {
  return N{p.x * sh.x, p.y * sh.y, p.z * sh.z}.len() - rock(p, seed, detail);
}
extern "C" void tumble(unsigned char *a, int w, int h, float x, float y,
                       float radius, float ratio, float phi, float theta,
                       float seed, float fade, int large, float ttl) {
  if (!ready) {
    for (int i = 0; i < L * L * L; i++)
      cube[i] = ran(i) * 2 - 1;
    ready = 1;
  }
  x *= w;
  y *= w;
  radius *= w;
  N X = {cosf(phi), sinf(phi) * sinf(theta), -sinf(phi) * cosf(theta)};
  N Y = {-sinf(phi), cosf(phi) * sinf(theta), -cosf(phi) * cosf(theta)};
  N Z = X.cross(Y);
  N L = X * sun.x + Y * sun.y + Z * sun.z;
  N shape = {1.f, 1.f / ratio, 1.12f};
  int x0 = max(0, int(x - radius)), x1 = min(w, int(x + radius + 2)),
      y0 = max(0, int(y - radius)), y1 = min(h, int(y + radius + 2));
  for (int j = y0; j < y1; j++) {
    for (int i = x0; i < x1; i++) {
      float u = (i + .5f - x) / radius, v = (j + .5f - y) / radius;
      if (u * u + v * v > 1.03f)
        continue;
      float begin = -sqrtf(max(0.f, 1.04f - u * u - v * v));
      N src = X * u + Y * v;
      N p;
      bool hit = false;
      float t = begin;
      for (int k = 0; k < 50 && t < .92f; k++) {
        p = src + Z * t;
        float d = map(p, shape, seed);
        if (d < .0009f) {
          hit = true;
          break;
        }
        t += max(.0016f, .489f * d);
      }
      if (!hit)
        continue;
      for (int k = 0; k < (radius > 60 ? 4 : 1); k++) {
        t += .43f * map(p, shape, seed, 1);
        p = src + Z * t;
      }
      float eps = max(.00087f, .84f / radius);
      float base = map(p, shape, seed, 1);
      N grad = {map(p + N{eps, 0, 0}, shape, seed, 1) - base,
                map(p + N{0, eps, 0}, shape, seed, 1) - base,
                map(p + N{0, 0, eps}, shape, seed, 1) - base};
      N n = grad.unit();
      N nm = {n.dot(X), n.dot(Y), n.dot(Z)};
      float s = clamp1(sun.dot(nm));
      float visibility = 1.f;
      if (s > .03f) {
        for (float off = .007f; off < .62f; off *= 1.8f) {
          float r = map(p + L * off, shape, seed);
          visibility = min(visibility, smooth(-.015f, .001f + .08f * off, r));
          if (visibility == 0)
            break;
        }
      }
      float mixn =
          clamp1(.39f + noise(p, 18.9, seed) * .32f +
                 noise(p, 33.1, seed) * .29f + noise(p, 86.f, seed) * .18f);
      float m = clamp1(.39f + noise(p, 191, seed) * .31f +
                       noise(p, 9.71f, seed) * .35f);
      float spark = powf(clamp1(nm.dot(N{-.36f, -.36f, -.854f})), 42.f);
      float side = powf(clamp1(nm.dot(edge)), 1.68f);
      float ray = powf(clamp1(nm.dot(fill_light)), 1.77f);
      V body = mix(V{.085, .121, .177}, V{.351, .398, .488}, mixn);
      V lit = body * (.046f + .13f * ray + .19f * side);
      lit += V{1.84, 1.531, 1.1} * (s * s * visibility * .87f + .47f * spark);
      lit += V{.164, .448, .984} * (side * .63f) +
             V{.881, .297, .08} * (ray * .44f);
      lit = lit * body * (.42f + m * .93f);
      if (large)
        lit = lit * (.186f + .63f * smooth(0, 11, fabsf(ttl - 956)));
      unsigned char *b = a + 3 * (j * w + i);
      V orig = {sq(b[2] / 255.f), sq(b[1] / 255.f), sq(b[0] / 255.f)};
      V result = mix(orig, lit, fade);
      b[0] = min(255.f, 255.f * sqrtf(max(0.f, result.z)) + .5f);
      b[1] = min(255.f, 255.f * sqrtf(max(0.f, result.y)) + .5f);
      b[2] = min(255.f, 255.f * sqrtf(max(0.f, result.x)) + .5f);
    }
  }
}
