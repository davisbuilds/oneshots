"""Recoverable native frames. Permit other jobs to fill the gas and terrain caches."""

from embrace import *
import fcntl

out = base / "renders/Encounter-v01"
sources = (
    srcs
    + [here / f for f in ["ground.py", "rise.cpp", "embrace.py", "shoot.py"]]
    + [
        base / f
        for f in [
            "cosmos_v2/dawn.py",
            "cosmos_v2/grade.py",
            "cosmos_web/drift.py",
            "cosmos_web/light.cpp",
            "cosmos_web/recede.py",
            "renders/Disc-v01/version.txt",
            "renders/Tracers-v01/version.txt",
        ]
    ]
)


def ready(i):
    if i <= 1314 and not (terrain / f"{i}.npy").exists():
        return False
    for s in (0, 1):
        if s and not 1343 <= i < 1583:
            continue
        ids = samples(s)
        j = max(0, min(len(ids) - 2, bisect_right(ids, i) - 1))
        for index in ids[j : j + 2]:
            if not params(index, s)[0].exists():
                return False
    return True


def shot(i):
    p = out / f"{i}.png"
    t = time.perf_counter()
    im = frame(i)
    assert im.dtype == np.uint8 and im.shape == (804, 1920, 3) and im.mean() > 2.0
    q = p.with_suffix(".tmp.png")
    assert cv2.imwrite(str(q), im, [16, 2])
    q.replace(p)
    print(i, round(time.perf_counter() - t, 2), round(im.mean(), 3), flush=True)


def pending(all_ids):
    for i in all_ids:
        p = out / f"{i}.png"
        if not p.exists() or cv2.imread(str(p)) is None:
            yield i


if __name__ == "__main__":
    lock = (base / "renders/encounter.lock").open("a")
    fcntl.flock(lock, fcntl.LOCK_EX | fcntl.LOCK_NB)
    protect(out, sources)
    thumb = [
        1272,
        1280,
        1296,
        1320,
        1344,
        1368,
        1381,
        1392,
        1416,
        1431,
        1440,
        1464,
        1488,
        1512,
        1536,
        1548,
        1560,
        1572,
        1583,
    ]
    items = list(pending(dict.fromkeys(thumb + list(range(1272, 1584)))))
    t0 = time.monotonic()
    with Pool(int(os.getenv("JOBS", "2"))) as pool:
        while items:
            take = [i for i in items if ready(i)][:14]
            if not take:
                if time.monotonic() - t0 > 360:
                    raise RuntimeError("Waiting on volume cache: " + str(items[:7]))
                time.sleep(4)
                continue
            pool.map(shot, take, 1)
            items = [i for i in items if i not in take]
            t0 = time.monotonic()
    print("Complete", flush=True)
