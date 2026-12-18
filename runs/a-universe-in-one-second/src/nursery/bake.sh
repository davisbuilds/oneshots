#!/bin/bash
set -e
cd "$(dirname "$0")"
w=$1
n=$2
export OMP_NUM_THREADS=3
mkdir -p ../renders/nebula-$w-$n
for k in {0..7}; do
 p="../renders/nebula-$w-$n/$k.bin"
 if [[ ! -s "$p" || fire.cpp -nt "$p" ]]; then
 "$FILM_BIN/fire" "$p.tmp" "$w" "$((w*3/5))" "$k" "$n"
 mv "$p.tmp" "$p"
 echo "$k"
 fi
done
