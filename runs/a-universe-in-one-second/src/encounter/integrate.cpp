#define main original
#include "../cosmos_v2/spiral.cpp"
#undef main
int main(int argc, char **argv) {
  if (argc != 14)
    return 1;
  int w = atoi(argv[1]), h = atoi(argv[2]);
  int satellite = atoi(argv[12]);
  for (int i = 0; i < L * L * L; ++i)
    cube[i] = ran(i + satellite * 35993977u) * 2 - 1;
  Sky gl(w, h, atof(argv[4]), atof(argv[5]), atof(argv[6]), atof(argv[7]),
         atof(argv[8]), atof(argv[9]));
  if (atoi(argv[13]) == 0) {
    gl.render(atoi(argv[10]), atoi(argv[11]));
  } else {
    ifstream in(argv[3], ios::binary);
    in.read((char *)gl.img.data(), gl.N * sizeof(V));
    if (!in)
      return 3;
    in.close();
    gl.dustlanes();
    gl.stars(1800000);
  }
  ofstream out(argv[3], ios::binary);
  out.write((char *)gl.img.data(), gl.N * sizeof(V));
  return out ? 0 : 2;
}
