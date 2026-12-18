"""In-camera effects for Flight. Coordinates in gate widths, top left 0,0."""

import sys

import cv2, numpy as np, math
from math import exp, sqrt, sin, cos, pi
from pathlib import Path

D = Path(__file__).resolve().parent
R = D.parent / "renders"
cv2.setNumThreads(1)


def ramp(x):
    x = np.clip(x, 0.0, 1.0)
    return x * x * (3 - 2 * x)


def e(a, b, t):
    u = max(0.0, min(1.0, (t - a) / (b - a)))
    return u * u * (3.0 - 2.0 * u)


def slope(x, pts):
    return np.interp(x, *zip(*pts))


def jpeg(save, a, q=98):
    path = Path(save)
    tmp = path.with_suffix(".part.jpg")
    assert cv2.imwrite(
        str(tmp), a, [1, q, cv2.IMWRITE_JPEG_SAMPLING_FACTOR, cv2.IMWRITE_JPEG_SAMPLING_FACTOR_444]
    )
    tmp.replace(path)


def img(p):
    a = cv2.imread(str(p))
    if a is None:
        raise ValueError(p)
    return a


def blur(a, s):
    h, w = a.shape[:2]
    fac = max(1, int(s / 3.8))
    if fac > 1:
        b = cv2.resize(a, (w // fac, h // fac), interpolation=cv2.INTER_AREA)
        return cv2.resize(
            cv2.GaussianBlur(b, (0, 0), s / fac), (w, h), interpolation=cv2.INTER_CUBIC
        )
    return cv2.GaussianBlur(a, (0, 0), max(0.01, s))


def flame(im, pts, f, size=1.0, power=1.0, tail=1.0, brilliance=1.0, turn=0.0, fling=1.0, seed=286):

    if power < 0.002:
        return im
    h, w = im.shape[:2]
    sc = w / 1920
    pts = np.asarray(pts) * w
    x, y = pts[0]
    r = sc * size
    q = int(200 * r + 3)
    x0 = max(0, int(min(pts[:, 0].min() - 56 * r, x - q)))
    x1 = min(w, int(max(pts[:, 0].max() + 65 * r, x + q)))
    y0 = max(0, int(min(pts[:, 1].min() - 56 * r, y - q)))
    y1 = min(h, int(max(pts[:, 1].max() + 65 * r, y + q)))
    if y1 <= y0 or x1 <= x0:
        return im
    x -= x0
    y -= y0
    pts = pts - [x0, y0]
    a = im[y0:y1, x0:x1].astype("f") / 255.0
    H, W = a.shape[:2]
    dx = (np.arange(W, dtype="f")[None, :] - x) / np.float32(r)
    dy = (np.arange(H, dtype="f")[:, None] - y) / np.float32(r)
    rad2 = dx**2 + dy**2
    rad = np.sqrt(rad2)
    dtheta = turn + 0.19 * math.sin(f * 0.118)
    u = dx * cos(dtheta) + dy * sin(dtheta)
    v = dy * cos(dtheta) - dx * sin(dtheta)

    spikes = np.exp(-np.abs(u) / 2.4) / (1 + 0.00092 * v * v) + np.exp(-np.abs(v) / 1.55) / (
        1 + 0.00043 * u * u
    )
    spikes += (
        0.26 * (np.exp(-np.abs(u - v) * 0.66) + np.exp(-np.abs(u + v) * 0.71)) / (1 + 0.0027 * rad2)
    )
    va = 1.0 + 0.12 * sin(0.778 * f) + 0.064 * sin(1.53 * f)
    edge = 0.145 * np.exp(-(((rad - 14.4 * va) / 2.4) ** 2))
    body = 1 / (1 + rad2 * 0.021)
    dust = np.zeros((H, W), np.float32)
    jet = dust.copy()

    if len(pts) > 1 and tail > 0.0001:
        for k in range(len(pts) - 1, 0, -1):
            s = 1 - k / len(pts)
            cv2.line(
                jet,
                tuple((pts[k] * 16 + 0.5).astype(int)),
                tuple((pts[k - 1] * 16 + 0.5).astype(int)),
                float(s**1.96),
                max(1, round((1 + s * 4.6) * r)),
                16,
                4,
            )
        rnd = np.random.default_rng(seed)
        count = 128
        ran = rnd.uniform(0, 1, (count, 5))
        ts = (ran[:, 0] + f / 15) % 1
        ages = ts * ts
        xy = np.stack([np.interp(ages, np.linspace(0, 1, len(pts)), c) for c in pts.T], 1)
        xy += (ran[:, 1:3] - 0.5) * r * (3 + 78 * ages[:, None]) * fling
        for (X, Y), p, g, j in zip(xy, ages, ran[:, 3], ran[:, 4]):
            if X < 0 or X >= W or Y < 0 or Y >= H:
                continue
            cv2.circle(
                dust,
                (int(16 * X), int(16 * Y)),
                int(16 * (0.36 + r * 1.65 * j**2)),
                float((1 - p) ** 1.42 * (0.24 + 0.9 * g)),
                -1,
                16,
                4,
            )
        dust = blur(dust, 0.5 * r)
    main = va * brilliance * (np.exp(-rad2 / 57) * 2.96 + spikes * 0.885 + edge)
    ribbon = tail * (2 * blur(jet, 2.4 * sc) + 0.97 * blur(jet, 8.0 * sc) + dust * 3.9)
    gold = (
        (body * 2.29 + np.exp(-rad2 / 1982) * 0.48 + 0.075 * np.exp(-rad2 / 10000))
        * va
        * brilliance
    )
    gold += 0.83 * ribbon + 1.51 * blur(ribbon, 11.0 * sc)
    white = np.array([0.78, 0.973, 1.24], dtype="f")
    amber = np.array([0.028, 0.462, 1.436], dtype="f")
    P = (main + 0.32 * ribbon)[:, :, None] * white + gold[:, :, None] * amber

    k = np.exp(-rad2 / 8224) * min(1.0, power) * 0.53
    A = a * (1 - k[:, :, None])
    B = 1 - (1 - A) * np.exp(-P * np.float32(power))
    im[y0:y1, x0:x1] = (B * 255 + 0.5).clip(0, 255).astype("uint8")
    return im
