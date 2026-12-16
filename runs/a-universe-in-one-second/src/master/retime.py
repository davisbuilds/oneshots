"""Piecewise monotone map. Film files use frame 0. Rig and master Blender timelines use frame 1."""

import math
from bisect import bisect_right

anchors = [
    (0, 1),
    (39, 40),
    (48, 49),
    (57, 58),
    (207, 136),
    (216, 145),
    (225, 154),
    (375, 232),
    (384, 241),
    (393, 250),
    (711, 328),
    (720, 337),
    (729, 346),
    (2055, 424),
    (2064, 433),
    (2073, 442),
    (2087, 480),
]


def rig_frame(f):
    if f <= 0:
        return 1
    if f >= 2087:
        return 480
    i = bisect_right([j[0] for j in anchors], f) - 1

    def slope(j):
        a, b = anchors[j]
        u, v = anchors[j + 1]
        return (v - b) / (u - a)

    def velocity(j):
        if j == 0:
            return slope(0)
        if j == len(anchors) - 1:
            return 0
        return 2 / (1 / slope(j - 1) + 1 / slope(j))

    x, y = anchors[i]
    w, z = anchors[i + 1]
    t = (f - x) / (w - x)
    return (
        y
        + (z - y) * t * t * (3 - 2 * t)
        + t * (1 - t) * (w - x) * ((1 - t) * velocity(i) - t * velocity(i + 1))
    )


def beat(f):
    a = (rig_frame(f) - 1) / 96
    return math.floor(a) + 0.5 + 0.5 * max(-1, min(1, 9 * math.sin(math.pi * ((a % 1) - 0.5))))


def sweep(f):
    return -18.0 - 1.2 * beat(f)


def check():
    assert all(abs(rig_frame(u) - v) < 1e-5 for u, v in anchors)
    assert all(rig_frame(i / 8) <= rig_frame((i + 1) / 8) for i in range(2159 * 8))
    moments = [48, 216, 384, 720, 2064]
    assert all(abs(beat(j) - (i + 0.5)) < 1e-6 for i, j in enumerate(moments))
    assert sweep(0) == -18 and sweep(2087) == -24
    return moments


if __name__ == "__main__":
    print(check())
