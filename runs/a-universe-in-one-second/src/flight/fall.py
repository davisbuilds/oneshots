from glass import *
from functools import lru_cache
from scipy.interpolate import PchipInterpolator, CubicSpline
import ctypes

dll = ctypes.CDLL(str(D / "ring.so"))
dll.ring.argtypes = [ctypes.c_void_p, ctypes.c_int, ctypes.c_int] + [ctypes.c_float] * 9
dll.ring.restype = None


def spline(rows, soft=False):
    a = np.array(rows)
    return (CubicSpline if soft else PchipInterpolator)(a[:, 0], a[:, 1:], axis=0)


camera = spline(
    [
        (747, 158, 37, 0.198, -0.033, 0.72, 0),
        (769, 71, 20, 0.179, -0.016, 0.685, 0),
        (795, 27, 8.5, 0.136, -0.023, 0.55, 0),
        (827, 12, 4.41, 0.064, -0.001, 0.41, 0),
        (854, 7.16, 2.184, -0.068, -0.017, 0.263, 0),
        (882, 4.85, 0.957, -0.162, -0.018, 0.175, 0.036),
        (902, 3.58, 0.41, -0.193, -0.027, 0.11, 0.17),
        (924, 2.78, 0.159, -0.199, -0.015, 0.127, 0.436),
        (940, 2.374, 0.048, -0.163, 0.031, 0.24, 0.82),
        (951, 2.211, 0.012, -0.111, 0.059, 0.143, 1.052),
        (961, 2.11, 0.006, -0.079, 0.08, 0.05, 1.26),
    ]
)


def paint(i, img):
    h, w = img.shape[:2]
    sc = w / 1920
    A, B, x, y, r, t = camera(i)
    dll.ring(img.ctypes.data, w, h, A, B, x, y, r, t, float(i - 770), e(747, 791, i), 0.972)
    return img


def ring(i, w=1920):
    back = img(R / "Nursery-v01" / f"{i-720:04}.png")
    if w != 1920:
        back = cv2.resize(back, (w, round(w / 4.78) * 2), interpolation=cv2.INTER_AREA)
    return paint(i, back)
