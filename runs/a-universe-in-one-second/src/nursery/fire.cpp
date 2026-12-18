#define main oldSpiral
#include "../cosmos_v2/spiral.cpp"
#undef main
struct Sample {
  V rgb;
  float tau;
};
inline float octave(float x, float y, float z, int n, float decay = .65f) {
  return fract(x, y, z, n, decay);
}
Sample nebula(float x, float y, float z, int k) {
  float depth = k + z;
  float large =
      octave(2.2f * x - .033f * depth, 2.95f * y, depth * .24f + 20, 4);
  float warpy =
      .082f * large + .029f * val(x * 7.1f, y * 6.4f, 17 + .19f * depth);
  float warpx = .047f * val(3.17f * x + 12, 5.4f * y, 17 + .21f * depth);
  float u = x + warpx + .01f * depth, v = y + warpy + .026f * depth;
  float a = octave(5.8f * u, 8.4f * v, 8.47f + depth * .21f, 6, .64f);
  float b = octave(17.3f * x + 1.8f * warpx, 14.f * y + 3.2f * warpy,
                   13.7f + depth * .53f, 6, .68f);
  float f =
      octave(55 * x + 3 * a, 61 * y + 2.7f * b, 9.7f + depth * .4f, 5, .68f);
  float scallop = octave(x * 89 + 3.1f * warpx, y * 118 + 1.83f * a,
                         2.11f + depth * .19f, 4, .68f);
  float tn = a * .85f + b * .73f + f * .37f + .21f * scallop;
  float d = .1f * large + .051f * a + .012f * b + .005f * f;
  float density = expf(clamp(1.08f * large + 1.31f * tn - .34f, -4.f, 3.1f));

  float rad = sqrtf(sq(x + .064f) + sq((y + .193f) * .927f));
  float rim = rad - .336f - .015f * (k - 4) - d * .50f;
  float cloud1 =
      (.28f + expf(-sq((rim + .047f) / .16f))) * smooth(.36f, .026f, rim);
  float fire = expf(-sq(rim / .029f)) +
               .56f * expf(-sq((rim - .034f + .01f * b) / .013f));
  float flare = expf(-sq((rim + .012f) / .086f));
  float core = sq(x - .087f) + sq((y + .064f) * 1.22f);
  float blue = expf(-core * 33);
  float dark = expf(
      -sq((y - .085f + .215f * x + .145f * sinf(7 * x + 1.01f) + d) / .102f));
  float barrier =
      smooth(-.016f, .082f,
             y + .232f * x - .117f + .112f * cosf(x * 7.21f + .37f) + d);
  float fold =
      smooth(-.042f, .052f, x + .335f + .10f * sinf(y * 9.f + .55f) - d);
  float tusk =
      expf(-sq((y + .028f + .342f * x - .045f * sinf(x * 16.f) + .67f * d) /
               (.009f + .062f * smooth(-.052f, -.27f, x)))) *
      smooth(.021f, -.115f, x);
  float slit = smooth(-.081f, .041f, x - .36f + .088f * cosf(y * 12.2f) - d);
  float absorb =
      (.41f * dark + .85f * barrier + 1.09f * (1 - fold) + tusk + slit);
  float glow = .36f * expf(tn * .56f);
  V scarlet = {1.24f, .047f, .011f}, hot = {1.99f, .814f, .288f},
    teal = {.093f, .41f, 1.31f};
  V C;
  float alpha = 0;
  if (k >= 5) {

    C = (scarlet * (.28f * cloud1 + .14f * flare) + V{.44, .091, .086} * .13f) *
        density;
    C += teal * (blue * (.86f + .38f * tn) + .025f * density);
    C += V{.45, .68, 1.16} * (blue * density * .17f);
    alpha = .13f * density * absorb;
  } else if (k >= 3) {
    float shell = expf(-sq((rim - .004f) / .104f));
    C = scarlet * ((.61f * shell + cloud1 * .34f + .078f) * density);
    C += hot * (fire * 1.71f * glow * (.54f + .43f * density));
    C += teal * (.066f * density * blue);
    alpha = absorb * density * (.4f + .87f * expf(-sq((rim - .077f) / .058f)));
  } else {

    float ridge = expf(-sq((absorb - .53f) / .24f));
    float hair = expf(-sq((absorb - .41f + .035f * f) / .086f));
    float cavity = smooth(.49f, .06f, absorb);
    float w = .029f * expf((tn + .6f * b) * 1.20f);
    C = scarlet *
        ((ridge * w * 1.49f + hair * .44f * glow) * (.28f + cloud1) + w * .17f);
    C += hot * (.21f * hair * glow * (.44f + .54f * a));
    C += V{.032, .047, .091} * (.11f * density * absorb);
    alpha = (1.99f * absorb + .055f) * density;
    if (k == 0) {
      alpha *= .63f;
      C = C * .56f;
    }
  }

  float cascade = .53f * d + .008f * b + .0028f * scallop;
  float arc = y + .315f * x + .068f * cosf(9.6f * x + .11f) - .07f + cascade;
  float aa = sq((arc - .009f * f) / .086f);
  float thread = expf(-sq(arc / .011f)) +
                 .38f * expf(-sq((arc + .025f + .008f * b) / .008f)) +
                 .18f * expf(-sq((arc + .041f - .025f * a) / .004f));
  if (k < 3) {
    float bend = x + .14f + .094f * sinf(y * 12 + 1.51f) + cascade * .68f;
    float plume = expf(-sq((bend + .023f * scallop) / .081f));
    float beams = expf(
        -sq((y + .114f - .34f * x - .068f * cosf(7 * x) + d * .51f) / .12f));
    float val0 = expf(-sq((arc + .037f - .016f * f) / .028f));
    C = C * .55f;
    C += V{.056f, .24f, .541f} *
         (.186f * beams * density +
          blue * glow * (.19f + expf(-sq((absorb - .53f) / .24f))));
    C += hot * ((.20f * thread + .021f * val0) * density *
                smooth(.73f, .04f, absorb));
    C += hot * (.094f * density * plume *
                expf(-sq((bend - .029f * scallop) / .021f)));
    alpha *= (.29f + 1.14f * expf(-aa * .61f) + 1.6f * plume + val0);
    alpha *= 1.f - .64f * blue;
    if (k == 0) {
      float profile = .179f + .129f * x + .043f * sinf(x * 9.34f - 1.22f) +
                      .059f * large + .029f * a + .008f * b + .003f * f +
                      .0017f * scallop;
      float branch = x + .232f + .299f * y - .044f * large + .012f * a +
                     .008f * b + .0019f * f + .0025f * scallop +
                     .017f * sinf(34.f * y + 2 * large);
      float branch2 = x + .048f + .45f * y - .014f * b + .006f * f + .02f * a;
      float spine =
          1.44f * sq(branch / (.035f + .089f * smooth(-.056f, .175f, y))) +
          sq((y - .125f) / .207f) - 1;
      float spur = sq((branch2 - .025f * sinf(y * 31.f)) /
                      (.032f + .055f * smooth(.02f, .25f, y))) +
                   sq((y - .196f) / .149f) - 1;
      float tongue = max(y - profile, -.048f * min(spur, spine));
      float edge = expf(-sq((tongue + .0045f) / .0065f));
      float plume = smooth(-.016f, .062f, tongue);
      C = C * (.79f - .66f * plume) +
          hot * (edge * .59f * glow * (.27f + density * .52f));
      C += scarlet * (.29f * expf(-sq((tongue + .011f) / .031f)) * density);
      C += V{.042, .075, .18} * (plume * .32f * density);
      alpha += 4.14f * plume * (.72f + .43f * density);
    }
  } else {
    C += V{.093, .51, 1.4} *
         (2.f * blue * glow * expf(-sq((rim - .03f) / .31f)));
    if (k == 3 || k == 4)
      C += hot * (.37f * thread * glow * density);
    C = C * (1.f - .67f * blue);
    C += V{1.68f, .21f, .035f} * (.43f * expf(-sq((rim + .019f * a) / .038f)) *
                                  (.81f + .23f * large) * density);
  }
  return {C, alpha};
}
void make(const char *path, int w, int h, int k, int n) {
  vector<Sample> img(w * h);
#pragma omp parallel for schedule(dynamic, 5)
  for (int j = 0; j < h; j++)
    for (int i = 0; i < w; i++) {
      float x = (i + .5f - w * .5f) / w * 1.42f,
            y = (j + .5f - h * .5f) / w * 1.42f;
      float trans = 1;
      V lum;
      for (int l = 0; l < n; l++) {
        float z = (l + .5f) / n;
        auto sample = nebula(x, y, z, k);
        float ext = expf(-sample.tau / n);
        lum += sample.rgb * (trans * (1 + ext) * .5f / n);
        trans *= ext;
      }
      img[i + w * j] = {lum, trans};
    }
  ofstream file(path, ios::binary);
  file.write((char *)img.data(), img.size() * sizeof(Sample));
}
int main(int argc, char **argv) {
  for (int i = 0; i < L * L * L; ++i)
    cube[i] = ran(i) * 2 - 1;
  make(argv[1], atoi(argv[2]), atoi(argv[3]), atoi(argv[4]), atoi(argv[5]));
  return 0;
}
