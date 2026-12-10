"""58_hair_build.py: build the 1775 hair of one pool head (ART-15).

Runs headless (the node driver hair_run.mjs does this):
  blender -b assets-src/work/characters/<id>.blend --factory-startup -noaudio --python-exit-code 1 \
      --python assets-src/pipelines/58_hair_build.py -- --id pool_m01 [--styles queue,club,plait] [--preview] [--hatcheck <outfit>...]

Input : the built head blend (the head's own skull), specs/hair/styles.json, specs/hair/heads.json
Output: assets-src/work/hair/<id>/<style>.json   per style: per LOD flat arrays + part ranges (79_hair_attach.mjs reads it)
        assets-src/out/hair/preview/<id>_<style>.png   (--preview) Workbench renders, front / three-quarter / side / back
        assets-src/work/hair/<id>/<style>.stats.json   triangle counts and hat clearance numbers

Own work: every vertex is computed here from the head's mesh; no third-party hair asset is used.
"""

import json
import os
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from common import state  # noqa: E402
from common import hairgen  # noqa: E402

import bpy  # noqa: E402
import numpy as np  # noqa: E402
from mathutils import Vector  # noqa: E402
from mathutils.bvhtree import BVHTree  # noqa: E402

STEP = "58_hair_build"
SPECS = os.path.join(state.SPECS_DIR, "hair")
WORK = os.path.join(state.ASSETS_SRC, "work", "hair")
PREVIEW = os.path.join(state.ASSETS_SRC, "out", "hair", "preview")


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    a = {"id": None, "styles": None, "preview": False, "hatcheck": []}
    i = 0
    while i < len(argv):
        if argv[i] == "--id":
            a["id"] = argv[i + 1]
            i += 2
        elif argv[i] == "--styles":
            a["styles"] = argv[i + 1].split(",")
            i += 2
        elif argv[i] == "--preview":
            a["preview"] = True
            i += 1
        elif argv[i] == "--hatcheck":
            a["hatcheck"] = argv[i + 1].split(",")
            i += 2
        else:
            i += 1
    return a


def hex_rgb(h):
    h = h.lstrip("#")
    return tuple(int(h[i : i + 2], 16) / 255.0 for i in (0, 2, 4))


def to_blender(name, m, colour):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(p) for p in m.P], [], [tuple(t) for t in m.I])
    me.update()
    me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
    # vertex colour attribute for the preview (Workbench shows it with color_type VERTEX)
    attr = me.color_attributes.new("c", "FLOAT_COLOR", "POINT")
    for i, c in enumerate(m.COL):
        attr.data[i].color = (c[0] * colour[0], c[1] * colour[1], c[2] * colour[2], 1.0)
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def render_views(cid, hair_obj, out_png, keep):
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_WORKBENCH"
    sc.render.resolution_x, sc.render.resolution_y = 600, 600
    sc.display.shading.light = "STUDIO"
    sc.display.shading.color_type = "VERTEX"
    sc.display.shading.show_cavity = False
    sc.display.shading.background_type = "VIEWPORT"
    sc.display.shading.background_color = (0.2, 0.2, 0.22)
    sc.render.film_transparent = False
    for o in bpy.data.objects:
        if o.type == "MESH" and o is not hair_obj and o.name not in keep:
            o.hide_render = True
    # head skin object solid grey-pink
    cam_data = bpy.data.cameras.new("cam")
    cam = bpy.data.objects.new("cam", cam_data)
    bpy.context.scene.collection.objects.link(cam)
    sc.camera = cam
    cam_data.lens = 85
    tgt = Vector((0.0, -0.045, 1.655))
    views = [("front", (0, -1, 0.12)), ("q34", (0.75, -0.65, 0.2)), ("side", (1, 0, 0.1)), ("back", (0, 1, 0.12)), ("top", (0.0, -0.25, 1.0))]
    tiles = []
    for name, d in views:
        d = Vector(d).normalized()
        cam.location = tgt + d * 1.0
        direction = tgt - cam.location
        cam.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        path = out_png.replace(".png", f"_{name}.png")
        sc.render.filepath = path
        bpy.ops.render.render(write_still=True)
        tiles.append(path)
    # contact sheet
    imgs = [bpy.data.images.load(p) for p in tiles]
    w, h = imgs[0].size
    sheet = np.zeros((h, w * len(imgs), 4), dtype=np.float32)
    for i, im in enumerate(imgs):
        px = np.empty(w * h * 4, dtype=np.float32)
        im.pixels.foreach_get(px)
        sheet[:, i * w : (i + 1) * w] = px.reshape(h, w, 4)
    out = bpy.data.images.new("sheet", w * len(imgs), h, alpha=False)
    out.pixels.foreach_set(sheet.ravel())
    out.filepath_raw = out_png
    out.file_format = "PNG"
    out.save()
    for p in tiles:
        os.remove(p)
    for im in imgs:
        bpy.data.images.remove(im)
    bpy.data.images.remove(out)
    bpy.data.objects.remove(cam)


def main():
    a = parse_args()
    cid = a["id"]
    styles_doc = json.load(open(os.path.join(SPECS, "styles.json"), encoding="utf-8"))
    heads_doc = json.load(open(os.path.join(SPECS, "heads.json"), encoding="utf-8"))
    head = heads_doc["heads"][cid]
    wanted = a["styles"]
    if not wanted:
        wanted = [head["natural"]] + list(head.get("british", {}).keys())
    dz = float(head.get("dz", 0.0))
    skull = hairgen.Skull(cid, styles_doc["center"], dz)
    os.makedirs(os.path.join(WORK, cid), exist_ok=True)
    os.makedirs(PREVIEW, exist_ok=True)
    keep = {f"{cid}_LOD0_body", f"{cid}_LOD0_eyes", f"{cid}_LOD0_eyebrows", f"{cid}_LOD0_eyelashes"}
    for sid in wanted:
        lods = hairgen.build_style(skull, sid, styles_doc, head)
        if dz:
            for m in lods:
                m.P = [(p[0], p[1], p[2] + dz) for p in m.P]
        stats = {"id": cid, "style": sid, "lods": [{"verts": len(m.P), "tris": len(m.I), "parts": m.parts} for m in lods]}
        doc = {
            "version": 1,
            "head": cid,
            "style": sid,
            "joints": hairgen.JOINTS,
            "lods": [
                {
                    "positions": [list(map(float, p)) for p in m.P],
                    "normals": [list(map(float, n)) for n in m.N],
                    "uvs": [list(map(float, u)) for u in m.UV],
                    "colors": [list(map(float, c)) for c in m.COL],
                    "joints": [list(map(int, j)) for j in m.J],
                    "weights": [list(map(float, w)) for w in m.W],
                    "indices": [list(map(int, t)) for t in m.I],
                    "parts": m.parts,
                }
                for m in lods
            ],
        }
        path = os.path.join(WORK, cid, f"{sid}.json")
        with open(path, "w", encoding="utf-8") as fh:
            json.dump(doc, fh, separators=(",", ":"))
        with open(os.path.join(WORK, cid, f"{sid}.stats.json"), "w", encoding="utf-8") as fh:
            json.dump(stats, fh, indent=1)
        state.log(f"  {cid}/{sid}: LOD tris " + ", ".join(str(len(m.I)) for m in lods))
        if a["preview"]:
            colour = hex_rgb(head["colour"])
            ob = to_blender(f"hair_{sid}", lods[0], colour)
            render_views(cid, ob, os.path.join(PREVIEW, f"{cid}_{sid}.png"), keep)
            bpy.data.objects.remove(ob)


main()
