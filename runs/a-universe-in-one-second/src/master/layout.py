import bpy, os, math, sys, csv, json
from pathlib import Path
from mathutils import Vector
from math import pi, cos, sin

root = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(root / "master"))
from retime import *

s = bpy.context.scene
s.frame_start = 1
s.frame_end = 2160
s.render.fps = 24
s.render.resolution_x = 1920
s.render.resolution_y = 804
s.render.filepath = "//Frames/watch_"

g = bpy.data.objects["Sweep · five beats"]
g.animation_data.drivers[0].driver.expression = g.animation_data.drivers[
    0
].driver.expression.replace("-.359-", "-0.314159265359-")
obj = bpy.data.objects.new("Clock • source time", None)
s.collection.objects.link(obj)
obj["source"] = 1.0
for frame in range(2088):
    obj["source"] = float(rig_frame(frame))
    obj.keyframe_insert(data_path='["source"]', frame=frame + 1)
for curve in obj.animation_data.action.fcurves:
    for k in curve.keyframe_points:
        k.interpolation = "LINEAR"
obj["source"] = 1.0
for block in list(bpy.data.objects) + list(bpy.data.shape_keys):
    if not block.animation_data:
        continue
    for f in block.animation_data.drivers:
        d = f.driver
        if "frame" not in d.expression:
            continue
        v = d.variables.new()
        v.name = "rt"
        v.type = "SINGLE_PROP"
        v.targets[0].id = obj
        v.targets[0].data_path = '["source"]'
        d.expression = d.expression.replace("frame", "rt")
s.timeline_markers.clear()
for row in csv.DictReader((root / "shots.csv").open()):
    s.timeline_markers.new(
        row["id"] + "    /    " + row["name"].upper(), frame=int(row["in_frame"]) + 1
    )
for i, f in enumerate(check()):
    s.timeline_markers.new("IMPULSE     %d" % (i + 1), frame=f + 1)
collection = bpy.data.collections.new("09   /   Optical sapphire and surface hairline")
s.collection.children.link(collection)


def mesh(name, verts, faces, material):
    m = bpy.data.meshes.new(name)
    m.from_pydata(verts, [], faces)
    m.materials.append(material)
    for p in m.polygons:
        p.use_smooth = True
    m.update()
    o = bpy.data.objects.new(name, m)
    collection.objects.link(o)
    return o


def glass(r):
    return 9.09 - 0.00261 * r * r - 0.00000171 * r**4


m = bpy.data.materials.new("Optical sapphire • neutral")
m.use_nodes = True
b = m.node_tree.nodes["Principled BSDF"]
b.inputs["Base Color"].default_value = (0.989, 0.998, 1, 1)
b.inputs["IOR"].default_value = 1.768
b.inputs["Transmission Weight"].default_value = 1
b.inputs["Roughness"].default_value = 0.012
m.diffuse_color = (0.88, 0.96, 1, 0.04)
n = 384
vp = [(0, 0, glass(0))]
fs = []
profile = (
    [(j * 17.16 / 68, 0) for j in range(1, 69)]
    + [(17.205, -0.03), (17.214, -0.073), (17.214, -0.385), (17.166, -0.421)]
    + [(j * 17.16 / 68, -0.432) for j in range(68, 0, -1)]
)
for j, (r, off) in enumerate(profile):
    for k in range(n):
        a = k * 2 * pi / n
        i = 1 + j * n + k
        h = 1 + j * n + (k + 1) % n
        vp.append((r * cos(a), r * sin(a), glass(r) + off))
        fs.append((i, h, 0) if j == 0 else (i, h, h - n, i - n))
for k in range(n):
    fs.append((len(vp), len(vp) - n + (k + 1) % n, len(vp) - n + k))
vp.append((0, 0, glass(0) - 0.432))
cover = mesh("Sapphire • removable", vp, fs, m)
cover.display_type = "WIRE"
m2 = bpy.data.materials.new("Hairline • rough microfacet")
m2.use_nodes = True
v = m2.node_tree.nodes["Principled BSDF"]
v.inputs["Base Color"].default_value = (0.52, 0.578, 0.68, 1)
v.inputs["Roughness"].default_value = 0.26
v.inputs["Metallic"].default_value = 0.41
v.inputs["Transmission Weight"].default_value = 0.41
v.inputs["IOR"].default_value = 1.76
verts = []
faces = []
for j in range(193):
    u = j / 192.0
    k = j * 3
    x = 14.011 + (u - 0.5) * 0.39
    y = -5.687 + (u - 0.5) * 0.181 - 0.047 * sin(pi * u) + 0.00088 * sin(45 * u)
    width = 0.0087 * sin(pi * u) ** 0.53 * (0.92 + 0.081 * sin(57 * u))
    for h in [-1, 0, 1]:
        a = x - 0.40 * h * width
        b = y + 0.917 * h * width
        verts.append((a, b, glass(math.hypot(a, b)) + 0.00043 + (0.0028 if h else 0) * sin(pi * u)))
    if j:
        faces.extend([(k - 3, k, k + 1, k - 2), (k - 2, k + 1, k + 2, k - 1)])
scratch = mesh("Hairline • one fixed location", verts, faces, m2)
for o in [cover, scratch]:
    for f, state in [(1, False), (144, True), (1921, False)]:
        o.hide_render = state
        o.keyframe_insert(data_path="hide_render", frame=f)


def camera(name, keys):
    d = bpy.data.cameras.new(name)
    a = bpy.data.objects.new(name, d)
    s.collection.objects.link(a)
    d.clip_start = 0.001
    d.clip_end = 400
    d.dof.use_dof = True
    d.dof.aperture_blades = 9
    d.display_size = 0.38
    s.timeline_markers.new("LENS   /   " + name, frame=keys[0][0] + 1).camera = a
    for frame, tar, offset, width, ap, roll in keys:
        a.location = Vector(tar) + Vector(offset)
        a.rotation_euler = (-Vector(offset)).to_track_quat("-Z", "Y").to_euler()
        a.rotation_euler.rotate_axis("Z", roll)
        d.lens = 36 * Vector(offset).length / width
        d.dof.focus_distance = Vector(offset).length
        d.dof.aperture_fstop = ap
        for block, prop in [
            (a, "location"),
            (a, "rotation_euler"),
            (d, "lens"),
            (d, "dof.focus_distance"),
            (d, "dof.aperture_fstop"),
        ]:
            block.keyframe_insert(data_path=prop, frame=frame + 1)
    return a


macro = ((14.474, -5.532, 7.52), (3.891, -1.494, 49.6), 7.47, 2.5, -1.42)
initial = camera(
    "01 • Astra",
    [
        (0, *macro),
        (48, *macro),
        (96, (7.54, -3.63, 6.72), (4.82, -12.42, 26.13), 23.4, 0.76, -0.47),
        (143, (-1.18, -4.96, 4.2), (-7, -11, 19), 21, 0.47, -0.26),
    ],
)
camera(
    "02 • Train",
    [
        (144, (-6.1, -1.84, 2.81), (4, -6, 7), 9.35, 1.8, 0.19),
        (287, (-6.62, -1.988, 2.82), (3, -3.42, 5.40), 6.46, 2.42, 0.32),
    ],
)
camera(
    "03 • Spring",
    [
        (288, (3.16, -4.06, 4.975), (-3.8, -6.05, 7.97), 9.33, 1.42, -0.44),
        (359, (2.98, -4.57, 4.96), (-3.05, -4.11, 7), 7.44, 1.4, -0.30),
    ],
)
camera(
    "04 • Pallet",
    [
        (360, (-3.23, -3.84, 3.736), (-1.44, -2.61, 3.65), 4.82, 1.84, -0.39),
        (431, (-3.225, -3.601, 3.73), (-0.293, -0.756, 1.08), 2.32, 5.05, -0.74),
    ],
)
camera(
    "11 • Return",
    [
        (1920, (14.01, -5.734, 8.41), (0.24, -0.457, 2.86), 0.397, 6, -1.04),
        (1973, (14.01, -5.734, 8.41), (0.24, -0.457, 2.86), 0.653, 6, -1.04),
        (2052, *macro),
        (2087, *macro),
    ],
)
s.camera = initial
doc = bpy.data.texts["START HERE"]
doc.clear()
doc.write("""A UNIVERSE IN ONE SECOND   /   MASTER WATCH LAYOUT
The Blender timeline starts at frame 1. Subtract one for the film frame. This scene covers the watch elements of shots 01–04 and 11. The atom, sky, reflection and type layers are separate. The picture between the watch scenes is absent from this file.
The sweep is set to second 18 and ends on 19. The Clock object drives the movement with a single retimed source curve. Impulses are marked on the timeline.
The sapphire cover and a tiny rough facet at the scratch are included for lighting and registration. They are disabled for internal shots. The camera paths are provisional blocking. This file does not contain the final composite or music.
""")
report = []
for f in [0, 48, 59, 216, 232, 384, 395, 720, 730, 1920, 2052, 2064, 2076, 2087, 2159]:
    s.frame_set(f + 1)
    angle = math.degrees(g.rotation_euler.z)
    print(f, angle, sweep(f), flush=True)
    assert abs(sweep(f) - angle) < 0.0002
    assert cover.hide_render == (143 <= f < 1920)
    report.append([f, round(angle, 5), s.camera.name, not cover.hide_render])
(root / "qc" / "master_layout.json").write_text(json.dumps(report, indent=2) + "\n")
s.frame_set(1)
bpy.ops.wm.save_as_mainfile(filepath=str(root / "Astra-layout.blend"), compress=True)
