"""Dynamical coordinate units. The primary outer disk has radius one."""

import numpy as np, math, sys


def ease(x):
    x = max(0, min(1, x))
    return x * x * (3 - 2 * x)


def lens(i):
    t = (i - 1271) / 313
    c = ease(t / 0.99)
    s = ease(t * 1.22)

    g = ease(t) * 0.71 + 0.29 * ease(t * 1.5)
    k = 0.722 * (0.0146 / 0.061 / 0.722) ** g
    q = ease((t - 0.73) / 0.27)
    k *= 1 + 0.89 * q * (1 - t)
    x = 0.6261 + (0.668 - 0.6261) * s + 0.037 * math.sin(math.pi * s)
    y = 0.39 + (0.375 + 0.038 * 0.15 / 0.41875 - 0.39) * s + 0.058 * math.sin(math.pi * s)
    inc = 0.28 + 0.131 * c + 0.084 * math.sin(math.pi * c)
    angle = 0.332 + 0.379 * c
    phi = -0.246 - 0.344 * c
    return x, y, k, inc, angle, phi


def flyby(i, j=1416, h=0.0205, dist=1.098, ecc=1.68, beta=0.009, tilt=0.321):
    """Principal axes XY in the image plane and +Z toward observer."""
    c, s = math.cos(beta), math.sin(beta)
    x = np.array([-c, -s, 0.0]) * dist
    v = np.array([s * math.sin(tilt), -c * math.sin(tilt), -math.cos(tilt)]) * math.sqrt(
        1.53 * (ecc + 1) / dist
    )

    def a(p):
        return -1.53 * p / (p @ p + 0.139**2) ** 1.5

    dt = h * 0.25 * np.sign(i - j)
    for k in range(4 * abs(i - j)):
        v += a(x) * (0.5 * dt)
        x += v * dt
        v += a(x) * (0.5 * dt)
    return x, v


if __name__ == "__main__":
    for i in range(1272, 1585, 12):
        x, y, k, *_ = lens(i)
        r, v = flyby(i)
        print(i, np.round([x, y, k, x + r[0] * k, y - r[1] * k / 0.41875, k * 0.61], 3))
