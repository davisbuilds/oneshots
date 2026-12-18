#!/bin/bash
set -e
cd "$(dirname "$0")"
g++ -std=c++17 -O3 -ffast-math -march=native -fopenmp fire.cpp -o "$FILM_BIN/fire"
