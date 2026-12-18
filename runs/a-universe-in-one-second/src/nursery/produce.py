from pathlib import Path
from time import monotonic as clock
from multiprocessing import Pool
import os, sys, hashlib

os.environ["OPENBLAS_NUM_THREADS"] = "1"

import cv2
import numpy as np

cv2.setNumThreads(1)
root = Path(__file__).resolve().parent
name = sys.argv[1]
width = int(sys.argv[2])
workers = int(sys.argv[3])
folder = root.parent / "renders" / name
folder.mkdir(parents=True, exist_ok=True)
if name.startswith("Lattice"):
    from lattice import trace

    files = ["lattice.py"]

    def render(i):
        return trace(i, width, 1)

    order = [0, 54, 103, 128, 180, 222, 248, 265, 275, 281, 288, 296, 301, 306, 311] + list(
        range(312)
    )
else:
    from nebula import render_frame

    files = ["nebula.py", "fire.cpp", "../cosmos_v2/spiral.cpp", "../cosmos_v2/grade.py"]

    def render(i):
        return render_frame(i, width)

    order = [-16, -4, 0, 10, 24, 51, 74, 110, 146, 166, 191, 210, 226, 239] + list(range(-24, 240))
if len(sys.argv) > 4:
    order = list(map(int, sys.argv[4:]))
mark = hashlib.sha256(
    b"".join((root / n).read_bytes() for n in files) + str(width).encode()
).hexdigest()
if (folder / "hash").exists():
    assert (folder / "hash").read_text() == mark
(folder / "hash").write_text(mark)


def run(i):
    path = folder / f"{i:04}.png"
    h = 804 if width == 1920 else round(width / 4.78) * 2
    if path.exists():
        pre = cv2.imread(str(path))
        if pre is not None and pre.shape == (h, width, 3):
            return
    st = clock()
    a = render(i)
    assert a.shape == (h, width, 3) and a.dtype == np.uint8
    tmp = path.with_suffix(".part.png")
    assert cv2.imwrite(str(tmp), a, [cv2.IMWRITE_PNG_COMPRESSION, 2])
    tmp.replace(path)
    print(i, round(clock() - st, 2), flush=True)


if __name__ == "__main__":
    with Pool(workers) as p:
        for result in p.imap(run, list(dict.fromkeys(order))):
            pass
