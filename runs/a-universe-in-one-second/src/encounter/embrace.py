import os

"""A change of scale between the horizon and the first cluster."""

from plates import *
from ground import tilt, terrain
import tempfile
from functools import lru_cache
from bisect import bisect_right

sys.path[0:0] = list(map(str, [base / "cosmos_v2", base / "cosmos_web"]))
import grade, drift, recede, dawn
from grade import cv2, blur
from drift import smooth

trace = base / "renders/Tracers-v01"


def web(i, w, tmp):

    x, y, k, inc, ang, phi = view(i, 0)
    t = (i - 1584) / 336
    theta = ang - 0.371 - 0.115 * math.sin(math.pi * t) * ease((i - 1504) / 80)
    z = 0.0146 / k
    dx = 0.019 * math.sin(t * math.pi)
    dy = 0.027 * math.sin(t * 2 * math.pi)
    fn = tmp + "/field"
    sp.run(
        [
            os.path.join(os.environ["FILM_BIN"], "web1"),
            str(w),
            str(round(w * 0.41875)),
            "0",
            *map(str, [z, theta, dx, dy, x - 0.63]),
            fn,
        ],
        check=True,
    )
    return np.fromfile(fn, dtype="f").reshape(-1, w, 3)


@lru_cache(5)
def volume(i, s):
    p, w, h, r, inc, phi = params(i, s)
    return np.fromfile(p, dtype="f").reshape(h, w, 3), r, inc, phi


def project(i, s, w, h, tmp):

    x, y, k, inc, rot, phi = view(i, s)
    cx = x * w
    cy = y * h
    rad = w * k
    ca = math.cos(rot)
    sa = math.sin(rot)
    dy = abs(sa) * 1.15 + abs(ca) * (math.sin(inc) * 1.155 + 0.134)
    dx = abs(ca) * 1.15 + abs(sa) * (math.sin(inc) * 1.155 + 0.134)
    x0 = max(0, int(cx - dx * rad) - 3)
    x1 = min(w, int(cx + dx * rad) + 4)
    y0 = max(0, int(cy - dy * rad) - 3)
    y1 = min(h, int(cy + dy * rad) + 4)
    if x1 <= x0 or y1 <= y0:
        return None
    W = x1 - x0
    H = y1 - y0
    ids = samples(s)
    j = max(0, min(len(ids) - 2, bisect_right(ids, i) - 1))
    l, r = ids[j : j + 2]
    f = max(0.0, min(1.0, (i - l) / (r - l)))
    power = 0
    for m, v in [(l, 1 - f), (r, f)]:
        if v < 0.000001:
            continue
        a, src, ai, ap = volume(m, s)

        cs = src / rad
        A = cs * np.array([[ca, -sa], [sa, ca]], dtype="f")
        A[1] *= math.sin(ai) / math.sin(inc)
        origin = A @ np.array([0.5 - cx + x0, 0.5 - cy + y0]) + 0.5 * np.array(
            [a.shape[1] - 1, a.shape[0] - 1]
        )
        mtx = np.column_stack([A, origin])
        b = cv2.warpAffine(a, mtx, (W, H), flags=cv2.INTER_LINEAR | cv2.WARP_INVERSE_MAP)
        power = power + b * v
    fn = tmp + "/stars"
    power.tofile(fn)
    run(W, H, fn, inc, rot, rad / W, (cx - x0) / W, (cy - y0) / H, phi, s, 1)
    out = np.fromfile(fn, dtype="f").reshape(H, W, 3)
    return out, y0, y1, x0, x1


def disk(a, i, s, tmp):
    h, w = a.shape[:2]
    p = project(i, s, w, h, tmp)
    if p is None:
        return
    out, y0, y1, x0, x1 = p
    if s:

        out = cv2.transform(
            out, np.array([[0.395, 0.11, 0.011], [0.12, 0.69, 0.683], [0.29, 0.36, 0.80]], "f")
        )
        out *= 1.15 * (1 - ease((i - 1542) / 40))

        x, y, *_ = view(i, s)
        x1p, y1p, *_ = view(min(i + 1, 1584), s)
        sx = (x1p - x) * w
        sy = (y1p - y) * h
        strength = 0.31
        n = max(1, math.ceil(strength * math.hypot(sx, sy)))
        if n > 1:
            u = 0.0
            for dt in (np.arange(n) + 0.5) / n - 0.5:
                mat = np.float32([[1, 0, dt * strength * sx], [0, 1, dt * strength * sy]])
                u = u + cv2.warpAffine(out, mat, (x1 - x0, y1 - y0))
            out = u * (1 / n)
    a[y0:y1, x0:x1] += out


@lru_cache(1)
def tracer_color():
    rng = np.random.default_rng(260231)
    n = 120000
    rgb = np.zeros((2, n, 3), "f")
    for j, tone in enumerate([[0.916, 0.187, 2.14], [0.034, 1.188, 1.48]]):
        u = rng.random(n)
        rgb[j] = np.array(tone, "f")
        rgb[j][u < 0.18] = [0.258, 0.34, 1.57]
        rgb[j][u < 0.104] = [1.6, 1.12, 0.83]
        rgb[j][u < 0.049] = [1.78, 0.16, 0.192]
        rgb[j] *= np.minimum(38, 0.097 / np.power(0.00001 + rng.random(n), 1.08))[:, None] + 0.19
    return rgb


@lru_cache(1)
def taper():

    a = np.fromfile(trace / "1344.xyz", dtype="f").reshape(2, -1, 3)
    a[1] -= cores[1344 - 1271]
    r = np.linalg.norm(a, axis=2)
    r[1] /= 0.61
    q = np.clip((1.124 - r) / 0.296, 0, 1)
    return q * q * (3.0 - 2.0 * q)


def tidal(a, i):
    intensity = ease((i - 1347) / 62) * (1.0 - ease((i - 1482) / 97))
    if intensity == 0:
        return
    h, w = a.shape[:2]
    x, y, k, inc, angle, phi = view(i, 0)
    rad = w * k
    field = np.zeros_like(a)
    points = np.fromfile(trace / f"{i}.xyz", dtype="f").reshape(2, -1, 3)
    col = tracer_color()
    for m, q in enumerate(points):

        u = q[:, 0] * rad + x * w
        v = -q[:, 1] * rad + y * h
        pos = (u > 0) & (v > 0) & (u < w - 2) & (v < h - 2)
        u = u[pos]
        v = v[pos]
        q = q[pos]
        beta, alpha = (-0.318, 0.211) if m else (0.608, 0.414)
        normal = np.float32(
            [math.sin(beta) * math.cos(alpha), -math.cos(beta) * math.cos(alpha), math.sin(alpha)]
        )
        d = q - cores[i - 1271].astype("f") if m else q
        z = np.abs(d @ normal)
        rr = np.sum(d * d, axis=1)
        f = 1.0 - np.exp(-2.4 * rr * (2.3 if m else 1))
        glow = (1.0 - np.exp(-14 * z)) ** 1.75
        strength = (0.032 + 0.96 * glow) * f * taper()[m][pos] ** 0.67
        e = (0.43 if m else 0.775) * (rad / 630) ** 1.68
        rgb = col[m][pos] * (e * strength)[:, None]

        nxt = np.fromfile(trace / f"{i+1}.xyz", dtype="f").reshape(2, -1, 3)[m][pos]
        nx, ny, nk, *_ = view(i + 1, 0)
        du = (nxt[:, 0] * nk + nx) * w - u
        dv = ny * h - w * nk * nxt[:, 1] - v
        u, v = u[:, None] + du[:, None] * np.array([-0.128, 0, 0.128], "f"), v[:, None] + dv[
            :, None
        ] * np.array([-0.128, 0, 0.128], "f")
        u = u.ravel()
        v = v.ravel()
        rgb = np.repeat(rgb / 3.0, 3, axis=0)
        keep = (u >= 0) & (v >= 0) & (u < w - 2) & (v < h - 2)
        u, v, rgb = u[keep], v[keep], rgb[keep]
        cx = u.astype("i")
        cy = v.astype("i")
        fu = u - cx.astype("f")
        fv = v - cy.astype("f")
        for j, wj in [(0, 1.0 - fv), (1, fv)]:
            for l, wl in [(0, 1.0 - fu), (1, fu)]:
                np.add.at(field, (cy + j, cx + l), rgb * (wj * wl)[:, None])
    field = blur(field, 0.64 * w / 1920)
    a += intensity * (
        field * 0.86 + blur(field, 2.6 * w / 1920) * 0.32 + blur(field, w * 0.0065) * 0.39
    )


def frame(i, w=1920):
    h = round(w * 0.41875)
    t = i - 1271
    to_web = ease((i - 1328) / 229)
    match = ease((i - 1536) / 48)
    with tempfile.TemporaryDirectory() as tmp:
        a = np.zeros((h, w, 3), "f")
        if match < 1:
            disk(a, i, 0, tmp)
        if match > 0:

            old = recede.cam

            def aligned(j):
                x, y, k, inc, angle, phi = view(j, 0)
                return 0.0, 0.0146 / k, angle - 0.371, 0.0, 0.0, x - 0.63

            recede.cam = aligned
            try:
                b = recede.add(np.zeros_like(a), i)
            finally:
                recede.cam = old
            a = cv2.addWeighted(a, 1.0 - match, b, match, 0)
        if 1343 <= i < 1583:
            disk(a, i, 1, tmp)
        tidal(a, i)
        if i > 1390:
            a += web(i, w, tmp) * ease((i - 1390) / 144)
        if i < 1439:
            stars = dawn.starlight(w, h, 0.253 + 0.00001286 * t + 0.011 * ease(t / 160))
            a += stars * (1.0 - ease((i - 1290) / 149))
        if i < 1330:
            dawn.moon(a, w, h, tilt(i))
        if i <= 1314:
            pe = np.load(terrain / f"{i}.npy").astype("f")
            if w != 1920:
                pe = cv2.resize(pe, (w, round(214 * w / 1920)))
            al = blur((pe[:, :, 0] >= 0).astype("f"), 0.74)[:, :, None]
            sec = a[-len(pe) :]
            sec *= 1 - al
            sec += blur(np.maximum(pe, 0), 0.74) * 1.16
        if to_web <= 0:
            return grade.finish(a, w)[:, :, ::-1]
        if to_web >= 1:
            return drift.grade(a)
        return cv2.addWeighted(
            grade.finish(a, w)[:, :, ::-1], 1 - to_web, drift.grade(a), to_web, 0
        )
