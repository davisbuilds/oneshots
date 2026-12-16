from pathlib import Path
import numpy as np, sys, os, struct

import cv2

cv2.setNumThreads(1)
base = Path(__file__).resolve().parent.parent


def raw(i, folder):
    p = base / "renders" / folder / f"{i}.raw"
    with p.open("rb") as f:
        w, h, focus, width = struct.unpack("iiff", f.read(16))
        arr = np.fromfile(f, np.uint16).reshape(h, w, 5).astype("f") * (1.0 / 65535)
    c = arr[:, :, :3] ** 2
    return c / np.maximum(0.0001, 1 - c), arr[:, :, 3] * 100.0, arr[:, :, 4], focus, width


def blur(a, r):
    h, w = a.shape[:2]
    k = max(1, int(r / 3))
    if k > 1:
        return cv2.resize(
            cv2.GaussianBlur(
                cv2.resize(a, (w // k, h // k), interpolation=cv2.INTER_AREA), (0, 0), r / k
            ),
            (w, h),
            interpolation=cv2.INTER_CUBIC,
        )
    return cv2.GaussianBlur(a, (0, 0), max(0.01, r))


def ease(x):
    u = np.clip(x, 0, 1)
    return u * u * (3.0 - 2.0 * u)


def make(i, folder="Wlayout"):
    a, depth, scratch, focus, width = raw(i, folder)
    h, w = a.shape[:2]
    scale = w / 1440
    y, x = np.ogrid[-1 : 1 : complex(h), -1 : 1 : complex(w)]
    vignette = np.maximum(0.09, 1 - 0.44 * (x**2 + 0.54 * y**2) ** 1.46).astype("f")
    aperture = (
        0.018
        if i < 61 or i >= 1920
        else (0.008 if 360 <= i < 432 else (0.0035 if 210 <= i < 288 else 0.042))
    )
    coc = np.abs(depth - focus) * aperture * w / width / np.maximum(depth, 0.2)
    coc = np.minimum(coc, 11 * scale)
    if i >= 1920:
        coc = coc * (1 - scratch)
    for radius in (1.35, 4.2, 11.0):
        weight = ease((coc - (radius * 0.18) * scale) / (0.82 * radius * scale))

        if 144 <= i < 210 and folder == "Watch-native01":
            weight = cv2.GaussianBlur(weight, (0, 0), radius * scale * 0.64)
        a += (blur(a, radius * scale) - a) * weight[:, :, None]
    k = 1.01 if i < 61 or i >= 1920 else 0.93
    a = a * k
    b = np.maximum(a - 0.39, 0)
    a += 0.105 * blur(b, 2.7 * scale) + 0.085 * blur(b, 12 * scale) + 0.054 * blur(b, 46 * scale)
    a += cv2.GaussianBlur(b, (0, 0), 17 * scale, sigmaY=scale) * 0.074
    a = np.maximum(0, a) * vignette[:, :, None]
    a = a / (a + 0.41)
    a = a**0.573 * 297 - 19
    return np.clip(a, 0, 255).astype("uint8")[:, :, ::-1]
