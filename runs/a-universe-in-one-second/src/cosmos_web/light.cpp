#include <algorithm>
#include <cmath>
#include <cstdio>
#include <fstream>
#include <random>
#include <vector>
using namespace std;
constexpr float pi = 3.14159265f;
struct V {
  float x = 0, y = 0, z = 0;
  V operator+(V a) const { return {x + a.x, y + a.y, z + a.z}; }
  V operator-(V a) const { return {x - a.x, y - a.y, z - a.z}; }
  V operator*(float a) const { return {x * a, y * a, z * a}; }
  V operator*(V a) const { return {x * a.x, y * a.y, z * a.z}; }
  void operator+=(V a) {
    x += a.x;
    y += a.y;
    z += a.z;
  }
};
const V gold = {2.2, .589, .105}, ice = {.064, .312, 1.27},
        milk = {.71, .818, 1.3}, flame = {2.2, .163, .072},
        cream = {1.58, .898, .37}, sky = {.278, .10, .793};
float sat(float a) { return max(0.f, min(a, 1.f)); }
float smooth(float a, float b, float t) {
  float u = sat((t - a) / (b - a));
  return u * u * (3 - 2 * u);
}
float sq(float a) { return a * a; }
int W, H;
float T, Z, theta, C, S, dx, dy, shift;
vector<V> pixels;
mt19937 rng(123794);
float rand1() { return (rng() >> 8) / 16777216.f; }
float dev() { return (rand1() + rand1() + rand1() + rand1() - 2) * 1.73205f; }
V rand3() { return {dev(), dev(), dev()}; }
float power() {
  return .087f + min(1960.f, .006f / powf(.00049f + rand1(), 1.482f));
}
V color() {
  float t = rand1();
  return t < .087   ? flame
         : t < .21  ? milk
         : t < .37  ? cream
         : t < .41  ? sky
         : t < .685 ? gold
                    : ice;
}
void splat(float x, float y, V v) {
  int i = x, j = y;
  float u = x - i, w = y - j;
  if (x < 1 || y < 1 || i > W - 2 || j > H - 2)
    return;
  V *p = &pixels[j * W + i];
  p[0] += v * ((1 - u) * (1 - w));
  p[1] += v * (u * (1 - w));
  p[W] += v * ((1 - u) * w);
  p[W + 1] += v * (u * w);
}
void point(V pos, V e, float size = 1.f) {
  float z = pos.z + Z;
  if (z < .0005f)
    return;
  float x = (pos.x * C + pos.y * S + dx * pos.z) / z,
        y = (-pos.x * S + pos.y * C + dy * pos.z) / z;
  if (fabsf(x) > .88f || fabsf(y) > .42f)
    return;
  float X = (.63f + shift + x) * W, Y = .375f * H + y * W + shift * .15f * W;
  if (X < 1 || Y < 1 || X > W - 2 || Y > H - 2)
    return;
  float p = Z / z;
  float exposure = min(5.f, powf(p, .93f)) * smooth(0, .23f, z / Z) *
                   smooth(.001f, .003f, z);
  float k = W / 1920.f;
  float rad2 = sq(x) + sq(y);
  float clear = 1 - .965f * expf(-rad2 * 114.f) * smooth(.34f, .88f, Z);
  float m = min(2.1f, 1.18f * powf(1.f / z, .18f));
  V f = e * (k * k * exposure * clear * m);
  if (p < 1.45f || size < .01f) {
    splat(X, Y, f);
    return;
  }

  float du = x * W * (p - 1) * .004f, dv = y * W * (p - 1) * .004f;
  int n = min(15, 1 + int(hypotf(du, dv) * .79f));
  for (int i = 0; i < n; i++) {
    float u = (i + .5f) / n - .5f;
    splat(X + du * u, Y + dv * u, f * (1.f / n));
  }
}

void whirl(V p, float r, float bright) {
  float t = rand1() * pi, ca = cosf(t), sa = sinf(t), b = .14f + .69f * rand1(),
        c = rand1() * 6;
  V tone = rand1() > .35 ? ice : gold;
  for (int i = 0; i < 1280; i++) {
    float d = rand1();
    float a = c + (i % 2) * pi + .177f * dev() + 3.41f * logf(d + .075f);
    if (i < 520) {
      a = rand1() * 6.28f;
      d *= .23f;
    }
    float dx = cosf(a) * d, dy = sinf(a) * d * b + dev() * .042f;
    V L = i < 520 ? cream : (rand1() < .074f ? flame : tone);
    point(p + V{ca * dx - sa * dy, sa * dx + ca * dy, d * .46f * sinf(a)} * r,
          L * ((1.17f - d) * bright * .167f));
  }
}
void knot(V p, float r, int count, float e) {
  for (int i = 0; i < count; i++) {
    float t = rand1();
    V q = p + rand3() * (r * (.046f + t * t * 1.06f));
    V c = rand1() < (.98f - .17f * t) ? gold : color();
    point(q, c * ((.062f + .331f * power()) * e));
  }
}

V P(float u, float v, float z = 0) {
  return {(u - .63f) * (1 + z), (v - .375f) * .41875f * (1 + z), z};
}
V interp(V a, V b, float t) { return a * (1 - t) + b * t; }
V bez(V a, V b, V c, V d, float t) {
  float u = 1 - t;
  return a * (u * u * u) + b * (3 * u * u * t) + c * (3 * u * t * t) +
         d * (t * t * t);
}

struct Eddy {
  V grid[128];
  Eddy() {
    for (auto &q : grid)
      q = rand3();
  }
  V sample(float x) {
    int i = int(x);
    return interp(grid[i & 127], grid[(i + 1) & 127], smooth(0, 1, x - i));
  }
  V operator()(float x) {
    V r;
    float amp = .74f;
    for (int j = 0; j < 6; j++) {
      r += sample(x) * amp;
      x = x * 2.058f + 19.31f;
      amp *= .59f;
    }
    return r;
  }
};
void thread3(V a, V b, V c, V d, float thick, float glow, int count,
             int ropes = 13) {
  Eddy master;
  for (int j = 0; j < ropes; j++) {
    Eddy flow;
    float off = rand1(), w = thick * (.215f + .892f * off);
    for (int k = 0; k < count / ropes; k++) {
      float t = rand1();
      float shape = .48f + .52f * sinf(pi * t);
      V centre = bez(a, b, c, d, t) + master(t * 3.5f) * (thick * shape * .82f);
      V route = flow(t * 7.72f);
      V dust = rand3() * (.053f + 1.18f * powf(rand1(), 5));
      V q = centre + (route + dust) * (w * shape);
      float density = .138f + 1.63f * expf(-sq(route.y + .31f) * 1.11f);
      V tone = rand1() > .486f ? ice : color();
      float dist = sq((q.x + .42f) / .081f) + sq((q.y - .062f) / .067f);
      float warm = .77f * expf(-dist) +
                   .58f * expf(-sq((q.x - .312f) / .049f) - sq(q.y / .046f));
      tone = tone * (1.f - warm) + gold * (warm * 1.32f);
      point(q, tone * (density * glow * power()));
      if (k % 2103 == 8)
        knot(q, .0035f * shape, 110, glow * .89f);
      if (k % 7177 == 3)
        whirl(q, .0022f + .0034f * rand1(), glow * .146f);
    }
  }
}
void field() {
  V a = P(.206, .526, -.021), b = P(.917, .369, .076), c = P(.737, .097, .141),
    d = P(.077, .148, .113), e = P(.473, .816, .04), f = P(.767, .808, -.293);

  thread3(P(-.21, .21, -.12), P(.04, .28), P(.29, .46, -.18), a, .027f, .181f,
          123000);
  thread3(a, P(.349, .755, -.18), P(.55, 1.13, .07), P(.852, 1.11, -.27), .028,
          .169, 169000);
  thread3(P(-.041, .864, -.21), P(.014, .76), P(.16, .683, .08), a, .021, .161,
          92000);
  thread3(a, P(.167, .412, .161), P(.03, .255, .029), d, .013, .084, 69000);
  thread3(a, P(.331, .471, .27), P(.381, .914, .32), e, .014, .071, 72000);
  thread3(d, P(.19, -.048), P(.331, .147), P(.443, -.26), .018, .069, 67000);
  thread3(e, P(.661, .765, -.15), P(.654, .889, -.37), f, .012, .096, 51000);
  thread3(f, P(.862, .896, -.23), P(.834, .477), b, .012, .086, 54000);
  thread3(b, P(.842, .285, -.012), P(.791, .123, .015), c, .021, .143, 129000);
  thread3(b, P(1.01, .099), P(.981, -.21), P(1.081, .066), .017, .119, 78000);
  thread3(b, P(1.03, .45), P(.971, .843), P(1.29, .955), .032, .102, 99000);
  thread3(c, P(.631, -.08, .22), P(.532, .315, .3), P(.405, .053, .33), .019,
          .031, 41000);
  thread3(c, P(.676, .109), P(.618, .023, -.03), P(.622, -.274, .2), .018, .093,
          51000);
  thread3(e, P(.552, .521, .249), P(.83, .761, .3), b, .014, .024, 31000);
  thread3(d, P(.149, .099, .35), P(.171, .336, .18), P(.299, .455, .1), .009,
          .043, 35000);
  thread3(d, P(.131, .43, -.09), P(.223, .311, -.11), a, .026, .052, 36000);
  thread3(P(-.06, .745, -.18), P(.113, .85, -.16), P(.217, .53, -.121), a, .015,
          .057, 42000);
  thread3(a, P(.247, .758), P(.288, .875), P(.194, 1.32), .018, .082, 44000);
  thread3(a, P(.361, .378, .1), P(.335, .391, .1), P(.514, .219, .14), .027,
          .021, 31000);
  thread3(P(.325, .051, .102), P(.385, .164), P(.392, .391), P(.514, .219, .14),
          .021, .019, 34000);
  thread3(b, P(.772, .281, .1), P(.721, .293, .21), P(.686, .06, .21), .018,
          .049, 36000);
  thread3(a, P(.363, .66), P(.456, .984), P(.882, 1.31), .015, .153, 99000);
  for (auto p : {a, b, d, e, f, c})
    knot(p, .048f, 3900, .163f);
  knot(a, .102f, 33000, .34f);
  knot(b, .061f, 12300, .26f);
  for (int i = 0; i < 54000; i++) {
    V q = P(rand1() * 1.66f - .33f, rand1() * 2 - .55f, rand1() * 1.51f - .76f);
    point(q, color() * (power() * .263f));
    if (i % 593 == 19)
      whirl(q, .004f + .008f * rand1(), .082f + .167f * rand1());
  }
  whirl(P(.085, .585), .016, .49);
  whirl(P(.91, .5), .008, .39);
  whirl(P(.777, .627), .005, .168);
  whirl(P(.183, .167), .008, .526);
  thread3(P(.186, .53), P(.241, .561), P(.4, .913), P(.499, .87), .008, .14,
          31000, 6);
  for (auto v : {a, b, d, f})
    knot(v, .016, 2400, .172f);

  for (int i = 0; i < 17550; ++i) {
    V p = P(rand1() * 1.6f - .3f, rand1() * 2 - .5f, rand1() * 1.21f - .51f);
    point(p, color() * (power() * .137f));
  }

  for (int j = 0; j < 33; j++) {
    float th = rand1() * 6.28f, r = .022f + rand1() * .108f,
          u = rand1() * .116f - .05f;
    V p = {cosf(th) * r, sinf(th) * r * .77f, u};
    if (j == 0)
      p = {-.022, -.007, -.019};
    whirl(p, (.0005f + .002f * rand1()), .08f + rand1() * .139f);
    knot(p, .003f + .003f * rand1(), 84, .086f);
  }

  const float taper = .87f * (1 - smooth(.232f, .628f, Z)) + .014f;
  for (int j = 0; j < 16; j++) {
    float q = rand1() * .39f - .175f;
    V a = V{-.211f, q, .123f + dev() * .052f},
      b = V{.147f, q + .043f, .129f + dev() * .074f};
    V c = V{-.052f, q + .084f, .078f}, d = V{.091f, q - .107f, .039f};
    thread3(a, c, d, b, .003f + .006f * rand1(),
            taper * (.033f + .049f * rand1()), 2890, 5);
    knot(b, .033f, 1040, taper * .144f);
    knot(a, .024f, 711, taper * .162f);
  }

  float weights = .013f + .94f * (1 - smooth(.153f, .57f, Z));
  for (int k = 0; k < 2; k++) {
    V v = k ? V{-.077f, -.012f, .095f} : V{.03f, .028f, .122f};
    knot(v, .043f, 15340, weights * .158f);
    for (int j = 0; j < 49; j++) {
      V pos = v + rand3() * .0173f;
      whirl(pos, .00074f + .0024f * rand1(),
            weights * (.132f + .223f * rand1()));
    }
  }
  for (int j = 0; j < 58500; j++) {
    V v = {dev() * .081f, dev() * .073f, dev() * .067f + .087f};
    point(v, color() * (weights * .258f * power()));
  }
  for (int j = 0; j < 31900; j++) {
    V v = {dev() * .302f, dev() * .157f, dev() * .138f + .12f};
    point(v, color() * (.213f * power()));
  }
  for (int j = 0; j < 6200; j++) {
    float z = .075f * rand1();
    V v = {dev() * .06f, dev() * .039f, z};
    point(v, color() * (.77f * weights * power()));
  }
}
int main(int argc, char **argv) {
  W = atoi(argv[1]);
  H = atoi(argv[2]);
  T = atof(argv[3]);
  Z = atof(argv[4]);
  theta = atof(argv[5]);
  C = cosf(theta);
  S = sinf(theta);
  dx = atof(argv[6]);
  dy = atof(argv[7]);
  shift = atof(argv[8]);
  pixels.resize(W * H);
  field();
  ofstream out(argv[9], ios::binary);
  out.write((char *)pixels.data(), pixels.size() * sizeof(V));
}
