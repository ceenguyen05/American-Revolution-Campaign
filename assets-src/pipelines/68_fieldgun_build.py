"""68_fieldgun_build.py: the split field gun of the gun drill (ART-37, pack set-11-props, specs/env/props.json `pr_gun_6pdr`)
-> work/env2/<id>.export.glb + .blend + .build.json.

Blender headless: blender -b --factory-startup -P 68_fieldgun_build.py -- --id pr_gun_6pdr
Same contract as 63 and 67 (LOD nodes <id>_LOD0..n, placeholder materials env_<texture>[__<paint>], glTF space Y up, anchors, colliders and
bbox in the .build.json) with one difference: the LOD node is the static carriage and carries three child nodes, so a consumer that only
knows `_LOD<n>` nodes (kits.ts buildingLod, lodParts) shows the whole gun, and the engine can drive the children:
  <id>_LOD<n>_barrel     pivot node, origin on the trunnion axis (pitch about X = muzzle jump; slide along its own Z = recoil)
  <id>_LOD<n>_wheel_negx pivot node, origin on the hub of the wheel at -X (roll about X)
  <id>_LOD<n>_wheel_posx pivot node, origin on the hub of the wheel at +X (roll about X)
(each pivot node has one child, <pivot>_mesh, the mesh at the identity; LOD2 is one fused static mesh with no children)
Built by common/envkit8.py. A separate script so the earlier prop assets keep their build hashes."""
import json
import os
import sys

import bpy
from mathutils import Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "common"))
import envkit8  # noqa: E402

args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
aid = args[args.index("--id") + 1]
ROOT = os.path.abspath(os.path.join(HERE, "..", ".."))
spec = dict(json.load(open(os.path.join(HERE, "specs", "env", "props.json"), encoding="utf8"))["assets"][aid])
spec["id"] = aid
mats = json.load(open(os.path.join(HERE, "specs", "env", "materials.json"), encoding="utf8"))["materials"]
tiles = {k: tuple(v["tileM"]) for k, v in mats.items()}

bpy.ops.wm.read_factory_settings(use_empty=True)
seed = sum(ord(c) for c in aid)
g = lambda p: [round(p[0], 3), round(p[2], 3), round(-p[1], 3)]
objs = []
report = {"id": aid, "title": spec.get("title"), "kind": spec["kind"], "budget": spec["budget"], "set": spec.get("set"), "lods": [], "anchors": {}, "colliders": []}


FAR_LOD = 2  # LOD2 and beyond are one fused static mesh


def place(mb, origin, name=None):
    """Build the part and move its origin to `origin` (vertices are relative to it already)."""
    obj = mb.build(name)
    obj.location = Vector(origin)
    return obj


for lod in range(spec.get("lods", 3)):
    parts, info = envkit8.build_fieldgun_split(spec, tiles, lod, seed)
    car_mb, car_o = parts["carriage"]
    tris = {"carriage": car_mb.tris(), "barrel": parts["barrel"][0].tris(), "wheel": parts["wheel"][0].tris()}
    car = place(car_mb, car_o)
    bar = place(parts["barrel"][0], parts["barrel"][1])
    wmb, wo = parts["wheel"]
    wheel_obj = place(wmb, wo)
    neg = bpy.data.objects.new(f"{aid}_LOD{lod}_wheel_negx_mesh", wheel_obj.data)  # same mesh, mirrored origin
    bpy.context.scene.collection.objects.link(neg)
    neg.location = Vector((-wo[0], wo[1], wo[2]))
    total = tris["carriage"] + tris["barrel"] + 2 * tris["wheel"]
    if lod >= FAR_LOD:
        # far level: one fused static mesh (one draw per material, no children); no recoil is visible at that range
        bpy.ops.object.select_all(action="DESELECT")
        for o in (bar, wheel_obj, neg, car):
            o.select_set(True)
        bpy.context.view_layer.objects.active = car
        bpy.ops.object.join()
        objs.append(car)
        report["lods"].append({"lod": lod, "tris": total, "trisByPart": tris, "fused": True, "materials": sorted({m.name for m in car.data.materials})})
        continue
    # near levels: each moving part is a pivot empty (origin on the point it turns about) with its mesh as a child at the identity, so the
    # meshopt quantisation transform lands on the mesh node and the pivot node keeps a clean translation and unit scale
    wheel_obj.name = f"{aid}_LOD{lod}_wheel_posx_mesh"
    pivots = {}
    for key, mesh_obj in (("barrel", bar), ("wheel_posx", wheel_obj), ("wheel_negx", neg)):
        at = Vector(mesh_obj.location)
        mesh_obj.name = f"{aid}_LOD{lod}_{key}_mesh"
        piv = bpy.data.objects.new(f"{aid}_LOD{lod}_{key}", None)
        bpy.context.scene.collection.objects.link(piv)
        piv.location = at
        piv.parent = car
        mesh_obj.location = Vector((0, 0, 0))
        mesh_obj.parent = piv
        pivots[key] = piv
    objs += [car, bar, wheel_obj, neg, *pivots.values()]
    report["lods"].append({"lod": lod, "tris": total, "trisByPart": tris, "materials": sorted({m.name for o in (car, bar, wheel_obj) for m in o.data.materials})})
    if lod == 0:
        # bbox of the whole gun at rest in glTF space
        co = []
        bpy.context.view_layer.update()
        for o in (car, bar, wheel_obj, neg):
            co += [o.matrix_world @ v.co for v in o.data.vertices]
        report["bbox"] = {"min": [round(min(v.x for v in co), 3), round(min(v.z for v in co), 3), round(min(-v.y for v in co), 3)], "max": [round(max(v.x for v in co), 3), round(max(v.z for v in co), 3), round(max(-v.y for v in co), 3)]}
        for kind in ("pivots", "muzzles", "vents"):
            items = info.get(kind, [])
            if items:
                report["anchors"][kind] = [{"p": g(a["p"]), **({"n": g(a["n"])} if "n" in a else {})} for a in items]
        report["colliders"] = [{"c": g(c["c"]), "h": [round(c["h"][0], 3), round(c["h"][2], 3), round(c["h"][1], 3)], "rotY": round(c.get("rotz", 0), 4)} for c in info.get("colliders", [])]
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
