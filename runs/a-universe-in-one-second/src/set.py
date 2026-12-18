import bpy, math, sys, os
import numpy as np
from math import sqrt, pi, cos, sin, atan2, tau, radians, exp
from mathutils import Vector
from pathlib import Path

D = Path(__file__).resolve().parent
s = bpy.context.scene
bpy.ops.wm.read_factory_settings(use_empty=True)
s = bpy.context.scene
s.render.engine = "CYCLES"
s.cycles.samples = 32
s.cycles.use_denoising = False
s.cycles.max_bounces = 6
s.cycles.diffuse_bounces = 1
s.cycles.glossy_bounces = 4
s.cycles.transmission_bounces = 6
s.cycles.sample_clamp_indirect = 6
s.cycles.use_adaptive_sampling = False
s.render.resolution_x = 1920
s.render.resolution_y = 804
s.render.resolution_percentage = 100
s.render.fps = 24
s.frame_start = 1
s.frame_end = 480
s.view_settings.view_transform = "AgX"
s.view_settings.look = "AgX - Medium High Contrast"
s.unit_settings.system = "METRIC"
s.unit_settings.scale_length = 0.001


def coll(name):
    global C
    C = bpy.data.collections.new(name)
    s.collection.children.link(C)
    return C


def obj(n, m, loc=(0, 0, 0), p=None):
    o = bpy.data.objects.new(n, m)
    C.objects.link(o)
    o.parent = p
    o.location = loc
    return o


def mesh(n, V, F, loc, m, b=0, p=None, smooth=False):
    d = bpy.data.meshes.new(n)
    d.from_pydata(V, [], F)
    d.update()
    o = obj(n, d, loc, p)
    if m:
        d.materials.append(m)
    if smooth:
        for f in d.polygons:
            f.use_smooth = True
    if b:
        x = o.modifiers.new("Polished chamfer", "BEVEL")
        x.width = b
        x.segments = 3
        x.limit_method = "ANGLE"
        x.angle_limit = radians(21)
        x.harden_normals = True
        x.use_clamp_overlap = False
        x = o.modifiers.new("Surface normals", "WEIGHTED_NORMAL")
        x.keep_sharp = True
    return o


def mat(n, c, mt, r, brush=0):
    m = bpy.data.materials.new(n)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*c, 1)
    b.inputs["Metallic"].default_value = mt
    b.inputs["Roughness"].default_value = r
    m.diffuse_color = (*c, 1)
    m.metallic = mt
    m.roughness = r
    if brush:
        t = m.node_tree
        N = t.nodes.new
        L = t.links.new
        coord = N("ShaderNodeTexCoord")
        coord.location = (-950, -120)
        scale = N("ShaderNodeVectorMath")
        scale.operation = "MULTIPLY"
        scale.location = (-760, -120)
        scale.inputs[1].default_value = (1, 1, 1) if brush == 1 else (1.6, 0.035, 0.8)
        L(coord.outputs["Object"], scale.inputs[0])
        noise = N("ShaderNodeTexNoise")
        noise.location = (-560, -120)
        noise.inputs["Scale"].default_value = 32 if brush == 1 else 23
        noise.inputs["Detail"].default_value = 2
        L(scale.outputs[0], noise.inputs[0])
        bump = N("ShaderNodeBump")
        bump.location = (-300, -120)
        bump.inputs["Strength"].default_value = 0.24 if brush == 1 else 0.15
        bump.inputs["Distance"].default_value = 0.003
        L(noise.outputs[0], bump.inputs["Height"])
        L(bump.outputs[0], b.inputs["Normal"])
        q = N("ShaderNodeMapRange")
        q.location = (-300, 190)
        q.inputs["To Min"].default_value = r - 0.085
        q.inputs["To Max"].default_value = r + 0.11
        L(noise.outputs[0], q.inputs[0])
        L(q.outputs[0], b.inputs["Roughness"])
    return m


gold = mat("18k · polished honey", (0.89, 0.49, 0.167), 1, 0.17)
satin = mat("18k · brushed", (0.77, 0.415, 0.118), 0.93, 0.29, 2)
champ = mat("Electrum", (0.95, 0.70, 0.41), 0.96, 0.19)
bronze = mat("Honey shadow", (0.38, 0.134, 0.033), 0.93, 0.26)
silver = mat("Rhodium highlights", (0.64, 0.71, 0.78), 1, 0.155)
steel = mat("Geneva · brushed", (0.255, 0.31, 0.38), 0.96, 0.32, 2)
slate = mat("Anthracite · microblasted", (0.061, 0.082, 0.11), 0.86, 0.34, 1)
basalt = mat("Plate · ruthenium", (0.023, 0.03, 0.044), 0.82, 0.37, 2)
dial = mat("Midnight blue", (0.008, 0.027, 0.054), 0.74, 0.34, 1)
black = mat("Inlay · ink", (0.002, 0.003, 0.006), 0.12, 0.34)
blue = mat("Tempered screws", (0.018, 0.082, 0.22), 0.93, 0.18)
ivory = mat("Lacquer · parchment", (0.93, 0.812, 0.59), 0.32, 0.28)
red = mat("Corundum · Cr³⁺", (0.43, 0.00002, 0.022), 0.125, 0.092)
bs = red.node_tree.nodes["Principled BSDF"]
bs.inputs["IOR"].default_value = 1.765
bs.inputs["Coat Weight"].default_value = 0.52
bs.inputs["Transmission Weight"].default_value = 0.68
bs.inputs["Emission Color"].default_value = (1, 0.0004, 0.017, 1)
bs.inputs["Emission Strength"].default_value = 0.025
crimson = mat("Ruby · pavilion", (0.56, 0.0006, 0.029), 0.76, 0.145)
bs = crimson.node_tree.nodes["Principled BSDF"]
bs.inputs["Emission Color"].default_value = (1, 0.001, 0.019, 1)
bs.inputs["Emission Strength"].default_value = 0.035


def polar(r, a):
    return (r * cos(a), r * sin(a))


def add(a, b):
    return (a[0] + b[0], a[1] + b[1])


def turn(x, y, a):
    return (x * cos(a) - y * sin(a), x * sin(a) + y * cos(a))


def ring(n, c, z, ri, ro, h, m, b=0.014, p=None, num=112, ci=(0, 0)):
    V = []
    F = []
    for i in range(num):
        a = tau * i / num
        for r, d, j in [
            (ro, -h / 2, (0, 0)),
            (ro, h / 2, (0, 0)),
            (ri, h / 2, ci),
            (ri, -h / 2, ci),
        ]:
            V.append((*add(polar(r, a), j), d))
    for i in range(num):
        for k in range(4):
            q = (k + 1) % 4
            F.append((4 * i + k, (4 * i + 4 + k) % len(V), (4 * i + 4 + q) % len(V), 4 * i + q))
    return mesh(n, V, F, (*c, z), m, b, p, True)


def poly(n, c, z, P, h, m, b=0, p=None, a=0):
    if (
        sum(x * P[(i + 1) % len(P)][1] - y * P[(i + 1) % len(P)][0] for i, (x, y) in enumerate(P))
        < 0
    ):
        P = P[::-1]
    t = len(P)
    o = mesh(
        n,
        [(x, y, e) for e in [-h / 2, h / 2] for x, y in P],
        [list(reversed(range(t))), list(range(t, 2 * t))]
        + [(i, (i + 1) % t, (i + 1) % t + t, i + t) for i in range(t)],
        (*c, z),
        m,
        b,
        p,
    )
    o.rotation_euler.z = a
    return o


def disk(n, c, z, r, h, m, b=0.01, p=None, num=80):
    o = poly(n, c, z, [polar(r, tau * i / num) for i in range(num)], h, m, b, p)
    for f in list(o.data.polygons)[2:]:
        f.use_smooth = True
    return o


def bar(n, c, z, l, w, h, m, b=0.012, p=None, a=0):
    return poly(
        n, c, z, [(-l / 2, -w / 2), (l / 2, -w / 2), (l / 2, w / 2), (-l / 2, w / 2)], h, m, b, p, a
    )


def line(n, pts, r, m, p=None):
    c = bpy.data.curves.new(n, "CURVE")
    c.dimensions = "3D"
    c.bevel_depth = r
    c.bevel_resolution = 2
    c.use_fill_caps = True
    sp = c.splines.new("POLY")
    sp.points.add(len(pts) - 1)
    for v, q in zip(sp.points, pts):
        v.co = (*q, 1)
    o = obj(n, c, p=p)
    o.data.materials.append(m)
    return o


def arc(n, c, z, r, w, m, a=-pi, d=pi, p=None, N=128):
    return line(n, [(*add(c, polar(r, a + (d - a) * i / N)), z) for i in range(N + 1)], w, m, p)


def screw(c, z, r=0.37, a=0, p=None):
    disk("Sink", c, z - 0.012, r * 1.2, 0.08, black, 0.01, p, 40)
    ring("Countersink", c, z + 0.016, r * 0.99, r * 1.17, 0.076, silver, 0.015, p, 48)
    disk("Fire-blue steel", c, z + 0.047, r, 0.116, blue, 0.035, p, 48)
    bar("Slot", c, z + 0.105, r * 1.86, r * 0.24, 0.012, black, 0.004, p, a)
    bar(
        "Slot · bevel",
        add(c, turn(0, 0.132 * r, a)),
        z + 0.108,
        r * 1.74,
        0.017,
        0.009,
        steel,
        0.003,
        p,
        a,
    )


def jewel(c, z, r=0.6, p=None):
    disk("Shadow seat", c, z - 0.022, r * 1.7, 0.082, black, 0.012, p)
    ring("Chaton", c, z + 0.006, r * 0.92, r * 1.62, 0.126, gold, 0.034, p)
    arc("Bright cut", c, z + 0.071, r * 1.43, 0.012, bronze, p=p)
    disk("Ruby · culet", c, z + 0.076, r, 0.047, crimson, 0.01, p)
    ring("Domed ruby bearing", c, z + 0.118, r * 0.24, r * 1.06, 0.145, red, 0.065, p, 80)
    disk("Steel pivot", c, z + 0.137, r * 0.23, 0.138, silver, 0.033, p, 48)


def drive(o, ex):
    d = o.driver_add("rotation_euler", 2).driver
    d.expression = ex


def mount(n, c, z=0, ex=None):
    o = obj(n, None, (*c, z))
    o.empty_display_type = "CIRCLE"
    o.empty_display_size = 0.50
    if ex:
        drive(o, ex)
    return o


def gear(g, z, R, N, spokes=5, shift=0, ma=satin):
    mod = 2 * R / N
    P = []
    for i in range(N):
        for u, j in [
            (-0.50, -1.17),
            (-0.32, -1.17),
            (-0.26, -0.63),
            (-0.178, 0.74),
            (-0.117, 1),
            (0.117, 1),
            (0.178, 0.74),
            (0.26, -0.63),
            (0.32, -1.17),
        ]:
            P.append(polar(R + mod * j, shift + tau * (i + u) / N))
    h = 0.285 if R > 1 else 0.61
    if spokes:
        t = len(P)
        inner = R - max(mod * 1.7, 0.48)
        V = []
        F = []
        for i, (x, y) in enumerate(P):
            for r, d in [
                (1, -1),
                (1, 1),
                (inner / sqrt(x * x + y * y), 1),
                (inner / sqrt(x * x + y * y), -1),
            ]:
                V.append((x * r, y * r, h * 0.5 * d))
            for k in range(4):
                q = (k + 1) % 4
                F.append(
                    (4 * i + k, (4 * i + 4 + k) % (4 * t), (4 * i + 4 + q) % (4 * t), 4 * i + q)
                )
        mesh("Cut wheel · %02d teeth" % N, V, F, (0, 0, z), ma, 0.012, g)
        for j in range(spokes):
            a = j * tau / spokes
            poly(
                "Flared spoke",
                (0, 0),
                z,
                [
                    (u * inner, v * R)
                    for u, v in [
                        (0.04, 0.086),
                        (0.31, 0.05),
                        (0.86, 0.039),
                        (1.016, 0.073),
                        (1.016, -0.073),
                        (0.86, -0.039),
                        (0.31, -0.05),
                        (0.04, -0.086),
                    ]
                ],
                0.263,
                ma,
                0.027,
                g,
                a,
            )
        disk("Boss", (0, 0), z, R * 0.21, 0.298, ma, 0.025, g)
        arc("Polished fillet", (0, 0), z + 0.144, inner + 0.047, 0.014, champ, p=g, N=180)
        arc("Turned recess", (0, 0), z + 0.144, inner + 0.11, 0.01, bronze, p=g, N=180)
    else:
        poly("Pinion · %02d leaves" % N, (0, 0), z, P, h, ma, 0.012, g)


def font(n, txt, c, z, sz, ma, a=0, spacing=1.05, roman=False):
    d = bpy.data.curves.new(n, "FONT")
    d.body = txt
    d.size = sz
    d.space_character = spacing
    d.align_x = "CENTER"
    d.align_y = "CENTER"
    d.extrude = 0.006
    d.bevel_depth = 0.002
    d.font = rom if roman else sans
    o = obj(n, d, (*c, z))
    d.materials.append(ma)
    o.rotation_euler.z = a
    return o


def loadfont(n):
    f = bpy.data.fonts.load("/usr/share/fonts/opentype/urw-base35/" + n + ".otf")
    f.pack()
    return f


rom = loadfont("P052-Roman")
sans = loadfont("NimbusSans-Regular")
O = (0, 0)
B = (4.15, -5.75)
E = (-5.45, -5.8)
F = (-7.36, -2.63)
T = (-5.7, 0.76)
A = (-1.26, -5.8)
coll("01   /   Case and winding crown")
disk("Caseback", O, -0.04, 18.6, 0.96, slate, 0.32, None, 256)
for r1, r2, z, h, matl, b in [
    (16.4, 19.1, 2.7, 5.4, steel, 0.48),
    (18.95, 19.25, 3.02, 2.6, slate, 0.11),
    (18.1, 19.4, 5.24, 0.74, champ, 0.15),
    (17.9, 19.1, 5.8, 0.7, slate, 0.15),
    (17.7, 18.78, 6.56, 1.18, silver, 0.21),
    (17.72, 18.5, 7.2, 0.43, gold, 0.15),
    (17.44, 18.19, 7.55, 0.6, slate, 0.175),
    (17.32, 17.72, 7.79, 0.35, champ, 0.085),
    (17.16, 17.32, 7.04, 1.6, bronze, 0.042),
]:
    ring("Concentric step", O, z, r1, r2, h, matl, b, num=320)
for i in range(240):
    a = i * tau / 240
    bar("Coin edge", polar(19.07, a), 5.97, 0.30, 0.23, 0.52, steel, 0.055, None, a)
for x, m, r, h in [
    (19.42, silver, 1.52, 1.46),
    (20.56, gold, 2.14, 1.34),
    (21.32, silver, 1.98, 0.34),
    (21.55, blue, 1.42, 0.26),
]:
    o = disk("Winding crown", (x, 0), 3, r, h, m, 0.085)
    o.rotation_euler.y = pi / 2
for i in range(36):
    a = i * tau / 36
    o = bar("Knurl", (20.58, 2.12 * cos(a)), 3 + 2.12 * sin(a), 1.24, 0.24, 0.22, champ, 0.05)
    o.rotation_euler.x = a
coll("02   /   Calibre 01  •  plates")
disk("Mainplate", O, 0.47, 16.2, 0.62, basalt, 0.13, None, 180)
for c, rad in [(B, 5.7), (T, 4.27), (E, 3.4), (F, 3.66), ((6.3, 2.74), 4.5)]:
    for i in range(22):
        arc("Perlage", c, 0.797 + i * 0.001, rad - 0.105 * i, 0.018, steel if i % 5 == 0 else slate)
for i in range(38):
    a = tau * i / 38
    c = add((0, -2.65), polar(12.44, a))
    disk("Spacer", c, 2.4, 0.28, 3.28, bronze, 0.045, None, 36)
coll("03   /   Barrel and going train")

step = "(0.5+floor((frame-1)/96)+0.5*max(-1,min(1,9*sin(pi*((frame-1)%96-48)/96))))"


def phase(u, v, phase0, teeth, leaves):
    a = atan2(v[1] - u[1], v[0] - u[0])
    return a + pi - (pi - teeth * (a - phase0)) / leaves


Rp = 0.42
Rc = math.dist(O, T) * 60 / 68
Rt = math.dist(T, F) - Rp
Rf = math.dist(F, E) / 1.1

w4 = pi / 150.0
w3 = -w4 / 8
wc = -w3 / 7.5
for c, r, n, z, w, top, name in [
    (O, Rc, 60, 1.37, wc, 7.5, "Centre"),
    (T, Rt, 48, 2.04, w3, 4.53, "Third"),
    (F, Rf, 60, 2.77, w4, 4.48, "Fourth"),
]:
    g = mount(name, c, ex=f"{w}*" + step)
    gear(g, z, r, n, 5, 0)
    disk("Tempered arbor", O, (top + 0.8) / 2, 0.176, top - 0.8, silver, 0.017, g)
    if c != O:
        u, q, N, Z = (O, Rc, 60, 1.37) if c == T else (T, Rt, 48, 2.04)
        gear(
            g,
            Z,
            q * (8 if c == T else 6) / N,
            8 if c == T else 6,
            0,
            phase(u, c, 0, N, 8 if c == T else 6),
            silver,
        )
        disk("Collar", O, z + 0.18, 0.52, 0.095, champ, 0.021, g)
        ring("Pinion collar", O, z + 0.3, 0.17, 0.335, 0.18, steel, 0.022, g)
R = (6.25, 2.71)
g = mount("Sunburst ratchet", R, ex="-.004*" + step)
gear(g, 2.666, 4.08, 68, 6, ma=steel)
disk("Ratchet inner", O, 2.63, 3.56, 0.3, slate, 0.08, g)
for i in range(60):
    a = tau * i / 60
    bar("Sunray", polar(2.3, a), 2.796, 2.21, 0.052, 0.032, steel, 0.009, g, a)
for r in [1.15, 1.256, 3.35, 3.486]:
    arc("Recess", O, 2.819, r, 0.018, champ, p=g, N=168)
disk("Spring barrel cap", O, 2.85, 1.016, 0.29, gold, 0.044, g)
screw(O, 3, 0.67, 0.8, g)
g = mount("Crown gear", (1.67, 5.46))
gear(g, 2.666, 1.262, 21, 4, ma=satin)
screw(O, 2.866, 0.45, 0.5, g)
coll("04   /   Swiss lever study  •  fork and jewels")
g = mount("Escape wheel · fifteen teeth", E, ex=f"{-pi/15}*" + step)
gear(g, 2.77, Rf / 10, 6, 0, phase(F, E, 0, 60, 6), silver)
disk("Escape staff", O, 2.891, 0.18, 3.83, silver, 0.025, g)
ring("Escape rim", O, 3.68, 1.92, 2.21, 0.23, champ, 0.034, g)
for j in range(5):
    a = j * tau / 5
    bar("Lightened arm", polar(1.04, a), 3.68, 1.83, 0.235, 0.215, champ, 0.024, g, a)
disk("Hub", O, 3.68, 0.449, 0.289, gold, 0.038, g)
for i in range(15):
    a = tau * i / 15
    poly(
        "Club tooth",
        O,
        3.68,
        [
            (2.12, -0.242),
            (2.35, -0.22),
            (2.735, -0.36),
            (2.87, -0.535),
            (2.98, -0.533),
            (2.968, -0.239),
            (2.456, 0.018),
            (2.12, 0.33),
        ],
        0.222,
        champ,
        0.011,
        g,
        a,
    )
disk("Staff collar", O, 3.91, 0.329, 0.19, silver, 0.033, g)
lever = mount("Pallet lever", A, ex=".115*max(-1,min(1,9*cos(pi*(frame-1)/96)))")
for v in [-1, 1]:
    P = [
        (-0.18, -0.13),
        (-0.71, 1.01),
        (-0.912, 1.624),
        (-0.885, 2.654),
        (-0.612, 2.81),
        (-0.465, 2.68),
        (-0.436, 1.77),
        (-0.19, 1.09),
        (0.206, 0.43),
        (0.33, 0.051),
    ]
    poly("Anchor", O, 3.685, [(x, y * v) for x, y in P], 0.355, steel, 0.046, lever)
    c, a = ((-1.29744, 2.49913), 0.76548) if v > 0 else ((-1.16, -2.17977), -0.365703)
    bar("Ruby · lower facets", c, 3.56, 0.995, 0.479, 0.24, crimson, 0.064, lever, a)
    bar("Pallet stone · Al₂O₃", c, 3.733, 1.008, 0.483, 0.372, red, 0.055, lever, a)
    for j in range(3):
        bar(
            "Pavilion",
            add(c, turn(-0.217 + j * 0.225, 0, a)),
            3.57,
            0.042,
            0.365,
            0.17,
            crimson,
            0.012,
            lever,
            a,
        )
    for y in [-0.172, 0.166]:
        bar("Facet", add(c, turn(0, y, a)), 3.578, 0.85, 0.025, 0.14, gold, 0.006, lever, a)
    bar(
        "Polished fork", (0.895, 0.473 * v), 3.68, 1.65, 0.216, 0.35, steel, 0.052, lever, 0.149 * v
    )
bar("Lever body", (0.309, 0), 3.68, 0.724, 0.835, 0.362, slate, 0.091, lever)
disk("Arbor", O, 3.76, 0.25, 1.61, silver, 0.033, lever)
disk("Roller table", B, 3.68, 3.295, 0.25, dial, 0.075)
ring("Impulse track", B, 3.831, 3, 3.21, 0.052, gold, 0.018)
coll("05   /   Balance and hairspring")
g = mount("Free-sprung balance", B, ex="-3.75*cos(pi*(frame-1)/96)")
disk("Balance staff", O, 3.6, 0.232, 5.25, silver, 0.033, g)
ring("Bimetallic rim", O, 4.315, 4.137, 4.572, 0.496, gold, 0.052, g, 240)
for r, z in [(4.48, 4.565), (4.196, 4.565), (4.574, 4.32)]:
    arc("Rim detail", O, z, r, 0.016, bronze, p=g, N=240)
for i in range(4):
    a = tau * i / 4 + 0.54
    poly(
        "Balance arm",
        O,
        4.237,
        [
            (0.31, -0.42),
            (0.972, -0.16),
            (3.64, -0.161),
            (4.26, -0.437),
            (4.26, 0.437),
            (3.64, 0.161),
            (0.972, 0.16),
            (0.31, 0.42),
        ],
        0.309,
        satin,
        0.034,
        g,
        a,
    )
    for sign in (-1, 1):
        q = a + 0.31 * sign
        c = polar(4.197, q)
        disk("Mass", c, 4.352, 0.274, 0.471, champ, 0.035, g, 40)
        screw(c, 4.602, 0.169, q + 0.5, g)
disk("Collet", O, 4.535, 0.672, 0.932, slate, 0.037, g)
ring("Spring collar", O, 4.987, 0.194, 0.575, 0.226, champ, 0.048, g)

V = []
Vs = []
F0 = []
for i in range(1221):
    u = i / 1220
    r = 0.46 + 3.357 * u
    a = 10.375 * tau * u - 0.42
    for G, ang in [(V, a - 3.75 * (1 - u) ** 2), (Vs, a + 3.75 * (1 - u) ** 2)]:
        for rr, d in [(r + 0.034, 0), (r + 0.034, 0.156), (r - 0.034, 0.156), (r - 0.034, 0)]:
            G.append((*polar(rr, ang), d))
    if i:
        for k in range(4):
            q = (k + 1) % 4
            F0.append((4 * i - 4 + k, 4 * i + k, 4 * i + q, 4 * i - 4 + q))
sp = mesh("Breathing hairspring", V, F0, (*B, 4.889), blue, 0.009, None, True)
sp.shape_key_add(name="Rest")
for i in range(1, 31):
    K = sp.shape_key_add(name="Wind %02d" % i)
    for j, pt in enumerate(K.data):
        x, y, z = V[j]
        pt.co = (*turn(x, y, 0.25 * i * (1 - (j // 4) / 1220) ** 2), z)
    K.driver_add("value").driver.expression = f"max(0,1-abs(15-15*cos(pi*(frame-1)/96)-{i}))"
c = add(B, polar(3.817, 10.375 * tau - 0.42))
disk("Stud", c, 5, 0.264, 0.453, gold, 0.035)
screw(c, 5.21, 0.192, 0.4)
coll("06   /   Bridges and bearings")


def bridge(c, pts, z, w):
    for j in range(len(pts) - 1):
        a, b = pts[j : j + 2]
        d = math.dist(a, b)
        x = atan2(b[1] - a[1], b[0] - a[0])
        o = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
        bar("Black polished bridge", o, z, d + 0.36, w, 0.41, slate, 0.103, None, x)
        for yy in [-1, 1]:
            bar(
                "Anglage",
                add(o, turn(0, yy * (w / 2 - 0.132), x)),
                z + 0.2,
                d,
                0.044,
                0.037,
                champ,
                0.012,
                None,
                x,
            )
        if j > 0:
            disk("Bend", a, z, 0.54 * w, 0.443, slate, 0.111)
    disk("Bridge cap", c, z, 0.88 * w, 0.477, slate, 0.096)
    jewel(c, z + 0.24, 0.44 * w)
    screw(pts[-1], z + 0.21, 0.34, -0.45)


bridge(E, [E, (-6.9, -7.7), (-9.23, -8.185)], 4.449, 1.48)
bridge(F, [F, (-10, -2), (-12.16, -2.27)], 4.51, 1.46)
bridge(T, [T, (-3.82, 2.198), (-4.51, 4.23)], 4.57, 1.61)
bridge(A, [A, (-1.78, -8.43), (-3, -10.788)], 4.357, 1.13)
bridge(B, [B, (7.413, -6.98), (9.933, -7.11)], 5.596, 1.963)
coll("07   /   Aperture  •  celestial track")

ring("Foundation", O, 5.615, 10.24, 16.99, 0.64, slate, 0.108, num=384, ci=(0, -2.56))
ring("Sapphire enamel", O, 6.024, 10.264, 16.36, 0.254, dial, 0.052, num=384, ci=(0, -2.56))
for r, m, w in [(10.266, gold, 0.069), (10.478, champ, 0.019), (10.621, bronze, 0.015)]:
    arc("Aperture", (0, -2.56), 6.136, r, w, m, N=384)
for r, m, w in [
    (13.03, bronze, 0.018),
    (13.149, champ, 0.024),
    (15.476, gold, 0.052),
    (15.612, champ, 0.019),
    (16.43, bronze, 0.069),
    (16.88, silver, 0.099),
]:
    arc("Minute track", O, 6.155, r, w, m, N=384)
ring("Rehaut", O, 6.021, 15.64, 17.2, 0.279, basalt, 0.043, num=384)
for i in range(300):
    a = pi / 2 - tau * i / 300
    if i % 5:
        bar("Fifth second", polar(16.155, a), 6.17, 0.276, 0.022, 0.027, steel, 0.006, None, a)
    else:
        k = i // 5
        bar(
            "Seconds",
            polar(16.126, a),
            6.19,
            0.617,
            0.085,
            0.077,
            champ if k % 5 == 0 else ivory,
            0.012,
            None,
            a,
        )
        if k % 5:
            bar("Minute", polar(14.91, a), 6.191, 0.686, 0.071, 0.069, gold, 0.012, None, a)
        else:
            for adj in ([-0.301, 0.301] if k % 15 == 0 else [0]):
                pos = add(polar(14.323, a), polar(adj, a + pi / 2))
                bar("Applied baton", pos, 6.302, 1.893, 0.451, 0.311, gold, 0.089, None, a)
                bar("Ceramic inset", pos, 6.469, 1.356, 0.135, 0.05, ivory, 0.022, None, a)
for i in range(24):
    a = pi * i / 12
    for r in [16.683, 16.824]:
        arc("Outer channel", O, 6.164, r, 0.013, steel, a + 0.018, a + pi / 12 - 0.018, N=16)

for u, v in [(1.12, 0.31), (0.66, 0.12)]:
    poly(
        "Compass",
        O,
        6.17,
        [
            (0, u),
            (v * 0.43, v * 0.43),
            (u * 0.68, 0),
            (v * 0.43, -v * 0.43),
            (0, -u),
            (-v * 0.43, -v * 0.43),
            (-u * 0.68, 0),
            (-v * 0.43, v * 0.43),
        ],
        0.028,
        champ,
        0.004,
        None,
        0 if v > 0.2 else 0.785,
    ).location.y = 11.68
font("Signature", "A S T R A", (0, 9.904), 6.17, 1.56, ivory, spacing=1.144, roman=True)
font("Edition", "C A L .   0 1     /     1 8 0 0 0", (0, 8.694), 6.17, 0.459, ivory)
for d in [-1, 1]:
    for i in range(10):
        a = pi / 2 + 0.489 * d + i * 0.062 * d
        for r in [11.82, 12.158]:
            disk(
                "Champlevé",
                polar(r, a),
                6.159,
                0.039 if i % 3 else 0.077,
                0.02,
                gold,
                0.003,
                None,
                20,
            )
coll("08   /   Hands")


def hand(n, a, h, l, w):
    g = mount(n, O, h)
    g.rotation_euler.z = a
    poly(
        "Dauphine · gold",
        O,
        0,
        [(-1.38, -0.234), (1.78, -w), (l, 0), (1.78, w), (-1.38, 0.234)],
        0.263,
        champ,
        0.055,
        g,
    )
    poly(
        "Dauphine · blue",
        O,
        0.151,
        [(1.15, 0), (1.922, -w + 0.16), (l - 1.5, 0), (1.922, w - 0.16)],
        0.06,
        blue,
        0.016,
        g,
    )
    poly(
        "Luminous facet",
        O,
        0.197,
        [(2.21, 0), (2.504, -0.061), (l - 2.33, 0), (2.504, 0.061)],
        0.025,
        ivory,
        0.006,
        g,
    )


hand("Hour", radians(144.8), 6.93, 10.384, 0.627)
hand("Minute", radians(32), 7.35, 13.879, 0.478)
g = mount("Sweep · five beats", O, 7.723, ex="-.359-0.020943951*" + step)
poly(
    "Sweep hand",
    O,
    0,
    [
        (-3.516, -0.126),
        (1.9, -0.097),
        (15.99, -0.032),
        (16.239, 0),
        (15.99, 0.032),
        (1.9, 0.097),
        (-3.516, 0.126),
    ],
    0.116,
    gold,
    0.021,
    g,
)
ring("Poise", (-4.139, 0), 0, 0.633, 0.895, 0.15, gold, 0.04, g)
bar("Vermilion tip", (15.146, 0), 0.064, 1.473, 0.082, 0.036, crimson, 0.012, g)
disk("Cannon pinion", O, 7.736, 0.933, 0.315, gold, 0.051)
disk("Cannon bezel", O, 7.923, 0.687, 0.14, blue, 0.039)
disk("Cap", O, 8.014, 0.409, 0.12, silver, 0.055)


def setup():
    global cam
    coll("09   /   Studio and optics")
    w = bpy.data.worlds.new("Cobalt studio")
    w.use_nodes = True
    s.world = w
    w.node_tree.nodes["Background"].inputs[0].default_value = (0.0012, 0.002, 0.004, 1)
    s.world.cycles.sampling_method = "NONE"
    n = w.node_tree.nodes
    L = w.node_tree.links
    lp = n.new("ShaderNodeLightPath")
    mix = n.new("ShaderNodeMixRGB")
    mix.inputs[1].default_value = (0.036, 0.042, 0.05, 1)
    mix.inputs[2].default_value = (0.0012, 0.002, 0.004, 1)
    L.new(lp.outputs["Is Camera Ray"], mix.inputs[0])
    L.new(mix.outputs[0], n["Background"].inputs[0])
    cam = obj("Scope", bpy.data.cameras.new("Scope"))
    cam.data.clip_start = 0.001
    cam.data.clip_end = 400
    cam.data.dof.use_dof = True
    cam.data.dof.aperture_blades = 9
    s.camera = cam


def aim(o, t):
    o.rotation_euler = (Vector(t) - o.location).to_track_quat("-Z", "Y").to_euler()


def lamp(n, loc, t, power, col, x, y, roll=0):
    d = bpy.data.lights.new(n, "AREA")
    d.energy = power
    d.color = col
    d.shape = "RECTANGLE"
    d.size = x
    d.size_y = y
    o = obj(n, d, loc)
    aim(o, t)
    o.rotation_euler.rotate_axis("Z", roll)


setup()
lamp("Ivory silk", (-19, 5, 29), (0, 0, 3), 5080, (1, 0.822, 0.619), 23, 7, 0.22)
lamp("Arctic edge", (9, 13, 14), (0, -1, 4), 3420, (0.405, 0.663, 1), 17, 3.9, -0.6)
lamp("Auric horizon", (-14, -6, 10), (-3, -6, 3), 905, (1, 0.497, 0.183), 9.5, 1.566, 0.15)
lamp("Strip", (16, -14, 24), O + (3,), 1830, (0.77, 0.88, 1), 14, 2.1, 0.27)
lamp("Deep fill", (-2, -13, 13), (-2, -6, 3), 180, (1, 0.717, 0.489), 7, 3)
lamp("Soft reflection", (2, -5, 36), O + (2,), 715, (1, 0.945, 0.856), 18, 18)


def look(t, v, width, ap, roll=0):
    cam.location = Vector(t) + Vector(v)
    aim(cam, t)
    cam.rotation_euler.rotate_axis("Z", roll)
    cam.data.lens = 36 * Vector(v).length / width
    cam.data.dof.focus_distance = Vector(v).length
    cam.data.dof.aperture_fstop = ap


def shot(i):
    if i == 0:
        look((0, 0, 5.74), (12, -36, 48), 60, 1.3, -0.23)
    if i == 1:
        look((-1.18, -4.96, 4.2), (-7, -11, 19), 21, 0.47, -0.26)
    if i == 2:
        look((-3.45, -3.76, 3.736), (-1.44, -2.61, 3.65), 4.82, 1.84, -0.39)
    if i == 3:
        look((-6.1, -1.84, 2.81), (4, -6, 7), 9.35, 1.8, 0.19)
    if i == 4:
        look((3.16, -4.06, 4.975), (-3.8, -6.05, 7.97), 9.33, 1.42, -0.44)
    if i == 8:
        look((-3.225, -3.601, 3.73), (-0.293, -0.756, 1.08), 2.32, 5.05, -0.74)
    if i == 7:
        look((-0.52, 0.27, 6.428), (14, -28, 53), 41, 0.55, 0.048)
    if i == 6:
        look((0, 6.74, 6.75), (6, -18, 27), 30, 0.42, -0.28)
    if i == 5:
        look((-3.338, -3.754, 3.74), (-0.052, -0.907, 1.14), 1.785, 8, -0.37)


def render(name, w, samples):
    s.render.resolution_x = w
    s.render.resolution_y = int(w / 4.776) * 2
    s.cycles.samples = samples
    s.render.filepath = str(D / "study" / (name + ".png"))
    bpy.ops.render.render(write_still=True)
