from fall import *
import ctypes as ct

ice = ct.CDLL(str(D / "ice.so"))
ice.tumble.argtypes = [ct.c_void_p, ct.c_int, ct.c_int] + [ct.c_float] * 8 + [ct.c_int, ct.c_float]
ice.tumble.restype = None


def tumble(out, i, x, y, rad, ell, a, t, b, j, master=False):
    h, w = out.shape[:2]
    if x + rad < 0 or y + rad < 0 or x - rad > 1 or y - rad > h / w or j < 0.00001:
        return
    ice.tumble(out.ctypes.data, w, h, x, y, rad, ell, a, t, b, j, int(master), i)


@lru_cache(1)
def rocks():
    rng = np.random.default_rng(61143)
    n = 21830
    x, y, z = rng.uniform([-12, -0.14, -4], [12, 0.14, 15], (n, 3)).T
    r = np.clip(0.00072 * (1 + rng.pareto(1.37, n)), 0, 0.113)
    b = rng.uniform(0, 2 * pi, (n, 4))
    y += (r * 0.13 + rng.normal(0, 0.064, n)) * (1 + r * 4.0)
    return x, y, z, r, b


def mist(i, im):
    if i < 864 or i > 987:
        return im
    h, w = im.shape[:2]
    sc = w / 1920
    x, y, z, r, b = rocks()
    u = (i - 884) / 72
    forward = 2.13 * u + 4.63 * u**2
    dep = z - forward
    pitch = -0.047 + 0.051 * u - 0.021 * sin(u * pi)
    spread = e(866, 928, i) * e(988, 958, i)
    X = x + 0.51 * np.sin(b[:, 0]) + 0.43 * u + u * u
    Y = y + 0.82 * (1.0 - e(866, 942, i)) - 0.11 * e(938, 979, i)
    Z = np.maximum(0.005, dep)
    xx = 0.44 + X * 0.879 / Z
    yy = 0.211 + Y * 0.879 / Z + pitch + 0.138 * (xx - 0.5) * e(962, 894, i)
    rr = 0.86 * r / Z
    ok = (dep > 0.071) & (xx >= -rr) & (xx <= 1 + rr) & (yy >= -rr) & (yy <= h / w + rr)
    sup = spread * ramp((dep - 0.071) / 0.15) * ramp((9.5 - dep) / 3.1)
    indexes = np.where(ok & (rr * w < 4.3) & (sup > 0.001))[0]
    layer = np.zeros((h, w), "f")
    for j in indexes:
        u0, v0 = xx[j] * w, yy[j] * w
        gain = sup[j] * min(1.0, rr[j] * w) ** 1.45 * (0.78 + 0.21 * sin(b[j, 3] + i * 0.47))
        i0 = (int(16 * u0), int(16 * v0))
        cv2.circle(layer, i0, int(max(0.54, rr[j] * w * 0.714) * 16), float(gain), -1, 16, 4)
    dust = blur(layer, 0.64 * sc) + 0.84 * blur(layer, 3.5 * sc)
    im = cv2.add(
        im,
        (np.maximum(0, dust)[:, :, None] * np.array([105, 157, 210], "f"))
        .clip(0, 255)
        .astype("uint8"),
    )
    for j in np.where(ok & (rr * w > 4.29) & (sup > 0.002))[0]:
        tumble(
            im,
            i,
            xx[j],
            yy[j],
            rr[j],
            0.574 + 0.331 * sin(b[j, 2]) ** 2,
            b[j, 0] + i * 0.021,
            b[j, 1] + i * 0.017,
            j % 126,
            sup[j],
        )
    for j, (peak, d, v, a, size, ang, fac) in enumerate(
        [
            (889, 0.437, 0.295, 0.008, 0.029, 0.32, 0.62),
            (908, 0.841, 0.263, 0.009, 0.039, 0.5, 0.6),
            (929, 0.203, 0.252, -0.019, 0.067, 1.2, 0.74),
            (931, 0.764, 0.222, 0.023, 0.102, 1.2, 0.69),
            (943, 0.122, 0.16, -0.036, 0.139, 0.71, 0.8),
            (947, 0.881, 0.263, 0.03, 0.141, 0.982, 0.77),
            (962, 0.624, 0.158, 0.022, 0.081, 0.262, 0.72),
            (970, 0.129, 0.13, -0.02, 0.103, 0.121, 0.81),
            (971, 0.912, 0.198, 0.016, 0.064, 0.91, 0.871),
        ]
    ):
        dt = i - peak
        rad = size * 1.51 ** (dt / 11.0)
        k = e(-35, -13, dt) * e(19, 9, dt) * e(989, 953, i)
        tumble(
            im,
            i,
            d + a * dt,
            v + 0.004 * dt,
            rad,
            fac,
            ang + 0.038 * dt,
            1.28 + 0.043 * dt,
            j + 18,
            k,
        )
    return im


def hero(i, im):

    if not 921 <= i <= 973:
        return im
    dt = i - 956
    sz = slope(
        dt,
        [
            (-35, 0.01),
            (-22, 0.12),
            (-16, 0.21),
            (-10, 0.38),
            (-6, 0.66),
            (-3, 0.986),
            (0, 1.39),
            (6, 1.6),
            (17, 1.8),
        ],
    )

    pos = 0.53 - dt * 0.104 * (1.0 + 0.36 * math.tanh(dt * 0.23))
    tumble(
        im,
        i,
        pos,
        0.217 - 0.009 * dt,
        sz,
        0.876,
        1.03 + 0.014 * dt,
        1.7 - 0.009 * dt,
        27,
        1.0,
        True,
    )
    return im
