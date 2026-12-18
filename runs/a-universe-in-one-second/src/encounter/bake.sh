#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
p=renders/Tracers-v01
mkdir -p "$p"
exec 8>renders/tracers.lock
flock -n 8 || exit 2
n=240000
key=$( ( sha256sum encounter/trace.cpp; echo "$n" )|sha256sum|cut -d' ' -f1)
if [ -f "$p/version.txt" ] && [ "$(cat "$p/version.txt")" != "$key" ]; then echo 'Use a new version' >&2; exit 2; fi
echo "$key" > "$p/version.txt"
if [ -f "$p/complete" ] && [ $(find "$p" -name '*.xyz' -size 2880000c | wc -l) = 241 ]; then exit 0; fi
g++ -O3 -march=native -std=c++17 -fopenmp -ffast-math encounter/trace.cpp -o "$FILM_BIN/tides"
OMP_NUM_THREADS=2 "$FILM_BIN/tides" "$p" "$n"
touch "$p/complete"
