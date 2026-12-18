"""Sample the original spiral volume at fixed physical scale, independent of its projected size."""

from drift import cam, field, grade, root, np, math, cv2, sys, os, sp, lru_cache
from pathlib import Path
import hashlib
import time
from multiprocessing import Pool

here = Path(__file__).resolve().parent
bank = root / "renders" / "Disc-v01"
N = 1080
s = 0.43
count = 21


def protect(folder, src):
    folder.mkdir(parents=True, exist_ok=True)
    key = hashlib.sha256(b"".join(p.read_bytes() for p in src)).hexdigest()
    path = folder / "version.txt"
    if path.is_file() and path.read_text().strip() != key:
        raise ValueError("Changed settings, increment version")
    path.write_text(key + "\n")


def volume(j):
    p = bank / f"{j:02}.rgb"
    if p.exists() and p.stat().st_size == 12 * N * N:
        return
    print("Integrating spiral", j, flush=True)
    q = p.with_suffix(".tmp")

    sp.run(
        [
            os.path.join(os.environ["FILM_BIN"], "spiral2"),
            str(N),
            str(N),
            str(q),
            ".411",
            "0",
            str(s),
            "0.5",
            "0.5",
            str(-0.59 - 0.09 * j / count),
            "42",
            "6",
        ],
        check=True,
        env=dict(os.environ, OMP_NUM_THREADS="1"),
    )
    assert q.stat().st_size == 12 * N * N
    q.replace(p)


@lru_cache(maxsize=3)
def pyramid(j):
    p = bank / f"{j:02}.rgb"
    a = np.fromfile(p, dtype="f").reshape(N, N, 3)
    out = [a]
    for k in range(6):

        w = round(N * 2 ** (-k - 1))
        out.append(cv2.resize(a, (w, w), interpolation=cv2.INTER_AREA))
    return out


def add(a, i):
    h, w = a.shape[:2]
    t, z, theta, dx, dy, shift = cam(i)
    x = w * (0.63 + shift)
    y = h * 0.375 + shift * 0.15 * w
    r = w * 0.0146 / z
    x0 = max(0, int(x - 1.20 * r - 2))
    x1 = min(w, int(x + 1.20 * r + 3))
    y0 = max(0, int(y - 1.20 * r - 2))
    y1 = min(h, int(y + 1.20 * r + 3))
    j = min(count - 1, int(t * count))
    jt = t * count - j

    lev = np.clip(math.log2(N * s / r) - 0.44, 0, 5.999)
    k = int(lev)
    for m, mw in [(k, 1.0 + k - lev), (k + 1, lev - k)]:
        b = pyramid(j)[m]
        l = b.shape[0]
        q = cv2.addWeighted(b, 1.0 - jt, pyramid(j + 1)[m], jt, 0)
        mat = cv2.getRotationMatrix2D(
            ((l - 1) * 0.5, (l - 1) * 0.5), math.degrees(0.371 + theta), r / (s * l)
        )
        mat[0, 2] += x - x0 - l * 0.5
        mat[1, 2] += y - y0 - l * 0.5
        a[y0:y1, x0:x1] += cv2.warpAffine(q, mat, (x1 - x0, y1 - y0), flags=cv2.INTER_LINEAR) * (
            mw * (1.04 + 1.29 * (t * t * (3 - 2 * t)))
        )
    return a


def frame(i, w=1920):
    return grade(add(field(i, w), i))


out = root / "renders" / "Web-v01"


def render(i):
    p = out / (str(i) + ".png")
    if p.is_file():
        a = cv2.imread(str(p))
        if a is not None and a.shape == (804, 1920, 3):
            return
    before = time.perf_counter()
    im = frame(i)
    assert im.shape == (804, 1920, 3)
    q = p.with_suffix(".tmp.png")
    assert cv2.imwrite(str(q), im, [16, 2])
    q.replace(p)
    print(i, round(time.perf_counter() - before, 2), flush=True)


if __name__ == "__main__":
    disk = [here / "recede.py", root / "cosmos_v2" / "spiral.cpp"]
    protect(bank, disk)
    protect(out, disk + [here / "drift.py", here / "light.cpp", root / "cosmos_v2" / "grade.py"])
    with Pool(3) as pool:
        pool.map(volume, [0, 1, count - 1, count] + list(range(2, count - 1)), 1)
        sel = [
            1584,
            1619,
            1620,
            1621,
            1670,
            1711,
            1712,
            1713,
            1779,
            1780,
            1781,
            1820,
            1860,
            1918,
            1919,
        ]
        if "--only" in sys.argv:
            pool.map(render, sel, 1)
        else:
            pool.map(render, sel, 1)
            pool.map(render, range(1584, 1920), 1)
