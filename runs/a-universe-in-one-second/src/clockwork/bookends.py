"""Composites driven by the scratch and depth passes, plus the closing card."""

from finish import *
from functools import lru_cache
from PIL import Image, ImageDraw, ImageFont
import math


@lru_cache(maxsize=4)
def fields(w, h):
    y, x = np.mgrid[0:h, 0:w].astype("f")
    return x, y


def decode(a):
    return (a.astype("f") / 255.0) ** 2


def encode(a):
    return np.minimum(255, 255 * np.sqrt(np.maximum(0, a)) + 0.5).astype("uint8")


@lru_cache(maxsize=2)
def sky(w, h):
    a = cv2.imread(str(base / "renders/Bookends-v01/Sky.png"))
    if a.shape[:2] != (h, w):
        a = cv2.resize(a, (w, h), interpolation=cv2.INTER_AREA)
    return decode(a)


def raywarp(x, y, t):

    u = ease((t - 27) / 111)
    z = ease(t / 138)
    w = 0.41 * (7.47 / 0.41) ** u * (0.81 + 0.19 * z)
    roll = -1.42 + 0.23 * (1 - u)
    d = np.array([3.891, -1.494, 49.6])
    d = d / np.linalg.norm(d)
    r = np.cross(-d, [0.0, 0.0, 1.0])
    r /= np.linalg.norm(r)
    q = np.cross(r, -d)
    side = np.cos(roll) * r + np.sin(roll) * q
    vert = np.cos(roll) * q - np.sin(roll) * r
    cx = 14.011 + 0.463 * u
    cy = -5.734 + 0.202 * u

    x0 = cx + w * (x * float(side[0]) - y * float(vert[0]))
    y0 = cy + w * (x * float(side[1]) - y * float(vert[1]))
    m = 0.00522 + 0.00000684 * (x0 * x0 + y0 * y0)
    nx = x0 * m - cx * (0.00522 + 0.00000684 * (cx * cx + cy * cy))
    ny = y0 * m - cy * (0.00522 + 0.00000684 * (cx * cx + cy * cy))
    return 2.0 * (float(side[0]) * nx + float(side[1]) * ny), -2.0 * (
        float(vert[0]) * nx + float(vert[1]) * ny
    )


def mirror(a, line, t):
    h, w = a.shape[:2]
    s = w / 1920
    if t > 100:
        return a
    X, Y = fields(w, h)
    x = (X - w * 0.5) / w
    y = (Y - h * 0.5) / w
    bend = ease(t / 46)
    gx, gy = raywarp(x, y, t)

    r = 4.8 + 14 * (1 - ease((t - 22) / 56))

    sigma = r * s
    m = math.ceil(sigma * 4)
    g = cv2.getGaussianKernel(2 * m + 1, sigma, cv2.CV_32F)
    dg = g * (np.arange(-m, m + 1, dtype="f")[:, None] * np.float32(8 * 0.32 / sigma))
    mask = cv2.sepFilter2D(line, -1, g, g)
    nx = cv2.sepFilter2D(line, -1, dg, g)
    ny = cv2.sepFilter2D(line, -1, g, dg)
    cx = (gx * 0.72 + 0.012 * nx) * bend
    cy = (gy * 0.72 + 0.012 * ny) * bend
    u = ease((t - 25) / 55)
    twist = 0.008 * u + 0.013 * bend
    px = X + w * (cx + 0.081 * u - y * twist)
    py = Y + w * (cy - 0.017 * u + x * twist)
    c = sky(w, h)
    proj = cv2.remap(
        c, px.astype("f"), py.astype("f"), cv2.INTER_CUBIC, borderMode=cv2.BORDER_REFLECT_101
    )
    proj = np.maximum(0, proj)
    focus = ease((t - 21) / 39)
    b = blur(proj, 0.16 + s * (5 * focus + 14.1 * u))
    proj = proj * (1 - focus) + b * focus
    glint = np.exp(-(((x - 0.125 + (t - 26) * 0.0095) / 0.023) ** 2)) * ease((t - 8) / 23)

    rim = np.maximum(0, -ny * 0.98 - nx * 0.37)
    tint = np.array([0.60, 0.85, 1], dtype="f")
    flare = (glint * rim)[:, :, None] * tint * 1.14
    plate = decode(a)

    if t < 64:
        plate += (blur(plate, s * 7.5) - plate) * float(1 - ease((t - 32) / 32))
    reveal = ease((t - 14) / 54)
    base = (0.71 * reveal + 0.29 * ease((t - 45) / 48)) ** 1.6

    mix = (
        plate * base
        + proj * (1.0 - ease((t - 18) / 57))
        + 0.063 * (bend * (1 - u) * mask)[:, :, None] * plate
        + flare
    )
    mix += blur(flare, 8.1 * s) * 0.369 + blur(flare, 26 * s) * 0.21
    return encode(mix)


def face(a, i):

    h, w = a.shape[:2]
    if i > 48:
        return a
    X, Y = fields(w, h)
    x = X / w
    y = Y / w
    front = 1.0 - ease((x + 0.39 * y - 0.27 - i * 0.03) / 0.73)
    factor = (0.053 + 0.947 * ease(i / 31)) * 0.91 + 0.09 * front
    return encode(decode(a) * factor[:, :, None])


def breach(a, i):

    h, w = a.shape[:2]
    X, Y = fields(w, h)
    x = X / w - 0.5
    y = (Y - h / 2) / w
    r = np.hypot(x, y)
    t = (i - 419) / 32.0
    q = ease(t)
    a = decode(a)

    u = (X - 0.5 * w) * (0.72 + 0.28 * q) + 0.5 * w
    v = (Y - 0.5 * h) * (0.72 + 0.28 * q) + 0.5 * h
    if i > 431:
        a = blur(a, (i - 431) * w * 0.00084)
        a = cv2.remap(
            a,
            (X - 0.5 * w) * (1.0 - 0.019 * (i - 431)) + 0.5 * w,
            (Y - 0.5 * h) * (1.0 - 0.019 * (i - 431)) + 0.5 * h,
            cv2.INTER_LINEAR,
            borderMode=cv2.BORDER_REPLICATE,
        )
    b = cv2.imread(str(base / "renders/Lattice-v02" / f"{max(0,i-432):04}.png"))
    if b.shape[:2] != (h, w):
        b = cv2.resize(b, (w, h), interpolation=cv2.INTER_AREA)
    energy = decode(b)
    power = cv2.remap(energy, u.astype("f"), v.astype("f"), cv2.INTER_LINEAR)
    f = ease((t - 0.03 - 0.42 * r) / 0.675)
    wave = np.exp(-(((t - 0.36 - 0.52 * r) / 0.095) ** 2))
    b = power * (0.09 + 0.91 * q) + blur(power, w * 0.005) * (0.66 * (1.0 - q))
    caustic = (
        np.exp(-(((y - 0.22 * x + 0.011) / 0.011) ** 2)) * np.exp(-(((x + 0.009) / 0.148) ** 2))
    )[:, :, None]
    return encode(
        a * (1 - f[:, :, None]) ** 1.52
        + b * f[:, :, None]
        + caustic * np.array([0.093, 0.18, 0.74], dtype="f") * wave[:, :, None]
    )


@lru_cache(maxsize=4)
def card(w, h):

    k = 4
    out = Image.new("RGB", (w * k, h * k))

    def line(text, face, px, cy, colour, tracking=0):
        em = w * k / 1920
        font = ImageFont.truetype("/usr/share/fonts/" + face, round(em * px))
        mask = Image.new("L", out.size)
        draw = ImageDraw.Draw(mask)
        x = y = round(em * 30)
        if not tracking:
            draw.text((x, y), text, font=font, fill=255)
        else:
            for c in text:
                draw.text((round(x), y), c, font=font, fill=255)
                x += font.getlength(c) + tracking * em
        tile = mask.crop(mask.getbbox())
        ox = (w * k - tile.width) // 2
        oy = round(h * k * 0.5 + cy * em - tile.height * 0.5)
        out.paste(colour, (ox, oy, ox + tile.width, oy + tile.height), tile)

    line("One second.", "opentype/urw-base35/P052-Roman.otf", 84, -39, (247, 237, 215))
    line(
        "made by GPT-6.3 Astra",
        "truetype/open-sans/OpenSans-Regular.ttf",
        35,
        47,
        (222, 194, 149),
        0.85,
    )
    return np.asarray(out.resize((w, h), Image.Resampling.LANCZOS), dtype="uint8")[
        :, :, ::-1
    ].copy()


def frame(i, folder="Watch-proxy01"):
    if i >= 2088:
        w = 848 if "proxy" in folder else 1920
        h = 804 if w == 1920 else round(w / 4.78) * 2
        if 2096 <= i < 2148:
            return card(w, h)
        return np.zeros((h, w, 3), dtype=np.uint8)
    if 419 <= i < 451:
        return breach(make(min(431, i), folder), i)
    a = make(i, folder)
    if i < 61:
        return face(a, i)
    if 1920 <= i < 2021:
        return mirror(a, raw(i, folder)[2], i - 1920)
    return a
