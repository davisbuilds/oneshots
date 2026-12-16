#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
g++ -ffast-math -std=c++17 -march=native -O3 cosmos_web/light.cpp -o "$FILM_BIN/web1"
