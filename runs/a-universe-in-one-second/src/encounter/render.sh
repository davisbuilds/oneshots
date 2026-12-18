#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
export OPENBLAS_NUM_THREADS=1
python encounter/shoot.py
p=renders/Encounter-v01
ffmpeg -nostdin -y -v error -framerate 24 -start_number 1272 -i "$p/%04d.png" -frames:v 312 -vf scale=out_color_matrix=bt709,format=yuv420p -c:v libx264 -x264-params colorprim=bt709:transfer=bt709:colormatrix=bt709 -threads 3 -crf 13 -movflags +faststart "$p.tmp.mp4"
ffmpeg -v error -xerror -i "$p.tmp.mp4" -f null -
mv "$p.tmp.mp4" "$p.mp4"
python inspect_motion.py "$p.mp4"
