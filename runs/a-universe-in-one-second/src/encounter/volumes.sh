#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
exec 8>renders/spirals.lock
flock -n 8 || exit 2
bash encounter/compile.sh
OPENBLAS_NUM_THREADS=1 python encounter/plates.py
