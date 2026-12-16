set -eu

g++ -std=c++17 -ffast-math -fopenmp -march=native -O3 flight/trace.cpp -l:libembree4.so.4 -o flight/trace
