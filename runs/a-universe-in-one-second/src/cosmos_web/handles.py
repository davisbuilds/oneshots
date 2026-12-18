"""Carry the field's 3D pullback into the first fourteen frames on glass."""

from pathlib import Path
import math, drift, recede
from drift import smooth, root
from multiprocessing import Pool


def extension(i):
    j = max(0, min(i - 1920, 14))
    t = 1 + (j - j * j / 28) / 336
    z = 0.061 * (1.0 / 0.061) ** (
        (0.34 * t + 0.66 * smooth(t)) * (1 + 0.68 * math.sin(2.74 * t) * (1.0 - t))
    )
    theta = 0.34 * (1 - smooth(t)) - 0.115 * math.sin(math.pi * t)
    dx = 0.019 * math.sin(t * math.pi)
    dy = 0.027 * math.sin(t * 2 * math.pi)
    return (1.0, z, theta, dx, dy, 0.0)


if __name__ == "__main__":
    here = Path(__file__).resolve().parent
    recede.out = root / "renders" / "Return-handles01"
    recede.protect(
        recede.out,
        [
            Path(__file__),
            here / "recede.py",
            here / "drift.py",
            here / "light.cpp",
            root / "cosmos_v2" / "grade.py",
            root / "renders" / "Disc-v01" / "version.txt",
        ],
    )
    assert drift.cam(1920) == extension(1920)
    drift.cam = recede.cam = extension
    with Pool(2) as pool:
        pool.map(recede.render, range(1920, 1935), 1)
