"""52_env_build.py: one environment kit asset (specs/env/assets.json) -> work/env/<id>.export.glb + .blend + .build.json.

Blender headless: blender -b --factory-startup -P 52_env_build.py -- --id bldg_barn
LODs are <id>_LOD0..n objects (generators in common/envkit.py); an optional <id>_bars node for removable gate bars.
Materials are untextured placeholders named env_<texture>[__<paint>]; 73_env_optimize.mjs binds the shared
library textures and paint colours by those names. Output positions are converted to glTF space (Y up)."""
import json
import math
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "common"))
import envkit  # noqa: E402

args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
aid = args[args.index("--id") + 1]
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
spec = json.load(open(os.path.join(HERE, "specs", "env", "assets.json"), encoding="utf8"))["assets"][aid]
mats = json.load(open(os.path.join(HERE, "specs", "env", "materials.json"), encoding="utf8"))["materials"]
tiles = {k: tuple(v["tileM"]) for k, v in mats.items()}
spec["id"] = aid

bpy.ops.wm.read_factory_settings(use_empty=True)
BUILD = {"house": envkit.build_house, "hall": envkit.build_hall, "wall": envkit.build_wall, "splitrail": envkit.build_splitrail, "postrail": envkit.build_postrail, "bridge": envkit.build_bridge}[spec["kind"]]
seed = sum(ord(c) for c in aid)
objs, report = [], {"id": aid, "title": spec.get("title"), "kind": spec["kind"], "budget": spec["budget"], "lods": [], "anchors": {}, "colliders": []}
for lod in range(spec.get("lods", 3)):
    mb, info = BUILD(spec, tiles, lod, seed)
    obj = mb.build()
    # tris after triangulation
    me = obj.data
    me.calc_loop_triangles()
    report["lods"].append({"lod": lod, "tris": len(me.loop_triangles), "materials": [m for m in mb.mats]})
    objs.append(obj)
    if lod == 0:
        g = lambda p: [round(p[0], 3), round(p[2], 3), round(-p[1], 3)]
        for kind in ("doors", "windows", "chimneys"):
            report["anchors"][kind] = [{"p": g(a["p"]), **({"n": g(a["n"]), "w": round(a["w"], 3), "h": round(a["h"], 3)} if "n" in a else {})} for a in info.get(kind, [])]
        report["colliders"] = [{"c": g(c["c"]), "h": [round(c["h"][0], 3), round(c["h"][2], 3), round(c["h"][1], 3)], "rotY": round(c.get("rotz", 0), 4)} for c in info.get("colliders", [])]
        co = [v.co for v in me.vertices]
        report["bbox"] = {"min": [round(min(v.x for v in co), 3), round(min(v.z for v in co), 3), round(min(-v.y for v in co), 3)], "max": [round(max(v.x for v in co), 3), round(max(v.z for v in co), 3), round(max(-v.y for v in co), 3)]}
if spec.get("bars"):
    bm = envkit.build_bars(spec, tiles)
    o = bm.build()
    me = o.data
    me.calc_loop_triangles()
    report["parts"] = [{"node": o.name, "tris": len(me.loop_triangles)}]
    objs.append(o)
work = os.path.join(ROOT, "assets-src", "work", "env")
os.makedirs(work, exist_ok=True)
bpy.ops.object.select_all(action="DESELECT")
for o in objs:
    o.select_set(True)
glb = os.path.join(work, f"{aid}.export.glb")
bpy.ops.export_scene.gltf(filepath=glb, export_format="GLB", use_selection=True, export_apply=True, export_yup=True, export_image_format="NONE", export_materials="EXPORT", export_texcoords=True, export_normals=True, export_cameras=False, export_lights=False, export_animations=False, export_skins=False, export_extras=False)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(work, f"{aid}.blend"))
json.dump(report, open(os.path.join(work, f"{aid}.build.json"), "w"), indent=1)
print("ENVBUILD OK", aid, [l["tris"] for l in report["lods"]])
