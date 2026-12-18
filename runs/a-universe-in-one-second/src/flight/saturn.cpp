#define main spiral_renderer
#include "../cosmos_v2/spiral.cpp"
#undef main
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
inline float gauss(float a) { return expf(-a * a); }
inline float bell(float v, float s, float w) { return gauss((v - s) / w); }
inline float sat(float x) { return clamp1(x); }
inline float annulus(float r) {
  float i = smooth(1.27, 1.36, r) * smooth(2.47, 2.45, r);
  if (!i)
    return 0;
  float a = .27 + .46 * smooth(1.47, 1.51, r) + .12 * smooth(1.635, 1.644, r) -
            .36 * smooth(1.93, 1.965, r);
  a *= 1 - .945 * smooth(1.84, 1.844, r) * smooth(1.92, 1.913, r);
  a *= 1 - .69 * bell(r, 2.103, .0093) - .9 * bell(r, 2.239, .0087);
  a *= 1 - .59 * bell(r, 1.545, .0161) - .54 * bell(r, 1.704, .0019);
  a += .33 * bell(r, 1.921, .0062) + .44 * bell(r, 2.28, .0019);
  a *= 1 - .8 * smooth(2.271, 2.281, r);
  a += .49 * bell(r, 2.356, .0051) + .59 * bell(r, 2.451, .0013);
  return (1 + .181 * val(r * 82, 3, 8) + .232 * val(r * 480, 2, 19) +
          .18 * val(r * 1380, 22, 7) + .09 * val(r * 3880, 2, 21)) *
         a * i;
}
static int ready = 0;
static const N light = N{-.854f, -.187f, .308f}.unit();
static const V night = {.003f, .005f, .013f}, icy = {.125f, .594f, 1.27f},
               ivory = {1.4f, 1.07f, .795f}, saffron = {1.47f, .564f, .183f};
float field(float x, float y, float z) {
  return val(x, y, z) + .5f * val(x * 2.18f + 12, y * 2.18f, z * 2.18f + 7) +
         .22f * val(x * 4.92f, y * 4.92f + 29, z * 4.92f);
}
V cloud(N p, float time) {
  float a = p.x, b = p.y, c = p.z;
  float spread = 1 + 1.53f * val(6 * a, 6 * b, 17 + 9 * c);
  float lon = atan2f(b, a) + time * .003f;
  float spin = lon + .03f * sin(37 * c) + .028f * sin(10 * c + 1.21);
  float x = cosf(spin), y = sinf(spin);
  float l = field(x * 9 + 71, y * 9 + 18, 18 * c + 31);
  float u = c + .01f * l + .033f * val(3 * a, 3 * b, 12 * c + 171) +
            .004f * spread * field(28 * a, 28 * b, 63 * c + 48);
  float storm = 0;
  for (int j = 0; j < 4; j++) {
    float v = c - (-.244f + j * .149f);
    float d =
        lon - (-1.83f + j * .411f + .68f * sinf(4.63f * j) - time * .0012f);
    float q = sq(sinf(d) * .37f) + sq(v);
    float rad = expf(-q / (j ? .00116f : .0033f));
    float roll = 5.15 * rad;
    u += rad * (v * (cosf(roll) - 1) + .39 * sinf(d) * sinf(roll));
    storm += rad * sinf(sqrtf(q) * 337 + 2 * l);
  }
  float fine = field(53 * a, 53 * b, 111 * u + 7);
  float f = u + .0024f * fine + .0018f * field(129 * a, 129 * b, 352 * u);
  float bands = .53 * val(f * 19, 17, 18) + .23 * val(f * 44, 48, 6) +
                .128 * val(f * 128, 28, 6) + .113 * val(f * 486, 66, 83) +
                .047 * fine + .018 * field(418 * x, 418 * y, 596 * f) +
                .1 * storm;
  float area =
      sin(f * 11.52f + 1.2f) + .47f * sin(17.7f * f - 1.541f) + .3 * bands;
  V c1 = mix(V{.009f, .083f, .141f}, V{.119f, .621f, .62f}, sat(.64f + bands));
  V c2 = mix(V{.24f, .059f, .046f}, V{.981f, .493f, .181f}, sat(.534f + bands));
  V color = mix(c1, c2, smooth(.34f, .623f, area + .56f * bands));
  float wisp =
      smooth(.11f, .54f, bands + .176f * area - .09f * l + .023f * fine);
  color = mix(color, V{1.02, .898, .631}, wisp);
  color = color * max(.066f, .93f + bands * .54f);
  return color;
}
extern "C" void ring(unsigned char *buf, int w, int h, float D, float altitude,
                     float shiftx, float shifty, float roll, float turn,
                     float t, float opacity, float scale) {
  if (!ready) {
    for (int i = 0; i < L * L * L; i++)
      cube[i] = ran(i) * 2 - 1;
    ready = 1;
  }
  N eye = {0, -D, altitude};
  N forward = (N{0, 0, 0} - eye).unit();
  N right = {1, 0, 0};
  N up = right.cross(forward);
  N fwd = forward * cosf(turn) + right * sinf(turn);
  right = fwd.cross(up);
  N X = right * cosf(roll) + up * sinf(roll),
    Y = up * cosf(roll) - right * sinf(roll);
  float tfoot = D / w;
  const V blue = {.014f, .107f, .178f};
#pragma omp parallel for schedule(dynamic, 8) num_threads(1)
  for (int j = 0; j < h; j++)
    for (int i = 0; i < w; i++) {
      auto b = buf + 3 * (j * w + i);
      V back = {sq(b[2] / 255.f), sq(b[1] / 255.f), sq(b[0] / 255.f)};
      N ray = (fwd * scale + X * ((i + .5f) / w - .5f - shiftx) +
               Y * ((h * .5f - j - .5f) / w + shifty))
                  .unit();
      float z = -eye.dot(ray);
      N per = eye + ray * z;
      float B = per.len();
      float handle = 1.e6f;
      V c = back;
      if (z > 0 && B < 1.236) {
        float w0 = 1.0f - B * B;
        float ds = sqrtf(max(0.f, w0));
        N p = (per - ray * ds).unit();
        float nd = light.dot(p);
        float incident = sat(nd + .044f);
        float mu = sat(-ray.dot(p));
        float phase = sat(.5 + .72 * nd);
        float trans = 1;
        if (p.z < 0 && nd > 0) {
          N sh = p - light * (p.z / light.z);
          trans = expf(-annulus(sh.len()) * 4.7f);
        }
        if (B < 1 + tfoot) {
          V tex = cloud(p, t);
          V surface = tex * (powf(incident, .777f) * trans * 1.18f + .018f +
                             .014f * phase);
          surface += blue * (.046f + .24f * sat(nd));
          V path = mix(icy, saffron, .78f * smooth(0, .42, nd));
          float side = powf(1 - sat(mu), 3);
          V rim = path *
                  (phase * side * (.74f + 2.f * side) * (.31f + .69f * trans));
          surface += rim;
          surface += night * .58;
          float mixamt = smooth(1 + tfoot * .52f, 1 - tfoot * .52f, B);
          c = mix(c, surface, mixamt);
          if (w0 > 0)
            handle = z - ds;
        }
        float atmosphere = fabsf(B - 1.f);
        c += mix(icy, ivory, phase * .67f) *
             ((1.74f * expf(-atmosphere * 327.f) +
               .3f * expf(-atmosphere * 56.f) +
               .034f * expf(-atmosphere * 13.f)) *
              (.042f + sat(nd + .43f)));
      }
      if (ray.z < 0) {
        float d = -eye.z / ray.z;
        if (d < handle) {
          N p = eye + ray * d;
          float r = p.len();
          if (r >= 1.258f && r <= 2.49f) {
            float foot = clamp1(d / (max(.0001f, -ray.z) * w));
            float density = 0;
            for (int k = 0; k < 5; k++)
              density += annulus(r + (k - 2) * .18f * foot);
            density *= .2f;
            float z = -p.dot(light);
            float shade =
                z < 0 ? 1.f : smooth(.989f, 1.021f, (p + light * z).len());
            float alpha = 1 - expf(-density / (.028f - ray.z) * .89f);
            float var =
                .48f + .32f * val(r * 11, 2, 4) + .22f * val(r * 98, 97, 4);
            V color =
                mix(V{.34f, .418f, .475f}, V{1.1f, .638f, .324f}, sat(var));
            float speck = val(210 * p.x + t * .033f, 238 * p.y, 49);
            float dots = val(35 * p.x + t * .032f, 33 * p.y, 27);
            color = color * ((density * .84f + .22f) * (.08f + shade * .92f) *
                             (.74f + .32f * speck + .21f * dots));
            color += blue * (.058f + .016f * speck);
            c = mix(c, color, alpha);
          }
        }
      }
      if (c.x == back.x && c.y == back.y && c.z == back.z)
        continue;
      V m = mix(back, c, opacity);
      b[0] = min(255.f, 255.f * sqrtf(max(0.f, m.z)) + .5f);
      b[1] = min(255.f, 255.f * sqrtf(max(0.f, m.y)) + .5f);
      b[2] = min(255.f, 255.f * sqrtf(max(0.f, m.x)) + .5f);
    }
}
