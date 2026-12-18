"""The horizon. Run compile.sh first."""

from grade import *
import os, math, subprocess as sp, tempfile
from pathlib import Path
from math import atan, tan

root = Path(__file__).resolve().parent
os.environ["OMP_NUM_THREADS"] = "4"


def ease(x):
    x = np.clip(x, 0, 1)
    return x * x * (3 - 2 * x)


def starlight(w, h, tilt):
    rng = np.random.default_rng(1654)
    sc = w / 1440
    k = 25400
    x, y = rng.uniform([-0.04, -0.14], [1.04, 2.04], (k, 2)).T
    x, y = (x - 0.5) / 0.78, (y - 0.5) * 0.418 / 0.78
    u = tilt - 0.253
    z = np.cos(u) - y * np.sin(u)
    x = w * (0.5 + 0.78 * x / z)
    y = h * 0.5 + w * 0.78 * (y * np.cos(u) + np.sin(u)) / z
    stars = np.zeros((h, w, 3), np.float32)
    color = rng.choice(
        [[1, 0.82, 0.53], [0.31, 0.637, 1.63], [0.66, 0.742, 1.0], [0.87, 0.92, 1.0]], size=k
    )
    E = 0.032 * rng.pareto(1.034, k).clip(0.06, 1350)[:, None] * sc**1.65
    keep = (x >= 0) & (x < w - 1) & (y >= 0) & (y < h - 1)
    x, y = x[keep], y[keep]
    uu = x.astype(int)
    vv = y.astype(int)
    for i, dx in [(0, 1 - x + uu), (1, x - uu)]:
        for j, dy in [(0, 1 - y + vv), (1, y - vv)]:
            np.add.at(
                stars, (vv + j, uu + i), ((color * E)[keep] * (dx * dy)[:, None]).astype("float32")
            )
    brights = np.maximum(blur(stars, 0.69 * sc) - 1.08, 0)
    stars = blur(stars, 0.39 * sc) + blur(stars, 1.12 * sc) * 0.5
    stars += blur(brights, 4.2 * sc) * 1.21
    for sx, sy in [(9.6, 0.59), (0.55, 7.7)]:
        stars += cv2.GaussianBlur(brights, (0, 0), sx * sc, sigmaY=sy * sc) * 0.19
    return stars


def moon(a, w, h, tilt):
    t = tilt - 0.253
    R = w * 0.0112
    u = (0.656 - 0.5) / 0.78
    v = (0.84 - 0.5) * 0.418 / 0.78
    z = np.cos(t) - v * np.sin(t)
    x = w * (0.5 + 0.78 * u / z)
    y = h * 0.5 + w * 0.78 * (v * np.cos(t) + np.sin(t)) / z
    if y > h + R * 2 or y < -2 * R:
        return
    yy, xx = np.ogrid[:h, :w]
    dx = (xx - x) / R
    dy = (yy - y) / R
    r = np.hypot(dx, dy)
    mu = np.sqrt(np.maximum(0, 1 - r * r))
    dp = -0.096 * dx - 0.341 * dy - 0.935 * mu
    disk = ease(0.5 + R * (1 - r))
    bright = (np.maximum(dp, 0) ** 0.67) * 11.9
    line = np.exp(-np.abs(r - 1) * R * 1.71) * np.maximum(0, -dy - 0.29 * dx) ** 2 * 2.89
    mcol = np.array([1.0, 0.542, 0.168], dtype="f")
    a *= 1 - disk[:, :, None]
    a += (bright * disk + line)[:, :, None] * mcol
    a += 0.39 * blur((bright * disk + line).astype("f"), 3 * w / 1440)[:, :, None] * mcol
    return a


def frame(i, w, quality, save=None):
    h = round(w / 2.39 / 2) * 2
    if w == 1920:
        h = 804
    t = i / 311
    rise = 0.12 * t + 0.88 * ease(t * 1.6)
    tilt = 0.253 - 0.453 * (1 - ease(t * 1.63)) - 0.004 * (1 - t)
    cam = 0.14 + 0.68 * rise + 0.18 * t
    u = tilt - 0.253
    v = (0.39 - 0.5) * 0.418 / 0.78
    v0 = 0.5 + 0.78 * (v * np.cos(u) + np.sin(u)) / (np.cos(u) - v * np.sin(u)) * w / h
    roll = 0.332 + u * 0.066
    z = 0.722 * (1 + 0.11 * u * u)

    def read(file):
        return np.fromfile(file, dtype="f").reshape(h, w, 3)

    def run(*args):
        sp.run(list(map(str, args)), check=True)

    with tempfile.TemporaryDirectory() as d:
        p = d + "/scene"
        run(
            os.path.join(os.environ["FILM_BIN"], "spiral2"),
            w,
            h,
            p,
            0.278 + 0.002 * t,
            roll,
            z,
            0.6261,
            v0,
            -0.25 + 0.004 * t,
            quality,
            6 if quality > 20 else 4,
        )
        a = read(p)
        a += starlight(w, h, tilt)
        moon(a, w, h, tilt)
        run(os.path.join(os.environ["FILM_BIN"], "basalt2"), w, h, cam, tilt, 0.78, p)
        peaks = read(p)
        alpha = (peaks[:, :, :1] >= 0).astype("f")

        al = blur(alpha[:, :, 0], 0.74)[:, :, None]
        surface = blur(np.maximum(peaks, 0), 0.74)
        a = a * (1 - al) + surface * 1.16
        b = finish(a, w)
        if save:
            cv2.imwrite(str(save), b[:, :, ::-1])
        return b[:, :, ::-1]


if __name__ == "__main__":
    frame(int(sys.argv[1]), int(sys.argv[2]), int(sys.argv[3]), sys.argv[4])
