"""Evaluate the actual saved layout at every master frame."""

from pathlib import Path
import bpy, math, json, sys

root = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(root / "master"))
import retime

s = bpy.context.scene
assert s.frame_start == 1 and s.frame_end == 2160 and s.render.fps == 24
g = bpy.data.objects
hand = g["Sweep · five beats"]
esc = g["Escape wheel · fifteen teeth"]
bal = g["Free-sprung balance"]
spring = g["Breathing hairspring"].data.shape_keys.key_blocks
src = g["Clock • source time"]
p = []
for i in range(2160):
    s.frame_set(1 + i)
    f = src["source"]
    assert abs(f - retime.rig_frame(i)) < 0.0001, (i, f)
    u = [math.degrees(o.rotation_euler.z) for o in (hand, esc, bal)]
    assert abs(u[0] - retime.sweep(i)) < 0.0002, (i, u)
    p.append([f, *u, sum(k.value for k in list(spring)[1:])])
    if i % 240 == 0:
        print("layout", i, flush=True)
assert all(b[1] <= a[1] + 0.0001 and b[0] >= a[0] for a, b in zip(p, p[1:]))
assert abs(p[0][2] - p[-1][2] - 60) < 0.001
beats = [min(range(2160), key=lambda i: abs(p[i][1] + 18.6 + 1.2 * j)) for j in range(5)]
assert beats == [48, 216, 384, 720, 2064]
assert max(abs(p[i][3]) for i in beats) < 0.001
assert all(abs(r[3] + math.degrees(3.75 * math.cos(math.pi * (r[0] - 1) / 96))) < 0.0001 for r in p)
desc = dict(
    indices="zero-based",
    blender=bpy.app.version_string,
    poses=len(p),
    max_sweep_error_degrees=max(abs(u[1] - retime.sweep(i)) for i, u in enumerate(p)),
    total_degrees=p[0][1] - p[-1][1],
    escape_degrees=p[0][2] - p[-1][2],
    centres=beats,
    spring_keys=len(spring) - 1,
    balance_reversals=[
        i for i in range(1, 2159) if (p[i][3] - p[i - 1][3]) * (p[i + 1][3] - p[i][3]) < 0
    ],
    balance_at_impulses=[p[i][3] for i in beats],
    max_source_error=max(abs(u[0] - retime.rig_frame(i)) for i, u in enumerate(p)),
)
print(desc)
(root / "qc" / "Layout-2160.json").write_text(json.dumps(desc, indent=2) + "\n")
