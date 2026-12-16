from glass import *

sys.path.insert(0, str(D.parent / "nursery"))
from lattice import P, G, cr, unit, phase, I, J, pi, sin, cos
from scipy.interpolate import CubicSpline, PchipInterpolator
from functools import lru_cache


def curve(rows, pc=False):
    a = np.array(rows)
    return (PchipInterpolator if pc else CubicSpline)(a[:, 0], a[:, 1:], axis=0)


travel = curve(
    [
        (-32, 21.8),
        (-20, 20.47),
        (-7, 17.97),
        (11, 15.91),
        (41, 14.23),
        (68, 12.24),
        (95, 11.19),
        (125, 9.55),
        (153, 7.74),
        (175, 5.88),
        (193, 5.01),
        (217, 3.32),
        (234, 2.781),
        (248, 2.364),
        (258, 2.12),
        (266, 2.109),
        (274, 2.117),
        (279, 1.943),
        (286, 1.34),
        (298, 0.74),
        (313, 0.65),
    ],
    True,
)
offset = curve(
    [
        (-35, -0.12, 0.19, -0.16),
        (-9, -0.07, 0.112, -0.39),
        (13, -0.012, 0.025, -0.6),
        (43, 0.158, -0.084, -0.56),
        (74, 0.394, 0.147, -0.191),
        (105, 0.55, 0.316, 0.144),
        (128, 0.643, 0.413, 0.181),
        (165, 0.948, 0.193, -0.202),
        (189, 1.202, 0.104, -0.11),
        (217, 1.38, 0.203, 0.19),
        (259, 1.513, 0.222, 0.45),
        (274, 1.546, 0.216, 0.462),
        (289, 1.555, 0.19, 0.47),
        (316, 1.556, 0.17, 0.485),
    ]
)
offaxis = curve(
    [
        (-34, 0, 0),
        (-14, 0.005, -0.008),
        (0, 0, 0),
        (21, -0.042, -0.028),
        (45, -0.105, 0.048),
        (70, 0.072, 0.059),
        (95, 0.123, -0.024),
        (120, -0.097, -0.058),
        (150, -0.045, 0.043),
        (179, 0.04, 0.016),
        (206, 0.005, -0.014),
        (230, -0.024, 0.002),
        (255, 0, 0),
        (267, 0.002, 0.0),
        (274, 0.002, 0.0),
        (282, 0.011, -0.006),
        (304, 0.082, -0.079),
        (315, 0.101, -0.114),
    ]
)


def params(i):
    r = travel(i)[0]
    a, el, roll = offset(i)
    view = np.array([cos(a) * cos(el), -sin(a) * cos(el), sin(el)])
    eye = r * view
    fwd = -view
    rt = unit(np.cross(fwd, (0, 0, 1)))
    up = np.cross(rt, fwd)
    M = np.stack([cos(roll) * rt + sin(roll) * up, -sin(roll) * rt + cos(roll) * up, fwd], 1)
    ox, oy = offaxis(i)
    return eye, M, r, ox, oy


def screen(i, Q):
    eye, M, r, ox, oy = params(i)
    xyz = (Q - eye) @ M
    return xyz[..., :2] / np.maximum(xyz[..., 2:], 0.07) * [0.727, -0.727] + [
        0.5 + ox,
        0.209375 + oy,
    ]


if __name__ == "__main__":
    for i, x, y in [
        (17, 0.313, 0.193),
        (40, 0.244, 0.302),
        (59, 0.458, 0.169),
        (82, 0.815, 0.12),
        (104, 0.691, 0.245),
        (127, 0.343, 0.262),
        (151, 0.268, 0.141),
        (174, 0.611, 0.111),
        (196, 0.756, 0.259),
        (213, 0.419, 0.337),
        (236, 0.231, 0.128),
        (245, 0.626, 0.085),
    ]:
        t = params(i)
        pr = screen(i, P)
        err = ((pr - [x, y]) ** 2).sum(1) + (((P - t[0]) @ t[1][:, 2] - t[2]) * 0.041) ** 2
        k = np.argmin(err)
        print(i, k, G[k], P[k].round(3), pr[k].round(3))
    print("nearest", [(j, P[j].round(2)) for j in J[I == cr]])
strikes = [
    (17, 6415),
    (40, 6430),
    (59, 6558),
    (82, 7948),
    (104, 7932),
    (127, 7929),
    (151, 6431),
    (174, 7954),
    (196, 7932),
    (213, 7931),
    (236, 6550),
    (245, 7954),
]


def decorate(t, k):
    a = screen(t, P[k])
    z = (P[k] - params(t)[0]) @ params(t)[1][:, 2]
    return [t, *a, z]


beats = [decorate(t, k) for t, k in strikes]


def motion():
    taps = [
        [-34, 0.491, 0.209, 22],
        [-12, 0.5, 0.209, 18.83],
        [0, 0.5, 0.209, 17],
        *beats,
        [257, 0.48, 0.315, 2.53],
        [266, 0.362, 0.172, 2.22],
        [271, 0.424, 0.238, 2.1],
        [275, 0.502, 0.209, 2.083],
        [278, 0.513, 0.207, 2.02],
        [288, 0.527, 0.189, 1.33],
        [306, 0.588, 0.125, 0.65],
        [318, 0.633, 0.112, 0.63],
    ]
    acc = []
    for j, (row, nxt) in enumerate(zip(taps, taps[1:])):
        acc.append(row)
        if j in (0, 1) or j >= 17:
            continue
        f, x, y, z = row
        g, X, Y, Z = nxt
        delta = [
            0,
            0,
            -0.046,
            -0.024,
            -0.061,
            0.042,
            -0.037,
            0.018,
            -0.107,
            -0.043,
            0.052,
            -0.017,
            0.048,
            -0.032,
            -0.028,
            0.046,
            -0.024,
        ][j]
        acc.append(
            [
                f + (g - f) * 0.49,
                (x + X) * 0.5 + 0.014 * sin(j * 2.4),
                (y + Y) * 0.5 + delta,
                (z + Z) * 0.49,
            ]
        )
    acc.append(taps[-1])
    return curve(acc, True)


comet = motion()

delays = np.stack([np.linalg.norm(P - P[k], axis=1) for t, k in strikes])
ix = np.arange(len(strikes))
speeds = np.where(ix < 8, 0.46, 0.591)
timecode = np.array([t for t, k in strikes])
fronts = delays / speeds[:, None] + timecode[:, None]


def react(i):
    dt = i - fronts
    bright = np.exp(-((dt / 2.05) ** 2)) * np.exp(-delays * 0.179)
    after = np.exp(-((dt / 5.75) ** 2)) * np.exp(-delays * 0.168)
    br = bright.sum(0)
    aft = after.sum(0)
    pump = np.exp(-(((i - timecode) / 3.38) ** 2))
    strikes_only = pump @ np.exp(-(delays**2) / 1.55)
    br[cr] = aft[cr] = strikes_only[cr] = 0
    return br, aft, strikes_only


def spark(i, a):
    h, w = a.shape[:2]
    trail = slope(
        i,
        [
            (-20, 3),
            (0, 4),
            (10, 8),
            (160, 9),
            (227, 7),
            (242, 6),
            (259, 5),
            (272, 6),
            (275, 1),
            (281, 0),
        ],
    )
    u = i - np.linspace(0, trail, 54)
    pts = comet(u)
    pts = pts[:, :2]
    pts[:, 1] += h / w / 2 - 0.209375
    if i < 14:

        q = 1 - ramp((u + 1) / 7)
        pts += q[:, None] * np.array([-0.002413, 0.012085])
    power = slope(
        i,
        [
            (-20, 1.0),
            (180, 1.29),
            (241, 1.18),
            (265, 0.75),
            (274, 0.87),
            (275, 1.7),
            (278, 0.87),
            (281, 0),
        ],
    )
    size = slope(
        i,
        [
            (-20, 1.23),
            (-1, 1.17),
            (27, 0.97),
            (124, 1.07),
            (212, 1.24),
            (251, 1.49),
            (270, 1.23),
            (275, 1.69),
            (277, 2.16),
            (282, 1.36),
        ],
    )
    kick = np.exp(-(((i - timecode) / 1.87) ** 2)).sum()
    return flame(
        a,
        pts,
        i + 432,
        size + 0.45 * kick,
        power + 0.54 * kick,
        e(-1, 5, i) * (1.0 - 0.24 * kick),
        1.2,
        (i + 432) * 0.018,
        1.35,
    )
