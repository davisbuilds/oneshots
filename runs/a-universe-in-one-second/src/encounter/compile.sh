#!/bin/bash
set -eu
cd "$(dirname "$0")"
g++ -std=c++17 -ffast-math -march=native -O3 -fopenmp integrate.cpp -o "$FILM_BIN/disks"
g++ -std=c++17 -ffast-math -march=native -O3 -fopenmp rise.cpp -o "$FILM_BIN/rise"
