"""Full native frame conform. Effect mattes are in linear light. Keep physical time at 24 fps."""

from glass import *
import optical
import turn
import planetpass
import math, time
from functools import lru_cache
from scipy.interpolate import PchipInterpolator, CubicSpline

sys.path.insert(0, str(D.parent / "master"))
import color

sys.path.insert(0, str(D.parent / "encounter"))
import trajectory
from block import sweep
from math import tan, atan


def spline(points, pc=True):
    p = np.array(points)
    return (PchipInterpolator if pc else CubicSpline)(p[:, 0], p[:, 1:], axis=0)


def source(p, w):
    a = img(p)
    if w == a.shape[1]:
        return a
    return cv2.resize(a, (w, 2 * round(w / 4.78)), interpolation=cv2.INTER_AREA)


def enc(a):
    return np.clip(np.sqrt(np.maximum(a, 0)) * 255 + 0.5, 0, 255).astype("uint8")


def lin(a):
    return (a.astype("f") * (1 / 255)) ** 2


@lru_cache(2)
def field(w, h):
    y, x = np.ogrid[:h, :w]
    x = ((x - w * 0.5) / w).astype("f")
    y = ((y - h * 0.5) / w).astype("f")
    return x, y


@lru_cache(2)
def turbulence(w, h):
    rng = np.random.default_rng(48262)
    fog = np.zeros((h, w), "f")
    for i in range(8):
        j = 7 << i
        fog += (
            cv2.resize(
                rng.standard_normal((j, j), dtype="f"), (w, h), interpolation=cv2.INTER_CUBIC
            )
            * 0.679**i
        )
    return fog


def watch(i, w):
    a = source(D / "rgb" / f"{min(431,i)}.jpg", w)
    h, w = a.shape[:2]
    if i < 44:
        x, y = field(w, h)
        reveal = ramp((i / 34.0 - 0.36 * x + 0.14 * y))
        k = 0.21 + 0.79 * reveal
        a = np.round(a * k[:, :, None]).astype("uint8")
    if i < 409:
        return optical.place(i, a)
    b = source(D / "ions" / f"{i}.jpg", w)
    x, y = field(w, h)
    t = (i - 409) / 34
    fade = e(410, 441, i)

    u, v = optical.base[min(i, 431), 17:19]
    dx = x + 0.5 - u
    dy = y + (0.5 - v) * h / w
    radius = np.hypot(dx, dy)
    n = turbulence(w, h)
    edge = np.abs(dy + 0.42 * dx) * 0.72 + 0.41 * radius - 0.018 * n
    front = t - 0.096 - 1.29 * edge
    reveal = ramp(front / 0.68) * e(409, 416, i)
    reveal = np.maximum(reveal, e(426, 443, i))
    fillet = np.exp(-(((front - 0.19) / 0.109) ** 2)) * 0.281 * e(409, 418, i) * e(442, 430, i)
    sharp = np.exp(-(((dy + 0.42 * dx + 0.057 * math.sin(pi * t)) / 0.0052) ** 2))
    ink = lin(a)
    if i > 431:
        ink = blur(ink, (i - 431) * 0.00086 * w)

    ref = lin(b)
    ref = ref * (0.64 + 0.36 * fade) + blur(ref, 0.0036 * w) * (0.51 * (1 - fade))
    red = ink * (1 - reveal[:, :, None]) ** 1.6
    out = red + ref * reveal[:, :, None]
    out += (
        fillet[:, :, None] * (1.0 + sharp[..., None]) * np.array([0.037, 0.046, 0.266], dtype="f")
    )
    a = enc(out)
    if i < 432:
        return optical.place(i, a)
    return turn.spark(i - 432, a)


def burst(i, ion, w):
    h, w = ion.shape[:2]

    x, y = field(w, h)
    k = i - 720
    dx, dy = turn.offaxis(i - 432)
    qx = x - np.float32(dx)
    qy = y - np.float32(dy)
    r = np.hypot(qx, qy)
    fire = lin(ion)
    sky = lin(source(R / "Nursery-v01" / f"{k:04}.png", w))
    q = e(710, 738, i)
    n = turbulence(w, h)
    radius = 0.005 + q * 0.61
    front = radius - r + n * 0.022
    mix = ramp((front + 0.052) / 0.203) * e(711, 723, i)
    mix = np.maximum(mix, e(725, 740, i))

    gust = e(710, 721, i) * e(740, 722, i)
    a = np.arctan2(qy, qx)
    rip = np.sin(a * 17 + np.sin(a * 7) * 3.11 + 1.1 * math.sin(k * 0.134)) * 0.71 + np.cos(
        69 * a - 2.4 * np.sin(29 * a)
    )
    waves = np.exp(-(((front - 0.027) / 0.032) ** 2)) * 0.75 + 0.29 * np.exp(
        -(((front + 0.028) / 0.012) ** 2)
    )
    streak = (np.maximum(0.0, 0.52 + 0.39 * rip) ** 3.14) * np.exp(-r * 6.8)
    core = np.exp(-r * r / (0.001 + 0.01 * gust))
    light = (0.137 * waves + 0.092 * streak + 0.42 * core) * gust
    gas = sky * (1.0 + 0.47 * gust)
    c = fire * (1 - mix[:, :, None]) + gas * mix[:, :, None]
    c += np.array([0.114, 0.481, 1.41], dtype="f") * light[:, :, None]
    c += gust * fire * (0.69 * core + 0.147 * waves)[:, :, None]
    return enc(c)


cruise = spline(
    [
        (714, 0.51, 0.198),
        (720, 0.531, 0.175),
        (729, 0.588, 0.142),
        (740, 0.605, 0.13),
        (751, 0.627, 0.143),
        (765, 0.684, 0.176),
        (779, 0.67, 0.205),
        (797, 0.58, 0.165),
        (812, 0.476, 0.139),
        (833, 0.312, 0.109),
        (848, 0.32, 0.193),
        (859, 0.45, 0.251),
        (873, 0.673, 0.271),
        (880, 0.74, 0.268),
        (887, 0.683, 0.206),
        (893, 0.6, 0.286),
        (899, 0.528, 0.217),
        (906, 0.46, 0.304),
        (912, 0.469, 0.179),
        (918, 0.594, 0.277),
        (923, 0.622, 0.181),
        (929, 0.568, 0.284),
        (937, 0.394, 0.152),
        (943, 0.33, 0.231),
        (948, 0.423, 0.246),
        (954, 0.524, 0.146),
        (961, 0.639, 0.102),
        (968, 0.705, 0.291),
        (975, 0.67, 0.17),
        (986, 0.471, 0.256),
        (996, 0.351, 0.176),
        (1007, 0.367, 0.23),
        (1017, 0.485, 0.169),
        (1031, 0.653, 0.117),
        (1053, 0.654, 0.143),
        (1077, 0.655, 0.219),
        (1095, 0.655, 0.273),
        (1114, 0.655, 0.302),
    ]
)


def crescent(i):
    t = (i - 960) / 311
    offset = -0.453 * (1 - e(0.0, 1.0, t * 1.63)) - 0.004 * (1 - t)
    a = (0.656 - 0.5) / 0.78
    b = (0.84 - 0.5) * 0.418 / 0.78
    z = cos(offset) - b * sin(offset)
    return [0.5 + 0.78 * a / z, 0.209375 + 0.78 * (b * cos(offset) + sin(offset)) / z]


def fly(i, im):
    h, w = im.shape[:2]
    if i < 720 or i > 1114:
        return im
    mag = slope(
        i,
        [
            (720, 0.841),
            (739, 1.08),
            (762, 0.55),
            (779, 0.53),
            (799, 0.413),
            (815, 0.57),
            (837, 0.829),
            (863, 0.814),
            (887, 0.82),
            (918, 1.135),
            (934, 1.186),
            (952, 1.189),
            (968, 1.23),
            (993, 0.89),
            (1016, 0.572),
            (1038, 0.389),
            (1053, 0.304),
            (1089, 0.188),
            (1114, 0.19),
        ],
    )
    warmth = e(724, 739, i) * e(1114, 1056, i)
    tail = slope(
        i,
        [
            (720, 3),
            (756, 6),
            (791, 12),
            (833, 14),
            (864, 10),
            (911, 7),
            (959, 6),
            (978, 6),
            (1025, 8),
            (1061, 3),
        ],
    )
    a = i - np.linspace(0, tail, 47)
    path = cruise(a)
    if i > 1010:
        for j, t in enumerate(a):
            v = e(1010, 1044, t)
            path[j] = (1 - v) * path[j] + v * (np.array(crescent(t)) - [0.003, 0.0113])
    intens = 0.0
    for j in (880, 893, 906, 918, 929, 943, 968, 986, 1007, 1031):
        intens += math.exp(-(((i - j) / 1.52) ** 2))

    if i >= 966 and i <= 1021 and intens > 0.0004:
        s, t = path[0]
        x, y = field(w, h)
        q = ((x + 0.5 - s) / 0.083) ** 2 + ((y + 0.209375 - t) / 0.022) ** 2
        k = np.exp(-q)[:, :, None] * np.float32(intens)
        local = im.astype("f") * (1.0 + k * np.array([0.319, 1.63, 4.23], dtype="f"))
        im = np.minimum(255, local).astype("uint8")
    im = flame(
        im,
        path,
        i,
        mag * (1 + 0.38 * intens),
        warmth * (0.956 + 0.67 * intens),
        e(735, 781, i) * e(1059, 1011, i),
        1.18,
        i * 0.013,
        0.93,
    )
    return im


def points(i):
    x, y, k, inc, angle, phi = trajectory.lens(i)
    orb = trajectory.flyby(i)[0]
    return np.array([x, 0.41875 * y]), np.array([x + k * orb[0], y * 0.41875 - k * orb[1]])


def duet(i, a):
    if i < 1344 or i >= 1554:
        return a
    h, w = a.shape[:2]
    p, q = points(i)

    t = (i - 1344) / 210

    def xyz(j):
        p, q = points(j)
        s = e(1369, 1433, j)
        u = e(1435, 1518, j)
        base = p * (1 - s) + q * s
        base = base * (1 - u) + p * u
        d = np.linalg.norm(p - q)
        start = e(1344, 1427, j)
        if j < 1433:
            return base + np.array([0.007, -0.008]) + np.array([0.013, 0.094]) * math.sin(s * pi)
        eta = math.sin(pi * u)
        return base + np.array([0.007, -0.008]) * (1 - u) + np.array([-0.014, -0.075]) * eta

    warm = e(1359, 1405, i) * e(1543, 1503, i)
    a0 = np.arange(1324, 1555)
    bp = paths()
    poly = i - np.linspace(0, 14, 57)
    pos = np.stack([np.interp(poly, a0, x) for x in bp.T], 1)
    flare = math.exp(-(((i - 1433) / 4.9) ** 2))
    return flame(
        a,
        pos,
        i,
        0.478 + 0.307 * flare,
        warm * (0.711 + 0.716 * flare),
        1.13,
        1.33,
        0.002 * i,
        1.33,
    )


@lru_cache(1)
def paths():
    result = []
    for i in range(1324, 1555):
        p, q = points(i)
        s = e(1369, 1433, i)
        u = e(1435, 1518, i)
        center = (p * (1 - s) + q * s) * (1 - u) + p * u
        skew = (
            np.array([0.013, 0.094]) * sin(s * pi)
            if i < 1433
            else np.array([-0.014, -0.075]) * sin(u * pi)
        )
        result.append(center + np.array([0.007, -0.008]) * (1 - u) + skew)
    return np.array(result)


def needle(t, d):

    v = t - 1920
    u = e(27, 138, v)
    z = e(0, 138, v)
    w = 0.41 * (7.47 / 0.41) ** u * (0.81 + 0.19 * z)
    roll = -1.42 + 0.23 * (1 - u)
    ray = np.array([3.891, -1.494, 49.6]) * (w / 7.47)
    f = -ray / np.linalg.norm(ray)
    r = np.cross(f, [0.0, 0.0, 1.0])
    r /= np.linalg.norm(r)
    y = np.cross(r, f)
    rt = cos(roll) * r + sin(roll) * y
    up = cos(roll) * y - sin(roll) * r
    c = np.array([14.011, -5.734, 8.409]) + np.array([0.463, 0.202, -0.889]) * u
    theta = math.radians(sweep(t))
    p = np.array([d * cos(theta), d * sin(theta), 7.815]) - ray - c
    k = np.linalg.norm(ray) / w / (p @ f)
    return np.array([0.5 + (p @ rt) * k, 0.209375 - (p @ up) * k])


last = spline(
    [
        (1812, 0.63, 0.157),
        (1920, 0.63, 0.157),
        (1937, 0.651, 0.134),
        (1944, 0.638, 0.159),
        (1950, 0.59, 0.188),
        (1956, 0.532, 0.21),
        (1962, 0.476, 0.229),
        (1968, 0.421, 0.248),
        (1974, 0.368, 0.269),
        (1980, 0.306, 0.295),
        (1986, 0.246, 0.32),
        (1992, 0.19, 0.333),
        (1995, 0.179, 0.33),
        (2000, 0.224, 0.293),
        (2012, 0.328, 0.267),
        (2024, 0.411, 0.264),
        (2040, 0.504, 0.273),
        (2059, 0.62, 0.265),
        (2087, 0.62, 0.28),
    ]
)


@lru_cache(1)
def closing():
    pts = []
    for f in range(1812, 2088):
        q = e(1996, 2012, f)
        rad = slope(
            f,
            [
                (1995, 14.916),
                (2006, 14.916),
                (2018, 15.04),
                (2029, 15.291),
                (2038, 15.463),
                (2048, 15.73),
                (2063, 16.128),
                (2087, 16.128),
            ],
        )
        p = last(f) * (1 - q) + needle(f, rad) * q
        p[1] -= 0.046 * e(1997, 2006, f) * e(2015, 2006, f) + 0.024 * e(2016, 2022, f) * e(
            2029, 2022, f
        )
        pts.append(p)
    return np.array(pts)


def landing(i, a):

    if i < 1816 or i >= 2080:
        return a
    t = np.arange(1812, 2088)
    path = closing()
    u = i - np.linspace(0, 7.0, 45)
    pts = np.stack([np.interp(u, t, x) for x in path.T], 1)
    size = slope(
        i,
        [
            (1816, 0.17),
            (1920, 0.28),
            (1937, 0.51),
            (1963, 0.844),
            (1987, 1.03),
            (1995, 1.17),
            (2013, 1.04),
            (2036, 0.87),
            (2059, 0.838),
            (2064, 1.38),
            (2074, 0.154),
            (2080, 0.04),
        ],
    )
    gain = slope(
        i,
        [
            (1816, 0),
            (1877, 0.36),
            (1920, 0.39),
            (1934, 0.16),
            (1942, 0.071),
            (1974, 0.28),
            (1990, 0.695),
            (1998, 0.992),
            (2011, 1.02),
            (2058, 1.2),
            (2064, 1.314),
            (2074, 0.071),
            (2079, 0),
        ],
    )
    return flame(
        a, pts, i, size, gain, 0.64 * e(1971, 2004, i) * e(2074, 2062, i), 1.27, 0.024 * i, 0.519
    )


def frame(i, w=1920):
    if i < 444:
        return watch(i, w)
    if i <= 740:
        a = source(D / "ions" / f"{i}.jpg", w)
        if i >= 711:
            a = burst(i, a, w)
        if i < 714:
            a = turn.spark(i - 432, a)
        if i >= 720:
            a = fly(i, a)
        return a
    if i < 989:
        a = (
            source(D / "saturn" / f"{i}.jpg", w)
            if i >= 747
            else source(R / "Nursery-v01" / f"{i-720:04}.png", w)
        )
        a = fly(i, a)
        return planetpass.transit(i, a)
    if i < 1272:
        return fly(i, color.stage(source(R / "Horizon-v02" / f"{i-960:04}.png", w), i))
    if i < 1584:
        return duet(i, source(R / "Encounter-v01" / f"{i}.png", w))
    if i < 1920:
        return landing(i, color.stage(source(R / "Web-v01" / f"{i}.png", w), i))
    if i < 2088:
        a = source(R / "Watch-finish02" / f"{i}.png", w)
        if i > 1982:
            lookup = np.arange(256, dtype="f") / 255
            v = e(1982, 2050, i) * 0.279
            table = np.round(
                255 * lookup ** (1 + v * 0.54) * (1.0 - v * (1.0 - lookup * 0.63))
            ).astype("uint8")
            a = cv2.LUT(a, table)
        return landing(i, a)
    from bookends import card

    if 2096 <= i < 2148:
        return card(w, 804 if w == 1920 else 2 * round(w / 4.78))
    return np.zeros((804 if w == 1920 else 2 * round(w / 4.78), w, 3), "uint8")
