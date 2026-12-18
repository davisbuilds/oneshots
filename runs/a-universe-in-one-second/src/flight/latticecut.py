from turn import *
from lattice import *
from glass import *
from turn import params as camera_params

gate = e


def tracer(i, w=1920, mode=1):

    t = i / 287.0
    h = round(w / 4.78) * 2
    sc = w / 1560
    if w == 1920:
        h = 804

    def project(coords):
        Q = (coords - eye) @ M
        d = Q[:, 2].clip(0.001)
        x, y = Q[:, 0] * lens / d + w * (0.5 + ox), h * 0.5 + w * oy - Q[:, 1] * lens / d
        return x, y, Q[:, 2]

    ease = lambda x: (lambda y: y * y * (3 - 2 * y))(np.clip(x, 0, 1))

    t1 = ease(i / 287)
    eye, M, r, ox, oy = camera_params(i)
    lens = w * 0.727
    br, aft, strike = react(i)
    pulse = 0.72 * br + 0.238 * aft + 0.93 * strike

    p0 = np.exp(-(((i - fronts) / 3.08) ** 2))
    rel = i - fronts
    ix = np.arange(len(strikes))
    wave = (np.sin(rel * 0.811) * p0 * np.exp(-0.23 * delays)).T @ np.stack(
        [np.sin(ix * 1.6), np.cos(ix * 1.6), np.ones(len(ix))], 1
    )
    Q = P + np.sin(phase + 24 * t) * 0.012 + 0.152 * wave
    Q[cr] = 0.0
    awake = gate(275, 281, i)
    idle = gate(174, 247, i)
    bounce = math.exp(-(((i - 275.0) / 1.12) ** 2))
    swell = math.exp(-(((i - 286.0) / 5.3) ** 2))
    pos = np.array(project(Q)).T
    X, Y, Z = pos.T
    fog = np.zeros((h, w, 3), np.float32)
    light = np.zeros_like(fog)

    def scatter(coords, energy):
        x, y, d = project(coords)
        keep = (d > 0.18) & (d < 28) & (x >= 0) & (y >= 0) & (x < w - 1) & (y < h - 1)
        x, y = x[keep], y[keep]
        u, v = x.astype(int), y.astype(int)
        energy = energy[keep].astype(np.float32)
        for dx, dy, alpha in [
            (0, 0, (1 - x + u) * (1 - y + v)),
            (1, 0, (x - u) * (1 - y + v)),
            (0, 1, (1 - x + u) * (y - v)),
            (1, 1, (x - u) * (y - v)),
        ]:
            np.add.at(light, (v + dy, u + dx), energy * alpha[:, None])

    Xd, Yd, Zd = project(dust)
    keep = (Zd > 1) & (Xd >= 0) & (Yd >= 0) & (Xd < w - 2) & (Yd < h - 2)
    scatter(
        dust[keep],
        (intens[keep] * np.exp(-np.abs(Zd[keep] - r) * 0.175) * 0.47)[:, None] * [0.85, 1, 1.5],
    )

    mask = (
        (np.minimum(Z[I], Z[J]) > 0.18)
        & (np.maximum(X[I], X[J]) >= 0)
        & (np.minimum(X[I], X[J]) < w)
        & (np.maximum(Y[I], Y[J]) >= 0)
        & (np.minimum(Y[I], Y[J]) < h)
        & (Z[I] < r + 13.0)
    )
    U = I[mask]
    V = J[mask]
    cols = np.array([[0.066, 0.483, 1.0], [1.04, 0.507, 0.14], [1.0, 0.053, 0.024]], np.float32)
    strand = cols[G[U]] * 0.55 + cols[G[V]] * 0.4
    strand[G[U] == 2] = [1.5, 0.106, 0.023]
    strand += np.minimum(1.0, pulse[U, None]) * [0.221, 0.429, 0.321]
    gain = np.exp(-0.45 * np.abs(Z[U] - r)) * (
        0.064 + 0.032 * np.sin(8 * t + phase[U, 0]) + 1.45 * pulse[U] + 0.21 * pulse[V]
    )
    gain[G[U] == 2] = 0.064 + 0.27 * (1 - idle) + 0.52 * awake

    tr = np.random.default_rng(1478)
    n = 135 if mode == 0 else 225
    u = np.linspace(0.04, 0.96, n)[None, :, None]
    size = 0.022 + 0.032 * np.sin(pi * u) ** 2

    ix = np.flatnonzero(mask)
    off = filaments(n)
    path = Q[U, None] * (1 - u) + Q[V, None] * u + off[0][ix] * size
    gain = gain[:, None] * strand
    scat = gain[:, None, :] * (0.07 + off[1][ix]) * 2.47 * sc * (145 / n)
    scatter(path.reshape(-1, 3), scat.reshape(-1, 3))

    A = np.array([0.217, 0.15, 0.272])[G] * (1 + 0.194 * br + 0.14 * strike)
    A[cr] *= (
        1.0
        + 0.072 * bounce
        - 0.083 * math.exp(-(((i - 279.0) / 2.3) ** 2))
        + 0.44 * gate(281, 298, i)
    )
    rad = lens * A / Z.clip(0.01)
    F = np.abs(lens * (Z - r) / Z.clip(0.025) / r) * (0.066 + 0.009 * t1) + 0.48
    bound = rad * 1.53 + F * 2 + 3
    which = np.where(
        (Z > 0.105) & (Z < r + 24) & (X > -bound) & (X < w + bound) & (Y > -bound) & (Y < h + bound)
    )[0]
    brightest = []
    for k in which[np.argsort(Z[which])[::-1]]:
        x, y, d = X[k], Y[k], Z[k]
        radius = rad[k]
        b = bound[k]
        if radius > 440 * sc and k != cr:
            continue

        deep = np.exp(-0.29 * abs(d - r)) * ease((d - 0.3) / 1.27) if k != cr else 1.0
        if k != cr and r < 5:
            deep *= 0.26 + 0.74 * ease((r - 1.1) / 3.9)
        deep *= ease((deep - 0.015) / 0.04)
        if deep < 0.003:
            continue
        a0, b0, c0, d0 = (
            max(int(x - b), 0),
            min(int(x + b + 1), w),
            max(int(y - b), 0),
            min(int(y + b + 1), h),
        )
        if b0 <= a0 or d0 <= c0:
            continue
        xx = ((np.arange(a0, b0, dtype=np.float32) - x) / radius)[None, :]
        yy = ((np.arange(c0, d0, dtype=np.float32) - y) / radius)[:, None]
        g = G[k]
        df = F[k] / radius
        q2 = xx**2 + yy**2
        q = np.sqrt(q2)
        rim = 0.22 * np.exp(-(((q - 1) / (0.055 + df)) ** 2)) * (0.055 / (0.055 + df))
        glow = 0.19 * np.exp(-(q2) / (0.775 + df**2))
        shell = (
            np.exp(-((q - 1) ** 2) / (0.003 + df * df))
            * (0.047 / (0.047 + df))
            * (0.55 + 0.74 * (xx - yy)).clip(0.08, 1.6)
        )
        inner = np.exp(-q2 / (0.024 + df**2)) * 0.024 / (0.024 + df**2)
        dot = 0.006 / (0.006 + df * df) * np.exp(-q2 / (0.006 + df * df))
        edge = (
            0.011
            / (0.011 + df * df)
            * np.exp(-((xx + 0.583) ** 2 + (yy + 0.598) ** 2) / (0.011 + df * df))
        )
        power = deep * (0.71 + 0.25 * np.sin(phase[k, 0]) + pulse[k] * 5.27)
        col = cols[g] + np.float32(min(pulse[k], 1)) * np.array([0.27, 0.37, 0.66], dtype="f")
        if g != 2:

            u = min(1.0, br[k] + strike[k])
            if u > 0.008:
                shell += (
                    np.exp(-((q - 1.144 - 0.24 * u) ** 2) / (0.0029 + df**2))
                    * (0.27 * u)
                    * (0.046 / (0.046 + df))
                )
                inner += u * 0.242 * np.exp(-q2 / 0.459)
            power *= 1.0 - 0.58 * idle * (1.0 - awake)
        if g == 2:
            power = 0.82 - 0.638 * idle + 2.91 * awake + 0.435 * bounce + 3.13 * swell
            col = np.array([1.0, 0.032 + 0.224 * awake, 0.015 + 0.078 * awake], np.float32)
            dot *= 1.0 - 0.89 * idle * (1 - awake)
            inner *= 1.0 - 0.981 * idle * (1 - awake)
            rim *= 0.88 + idle
            shell *= 1.0 + 1.57 * idle
            shell += 0.41 * idle * np.exp(-(((q - 0.98) / (0.016 + df)) ** 2))
            edge *= 0.56 + 0.52 * idle
            shell += (
                np.exp(
                    -((q - 0.639 - 0.033 * np.cos(np.arctan2(yy, xx) * 4.0 + t * 10)) ** 2)
                    / (0.00024 + df * df)
                )
                * 0.16
            )
            glow += 0.21 * np.exp(-q2 / 0.32)
        if g == 2:

            a2 = np.arctan2(yy, xx)
            noise = fields(xx, yy, t)
            noise += 0.38 * np.sin(23 * q + 7 * noise + 0.8 * np.cos(9 * a2 + 7 * t) + t * 14)
            glow *= np.maximum(0.015, 1 + 0.68 * noise * ease((i - 109) / 118))
            glow += idle * (0.107 + 0.04 * noise) * np.exp(-q2 / 0.44)
            rim *= 1 + 0.25 * noise
            shell += (
                np.exp(-((q - 0.81 - 0.067 * np.sin(a2 * 5 + t * 8) - 0.034 * noise) ** 2) / 0.0023)
                * 0.101
                * ease((i - 189) / 64)
            )
        p = ((shell + rim + glow) * 0.68 + inner * 2.9) * power
        light[c0:d0, a0:b0] += p[..., None] * col + (dot * 3.7 + edge * 0.95)[..., None] * power * (
            col * 0.4 + 0.6
        )
        if power > 1.71 and radius > 7:
            brightest.append(k)

    def blur(img, sig):
        downs = max(1, int(sig / 4))
        if downs > 1:
            return cv2.resize(
                cv2.GaussianBlur(
                    cv2.resize(img, (w // downs, h // downs), interpolation=cv2.INTER_AREA),
                    (0, 0),
                    sig / downs,
                ),
                (w, h),
                interpolation=cv2.INTER_LINEAR,
            )
        return cv2.GaussianBlur(img, (0, 0), sig)

    params = np.random.default_rng(2064)
    k = 125000
    ang = params.uniform(0, 2 * pi, k)
    pitch = params.normal(0, 0.104, k)
    u = params.random(k)
    rad = (
        0.29
        + params.normal(0, 0.004, k)
        + 0.105 * u
        + 0.015 * np.sin(ang * 3 + 9 * u + t * 11)
        + 0.005 * np.sin(ang * 17 + t * 8)
    )
    ang += t * 1.35
    pts = np.c_[
        np.cos(ang) * rad,
        np.sin(ang) * rad,
        rad * (pitch + 0.065 * np.cos(ang * 2 + u * 7 + t * 16)),
    ]
    phi = 1.71 - 0.6 * t
    z = pts[:, 2] * np.cos(phi) + pts[:, 1] * np.sin(phi)
    pts[:, 1] = pts[:, 1] * np.cos(phi) - pts[:, 2] * np.sin(phi)
    pts[:, 2] = z
    count = np.clip(sc**1.5 * (r**-1.9) * 0.68, 0.00005, 0.96)
    rgb = np.where((u > 0.77)[:, None], [1.1, 0.391, 0.064], [1, 0.055, 0.026])
    gg = (params.pareto(1.46, k).clip(0, 15) + 0.065) * count
    scatter(pts, rgb * gg[:, None] * (0.7 - 0.51 * idle + 1.8 * awake))

    axis = P[J[I == cr]]
    au = unit(axis)
    pkk = orbcloud(au)
    amount = 0.67 * ease((i - 109) / 83) * (1 - ease((i - 196) / 53)) + 0.61 * awake
    if amount > 0:
        orbit, bright = pkk
        scatter(
            orbit * (1 + 0.014 * math.sin(i / 17)),
            bright * amount * (0.28 + min(3.0, (4 / r) ** 1.5)) * sc**1.55,
        )

    light = blur(light, 0.54)
    out = (
        light
        + blur(light, 3.3 * sc) * 0.63
        + blur(light, 17 * sc) * 0.53
        + blur(light, 65 * sc) * 0.44
    )
    out += cv2.GaussianBlur(np.maximum(light - 0.6, 0), (0, 0), 47 * sc, sigmaY=1.35 * sc) * 0.44

    y, x = np.ogrid[-1 : 1 : complex(h), -1 : 1 : complex(w)]
    out = out * (1 - 0.30 * x * x - 0.25 * y * y).astype("float32")[:, :, None]
    out = 1 - np.exp(-np.maximum(out, 0) * (1.193 - 0.18 * gate(4, 28, i)))
    out = (np.power(out, 0.82) * 277 - 7.0).clip(0, 255)
    out += np.random.default_rng(1304 + int(i)).normal(0, 1.3, (h, w, 1)).astype(np.float32)
    return out[:, :, ::-1].clip(0, 255).astype(np.uint8)


if __name__ == "__main__":
    if len(sys.argv) > 1:
        for i in map(int, sys.argv[1:]):
            a = tracer(i, 960, 0)
            jpeg(D / "inspect" / f"ion{i}.jpg", spark(i, a))
    else:
        for j in range(409, 741):
            d = D / "ions" / f"{j}.jpg"
            d.parent.mkdir(exist_ok=True)
            if d.is_file():
                continue
            jpeg(d, tracer(j - 432), 99)
            if j % 12 == 0:
                print(j, flush=True)
