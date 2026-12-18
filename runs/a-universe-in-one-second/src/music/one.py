"""ONE  |  A 90-second original score. All sounds are generated here, at 48 kHz."""

import os, sys, math

os.environ["OPENBLAS_NUM_THREADS"] = "1"
from pathlib import Path
import numpy as np
from scipy import signal as sp
from scipy.io import wavfile
from math import pi

root = Path(__file__).resolve().parent
target = root / "one-v01"
target.mkdir(exist_ok=True)
R = 48000
N = 90 * R
W = 2 * pi


def hz(m):
    return 440 * 2 ** ((m - 69) / 12.0)


rng = np.random.default_rng(42242)


def ease(x):
    u = np.clip(x, 0.0, 1.0)
    return u * u * (3.0 - 2.0 * u)


def clock(dur, rate=R):
    return np.arange(round(rate * dur), dtype="f") / rate


def init():
    return np.zeros((N, 2), dtype="f")


def noise(x, lo=60, hi=8000, rate=R):
    y = rng.standard_normal(len(x), dtype="f")
    f = sp.butter(2, [lo, hi], fs=rate, btype="bandpass", output="sos")
    y = sp.sosfilt(f, y).astype("f")
    return y / np.std(y)


def send(buf, start, source, amplitude, pan=0):
    i = round(R * start)
    m = min(len(source), N - i)
    if m <= 0:
        return
    a = source[:m] * amplitude
    k = max(0, -i)
    buf[i + k : i + m, 0] += a[k:] * (0.5 - 0.49 * pan) ** 0.5
    buf[i + k : i + m, 1] += a[k:] * (0.5 + 0.49 * pan) ** 0.5


def verb(a, decay, wet, delay=0.037, cut=6400, bottom=139):

    x = clock(decay * 1.82)
    t = np.maximum(0, x - delay)
    out = a.copy()
    for side in (0, 1):
        y = noise(x, bottom, cut) * np.exp(-t * 5.85 / decay)
        y += 0.54 * noise(x, bottom, 2341) * np.exp(-t * 3.96 / decay)
        y *= ease((x - delay) / 0.016) * np.minimum(1, 0.08 + 0.93 * ease((x - delay) / 0.077))
        y /= np.linalg.norm(y)
        for j in range(11):
            n = int((delay + rng.uniform(0.0, 0.061)) * R)
            y[n] += rng.choice([-0.1, 0.1]) * 0.69
        ch = 0.78 * a[:, side] + 0.22 * a[:, 1 - side]
        out[:, side] += wet * sp.oaconvolve(ch, y)[:N]
    return out


def filtered(a, hz, kind="lowpass", order=2):
    return sp.sosfilt(sp.butter(order, hz, kind, fs=R, output="sos"), a, axis=0).astype("f")


def pluck(buf, start, m, vol, pan=0, decay=1.0, tone="glass"):
    f = hz(m)
    x = clock(4.7 * decay)
    if tone == "glass":
        spec = [
            (1, 1, 1.0),
            (1.0028, 0.32, 1.35),
            (2.011, 0.44, 2.1),
            (3.013, 0.234, 1.7),
            (3.751, 0.143, 3.1),
            (6.17, 0.049, 3.5),
        ]
        rise = 0.006
    elif tone == "wire":
        spec = [
            (1, 0.89, 1.0),
            (1.003, 0.35, 1.22),
            (2.0004, 0.45, 1.74),
            (3.002, 0.34, 2.18),
            (4.004, 0.21, 1.8),
            (5.02, 0.12, 2.93),
            (6.04, 0.086, 2.27),
        ]
        rise = 0.013
    else:
        spec = [
            (1, 0.96, 1.0),
            (0.997, 0.55, 1.25),
            (2.001, 0.46, 1.95),
            (3.004, 0.26, 2.43),
            (3.999, 0.14, 2.81),
            (5.02, 0.12, 2.81),
        ]
        rise = 0.009
    envelope = ease(x / rise) * ease((x[-1] - x) / 0.18)
    q = np.zeros_like(x)
    for n, a, k in spec:
        q += a * np.sin(W * n * f * x + rng.uniform(-0.26, 0.26)) * np.exp(-(x * k / decay))
    q += noise(x, 420, 3290) * 0.041 * np.exp(-x * 29)
    send(buf, start, q * envelope, vol, pan)


def escapement(buf, at, vol, pitch, pan):

    x = clock(0.68)
    for offset, energy, base in [
        (0, 1.0, pitch),
        (0.0118, 0.48, pitch * 1.49),
        (0.0246, 0.3, pitch * 0.704),
    ]:
        q = noise(x, 2250, 13900) * 0.35 * np.exp(-x * 380)
        q += noise(x, 330, 4600) * 0.62 * np.exp(-x * 133)
        for j, (mul, amp, d) in enumerate(
            [
                (1, 0.34, 0.015),
                (1.52, 0.28, 0.028),
                (2.737, 0.11, 0.017),
                (0.213, 0.26, 0.026),
                (4.83, 0.074, 0.014),
            ]
        ):
            q += (
                np.sin(W * (base * mul * x + 0.035 * np.sin(1250 * x) * np.exp(-x * 100)))
                * amp
                * np.exp(-x / d)
            )
        env = ease(x / 0.000122) * ease((x[-1] - x) / 0.1)
        send(buf, at + offset, env * q, vol * energy, pan)


def low(buf, at, m, vol, dur=2.1, impact=1.0):
    f = hz(m)
    x = clock(dur)
    y = W * (x * f + 1.34 * impact * (1 - np.exp(-47 * x)) + f * 0.024 * (1 - np.exp(-2 * x)))
    z = np.sin(y) + 0.4 * np.sin(2 * y + 0.12) + 0.16 * np.sin(3 * y + 0.7) * np.exp(-2 * x)
    z += noise(x, 60, 225) * 0.24 * impact * np.exp(-17 * x)
    z = np.tanh(z * 1.29)
    env = ease(x / 0.014) * np.exp(-x * 4.2 / dur) * ease((dur - x) / 0.36)
    send(buf, at, z * env, vol)


def air(buf, at, dur, vol, pan=0, chime=False):
    x = clock(dur + 0.92)
    for side in [-1, 1]:
        f = 0.25 + 0.75 * ease(x / dur)
        y = (
            0.55 * noise(x, 95, 445)
            + 0.24 * noise(x, 378, 1487) * f
            + 0.106 * noise(x, 2322, 13966) * f * f
        )
        if chime:
            y += 0.22 * np.sin(W * (hz(75 + side * 0.03) * x + 8 * np.sin(x * 0.8))) * f * f
        env = (
            ease(x / dur) ** 2
            * ease((dur + 0.92 - x) / 0.92)
            * (0.94 + 0.06 * np.sin(9.13 * x + side))
        )
        send(buf, at - dur, y * env, vol, pan * 0.47 + 0.48 * side)


def bow(buf, at, duration, m, vol, pan=0, rise=1.0, release=1.2, voice="silk", level=0.0):

    rate = 12000
    f = hz(m)
    x = clock(duration, rate)
    env = ease(x / rise) * ease((duration - x) / release)
    env *= 0.79 + 0.21 * np.sin(pi * x / duration) ** 2
    if voice == "silk":
        coeff = [0.89, 0.48, 0.32, 0.161, 0.134, 0.086, 0.066, 0.031, 0.027, 0.017, 0.009]
    elif voice == "wind":
        coeff = [1, 0.41, 0.086, 0.044, 0.038, 0.013]
    elif voice == "celli":
        coeff = [0.65, 0.73, 0.63, 0.53, 0.26, 0.14, 0.07, 0.036, 0.024, 0.01]
    elif voice == "brass":
        coeff = [0.91, 0.66, 0.47, 0.33, 0.205, 0.137, 0.061, 0.03]
    elif voice == "ice":
        coeff = [1, 0.158, 0.21, 0.036, 0.01, 0.046]
    else:
        coeff = [1.0, 0.32, 0.12, 0.041]
    for side in (-1, 1):
        acc = np.zeros_like(x)
        for chair in range(3):
            phi = rng.random() * W
            delta = side * rng.uniform(0.0006, 0.0025) + rng.uniform(-0.00175, 0.00175)
            ph = W * (
                f * (1.0 + delta) * x
                + 0.00046 * f * np.sin(x * rng.uniform(1.22, 2.65) + phi)
                + 0.000109 * f * np.sin(x * rng.uniform(24.0, 34.0) + phi) * ease(x / 0.52)
            )
            ph += phi + f * 0.0022 * np.exp(-x * 6.3)
            amp = (
                0.72 + 0.18 * np.sin(x * rng.uniform(2.1, 3.5) + phi) + 0.1 * np.sin(x * 9.37 + phi)
            )
            q = np.zeros_like(x)
            for n, g in enumerate(coeff, 1):
                if f * n > 5300:
                    break
                q += (
                    np.sin(ph * n + phi * n * 0.47)
                    * g
                    * (
                        amp
                        if n == 1
                        else (0.35 + 0.65 * amp) * (0.43 + 0.57 * env) ** min(3, n - 1)
                    )
                )
            acc += q
        acc += 0.044 * noise(x, 776, 4120, rate) * np.sqrt(env)
        acc *= env
        wav = sp.resample_poly(acc, 4, 1).astype("f")
        send(buf, at, wav, vol * 0.316, pan * 0.64 + side * 0.354)


def ensemble(buf, at, dur, notes, g, rise, release, tone="silk", splay=0.12):
    for j, m in enumerate(notes):
        pan = [-0.45, 0.49, -0.62, 0.32, 0.68, -0.74, 0.17, -0.21][j % 8]
        shift = rng.uniform(0, splay)
        bow(
            buf,
            at + shift,
            dur - shift,
            m,
            g * ([1, 0.82, 0.7, 0.64, 0.52, 0.42, 0.38, 0.32][j % 8]),
            pan,
            rise,
            release,
            tone,
        )


def stem(name, buf):
    buf = filtered(buf, 23, "highpass")
    buf[: round(0.02 * R)] *= ease(clock(0.02) / 0.02)[:, None]
    if name != "Mechanism":
        buf[80 * R :] = 0
        buf[78 * R : 80 * R] *= ease(1 - clock(2) / 2)[:, None]
    print(
        name,
        "rms",
        round(float(np.mean(buf * buf) ** 0.5), 5),
        "peak",
        round(float(abs(buf).max()), 4),
        flush=True,
    )
    wavfile.write(target / (name + ".wav"), R, buf.astype("float32"))


def mechanism():
    s = init()
    for t, p, pan, v in [
        (2, 1184, -0.08, 0.68),
        (9, 1051, -0.18, 0.71),
        (16, 1374, 0.21, 0.85),
        (30, 1160, 0, 0.62),
    ]:
        escapement(s, t, v, p, pan)

    for j, at in enumerate(
        [
            0.71,
            1.31,
            2.132,
            5.47,
            6.59,
            7.36,
            8.63,
            9.14,
            9.42,
            12.23,
            12.97,
            14.15,
            15.38,
            15.78,
            16.31,
            16.76,
        ]
    ):
        x = clock(0.26)
        v = 0.058 + 0.08 * rng.random()
        send(
            s,
            at,
            ease(x / 0.0007) * np.exp(-x * 72) * noise(x, 2184, 8960),
            v,
            rng.uniform(-0.64, 0.64),
        )
    for j in (1.1, 4.0, 6.42, 10.24, 12.4, 14.22):
        x = clock(1.6)
        y = noise(x, 913, 3308) * np.sin(6.56 * x) ** 2 + noise(x, 162, 332)
        send(s, j, ease(x / 0.31) * ease((1.6 - x) / 1.26) * y, 0.006, 0.52 * math.sin(j))
    s = verb(s, 0.89, 0.123, 0.009)
    s[78 * R :] = 0
    escapement(s, 86, 0.98, 1271, 0)

    x = clock(0.65)
    send(
        s,
        86,
        np.sin(W * 246.94 * x) * np.exp(-x / 0.091) * ease(x / 0.002) * ease((0.65 - x) / 0.1),
        0.156,
    )
    stem("Mechanism", s)


def metal():
    s = init()

    for t, m, g, d, p in [
        (2, 75, 0.166, 2.48, -0.14),
        (5.31, 70, 0.094, 2.12, 0.18),
        (6.35, 63, 0.07, 2.32, -0.33),
        (9, 58, 0.15, 2.12, 0.06),
        (10.75, 65, 0.089, 1.4, -0.34),
        (12.01, 68, 0.092, 1.83, 0.33),
        (13.48, 70, 0.06, 1.64, -0.4),
        (14.08, 77, 0.071, 1.57, 0.31),
        (16, 75, 0.135, 2.61, -0.43),
        (16.031, 82, 0.136, 2.24, 0.41),
        (18.09, 87, 0.063, 2.61, 0.15),
        (19.64, 82, 0.052, 2.26, -0.29),
        (21.48, 77, 0.074, 1.49, 0.31),
        (22.42, 84, 0.069, 1.86, -0.57),
        (24, 89, 0.048, 2.51, 0.65),
        (25.38, 94, 0.041, 1.8, -0.4),
        (27.02, 89, 0.046, 2.32, 0.39),
        (30, 87, 0.075, 3.4, -0.14),
    ]:
        pluck(s, t, m, g, p, d, "glass")
    for j in range(29):
        t = 18.19 + 0.255 * j + 0.0028 * j * j
        pluck(
            s,
            t,
            [75, 82, 87, 89, 91, 94, 96, 101][j % 8],
            0.014 * (1 + math.sin(j * 1.75) * 0.42),
            0.87 * math.sin(j * 0.731),
            0.58,
            "glass",
        )

    for start, notes, vr, space in [
        (30.53, [75, 82, 87, 91, 94], 0.058, 0.448),
        (33.85, [74, 79, 82, 86], 0.06, 0.543),
        (36.79, [72, 75, 79, 82], 0.071, 0.68),
        (40.61, [62, 65, 70], 0.052, 1.31),
        (45.03, [67, 74, 79, 82], 0.089, 0.37),
        (48.21, [82, 79, 77, 75], 0.083, 0.61),
        (53.0, [63, 70, 75, 79, 82, 89], 0.096, 0.337),
        (55.71, [62, 65, 70, 74, 77, 82, 86], 0.088, 0.333),
        (58.32, [60, 63, 67, 70, 75, 79, 82], 0.091, 0.336),
        (61.07, [56, 63, 65, 68, 72, 75, 82], 0.11, 0.31),
        (63.77, [58, 65, 70, 72, 77, 82], 0.093, 0.331),
        (66.56, [63, 70, 75, 79, 82, 87], 0.075, 0.404),
        (70.12, [82, 79, 77, 75], 0.07, 0.48),
        (74.54, [70, 75], 0.056, 1.58),
    ]:
        for j, m in enumerate(notes):
            pluck(
                s,
                start + space * j + rng.uniform(-0.016, 0.016),
                m,
                vr * (0.85 + 0.26 * rng.random()),
                -0.68 * math.cos(j * 1.44 + start),
                1.89 if j == 0 else 1.24,
                "wire",
            )
    stem("Resonance", verb(s, 4.58, 0.532, 0.044, 7360, 381))


def effects():
    s = init()
    for moment, m, g, d, k in [
        (2, 27, 0.224, 3.3, 0.43),
        (6, 34, 0.115, 1.7, 0.46),
        (9, 27, 0.21, 3.9, 0.65),
        (16, 32, 0.264, 3.35, 0.76),
        (18, 39, 0.119, 3.04, 0.3),
        (22.38, 34, 0.132, 2.8, 0.34),
        (30, 27, 0.384, 6.9, 1.02),
        (34, 34, 0.128, 3.5, 0.25),
        (38.42, 24, 0.145, 2.6, 0.29),
        (40, 26, 0.106, 3.96, 0.19),
        (45.19, 31, 0.227, 3.47, 0.41),
        (48.46, 27, 0.339, 5.14, 0.64),
        (53, 27, 0.28, 3.95, 0.48),
        (55.69, 26, 0.231, 4.25, 0.51),
        (58.31, 24, 0.246, 3.46, 0.39),
        (61, 32, 0.23, 4.86, 0.48),
        (63.69, 34, 0.218, 3.2, 0.44),
        (66.48, 27, 0.308, 5.7, 0.65),
        (70.15, 34, 0.121, 4.05, 0.18),
    ]:
        low(s, moment, m, g, d, k)
    for k, (at, dur, vol) in enumerate(
        [
            (1.82, 1.7, 0.021),
            (5.89, 2.4, 0.038),
            (9, 1.95, 0.041),
            (12, 2.26, 0.035),
            (15.96, 2.47, 0.06),
            (18.1, 1.84, 0.048),
            (22.53, 2.96, 0.054),
            (29.84, 4.14, 0.076),
            (31.4, 1.13, 0.024),
            (34.19, 2.36, 0.042),
            (38.3, 2.4, 0.04),
            (40.28, 1.6, 0.025),
            (45.54, 3.06, 0.036),
            (48.33, 3.48, 0.069),
            (52.91, 3.02, 0.044),
            (56.11, 3.87, 0.029),
            (61, 4.41, 0.048),
            (66.48, 5.04, 0.058),
            (72, 4.33, 0.026),
        ]
    ):
        air(s, at, dur, vol, 0.61 * math.cos(k * 1.26), k in [4, 6, 7, 13])
    stem("Air and bass", verb(s, 3.1, 0.298, 0.051, 4190, 167))


def harmony():
    s = init()
    cues = [
        (0.06, 7.6, [39, 58], 0.06, 2.69, 3.01, "wind"),
        (4.01, 9.8, [46, 51, 65], 0.062, 3.54, 3.33, "wind"),
        (8.42, 5.72, [39, 58, 70], 0.058, 1.41, 1.79, "celli"),
        (11.1, 6.24, [44, 63, 68, 72], 0.049, 2.86, 1.62, "silk"),
        (15.23, 5.76, [32, 51, 58, 63], 0.082, 1.36, 2.63, "wind"),
        (17.27, 8.23, [63, 70, 75, 82], 0.057, 2.79, 2.69, "ice"),
        (19.02, 8.58, [46, 53, 58, 65], 0.056, 3.51, 3.08, "silk"),
        (22.23, 7.01, [48, 55, 63, 70, 75], 0.072, 1.99, 2.57, "wind"),
        (24.36, 6.72, [65, 70, 77, 82], 0.056, 3.34, 2.13, "silk"),
        (27.26, 7.69, [75, 82, 87], 0.064, 2.28, 2.67, "ice"),
        (29.73, 6.08, [27, 39, 46, 51], 0.14, 0.776, 2.29, "celli"),
        (29.92, 6.0, [55, 58, 65, 70, 75], 0.088, 1.71, 2.41, "silk"),
        (32.53, 6.25, [34, 46, 53, 62, 65, 70], 0.117, 2.35, 2.84, "wind"),
        (35.34, 5.2, [36, 48, 55, 63, 67], 0.096, 2.32, 1.41, "silk"),
        (36.92, 3.51, [39, 51, 58, 63], 0.088, 1.01, 1.79, "celli"),
        (38.26, 7.69, [38, 50, 57], 0.056, 2.88, 3.42, "wind"),
        (40.22, 9.58, [46, 53, 58, 65, 70], 0.059, 5.98, 3.47, "ice"),
        (42.34, 8.21, [43, 50, 55, 62, 70], 0.106, 3.5, 2.75, "silk"),
        (44.73, 6.16, [31, 43, 50, 58], 0.096, 1.31, 2.0, "celli"),
        (46.73, 8.38, [39, 46, 51, 55, 58, 65], 0.126, 2.31, 3.16, "brass"),
        (48.04, 6.18, [27, 39, 46, 51, 58], 0.146, 0.96, 1.66, "celli"),
        (47.29, 7.11, [63, 70, 75, 79, 82, 89], 0.101, 2.1, 2.1, "silk"),
        (50.97, 6.83, [32, 44, 51, 60, 63, 70], 0.14, 2.23, 2.08, "wind"),
        (52.38, 4.82, [44, 51, 56, 63, 67, 72], 0.121, 0.91, 1.89, "silk"),
        (54.8, 5.47, [34, 46, 53, 62, 65, 70], 0.118, 1.85, 2.07, "brass"),
        (57.53, 5.89, [36, 43, 48, 55, 58, 63, 67], 0.128, 1.65, 2.69, "celli"),
        (59.77, 5.72, [32, 44, 51, 60, 63, 67, 75], 0.128, 1.91, 2.29, "silk"),
        (62.3, 6.29, [34, 46, 53, 58, 65, 70, 74], 0.131, 2.25, 2.18, "brass"),
        (65.51, 7.33, [27, 39, 46, 55, 58, 63], 0.136, 1.42, 3.61, "wind"),
        (64.74, 8.66, [63, 70, 75, 79, 82], 0.101, 2.09, 3.95, "silk"),
        (69.18, 8.72, [46, 58, 65, 70], 0.069, 2.62, 4.23, "ice"),
        (71.94, 7.78, [51, 63, 75], 0.058, 2.78, 4.97, "wind"),
    ]
    for j, cue in enumerate(cues):
        ensemble(s, *cue)
        if j % 4 == 0:
            print("ensemble", cue[0], flush=True)
    stem("Chamber", verb(s, 5.12, 0.65, 0.034, 4841, 91))


def themes():
    s = init()

    for start, notes, pan, col, g in [
        (11.94, [(70, 2.07), (68, 1.55), (65, 1.43)], -0.48, "silk", 0.062),
        (21.66, [(75, 2.54), (70, 1.81), (72, 1.62), (77, 2.36)], 0.36, "ice", 0.06),
        (30.64, [(75, 2.61), (82, 1.91), (77, 1.58), (79, 1.76), (75, 2.29)], -0.34, "silk", 0.077),
        (
            43.82,
            [(70, 1.54), (74, 1.86), (77, 1.48), (82, 2.75), (79, 1.38), (77, 1.16), (75, 2.34)],
            -0.42,
            "silk",
            0.107,
        ),
        (
            52.84,
            [
                (75, 1.46),
                (79, 1.41),
                (82, 1.73),
                (86, 1.06),
                (87, 1.41),
                (82, 1.17),
                (80, 1.88),
                (79, 1.07),
                (77, 1.4),
                (74, 1.34),
                (75, 3.47),
            ],
            -0.63,
            "silk",
            0.109,
        ),
        (
            52.84,
            [
                (63, 2.67),
                (62, 1.24),
                (58, 1.32),
                (55, 1.32),
                (58, 1.32),
                (60, 2.66),
                (65, 1.26),
                (62, 1.38),
                (63, 3.98),
            ],
            0.61,
            "celli",
            0.088,
        ),
        (66.42, [(82, 2.93), (79, 1.64), (77, 1.88), (75, 3.75)], 0.48, "ice", 0.072),
    ]:
        t = start
        for m, d in notes:
            bow(s, t - 0.29, d + 0.66, m, g, pan, 0.55, 0.729, col)
            t += d
    stem("Counterpoint", verb(s, 4.97, 0.56, 0.052, 6200, 174))


def mix():
    s = init()
    gain = {
        "Mechanism": 1.0,
        "Resonance": 0.87,
        "Air and bass": 0.99,
        "Chamber": 0.85,
        "Counterpoint": 1.03,
    }
    for name, g in gain.items():
        rate, v = wavfile.read(target / (name + ".wav"))
        assert rate == R and v.shape == (N, 2)
        s += g * v
    t = clock(90)
    a = np.interp(
        t,
        [0, 7, 12, 16, 21, 27, 29.68, 30, 34, 39, 42, 46, 49, 51, 55, 61, 67, 71, 76, 80, 86, 90],
        [
            0.91,
            0.87,
            0.84,
            0.91,
            0.89,
            0.67,
            0.72,
            0.91,
            0.923,
            0.69,
            0.65,
            0.85,
            1.0,
            0.95,
            0.92,
            0.96,
            0.87,
            0.70,
            0.56,
            0,
            0.83,
            0.8,
        ],
    )
    s *= a[:, None]
    s = np.tanh(s * 1.17)
    s[:300] = s[:300] * ease(np.arange(300) / 300)[:, None]
    assert np.all(s[80 * R : 86 * R] == 0)
    s *= 0.81
    print("Mix RMS", np.mean(s * s) ** 0.5, "Peak", abs(s).max(), flush=True)
    wavfile.write(target / "One.wav", R, (s * 32767).astype("int16"))


if __name__ == "__main__":
    for job in sys.argv[1:] or ["mechanism", "metal", "effects", "harmony", "themes", "mix"]:
        globals()[job]()
