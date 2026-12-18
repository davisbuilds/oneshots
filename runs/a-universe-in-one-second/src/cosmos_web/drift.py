from pathlib import Path
import numpy as np, math, subprocess as sp, sys, os, tempfile
from functools import lru_cache

root = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(root / "cosmos_v2"))
from grade import blur, cv2


def grade(a):
    h, w = a.shape[:2]
    sc = w / 1920
    a *= 0.775
    a = blur(a, 0.416 * sc) * 0.90 + blur(a, 0.86 * sc) * 0.418
    br = np.minimum(a, 6.0)
    a = (
        a
        + blur(br, 2.4 * sc) * 0.33
        + blur(br, 8.5 * sc) * 0.23
        + blur(br, 29 * sc) * 0.198
        + blur(br, 74 * sc) * 0.179
    )
    hot = np.maximum(br - 2.0, 0.0)
    for u, v in [(0.8, 11), (15, 0.63)]:
        a += cv2.GaussianBlur(hot, (0, 0), u * sc, sigmaY=v * sc) * 0.11
    img = 1 - np.exp(-np.maximum(a, 0) * 0.62)
    return np.clip((img**0.72 * 266 - 4), 0, 255).astype("uint8")[:, :, ::-1]


def smooth(x):
    t = min(1.0, max(0.0, x))
    return t * t * (3.0 - 2.0 * t)


def cam(i):

    t = max(0, min(1.0, (i - 1584) / 336))
    z = 0.061 * (1.0 / 0.061) ** (
        (0.34 * t + 0.66 * smooth(t)) * (1 + 0.68 * math.sin(2.74 * t) * (1.0 - t))
    )
    theta = 0.34 * (1 - smooth(t)) - 0.115 * math.sin(math.pi * t)
    dx = 0.019 * math.sin(t * math.pi)
    dy = 0.027 * math.sin(t * 2 * math.pi)
    shift = 0.038 * (1 - smooth(t * 2.041))
    return (t, z, theta, dx, dy, shift)


def field(i, w):
    h = 804 if w == 1920 else round(w / 4.78) * 2
    with tempfile.TemporaryDirectory() as tmp:
        fn = tmp + "/sky.rgb"
        sp.run(
            [os.path.join(os.environ["FILM_BIN"], "web1"), str(w), str(h), *map(str, cam(i)), fn],
            check=True,
        )
        return np.fromfile(fn, dtype=np.float32).reshape(h, w, 3)


def primary(a, i):
    h, w = a.shape[:2]
    t, z, theta, dx, dy, shift = cam(i)
    with tempfile.TemporaryDirectory() as tmp:

        k = 0.0146 / z
        radius = max(3, int(1.16 * k * w))
        mult = 1 if i < 1620 else 2 if i < 1712 else 4 if i < 1780 else 6
        r = radius * mult
        x = w * (0.63 + shift)
        y = h * 0.375 + shift * 0.15 * w
        cx = int(x)
        cy = int(y)
        fn = tmp + "/body"
        sp.run(
            [
                os.path.join(os.environ["FILM_BIN"], "spiral2"),
                str(r * 2),
                str(r * 2),
                fn,
                "0.411",
                str(0.371 + theta),
                str(k * w * mult / (2 * r)),
                str(0.5 + (x - cx) * mult / (2 * r)),
                str(0.5 + (y - cy) * mult / (2 * r)),
                str(-0.59 - 0.09 * t),
                "21",
                "5",
            ],
            check=True,
            env=dict(os.environ, OMP_NUM_THREADS="1"),
        )
        b = np.fromfile(fn, dtype="f").reshape(r * 2, r * 2, 3)
        if mult > 1:
            b = cv2.resize(b, (radius * 2, radius * 2), interpolation=cv2.INTER_AREA)
        x1 = max(0, cx - radius)
        x2 = min(cx + radius, w)
        y1 = max(0, cy - radius)
        y2 = min(cy + radius, h)
        a[y1:y2, x1:x2] += b[
            y1 - cy + radius : y2 - cy + radius, x1 - cx + radius : x2 - cx + radius
        ] * (1.04 + 1.29 * smooth(t))
        return a


def frame(i, w):
    a = field(i, w)
    return grade(primary(a, i))
