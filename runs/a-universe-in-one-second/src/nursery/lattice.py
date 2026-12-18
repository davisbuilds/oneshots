import sys, os

import numpy as np, math, cv2

cv2.setNumThreads(1)
from math import sin, cos, pi
from pathlib import Path

D = Path(__file__).resolve().parent


def corundum():
    a = 4.759
    c = 12.991
    z = 0.3522
    x = 0.306
    A = np.array([[a, 0, 0], [-a / 2, a * 3**0.5 / 2, 0], [0, 0, c]])
    basis = [
        [0, 0, z],
        [0, 0, -z],
        [0, 0, 0.5 + z],
        [0, 0, 0.5 - z],
        [x, 0, 0.25],
        [0, x, 0.25],
        [-x, -x, 0.25],
        [-x, 0, 0.75],
        [0, -x, 0.75],
        [x, x, 0.75],
    ]
    sites = (
        (
            np.array(basis)[None, :, :]
            + np.array([[0, 0, 0], [2 / 3, 1 / 3, 1 / 3], [1 / 3, 2 / 3, 2 / 3]])[:, None]
        )
        % 1
    ).reshape(-1, 3)
    cell = np.indices([18, 18, 7]).reshape(3, -1).T - [9, 9, 3]
    pos = ((sites[None, :, :] + cell[:, None, :]).reshape(-1, 3) - [0, 0, z]) @ A
    kind = np.tile(np.array([0] * 4 + [1] * 6), 3 * len(cell))
    keep = np.linalg.norm(pos, axis=1) < 31
    pos = pos[keep]
    kind = kind[keep]
    kind[np.linalg.norm(pos, axis=1) < 0.01] = 2
    return pos, kind


P, G = corundum()
cr = np.where(G == 2)[0][0]
rng = np.random.default_rng(1990)
phase = rng.normal(0, 1, P.shape) * 4


def unit(v):
    return v / np.linalg.norm(v, axis=-1, keepdims=True)


dust = rng.uniform(-16, 16, (84000, 3))
intens = rng.pareto(2, len(dust)).clip(0.03, 4)

from scipy.spatial import cKDTree

I = np.where((G != 1) & (np.linalg.norm(P, axis=1) < 21))[0]
J = np.where(G == 1)[0]
R = cKDTree(P[J]).query(P[I], k=6)
I = np.repeat(I, 6)
J = J[R[1].flatten()]
from functools import lru_cache


@lru_cache(maxsize=3)
def filaments(n):
    rng = np.random.default_rng(1478)
    return (
        rng.normal(size=(len(I), n, 3)).astype("f"),
        rng.pareto(2, (len(I), n, 1)).clip(0, 5).astype("f"),
    )


orb_cache = None


def orbcloud(au):
    global orb_cache
    if orb_cache is None:
        count = 78000
        rng = np.random.default_rng(452)
        a = au[rng.integers(0, 6, count)]
        u = rng.beta(1.8, 4, count)[:, None]
        p = (0.265 + u * 1.24) * a + rng.normal(0, 1, (count, 3)) * (
            0.027 + 0.074 * np.sin(u * np.pi)
        )
        e = (rng.pareto(2, (count, 1)).clip(0, 4) + 0.07) * (0.14 + u * 0.52)
        orb_cache = p, e * np.array([0.51, 0.096, 0.016])
    return orb_cache


@lru_cache(maxsize=1)
def textured():
    rnd = np.random.default_rng(29712)
    tex = np.zeros((1536, 1536), np.float32)
    for k in range(8):
        d = 11 << k
        tex += (
            cv2.resize(
                rnd.standard_normal((d, d), dtype=np.float32),
                tex.shape,
                interpolation=cv2.INTER_CUBIC,
            )
            * 0.751**k
        )
    return (tex / tex.std()).astype("f")


def fields(x, y, t):
    px = x * 389 + 768
    py = y * 389 + 768
    mx = (
        px
        + 0.036 * px * np.sin(y * 4.0 + t * 3.5)
        + 61 * t
        + 21 * np.cos(x * 5.5 + y * 6.65 - t * 4)
    ).astype("f")
    my = (
        py
        + 0.045 * py * np.cos(x * 3.0 - 4.6 * t)
        - 91 * t
        + 29 * np.sin(y * 7.0 + x * 5.8 + t * 3.7)
    ).astype("f")
    return cv2.remap(textured(), mx, my, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)


def trace(i, w=1920, mode=1):

    t = i / 287.0
    h = round(w / 4.78) * 2
    sc = w / 1560
    if w == 1920:
        h = 804

    def project(coords):
        Q = (coords - eye) @ M
        d = Q[:, 2].clip(0.001)
        x, y = Q[:, 0] * lens / d + w * 0.5, h * 0.5 - Q[:, 1] * lens / d
        return x, y, Q[:, 2]

    ease = lambda x: (lambda y: y * y * (3 - 2 * y))(np.clip(x, 0, 1))

    t1 = 0.19 * t + 0.81 * ease(t)
    approach = ease((i - 228) / 77.0)
    r = 14.35 * (1 - t1) + 1.65 - 0.91 * approach
    final = ease((i - 260) / 52)
    aimshift = ease((i - 237) / 63)
    a = 0.047 + 1.26 * t1
    el = 0.038 + 0.274 * sin(t * 2.73)

    a += 0.081 * sin(t * 6.08)
    el -= 0.082 * math.exp(-(((i - 64) / 34.0) ** 2))
    eye = r * np.array([cos(a) * cos(el), -sin(a) * cos(el), sin(el)])
    aim = np.array([-0.34, 0.18, 0.1]) * (1 - t1) + [0.002, 0.014, 0.008]
    aim += np.array([0.09, 0.01, -0.235]) * aimshift
    fwd = unit(aim - eye)
    rt = unit(np.cross(fwd, (0, 0, 1)))
    up = np.cross(rt, fwd)
    theta = -0.58 + 0.98 * t1
    M = np.stack([cos(theta) * rt + sin(theta) * up, -sin(theta) * rt + cos(theta) * up, fwd], 1)
    lens = w * 0.692

    reach = P[:, 0] * 0.4 + P[:, 1] * 0.877 + P[:, 2] * 0.26
    dt = 0.195 * (i - 106)
    pulse = np.exp(-0.5 * ((reach - dt) / 1.85) ** 2) + 0.32 * np.exp(
        -0.5 * ((reach - dt + 4.9) / 1.42) ** 2
    )
    shift = 0.097 * np.sin((reach - dt) * 1.27) * pulse
    Q = P + np.sin(phase + 24 * t) * 0.012 + shift[:, None] * np.array([0.4, 0.877, 0.26])
    Q[cr] = 0
    pos = np.array(project(Q)).T
    X, Y, Z = pos.T
    fog = np.zeros((h, w, 3), np.float32)
    light = np.zeros_like(fog)

    def scatter(coords, energy):
        x, y, d = project(coords)
        keep = (d > 0.18) & (d < 28) & (x >= 0) & (y >= 0) & (x < w - 1) & (y < h - 1)
        x, y = x[keep], y[keep]
        u, v = x.astype(int), y.astype(int)
        energy = energy[keep].astype(np.float32)
        for dx, dy, alpha in [
            (0, 0, (1 - x + u) * (1 - y + v)),
            (1, 0, (x - u) * (1 - y + v)),
            (0, 1, (1 - x + u) * (y - v)),
            (1, 1, (x - u) * (y - v)),
        ]:
            np.add.at(light, (v + dy, u + dx), energy * alpha[:, None])

    Xd, Yd, Zd = project(dust)
    keep = (Zd > 1) & (Xd >= 0) & (Yd >= 0) & (Xd < w - 2) & (Yd < h - 2)
    scatter(
        dust[keep],
        (intens[keep] * np.exp(-np.abs(Zd[keep] - r) * 0.175) * 0.47)[:, None] * [0.85, 1, 1.5],
    )

    mask = (
        (np.minimum(Z[I], Z[J]) > 0.18)
        & (np.maximum(X[I], X[J]) >= 0)
        & (np.minimum(X[I], X[J]) < w)
        & (np.maximum(Y[I], Y[J]) >= 0)
        & (np.minimum(Y[I], Y[J]) < h)
        & (Z[I] < r + 13.0)
    )
    U = I[mask]
    V = J[mask]
    cols = np.array([[0.066, 0.483, 1.0], [1.04, 0.507, 0.14], [1.0, 0.053, 0.024]], np.float32)
    strand = cols[G[U]] * 0.55 + cols[G[V]] * 0.4
    strand[G[U] == 2] = [1.5, 0.106, 0.023]
    gain = np.exp(-0.45 * np.abs(Z[U] - r)) * (
        0.064 + 0.032 * np.sin(8 * t + phase[U, 0]) + 0.57 * pulse[U]
    )
    gain[G[U] == 2] = 0.235 + 1.1 * ease((t - 0.68) / 0.32)

    tr = np.random.default_rng(1478)
    n = 135 if mode == 0 else 225
    u = np.linspace(0.04, 0.96, n)[None, :, None]
    size = 0.022 + 0.032 * np.sin(pi * u) ** 2

    ix = np.flatnonzero(mask)
    off = filaments(n)
    path = Q[U, None] * (1 - u) + Q[V, None] * u + off[0][ix] * size
    gain = gain[:, None] * strand
    scat = gain[:, None, :] * (0.07 + off[1][ix]) * 2.47 * sc * (145 / n)
    scatter(path.reshape(-1, 3), scat.reshape(-1, 3))

    A = np.array([0.225, 0.151, 0.29])[G]
    rad = lens * A / Z.clip(0.01)
    F = np.abs(lens * (Z - r) / Z.clip(0.025) / r) * (0.066 + 0.009 * t1) + 0.48
    bound = rad * 1.53 + F * 2 + 3
    which = np.where(
        (Z > 0.105) & (Z < r + 24) & (X > -bound) & (X < w + bound) & (Y > -bound) & (Y < h + bound)
    )[0]
    brightest = []
    for k in which[np.argsort(Z[which])[::-1]]:
        x, y, d = X[k], Y[k], Z[k]
        radius = rad[k]
        b = bound[k]
        if radius > 440 * sc and k != cr:
            continue

        deep = np.exp(-0.29 * abs(d - r)) * ease((d - 0.3) / 1.27) if k != cr else 1.0
        if k != cr and r < 5:
            deep *= 0.26 + 0.74 * ease((r - 1.1) / 3.9)
        deep *= ease((deep - 0.015) / 0.04)
        if deep < 0.003:
            continue
        a0, b0, c0, d0 = (
            max(int(x - b), 0),
            min(int(x + b + 1), w),
            max(int(y - b), 0),
            min(int(y + b + 1), h),
        )
        if b0 <= a0 or d0 <= c0:
            continue
        xx = ((np.arange(a0, b0, dtype=np.float32) - x) / radius)[None, :]
        yy = ((np.arange(c0, d0, dtype=np.float32) - y) / radius)[:, None]
        g = G[k]
        df = F[k] / radius
        q2 = xx**2 + yy**2
        q = np.sqrt(q2)
        rim = 0.22 * np.exp(-(((q - 1) / (0.055 + df)) ** 2)) * (0.055 / (0.055 + df))
        glow = 0.19 * np.exp(-(q2) / (0.775 + df**2))
        shell = (
            np.exp(-((q - 1) ** 2) / (0.003 + df * df))
            * (0.047 / (0.047 + df))
            * (0.55 + 0.74 * (xx - yy)).clip(0.08, 1.6)
        )
        inner = np.exp(-q2 / (0.024 + df**2)) * 0.024 / (0.024 + df**2)
        dot = 0.006 / (0.006 + df * df) * np.exp(-q2 / (0.006 + df * df))
        edge = (
            0.011
            / (0.011 + df * df)
            * np.exp(-((xx + 0.583) ** 2 + (yy + 0.598) ** 2) / (0.011 + df * df))
        )
        power = deep * (0.91 + 0.33 * np.sin(phase[k, 0]) + pulse[k] * 3.1)
        col = cols[g]
        if g == 2:
            power = 1.47 + 0.54 * ease((t - 0.68) / 0.32) + 1.25 * pulse[k]
            col = np.array([1.0, 0.019, 0.006], np.float32)
            shell += (
                np.exp(
                    -((q - 0.515 - 0.033 * np.cos(np.arctan2(yy, xx) * 4.0 + t * 10)) ** 2)
                    / (0.00024 + df * df)
                )
                * 0.16
            )
            glow += 0.21 * np.exp(-q2 / 0.32)
        if g == 2:

            a2 = np.arctan2(yy, xx)
            noise = fields(xx, yy, t)
            noise += 0.38 * np.sin(23 * q + 7 * noise + 0.8 * np.cos(9 * a2 + 7 * t) + t * 14)
            glow *= np.maximum(0.015, 1 + 0.49 * noise * ease((i - 165) / 95))
            rim *= 1 + 0.25 * noise
            shell += (
                np.exp(-((q - 0.81 - 0.067 * np.sin(a2 * 5 + t * 8) - 0.034 * noise) ** 2) / 0.0023)
                * 0.101
                * ease((i - 189) / 64)
            )
        p = ((shell + rim + glow) * 0.68 + inner * 2.9) * power
        light[c0:d0, a0:b0] += p[..., None] * col + (dot * 3.7 + edge * 0.95)[..., None] * power * (
            col * 0.4 + 0.6
        )
        if power > 1.71 and radius > 7:
            brightest.append(k)

    def blur(img, sig):
        downs = max(1, int(sig / 4))
        if downs > 1:
            return cv2.resize(
                cv2.GaussianBlur(
                    cv2.resize(img, (w // downs, h // downs), interpolation=cv2.INTER_AREA),
                    (0, 0),
                    sig / downs,
                ),
                (w, h),
                interpolation=cv2.INTER_LINEAR,
            )
        return cv2.GaussianBlur(img, (0, 0), sig)

    params = np.random.default_rng(2064)
    k = 125000
    ang = params.uniform(0, 2 * pi, k)
    pitch = params.normal(0, 0.104, k)
    u = params.random(k)
    rad = (
        0.29
        + params.normal(0, 0.004, k)
        + 0.105 * u
        + 0.015 * np.sin(ang * 3 + 9 * u + t * 11)
        + 0.005 * np.sin(ang * 17 + t * 8)
    )
    ang += t * 1.35
    pts = np.c_[
        np.cos(ang) * rad,
        np.sin(ang) * rad,
        rad * (pitch + 0.065 * np.cos(ang * 2 + u * 7 + t * 16)),
    ]
    phi = 1.71 - 0.6 * t
    z = pts[:, 2] * np.cos(phi) + pts[:, 1] * np.sin(phi)
    pts[:, 1] = pts[:, 1] * np.cos(phi) - pts[:, 2] * np.sin(phi)
    pts[:, 2] = z
    count = np.clip(sc**1.5 * (r**-1.9) * 0.68, 0.00005, 0.96)
    rgb = np.where((u > 0.77)[:, None], [1.1, 0.391, 0.064], [1, 0.055, 0.026])
    gg = (params.pareto(1.46, k).clip(0, 15) + 0.065) * count
    scatter(pts, rgb * gg[:, None])

    axis = P[J[I == cr]]
    au = unit(axis)
    pkk = orbcloud(au)
    amount = ease((i - 140) / 79) * (1 - ease((i - 249) / 45))
    if amount > 0:
        orbit, bright = pkk
        scatter(
            orbit * (1 + 0.014 * math.sin(i / 17)),
            bright * amount * (0.28 + min(3.0, (4 / r) ** 1.5)) * sc**1.55,
        )

    light = blur(light, 0.54)
    out = (
        light
        + blur(light, 3.3 * sc) * 0.63
        + blur(light, 17 * sc) * 0.53
        + blur(light, 65 * sc) * 0.44
    )
    out += cv2.GaussianBlur(np.maximum(light - 0.6, 0), (0, 0), 47 * sc, sigmaY=1.35 * sc) * 0.44

    y, x = np.ogrid[-1 : 1 : complex(h), -1 : 1 : complex(w)]
    out = out * (1 - 0.30 * x * x - 0.25 * y * y).astype("float32")[:, :, None]
    out = 1 - np.exp(-np.maximum(out, 0) * 1.3)
    out = (np.power(out, 0.82) * 277 - 7.0).clip(0, 255)
    out += np.random.default_rng(1304 + int(i)).normal(0, 1.3, (h, w, 1)).astype(np.float32)
    return out[:, :, ::-1].clip(0, 255).astype(np.uint8)
