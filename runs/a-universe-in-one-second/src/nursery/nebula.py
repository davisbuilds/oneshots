from pathlib import Path
import os, sys, functools, math

root = Path(__file__).resolve().parent
sys.path.insert(0, str(root.parent / "cosmos_v2"))
from grade import *
from math import sin, cos, pi


def ease(x):
    x = np.clip(x, 0, 1)
    return x * x * (3.0 - 2.0 * x)


@functools.lru_cache(maxsize=2)
def get_gas(width, depth_samples):
    path = root.parent / "renders" / f"nebula-{width}-{depth_samples}"
    return [
        np.memmap(path / f"{k}.bin", "float32", "r", shape=(width * 3 // 5, width, 4))
        for k in range(8)
    ]


@functools.lru_cache(maxsize=1)
def stars():
    r = np.random.default_rng(1977)
    result = []
    for j in range(9):
        N = [800, 1120, 780, 1140, 1400, 1900, 3200, 5600, 11500][j]
        x, y = r.uniform([-0.68, -0.32], [0.68, 0.32], (N, 2)).T
        if j > 3:
            n = N // 4
            x[:n] = r.normal(0.108, 0.115, n)
            y[:n] = r.normal(-0.061, 0.063, n) - 0.27 * (x[:n] - 0.108)
        col = r.choice(
            [[1.02, 0.38, 0.22], [0.48, 0.79, 1.38], [0.34, 0.56, 1.42], [0.88, 0.835, 0.75]], N
        )
        E = np.minimum(14, r.pareto(1.16, N) * 0.132)
        if j < 4:
            E *= 0.60
        result.append((x, y, col, E, r.random(N)))
    return result


luminous = [
    (0.096, -0.067, 3.75, 1, 23, 2.27),
    (0.152, -0.041, 3.11, 43, 28, 1.36),
    (-0.056, -0.108, 3.09, 58, 35, 0.92),
    (0.284, -0.011, 2.85, 104, 30, 0.85),
    (0.018, -0.009, 3.10, 113, 35, 0.64),
    (0.206, -0.151, 3.13, 31, 22, 0.72),
    (0.134, 0.002, 4.08, 97, 20, 0.26),
    (-0.123, -0.019, 3.9, 142, 28, 0.46),
    (0.111, -0.081, 5.6, 42, 44, 0.27),
    (-0.03, -0.014, 2.30, 116, 29, 0.32),
]


def render_frame(i, w=960):
    h = round(w / 4.78) * 2 if w != 1920 else 804
    sc = w / 1440
    ow = 1200 if w <= 1000 else 2920
    gas = get_gas(ow, 3 if ow == 1200 else 5)
    phase = i / 240.0
    f = 0.196 * phase + 0.804 * ease(phase)
    boost = ease((phase + 0.13) / 0.32)
    drift = 0.26 * phase + 0.74 * ease(phase * 1.23)

    camx = 0.227 * drift - 0.061 * sin(phase * 4.0)
    camy = -0.104 * f + 0.104 * ease((i - 124) / 119)
    camz = 1.754 * drift
    roll = 0.235 * sin(f * 3.29) - 0.17 * phase
    b = cos(roll)
    s = sin(roll)
    x0 = 0.005 * f - 0.123 * ease((i - 127) / 111.0)
    y0 = -0.016 * boost + 0.058 * f - 0.182 * ease((i - 132) / 95.0)

    def project(x, y, d):
        k = d / (d - camz)
        u = (x - camx / d) * k
        v = (y - camy / d) * k
        return w * (b * u - s * v + x0 + 0.5), w * (s * u + b * v + y0) + 0.5 * h

    def layer(d):
        k = 1 - camz / d

        C = ow / 1.42 / w * k
        X = w * (0.5 + x0) - 0.5
        Y = h * 0.5 + w * y0 - 0.5
        return np.array(
            [
                [C * b, C * s, ow * (0.5 + camx / d / 1.42) - C * (b * X + s * Y) - 0.5],
                [-C * s, C * b, ow * (0.3 + camy / d / 1.42) - C * (b * Y - s * X) - 0.5],
            ]
        )

    a = np.zeros((h, w, 3), np.float32)

    for j in range(8, -1, -1):
        D = [2.17, 2.62, 3.02, 3.39, 3.92, 4.67, 5.4, 6.2, 8.10][j]
        if j < 8:
            tex = cv2.warpAffine(
                gas[j],
                layer(D),
                (w, h),
                flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP,
                borderMode=cv2.BORDER_REFLECT,
            )
            e = tex[:, :, 3:4]
            a *= e
            c = (
                tex[:, :, :3] * np.array([0.46, 0.44, 0.42], dtype="f")
                if j >= 5
                else tex[:, :, :3] * 0.67
            )
            a += c
        x, y, col, E, z = stars()[j]
        d = D + 0.21 * z
        x, y = project(x, y, d)
        k = (x >= 0) & (x < w - 1) & (y >= 0) & (y < h - 1)
        x = x[k]
        y = y[k]
        uu = x.astype("i")
        vv = y.astype("i")
        energy = (E[k] * sc**1.56 * ease((i + 27) / 84))[:, None] * col[k]
        for dx, wx in [(0, 1 - x + uu), (1, x - uu)]:
            for dy, wy in [(0, 1 - y + vv), (1, y - vv)]:
                np.add.at(a, (vv + dy, uu + dx), (wx * wy)[:, None] * energy)
        for sx, sy, sd, start, dur, radius in luminous:
            if not (
                sd >= D
                and (j == 8 or sd < [2.17, 2.62, 3.02, 3.39, 3.92, 4.67, 5.4, 6.2, 8.10][j + 1])
            ):
                continue
            t0 = (i - start) / dur
            if t0 < 0:
                continue
            X, Y = project(sx, sy, sd)
            rad = radius * sc * sd / (sd - camz) * 1.18 * (0.31 + 0.69 * ease(t0))
            g = ease(t0) * (1 + 1.76 * math.exp(-(((t0 - 0.74) / 0.16) ** 2)))
            cut = int(rad * 171 + 6)
            u0 = max(int(X - cut), 0)
            u1 = min(int(X + cut), w)
            v0 = max(int(Y - cut), 0)
            v1 = min(int(Y + cut), h)
            if u1 <= u0 or v1 <= v0:
                continue
            xx = ((np.arange(u0, u1, dtype="f") - X) / rad)[None, :]
            yy = ((np.arange(v0, v1, dtype="f") - Y) / rad)[:, None]
            r2 = xx**2 + yy**2

            sub = a[v0:v1, u0:u1]
            sub += (
                g
                * ((19 / (r2 * 0.122 + 1) + 0.29 * np.exp(-r2 / 7717)) / (1 + r2 / 9580))[
                    :, :, None
                ]
                * np.array([0.12, 0.54, 1.57], dtype="f")
                * (1 + sub * 0.93)
            )
            sub += (np.exp(-r2 * 0.35) * g * 41)[:, :, None] * np.array(
                [0.97, 0.96, 0.94], dtype="f"
            )
            spike = np.exp(-(yy**2) * 2.36) / (1 + xx**2 * 0.004) + np.exp(-(xx**2) * 3.8) / (
                1 + yy**2 * 0.02
            )
            sub += (spike * g * 1.95)[:, :, None] * np.array([0.38, 0.72, 1.41], dtype="f")

    rng = np.random.default_rng(585)
    for u, v, depth, rad, strength, onset in [
        (0.134, -0.063, 3.19, 0.042, 1.9, 2),
        (-0.061, -0.086, 3.45, 0.055, 1, 49),
        (0.255, 0.018, 3.62, 0.091, 1.3, 65),
        (-0.173, -0.06, 4.53, 0.091, 1.23, 13),
        (0.186, -0.041, 2.87, 0.094, 1.36, 103),
    ]:
        n = 1860
        dx, dy = rng.standard_normal((2, n))
        d = depth + rng.standard_normal(n) * rad * 0.91
        x, y = project(u + rad * dx * 0.78, v + rad * dy * 0.46 - rad * dx * 0.29, d)
        val = rng.pareto(1.17, n).clip(0, 36)
        col = rng.choice(
            [[0.09, 0.44, 1.62], [0.16, 0.57, 1.32], [0.75, 0.7, 1.0], [1, 0.36, 0.18]], n
        )
        k = (x >= 0) & (x < w - 2) & (y >= 0) & (y < h - 2)
        x = x[k]
        y = y[k]
        uu = x.astype("i")
        vv = y.astype("i")
        ec = col[k] * (0.119 * val[k] * strength * sc**1.535 * ease((i - onset) / 48))[:, None]
        for dx, wx in [(0, 1 - x + uu), (1, x - uu)]:
            for dy, wy in [(0, 1 - y + vv), (1, y - vv)]:
                np.add.at(a, (vv + dy, uu + dx), (wx * wy)[:, None] * ec)

    a = np.maximum(a, 0)
    a *= np.array([1.08, 0.86, 0.86], np.float32)
    a = blur(a, 0.51 * sc)
    glow = np.minimum(a, 8)
    a += 0.14 * blur(glow, 3.53 * sc) + 0.1 * blur(glow, 16 * sc) + 0.103 * blur(glow, 61 * sc)
    a += 0.22 * cv2.GaussianBlur(np.maximum(0.0, glow - 2.85), (0, 0), 38 * sc, sigmaY=1.21 * sc)
    y, x = np.ogrid[-1 : 1 : complex(h), -1 : 1 : complex(w)]
    a *= (1 - 0.33 * x * x - 0.138 * y * y).astype("f")[:, :, None]
    a = 1 - np.exp(-0.736 * a)
    a += 0.42 * (a - blur(a, 8 * sc)) + 0.22 * (a - blur(a, 2 * sc))
    a = np.maximum(0, a) ** 0.79 * 276.0 - 9.85
    return np.clip(a, 0, 255).astype(np.uint8)[:, :, ::-1]
