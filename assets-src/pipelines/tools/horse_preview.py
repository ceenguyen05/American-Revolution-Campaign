"""Workbench preview of work/horse/horse.blend: side, front, three-quarter and rear views of LOD0 (and LOD2) in one sheet.
blender -b <horse.blend> -P tools/horse_preview.py -- --out <png> [--lod 0]"""
import bpy, sys, math
from mathutils import Vector
a = sys.argv[sys.argv.index("--") + 1:]
out = a[a.index("--out") + 1]
lod = a[a.index("--lod") + 1] if "--lod" in a else "0"
sc = bpy.context.scene
for o in list(bpy.data.objects):
    if o.type == "MESH" and not o.name.endswith("_LOD" + lod):
        o.hide_render = True
sc.render.engine = "BLENDER_WORKBENCH"
sh = sc.display.shading
sh.light = "STUDIO"; sh.color_type = "VERTEX"; sh.show_shadows = True
sc.render.resolution_x, sc.render.resolution_y = 560, 460
sc.world = bpy.data.worlds.new("w"); sc.world.color = (0.55, 0.6, 0.68)
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam")); sc.collection.objects.link(cam); sc.camera = cam
cam.data.lens = 50
views = [("side", Vector((5.2, 0.1, 1.2))), ("front", Vector((0.4, 5.0, 1.4))), ("q", Vector((3.6, 3.4, 2.0))), ("rear", Vector((-2.4, -4.6, 1.8)))]
import os, tempfile
files = []
for n, p in views:
    cam.location = p
    d = Vector((0, 0.1, 1.05)) - p
    cam.rotation_euler = d.to_track_quat("-Z", "Y").to_euler()
    f = os.path.join(tempfile.gettempdir(), f"hv_{n}.png")
    sc.render.filepath = f
    bpy.ops.render.render(write_still=True)
    files.append(f)
imgs = [bpy.data.images.load(f) for f in files]
w, h = 560, 460
sheet = bpy.data.images.new("sheet", w * 2, h * 2)
import array
px = array.array("f", [0.0]) * (w * 2 * h * 2 * 4)
for i, im in enumerate(imgs):
    ox, oy = (i % 2) * w, (1 - i // 2) * h
    src = list(im.pixels)
    for y in range(h):
        s = y * w * 4
        d = ((oy + y) * w * 2 + ox) * 4
        px[d:d + w * 4] = array.array("f", src[s:s + w * 4])
sheet.pixels.foreach_set(px)
sheet.filepath_raw = out; sheet.file_format = "PNG"; sheet.save()
print("PREVIEW OK", out)
