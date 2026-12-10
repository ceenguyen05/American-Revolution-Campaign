"""34_horse_build.py: ART-10 saddle horse, Blender 5.3 headless. Own work, built from rings and lofts (common/horsegen.py).
Articulated, not skinned: the body (barrel, neck, head, ears, eyes, mane) is one rigid mesh per LOD; each leg is two rigid
segments on pivot empties (leg_FL > knee_FL, and the hind pair hock_HL / hock_HR), the tail is a separate pivot with its locks.
The engine drives the pivots from its gait sim (see horse.kit.json: gaits, pivots, anchors).
  blender -b --factory-startup -P 34_horse_build.py -- --out <dir>
Writes <dir>/horse.export.glb and <dir>/horse.build.json."""
import json
import math
import os
import random
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, "common"))
import horsegen as hg  # noqa: E402
import tackgen as tg  # noqa: E402

argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
OUT = argv[argv.index("--out") + 1] if "--out" in argv else os.path.join(HERE, "..", "work", "horse")
os.makedirs(OUT, exist_ok=True)

LOD_BODY = [3100, 1300, 450]
LOD_UPPER = [240, 100, 40]
LOD_LOWER = [330, 140, 60]
VOXEL_BODY, VOXEL_LEG = 0.016, 0.010
rnd = random.Random(1775)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
mat = bpy.data.materials.new("horse_coat")
mat.use_nodes = True
bsdf = mat.node_tree.nodes.get("Principled BSDF")
bsdf.inputs["Base Color"].default_value = (1, 1, 1, 1)
bsdf.inputs["Roughness"].default_value = 0.78


def lin(c):
    return tuple((v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4) for v in c)


BAY, BELLY, MUZZLE, BLACK, HOOF = lin((0.33, 0.17, 0.085)), lin((0.46, 0.30, 0.18)), lin((0.12, 0.095, 0.08)), lin((0.05, 0.043, 0.04)), lin((0.12, 0.105, 0.095))


def mix(a, b, f):
    f = max(0.0, min(1.0, f))
    return tuple(a[i] + (b[i] - a[i]) * f for i in range(3))


def sstep(e0, e1, x):
    t = max(0.0, min(1.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)


def hash3(x, y, z):
    return (math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453) % 1.0


EYES = []
_hp, _hr = hg.head_rings()
_fwd = (hg.NOSE - hg.POLL).normalized()
_down = Vector((1, 0, 0)).cross(_fwd)
if _down.z > 0:
    _down = -_down
for sx in (-1, 1):
    EYES.append(hg.POLL + _fwd * (0.58 * 0.22) + _down * 0.075 + Vector((sx * 0.1, 0, 0)))


def coat_colour(kind, p):
    x, y, z = p
    n = (hash3(x * 9, y * 9, z * 9) - 0.5) * 0.12
    if kind == "black":
        c = BLACK
    elif kind == "leg":
        c = mix(BAY, BLACK, sstep(0.55, 0.40, z))
        c = mix(c, HOOF, sstep(0.10, 0.06, z))
    else:
        c = mix(BAY, BELLY, sstep(1.04, 0.82, z) * (1.0 if abs(x) < 0.30 else 0.6))
        c = mix(c, MUZZLE, sstep(1.36, 1.44, y) * sstep(1.62, 1.50, z))
        c = mix(c, BLACK, sstep(2.0, 2.09, z))
        for e in EYES:
            if (Vector(p) - e).length < 0.026:
                c = lin((0.02, 0.015, 0.012))
    return tuple(max(0.0, v * (1.0 + n)) for v in c)


def bm_to_obj(bm, name):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    return ob


def remesh(ob, voxel):
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)
    ob.data.remesh_voxel_size = voxel
    ob.data.remesh_voxel_adaptivity = 0.0
    bpy.ops.object.voxel_remesh()


def tris_of(me):
    return sum(max(1, len(p.vertices) - 2) for p in me.polygons)


def lod_mesh(src, target, name, smooth=6):
    """Smooth, triangulate and collapse-decimate a copy of src to about `target` triangles; returns a new mesh datablock."""
    ob = src.copy()
    ob.data = src.data.copy()
    scene.collection.objects.link(ob)
    m = ob.modifiers.new("sm", "SMOOTH")
    m.factor, m.iterations = 0.6, smooth
    ob.modifiers.new("tri", "TRIANGULATE")
    cur = tris_of(src.data)
    d = ob.modifiers.new("dec", "DECIMATE")
    d.decimate_type = "COLLAPSE"
    d.ratio = max(0.01, min(1.0, target / max(1, cur)))
    dg = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg))
    me.name = name
    bpy.data.objects.remove(ob)
    return me


def paint(me, kind, shift=Vector()):
    """Per-vertex coat colour from world position (mesh still in world space), then shift the mesh into its pivot's frame."""
    attr = me.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
    for i, v in enumerate(me.vertices):
        c = coat_colour(kind, tuple(v.co))
        attr.data[i].color = (c[0], c[1], c[2], 1.0)
    me.color_attributes.active_color = attr
    if shift.length:
        me.transform(Matrix.Translation(-shift))
    for p in me.polygons:
        p.use_smooth = True
    me.materials.append(mat)


def empty(name, loc, parent=None):
    e = bpy.data.objects.new(name, None)
    e.empty_display_type = "PLAIN_AXES"
    e.location = loc
    scene.collection.objects.link(e)
    if parent:
        e.parent = parent
    return e


def add_mesh(me, name, parent):
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    ob.parent = parent
    return ob


report = {"lods": [], "nodes": {}}
root = empty("horse", Vector())

# ---- body: barrel + neck + head + ears (+ eyes after the remesh)
bm = bmesh.new()
rings = [hg._ring_pts(Vector((0, y, zc)), Vector((1, 0, 0)), Vector((0, 0, 1)), hw, hh, 18, 0.12) for y, zc, hw, hh in hg.BODY]
hg.loft(bm, rings, 18)
na = hg.spline(hg.NECK_AXIS, 3)
nr = []
for i in range(len(na)):
    t = i / (len(na) - 1)
    nr.append((hg.lerp_list([(0, hg.NECK_R[0][0]), (1 / 3, hg.NECK_R[1][0]), (2 / 3, hg.NECK_R[2][0]), (1, hg.NECK_R[3][0])], t), hg.lerp_list([(0, hg.NECK_R[0][1]), (1 / 3, hg.NECK_R[1][1]), (2 / 3, hg.NECK_R[2][1]), (1, hg.NECK_R[3][1])], t)))
hg.tube(bm, na, nr, 14)
hp, hr = hg.head_rings()
hg.tube(bm, hp, hr, 14)
for sx in (-1, 1):
    base = hg.POLL + Vector((sx * 0.055, -0.01, 0.0))
    tip = base + Vector((sx * 0.03, 0.025, 0.19))
    hg.tube(bm, [base, base.lerp(tip, 0.5), tip], [(0.026, 0.02), (0.027, 0.017), (0.006, 0.004)], 8)
body_src = bm_to_obj(bm, "body_src")
remesh(body_src, VOXEL_BODY)
body_src_tris = len(body_src.data.polygons)

body_lods = []
for li, target in enumerate(LOD_BODY):
    me = lod_mesh(body_src, target, f"horse_body_LOD{li}", smooth=8 if li == 0 else 5)
    # eyes: joined after decimation so they stay round
    b2 = bmesh.new()
    b2.from_mesh(me)
    for e in EYES:
        bmesh.ops.create_uvsphere(b2, u_segments=8 if li < 2 else 5, v_segments=6 if li < 2 else 4, radius=0.021, matrix=Matrix.Translation(e))
    b2.to_mesh(me)
    b2.free()
    # mane locks, rigid with the body
    dens, thick = (1.0, 1.0) if li == 0 else ((0.5, 1.9) if li == 1 else (0.25, 3.2))
    b3 = bmesh.new()
    b3.from_mesh(me)
    nb = len(b3.verts)
    for pts, rad in hg.mane_locks(random.Random(11), dens, thick):
        hg.lock(b3, pts, rad, 3)
    b3.to_mesh(me)
    b3.free()
    # paint: the lock vertices (index >= nb) take the black points colour; everything else the coat
    attr = me.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
    for i, v in enumerate(me.vertices):
        c = coat_colour("black" if i >= nb else "body", tuple(v.co))
        attr.data[i].color = (c[0], c[1], c[2], 1.0)
    me.color_attributes.active_color = attr
    for p in me.polygons:
        p.use_smooth = True
    me.materials.append(mat)
    ob = add_mesh(me, f"horse_body_LOD{li}", root)
    body_lods.append(ob)
    report["nodes"][ob.name] = tris_of(me)
bpy.data.objects.remove(body_src)

# ---- legs
PIV = {}
for leg, prefix in (("front", "F"), ("hind", "H")):
    for sx, side in ((-1, "L"), (1, "R")):
        seg = hg.segments(leg, sx)
        nm = prefix + side
        top = seg["pivotTop"]
        joint = seg["pivotJoint"]
        e_top = empty(f"leg_{nm}", top, root)
        e_joint = empty(("knee_" if leg == "front" else "hock_") + nm, joint - top, e_top)
        PIV[nm] = {"top": [round(v, 4) for v in top], "joint": [round(v, 4) for v in joint], "topNode": e_top.name, "jointNode": e_joint.name}
        for part, (pts, rad), parent, shift in (("upper", seg["upper"], e_top, top), ("lower", seg["lower"], e_joint, joint)):
            bmx = bmesh.new()
            hg.tube(bmx, pts, rad, 12)
            if part == "lower":
                hp_, hr_ = seg["hoof"]
                hg.tube(bmx, hp_, hr_, 12)
            src = bm_to_obj(bmx, f"leg_src_{nm}_{part}")
            remesh(src, VOXEL_LEG)
            for li, target in enumerate(LOD_UPPER if part == "upper" else LOD_LOWER):
                me = lod_mesh(src, target, f"horse_{part}{nm}_LOD{li}", smooth=6 if li == 0 else 3)
                paint(me, "leg", shift)
                ob = add_mesh(me, f"horse_{part}{nm}_LOD{li}", parent)
                report["nodes"][ob.name] = tris_of(me)
            bpy.data.objects.remove(src)

# ---- tail (pivot at the tail head)
TAIL = Vector((0.0, -0.84, 1.28))
e_tail = empty("tail", TAIL, root)
for li, (count, thick) in enumerate(((22, 1.0), (10, 1.9), (4, 3.4))):
    b4 = bmesh.new()
    for pts, rad in hg.tail_locks(random.Random(23), count, thick, TAIL):
        hg.lock(b4, pts, rad, 3)
    bmesh.ops.recalc_face_normals(b4, faces=b4.faces[:])
    me = bpy.data.meshes.new(f"horse_tail_LOD{li}")
    b4.to_mesh(me)
    b4.free()
    attr = me.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
    for i, v in enumerate(me.vertices):
        c = coat_colour("black", (0, 0, 0))
        attr.data[i].color = (c[0], c[1], c[2], 1.0)
    me.color_attributes.active_color = attr
    for p in me.polygons:
        p.use_smooth = True
    me.materials.append(mat)
    ob = add_mesh(me, f"horse_tail_LOD{li}", e_tail)
    report["nodes"][ob.name] = tris_of(me)

# ---- tack (ART-10b): saddle, cloth, girth, leathers, stirrups, bridle, reins; rigid with the body, one mesh per LOD
for li in range(3):
    b5 = bmesh.new()
    colors = tg.build_tack(b5, li)
    bmesh.ops.recalc_face_normals(b5, faces=[])
    me = bpy.data.meshes.new(f"horse_tack_LOD{li}")
    verts = list(b5.verts)
    cols = [colors.get(v, tg.BRIDLE) for v in verts]
    b5.to_mesh(me)
    b5.free()
    attr = me.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
    for i, c in enumerate(cols):
        c = tg.lin(c)
        attr.data[i].color = (c[0], c[1], c[2], 1.0)
    me.color_attributes.active_color = attr
    for p in me.polygons:
        p.use_smooth = True
    me.materials.append(mat)
    ob = add_mesh(me, f"horse_tack_LOD{li}", root)
    report["nodes"][ob.name] = tris_of(me)

# ---- stats per LOD and the export
for li in range(3):
    t = sum(v for k, v in report["nodes"].items() if k.endswith(f"_LOD{li}"))
    report["lods"].append({"lod": li, "tris": t})
report["pivots"] = PIV
report["tailPivot"] = [round(v, 4) for v in TAIL]

bpy.ops.object.select_all(action="SELECT")
glb = os.path.join(OUT, "horse.export.glb")
kw = dict(filepath=glb, export_format="GLB", use_selection=True, export_apply=True, export_yup=True, export_image_format="NONE", export_materials="EXPORT", export_normals=True, export_cameras=False, export_lights=False, export_animations=False, export_skins=False, export_extras=False)
try:
    bpy.ops.export_scene.gltf(export_vertex_color="ACTIVE", **kw)
except TypeError as e:
    print("export_vertex_color option rejected:", e)
    bpy.ops.export_scene.gltf(**kw)
bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, "horse.blend"))
json.dump(report, open(os.path.join(OUT, "horse.build.json"), "w"), indent=1)
print("HORSEBUILD OK", [l["tris"] for l in report["lods"]])
