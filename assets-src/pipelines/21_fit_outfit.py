"""21_fit_outfit.py: fit an outfit's MHCLO garments to a character, cull hidden faces, weight, LOD, export.

Runs headless:
  blender -b --factory-startup -noaudio --python-exit-code 1 \
      --python assets-src/pipelines/21_fit_outfit.py -- --id male-civilian-farmer [--render]

Input:  specs/outfits/<id>.json                 garments (MHCLO from 20_garment_build), tints, LOD ratios
        work/garments/<g>/<g>.mhclo + .obj        one per garment
        work/characters/<character>.blend         the built character (rig, LOD bodies, from step 10)
        work/anim/<set>.blend                     clips for the fit poses (step 30)
Output: work/outfits/<id>/<character>.export.glb  garments per LOD + the character's LOD bodies with the
                                                  hidden faces removed, one skin on the character's rig
        work/outfits/<id>/<character>.blend       the same scene, for review
        work/outfits/<id>/<character>.fit.json    stats: culling, weights, tris, fit test per pose
        work/outfits/<id>/<character>.fit.png     (--render) Blender review sheet

Steps:
1. A fresh MPFB human with the character's macros; every garment's .mhclo is fitted to it with
   HumanService.add_mhclo_asset (MPFB vertex binding, weights interpolated from the body).
2. The garments move to the character's own rig (same rest pose; checked) with the Mixamo prefix
   stripped from the weight groups; weights are smoothed over the garment surface (loose cloth should not
   follow single skin vertices) and limited to 4 influences.
3. Culling: garment faces covered by an outer layer are deleted (layer order from the garment specs);
   body faces under the clothes are deleted: LOD0 by the MHCLO delete groups (hm08 vertex indices, the
   MPFB way), LOD1-3 by a coverage test against the LOD0 garments.
4. Garment LODs by collapse decimation (UVs and weights survive); names <outfit>_LOD<n>_<part>.
   Body meshes keep the character's names (<character>_LOD<n>_body) so the engine can swap them; LOD0/1
   keep their face morphs only so 72_optimize_outfit can drop the head triangles with the same rule as
   70_optimize (the head mesh stays in the character glb) and then strip them.
5. Triangle-level layer order after culling (resolve_triangles), then trims (buttons) rebuilt on the
   fitted garment from work/garments/<g>/<g>.trims.json.
6. Fit test per pose (bind, crouch, walk) on the LOD0 meshes: vertex poke-through (covered vertices that end
   outside an outer layer), triangle intersections (BVH overlap, every layer pair) and self-intersections per
   garment. The step fails when poke-through or triangle intersections are above outfit.fitGate (default 0),
   or a garment's self-intersections are above fitGate.maxSelfIntersections[part], in any pose.
"""

import math
import os
import sys
import time

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from common import garment as G  # noqa: E402
from common import neckline, shoes  # noqa: E402
from common import state  # noqa: E402
from common import spec as specs  # noqa: E402

import bmesh  # noqa: E402
import bpy  # noqa: E402
import numpy as np  # noqa: E402
from mathutils import Vector  # noqa: E402
from mathutils.bvhtree import BVHTree  # noqa: E402
from mathutils.kdtree import KDTree  # noqa: E402

STEP = "21_fit_outfit"
PREFIX = "mixamorig:"


def srgb_to_linear(hexstr):
    h = hexstr.lstrip("#")
    c = [int(h[i:i + 2], 16) / 255.0 for i in (0, 2, 4)]
    return [x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4 for x in c]


def obj_bvh(obj, co=None):
    co = G.mesh_coords(obj) if co is None else co
    return BVHTree.FromPolygons([tuple(x) for x in co], [tuple(p.vertices) for p in obj.data.polygons])


def boundary_kd(obj, co=None):
    co = G.mesh_coords(obj) if co is None else co
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    idx = [v.index for v in bm.verts if v.is_boundary]
    bm.free()
    kd = KDTree(max(len(idx), 1))
    for k, i in enumerate(idx):
        kd.insert(co[i], k)
    kd.balance()
    return kd, len(idx)


def delete_faces(obj, face_ids):
    if not face_ids:
        return 0
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bm.faces.ensure_lookup_table()
    doomed = [bm.faces[i] for i in face_ids]
    bmesh.ops.delete(bm, geom=doomed, context="FACES_ONLY")
    loose = [v for v in bm.verts if not v.link_faces]
    bmesh.ops.delete(bm, geom=loose, context="VERTS")
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()
    return len(doomed)


def covered_faces(obj, outers, margin, max_gap):
    """Faces of obj whose centre is hidden under any outer layer: a ray along the face normal (or against it)
    hits the outer layer within max_gap, from the inside (the outer face's outward normal points along the ray),
    farther than margin from that layer's openings. ART-05f: without the inside test a shirt sleeve face in
    the armpit, looking across at the outside of the waistcoat's side, counted as covered and was deleted
    (a hole showing the arm under the right armhole)."""
    mw = obj.matrix_world
    nm = mw.to_3x3()
    out = []
    for p in obj.data.polygons:
        c = mw @ p.center
        n = (nm @ p.normal).normalized()
        hidden = False
        for tree, kd, nb in outers:
            # Both sides: a turned-hem strip faces the body, so its own normal never meets the outer layer,
            # but its back does (the shirt's hem strip tucked inside the breeches stayed, crumpled by the
            # layer pull and counted as self-intersections).
            for d in (n, -n):
                hit = tree.ray_cast(c + d * 0.0005, d, max_gap)
                if hit[0] is None:
                    continue
                if hit[1].dot(d) < 0:
                    continue  # the ray meets the outer layer's outside: this side is outside it, in view
                if nb and kd.find(hit[0])[2] < margin:
                    continue
                hidden = True
                break
            if hidden:
                break
        if hidden:
            out.append(p.index)
    return out


def covered_verts(obj, outers, margin, max_gap):
    mw = obj.matrix_world
    nm = mw.to_3x3()
    out = set()
    for v in obj.data.vertices:
        c = mw @ v.co
        n = (nm @ v.normal).normalized()
        for tree, kd, nb in outers:
            hit = tree.ray_cast(c + n * 0.0005, n, max_gap)
            if hit[0] is None:
                continue
            if nb and kd.find(hit[0])[2] < margin:
                continue
            out.add(v.index)
            break
    return out


def erode_faces(obj, face_ids, rings):
    """Shrink a set of faces to delete by `rings` vertex rings, so the cut edge of an inner layer stays well
    under the outer layer (a cut right at the cover line shows as saw teeth when cloth moves)."""
    doomed = set(face_ids)
    if rings <= 0 or not doomed:
        return sorted(doomed)
    polys = obj.data.polygons
    for _ in range(rings):
        kept_verts = set()
        for p in polys:
            if p.index not in doomed:
                kept_verts.update(p.vertices)
        doomed = {f for f in doomed if not any(v in kept_verts for v in polys[f].vertices)}
    return sorted(doomed)


def resolve_layers(inner, outer, body_bvh, gap, reach, edge_margin, smooth_iters=3, edge_fade=None):
    """Pull the inner layer under the outer one (rest pose): an inner vertex whose nearest outer point lies
    within `reach` and away from the outer layer's openings (farther than edge_margin), but which is not at
    least `gap` closer to the body than that point, moves in along the body normal to (outer distance - gap).
    The move is then smoothed over the inner mesh so no crease forms. Near openings nothing moves: a full
    shirt sleeve may billow out of a waistcoat armhole, as it does in life. Returns moved vertex count.

    edge_fade {fadeCm, innerEdgeCm} (ART-05h): on the inner layer's own open edges only (vertices within
    innerEdgeCm of the inner layer's boundary), the pull ramps in from 0 at edge_margin past the outer opening to
    the full move fadeCm further in (smoothstep), after the smoothing. Without it, the shirt's neck-slit edge was
    pulled 6 mm in under the waistcoat from a hard start 0.5 cm inside the waistcoat neckline and showed a notch
    where the two edges cross. A fade over the whole opening (ART-05g) also left shirt cloth outside the waistcoat
    round its armholes and neckline; limited to the inner edges, the rest of the layer keeps the hard start."""
    oco = G.mesh_coords(outer)
    tree = BVHTree.FromPolygons([tuple(x) for x in oco], [tuple(p.vertices) for p in outer.data.polygons])
    kd, nb = boundary_kd(outer, oco)
    co = G.mesh_coords(inner)
    disp = np.zeros_like(co)
    hit = np.zeros(len(co), dtype=bool)
    ramp = np.ones(len(co))
    if edge_fade and nb:
        ikd, inb = boundary_kd(inner, co)
        fade = float(edge_fade.get("fadeCm", 2.0)) / 100.0
        near_in = float(edge_fade.get("innerEdgeCm", 2.5)) / 100.0
    else:
        inb = 0
    for i, p in enumerate(co):
        v = Vector(p)
        loc, _, _, dist = tree.find_nearest(v, reach)
        if loc is None:
            continue
        d_open = kd.find(loc)[2] if nb else 1.0
        if inb and ikd.find(v)[2] < near_in:
            t = min(max((d_open - edge_margin) / max(fade, 1e-6), 0.0), 1.0)
            ramp[i] = t * t * (3 - 2 * t)  # 0 also stops the smoothing from carrying a neighbour's move here
        if nb and d_open < edge_margin:
            continue
        bl, bn, _, bd_v = body_bvh.find_nearest(v)
        bl_o, _, _, bd_o = body_bvh.find_nearest(loc)
        if bl is None or bl_o is None:
            continue
        target = max(bd_o - gap, 0.002)
        if bd_v > target:
            d = v - bl
            dirn = d.normalized() if d.length > 1e-9 else Vector(bn)
            disp[i] = np.array(bl + dirn * target) - p
            hit[i] = True
    if not hit.any():
        return 0
    me = inner.data
    e = np.empty(len(me.edges) * 2, dtype=np.int64)
    me.edges.foreach_get("vertices", e)
    e = e.reshape(-1, 2)
    deg = np.maximum(np.bincount(e.ravel(), minlength=len(co)), 1)[:, None]
    for _ in range(smooth_iters):
        acc = np.zeros_like(disp)
        np.add.at(acc, e[:, 0], disp[e[:, 1]])
        np.add.at(acc, e[:, 1], disp[e[:, 0]])
        sm = 0.5 * disp + 0.5 * acc / deg
        # Keep the full move where it was needed (never less inward than required).
        disp = np.where(hit[:, None], np.where(np.linalg.norm(sm, axis=1, keepdims=True) > np.linalg.norm(disp, axis=1, keepdims=True), sm, disp), sm)
    disp *= ramp[:, None]
    new = co + disp
    inv = np.array(inner.matrix_world.inverted())
    local = new @ inv[:3, :3].T + inv[:3, 3]
    me.vertices.foreach_set("co", local.ravel())
    me.update()
    return int(hit.sum())


def bind_outside(inner_co, inner_nrm, outer_tree, outer_kd, outer_nb, body_bvh, edge_margin, reach=0.03, tol=0.0005):
    """Rest-pose poke-through: inner vertices that sit outside the outer layer away from its openings."""
    n = 0
    for p in inner_co:
        v = Vector(p)
        loc, _, _, _ = outer_tree.find_nearest(v, reach)
        if loc is None or (outer_nb and outer_kd.find(loc)[2] < edge_margin):
            continue
        bv = body_bvh.find_nearest(v)[3]
        bo = body_bvh.find_nearest(loc)[3]
        if bv is not None and bo is not None and bv > bo + tol:
            n += 1
    return n


def faces_all_in(obj, verts):
    return [p.index for p in obj.data.polygons if all(v in verts for v in p.vertices)]


def smooth_weights(obj, bone_names, iterations, factor, max_infl):
    """Laplacian smoothing of the bone weights over the garment's edges, then the top max_infl kept and
    normalized. Loose cloth then bends with the limb instead of tearing along skin weight borders."""
    me = obj.data
    n = len(me.vertices)
    groups = [g for g in obj.vertex_groups if g.name in bone_names]
    if not groups:
        raise RuntimeError(f"{obj.name}: no bone weight groups")
    gidx = {g.index: k for k, g in enumerate(groups)}
    W = np.zeros((n, len(groups)))
    for v in me.vertices:
        for g in v.groups:
            k = gidx.get(g.group)
            if k is not None:
                W[v.index, k] = g.weight
    e = np.empty(len(me.edges) * 2, dtype=np.int64)
    me.edges.foreach_get("vertices", e)
    e = e.reshape(-1, 2)
    deg = np.maximum(np.bincount(e.ravel(), minlength=n), 1)[:, None]
    for _ in range(iterations):
        acc = np.zeros_like(W)
        np.add.at(acc, e[:, 0], W[e[:, 1]])
        np.add.at(acc, e[:, 1], W[e[:, 0]])
        W = (1 - factor) * W + factor * acc / deg
    order = np.argsort(-W, axis=1)
    keep = np.zeros_like(W, dtype=bool)
    rows = np.arange(n)[:, None]
    keep[rows, order[:, :max_infl]] = True
    W = np.where(keep, W, 0.0)
    W[W < 0.01] = 0.0
    s = W.sum(1, keepdims=True)
    unweighted = int((s[:, 0] <= 0).sum())
    W = W / np.maximum(s, 1e-9)
    names = [g.name for g in groups]
    for g in groups:
        obj.vertex_groups.remove(g)
    for k, name in enumerate(names):
        ids = np.nonzero(W[:, k] > 0)[0]
        if len(ids) == 0:
            continue
        vg = obj.vertex_groups.new(name=name)
        for i in ids:
            vg.add([int(i)], float(W[i, k]), "REPLACE")
    return unweighted


def decimated(src, ratio, name):
    obj = src.copy()
    obj.data = src.data.copy()
    obj.name = obj.data.name = name
    bpy.context.collection.objects.link(obj)
    if obj.data.shape_keys:
        obj.shape_key_clear()
    arm = [m for m in obj.modifiers if m.type == "ARMATURE"]
    for m in list(obj.modifiers):
        if m.type != "ARMATURE":
            obj.modifiers.remove(m)
    dec = obj.modifiers.new("Decimate", "DECIMATE")
    dec.decimate_type = "COLLAPSE"
    dec.ratio = ratio
    dec.use_symmetry = True
    dec.symmetry_axis = "X"
    bpy.ops.object.select_all(action="DESELECT")
    G.set_active(obj)
    # The armature modifier stays first in the stack; move decimate above it, then apply.
    while obj.modifiers[0].name != dec.name:
        bpy.ops.object.modifier_move_up(modifier=dec.name)
    bpy.ops.object.modifier_apply(modifier=dec.name)
    return obj


def far_stockings(full, lod, name, rig, gaiter_top):
    """Purpose-built stockings for the far LODs (dropping them left a soldier without shins, and decimating them left
    shards under the gaiters). Each leg is lofted from the fitted surface instead. Under gaiters, which cover the leg and
    foot at every LOD, only the band from just inside the gaiter top to the stocking top is built (about 60 tris a man at
    LOD2, 24 at LOD3); otherwise a tube from the ankle up and a closed foot (about 220 and 120). Radii are measured off
    `full` (the LOD0 stockings before culling), weights, UVs and materials (stocking, shoe) come from its nearest vertex
    and face."""
    co = G.mesh_coords(full)
    polys = [tuple(p.vertices) for p in full.data.polygons]
    bvh = BVHTree.FromPolygons([tuple(x) for x in co], polys)
    n_seg = 8 if lod == 2 else 6
    shin_at = (0.0, 0.35, 0.7, 1.0) if lod == 2 else (0.0, 0.62, 1.0)
    foot_at = (0.07, 0.36, 0.66, 0.91) if lod == 2 else (0.09, 0.5, 0.87)
    verts, faces = [], []

    def radius(centre, d, near, reach):
        o, total, far = Vector(centre), 0.0, 0.0
        while total < reach:
            hit = bvh.ray_cast(o, d, reach - total)
            if hit[0] is None:
                break
            total += hit[3]
            far = total
            o = hit[0] + d * 1e-4
        return far or float(np.median(np.linalg.norm(near - centre, axis=1)))

    def ring(centre, near, axes, scale):
        u, w = axes
        first = len(verts)
        for j in range(n_seg):
            a = 2.0 * math.pi * j / n_seg
            d = Vector(u) * math.cos(a) + Vector(w) * math.sin(a)
            verts.append(Vector(centre) + d * (radius(centre, d, near, 0.11) * scale))
        return [first + j for j in range(n_seg)]

    def loft(rings):
        for lo, hi in zip(rings, rings[1:]):
            for j in range(n_seg):
                faces.append((lo[j], lo[(j + 1) % n_seg], hi[(j + 1) % n_seg], hi[j]))

    for side, bone in ((1.0, "LeftFoot"), (-1.0, "RightFoot")):
        leg = co[co[:, 0] * side > 0]
        ankle = rig.data.bones[bone].head_local.z
        top = float(leg[:, 2].max()) - 0.006
        low = ankle - 0.012 if gaiter_top is None else min(gaiter_top - 0.05, top - 0.03)
        heights = shin_at if gaiter_top is None else ((0.0, 0.45, 1.0) if lod == 2 else (0.0, 1.0))
        shin = []
        for f in heights:
            z = low + (top - low) * f
            near = leg[np.abs(leg[:, 2] - z) < 0.025]
            centre = near.mean(0)
            centre[2] = z
            tucked = gaiter_top is not None and f == 0.0
            shin.append(ring(centre, near, ((1, 0, 0), (0, 1, 0)), 0.9 if tucked else 1.0))
        loft(shin)
        if gaiter_top is not None:
            continue
        foot = leg[leg[:, 2] < ankle - 0.01]
        heel_y, toe_y = float(foot[:, 1].max()), float(foot[:, 1].min())
        rings = []
        for f in foot_at:
            y = heel_y + (toe_y - heel_y) * f
            near = foot[np.abs(foot[:, 1] - y) < 0.022]
            centre = near.mean(0)
            centre[1] = y
            centre[2] = 0.5 * float(near[:, 2].min() + near[:, 2].max())
            rings.append(ring(centre, near, ((1, 0, 0), (0, 0, 1)), 1.1))  # the shoe stands proud of the coarse far-LOD foot
        loft(rings)
        for r, y, flip in ((rings[0], heel_y, True), (rings[-1], toe_y, False)):
            centre = sum((verts[i] for i in r), Vector()) / n_seg
            centre.y = y
            apex = len(verts)
            verts.append(centre)
            for j in range(n_seg):
                a, b = r[j], r[(j + 1) % n_seg]
                faces.append((apex, b, a) if flip else (apex, a, b))

    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    me.update()
    for m in full.data.materials:
        me.materials.append(m)
    kd = KDTree(len(co))
    for i, c in enumerate(co):
        kd.insert(Vector(c), i)
    kd.balance()
    nearest = [kd.find(v)[1] for v in verts]
    src_uv = full.data.uv_layers.active
    if src_uv:
        uv_of = {}
        for loop in full.data.loops:
            uv_of.setdefault(loop.vertex_index, tuple(src_uv.data[loop.index].uv))
        dst = me.uv_layers.new(name=src_uv.name)
        for loop in me.loops:
            dst.data[loop.index].uv = uv_of[nearest[loop.vertex_index]]
    for p in me.polygons:
        p.use_smooth = True
        hit = bvh.find_nearest(p.center)
        if hit[2] is not None:
            p.material_index = full.data.polygons[hit[2]].material_index
    obj = full.copy()
    obj.data = me
    obj.name = me.name = name
    bpy.context.collection.objects.link(obj)
    names = [vg.name for vg in full.vertex_groups]  # group names live on the mesh, so the new mesh starts with none
    groups = {n: obj.vertex_groups.get(n) or obj.vertex_groups.new(name=n) for n in names}
    for vi, src in enumerate(nearest):
        for g in full.data.vertices[src].groups:
            groups[names[g.group]].add([vi], g.weight, "REPLACE")
    return obj


def set_action(obj, action):
    # The clips key rotation_quaternion. Pose bones default to Euler XYZ and then ignore those curves, so before
    # ART-05h every fit pose was the bind pose with the hips moved (the gates never saw a bent arm).
    if obj.type == "ARMATURE":
        for pb in obj.pose.bones:
            pb.rotation_mode = "QUATERNION"
    if obj.animation_data is None:
        obj.animation_data_create()
    obj.animation_data.action = action
    if hasattr(obj.animation_data, "action_slot") and action is not None and obj.animation_data.action_slot is None and action.slots:
        obj.animation_data.action_slot = action.slots[0]


def evaluated_mesh(obj):
    dg = bpy.context.evaluated_depsgraph_get()
    ev = obj.evaluated_get(dg)
    me = ev.to_mesh()
    mw = np.array(obj.matrix_world)
    co = np.array([v.co[:] for v in me.vertices]) @ mw[:3, :3].T + mw[:3, 3]
    nrm = np.array([v.normal[:] for v in me.vertices]) @ mw[:3, :3].T
    faces = [tuple(p.vertices) for p in me.polygons]
    ev.to_mesh_clear()
    return co, nrm, faces


def fit_test(layers, poses, rig, anim_actions, max_gap=0.05):
    """Per pose: vertices of the body and inner layers that were covered by an outer layer in the bind
    pose (outward ray hits it) and now sit outside it (outward ray misses, inward ray hits)."""
    scene = bpy.context.scene
    results = []
    bind = None
    for pose in poses:
        if pose.get("clip"):
            act = anim_actions.get(pose["clip"])
            if act is None:
                results.append({"label": pose["label"], "error": f"clip {pose['clip']} not loaded"})
                continue
            set_action(rig, act)
            f0, f1 = act.frame_range
            scene.frame_set(int(round(f0 + (f1 - f0) * pose.get("t", 0.5))))
        else:
            set_action(rig, None)
            for pb in rig.pose.bones:
                pb.matrix_basis.identity()
            scene.frame_set(1)
        bpy.context.view_layer.update()
        meshes = {name: evaluated_mesh(obj) for name, (obj, layer) in layers.items()}
        trees = {name: BVHTree.FromPolygons([tuple(x) for x in m[0]], m[2]) for name, m in meshes.items()}
        row = {"label": pose["label"], "pairs": {}}
        cov = {}
        for inner, (_, li) in layers.items():
            co, nrm, _ = meshes[inner]
            for outer, (_, lo) in layers.items():
                if lo <= li:
                    continue
                tree = trees[outer]
                key = f"{inner}>{outer}"
                if bind is None:
                    ids = [i for i in range(len(co)) if tree.ray_cast(Vector(co[i] + nrm[i] * 0.0005), Vector(nrm[i]), max_gap)[0] is not None]
                    cov[key] = ids
                else:
                    ids = bind[key]
                poke = 0
                for i in ids:
                    o = Vector(co[i] + nrm[i] * 0.0005)
                    n = Vector(nrm[i])
                    if tree.ray_cast(o, n, max_gap)[0] is None and tree.ray_cast(o, -n, max_gap)[0] is not None:
                        poke += 1
                row["pairs"][key] = {"covered": len(ids), "pokeThrough": poke,
                                     "triangleIntersections": len(trees[inner].overlap(tree))}
        if bind is None:
            bind = cov
        row["pokeThroughTotal"] = sum(p["pokeThrough"] for p in row["pairs"].values())
        row["triangleIntersectionsTotal"] = sum(p["triangleIntersections"] for p in row["pairs"].values())
        row["selfIntersections"] = {name: len(trees[name].overlap(trees[name])) for name in layers if name != "body"}
        results.append(row)
    set_action(rig, None)
    for pb in rig.pose.bones:
        pb.matrix_basis.identity()
    scene.frame_set(1)
    return results


def load_anim_actions(outfit, extra_poses=()):
    """Actions named by the fit poses (and the pose-cull poses): one file per `set` (work/anim/<set>.blend), or a
    pose's own `blend` (a repo-relative .blend, e.g. the first-person drill clips)."""
    actions = {}
    poses = list(outfit.get("fitPoses", [])) + list(extra_poses)
    sources = {}
    for p in poses:
        if not p.get("clip"):
            continue
        path = state.abspath(p["blend"]) if p.get("blend") else os.path.join(state.ASSETS_SRC, "work", "anim", f"{p['set']}.blend")
        sources.setdefault(path, set()).add(p["clip"])
    for path, clips in sources.items():
        with bpy.data.libraries.load(path, link=False) as (src, dst):
            dst.actions = [a for a in src.actions if a in clips]
        for a in dst.actions:
            actions[a.name] = a
    return actions


def apply_pose(rig, anim_actions, pose):
    """Pose the rig like fit_test does; returns False when the clip is not loaded."""
    scene = bpy.context.scene
    if pose.get("clip"):
        act = anim_actions.get(pose["clip"])
        if act is None:
            return False
        set_action(rig, act)
        f0, f1 = act.frame_range
        scene.frame_set(int(round(f0 + (f1 - f0) * pose.get("t", 0.5))))
    else:
        set_action(rig, None)
        for pb in rig.pose.bones:
            pb.matrix_basis.identity()
        scene.frame_set(1)
    bpy.context.view_layer.update()
    return True


def zone_weight_faces(obj, bones, min_weight):
    """Faces whose vertices carry on average at least min_weight of their skin weight on the named bones."""
    gidx = {vg.index for vg in obj.vertex_groups if vg.name in bones}
    w = np.zeros(len(obj.data.vertices))
    for v in obj.data.vertices:
        w[v.index] = sum(g.weight for g in v.groups if g.group in gidx)
    return {p.index for p in obj.data.polygons if float(np.mean([w[i] for i in p.vertices])) >= min_weight}


def grow_faces(obj, face_ids, rings):
    """Add `rings` rings of vertex-neighbour faces around a set of faces."""
    doomed = set(face_ids)
    polys = obj.data.polygons
    by_vert = {}
    for p in polys:
        for v in p.vertices:
            by_vert.setdefault(v, []).append(p.index)
    for _ in range(rings):
        verts = {v for f in doomed for v in polys[f].vertices}
        doomed |= {f for v in verts for f in by_vert.get(v, [])}
    return doomed


def exposed_faces_in_pose(obj, co, faces, outer_trees, max_gap):
    """Faces (from the evaluated mesh) that no outer layer hides: neither ray (along the face normal, or against
    it) meets an outer face from its inside within max_gap. Same inside test as covered_faces."""
    exposed = set()
    for fi, f in enumerate(faces):
        pts = co[list(f)]
        c = Vector(pts.mean(axis=0))
        nv = np.cross(pts[1] - pts[0], pts[2] - pts[0])
        ln = np.linalg.norm(nv)
        if ln < 1e-12:
            continue
        n = Vector(nv / ln)
        hidden = False
        for tree in outer_trees:
            for d in (n, -n):
                hit = tree.ray_cast(c + d * 0.0005, d, max_gap)
                if hit[0] is not None and hit[1].dot(d) >= 0:
                    hidden = True
                    break
            if hidden:
                break
        if not hidden:
            exposed.add(fi)
    return exposed


def pose_exposure_cull(garments, rig, anim_actions, cfg, fit_poses):
    """ART-09 pose-aware cull. A garment face in the armpit zone (weighted to the upper-arm and shoulder bones) that
    shows through the outer layers in ANY listed pose (bind, musket crouch, aiming, ramming...) is deleted, with
    `growRings` rings around it, so no inner-layer shard can show at an armhole in those poses. Faces are matched by
    index: the pose only moves vertices, it never changes the topology."""
    parts = [p for p in cfg["parts"] if p in garments]
    poses = []
    for ref in cfg.get("poses", []):
        base = next((p for p in fit_poses if p["label"] == ref), None) if isinstance(ref, str) else ref
        if base is not None:
            poses.append(base)
    bones_of = (lambda part: cfg["bones"][part]) if isinstance(cfg["bones"], dict) else (lambda part: cfg["bones"])  # bones: one list, or per part
    zone = {part: zone_weight_faces(garments[part]["obj"], set(bones_of(part)), float(cfg.get("minWeight", 0.35))) for part in parts}
    ever = {part: set() for part in parts}
    bind_exposed = {}
    mode = cfg.get("mode", "exposed")  # exposed: any face showing through the outer layers; poke: only faces hidden in the bind pose
    poses.sort(key=lambda p: p.get("label") != "bind")  # the bind pose first (poke mode needs its exposed set)
    for pose in poses:
        if not apply_pose(rig, anim_actions, pose):
            state.log(f"  pose cull: clip {pose.get('clip')} not loaded, skipped")
            continue
        meshes = {part: evaluated_mesh(g["obj"]) for part, g in garments.items()}
        trees = {part: BVHTree.FromPolygons([tuple(x) for x in m[0]], m[2]) for part, m in meshes.items()}
        for part in parts:
            outer = [trees[q] for q, g in garments.items() if g["layer"] > garments[part]["layer"] and q not in cfg.get("ignoreOuter", [])]
            co, _, faces = meshes[part]
            exp = exposed_faces_in_pose(garments[part]["obj"], co, faces, outer, float(cfg.get("maxGapCm", 8)) / 100.0)
            if pose.get("label") == "bind":
                bind_exposed[part] = exp
            if mode == "poke":
                ever[part] |= {f for f in exp if f in zone[part] and f not in bind_exposed.get(part, set())}
            else:
                ever[part] |= {f for f in exp if f in zone[part]}
    set_action(rig, None)
    for pb in rig.pose.bones:
        pb.matrix_basis.identity()
    bpy.context.scene.frame_set(1)
    report = {}
    for part in parts:
        doomed = grow_faces(garments[part]["obj"], ever[part], int(cfg.get("growRings", 1)))
        n0 = G.triangles(garments[part]["obj"])
        delete_faces(garments[part]["obj"], sorted(doomed))
        report[part] = {"zoneFaces": len(zone[part]), "exposedInPoses": len(ever[part]), "deleted": len(doomed), "trisBefore": n0, "trisAfter": G.triangles(garments[part]["obj"])}
    return report


def recolor_faces(obj, face_ids, material):
    """Assign a second material to a set of faces (a slot is added when the object does not have it yet)."""
    mats = obj.data.materials
    idx = next((i for i, m in enumerate(mats) if m is material), None)
    if idx is None:
        mats.append(material)
        idx = len(mats) - 1
    for f in face_ids:
        obj.data.polygons[f].material_index = idx
    return len(face_ids)



def mesh_edges(obj):
    e = np.empty(len(obj.data.edges) * 2, dtype=np.int64)
    obj.data.edges.foreach_get("vertices", e)
    return e.reshape(-1, 2)


def resolve_triangles(layers, body_bvh, step, passes, delete_margin=0.02, max_lift=None, min_body_off=0.002):
    """Triangle-level layer order in the rest pose, after culling. A vertex test (resolve_layers, the
    poke-through count) misses an inner triangle whose corners are all under the outer layer but whose middle
    cuts through it between the outer layer's vertices (the light zig-zag patches ART-05c had on the waistcoat
    chest). For every pair of layers, the BVH overlap test finds intersecting triangle pairs. An inner
    triangle under cover (farther than delete_margin from the outer layer's openings) is deleted, as is any
    triangle still intersecting in the last four passes; near an opening the outer triangles' vertices move `step` out of the inner surface (along the inner triangles'
    normals) and the inner ones a third of a step the other way, with half of each move on the 1-ring
    neighbours; repeated until no pair intersects.
    max_lift (m, optional): an outer vertex is lifted at most this far in total; past it the inner triangle
    takes the whole step under the lip instead. Without a cap a lip caught on a fold of the inner layer climbs a
    step per pass (24 x 1.5 mm) and stands off the body showing its turned edge (ART-05d's waistcoat strap at
    the left armhole).
    layers: [(name, obj, layer, movable)], inner first; the body is never moved.
    Returns ({pair: intersecting triangle pairs on the first pass}, passes used, pairs left, {layer: faces deleted},
    {layer: largest total lift of one vertex in mm})."""
    first = {}
    deleted = {}
    lifted = {name: {} for name, *_ in layers}  # orig_index (or vertex index) -> total lift so far
    blocked = {name: set() for name, *_ in layers}  # inner vertices held at min_body_off from the body
    left = 0
    used = 0
    for p in range(passes):
        data = {}
        for name, obj, _, _ in layers:
            co = G.mesh_coords(obj)
            faces = [tuple(f.vertices) for f in obj.data.polygons]
            data[name] = (co, faces, BVHTree.FromPolygons([tuple(x) for x in co], faces))
        disp = {name: np.zeros_like(data[name][0]) for name, *_ in layers}
        key_of = {}
        for name, obj, _, _ in layers:
            k = np.arange(len(obj.data.vertices), dtype=np.int32)
            if "orig_index" in obj.data.attributes:
                obj.data.attributes["orig_index"].data.foreach_get("value", k)
            key_of[name] = k
        doomed = {name: set() for name, *_ in layers}
        total = 0
        for i, (ni, oi, li, mi) in enumerate(layers):
            for no, oo, lo, mo in layers[i + 1:]:
                if lo <= li:
                    continue
                pairs = data[ni][2].overlap(data[no][2])
                if not pairs:
                    continue
                total += len(pairs)
                if p == 0:
                    first[f"{ni}>{no}"] = len(pairs)
                # Under cover (farther than delete_margin from the outer layer's openings) the inner triangle is
                # hidden by the outer layer, so it is deleted (culling missed it: its centre's ray hit nothing
                # or the eroded band kept it). Near an opening (a shirt passing out through a waistcoat
                # armhole) the outer layer's lip lifts off the inner surface instead, along the inner
                # triangle's normal (turned the body's way round for a turned-hem strip).
                co_i, f_i = data[ni][0], data[ni][1]
                kd, nb = boundary_kd(oo, data[no][0])
                acc, acc_in, full_in = {}, {}, set()
                for a, b in pairs:
                    fa = f_i[a]
                    p0, p1, p2 = co_i[fa[0]], co_i[fa[1]], co_i[fa[2]]
                    c = (p0 + p1 + p2) / 3.0
                    # In the last passes a pair that still intersects is deleted wherever it is (a few slivers
                    # caught between the lip and the inner layer that moving does not separate).
                    if not nb or kd.find(c)[2] > delete_margin or p >= passes - 4:
                        doomed[ni].add(a)
                        continue
                    n = np.cross(p1 - p0, p2 - p0)
                    nn = np.linalg.norm(n)
                    if nn < 1e-10:
                        # A sliver inner triangle has no usable normal: use the outer triangle's.
                        fb = data[no][1][b]
                        q0, q1, q2 = data[no][0][fb[0]], data[no][0][fb[1]], data[no][0][fb[2]]
                        n = np.cross(q1 - q0, q2 - q0)
                        nn = np.linalg.norm(n)
                        if nn < 1e-12:
                            continue
                    n = n / nn
                    # The outer triangle's normal, turned away from the body; when the inner triangle crosses the
                    # outer one edge-on (a shirt gusset through a waistcoat side below the armhole), moving along
                    # the inner normal only slides the layers past each other, so the outer normal is used.
                    fb = data[no][1][b]
                    q0, q1, q2 = data[no][0][fb[0]], data[no][0][fb[1]], data[no][0][fb[2]]
                    n_out = np.cross(q1 - q0, q2 - q0)
                    n_out = n_out / max(np.linalg.norm(n_out), 1e-12)
                    bl = body_bvh.find_nearest(Vector(c))[0]
                    if bl is not None:
                        d = c - np.array(bl)
                        if np.linalg.norm(d) > 1e-6:
                            if n @ d < -0.3 * np.linalg.norm(d):
                                n = -n
                            if n_out @ d < 0:
                                n_out = -n_out
                    if abs(n @ n_out) < 0.5:
                        n = n_out
                    # Capped lip: the inner triangle takes the step, unless it is already down on the body (then
                    # the lip keeps lifting: a shirt cannot go into the arm to clear a waistcoat armhole).
                    capped = (mi and max_lift is not None and any(lifted[no].get(key_of[no][v], 0.0) >= max_lift for v in data[no][1][b])
                              and not all(int(key_of[ni][v]) in blocked[ni] for v in fa))
                    if not capped:
                        for v in data[no][1][b]:
                            acc[v] = acc.get(v, 0.0) + n
                    if mi:
                        # The inner triangle also gives way, a third of a step back under the lip (the whole step once
                        # the lip has reached max_lift).
                        for v in fa:
                            acc_in[v] = acc_in.get(v, 0.0) - n
                            if capped:
                                full_in.add(v)
                for v, n in acc.items():
                    disp[no][v] += n / max(np.linalg.norm(n), 1e-9) * step
                for v, n in acc_in.items():
                    disp[ni][v] += n / max(np.linalg.norm(n), 1e-9) * step * (1.0 if v in full_in else 1.0 / 3.0)
        used = p + 1
        left = total
        if total == 0 or p == passes - 1:
            break
        for name, obj, _, _ in layers:
            if doomed[name]:
                deleted[name] = deleted.get(name, 0) + delete_faces(obj, sorted(doomed[name]))
        for name, obj, _, movable in layers:
            dd = disp[name]
            if not movable or not dd.any():
                continue
            e = mesh_edges(obj)
            acc = np.zeros_like(dd)
            cnt = np.zeros(len(dd))
            np.add.at(acc, e[:, 0], dd[e[:, 1]])
            np.add.at(acc, e[:, 1], dd[e[:, 0]])
            np.add.at(cnt, e[:, 0], 1)
            np.add.at(cnt, e[:, 1], 1)
            spread = 0.5 * acc / np.maximum(cnt, 1)[:, None]
            hit = np.linalg.norm(dd, axis=1) > 0
            dd = np.where(hit[:, None], dd, spread)
            if doomed[name]:
                continue  # topology changed this pass; move next pass
            lk = lifted[name]
            for v in np.nonzero(np.linalg.norm(dd, axis=1) > 0)[0]:
                key = int(key_of[name][v])
                lk[key] = lk.get(key, 0.0) + float(np.linalg.norm(dd[v]))
            co = data[name][0] + dd
            # Moved garment vertices never end inside (or nearer than min_body_off to) the body: ART-05f's first
            # capped run pushed the shirt sleeve 21 mm into the right arm under the waistcoat armhole lip.
            for v in np.nonzero(hit | (np.linalg.norm(dd, axis=1) > 0))[0]:
                bl, bn, _bi, _bd = body_bvh.find_nearest(Vector(co[v]))
                if bl is None:
                    continue
                bn = np.array(bn)
                side = float((co[v] - np.array(bl)) @ bn)
                if side < min_body_off:
                    co[v] = co[v] + bn * (min_body_off - side)
                    blocked[name].add(int(key_of[name][v]))
            inv = np.array(obj.matrix_world.inverted())
            obj.data.vertices.foreach_set("co", (co @ inv[:3, :3].T + inv[:3, 3]).ravel())
            obj.data.update()
    lift_mm = {name: round(max(v.values()) * 1000.0, 1) for name, v in lifted.items() if v}
    return first, used, left, deleted, lift_mm


def tag_orig_index(obj):
    """Point attribute orig_index = the MHCLO vertex index, so trim anchors survive culling."""
    if "orig_index" in obj.data.attributes:
        obj.data.attributes.remove(obj.data.attributes["orig_index"])
    a = obj.data.attributes.new("orig_index", "INT", "POINT")
    a.data.foreach_set("value", np.arange(len(obj.data.vertices), dtype=np.int32))


def button_frames(obj, anchors, body_bvh):
    """World frames (position, normal, along the front edge) and skin weights for each button anchor on the
    fitted, culled garment (anchors are MHCLO vertex indices, mapped through orig_index)."""
    me = obj.data
    oi = np.zeros(len(me.vertices), dtype=np.int32)
    me.attributes["orig_index"].data.foreach_get("value", oi)
    where = {int(o): i for i, o in enumerate(oi)}
    co = G.mesh_coords(obj)
    groups = {g.index: g.name for g in obj.vertex_groups}
    out = []
    for anc in anchors:
        try:
            a0, a1, b0, b1 = (where[int(x)] for x in (*anc["a"], *anc["b"]))
        except KeyError:
            raise RuntimeError(f"{obj.name}: a button anchor vertex was culled ({anc})")
        s, t = float(anc["s"]), float(anc["t"])
        pa = co[a0] + (co[a1] - co[a0]) * s
        pb = co[b0] + (co[b1] - co[b0]) * s
        p = pa + (pb - pa) * t
        bl, _, _, _ = body_bvh.find_nearest(Vector(p))
        n = np.array(me.vertices[a0].normal[:]) + np.array(me.vertices[b0].normal[:])
        if n @ (p - np.array(bl)) < 0:
            n = -n
        n = n / max(np.linalg.norm(n), 1e-9)
        along = co[a0] - co[a1]
        along = along - n * (along @ n)
        along = along / max(np.linalg.norm(along), 1e-9)
        w = {groups[g.group]: g.weight for g in me.vertices[a0].groups if g.group in groups}
        out.append({"p": p, "n": n, "along": along, "weights": w})
    return out


def make_buttons(name, frames, cfg, segments, rig, mat):
    """Low domes (rim, shoulder, cap) standing on the garment surface, skinned like the cloth under them.
    segments 0 -> None."""
    if segments <= 0 or not frames:
        return None
    bm = bmesh.new()
    owner = []
    for fi, f in enumerate(frames):
        R = float(f.get("dMm", cfg.get("diameterMm", 15))) / 2000.0
        H = float(f.get("hMm", cfg.get("heightMm", 2.6))) / 1000.0
        if segments >= 8:
            rings = [(R, 0.0004), (0.86 * R, 0.55 * H), (0.5 * R, 0.92 * H)]
        else:
            rings = [(R, 0.0004), (0.55 * R, 0.85 * H)]
        n = Vector(f["n"])
        u = Vector(f["along"])
        w = n.cross(u).normalized()
        p = Vector(f["p"])
        ring_verts = []
        for r, h in rings:
            ring_verts.append([bm.verts.new(p + n * h + (u * math.cos(2 * math.pi * k / segments) + w * math.sin(2 * math.pi * k / segments)) * r)
                               for k in range(segments)])
        apex = bm.verts.new(p + n * H)
        for lo, hi in zip(ring_verts, ring_verts[1:]):
            for k in range(segments):
                bm.faces.new((lo[k], lo[(k + 1) % segments], hi[(k + 1) % segments], hi[k]))
        top = ring_verts[-1]
        for k in range(segments):
            bm.faces.new((top[k], top[(k + 1) % segments], apex))
        owner.extend([fi] * (segments * len(rings) + 1))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:])
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(obj)
    # Outward normals: the faces must point away from the garment (along the frame normal).
    flip = sum(float(np.dot(np.array(p.normal[:]), frames[owner[p.vertices[0]]]["n"])) for p in me.polygons) < 0
    if flip:
        me.flip_normals()
    for p in me.polygons:
        p.use_smooth = True
    vgs = {}
    for vi, fi in enumerate(owner):
        for g, wt in frames[fi]["weights"].items():
            if g not in vgs:
                vgs[g] = obj.vertex_groups.new(name=g)
            vgs[g].add([vi], wt, "REPLACE")
    obj.parent = rig
    obj.modifiers.new("Armature", "ARMATURE").object = rig
    me.materials.append(mat)
    return obj


def main():
    args = state.script_args()
    oid = args.get("id") or "male-civilian-farmer"
    outfit = state.read_json(os.path.join(state.SPECS_DIR, "outfits", f"{oid}.json"))
    cid = outfit["character"]
    char_spec = specs.read_character_spec(cid)  # follows "extends" (the child body pool_c01)
    work_garments = os.path.join(state.ASSETS_SRC, "work", "garments")
    out_dir = os.path.join(state.ASSETS_SRC, "work", "outfits", oid)
    os.makedirs(out_dir, exist_ok=True)
    t0 = time.time()

    bpy.ops.wm.open_mainfile(filepath=os.path.join(state.ASSETS_SRC, "work", "characters", f"{cid}.blend"))
    HumanService, TargetService, ClothesService, Mhclo = G.mpfb()
    rig = bpy.data.objects[f"{cid}_rig"]
    bodies = {int(o.name.split("_LOD")[1].split("_")[0]): o for o in bpy.data.objects
              if o.type == "MESH" and o.name.startswith(f"{cid}_LOD") and o.name.endswith("_body")}
    keep_names = {o.name for o in bpy.data.objects}

    # 1. Fit every garment on a fresh MPFB human with the same macros.
    basemesh, mrig = G.build_human(char_spec)
    bp_m = G.bone_points(mrig, PREFIX)
    bp_h = G.bone_points(rig)
    # Child bodies (spec "normalizeHips"): the character was scaled about the origin after its build; the fresh human and
    # every garment fitted on it take the same factor.
    build_json = os.path.join(state.ASSETS_SRC, "work", "characters", f"{cid}.build.json")
    k_body = float(state.read_json(build_json).get("normalizeHips", {}).get("k", 1.0))
    rig_err = max(float(np.linalg.norm(bp_m[n][0] * k_body - bp_h[n][0])) for n in bp_h if n in bp_m)
    if rig_err > 1e-3:
        raise RuntimeError(f"MPFB rig rest pose differs from {cid}_rig by {rig_err * 1000:.2f} mm")
    garments = {}
    delverts = set()
    for g in outfit["garments"]:
        gspec = state.read_json(os.path.join(state.SPECS_DIR, "garments", f"{g['id']}.json"))
        path = os.path.join(work_garments, g["id"], f"{g['id']}.mhclo")
        obj = HumanService.add_mhclo_asset(path, basemesh, asset_type="Clothes", subdiv_levels=0, material_type="NONE",
                                           set_up_rigging=True, interpolate_weights=True, import_subrig=False, import_weights=False)
        m = Mhclo()
        m.load(path)
        delverts.update(int(v) for v in (m.delverts or []) if int(v) < G.BODY_VERTS)
        trims_path = os.path.join(work_garments, g["id"], f"{g['id']}.trims.json")
        trims = state.read_json(trims_path) if os.path.exists(trims_path) else {}
        if trims.get("buttons") and int(trims.get("verts", -1)) != len(obj.data.vertices):
            raise RuntimeError(f"{g['id']}: trims written for {trims.get('verts')} verts, fitted garment has {len(obj.data.vertices)}")
        garments[g["part"]] = {"obj": obj, "layer": int(gspec["layer"]), "spec": g, "fabric": gspec["fabric"], "method": gspec.get("method"),
                               "trims": trims, "buttons": gspec.get("buttons")}
        state.log(f"  fitted {g['id']}: {len(obj.data.vertices)} verts, {len(m.delverts or [])} delete verts")

    # 2. Move garments to the character's rig.
    bone_names = {b.name for b in rig.data.bones}
    for part, g in garments.items():
        obj = g["obj"]
        co = G.evaluated_coords(obj) * k_body  # fitted shape in rest pose (world)
        obj.parent = None
        for mod in list(obj.modifiers):
            obj.modifiers.remove(mod)
        obj.matrix_world.identity()
        obj.data.vertices.foreach_set("co", co.ravel())
        for vg in obj.vertex_groups:
            if vg.name.startswith(PREFIX):
                vg.name = vg.name[len(PREFIX):]
        for vg in list(obj.vertex_groups):
            if vg.name not in bone_names:
                obj.vertex_groups.remove(vg)
        obj.name = obj.data.name = f"{oid}_LOD0_{part}"
        obj.parent = rig
        arm = obj.modifiers.new("Armature", "ARMATURE")
        arm.object = rig
        # ART-07: an outfit garment entry may name a shared `material` group (one material, one draw call, one
        # tint for several parts: white breeches, waistcoat and stockings); the nodes stay one per part.
        mkey = g["spec"].get("material", part)
        mat = bpy.data.materials.get(f"{oid}_{mkey}")
        if mat is None:
            mat = bpy.data.materials.new(f"{oid}_{mkey}")
            mat.use_nodes = True
            bsdf = mat.node_tree.nodes.get("Principled BSDF")
            bsdf.inputs["Base Color"].default_value = (*srgb_to_linear(g["spec"]["tint"]), 1.0)
            bsdf.inputs["Roughness"].default_value = 0.9
        obj.data.materials.clear()
        obj.data.materials.append(mat)
        for p in obj.data.polygons:
            p.use_smooth = True
    wcfg = outfit.get("weights", {})
    unweighted = {part: smooth_weights(g["obj"], bone_names, int(wcfg.get("smoothIterations", 3)),
                                       float(wcfg.get("smoothFactor", 0.5)), int(wcfg.get("maxInfluences", 4)))
                  for part, g in garments.items()}
    for obj in list(bpy.data.objects):
        if obj.name not in keep_names and not any(obj is g["obj"] for g in garments.values()):
            bpy.data.objects.remove(obj, do_unlink=True)
    for g in garments.values():
        tag_orig_index(g["obj"])
    state.log(f"  garments on {cid}_rig (rest pose match {rig_err * 1000:.3f} mm); unweighted verts after smoothing: {unweighted}")

    # 2b. Layer order in the rest pose: inner layers pulled under outer ones (outermost first), then the
    # rest-pose poke-through that remains, away from openings (fit_test below only sees covered vertices).
    cull = outfit.get("cull", {})
    # Edge margin is measured to the outer layer's open boundary, which the turned hem puts ~1 cm inside the
    # visible edge, so a small margin already lets a sleeve billow out of an armhole. Passes: a pulled vertex
    # can meet a different nearest outer point, so repeat until nothing moves.
    res_cfg = outfit.get("resolve", {"gapMm": 4, "reachCm": 3, "edgeMarginCm": 0.5, "passes": 4})
    bco = G.mesh_coords(bodies[0])
    body_bvh = BVHTree.FromPolygons([tuple(x) for x in bco], [tuple(p.vertices) for p in bodies[0].data.polygons])
    by_layer = sorted(garments.items(), key=lambda kv: -kv[1]["layer"])
    resolve_report = {}
    edge_m = float(res_cfg.get("edgeMarginCm", 0.5)) / 100.0
    for _ in range(int(res_cfg.get("passes", 4))):
        moved_pass = 0
        for opart, og in by_layer:
            for ipart, ig in by_layer:
                if ig["layer"] >= og["layer"]:
                    continue
                fade_cfg = res_cfg.get("edgeFade")
                n = resolve_layers(ig["obj"], og["obj"], body_bvh, float(res_cfg.get("gapMm", 4)) / 1000.0,
                                   float(res_cfg.get("reachCm", 3)) / 100.0, edge_m,
                                   edge_fade=fade_cfg if fade_cfg and ipart in fade_cfg.get("parts", []) else None)
                if n:
                    resolve_report[f"{ipart}<{opart}"] = resolve_report.get(f"{ipart}<{opart}", 0) + n
                    moved_pass += n
        if not moved_pass:
            break
    # The pull moves along each vertex's own body direction and the move is smoothed over the mesh, so a
    # neighbour can be carried into the body (ART-05f: a band of the shirt's right sleeve went under the skin
    # of the upper arm below the waistcoat armhole, and the arm showed through). Every draped garment vertex
    # inside the body (or within 0.5 mm of it) ends 1 mm outside.
    pushed_out = {}
    for part, g in garments.items():
        if g["method"] == "fit":
            continue  # knit stockings lie 2 mm on the skin; the body under them is removed whole
        obj = g["obj"]
        co = G.mesh_coords(obj)
        moved = 0
        for i in range(len(co)):
            bl, bn, _bi, _bd = body_bvh.find_nearest(Vector(co[i]))
            if bl is None:
                continue
            side = float((co[i] - np.array(bl)) @ np.array(bn))
            if side < 0.0005:
                co[i] = co[i] + np.array(bn) * (0.001 - side)
                moved += 1
        if moved:
            inv = np.array(obj.matrix_world.inverted())
            obj.data.vertices.foreach_set("co", (co @ inv[:3, :3].T + inv[:3, 3]).ravel())
            obj.data.update()
            pushed_out[part] = moved
    state.log(f"  garment verts pushed out of the body after the pull: {pushed_out}")
    bind_poke = {}
    for opart, og in by_layer:
        ot = obj_bvh(og["obj"])
        okd, onb = boundary_kd(og["obj"])
        for ipart, ig in by_layer:
            if ig["layer"] < og["layer"]:
                bind_poke[f"{ipart}>{opart}"] = bind_outside(G.mesh_coords(ig["obj"]), None, ot, okd, onb, body_bvh, edge_m)
    state.log(f"  layers pulled under outer layers: {resolve_report}; rest-pose poke-through after: {bind_poke}")

    # The uncut body is the last the shoes are built on (step 4b), so keep it before the cull.
    last_body = None
    if outfit.get("footCover") and outfit.get("shoes", True):
        last_body = bodies[0].copy()
        last_body.data = bodies[0].data.copy()

    # 3a. Body culling (before garment-garment culling: uses the full LOD0 garments as cover).
    full_cover = [(obj_bvh(g["obj"]), *boundary_kd(g["obj"])) for g in garments.values()]
    body_report = {}
    for lod, body in sorted(bodies.items()):
        n0 = G.triangles(body)
        if lod == 0:
            if len(body.data.vertices) != G.BODY_VERTS:
                raise RuntimeError(f"{body.name}: {len(body.data.vertices)} verts, expected the hm08 body ({G.BODY_VERTS})")
            hidden = faces_all_in(body, delverts)
            method = "mhclo delete groups"
        else:
            cv = covered_verts(body, full_cover, cull.get("bodyMarginCm", 3) / 100.0, cull.get("bodyMaxGapCm", 9) / 100.0)
            hidden = faces_all_in(body, cv)
            method = "coverage test"
        delete_faces(body, hidden)
        body_report[lod] = {"trisBefore": n0, "trisAfter": G.triangles(body), "method": method}
        state.log(f"  {body.name}: {n0} -> {G.triangles(body)} tris ({method})")

    # The whole stockings, before the cull: the far LODs are lofted from them (far_stockings).
    stockings_full = None
    if "stockings" in outfit.get("dropAtLod", {}) and "stockings" in garments:
        stockings_full = garments["stockings"]["obj"].copy()
        stockings_full.data = garments["stockings"]["obj"].data.copy()

    # 3b. Garment faces hidden by outer layers.
    garment_report = {}
    for part, g in sorted(garments.items(), key=lambda kv: kv[1]["layer"]):
        outers = [(obj_bvh(o["obj"]), *boundary_kd(o["obj"])) for o in garments.values() if o["layer"] > g["layer"]]
        n0 = G.triangles(g["obj"])
        if outers:
            hid = covered_faces(g["obj"], outers, cull.get("marginCm", 4) / 100.0, cull.get("maxGapCm", 6) / 100.0)
            hid = erode_faces(g["obj"], hid, int(cull.get("erodeRings", 2)))
            delete_faces(g["obj"], hid)
        garment_report[part] = {"trisFitted": n0, "trisLOD0": G.triangles(g["obj"])}
        state.log(f"  {part}: {n0} -> {G.triangles(g['obj'])} tris after culling under outer layers")

    # 3b2. Pose-aware cull (ART-09): inner-layer faces at the armholes that show through the outer layers in the
    # listed poses (A-pose bind, musket crouch, aiming, ramming) are removed; specs/outfits/<id>.json `poseCull`.
    pose_cull_report = []
    pcfg = outfit.get("poseCull")
    pc_actions = {}
    if pcfg:
        passes = pcfg if isinstance(pcfg, list) else [pcfg]
        extra = [p for c in passes for p in c.get("poses", []) if isinstance(p, dict)]
        pc_actions = load_anim_actions(outfit, extra)
        for c in passes:
            pose_cull_report.append({"mode": c.get("mode", "exposed"), "parts": pose_exposure_cull(garments, rig, pc_actions, c, outfit.get("fitPoses", []))})
        state.log(f"  pose-aware cull: {pose_cull_report}")

    # 3c. Triangle-level layer order on what is left after culling (body fixed, garments inner first).
    tcfg = outfit.get("triangleResolve", {"stepMm": 1.5, "passes": 24})
    tri_layers = [("body", bodies[0], 0, False)] + [(part, g["obj"], g["layer"], True)
                                                    for part, g in sorted(garments.items(), key=lambda kv: kv[1]["layer"])]
    max_lift = tcfg.get("maxLiftMm")
    tri_first, tri_passes, tri_left, tri_deleted, tri_lift = resolve_triangles(
        tri_layers, body_bvh, float(tcfg.get("stepMm", 1.5)) / 1000.0, int(tcfg.get("passes", 24)), float(tcfg.get("deleteMarginCm", 2)) / 100.0,
        float(max_lift) / 1000.0 if max_lift is not None else None)
    state.log(f"  triangle intersections after culling: {tri_first or 0}; {tri_passes} passes, {tri_left} left; hidden faces deleted {tri_deleted}; "
              f"largest total move per layer (mm) {tri_lift}")

    # 3c2. Feet (ART-09): the stocking faces weighted to the foot bones are the foot's cover; with no shoe model yet
    # the toes showed past the gaiters as ragged white stocking. `footCover`: those faces take the named material
    # (black leather), so the foot reads as a shoe under the gaiter.
    foot_report = {}
    fcfg = outfit.get("footCover")
    if fcfg and fcfg["part"] in garments:
        fobj = garments[fcfg["part"]]["obj"]
        mat = bpy.data.materials.get(f"{oid}_{fcfg['material']}")
        if mat is None and fcfg.get("tint"):  # ART-29: an outfit without a shoe group gets its own foot material
            mat = bpy.data.materials.new(f"{oid}_{fcfg['material']}")
            mat.use_nodes = True
            bsdf = mat.node_tree.nodes.get("Principled BSDF")
            bsdf.inputs["Base Color"].default_value = (*srgb_to_linear(fcfg["tint"]), 1.0)
            bsdf.inputs["Roughness"].default_value = 0.8
        if mat is None:
            raise RuntimeError(f"footCover: material {oid}_{fcfg['material']} not found (name a garment `material` group)")
        faces = zone_weight_faces(fobj, set(fcfg["bones"]), float(fcfg.get("minWeight", 0.5)))
        foot_report = {"part": fcfg["part"], "faces": recolor_faces(fobj, faces, mat), "material": fcfg["material"]}
        state.log(f"  foot cover: {foot_report}")
        if stockings_full is not None and fcfg["part"] == "stockings":
            recolor_faces(stockings_full, zone_weight_faces(stockings_full, set(fcfg["bones"]), float(fcfg.get("minWeight", 0.5))), mat)

    # 3d. Trims: buttons rebuilt on the fitted garment from the anchors 20_garment_build wrote.
    button_frames_all = []
    button_cfg = None
    for part, g in garments.items():
        if g["buttons"] and g["trims"].get("buttons"):
            # ART-07: several garments may carry buttons (waistcoat and the coat's lapels); the trim is one
            # object and one material (the last garment's), each dome keeps its own garment's size.
            button_cfg = g["buttons"]  # the last garment's: its LOD segments and material serve all the domes
            frames_g = button_frames(g["obj"], g["trims"]["buttons"], body_bvh)
            for fr in frames_g:
                fr["dMm"] = float(g["buttons"].get("diameterMm", 15))
                fr["hMm"] = float(g["buttons"].get("heightMm", 2.6))
            button_frames_all.extend(frames_g)
    button_mat = None
    bfrom = outfit.get("buttonsMaterialFrom")  # ART-29: cloth-covered buttons share that garment's material (one material fewer)
    if button_cfg and bfrom and bfrom in garments:
        button_mat = garments[bfrom]["obj"].data.materials[0]
    elif button_cfg:
        mcfg = button_cfg.get("material", {})
        button_mat = bpy.data.materials.new(f"{oid}_buttons")
        button_mat.use_nodes = True
        bsdf = button_mat.node_tree.nodes.get("Principled BSDF")
        bsdf.inputs["Base Color"].default_value = (*srgb_to_linear(mcfg.get("baseColor", "#8E8C85")), 1.0)
        bsdf.inputs["Metallic"].default_value = float(mcfg.get("metallic", 1.0))
        bsdf.inputs["Roughness"].default_value = float(mcfg.get("roughness", 0.45))
    button_segments = (button_cfg or {}).get("lodSegments", [12, 12, 6, 0])

    # 4. Garment LODs.
    lod_objs = {0: [g["obj"] for g in garments.values()]}
    buttons_report = {}
    if button_cfg:
        b0 = make_buttons(f"{oid}_LOD0_buttons", button_frames_all, button_cfg, int(button_segments[0]), rig, button_mat)
        if b0:
            lod_objs[0].append(b0)
            buttons_report[0] = G.triangles(b0)
    for ldef in outfit["lods"]:
        if ldef["lod"] == 0:
            continue
        lod_objs[ldef["lod"]] = []
        for part, g in garments.items():
            if ldef["lod"] in outfit.get("dropAtLod", {}).get(part, []):
                if part == "stockings" and stockings_full is not None:
                    top = None
                    if "gaiters" in garments:
                        top = float(G.mesh_coords(garments["gaiters"]["obj"])[:, 2].max())
                    o = far_stockings(stockings_full, ldef["lod"], f"{oid}_LOD{ldef['lod']}_{part}", rig, top)
                    lod_objs[ldef["lod"]].append(o)
                    garment_report[part][f"trisLOD{ldef['lod']}"] = G.triangles(o)
                    continue
                garment_report[part][f"trisLOD{ldef['lod']}"] = 0
                continue  # ART-09: a trim that is sub-pixel at this distance
            o = decimated(g["obj"], ldef["ratio"], f"{oid}_LOD{ldef['lod']}_{part}")
            lod_objs[ldef["lod"]].append(o)
            garment_report[part][f"trisLOD{ldef['lod']}"] = G.triangles(o)
        seg = int(button_segments[ldef["lod"]]) if button_cfg and ldef["lod"] < len(button_segments) else 0
        if seg:
            b = make_buttons(f"{oid}_LOD{ldef['lod']}_buttons", button_frames_all, button_cfg, seg, rig, button_mat)
            lod_objs[ldef["lod"]].append(b)
            buttons_report[ldef["lod"]] = G.triangles(b)
    for lod, body in bodies.items():
        if lod >= 2 and body.data.shape_keys:
            body.shape_key_clear()
    lod_tris = {lod: sum(G.triangles(o) for o in objs) for lod, objs in lod_objs.items()}
    state.log("  garment tris per LOD: " + ", ".join(f"LOD{k} {v}" for k, v in sorted(lod_tris.items())))

    # 5. Fit test on LOD0.
    anim_actions = {**pc_actions, **load_anim_actions(outfit)}
    layers = {"body": (bodies[0], 0)}
    for part, g in garments.items():
        layers[part] = (g["obj"], g["layer"])
    fit = fit_test(layers, outfit.get("fitPoses", [{"label": "bind"}]), rig, anim_actions)
    for row in fit:
        state.log(f"  fit {row['label']}: poke-through {row.get('pokeThroughTotal', row.get('error'))} "
                  + " ".join(f"{k}={v['pokeThrough']}/{v['covered']}" for k, v in row.get("pairs", {}).items() if v["pokeThrough"])
                  + f"; triangle intersections {row.get('triangleIntersectionsTotal')} "
                  + " ".join(f"{k}={v['triangleIntersections']}" for k, v in row.get("pairs", {}).items() if v.get("triangleIntersections"))
                  + f"; self {row.get('selfIntersections')}")
    gate = outfit.get("fitGate", {})
    gate_fail = []
    for row in fit:
        if "error" in row:
            gate_fail.append(f"{row['label']}: {row['error']}")
            continue
        # fitGate.poses[<label>] (ART-05h): caps for one pose, over the top-level ones. Until ART-05h the fit
        # poses never bent a joint (see set_action); posed caps are regression caps at the level measured then.
        pg = {**gate, **{k: v for k, v in gate.get("poses", {}).get(row["label"], {}).items() if not k.startswith("$")}}
        if row["pokeThroughTotal"] > int(pg.get("maxPokeThrough", 0)):
            gate_fail.append(f"{row['label']}: poke-through {row['pokeThroughTotal']}")
        if row["triangleIntersectionsTotal"] > int(pg.get("maxTriangleIntersections", 0)):
            gate_fail.append(f"{row['label']}: triangle intersections {row['triangleIntersectionsTotal']}")
        # Self-intersections per garment (BVH overlap of the garment with itself, triangles sharing a vertex
        # skipped), capped per part by fitGate.maxSelfIntersections; a part without a cap is reported only.
        for part, cap in pg.get("maxSelfIntersections", {}).items():
            if part.startswith("$"):
                continue
            n = row.get("selfIntersections", {}).get(part)
            if n is None:
                gate_fail.append(f"{row['label']}: no self-intersection count for {part}")
            elif n > int(cap):
                gate_fail.append(f"{row['label']}: {part} self-intersections {n} > {cap}")

    # 4b. Shoes (common/shoes.py): every outfit with a footCover gets them unless it says "shoes": false.
    # Built after the fit test, which measures the cloth layers; the faces the shoes hide are removed here.
    shoe_report = {}
    if last_body is not None:
        style = "moccasin" if fcfg["part"] == "leggings" else "shoe"
        cover = bpy.data.materials[f"{oid}_{fcfg['material']}"]
        if style == "moccasin" and fcfg["material"] != "belt":  # no leather group here: moccasins are not legging cloth
            cover = bpy.data.materials.new(f"{oid}_moccasin")
            cover.use_nodes = True
            bsdf = cover.node_tree.nodes.get("Principled BSDF")
            bsdf.inputs["Base Color"].default_value = (*srgb_to_linear("#4A3A2C"), 1.0)  # the men's belt leather
            bsdf.inputs["Roughness"].default_value = 0.8
        buckle = bpy.data.materials.get(f"{oid}_buttons") if style == "shoe" else None  # pewter, else shoe leather
        lod_all = {lod: list(objs) + ([bodies[lod]] if lod in bodies else []) for lod, objs in lod_objs.items()}
        flap_mat = garments["gaiters"]["obj"].data.materials[0] if "gaiters" in garments else None
        report, built = shoes.apply(oid, rig, lod_all, last_body, cover, buckle, style, "gaiters" in garments, flap_mat)
        bpy.data.objects.remove(last_body)
        for lod, shoe in built.items():
            lod_objs[lod].append(shoe)
        lod_tris = {lod: sum(G.triangles(o) for o in objs) for lod, objs in lod_objs.items()}
        shoe_report = {"style": style, "lods": {str(lod): row for lod, row in sorted(report.items())}}
        state.log("  shoes on; garment tris per LOD: " + ", ".join(f"LOD{k} {v}" for k, v in sorted(lod_tris.items())))

    # 4c. Shirt front (common/neckline.py): a man in a stock wears his shirt closed under it, so the chest still bare
    # between his lapels goes to the shirt. After the fit test, which measures the cut pattern.
    if "stock" in garments and "shirt" in garments:
        closed = {}
        for lod, objs in sorted(lod_objs.items()):
            shirt = garments["shirt"]["obj"] if lod == 0 else next((o for o in objs if o.name.endswith("_shirt")), None)
            if shirt is not None and lod in bodies:
                closed[lod] = neckline.close_front(rig, bodies[lod], shirt)
        lod_tris = {lod: sum(G.triangles(o) for o in objs) for lod, objs in lod_objs.items()}
        state.log(f"  shirt closed under the stock, faces per LOD: {closed}")

    # Optional Blender review sheet.
    if args.get("render"):
        cam = G.setup_preview_scene()
        for o in bpy.data.objects:
            if o.type == "MESH":
                lod = int(o.name.split("_LOD")[1].split("_")[0]) if "_LOD" in o.name else 0
                o.hide_render = lod != 0
        G.render_views(cam, os.path.join(out_dir, f"{cid}.fit.png"), [("front", 0), ("side", 90), ("back", 180), ("three_q", 35)])

    # Export.
    export = [rig] + [o for objs in lod_objs.values() for o in objs] + list(bodies.values())
    bpy.ops.object.select_all(action="DESELECT")
    for o in export:
        o.select_set(True)
    bpy.context.view_layer.objects.active = rig
    out_glb = os.path.join(out_dir, f"{cid}.export.glb")
    bpy.ops.export_scene.gltf(filepath=out_glb, export_format="GLB", use_selection=True, export_apply=False,
                              export_yup=True, export_texcoords=True, export_normals=True, export_tangents=True,
                              export_materials="EXPORT", export_image_format="AUTO", export_skins=True,
                              export_morph=True, export_animations=False, export_cameras=False, export_lights=False,
                              export_extras=False)
    blend = os.path.join(out_dir, f"{cid}.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend, compress=True)
    info = {
        "outfit": oid,
        "character": cid,
        "rigMatchMm": round(rig_err * 1000, 4),
        "garments": garment_report,
        "bodies": body_report,
        "garmentTrisPerLod": lod_tris,
        "mhcloDeleteVerts": len(delverts),
        "unweightedVerts": unweighted,
        "fitTest": fit,
        "layersPulledUnder": resolve_report,
        "restPokeThrough": bind_poke,
        "poseCull": pose_cull_report,
        "footCover": foot_report,
        "shoes": shoe_report,
        "pushedOutOfBody": pushed_out,
        "triangleResolve": {"foundAfterCulling": tri_first, "passes": tri_passes, "left": tri_left, "hiddenFacesDeleted": tri_deleted,
                            "largestMoveMm": tri_lift},
        "buttons": {"count": len(button_frames_all), "trisPerLod": buttons_report},
        "fitGate": {"maxPokeThrough": int(gate.get("maxPokeThrough", 0)), "maxTriangleIntersections": int(gate.get("maxTriangleIntersections", 0)),
                    "maxSelfIntersections": {k: int(v) for k, v in gate.get("maxSelfIntersections", {}).items() if not k.startswith("$")},
                    "poses": {k: v for k, v in gate.get("poses", {}).items() if not k.startswith("$")},
                    "failures": gate_fail},
        "seconds": round(time.time() - t0, 1),
    }
    fit_json = os.path.join(out_dir, f"{cid}.fit.json")
    state.write_json(fit_json, info)
    if gate_fail:
        raise RuntimeError("fit gate failed (outputs written for review, step not marked done): " + "; ".join(gate_fail))
    step_key = os.environ.get("PIPELINE_STEP_KEY")
    step_hash = os.environ.get("PIPELINE_INPUTS_HASH")
    if step_key and step_hash:
        state.mark_done(step_key, step_hash, outputs={state.rel(p): state.describe_output(p) for p in (out_glb, blend, fit_json)},
                        info={"garmentTrisPerLod": lod_tris, "fit": [{r["label"]: r.get("pokeThroughTotal")} for r in fit]})
    state.log(f"{STEP}: {oid} on {cid} OK ({info['seconds']} s)")


try:
    main()
except Exception as exc:
    state.log(f"{STEP} FAILED: {exc}")
    raise
