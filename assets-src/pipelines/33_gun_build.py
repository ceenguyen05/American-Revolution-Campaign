"""33_gun_build.py: ART-09 flintlock long arms -> work/fp/guns.export.glb + .blend + .build.json (+ preview sheets).

Runs headless:
  blender -b --factory-startup -noaudio --python-exit-code 1 --python assets-src/pipelines/33_gun_build.py -- [--only id,id] [--no-render]

Geometry comes from common/gungen.py (gun frame: origin at the pan, muzzle toward -Y, lock on -X). Objects:
  <v>_LOD<n>_body     stock, barrel, lock plate, furniture (wood / iron / brass, one primitive each)
  <v>_LOD<n>_cock     the cock in the down pose; pivot COCK_PIVOT   (LOD1 and LOD0; folded into the body at LOD2)
  <v>_LOD<n>_frizzen  the frizzen closed; pivot FRIZZEN_PIVOT
  <v>_LOD<n>_rammer   the ramrod in its stored place (LOD0 and LOD1)
  <v>_LOD<n>_bayonet  socket and blade (variants with a bayonet)
Materials are untextured placeholders `<v>_wood|iron|brass`; 77_fp_optimize.mjs binds the shared gun textures.
All parts keep gun-frame coordinates (nothing is moved to its pivot): the animation bones carry the pivots.
Output positions are in glTF space (Y up) after export; the report lists anchors in both.
"""
import json
import math
import os
import sys

sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import bpy  # noqa: E402
import bmesh  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402

from common import gungen, state  # noqa: E402

STEP = "33_gun_build"
WORK = os.path.join(state.ASSETS_SRC, "work", "fp")
OUT = os.path.join(state.ASSETS_SRC, "out", "fp")


def make_obj(pb, name, variant):
    me = bpy.data.meshes.new(name)
    me.from_pydata(pb.v, [], [f[0] for f in pb.f])
    me.update()
    mats = pb.mats()
    for m in mats:
        me.materials.append(get_mat(variant, m))
    uvl = me.uv_layers.new(name="UVMap")
    for poly, (idx, mat, smooth, uvs) in zip(me.polygons, pb.f):
        poly.material_index = mats.index(mat)
        poly.use_smooth = smooth
        for li, uv in zip(poly.loop_indices, uvs):
            uvl.data[li].uv = uv
    obj = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(obj)
    return obj


_MATS = {}


def get_mat(variant, kind):
    key = f"{variant['id']}_{kind}"
    if key in _MATS:
        return _MATS[key]
    m = bpy.data.materials.new(key)
    m.use_nodes = True
    bsdf = m.node_tree.nodes["Principled BSDF"]
    col = variant[kind]
    bsdf.inputs["Base Color"].default_value = col
    # a 2x2 image of the base colour feeds Base Color: the glTF exporter writes TEXCOORD_0 only for a material that
    # samples a texture, and 77_fp_optimize swaps these placeholders for the KTX2 gun maps
    img = bpy.data.images.new(f"{key}_uv", 2, 2)
    img.pixels = list(col[:3]) + [1.0] * 1 + list(col[:3]) + [1.0] + list(col[:3]) + [1.0] + list(col[:3]) + [1.0]
    tn = m.node_tree.nodes.new("ShaderNodeTexImage")
    tn.image = img
    m.node_tree.links.new(tn.outputs["Color"], bsdf.inputs["Base Color"])
    bsdf.inputs["Metallic"].default_value = 0.0 if kind == "wood" else 1.0
    bsdf.inputs["Roughness"].default_value = 0.55 if kind == "wood" else 0.4
    m.diffuse_color = col
    m.metallic = 0.0 if kind == "wood" else 1.0
    m.roughness = 0.55 if kind == "wood" else 0.4
    _MATS[key] = m
    return m


def gl(p):
    """Blender gun-frame point -> glTF (Y up)."""
    return [round(p[0], 4), round(p[2], 4), round(-p[1], 4)]


def main():
    args = state.script_args()
    spec = state.read_json(os.path.join(state.SPECS_DIR, "fp", "guns.json"))
    only = args.get("only")
    ids = [i for i in spec["variants"] if not only or i in only.split(",")]
    os.makedirs(WORK, exist_ok=True)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    report = {"version": 1, "variants": {}, "lock": {
        "cockPivot": gl(gungen.COCK_PIVOT), "frizzenPivot": gl(gungen.FRIZZEN_PIVOT),
        "cockPivotBlender": list(gungen.COCK_PIVOT), "frizzenPivotBlender": list(gungen.FRIZZEN_PIVOT),
        "cockHalfDeg": gungen.COCK_HALF_DEG, "cockFullDeg": gungen.COCK_FULL_DEG, "frizzenOpenDeg": gungen.FRIZZEN_OPEN_DEG}}
    objs = []
    for vid in ids:
        v = gungen.VARIANTS[vid]
        vr = {"label": v["label"], "kind": v["kind"], "barrelM": v["barrel_len"], "bayonet": bool(v["bayonet"]), "lods": []}
        for lod in spec["lods"]:
            r = gungen.build_variant(v, lod)
            tris = 0
            entry = {"lod": lod, "parts": {}}
            for part in ("body", "cock", "frizzen", "rammer", "bayonet"):
                pb = r.get(part)
                if pb is None or (hasattr(pb, "f") and not pb.f):
                    continue
                if part == "bayonet" and not v["bayonet"]:
                    continue
                o = make_obj(pb, f"{vid}_LOD{lod}_{part}", v)
                objs.append(o)
                entry["parts"][part] = {"tris": pb.tri_count(), "materials": pb.mats()}
                tris += pb.tri_count()
            entry["tris"] = tris
            vr["lods"].append(entry)
            if lod == 0:
                vr["anchors"] = {k: gl(p) for k, p in r["anchors"].items()}
                vr["anchorsBlender"] = {k: [round(c, 4) for c in p] for k, p in r["anchors"].items()}
                vr["yEnd"] = round(r["yEnd"], 4)
                vr["yMuzzle"] = round(r["yMuzzle"], 4)
                vr["rod"] = {"axisZ": r["rodAxisZ"], "y0": round(r["rodY0"], 4), "length": round(r["rodLen"], 4)}
        report["variants"][vid] = vr
        state.log(f"  {vid}: LOD tris " + ", ".join(str(e["tris"]) for e in vr["lods"]))
    # export (everything unparented at the origin)
    for o in bpy.context.scene.objects:
        o.select_set(o in objs)
    glb = os.path.join(WORK, "guns.export.glb")
    bpy.ops.export_scene.gltf(
        filepath=glb, export_format="GLB", use_selection=True, export_yup=True, export_apply=False,
        export_image_format="NONE", export_materials="EXPORT", export_texcoords=True, export_normals=True,
        export_cameras=False, export_lights=False, export_animations=False, export_skins=False, export_extras=False)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(WORK, "guns.blend"), compress=True)
    state.write_json(os.path.join(WORK, "guns.build.json"), report)
    if "--no-render" not in sys.argv:
        render_sheets(ids, objs)
    state.log(f"{STEP} OK ({len(ids)} variants)")


def setup_world():
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_WORKBENCH"
    sc.display.shading.light = "STUDIO"
    sc.display.shading.color_type = "MATERIAL"
    sc.display.shading.show_cavity = True
    sc.render.resolution_x, sc.render.resolution_y = 1200, 340
    sc.render.film_transparent = False
    sc.world = bpy.data.worlds.new("w")
    sc.world.color = (0.55, 0.57, 0.6)
    return sc


def v_muzzle(v):
    return -(v['barrel_len'] - v['breech_back'])


def render_sheets(ids, objs):
    sc = setup_world()
    os.makedirs(os.path.join(OUT, "preview"), exist_ok=True)
    cam_d = bpy.data.cameras.new("c")
    cam_d.type = "ORTHO"
    cam = bpy.data.objects.new("c", cam_d)
    sc.collection.objects.link(cam)
    sc.camera = cam
    for vid in ids:
        v = gungen.VARIANTS[vid]
        for o in objs:
            o.hide_render = not (o.name.split("_LOD")[0] == vid and o.name.split("_LOD")[1].startswith("0"))
        shots = {
            "side": ("ORTHO", (-3.0, -0.35, 0.0), (math.radians(90), 0, math.radians(-90)), 1.75, (1200, 340)),
            "top": ("ORTHO", (0.0, -0.35, 3.0), (0, 0, math.radians(90)), 1.75, (1200, 340)),
            "lock": ("ORTHO", (-3.0, 0.03, 0.0), (math.radians(90), 0, math.radians(-90)), 0.42, (700, 460)),
            "butt": ("ORTHO", (-3.0, 0.22, -0.05), (math.radians(90), 0, math.radians(-90)), 0.42, (700, 460)),
            "muzzle": ("ORTHO", (-3.0, v_muzzle(v) + 0.1, 0.0), (math.radians(90), 0, math.radians(-90)), 0.42, (700, 460)),
            "persp": ("PERSP", (-0.35, 0.62, 0.22), (math.radians(78), 0, math.radians(-148)), 0.0, (1000, 600)),
        }
        for vname, (typ, loc, rot, scale, res) in shots.items():
            cam_d.type = typ
            if typ == "ORTHO":
                cam_d.ortho_scale = scale
            else:
                cam_d.lens = 38
            cam.location, cam.rotation_euler = loc, rot
            sc.render.resolution_x, sc.render.resolution_y = res
            sc.render.filepath = os.path.join(OUT, "preview", f"gun_{vid}_{vname}.png")
            bpy.ops.render.render(write_still=True)
    state.log("  previews in out/fp/preview")


try:
    main()
except Exception as exc:
    state.log(f"{STEP} FAILED: {exc}")
    raise
