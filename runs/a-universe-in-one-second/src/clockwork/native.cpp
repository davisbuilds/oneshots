#include <algorithm>
#include <chrono>
#include <cmath>
#include <cstring>
#include <embree4/rtcore.h>
#include <fstream>
#include <iostream>
#include <vector>
using namespace std;
struct V {
  float x, y, z;
  V operator+(V a) const { return {x + a.x, y + a.y, z + a.z}; }
  V operator-(V a) const { return {x - a.x, y - a.y, z - a.z}; }
  V operator*(V a) const { return {x * a.x, y * a.y, z * a.z}; }
  V operator*(float a) const { return {x * a, y * a, z * a}; }
  float dot(V a) const { return x * a.x + y * a.y + z * a.z; }
  float len() const { return sqrtf(dot(*this)); }
  V norm() const { return *this * (1.f / max(len(), 1.e-9f)); }
  V cross(V a) const {
    return {y * a.z - z * a.y, z * a.x - x * a.z, x * a.y - y * a.x};
  }
};
struct M {
  float m[12];
  V apply(V v, float w = 1) {
    return {m[0] * v.x + m[1] * v.y + m[2] * v.z + m[3] * w,
            m[4] * v.x + m[5] * v.y + m[6] * v.z + m[7] * w,
            m[8] * v.x + m[9] * v.y + m[10] * v.z + m[11] * w};
  }
};
struct Tri {
  unsigned a, b, c;
};
struct Mat {
  V color;
  float met, rough;
  int type;
};
struct Obj {
  int nv, nt;
  Mat mat;
  vector<V> pos, norm;
  vector<Tri> faces;
  void read(ifstream &f) {
    f.read((char *)this, 32);
    pos.resize(nv);
    norm.resize(nv);
    faces.resize(nt);
    f.read((char *)pos.data(), nv * 12);
    f.read((char *)norm.data(), nv * 12);
    f.read((char *)faces.data(), nt * 12);
  }
};
vector<Obj> o, spir;
vector<vector<M>> poses;
int id;
int frameId;
float pupil;
RTCDevice dev;
struct Set {
  RTCScene sc = nullptr;
  vector<V> n;
  vector<Tri> tr;
  vector<Mat> m;
  void build(vector<int> &group, int frame) {
    if (sc)
      rtcReleaseScene(sc);
    sc = rtcNewScene(dev);
    rtcSetSceneBuildQuality(sc, RTC_BUILD_QUALITY_LOW);
    auto g = rtcNewGeometry(dev, RTC_GEOMETRY_TYPE_TRIANGLE);
    n.clear();
    tr.clear();
    m.clear();
    int count = 0;
    for (int j : group)
      count += j == id ? spir[frame].nv : o[j].nv;
    auto v = (V *)rtcSetNewGeometryBuffer(g, RTC_BUFFER_TYPE_VERTEX, 0,
                                          RTC_FORMAT_FLOAT3, 12, count);
    int off = 0;
    for (int j : group) {
      auto &g = j == id ? spir[frame] : o[j];
      M mat = poses[frame][j];
      for (auto p : g.pos)
        *v++ = mat.apply(p);
      for (auto p : g.norm)
        n.push_back(mat.apply(p, 0));
      for (Tri q : g.faces) {
        tr.push_back({q.a + off, q.b + off, q.c + off});
        m.push_back(g.mat);
      }
      off += g.nv;
    }
    auto indx = rtcSetNewGeometryBuffer(g, RTC_BUFFER_TYPE_INDEX, 0,
                                        RTC_FORMAT_UINT3, 12, tr.size());
    memcpy(indx, tr.data(), 12 * tr.size());
    rtcCommitGeometry(g);
    rtcAttachGeometry(sc, g);
    rtcReleaseGeometry(g);
    rtcCommitScene(sc);
  }
};
Set sta, dyn, lens;
vector<int> still, moving, crystal;
float sat(float v) { return min(1.f, max(0.f, v)); }
float sq(float v) { return v * v; }
float smooth(float v) {
  v = sat(v);
  return v * v * (3 - 2 * v);
}
float fan(float a) { return 1 / (1 + sq(sq(a))); }
constexpr V white{1, 1, 1}, ice{.47, .685, 1}, sun{1, .715, .397};
float shift;
float sweep;
V studio(V r, float rough) {
  float x = r.x, y = r.y, z = r.z;
  float w = .017 + rough * .43;
  V col = {.007, .014, .031};
  col = col + ice * (.12 * sat(y + .4)) + sun * (.041 * sat(-x + .4));
  col = col + V{1, .935, .77} *
                  (3.82 * fan((x + .34f + .17f * y - shift) / (.184 + w)) *
                   fan((y - .46f) / (.67 + w)) * sat(z * 6));
  col = col + ice * (3.72 * fan((z - .394f + .31f * x) / (.057 + w * .6)) *
                     sat(6 * y) * fan((x - .32f) / (.52 + w)));
  col = col + V{1, .48, .164} *
                  (5.3 * fan((z - .145f - .167f * y) / (.028 + w * .38)) *
                   sat(-6 * x) * fan((y + .23) / (.53 + w)));
  col = col +
        ice * (2.54 * fan((x - .78f - .39f * y - shift) / (.015 + w * .43)) *
               sat(-y * 5) * sat(6 * z) * fan((z - .68) / .43));
  col = col +
        white * (1.9 * fan((y + .193f - .26f * x + shift) / (.03 + w * .48)) *
                 sat(z * 4) * fan((x - .14) / .43));
  col = col + sun * (.33 * sat(-y) * sat(z));
  col = col + V{.54, .684, 1.f} *
                  (2.88f * fan((x - .157f - shift + .62f * y) / (.023f + w)) *
                   fan((y + .57f) / .37f) * sat(z * 4));
  col = col +
        V{1, .84f, .45f} * (7.f * fan((x - .02f + shift * .5f) / (.008f + w)) *
                            sat((.42f - y) * 1.47f) * sat(z * 3));
  col = col + white * (1.34f *
                       fan((y - .31f + shift - .31f * x) / (.044f + .5f * w)) *
                       sat(z * 2));
  return col;
}
struct Hit {
  V point, normal;
  Mat m;
  float d;
};
inline bool test(V p, V d, Hit &h, float tmax = 350.f, bool glass = false) {
  RTCRayHit rh;
  rh.ray = {p.x, p.y, p.z, .00023f, d.x, d.y, d.z, 0, tmax, ~0u, 0, 0};
  rh.hit.geomID = ~0u;
  rtcIntersect1(glass ? lens.sc : sta.sc, &rh);
  bool a = rh.hit.geomID != ~0u;
  rh.hit.geomID = ~0u;
  if (!glass)
    rtcIntersect1(dyn.sc, &rh);
  bool b = rh.hit.geomID != ~0u;
  if (!(a || b))
    return false;
  Set &g = b ? dyn : (glass ? lens : sta);
  unsigned i = rh.hit.primID;
  Tri q = g.tr[i];
  float u = rh.hit.u, v = rh.hit.v;
  V n = (g.n[q.a] * (1 - u - v) + g.n[q.b] * u + g.n[q.c] * v).norm();
  if (n.dot(d) > 0)
    n = n * (-1);
  h = {p + d * rh.ray.tfar, n, g.m[i], rh.ray.tfar};
  return true;
}
#include <array>
#include <cassert>
#include <filesystem>
#include <random>
unsigned hash32(unsigned x) {
  x ^= x >> 16;
  x *= 0x7feb352d;
  x ^= x >> 15;
  x *= 0x846ca68b;
  x ^= x >> 16;
  return x;
}
float rand1(unsigned i) { return (hash32(i) >> 8) * (1.f / 16777216.f); }
float ler(float a, float b, float u) { return a + (b - a) * u; }
V mix(V a, V b, float u) { return a * (1 - u) + b * u; }
constexpr float pi = 3.14159265359f;
float noise(float x, float y) {
  int i = floorf(x), j = floorf(y);
  unsigned q = i * 12631u + j * 613u;
  float a = smooth(x - i), b = smooth(y - j);
  return ler(ler(rand1(q), rand1(q + 12631), a),
             ler(rand1(q + 613), rand1(q + 13244), a), b);
}
float E(float a, float b, float t) { return smooth((t - a) / (b - a)); }
struct Cam {
  V p, t;
  float wi, roll, focus, dof;
};
Cam setup(V t, V d, float w, float roll, float focus = 0, float iris = .20) {
  return {t + d, t, w, roll, d.len() + focus, iris};
}
Cam camera(int frame) {
  float i = frame;
  const V mark = {14.474f, -5.532f, 7.52f}, dir = {3.891f, -1.494f, 49.6f},
          scratch = {14.011f, -5.734f, 8.409f};
  if (i >= 1920) {
    float t = i - 1920, u = E(27, 138, t), z = E(0, 138, t);
    V c = mix(scratch, mark, u);
    float w = .41f * powf(7.47f / .41f, u) * (.81f + .19f * z);
    V ray = dir * (w / 7.47f);
    return setup(c, ray, w, -1.42f + .23f * (1 - u),
                 -.012f - .18f * E(68, 105, t) + .18f * E(105, 136, t),
                 .58f - .32f * u);
  }
  if (i < 61) {
    float t = i / 60.f, z = E(0, 50, i);
    V c = mark + V{-.07, .134, .68} * (1 - z);
    return setup(c, dir, 7.47f * (1.21f - .21f * z), -1.42f + .044f * (1 - z),
                 -.23f + .23f * z, .38f);
  }
  if (i < 108) {
    float t = (i - 61) / 47.f, u = .28f * t + .72f * smooth(t);
    V tar = mix({-.17f, .16f, 6.68f}, {-.91f, -1.68f, 5.86f}, u);
    return setup(tar, mix({12, -34, 58}, {12, -22, 46}, u),
                 48.84f * powf(.713f, u), .104f - .23f * u, -.38f, .21f);
  }
  if (i < 144) {
    float t = (i - 108) / 36.f, u = .62f * t + .38f * t * t;
    V tar = mix({-1.18, -4.96, 4.2}, {-5.74f, -1.89f, 3.2f}, u);
    return setup(tar, mix({-7, -11, 19}, {2.4f, -6.6f, 7.1f}, u),
                 21 * powf(.49f, u), -.26f + .29f * u, .16f, .31f);
  }
  if (i < 210) {
    float t = (i - 144) / 66.f, u = .46f * t + .54f * smooth(t);
    V tar = mix({-6.1, -1.84, 2.81}, {-5.77f, -4.28f, 2.79f}, u);
    return setup(tar, mix({4, -6, 7}, {1.72f, -1.56f, 2.96f}, u),
                 9.35f * powf(.53f, u), .19f + .42f * u, .04f, .4f);
  }
  if (i < 288) {
    float t = (i - 210) / 78.f, u = .54f * t + .46f * smooth(t);
    V tar = mix({-5.572f, -5.52f, 2.88f}, {-5.541f, -5.519f, 2.821f}, u);
    return setup(tar, mix({-.15f, .08f, .622f}, {.13f, .19f, .634f}, u),
                 1.67f * powf(.819f, u), -.74f - .43f * u, .01f, .57f);
  }
  if (i < 360) {
    float t = (i - 288) / 72.f, u = .62f * t + .38f * smooth(t);
    V tar = mix({2.19, -3.77, 4.975}, {2.06, -6.74, 4.98}, u);
    return setup(tar, mix({-3.8, -6.05, 6.97}, {1.91, -4.97, 4.39}, u),
                 9.49f - 3.68f * u, -.44f + .39f * u, .03f, .39f);
  }
  float t = (i - 360) / 72.f, u = .35f * t + .65f * t * t;
  V tar = mix({-3.08f, -7.69f, 3.755f}, {-2.91f, -7.753f, 3.894f}, u);
  return setup(tar, mix({-.64f, -.58f, 4.07f}, {-.02f, -.023f, .571f}, u),
               4.25f * powf(.074f, u), -.72f + .425f * u, -.01f, .48f);
}
float safe(float x) { return max(x, .0001f); }
V reflect(V d, V n) { return d - n * (2 * d.dot(n)); }
V refract(V d, V n, float eta) {
  float c = -d.dot(n);
  float k = 1 - eta * eta * (1 - c * c);
  if (k < 0)
    return reflect(d, n);
  return d * eta + n * (eta * c - sqrtf(k));
}
V roughen(V p, V n, float rough) {
  if (rough < .12f)
    return n;
  float radius = sqrtf(p.x * p.x + p.y * p.y);
  float g = noise((p.x * .18f + p.y) * 86, p.x * 2) - .5f;
  float a = noise(radius * 54, p.z * 13) - .5f;
  float m = (rough - .07f) * .089f;
  return (n + V{a * m, g * m, (g - a) * m}).norm();
}
V surface(Hit a, V d, V reflection, bool second) {
  auto m = a.m;
  V p = a.point, n = a.normal;
  float ci = sat(-d.dot(n)), f = sq(sq(1 - ci)) * (1 - ci);
  V tint = m.color * m.met + white * (.048f * (1 - m.met));
  float fill = sat(.38f + n.dot(V{-.29, -.28, .76}));
  V base = m.color * ((1.f - m.met) * (.47f * fill + .014f) + .0018f);
  V reflected = reflection * (tint * (1 - f) + white * f);
  V c = base + reflected * .76f;
  if (m.type == 5) {
    float amp = fan((p.x - 6.3f + p.y * .28f + shift * 21) * .19f);
    c = c * .18f + V{.0012, .018f, .06f} * (.11f + 1.46f * amp);
  }
  if (m.type == 6)
    c = c * .66f + m.color * .24f;
  if (m.type == 1 || m.type == 2) {
    float r = .6f + .24f * fan((p.x - p.y * 1.4f + shift * 4.f) * 2);
    c = V{.118, .00032, .003} * (r * fill) +
        reflection * (V{.041, .027, .031} + white * (f * .81f));
    if (m.type == 2)
      c = c + V{.085, .0003, .0006} * fill;
  }
  return c;
}
V ray(V origin, V d, float &depth, float &line, bool glass) {
  V p = origin;
  V spec = {0, 0, 0};
  float coating = 1;
  int surfaceId = 0;
  if (glass) {
    Hit cover;
    for (int j = 0; j < 4; j++) {
      if (!test(p, d, cover, 350, true))
        break;
      V n = cover.normal;
      if (cover.m.type == 4) {
        line = 1.f;
        float s = sat(-n.dot(d));
        float mask = fan((cover.point.x - 14.04f + shift * .46f) * 12.7f);
        spec = spec + ice * (.16f + .79f * mask * (1.64f - s));
        p = cover.point + d * .00035f;
        continue;
      }
      if (surfaceId == 0) {
        V dir = reflect(d, n);
        V c = studio(dir, .018f);
        float g =
            fan((cover.point.x - 14.25f + shift * 6.9f + .12f * cover.point.y) *
                2.f) *
            E(10, 14, cover.point.x);
        spec = spec + c * .0012f + ice * (g * .018f + .0004f);
        coating = .95f;
      }
      d = refract(d, n, surfaceId == 0 ? 1.f / 1.768f : 1.768f);
      surfaceId++;
      p = cover.point + d * .0025f;
    }
  }
  Hit a;
  if (!test(p, d, a)) {
    depth = 130;
    return spec + V{.0012, .002, .004};
  }
  depth = (a.point - origin).len();
  V n = roughen(a.point, a.normal, a.m.rough);

  V r = reflect(d, a.normal);
  V rad;
  V env = studio(reflect(d, n), a.m.rough);
  Hit b;
  if (test(a.point + a.normal * .00036f, r, b)) {
    V nr = b.normal;
    V req = reflect(r, nr);
    rad = surface(b, r, studio(req, b.m.rough), true) * .38f;

    float extent = b.d * a.m.rough;
    float fill =
        smooth((extent - .002f) / .32f) * smooth((a.m.rough - .092f) * 6.f);
    rad = mix(rad, env, .80f * fill);
  } else
    rad = env;
  V c = surface(a, d, rad, 0);
  if (a.m.type == 1) {
    V t = refract(d, n, 1 / 1.765f);
    Hit gem;
    float travel = 0;
    V ret = {0, 0, 0};
    V origin = a.point + t * .001f;
    for (int j = 0; j < 3; j++) {
      if (!test(origin, t, gem, 2.2f))
        break;
      travel += gem.d;
      float ci = sat(-t.dot(gem.normal));
      V dir = reflect(t, gem.normal);
      ret = ret + studio(dir, .08f) * (.18f + .42f * ci);
      if (gem.m.type != 1)
        break;
      origin = gem.point + dir * .001f;
      t = dir;
    }
    c = c + V{.95f, .00021f, .003f} *
                ((.42f * ret.x + .136f) * expf(-1.52f * travel));

    float fx = a.point.x, fy = a.point.y;
    float g = fan((fy + .61f * fx + shift * 1.5f + 9.44f) * 19);
    float glint = fan((fy + .61f * fx + shift * 1.5f + 9.44f) * 99);
    float caustic = fan((fy - .18f * fx - 2.3f * shift + 7.43f) * 77);
    float dust = noise(fx * 228, fy * 228);
    float cloud = noise(fx * 17, fy * 15);
    float inclusions = powf(sat((dust - .57f) / .42f), 5) * (.35f + cloud);
    float tint = .48f + .36f * noise(fx * 3, fy * 5) + .07f * cloud +
                 .3f * (1. - sat(n.z));
    c = c * tint + V{1, .019f, .045f} * (.19f * g + .17f * glint +
                                         .086f * caustic + .16f * inclusions);
    c = c + V{1, .29f, .054f} * (inclusions * g * .51f);
    if (frameId >= 360 && frameId < 430) {
      float f =
          fan((fx + 2.971f - .265f * (fy + 7.71f) - .022f * (frameId - 392)) *
              46.f);
      c = c + V{1, .18f, .091f} * (.44f * f);
    }
    float inner =
        fan((a.point.x + 2.92f - .468f * (a.point.y + 7.8f) + shift * .78f) *
            12.42f);
    c = c + V{.124f, .0009f, .0011f} * inner;
    if (frameId < 360) {
      float q = hypotf(a.point.x - 4.15f, a.point.y + 5.75f);
      c = c * (.26f + .81f * fan((q - .709f) * 11.3f)) +
          V{.6f, .039f, .021f} * (fan((q - .399f) * 35) * .46f);
    }
  }

  V h = a.point;
  float aff = (h.x + .42f * h.y) / max(2.6f, h.z * 1.62f);
  float k = .33f + .82f * fan((aff - sweep) * 1.62f) +
            .22f * fan((aff + .96f - .46f * shift) * 1.54f);
  if (frameId <= 60 || frameId > 1919) {
    k = .2f + .91f * fan((h.y + .14f * h.x + 3.5f - shift * 6.3f) * .89f);
    c = c + V{.0006, .002, .004} * k;
  }
  if (a.m.type != 1 && a.m.type != 2 && a.m.met > .3f) {
    float grain = noise(h.y * 145.f + h.x * 32.f, h.x * 7.f) - .5f;
    float brush = noise(h.y * 427.f - h.x * 24.f, h.x * 1.5f) - .5f;
    c = c * (1.f + grain * a.m.rough * .45f + brush * .064f);
  }
  if (frameId >= 210 && frameId < 288) {
    float band = fan((h.x + .55f * h.y + 8.53f + shift * 1.77f) * 5.1f);
    k = .21f + .76f * fan((h.y + .24f * h.x + 6.894f - shift * 1.3f) * 4.8f) +
        .21f * band;
    float grain = noise(h.x * 393 + h.y * 114, h.y * 10) - .5f;
    float line = fan((h.y - .422f * h.x + 3.26f + shift * .773f) * 23.8f);
    c = c + V{1, .71f, .37f} *
                (sat(n.z) * sat(1.43f * a.m.color.x) *
                 (.321f * band + .185f * line) * (.81f + grain * .43f));
    c = c * (.55f + .24f * sat(2.7f * n.z));
    c = c +
        V{.058, .043, .029} * (a.m.met * sat(a.m.color.x) * sat(n.z + .341f));
  }
  if (frameId >= 288 && frameId < 360) {
    k = .27f + 1.58f * fan((h.y + .33f * h.x + 5.41f + shift * 4.f) * .69f);
    if (a.m.color.z > .21f && a.m.color.x < .02f)
      c = c + V{.04, .163, .375} *
                  (sat(.135f + n.z) *
                   (.21f + .66f * fan((h.x + shift * 2.47f - 2.04f) * .839f)));
  }
  return c * (coating * k) + spec;
}
int main(int argc, char **argv) {
  string path = "renders/calibre/";
  int W = atoi(argv[1]), H = W == 1920 ? 804 : round(W / 4.78) * 2,
      S = atoi(argv[2]);
  dev = rtcNewDevice("threads=4");
  ifstream file(path + "geom", ios::binary);
  int count;
  file.read((char *)&count, 4);
  if (!file)
    abort();
  o.resize(count);
  for (auto &ob : o)
    ob.read(file);
  ifstream f(path + "motions", ios::binary);
  f.read((char *)&id, 4);
  poses.resize(600);
  spir.resize(600);
  for (int i = 0; i < 600; ++i) {
    poses[i].resize(count);
    f.read((char *)poses[i].data(), count * sizeof(M));
    spir[i].read(f);
    if (!f)
      abort();
  }
  for (int i = 0; i < count; ++i) {
    if (o[i].mat.type == 3 || o[i].mat.type == 4)
      crystal.push_back(i);
    else if (i == id || memcmp(&poses[0][i], &poses[123][i], sizeof(M)))
      moving.push_back(i);
    else
      still.push_back(i);
  }
  sta.build(still, 0);
  lens.build(crystal, 0);
  cerr << "Sets " << still.size() << " " << moving.size() << " "
       << crystal.size() << endl;
  namespace fs = std::filesystem;
  for (int arg = 4; arg < argc; arg++) {
    int i = atoi(argv[arg]);
    frameId = i;
    string name = string(argv[3]) + "/" + to_string(i) + ".raw";
    if (fs::exists(name) && fs::file_size(name) == W * H * 10 + 16)
      continue;
    auto timer = chrono::steady_clock::now();
    int fidx = i < 432 ? i : i - 1920 + 432;
    assert((i >= 0 && i < 432) || (i >= 1920 && i < 2088));
    dyn.build(moving, fidx);
    Cam cam = camera(i);
    V d = (cam.t - cam.p).norm(), r = d.cross({0, 0, 1}).norm(), u = r.cross(d);
    V rt = (r * cosf(cam.roll) + u * sinf(cam.roll)) * cam.wi;
    V up = (u * cosf(cam.roll) - r * sinf(cam.roll)) * cam.wi;
    float tt = i < 1920 ? i : i - 2087 + 51;
    shift = .174f * sinf(tt * .033f - 1.52f) + .071f * sinf(tt * .026f + .92f);
    sweep = .79f * sinf(tt * .025f - .941f);
    bool glass = i < 108 || i >= 1920;
    vector<unsigned short> buf(W * H * 5);
#pragma omp parallel for schedule(dynamic, 8)
    for (int y = 0; y < H; y++)
      for (int x = 0; x < W; x++) {
        V l = {0, 0, 0};
        float depth = 0, hair = 0;
        for (int a = 0; a < S; a++) {
          float dx = (a + .5f) / S,
                dy = S == 2
                         ? (a ? .25f : .75f)
                         : (((a * (S > 4 ? S / 2 + 1 : S - 1)) % S) + .5f) / S;
          if (S == 4) {
            const int yoffset[4] = {1, 3, 0, 2};
            dy = (yoffset[a] + .5f) * .25f;
          }
          if (S == 6) {
            const int yoffset[6] = {3, 0, 4, 1, 5, 2};
            dy = (yoffset[a] + .5f) / 6.f;
          }
          V dir = cam.t - cam.p + rt * ((x + dx - W * .5f) / W) +
                  up * ((H * .5f - y - dy) / W);
          float dep = 0, line = 0;
          l = l + ray(cam.p, dir.norm(), dep, line, glass);
          depth += dep;
          hair += line;
        }
        l = l * (1.f / S);
        int idx = 5 * (y * W + x);
        for (float a : {l.x, l.y, l.z})
          buf[idx++] = (unsigned short)roundf(65535 * sat(sqrtf(a / (a + 1))));
        buf[idx++] = roundf(65535 * sat(depth / S / 100.f));
        buf[idx++] = roundf(65535 * sat(hair / S));
      }
    ofstream g(name + ".part", ios::binary);
    g.write((char *)&W, 4);
    g.write((char *)&H, 4);
    g.write((char *)&cam.focus, 4);
    g.write((char *)&cam.wi, 4);
    g.write((char *)buf.data(), buf.size() * 2);
    g.close();
    if (!g)
      abort();
    fs::rename(name + ".part", name);
    cerr << i << " "
         << chrono::duration<float>(chrono::steady_clock::now() - timer).count()
         << endl;
  }
}
