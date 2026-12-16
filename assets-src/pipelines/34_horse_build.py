"""34_horse_build.py: ART-10 saddle horse, Blender 5.3 headless. Own work, built from rings, lofts and muscle blobs (common/horsegen.py).
Articulated, not skinned: the body (barrel, neck, head, ears, eyes, mane) is one rigid mesh per LOD; each leg is two rigid
segments on pivot empties (leg_FL > knee_FL, and the hind pair hock_HL / hock_HR), the tail is a separate pivot with its locks.
The engine drives the pivots from its gait sim (see horse.kit.json: gaits, pivots, anchors).
  blender -b --factory-startup -P 34_horse_build.py -- --out <dir>
Writes <dir>/horse.export.glb and <dir>/horse.build.json.

Second pass (audit item 3): the torso is a voxel union of the barrel, neck, head and muscle blobs, re-meshed to clean quads
with QuadriFlow (one source, one target per LOD); legs and hair are direct lofts and ribbons (see horsegen.py)."""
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

# quads asked of QuadriFlow for the torso per LOD (triangles are about twice that)
BODY_QUADS = [1450, 620, 205]
LEG_DETAIL = [dict(up_sides=12, lo_sides=10, per_seg=2), dict(up_sides=8, lo_sides=7, per_seg=1), dict(up_sides=6, lo_sides=6, per_seg=1)]
MANE = [dict(count=44, width=0.95, segs=6), dict(count=16, width=1.9, segs=3), dict(count=8, width=3.2, segs=2)]
TAIL = [dict(count=30, width=1.0, segs=6), dict(count=11, width=1.9, segs=4), dict(count=5, width=3.4, segs=3)]
VOXEL_BODY = 0.012
rnd = random.Random(1775)
SPEC = json.load(open(os.path.join(HERE, "specs", "horse.json")))
CU = SPEC["coatUv"]  # position-based coat UV: one texture serves every LOD (see horse_textures.mjs, which paints the same function)
TAILHEAD = Vector((0.0, -0.80, 1.36))
ONLY = [int(x) for x in argv[argv.index("--lods") + 1].split(",")] if "--lods" in argv else [0, 1, 2]  # preview builds: --lods 0

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
mat = bpy.data.materials.new("horse_coat")
mat.use_nodes = True
mat.use_backface_culling = False  # mane and tail are two-sided strips
bsdf = mat.node_tree.nodes.get("Principled BSDF")
bsdf.inputs["Base Color"].default_value = (1, 1, 1, 1)
bsdf.inputs["Roughness"].default_value = 0.78


def lin(c):
    return tuple((v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4) for v in c)


# the bay the engine tints from (BAY_REFERENCE 0x4a2f1e is the average of the painted body)
BAY, BELLY, MUZZLE, BLACK, HOOF, EAR = (
    lin((0.34, 0.175, 0.09)),
    lin((0.45, 0.30, 0.185)),
    lin((0.17, 0.12, 0.095)),
    lin((0.055, 0.047, 0.043)),
    lin((0.15, 0.125, 0.11)),
    lin((0.10, 0.075, 0.06)),
)


def mix(a, b, f):
    f = max(0.0, min(1.0, f))
    return tuple(a[i] + (b[i] - a[i]) * f for i in range(3))


def sstep(e0, e1, x):
    t = max(0.0, min(1.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)


def hash3(x, y, z):
    return (math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453) % 1.0


def vnoise(x, y, z):
    """Smooth value noise in [0, 1]."""
    xi, yi, zi = math.floor(x), math.floor(y), math.floor(z)
    xf, yf, zf = x - xi, y - yi, z - zi
    xf, yf, zf = xf * xf * (3 - 2 * xf), yf * yf * (3 - 2 * yf), zf * zf * (3 - 2 * zf)
    c = [[[hash3(xi + i, yi + j, zi + k) for k in (0, 1)] for j in (0, 1)] for i in (0, 1)]
    x00 = c[0][0][0] + (c[1][0][0] - c[0][0][0]) * xf
    x10 = c[0][1][0] + (c[1][1][0] - c[0][1][0]) * xf
    x01 = c[0][0][1] + (c[1][0][1] - c[0][0][1]) * xf
    x11 = c[0][1][1] + (c[1][1][1] - c[0][1][1]) * xf
    y0 = x00 + (x10 - x00) * yf
    y1 = x01 + (x11 - x01) * yf
    return y0 + (y1 - y0) * zf


EYES = hg.eye_positions()


def coat_colour(kind, p):
    x, y, z = p
    n1 = vnoise(x * 7 + 3, y * 7 + 1, z * 7 + 5) - 0.5   # coat patches, about 15 cm
    n2 = vnoise(x * 19, y * 19, z * 19) - 0.5            # finer variation
    if kind == "black":
        c = BLACK
        return tuple(max(0.0, v * (1.0 + 0.5 * n1 + 0.4 * n2)) for v in c)
    if kind == "leg":
        c = mix(BAY, BLACK, sstep(0.62, 0.42, z))
        c = mix(c, HOOF, sstep(0.105, 0.075, z))
        return tuple(max(0.0, v * (1.0 + 0.30 * n1)) for v in c)
    # body: bay, a lighter belly and inner thigh, darker over the spine, shaded under the neck and between the legs
    c = mix(BAY, BELLY, sstep(1.02, 0.80, z) * (1.0 if abs(x) < 0.30 else 0.7))
    c = mix(c, BELLY, sstep(0.08, 0.0, abs(x)) * sstep(1.3, 0.9, z) * 0.35)           # inner flank
    c = mix(c, tuple(v * 1.25 for v in BAY), sstep(0.06, 0.16, abs(x)) * sstep(1.12, 1.30, z) * sstep(1.50, 1.30, z) * 0.35)  # muscle sheen on the barrel side
    c = mix(c, mix(BAY, BLACK, 0.45), sstep(1.43, 1.50, z) * sstep(0.10, 0.0, abs(x)) * sstep(0.7, 0.0, y) * 0.5)               # dorsal stripe fading to the withers
    c = mix(c, MUZZLE, sstep(1.34, 1.44, y) * sstep(1.64, 1.50, z))
    c = mix(c, BLACK, sstep(2.0, 2.075, z) * sstep(0.12, 0.05, abs(x)) * 0.0)
    c = mix(c, EAR, sstep(2.03, 2.10, z) * sstep(0.2, 0.04, abs(x) - 0.04))           # ear tips
    c = mix(c, BLACK, sstep(0.95, 0.80, z) * sstep(0.35, 0.18, abs(x)) * sstep(0.55, 0.65, y) * 0.0)
    shade = 0.88 + 0.12 * sstep(0.7, 1.15, z)             # umbra under the belly and neck throat
    shade = shade * (1.0 - 0.18 * sstep(0.12, 0.0, abs(x)) * sstep(1.05, 0.85, z))
    eye = 1.0
    for e in EYES:
        d = (Vector(p) - e).length
        if d < 0.032:
            eye = 0.0 if d < 0.028 else 0.5
    c = tuple(max(0.0, v * shade * (1.0 + 0.16 * n1 + 0.07 * n2)) for v in c)
    return tuple(v * (0.05 + 0.95 * eye) if eye < 1.0 else v for v in c)


def uv_body(p):
    """Side projection: u from the nose-tail axis, v from the height (x ignored, so left and right share one coat)."""
    u = CU["uBlock"] * min(1.0, max(0.0, (p[1] - CU["y0"]) / (CU["y1"] - CU["y0"])))
    v = min(0.985, max(0.005, p[2] / CU["z1"]))
    return (u, v)


def shade_value(kind, p):
    """Neutral grey shading for COLOR_0 (the coat hue and pattern are in the KTX2 coat map): umbra, muscle sheen, eyes, patchy variation."""
    x, y, z = p
    n1 = vnoise(x * 7 + 3, y * 7 + 1, z * 7 + 5) - 0.5
    n2 = vnoise(x * 19, y * 19, z * 19) - 0.5
    if kind == "black":  # mane and tail locks
        return max(0.25, min(1.0, 0.72 + 0.55 * n1 + 0.35 * n2))
    if kind == "leg":
        return max(0.4, min(1.0, 0.86 * (1.0 + 0.30 * n1)))
    s = 0.88 + 0.12 * sstep(0.7, 1.15, z)
    s *= 1.0 - 0.18 * sstep(0.12, 0.0, abs(x)) * sstep(1.05, 0.85, z)
    s *= 1.0 + 0.10 * sstep(0.06, 0.16, abs(x)) * sstep(1.12, 1.30, z) * sstep(1.50, 1.30, z)
    s *= 1.0 + 0.16 * n1 + 0.07 * n2
    s = max(0.0, min(1.0, 0.86 * s))
    for e in EYES:
        d = (Vector(p) - e).length
        if d < 0.032:
            s *= 0.05 if d < 0.028 else 0.5
    return s


def set_uvs(me, uvs):
    layer = me.uv_layers.new(name="UVMap")
    for loop in me.loops:
        layer.data[loop.index].uv = uvs[loop.vertex_index]


def tris_of(me):
    return sum(max(1, len(p.vertices) - 2) for p in me.polygons)


def bm_to_obj(bm, name):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    scene.collection.objects.link(ob)
    return ob


def activate(ob):
    bpy.ops.object.select_all(action="DESELECT")
    bpy.context.view_layer.objects.active = ob
    ob.select_set(True)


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


kind_top_profile = None


def finish_mesh(me, kinds, shift=None):
    """Per-vertex coat colour (kinds: callable index -> kind, positions still in world space), smooth shading, material."""
    attr = me.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
    uvs = []
    for i, v in enumerate(me.vertices):
        kind = kinds(i)
        s = shade_value(kind, tuple(v.co))
        attr.data[i].color = (s, s, s, 1.0)
        uvs.append(tuple(CU["hair"]) if kind == "black" else uv_body(tuple(v.co)))
    me.color_attributes.active_color = attr
    set_uvs(me, uvs)
    if kind_top_profile is not None:
        for v in me.vertices:
            kind_top_profile.append((v.co.y, v.co.z, abs(v.co.x)))
    if shift is not None:
        me.transform(Matrix.Translation(-shift))
    for p in me.polygons:
        p.use_smooth = True
    me.materials.append(mat)


report = {"lods": [], "nodes": {}}
BODY_PROFILE = []
root = empty("horse", Vector())

# ---- torso: voxel union, then QuadriFlow per LOD
bm = bmesh.new()
hg.torso_source(bm)
src = bm_to_obj(bm, "torso_src")
activate(src)
src.data.remesh_voxel_size = VOXEL_BODY
src.data.remesh_voxel_adaptivity = 0.0
bpy.ops.object.voxel_remesh()
sm = src.modifiers.new("smooth", "SMOOTH")
sm.factor, sm.iterations = 0.35, 2
bpy.ops.object.modifier_apply(modifier="smooth")
print("torso voxel faces", len(src.data.polygons))

body_lods = []
for li, quads in enumerate(BODY_QUADS):
    if li not in ONLY:
        continue
    ob = src.copy()
    ob.data = src.data.copy()
    scene.collection.objects.link(ob)
    activate(ob)
    bpy.ops.object.quadriflow_remesh(mode="FACES", target_faces=quads, use_mesh_symmetry=True, use_preserve_sharp=False, use_preserve_boundary=False, smooth_normals=True)
    me = ob.data
    me.name = f"horse_body_LOD{li}"
    nb = len(me.vertices)
    # eyes and nostrils are joined after the re-mesh so they stay round
    b2 = bmesh.new()
    b2.from_mesh(me)
    for e in EYES:
        bmesh.ops.create_uvsphere(b2, u_segments=10 if li < 2 else 6, v_segments=7 if li < 2 else 4, radius=0.0215, matrix=Matrix.Translation(e))
    if li < 2:
        fwd, down = hg.head_frame()
        for sx in (-1, 1):
            c = hg.NOSE + down * 0.012 + Vector((sx * 0.027, 0.0, 0.0)) - fwd * 0.012
            hg.blob(b2, c, (0.012, 0.018, 0.012), (0, 0, 0), (8, 5))
    b2.to_mesh(me)
    b2.free()
    # mane, rigid with the body
    bm_m = bmesh.new()
    bm_m.from_mesh(me)
    n_before = len(bm_m.verts)
    hg.build_mane(bm_m, random.Random(11), **MANE[li])
    bm_m.to_mesh(me)
    bm_m.free()
    kind_top_profile = BODY_PROFILE if li == ONLY[0] else None
    finish_mesh(me, lambda i, nb=n_before: "black" if i >= nb else "body")
    kind_top_profile = None
    obj = add_mesh(me, f"horse_body_LOD{li}", root)
    bpy.data.objects.remove(ob)
    body_lods.append(obj)
    report["nodes"][obj.name] = tris_of(me)
bpy.data.objects.remove(src)

# ---- legs
PIV = {}
for leg, prefix in (("front", "F"), ("hind", "H")):
    for sx, side in ((-1, "L"), (1, "R")):
        nm = prefix + side
        top, joint = hg.leg_pivots(leg, sx)
        e_top = empty(f"leg_{nm}", top, root)
        e_joint = empty(("knee_" if leg == "front" else "hock_") + nm, joint - top, e_top)
        PIV[nm] = {"top": [round(v, 4) for v in top], "joint": [round(v, 4) for v in joint], "topNode": e_top.name, "jointNode": e_joint.name}
        for part, parent, shift in (("upper", e_top, top), ("lower", e_joint, joint)):
            for li in ONLY:
                d = LEG_DETAIL[li]
                bmx = bmesh.new()
                hg.leg_segment(bmx, leg, sx, part, sides=d["up_sides"] if part == "upper" else d["lo_sides"], per_seg=d["per_seg"])
                bmesh.ops.recalc_face_normals(bmx, faces=bmx.faces[:])
                me = bpy.data.meshes.new(f"horse_{part}{nm}_LOD{li}")
                bmx.to_mesh(me)
                bmx.free()
                finish_mesh(me, lambda i: "leg", shift)
                ob = add_mesh(me, f"horse_{part}{nm}_LOD{li}", parent)
                report["nodes"][ob.name] = tris_of(me)

# ---- tail (pivot at the tail head)
e_tail = empty("tail", TAILHEAD, root)
for li in ONLY:
    b4 = bmesh.new()
    n_dock = len(hg.build_tail(b4, random.Random(23), **TAIL[li])[0])
    bmesh.ops.recalc_face_normals(b4, faces=[])
    me = bpy.data.meshes.new(f"horse_tail_LOD{li}")
    b4.to_mesh(me)
    b4.free()
    # the dock is the first lofted tube: its vertices come first; paint it in the coat, the hair black
    attr = me.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
    uvs = []
    for i, v in enumerate(me.vertices):
        if i < n_dock + 2:  # the dock is the coat, shaded darker toward the tip
            s = 0.78 * (0.55 + 0.4 * sstep(-0.05, -0.2, v.co.y)) + 0.22
            uvs.append(uv_body(tuple(v.co + TAILHEAD)))
        else:
            s = shade_value("black", (v.co.x + 3 * li, v.co.y, v.co.z))
            uvs.append(tuple(CU["hair"]))
        attr.data[i].color = (s, s, s, 1.0)
    me.color_attributes.active_color = attr
    set_uvs(me, uvs)
    for p in me.polygons:
        p.use_smooth = True
    me.materials.append(mat)
    ob = add_mesh(me, f"horse_tail_LOD{li}", e_tail)
    report["nodes"][ob.name] = tris_of(me)

# ---- tack (ART-10b): saddle, cloth, girth, leathers, stirrups, bridle, reins; rigid with the body, one mesh per LOD
for li in ONLY:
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
    set_uvs(me, [tuple(CU["white"])] * len(me.vertices))  # the coat map has a white patch here: the tack keeps its own colours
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
report["tailPivot"] = [round(v, 4) for v in TAILHEAD]
# topline of the body (for the dorsal stripe): highest z per 4 cm of y among near-centre vertices
top = {}
for (y, z, ax) in BODY_PROFILE:
    if ax < 0.16:
        k = round(y / 0.04)
        if z > top.get(k, -9):
            top[k] = z
report["spineTop"] = [[round(k * 0.04, 3), round(z, 3)] for k, z in sorted(top.items())]
report["nose"] = [round(v, 4) for v in hg.NOSE]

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
