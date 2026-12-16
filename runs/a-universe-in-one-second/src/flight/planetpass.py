from run_ice import *
from glass import *
from functools import lru_cache

sys.path.insert(0, str(D.parent / "master"))
from color import stage


def level(im):
    return np.clip(im, 0, 255).astype("uint8")


def scatter(im):
    h, w = im.shape[:2]
    bright = cv2.subtract(im, (172, 172, 172, 0)).astype("f")
    a = blur(bright, w / 305) * 0.38 + blur(bright, w / 73) * 0.27
    return cv2.add(im, level(a))


def transit(i, a):
    if i < 939 or i > 970:
        return a
    h, w = a.shape[:2]
    k = e(939, 955, i) * e(970, 955, i)

    s = 864 if w > 900 else w
    v = 2 * round(h * s / w / 2)
    matte = np.zeros((v, s, 3), "uint8")
    matte[:] = (0, 255, 0)
    hero(i, matte)
    mask = (matte[:, :, 1] != 255).astype("f")
    if mask.max() == 0:
        return a
    matte[mask == 0] = 0

    def easeby(b):
        r = 1.42 + 4 * k
        b = cv2.GaussianBlur(b, (0, 0), r * 1.81, sigmaY=r * 0.414)
        return cv2.resize(b, (w, h), interpolation=cv2.INTER_LINEAR)

    alpha = easeby(mask)
    chip = easeby(matte.astype("f"))
    chip *= np.array([1.0, 0.94, 0.841], dtype="f")
    return level(a * (1 - alpha[:, :, None]) + chip)


def plate(i, w=1920):
    if i < 956:
        b = img(R / "Nursery-v01" / f"{i-720:04}.png")
        if w < 1920:
            b = cv2.resize(b, (w, 2 * round(w / 4.78)), interpolation=cv2.INTER_AREA)
        if i >= 747:
            b = paint(i, b)
        if i >= 775:
            b = scatter(b)
    else:
        a = img(R / "Horizon-v02" / f"{max(0,i-960):04}.png")
        b = stage(a, i)
        if w < 1920:
            b = cv2.resize(b, (w, 2 * round(w / 4.78)), interpolation=cv2.INTER_AREA)
    if i >= 866:
        b = mist(i, b)
    return b


if __name__ == "__main__":
    folder = D / "saturn"
    folder.mkdir(exist_ok=True)
    import time

    for i in range(747, 989):
        p = folder / f"{i}.jpg"
        if p.exists():
            continue
        t = time.monotonic()
        a = plate(i)
        jpeg(p, a, 98)
        if i % 4 == 0:
            print(i, round(time.monotonic() - t, 3), flush=True)
