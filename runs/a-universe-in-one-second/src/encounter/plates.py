"""Time samples of 3D gas and luminous arms for the encounter."""

from trajectory import *
from pathlib import Path
from multiprocessing import Pool
import os, subprocess as sp, time, hashlib

base = Path(__file__).resolve().parent.parent
here = base / "encounter"
bank = base / "renders" / "Spirals-v01"
srcs = [here / f for f in ["trajectory.py", "plates.py", "integrate.cpp"]] + [
    base / "cosmos_v2" / "spiral.cpp"
]


def protect(out, files):
    out.mkdir(parents=True, exist_ok=True)
    key = hashlib.sha256(b"".join(f.read_bytes() for f in files)).hexdigest()
    p = out / "version.txt"
    if p.exists():
        assert p.read_text().strip() == key, "Changed settings, increment output version"
    p.write_text(key + "\n")


cores = np.loadtxt(base / "renders/Tracers-v01/cores.csv", skiprows=1, delimiter=",")[:, 1:4]


def view(i, sat):
    x, y, k, inc, angle, phi = lens(i)
    if sat:
        u = ease((i - 1340) / 220)
        v = cores[i - 1271]
        return (
            x + k * v[0],
            y - k * v[1] / 0.41875,
            k * 0.61,
            0.294 - 0.174 * u,
            -0.221 - 0.295 * u,
            0.94 + 0.617 * u,
        )

    return x, y + 0.11 * (1 - 0.418 / 0.41875) * (1 - ease((i - 1271) / 49)), k, inc, angle, phi


def run(w, h, path, inc, rot, s, x, y, phi, sat, stars):
    sp.run(
        list(
            map(
                str,
                [
                    os.path.join(os.environ["FILM_BIN"], "disks"),
                    w,
                    h,
                    path,
                    inc,
                    rot,
                    s,
                    x,
                    y,
                    phi,
                    42,
                    6,
                    sat,
                    stars,
                ],
            )
        ),
        check=True,
        env=dict(os.environ, OMP_NUM_THREADS="1"),
    )


def samples(sat):
    return [*range(1343, 1556, 11), 1559, 1584] if sat else [1271, *range(1287, 1579, 9), 1584]


def params(i, sat):
    x, y, k, inc, theta, phi = view(i, sat)
    r = round(1920 * k * 1.08 + 40)
    w = math.ceil(r * 2.32 / 4) * 4
    h = math.ceil(r * 2 * (1.155 * math.sin(inc) + 0.14) / 4) * 4
    p = bank / f"{sat}-{i}.rgb"
    return p, w, h, r, inc, phi


def bake(arg):
    i, sat = arg
    p, w, h, r, inc, phi = params(i, sat)
    if p.is_file() and p.stat().st_size == w * h * 12:
        return
    q = p.with_suffix(".tmp")
    start = time.perf_counter()
    run(w, h, q, inc, 0, r / w, 0.5, 0.5, phi, sat, 0)
    assert q.stat().st_size == w * h * 12
    q.replace(p)
    print(sat, i, w, h, round(time.perf_counter() - start, 2), flush=True)


if __name__ == "__main__":
    protect(bank, srcs)
    order = [1416, 1440, 1464, 1392, 1488, 1374, 1272, 1310, 1350, 1512, 1560, 1583]

    def rank(k):
        i, s = k
        return (
            min((j, abs(i - a), s) for j, a in enumerate(order) if abs(i - a) <= 17)
            if any(abs(i - a) <= 17 for a in order)
            else (200, i, s)
        )

    with Pool(2) as pool:
        pool.map(bake, sorted([(i, s) for s in (0, 1) for i in samples(s)], key=rank), 1)
