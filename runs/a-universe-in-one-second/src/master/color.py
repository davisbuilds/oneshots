"""Small SDR trim for detail just off black, with pinned blacks and whites."""

import numpy as np, cv2


def ramp(t):
    u = max(0.0, min(1.0, t))
    return u * u * (3.0 - 2.0 * u)


def stage(a, i):
    if 925 < i < 1110:
        amount = 0.303 * ramp((i - 925) / 30) * (1 - ramp((i - 1005) / 105))
        pivot = 59.0
    elif 1662 < i < 1858:
        amount = 0.33 * ramp((i - 1662) / 87) * (1 - ramp((i - 1788) / 70))
        pivot = 96.0
    else:
        return a
    x = np.arange(256, dtype="f")
    table = np.clip(x * (1.0 + amount * np.exp(-((x / pivot) ** 1.7))) + 0.5, 0, 255).astype(
        "uint8"
    )
    return cv2.LUT(a, table)
