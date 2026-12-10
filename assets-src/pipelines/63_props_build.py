"""63_props_build.py: one ART-18 prop of pack set-11-props (specs/env/props.json) -> work/env2/<id>.export.glb + .blend + .build.json.

Blender headless: blender -b --factory-startup -P 63_props_build.py -- --id rk_boulder_a
Rocks and the corduroy road come from common/envkit3.py, winter trees from common/treegen.py (same build as 56_tree_build.py).
Same contract as 53 and 56: LOD nodes <id>_LOD0..n, placeholder materials env_<texture>[__<paint>], output in glTF space (Y up),
anchors, colliders and bbox in the .build.json. A separate script so the ART-12 and ART-17 assets keep their build hashes."""
import json
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "common"))
import envkit3  # noqa: E402
import envkit6  # noqa: E402
import envkit7  # noqa: E402
import treegen  # noqa: E402

args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
aid = args[args.index("--id") + 1]
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
spec = dict(json.load(open(os.path.join(HERE, "specs", "env", "props.json"), encoding="utf8"))["assets"][aid])
spec["id"] = aid
mats = json.load(open(os.path.join(HERE, "specs", "env", "materials.json"), encoding="utf8"))["materials"]
tiles = {k: tuple(v["tileM"]) for k, v in mats.items()}
tdoc = json.load(open(os.path.join(HERE, "specs", "env", "trees.json"), encoding="utf8"))
tiles.update({k: tuple(v["tileM"]) for k, v in tdoc["materials"].items() if "tileM" in v})
tiles["tree_cards"] = (1.0, 1.0)

bpy.ops.wm.read_factory_settings(use_empty=True)
seed = sum(ord(c) for c in aid)
g = lambda p: [round(p[0], 3), round(p[2], 3), round(-p[1], 3)]
objs = []
report = {"id": aid, "title": spec.get("title"), "kind": spec["kind"], "budget": spec["budget"], "set": spec.get("set"), "lods": [], "anchors": {}, "colliders": []}
if spec["kind"] == "tree":
    report.update({"species": spec["species"], "state": spec.get("state")})
sk = None
for lod in range(spec.get("lods", 3)):
    if spec["kind"] == "tree":
        mb, sk = treegen.build_tree(spec, tiles, lod, seed, tdoc["atlas"], skeleton=sk)
        bark_index = mb.mi(spec["bark"])
        obj = mb.build()
        treegen.finalize_normals(obj, bark_index)
        info = {}
    else:
        mb, info = {**envkit3.BUILDERS, "wagon": envkit6.BUILDERS["wagon"], **envkit7.BUILDERS}[spec["kind"]](spec, tiles, lod, seed)
        obj = mb.build()
    me = obj.data
    me.calc_loop_triangles()
    report["lods"].append({"lod": lod, "tris": len(me.loop_triangles), "materials": list(mb.mats)})
    objs.append(obj)
    if lod == 0:
        co = [v.co for v in me.vertices]
        report["bbox"] = {"min": [round(min(v.x for v in co), 3), round(min(v.z for v in co), 3), round(min(-v.y for v in co), 3)], "max": [round(max(v.x for v in co), 3), round(max(v.z for v in co), 3), round(max(-v.y for v in co), 3)]}
        if spec["kind"] == "tree":
            r = float(spec["trunkR"]) * 0.9
            hh = min(float(spec["clear"]) * 0.7, 3.0)
            report["colliders"] = [{"c": [0.0, round(hh, 3), 0.0], "h": [round(r, 3), round(hh, 3), round(r, 3)], "rotY": 0.0}]
            report["anchors"] = {"crown": [{"p": [0.0, round(float(spec["clear"]) + (float(spec["height"]) - float(spec["clear"])) * 0.5, 3), 0.0]}]}
        else:
            report["colliders"] = [{"c": g(c["c"]), "h": [round(c["h"][0], 3), round(c["h"][2], 3), round(c["h"][1], 3)], "rotY": round(c.get("rotz", 0), 4)} for c in info.get("colliders", [])]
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
