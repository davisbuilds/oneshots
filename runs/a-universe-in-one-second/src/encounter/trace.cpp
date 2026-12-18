#include <algorithm>
#include <cmath>
#include <filesystem>
#include <fstream>
#include <iomanip>
#include <iostream>
#include <random>
#include <string>
#include <vector>
using namespace std;
struct V {
  double x = 0, y = 0, z = 0;
  V operator+(V b) const { return {x + b.x, y + b.y, z + b.z}; }
  V operator-(V b) const { return {x - b.x, y - b.y, z - b.z}; }
  V operator*(double t) const { return {x * t, y * t, z * t}; }
  double norm() const { return x * x + y * y + z * z; }
};
const double G2 = .53, eps2 = .139 * .139, dt = .0205 / 4;
V gravity(V d) {
  double q = d.norm() + eps2;
  return d * (-1. / (q * sqrt(q)));
}
struct State {
  V p, v;
};
void cores(State &a, double h) {
  a.v = a.v + gravity(a.p) * (.5 * h * (1. + G2));
  a.p = a.p + a.v * h;
  a.v = a.v + gravity(a.p) * (.5 * h * (1. + G2));
}

V force(V p, V sep, V origin) {
  return gravity(p) + gravity(p - sep) * G2 - origin;
}
int main(int argc, char **argv) {
  string dir = argv[1];
  int n = atoi(argv[2]);
  double theta = .009, tilt = .321, R = 1.098,
         v0 = sqrt((1 + G2) * (1 + 1.68) / R);
  State b = {{-cos(theta) * R, -sin(theta) * R, 0},
             {sin(theta) * sin(tilt) * v0, -cos(theta) * sin(tilt) * v0,
              -cos(tilt) * v0}};
  const int begin = 1271, last = 1584, peri = 1416;
  for (int j = 0; j < (peri - begin) * 4; j++)
    cores(b, -dt);
  vector<State> stars(n);
  mt19937 rng(611971);
  auto rand1 = [&]() { return (rng() + .5) / 4294967296.; };
  auto dev = [&]() { return (rand1() + rand1() + rand1() - 1.5) * 2.; };
  for (int j = 0; j < n; j++) {
    bool sat = j >= n / 2;
    double rad = (sat ? .61 : 1.) * (.34 + .76 * sqrt(rand1())),
           phi = 6.283185307179586 * rand1();
    double a = sat ? -.318 : .608, i = sat ? .211 : .414;
    V x = {cos(a), sin(a), 0}, y = {-sin(a) * sin(i), cos(a) * sin(i), cos(i)},
      z = {sin(a) * cos(i), -cos(a) * cos(i), sin(i)};
    V radial = x * cos(phi) + y * sin(phi), side = y * cos(phi) - x * sin(phi);
    V p = radial * rad + z * (dev() * .012);
    V v = side * (sqrt(sat ? G2 : 1.) * rad / pow(rad * rad + eps2, .75) *
                  (1 + .019 * dev())) +
          z * (.012 * dev());
    if (sat) {
      p = p + b.p;
      v = v + b.v;
    }
    stars[j] = {p, v};
  }
  ofstream log(dir + "/cores.csv");
  log << setprecision(16) << "frame,x,y,z,vx,vy,vz\n";
  vector<float> coords(n * 3);
  for (int i = begin; i <= last; i++) {
    log << i << "," << b.p.x << "," << b.p.y << "," << b.p.z << "," << b.v.x
        << "," << b.v.y << "," << b.v.z << "\n";
    if (i >= 1344) {
      for (int u = 0; u < n; u++) {
        V p = stars[u].p;
        coords[3 * u] = p.x;
        coords[3 * u + 1] = p.y;
        coords[3 * u + 2] = p.z;
      }
      string path = dir + "/" + to_string(i) + ".xyz";
      ofstream out(path + ".tmp", ios::binary);
      out.write((char *)coords.data(), coords.size() * 4);
      out.close();
      if (!out)
        return 2;
      filesystem::rename(path + ".tmp", path);
    }
    State track[5] = {b};
    for (int j = 1; j <= 4; j++) {
      cores(b, dt);
      track[j] = b;
    }
    V offset[5];
    for (int j = 0; j < 5; j++)
      offset[j] = gravity(track[j].p) * (-G2);
#pragma omp parallel for
    for (int k = 0; k < n; k++) {
      auto [p, v] = stars[k];
      V a = force(p, track[0].p, offset[0]);
      for (int j = 1; j <= 4; j++) {
        v = v + a * (.5 * dt);
        p = p + v * dt;
        a = force(p, track[j].p, offset[j]);
        v = v + a * (.5 * dt);
      }
      stars[k] = {p, v};
    }
    if (i % 24 == 0)
      cerr << i << endl;
  }
}
