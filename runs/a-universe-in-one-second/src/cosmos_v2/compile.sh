#!/bin/bash
set -eu
cd "$(dirname "$0")"
for name in spiral basalt; do
 g++ -std=c++17 -O3 -fopenmp -march=native -ffast-math "$name.cpp" -o "$FILM_BIN/${name}2"
done
