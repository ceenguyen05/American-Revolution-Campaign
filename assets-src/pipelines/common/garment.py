"""Shared helpers for the garment steps (20_garment_build.py, 21_fit_outfit.py).

- build_human(): the MPFB body of a character spec (macros + rig), targets baked, helpers kept
  (the helper-tights shell is the projection target for pattern placement; MHCLO needs the full
  hm08 vertex order).
- Landmarks and axes from the rig: torso (vertical), arm_L/R, leg_L/R polylines, each with a frame
  (d = axis direction, f = front reference, o = side reference).
- BVH trees for the body surface and the tights shell.
- Small EEVEE preview renderer (front / side / back sheets) used for review images.
"""

import math
import os

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

from . import state

MPFB_MODULE = "bl_ext.blender_org.mpfb"
BODY_VERTS = 13380  # hm08: body vertices come first, helpers after


def clear_scene():
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    for block in (bpy.data.meshes, bpy.data.materials, bpy.data.cameras, bpy.data.lights, bpy.data.images):
        for item in list(block):
            if item.users == 0:
                block.remove(item)


def set_active(obj):
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)


def mpfb():
    bpy.ops.preferences.addon_enable(module=MPFB_MODULE)
    from bl_ext.blender_org.mpfb.services.humanservice import HumanService
    from bl_ext.blender_org.mpfb.services.targetservice import TargetService
    from bl_ext.blender_org.mpfb.services.clothesservice import ClothesService
    from bl_ext.blender_org.mpfb.entities.clothes.mhclo import Mhclo
    return HumanService, TargetService, ClothesService, Mhclo


def build_human(char_spec, bake=True):
    """MPFB human + rig from a character spec. Returns (basemesh, rig)."""
    HumanService, TargetService, _, _ = mpfb()
    macro = TargetService.get_default_macro_info_dict()
    for k, v in char_spec["macros"].items():
        macro[k] = v
    basemesh = HumanService.create_human(macro_detail_dict=macro)
    rig = HumanService.add_builtin_rig(basemesh, char_spec["rig"])
    if rig is None:
        raise RuntimeError(f"rig {char_spec['rig']} not found")
    if bake:
        TargetService.bake_targets(basemesh)
    return basemesh, rig


def group_members(obj, name, min_w=0.5):
    if name not in obj.vertex_groups:
        return np.zeros(0, dtype=np.int64)
    gi = obj.vertex_groups[name].index
    return np.array([v.index for v in obj.data.vertices if any(g.group == gi and g.weight > min_w for g in v.groups)],
                    dtype=np.int64)


def mesh_coords(obj, world=True):
    me = obj.data
    co = np.empty(len(me.vertices) * 3, dtype=np.float64)
    me.vertices.foreach_get("co", co)
    co = co.reshape(-1, 3)
    if world:
        m = np.array(obj.matrix_world)
        co = co @ m[:3, :3].T + m[:3, 3]
    return co


def evaluated_coords(obj):
    """World coordinates after modifiers that keep the vertex count (armature pose, cloth)."""
    dg = bpy.context.evaluated_depsgraph_get()
    ev = obj.evaluated_get(dg)
    me = ev.to_mesh()
    co = np.empty(len(me.vertices) * 3, dtype=np.float64)
    me.vertices.foreach_get("co", co)
    ev.to_mesh_clear()
    co = co.reshape(-1, 3)
    m = np.array(obj.matrix_world)
    return co @ m[:3, :3].T + m[:3, 3]


def bvh_for_group(obj, vert_ids, co=None):
    """BVH of the faces whose vertices are all in vert_ids (world coords)."""
    co = mesh_coords(obj) if co is None else co
    keep = np.zeros(len(obj.data.vertices), dtype=bool)
    keep[vert_ids] = True
    faces = [tuple(p.vertices) for p in obj.data.polygons if all(keep[v] for v in p.vertices)]
    return BVHTree.FromPolygons([tuple(x) for x in co], faces), faces


# ---------- landmarks and axes ----------

def bone_points(rig, prefix=""):
    pts = {}
    mw = rig.matrix_world
    for b in rig.data.bones:
        name = b.name[len(prefix):] if prefix and b.name.startswith(prefix) else b.name
        pts[name] = (np.array(mw @ b.head_local), np.array(mw @ b.tail_local))
    return pts


def landmarks(rig, basemesh_co):
    """Heights and joint points used by placement specs (all world metres)."""
    bp = bone_points(rig, "mixamorig:")
    h = lambda n: bp[n][0]  # noqa: E731
    lm = {
        "hipZ": float(h("Hips")[2]),
        "waistZ": float(h("Spine1")[2]),
        "chestZ": float(h("Spine2")[2] + 0.4 * (bp["Spine2"][1][2] - h("Spine2")[2])),
        "shoulderZ": float(h("LeftArm")[2]),
        "neckZ": float(h("Neck")[2]),
        "kneeZ": float(h("LeftLeg")[2]),
        "ankleZ": float(h("LeftFoot")[2]),
        "groundZ": float(basemesh_co[:BODY_VERTS, 2].min()),
    }
    mid = basemesh_co[:BODY_VERTS]
    near = mid[np.abs(mid[:, 0]) < 0.012]
    lm["crotchZ"] = float(near[(near[:, 2] > lm["kneeZ"]) & (near[:, 2] < lm["hipZ"]), 2].min())
    return lm, bp


def station_value(val, lm):
    """A station is a number (metres) or [landmarkName, offsetM]."""
    if isinstance(val, (int, float)):
        return float(val)
    name, off = val
    return float(lm[name]) + float(off)


class Axis:
    """Polyline axis with a frame. kind 'z': stations are heights; kind 'along': distance from start."""

    def __init__(self, name, pts, kind, side):
        self.name = name
        self.pts = [np.array(p, dtype=np.float64) for p in pts]
        self.kind = kind
        self.side = side  # +1 left (+X), -1 right, 0 centre
        seg = [np.linalg.norm(self.pts[i + 1] - self.pts[i]) for i in range(len(self.pts) - 1)]
        self.cum = np.concatenate([[0.0], np.cumsum(seg)])

    def _param(self, station):
        if self.kind == "along":
            return float(np.clip(station, -0.5, self.cum[-1] + 0.5))
        zs = np.array([p[2] for p in self.pts])
        # Map a height to an arc-length parameter (monotone polylines; up or down).
        if zs[0] > zs[-1]:
            return float(np.interp(-station, -zs, self.cum))
        return float(np.interp(station, zs, self.cum))

    def point(self, station):
        a = self._param(station)
        i = int(np.clip(np.searchsorted(self.cum, a) - 1, 0, len(self.pts) - 2))
        seg = self.pts[i + 1] - self.pts[i]
        L = max(np.linalg.norm(seg), 1e-9)
        t = (a - self.cum[i]) / L
        p = self.pts[i] + seg * t
        if self.kind == "z" and not (self.cum[0] <= a <= self.cum[-1]):
            p = p.copy()
            p[2] = station
        # Tangent: blend neighbouring segment directions near joints (smooth frames at the elbow).
        d = seg / L
        blend = 0.06
        if i + 1 < len(self.pts) - 1 and self.cum[i + 1] - a < blend:
            d2 = self.pts[i + 2] - self.pts[i + 1]
            w = 0.5 * (1 - (self.cum[i + 1] - a) / blend)
            d = (1 - w) * d + w * d2 / np.linalg.norm(d2)
        if i > 0 and a - self.cum[i] < blend:
            d0 = self.pts[i] - self.pts[i - 1]
            w = 0.5 * (1 - (a - self.cum[i]) / blend)
            d = (1 - w) * d + w * d0 / np.linalg.norm(d0)
        return p, d / np.linalg.norm(d)

    def frame(self, station):
        p, d = self.point(station)
        f = np.array([0.0, -1.0, 0.0])
        f = f - d * (f @ d)
        if np.linalg.norm(f) < 1e-6:
            f = np.array([0.0, 0.0, 1.0]) - d * d[2]
        f /= np.linalg.norm(f)
        o = np.cross(d, f)
        o /= np.linalg.norm(o)
        if self.side > 0 and o[0] < 0:
            o = -o
        if self.side < 0 and o[0] > 0:
            o = -o
        if self.side == 0 and o[0] < 0:
            o = -o  # torso: +90 deg = character's left (+X)
        return p, d, f, o

    def direction(self, station, theta_deg, elev_deg=0.0):
        p, d, f, o = self.frame(station)
        th = math.radians(theta_deg)
        el = math.radians(elev_deg)
        h = math.cos(th) * f + math.sin(th) * o
        v = math.cos(el) * h + math.sin(el) * d
        return p, v / np.linalg.norm(v), d


def build_axes(bp, lm):
    """Axes in world space. Limb angles: 0 = front, +90 = lateral (outside), -90 = medial, 180 = back.
    Torso: 0 = front, +90 = character's left (+X)."""
    axes = {}
    hips = bp["Hips"][0]
    axes["torso"] = Axis("torso", [np.array([0.0, hips[1], lm["groundZ"]]), np.array([0.0, hips[1], hips[2]]),
                                   bp["Spine1"][0], bp["Spine2"][0], bp["Neck"][0], bp["Neck"][1]], "z", 0)
    for side, sgn in (("Left", 1), ("Right", -1)):
        s = "L" if sgn > 0 else "R"
        arm = [bp[f"{side}Arm"][0], bp[f"{side}ForeArm"][0], bp[f"{side}Hand"][0], bp[f"{side}Hand"][1]]
        axes[f"arm_{s}"] = Axis(f"arm_{s}", arm, "along", sgn)
        leg = [bp[f"{side}UpLeg"][0] + np.array([0, 0, 0.25]), bp[f"{side}UpLeg"][0], bp[f"{side}Leg"][0], bp[f"{side}Foot"][0]]
        axes[f"leg_{s}"] = Axis(f"leg_{s}", leg, "z", sgn)
    lm["elbowAlong"] = float(axes["arm_L"].cum[1])
    lm["wristAlong"] = float(axes["arm_L"].cum[2])
    return axes


# ---------- preview renders ----------

def _look_at(obj, target):
    direction = Vector(target) - obj.location
    obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()


def setup_preview_scene():
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    try:
        scene.eevee.taa_render_samples = 24
    except AttributeError:
        pass
    try:
        scene.view_settings.view_transform = "AgX"
    except TypeError:
        pass
    scene.render.image_settings.file_format = "PNG"
    world = bpy.data.worlds.new("preview_world")
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs["Color"].default_value = (0.23, 0.23, 0.24, 1.0)
    bg.inputs["Strength"].default_value = 0.6
    scene.world = world
    for name, loc, power, size in (("key", (2.2, -2.6, 2.6), 260, 1.6), ("fill", (-2.6, -1.8, 1.6), 90, 2.5),
                                   ("rim", (0.5, 3.0, 2.4), 200, 1.0), ("back", (-1.5, 2.8, 1.8), 90, 2.0)):
        data = bpy.data.lights.new(name, "AREA")
        data.energy = power
        data.size = size
        obj = bpy.data.objects.new(name, data)
        scene.collection.objects.link(obj)
        obj.location = loc
        _look_at(obj, (0, 0, 1.0))
    cam_data = bpy.data.cameras.new("cam")
    cam = bpy.data.objects.new("cam", cam_data)
    scene.collection.objects.link(cam)
    scene.camera = cam
    return cam


def simple_material(name, rgb, rough=0.8, sheen=0.0):
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes = True
    p = mat.node_tree.nodes.get("Principled BSDF")
    p.inputs["Base Color"].default_value = (*rgb, 1.0)
    p.inputs["Roughness"].default_value = rough
    sheen = 0.5 if isinstance(sheen, dict) else float(sheen or 0.0)
    if sheen and "Sheen Weight" in p.inputs:
        p.inputs["Sheen Weight"].default_value = sheen
    return mat


def render_views(cam, path, views, res=(420, 760), target=(0, 0, 0.95), dist=3.4, fov_mm=50):
    """Render each (label, yaw_deg) view and paste them side by side into one PNG at path."""
    scene = bpy.context.scene
    scene.render.resolution_x, scene.render.resolution_y = res
    scene.render.resolution_percentage = 100
    cam.data.lens = fov_mm
    tiles = []
    tmp_dir = os.path.join(os.path.dirname(path), "_frames")
    os.makedirs(tmp_dir, exist_ok=True)
    for label, yaw, *rest in views:
        tgt = rest[0] if rest else target
        dd = rest[1] if len(rest) > 1 else dist
        a = math.radians(yaw)
        cam.location = (tgt[0] + dd * math.sin(a), tgt[1] - dd * math.cos(a), tgt[2] + 0.05)
        _look_at(cam, tgt)
        f = os.path.join(tmp_dir, f"{label}.png")
        scene.render.filepath = f
        bpy.ops.render.render(write_still=True)
        tiles.append(f)
    imgs = [bpy.data.images.load(f, check_existing=False) for f in tiles]
    w, h = imgs[0].size
    out = np.zeros((h, w * len(imgs), 4), dtype=np.float32)
    for i, img in enumerate(imgs):
        px = np.empty(w * h * 4, dtype=np.float32)
        img.pixels.foreach_get(px)
        out[:, i * w:(i + 1) * w] = px.reshape(h, w, 4)
        bpy.data.images.remove(img)
    sheet = bpy.data.images.new("sheet", w * len(tiles), h, alpha=True)
    sheet.pixels.foreach_set(out.ravel())
    sheet.filepath_raw = path
    sheet.file_format = "PNG"
    sheet.save()
    bpy.data.images.remove(sheet)
    for f in tiles:
        os.remove(f)
    try:
        os.rmdir(tmp_dir)
    except OSError:
        pass
    return path


def triangles(obj):
    return sum(len(p.vertices) - 2 for p in obj.data.polygons)


def bm_from_obj(obj):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    return bm
