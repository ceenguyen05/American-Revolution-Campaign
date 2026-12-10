"""53_env2_build.py: one ART-12 landmark or set building (specs/env/landmarks.json) -> work/env2/<id>.export.glb + .blend + .build.json.

Blender headless: blender -b --factory-startup -P 53_env2_build.py -- --id lm_old_north_church
Same contract as 52_env_build.py (ART-11): LOD nodes <id>_LOD0..n, placeholder materials env_<texture>[__<paint>] and
env_flat_<name> (flat colour materials, see landmarks.json), output converted to glTF space (Y up), anchors and
colliders in the .build.json. Generators: common/envkit2.py (new) on top of common/envkit.py and envgen.py."""
import json
import math
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "common"))
import envkit2  # noqa: E402

args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
aid = args[args.index("--id") + 1]
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
doc = json.load(open(os.path.join(HERE, "specs", "env", "landmarks.json"), encoding="utf8"))
_sets = os.path.join(HERE, "specs", "env", "sets.json")  # ART-17: set-03-frontier and set-08-saratoga buildings and field props
if os.path.exists(_sets):
    doc["assets"].update(json.load(open(_sets, encoding="utf8"))["assets"])
    doc["flatMaterials"].update(json.load(open(_sets, encoding="utf8")).get("flatMaterials", {}))
spec = doc["assets"][aid]
mats = json.load(open(os.path.join(HERE, "specs", "env", "materials.json"), encoding="utf8"))["materials"]
tiles = {k: tuple(v["tileM"]) for k, v in mats.items()}
for k in doc.get("flatMaterials", {}):
    tiles[k] = (1.0, 1.0)
tiles["tree_leaf"] = (1.0, 1.0)  # ART-17 grain cards use their own UVs
spec["id"] = aid

bpy.ops.wm.read_factory_settings(use_empty=True)
BUILD = envkit2.BUILDERS[spec["kind"]]
seed = sum(ord(c) for c in aid)
g = lambda p: [round(p[0], 3), round(p[2], 3), round(-p[1], 3)]
objs, report = [], {"id": aid, "title": spec.get("title"), "kind": spec["kind"], "budget": spec["budget"], "set": spec.get("set"), "lods": [], "anchors": {}, "colliders": []}
for lod in range(spec.get("lods", 3)):
    mb, info = BUILD(spec, tiles, lod, seed)
    obj = mb.build()
    me = obj.data
    me.calc_loop_triangles()
    report["lods"].append({"lod": lod, "tris": len(me.loop_triangles), "materials": [m for m in mb.mats]})
    objs.append(obj)
    if lod == 0:
        for kind in ("doors", "windows", "chimneys", "lanterns", "berths", "lights"):
            items = list(info.get(kind, [])) + list(info.get("anchors", {}).get(kind, []))
            if items:
                report["anchors"][kind] = [{"p": g(a["p"]), **({"n": g(a["n"])} if "n" in a else {}), **({"w": round(a["w"], 3), "h": round(a["h"], 3)} if "w" in a else {})} for a in items]
        report["colliders"] = [{"c": g(c["c"]), "h": [round(c["h"][0], 3), round(c["h"][2], 3), round(c["h"][1], 3)], "rotY": round(c.get("rotz", 0), 4)} for c in info.get("colliders", [])]
        co = [v.co for v in me.vertices]
        report["bbox"] = {"min": [round(min(v.x for v in co), 3), round(min(v.z for v in co), 3), round(min(-v.y for v in co), 3)], "max": [round(max(v.x for v in co), 3), round(max(v.z for v in co), 3), round(max(-v.y for v in co), 3)]}
        if "stones" in info:
            report["stones"] = info["stones"]
        if "extra" in info:
            report["extra"] = info["extra"]
work = os.path.join(ROOT, "assets-src", "work", "env2")
os.makedirs(work, exist_ok=True)
bpy.ops.object.select_all(action="DESELECT")
for o in objs:
    o.select_set(True)
glb = os.path.join(work, f"{aid}.export.glb")
bpy.ops.export_scene.gltf(filepath=glb, export_format="GLB", use_selection=True, export_apply=True, export_yup=True, export_image_format="NONE", export_materials="EXPORT", export_texcoords=True, export_normals=True, export_cameras=False, export_lights=False, export_animations=False, export_skins=False, export_extras=False)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(work, f"{aid}.blend"))
json.dump(report, open(os.path.join(work, f"{aid}.build.json"), "w"), indent=1)
print("ENV2BUILD OK", aid, [l["tris"] for l in report["lods"]])
