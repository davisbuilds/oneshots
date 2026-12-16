set -euo pipefail
cd "$(dirname "$0")/.."
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=4
mkdir -p output
work=$(mktemp -d "$PWD/output/build.XXXXXXXX")
export FILM_BIN="$work/bin"
mkdir "$FILM_BIN"
cp -R src/. "$work/"
cd "$work"
echo "Rendering in $work"
bash rig.sh
python music/one.py
python flight/score.py
bash nursery/render.sh
bash render-horizon.sh
bash cosmos_web/render.sh
python cosmos_web/handles.py
bash encounter/bake.sh
bash encounter/volumes.sh
python encounter/ground.py
bash encounter/render.sh
bash flight/space.sh
python flight/latticecut.py
mkdir -p renders/Watch-native01
g++ -std=c++17 -ffast-math -fopenmp -march=native -O3 clockwork/native.cpp -l:libembree4.so.4 -o clockwork/return
clockwork/return 1920 6 renders/Watch-native01 $(seq 1920 2087)
python return.py
python flight/block.py > flight/block.log
bash flight/compile.sh
for start in $(seq 0 12 431); do
    flight/trace 1920 4 flight/stage $(seq "$start" "$((start+11))")
    python flight/optical.py "$start"
done
python flight/conform.py {0..15}
python flight/conform.py film
python flight/verify.py
for file in renders/{Universe-v04,Loose-Tick}.mp4 flight/sound/Flight.wav; do
    cp "$file" "../${file##*/}.part"
    mv "../${file##*/}.part" "../${file##*/}"
done
