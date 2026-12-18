#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p renders
export OPENBLAS_NUM_THREADS=1
exec 9>renders/Horizon-v02.lock
if ! flock -n 9; then echo 'Already rendering Horizon-v02'; exit 0; fi
echo $$ >renders/Horizon-v02.pid
bash cosmos_v2/compile.sh
python cosmos_v2/sequence.py 1920 42 Horizon-v02
python inspect_motion.py renders/Horizon-v02.mp4
