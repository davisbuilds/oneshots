"""Linear defocus, finite shutter from ray distance and camera poses, optical finish."""

from glass import *
import time

sys.path.insert(0, str(D.parent / "clockwork"))
import finish
from functools import lru_cache

base = np.loadtxt(D / "lens.dat").astype("f")


@lru_cache(3)
def grid(h, w):
    y, x = np.ogrid[:h, :w]
    return ((x + 0.5 - w * 0.5) / w).astype("f"), ((h * 0.5 - y - 0.5) / w).astype("f")


def shutter(a, d, i):
    h, w = d.shape
    X, Y = grid(h, w)
    c = base[i]
    x = X / c[13]
    y = Y / c[13]
    dz = d / np.sqrt(1 + x * x + y * y)

    def project(j):
        b = base[j]
        dv = c[:3] - b[:3]

        def column(v):
            return dv @ v + dz * ((c[3:6] @ v) + x * (c[6:9] @ v) + y * (c[9:12] @ v))

        z = b[13] / np.maximum(column(b[3:6]), 0.1)
        return column(b[6:9]) * z, column(b[9:12]) * z

    j = max(0, i - 1)
    k = min(len(base) - 1, i + 1)
    x1, y1 = project(j)
    x2, y2 = project(k)
    vx = (x2 - x1) * (w / (k - j))
    vy = (y2 - y1) * (-w / (k - j))
    span = np.minimum(0.412, 49 / np.sqrt(vx * vx + vy * vy + 0.0001))
    vx *= span
    vy *= span
    u = (X + 0.5) * w - 0.5
    v = h * 0.5 - 0.5 - Y * w
    n = 4 if np.max(abs(vx)) + np.max(abs(vy)) < 22 else 8
    out = a.copy()
    for j in range(1, n + 1):
        for r in (-1.0, 1.0):
            t = j * r / (n * 2 + 1)
            out += cv2.remap(
                a, u + t * vx, v + t * vy, cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT_101
            )
    return out / (2 * n + 1)


def frame(i, src="stage", slow=True):
    a, d, m, F, width = finish.raw(i, "../flight/" + src)
    h, w = d.shape
    s = w / 1920
    x, y = grid(h, w)
    ap = slope(
        i,
        [
            (0, 0.061),
            (45, 0.065),
            (86, 0.075),
            (112, 0.159),
            (140, 0.139),
            (188, 0.128),
            (216, 0.037),
            (250, 0.091),
            (294, 0.11),
            (335, 0.067),
            (350, 0.081),
            (369, 0.091),
            (390, 0.033),
            (412, 0.012),
            (431, 0.004),
        ],
    )
    coc = np.abs((d - F) / np.maximum(0.3, d)) * np.float32(w * ap / width)
    coc = np.minimum(coc, 26 * s)
    for k in [1.4, 4, 11.3, 26]:
        weight = ramp((coc / (k * s) - 0.29) / 0.85)
        if weight.max() < 0.003:
            continue
        weight = blur(weight, k * 0.62 * s)
        a += (blur(a, k * s) - a) * weight[:, :, None]
    if slow and i >= 40:
        a = shutter(a, d, i)

    lookup = [
        (0, 0.72),
        (47, 0.69),
        (75, 0.64),
        (102, 0.62),
        (120, 0.78),
        (142, 0.74),
        (179, 0.62),
        (218, 0.57),
        (235, 0.58),
        (260, 0.74),
        (291, 0.85),
        (327, 0.97),
        (347, 1.02),
        (366, 0.81),
        (379, 0.67),
        (399, 0.71),
        (424, 0.63),
    ]
    m = np.float32(slope(i, lookup))
    a *= m
    ev = 1 - np.minimum(0.77, 0.45 * ((2 * x) ** 2 + 0.48 * (4.776 * y) ** 2) ** 1.39)
    a *= ev[:, :, None]
    a += np.array([0.00027, 0.00098, 0.00261], dtype="f")
    b = np.maximum(a - 0.47, 0)
    a += 0.089 * blur(b, 3.7 * s) + 0.073 * blur(b, 17 * s) + 0.047 * blur(b, 64 * s)
    a += 0.041 * cv2.GaussianBlur(b, (0, 0), 22 * s, sigmaY=1.1 * s)
    a = np.maximum(a, 0)
    a = (a / (a + 0.487)) ** 0.587 * 296.0 - 12.0
    return np.clip(a, 0, 255).astype("uint8")[:, :, ::-1].copy()


def place(i, im):
    c = base[i]
    tail = slope(
        i,
        [
            (0, 0),
            (47, 0),
            (54, 0.9),
            (62, 1),
            (74, 1.42),
            (97, 1.5),
            (109, 1.17),
            (130, 1.06),
            (148, 0.51),
            (174, 1.17),
            (190, 0.8),
            (213, 0.57),
            (222, 0.78),
            (249, 1.0),
            (270, 1.28),
            (285, 1.15),
            (312, 1.16),
            (340, 0.8),
            (345, 0.42),
            (351, 1.05),
            (369, 1.3),
            (386, 0.54),
            (407, 0.27),
            (420, 0.0),
        ],
    )
    size = slope(
        i,
        [
            (0, 1.12),
            (42, 0.78),
            (48, 1.25),
            (60, 1.02),
            (82, 0.885),
            (112, 1.01),
            (158, 1.18),
            (180, 1.23),
            (213, 1.28),
            (229, 1.15),
            (275, 1.05),
            (291, 1.14),
            (308, 0.99),
            (335, 1.31),
            (350, 1.32),
            (362, 1.15),
            (381, 1.19),
            (390, 1.56),
            (420, 1.32),
            (431, 1.11),
        ],
    )
    heat = e(26, 48, i) ** 1.8
    if i in (152, 153):
        heat *= 0.04 if i == 152 else 0.136
    for f in (48, 64, 76, 99, 148, 161, 181, 216, 256, 272, 283, 300, 340, 350, 365, 386, 406):
        size += 0.43 * exp(-(((i - f) / 1.66) ** 2))
        heat += 0.21 * exp(-(((i - f) / 1.31) ** 2))
    t = i - np.linspace(
        0,
        slope(
            i,
            [
                (0, 4),
                (50, 5),
                (66, 14),
                (90, 15),
                (114, 9),
                (137, 7),
                (205, 7),
                (216, 4),
                (244, 10),
                (287, 9),
                (312, 9),
                (347, 6),
                (365, 9),
                (382, 4),
                (429, 4),
            ],
        ),
        53,
    )
    pts = np.stack([np.interp(t, np.arange(len(base)), col) for col in base[:, 14:17].T], 1) - c[:3]
    z = np.maximum(pts @ c[3:6], 0.2)
    trail = np.stack(
        [
            0.5 + c[13] * (pts @ c[6:9]) / z,
            im.shape[0] / (im.shape[1] * 2) - c[13] * (pts @ c[9:12]) / z,
        ],
        1,
    )
    return flame(im, trail, i, size, heat, tail, 1.27, i * 0.018, 0.97)


if __name__ == "__main__":
    start = int(sys.argv[1])
    for i in range(start, start + 12):
        dst = D / "rgb" / f"{i}.jpg"
        jpeg(dst, frame(i), 99)
        assert img(dst).shape == (804, 1920, 3)
        (D / "stage" / f"{i}.raw").unlink()
