#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
exec 9>renders/web.lock
flock -n 9 || exit 2
export OPENBLAS_NUM_THREADS=1
bash cosmos_web/compile.sh
bash cosmos_v2/compile.sh
python cosmos_web/recede.py "$@"
if [ "${1:-}" = '--only' ]; then exit 0; fi
ffmpeg -y -v error -framerate 24 -start_number 1584 -i renders/Web-v01/%04d.png -frames:v 336 -vf scale=out_color_matrix=bt709,format=yuv420p -c:v libx264 -x264-params colorprim=bt709:transfer=bt709:colormatrix=bt709 -threads 3 -crf 13 -movflags +faststart renders/Web-v01.tmp.mp4
ffmpeg -v error -xerror -i renders/Web-v01.tmp.mp4 -f null -
mv renders/Web-v01{.tmp,}.mp4
python inspect_motion.py renders/Web-v01.mp4
