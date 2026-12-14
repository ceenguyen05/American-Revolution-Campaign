"""56_tree_build.py: one ART-12 tree (specs/env/trees.json) -> work/env2/<id>.export.glb + .blend + .build.json.

Blender headless: blender -b --factory-startup -P 56_tree_build.py -- --id tree_oak_a
Same contract as 53_env2_build.py: LOD nodes <id>_LOD0..n, materials env_<texture> (bark scan, env_tree_cards for the
alpha-cut spray cards), output in glTF space (Y up), a trunk collider and the bbox in the .build.json.
Generator: common/treegen.py."""
import json
import os
import sys

import bpy

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "common"))
import treegen  # noqa: E402

args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
aid = args[args.index("--id") + 1]
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
doc = json.load(open(os.path.join(HERE, "specs", "env", "trees.json"), encoding="utf8"))
spec = dict(doc["assets"][aid])
spec["id"] = aid
tiles = {k: tuple(v["tileM"]) for k, v in doc["materials"].items() if "tileM" in v}
tiles["tree_cards"] = (1.0, 1.0)
tiles["tree_leaf"] = (1.0, 1.0)  # card textures use their own UVs
tiles["tree_leaf2"] = (1.0, 1.0)  # ART-25: the elm and apple leaf atlas

bpy.ops.wm.read_factory_settings(use_empty=True)
seed = sum(ord(c) for c in aid)
report = {"id": aid, "title": spec.get("title"), "kind": "tree", "budget": spec["budget"], "set": spec.get("set"), "species": spec["species"], "state": spec.get("state"), "lods": [], "anchors": {}, "colliders": []}
objs = []
sk = None
for lod in range(spec.get("lods", 2)):
    mb, sk = treegen.build_tree(spec, tiles, lod, seed, doc[doc["materials"][spec["cardMaterial"]]["atlas"]] if spec.get("cardMaterial") in ("tree_leaf", "tree_leaf2") else doc["atlas"], skeleton=sk)
    bark_index = mb.mi(spec["bark"])
    obj = mb.build()
    treegen.finalize_normals(obj, bark_index)
    me = obj.data
    me.calc_loop_triangles()
    split = {}
    for t in me.loop_triangles:
        nm = mb.mats[t.material_index]
        split[nm] = split.get(nm, 0) + 1
    report["lods"].append({"lod": lod, "tris": len(me.loop_triangles), "materials": list(mb.mats), "trisByMaterial": split})
    objs.append(obj)
    if lod == 0:
        co = [v.co for v in me.vertices]
        report["bbox"] = {"min": [round(min(v.x for v in co), 3), round(min(v.z for v in co), 3), round(min(-v.y for v in co), 3)], "max": [round(max(v.x for v in co), 3), round(max(v.z for v in co), 3), round(max(-v.y for v in co), 3)]}
        r = float(spec["trunkR"]) * 0.9
        hh = min(float(spec["clear"]) * 0.7, 3.0)
        report["colliders"] = [{"c": [0.0, round(hh, 3), 0.0], "h": [round(r, 3), round(hh, 3), round(r, 3)], "rotY": 0.0}]
        report["anchors"] = {"crown": [{"p": [0.0, round(float(spec["clear"]) + (float(spec["height"]) - float(spec["clear"])) * 0.5, 3), 0.0]}]}
work = os.path.join(ROOT, "assets-src", "work", "env2")
os.makedirs(work, exist_ok=True)
bpy.ops.object.select_all(action="DESELECT")
for o in objs:
    o.select_set(True)
glb = os.path.join(work, f"{aid}.export.glb")
bpy.ops.export_scene.gltf(filepath=glb, export_format="GLB", use_selection=True, export_apply=True, export_yup=True, export_image_format="NONE", export_materials="EXPORT", export_texcoords=True, export_normals=True, export_cameras=False, export_lights=False, export_animations=False, export_skins=False, export_extras=False)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(work, f"{aid}.blend"))
json.dump(report, open(os.path.join(work, f"{aid}.build.json"), "w"), indent=1)
print("ENV2BUILD OK", aid, [l["tris"] for l in report["lods"]], [l["trisByMaterial"] for l in report["lods"]])
