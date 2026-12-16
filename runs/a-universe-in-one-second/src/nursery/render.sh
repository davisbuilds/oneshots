#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")/.."
export OPENBLAS_NUM_THREADS=1
exec 9>renders/fire.lock
flock -n 9 || exit 0
bash nursery/compile.sh
bash nursery/bake.sh 2920 5
python nursery/produce.py Nursery-v01 1920 2
