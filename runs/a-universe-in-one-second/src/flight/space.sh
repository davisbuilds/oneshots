set -eu
cd "$(dirname "$0")/.."
for pair in saturn:ring glacier:ice; do
 g++ -march=native -std=c++17 -ffast-math -O3 -fopenmp -fPIC -shared flight/${pair%:*}.cpp -o flight/${pair#*:}.so
done
OPENBLAS_NUM_THREADS=1 python flight/planetpass.py
