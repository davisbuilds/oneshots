import os

os.chdir(os.path.dirname(os.path.abspath(__file__)))
exec(open("set.py").read())
s.render.filepath = "//Frames/Astra_"
s.render.use_persistent_data = True
s.cycles.samples = 72
s.cycles.use_adaptive_sampling = True
s.cycles.adaptive_threshold = 0.045
s.render.resolution_x = 1920
s.render.resolution_y = 804

shots = [
    (
        "I   /   MIDNIGHT",
        1,
        111,
        ((-0.52, 0.67, 6.43), (14, -28, 53), 44, 0.62, 0.048),
        ((-0.637, 3.6, 7.05), (6, -21, 37), 28.1, 0.48, -0.09),
    ),
    (
        "II   /   BELOW THE DIAL",
        112,
        190,
        ((-1.18, -4.96, 4.2), (-7, -11, 19), 21, 0.47, -0.26),
        ((-2.87, -4.65, 3.81), (-4, -7, 13), 15.98, 0.70, -0.216),
    ),
    (
        "III   /   WHEEL TRAIN",
        191,
        266,
        ((-6.1, -1.84, 2.81), (4, -6, 7), 9.35, 1.8, 0.19),
        ((-6.62, -1.988, 2.82), (3, -3.42, 5.40), 6.46, 2.42, 0.32),
    ),
    (
        "IV   /   HAIRSPRING",
        267,
        353,
        ((3.16, -4.06, 4.975), (-3.8, -6.05, 7.97), 9.33, 1.42, -0.44),
        ((2.98, -4.57, 4.96), (-3.05, -4.11, 7), 7.44, 1.4, -0.30),
    ),
    (
        "V   /   THE PALLET",
        354,
        480,
        ((-3.23, -3.84, 3.736), (-1.44, -2.61, 3.65), 4.82, 1.84, -0.39),
        ((-3.225, -3.601, 3.73), (-0.293, -0.756, 1.08), 2.32, 5.05, -0.74),
    ),
]
for i, (n, a, b, sta, end) in enumerate(shots):
    if i:
        cam = obj(n, bpy.data.cameras.new(n))
    cam.name = n
    cam.data.clip_start = 0.001
    cam.data.clip_end = 400
    cam.data.dof.use_dof = True
    cam.data.dof.aperture_blades = 9
    cam.data.display_size = 0.7
    mark = s.timeline_markers.new(n, frame=a)
    mark.camera = cam
    for f, params in [(a, sta), (b, end)]:
        look(*params)
        for o, k in [
            (cam, "location"),
            (cam, "rotation_euler"),
            (cam.data, "lens"),
            (cam.data, "dof.focus_distance"),
            (cam.data, "dof.aperture_fstop"),
        ]:
            o.keyframe_insert(data_path=k, frame=f)
for f in (49, 145, 241, 337, 433):
    s.timeline_markers.new("BEAT   %02d" % ((f - 49) // 96 + 1), frame=f)
for sc in bpy.data.screens:
    for area in sc.areas:
        if area.type == "VIEW_3D":
            v = area.spaces.active
            v.overlay.show_overlays = False
            v.region_3d.view_perspective = "CAMERA"
            v.region_3d.view_camera_zoom = 16
            v.shading.light = "STUDIO"
            v.shading.color_type = "MATERIAL"
            v.shading.show_cavity = True
            v.shading.show_shadows = True
            v.clip_start = 0.001
            v.clip_end = 500
text = bpy.data.texts.new("START HERE")
text.write("""A UNIVERSE IN ONE SECOND   /   ASTRA
A cinematic 3D study of the movement. Blender 4.3.2
Use the timeline to visit the five camera studies. Numpad 0 toggles the camera. Press Home in the 3D view to fit the assembly. Cameras cut at frames 112, 191, 267 and 354.
The timeline stretches one second at 18,000 beats per hour into 20 seconds at 24 fps. The sweep advances five times. Drivers time the train, balance and pallet lever. Thirty shape keys interpolate the hairspring. Lighting, cameras and fonts are included.
This is a stylized animation rig with cinematic clearances. Mechanical details are simplified. The movement and case are for visualization and are unsuitable as manufacturing drawings.
An exterior crystal is intentionally omitted for camera clearance. The atomic shot is an independent 3D render. The beat and shot positions in this animation are for testing the model and may change in the film.
""")
s.camera = bpy.data.objects[shots[0][0]]
for f in [1, 49, 97, 145, 224, 337, 380, 459, 480, 1]:
    s.frame_set(f)
    print(
        "CHECK",
        s.camera.name,
        f,
        *[
            (a, round(bpy.data.objects[a].rotation_euler.z, 5))
            for a in ["Escape wheel · fifteen teeth", "Free-sprung balance", "Sweep · five beats"]
        ]
    )
print("COUNT", len(bpy.data.objects))
bpy.ops.wm.save_as_mainfile(filepath=str(D / "Astra.blend"), compress=True)
