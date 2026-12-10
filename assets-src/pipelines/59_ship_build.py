"""59_ship_build.py: one ship (specs/ships/<name>.json) -> work/ship/<id>.export.glb + .blend + .build.json (ART-13).

Blender headless: blender -b --factory-startup -P 59_ship_build.py -- --spec hms_somerset
Same contract as 53_env2_build.py (ART-12): LOD nodes <id>_LOD0..n, placeholder materials env_<texture>[__<paint>] and
env_flat_<name> (flat colour materials from the spec), glTF space (Y up) in the build report, anchors and colliders there.
Generator: common/shipgen.py on top of common/envgen.py."""
import json
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "common"))
import shipgen  # noqa: E402

args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
name = args[args.index("--spec") + 1]
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
spec = json.load(open(os.path.join(HERE, "specs", "ships", f"{name}.json"), encoding="utf8"))
aid = spec["id"]
mats = json.load(open(os.path.join(HERE, "specs", "env", "materials.json"), encoding="utf8"))["materials"]
tiles = {k: tuple(v["tileM"]) for k, v in mats.items()}
for k in spec.get("flatMaterials", {}):
    tiles[k] = (1.0, 1.0)
for k, v in spec.get("shipTextures", {}).items():
    tiles[k] = tuple(v.get("tileM", (1.0, 1.0)))

bpy.ops.wm.read_factory_settings(use_empty=True)
seed = spec.get("seed", sum(ord(c) for c in aid))
g = lambda p: [round(p[0], 3), round(p[2], 3), round(-p[1], 3)]  # Blender (x, y, z) -> glTF (x, z, -y)
objs, report = [], {"id": aid, "title": spec.get("title"), "kind": "ship", "budget": spec["budget"], "set": spec.get("set"), "lods": [], "anchors": {}, "colliders": []}
for lod in range(spec.get("lods", 3)):
    mb, info = shipgen.build_ship(spec, tiles, lod, seed)
    obj = mb.build()
    me = obj.data
    me.calc_loop_triangles()
    report["lods"].append({"lod": lod, "tris": len(me.loop_triangles), "materials": [m for m in mb.mats]})
    objs.append(obj)
    if lod == 0:
        for kind, items in info["anchors"].items():
            if items:
                report["anchors"][kind] = [{"id": a.get("id"), **({"kind": a["kind"]} if "kind" in a else {}), "p": g(a["p"]), "n": g(a["n"])} for a in items]
        report["colliders"] = [{"c": g(c["c"]), "h": [round(c["h"][0], 3), round(c["h"][2], 3), round(c["h"][1], 3)], "rotY": round(c.get("rotz", 0), 4)} for c in info["colliders"]]
        co = [v.co for v in me.vertices]
        report["bbox"] = {"min": [round(min(v.x for v in co), 3), round(min(v.z for v in co), 3), round(min(-v.y for v in co), 3)], "max": [round(max(v.x for v in co), 3), round(max(v.z for v in co), 3), round(max(-v.y for v in co), 3)]}
        report["extra"] = info["extra"]
work = os.path.join(ROOT, "assets-src", "work", "ship")
os.makedirs(work, exist_ok=True)
bpy.ops.object.select_all(action="DESELECT")
for o in objs:
    o.select_set(True)
glb = os.path.join(work, f"{aid}.export.glb")
bpy.ops.export_scene.gltf(filepath=glb, export_format="GLB", use_selection=True, export_apply=True, export_yup=True, export_image_format="NONE", export_materials="EXPORT", export_texcoords=True, export_normals=True, export_cameras=False, export_lights=False, export_animations=False, export_skins=False, export_extras=False)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(work, f"{aid}.blend"))
json.dump(report, open(os.path.join(work, f"{aid}.build.json"), "w"), indent=1)
print("SHIPBUILD OK", aid, [l["tris"] for l in report["lods"]])
