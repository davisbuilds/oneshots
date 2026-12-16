import bpy, math, os, sys, numpy as np, struct
from mathutils import Matrix, Vector

D = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "renders", "calibre", ""
)
os.makedirs(D, exist_ok=True)
s = bpy.context.scene
objects = [o for o in bpy.data.objects if o.type in ("MESH", "FONT", "CURVE")]
print("Objects", len(objects), flush=True)
s.frame_set(1)
dep = bpy.context.evaluated_depsgraph_get()


def write(o, fil):
    ob = o.evaluated_get(dep)
    d = ob.to_mesh()
    d.calc_loop_triangles()
    n = len(d.vertices)
    f = len(d.loop_triangles)
    l = len(d.loops)
    v = np.empty((n, 3), np.float32)
    d.vertices.foreach_get("co", v.ravel())
    ix = np.empty(l, np.int32)
    d.loops.foreach_get("vertex_index", ix)
    norms = np.empty((l, 3), np.float32)
    d.corner_normals.foreach_get("vector", norms.ravel())
    tri = np.empty((f, 3), np.int32)
    d.loop_triangles.foreach_get("loops", tri.ravel())
    m = d.materials[0]
    c = list(m.diffuse_color)[:3]
    ty = (
        1
        if m.name.startswith("Corundum")
        else (
            2
            if m.name.startswith("Ruby")
            else (
                3
                if m.name.startswith("Optical sapphire")
                else (
                    4
                    if m.name.startswith("Hairline")
                    else (
                        5
                        if m.name.startswith("Midnight")
                        else 6 if m.name.startswith("Lacquer") else 0
                    )
                )
            )
        )
    )
    fil.write(struct.pack("2i5fi", l, f, *c, m.metallic, m.roughness, ty))
    v[ix].tofile(fil)
    norms.tofile(fil)
    tri.tofile(fil)
    ob.to_mesh_clear()


with open(D + "geom", "wb") as fil:
    fil.write(struct.pack("i", len(objects)))
    for o in objects:
        write(o, fil)
print("Base geometry done", flush=True)
sp = bpy.data.objects["Breathing hairspring"]
idx = objects.index(sp)
with open(D + "motions.tmp", "wb") as fil:
    fil.write(struct.pack("i", idx))
    for i, f in enumerate(list(range(1, 433)) + list(range(1921, 2089))):
        s.frame_set(f)
        np.array([np.array(o.matrix_world)[:3, :4] for o in objects], np.float32).tofile(fil)
        write(sp, fil)
        if i % 24 == 0:
            print("Pose", i, "Film", f - 1, flush=True)

os.replace(D + "motions.tmp", D + "motions")
