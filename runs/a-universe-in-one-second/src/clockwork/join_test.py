"""Web to scratch by way of the native long-form camera."""

from bookends import *
from pathlib import Path
import json
import subprocess as sp
import bookends

_mirror = bookends.mirror


def bindsky():
    @lru_cache(maxsize=2)
    def sky(i, w, h):
        a = cv2.imread(str(base / "renders/Return-handles01" / f"{min(i,1934)}.png"))
        if a.shape[:2] != (h, w):
            a = cv2.resize(a, (w, h), interpolation=cv2.INTER_AREA)
        return decode(a)

    def curved(a, line, t):
        old = bookends.sky
        try:
            bookends.sky = lambda w, h: sky(1920 + t, w, h)
            return _mirror(a, line, t)
        finally:
            bookends.sky = old

    bookends.mirror = curved
