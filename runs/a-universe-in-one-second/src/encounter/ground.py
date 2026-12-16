import os
from plates import *
import tempfile

terrain = base / "renders/Rim-v02"


def tilt(i):
    f = i - 1271
    return 0.253 + 0.00001286 * f + 0.103 * ease(f / 58.0)


def ground(i):
    p = terrain / f"{i}.npy"
    if p.is_file():
        return
    t = time.perf_counter()
    with tempfile.TemporaryDirectory() as folder:
        fn = folder + "/rock"
        sp.run(
            [
                os.path.join(os.environ["FILM_BIN"], "rise"),
                "1920",
                "804",
                str(i - 1271),
                str(tilt(i)),
                ".78",
                fn,
            ],
            check=True,
            env=dict(os.environ, OMP_NUM_THREADS="1"),
        )
        a = np.fromfile(fn, dtype="f").reshape(804, 1920, 3)
        assert (a[:590, :, 0] < 0).all()
        a = a[590:]
        q = p.with_suffix(".temp.npy")
        np.save(q, a.astype("f2"))
        q.replace(p)
        print(i, int((a[:, :, 0] >= 0).sum()), round(time.perf_counter() - t, 2), flush=True)


if __name__ == "__main__":
    protect(terrain, [here / "ground.py", here / "rise.cpp", base / "cosmos_v2" / "spiral.cpp"])
    for j in dict.fromkeys([1271, 1285, 1295, 1303, 1310, 1314, *range(1272, 1314)]):
        ground(j)
