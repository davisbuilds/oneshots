#define main spiral_main
#include "../cosmos_v2/spiral.cpp"
#undef main
float detail(float x, float y) {
  float out = 0, f = 1, prev = .85f;
  for (int i = 0; i < 10; i++) {
    float a = 1.f - fabsf(val(x, y, 25.1f));
    a *= a;
    out += prev * f * (a - .54f);
    float tmp = x * 1.48f + y * 1.514f;
    y = x * 1.514f - y * 1.48f + 3.24f;
    x = tmp + 4.17f;
    prev = clamp1(.38f + a * 1.29f);
    f *= .478f;
  }
  return out;
}
float height(float x, float y) {
  float hills = expf(-sq((y - 153.f) / 58.f));
  float peak = expf(-sq((x + 59.7f) / 12.4f) - sq((y - 122.f) / 25.3f));
  float crag = expf(-sq((x - 64.f) / 24.f) - sq((y - 128.f) / 16.3f));
  float a = detail(.062f * x + 22, .062f * y + 51);
  float b = detail(x * .289f + 621, y * .342f + 122);
  float c = detail(x * 2.17f, y * 2.17f);
  float h = peak * (5.31f + a * 6.8f + b * 1.7f) + crag * (2.72f + 4.f * a);
  h += hills * (1.24f + 1.92f * a + b * .27f) +
       (.17f + .36f * smooth(2.f, 18.f, y)) * a + .31f * b + .076f * c;
  h += smooth(9, 39, y) * .78f * val(x * .078f, y * .102f, 4.72f);
  return h;
}

int main(int argc, char **argv) {
  for (int i = 0; i < L * L * L; ++i)
    cube[i] = ran(i) * 2 - 1;
  int w = atoi(argv[1]), h = atoi(argv[2]);
  float t0 = atof(argv[3]), tilt = atof(argv[4]), lens = atof(argv[5]);
  vector<V> bg(w * h, V{-1, -1, -1});
  float sint = sinf(tilt), cost = cosf(tilt);
  float campos = 1 + .00096463f * t0 + .000055f * sq(t0);
  V eye = {1.98f * campos, 4.2f * campos,
           .38f + 1.07f * campos + .000072f * sq(t0) * t0};
  float minSlope = (sint - cost * h * .5f / (lens * w)) /
                   (cost + sint * h * .5f / (lens * w));
#pragma omp parallel for schedule(dynamic, 4)
  for (int x = 0; x < w; x++) {
    int top = h;
    for (float t = .44f; t < 248.f; t += .0013f + t * .00067f) {
      float u = (x + .5f - w * .5f) / (lens * w), tx = u * t + eye.x,
            ty = t + eye.y;
      if (eye.z + minSlope * t > 29.f)
        continue;
      if (t < 54.f && eye.z + minSlope * t > 4.2f)
        continue;
      float tz = height(tx, ty);
      float ray = (tz - eye.z) / t;
      if (ray * sint + cost <= 0.f)
        continue;
      float vv = (ray * cost - sint) / (ray * sint + cost);
      float py = h * .5f - lens * w * vv;
      if (py >= top)
        continue;
      float eps = .0013f + t * .00058f;
      V n = V{tz - height(tx + eps, ty), tz - height(tx, ty + eps), eps};
      n = n * (1.f / sqrtf(n.x * n.x + n.y * n.y + eps * eps));
      float l = clamp1(n.x * .86f + n.y * .43f + n.z * .108f);
      float occlusion = 1.f;
      if (l > .04f) {
        for (float d = eps * 2; d < min(12.f, .28f * t); d *= 1.42f) {
          float dh = (height(tx + .886f * d, ty + .452f * d) - tz) / d;
          occlusion = min(occlusion, smooth(.124f, .081f, dh));
          if (occlusion == 0.f)
            break;
        }
      }
      float dust = clamp1(.76f + .38f * val(tx * 1.74f, ty * 1.7f, 7.f) +
                          .45f * val(tx * 13, ty * 11, 1.5f));
      V lit = V{.26f, .375f, .53f} * (powf(l, 1.7f) * occlusion * dust) +
              V{.044, .062, .116} * (.44f * sq(n.z) * dust) +
              V{.006f, .01f, .022f} * smooth(12, 146, t);
      int prev = top;
      top = max(0, (int)floorf(py));
      for (int j = top; j < prev; ++j)
        bg[j * w + x] = lit;
      if (top == 0)
        break;
    }
  }
  ofstream file(argv[6], ios::binary);
  file.write((char *)bg.data(), bg.size() * sizeof(V));
  return 0;
}
