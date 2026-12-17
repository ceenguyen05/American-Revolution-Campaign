"""10_build_character.py: build an MPFB character with LODs from a spec.

Runs headless:
  blender -b --factory-startup -noaudio --python-exit-code 1 \
      --python assets-src/pipelines/10_build_character.py -- --id hero_m

Input:  specs/characters/<id>.json (macros, rig, skin, parts, LOD table)
Output: assets-src/work/characters/<id>.blend   (rig + one mesh object per LOD part)
        assets-src/work/characters/<id>.build.json (stats + texture sources for 60_export_gltf)

Face morphs (spec "face.contract", ADR 0006 ruling 7): the MPFB visemes02 + faceunits01 source keys
named in specs/morph-contract.json are loaded onto the baked base mesh, interpolated onto the fitted
face parts through their MHCLO bindings, then rebuilt as the contract's keys (renamed or summed, in
contract order); every source key is removed. LODs with "morphs": true keep them (decimated copies
get them by nearest-surface transfer); all other LODs get shape-key-free meshes.

Object naming contract (used by 60/70 and the engine): <id>_rig, <id>_LOD<n>_<part>
(part is "body" or a parts key such as "eyes", "eyebrows"), materials <id>_<role>.
LOD0 uses the MPFB base mesh (helpers deleted). A LOD with "bodyRatio" uses a decimated copy.
"proxy:<fragment>" LODs use MPFB proxy meshes fitted to the same body. Parts with ratio 1.0 are
linked duplicates (shared mesh data); other ratios are decimated copies.
"""

import json
import os
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from common import spec as specs  # noqa: E402
from common import state  # noqa: E402

import bmesh  # noqa: E402
import bpy  # noqa: E402
from mathutils import Matrix
import numpy as np  # noqa: E402
from mathutils.bvhtree import BVHTree  # noqa: E402

STEP = "10_build_character"
MPFB_MODULE = "bl_ext.blender_org.mpfb"
WORK_DIR = os.path.join(state.ASSETS_SRC, "work", "characters")


def tris(obj):
    return sum(len(p.vertices) - 2 for p in obj.data.polygons)


def clear_scene():
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    for block in (bpy.data.meshes, bpy.data.materials, bpy.data.cameras, bpy.data.lights):
        for item in list(block):
            if item.users == 0:
                block.remove(item)


def set_active(obj):
    for o in bpy.context.view_layer.objects:
        o.select_set(False)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)


def delete_vertex_groups_geometry(obj, group_names):
    idx = {obj.vertex_groups[g].index for g in group_names if g in obj.vertex_groups}
    if not idx:
        return 0
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    deform = bm.verts.layers.deform.verify()
    doomed = [v for v in bm.verts if any(gi in v[deform] and v[deform][gi] > 0.5 for gi in idx)]
    bmesh.ops.delete(bm, geom=doomed, context="VERTS")
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()
    return len(doomed)


def decimated_copy(src, ratio, name, rig):
    """Full copy of src, decimated (collapse, symmetric on X), armature modifier restored."""
    obj = src.copy()
    obj.data = src.data.copy()
    obj.name = obj.data.name = name
    bpy.context.collection.objects.link(obj)
    for m in list(obj.modifiers):
        obj.modifiers.remove(m)
    if ratio < 0.999 and obj.data.shape_keys:
        obj.shape_key_clear()  # Decimate cannot be applied with shape keys; transfer_shape_keys restores them.
    if ratio < 0.999:
        dec = obj.modifiers.new("Decimate", "DECIMATE")
        dec.decimate_type = "COLLAPSE"
        dec.ratio = ratio
        dec.use_symmetry = True
        dec.symmetry_axis = "X"
        set_active(obj)
        bpy.ops.object.modifier_apply(modifier=dec.name)
    arm = obj.modifiers.new("Armature", "ARMATURE")
    arm.object = rig
    obj.parent = rig
    return obj


def linked_copy(src, name):
    obj = src.copy()  # shares mesh data
    obj.name = name
    bpy.context.collection.objects.link(obj)
    return obj


def key_names(obj):
    sk = obj.data.shape_keys
    return [k.name for k in sk.key_blocks[1:]] if sk else []


def load_face_sources(basemesh, contract, FaceService, TargetService):
    """Load the contract's MPFB source targets on the base mesh and interpolate them to MHCLO children."""
    sources = sorted({s for m in contract["morphs"] for s in m["sources"]})
    TargetService.bulk_load_targets(basemesh, [{"target": s, "value": 0.0} for s in sources])
    missing = [s for s in sources if s not in key_names(basemesh)]
    if missing:
        raise RuntimeError(f"face source targets not found (visemes02/faceunits01 installed?): {missing}")
    FaceService.interpolate_targets(basemesh)
    return sources


def build_contract_keys(obj, contract, require_all=False):
    """Replace MPFB source keys with the contract's keys (sum of weighted sources), in contract order.

    On face parts (require_all False) a key that moves no vertex more than the contract's
    partMinDeltaM is dropped: it would cost a morph slot for no visible change."""
    sk = obj.data.shape_keys
    if not sk:
        if require_all:
            raise RuntimeError(f"{obj.name}: no shape keys")
        return []
    kb = sk.key_blocks
    n = len(obj.data.vertices)
    basis = np.empty(n * 3, dtype=np.float64)
    kb[0].data.foreach_get("co", basis)
    co = np.empty(n * 3, dtype=np.float64)
    deltas = {}
    for k in list(kb)[1:]:
        k.data.foreach_get("co", co)
        deltas[k.name] = co - basis
    for k in list(kb)[1:]:
        obj.shape_key_remove(k)
    scale = max(obj.matrix_world.to_scale())
    made = []
    for m in contract["morphs"]:
        present = {s: float(w) for s, w in m["sources"].items() if s in deltas}
        if len(present) < len(m["sources"]) and require_all:
            raise RuntimeError(f"{obj.name}: {m['name']} is missing sources {set(m['sources']) - set(present)}")
        if not present:
            continue
        d = sum(deltas[s] * w for s, w in present.items())
        peak = float(np.sqrt((d.reshape(-1, 3) ** 2).sum(1)).max()) * scale if n else 0.0
        if require_all and peak < 1e-5:
            raise RuntimeError(f"{obj.name}: {m['name']} moves nothing (empty source target)")
        if not require_all and peak < float(contract.get("partMinDeltaM", 0.0)):
            continue
        new = obj.shape_key_add(name=m["name"], from_mix=False)
        new.data.foreach_set("co", (basis + d).astype(np.float32))
        new.value = 0.0
        made.append(m["name"])
    if not made:
        obj.shape_key_clear()
    return made


def surface_map(src, dst, use_normals=True):
    """Nearest-surface barycentric mapping of dst's vertices onto src's triangles (rest shapes).

    With use_normals, candidates whose face normal disagrees with the dst vertex normal are skipped
    where a better one is close, so upper-lip vertices do not pick up lower-lip motion.
    Returns (src vertex indices (m, 3), weights (m, 3), src basis (n, 3))."""
    me = src.data
    me.calc_loop_triangles()
    n_src = len(me.vertices)
    basis = np.empty(n_src * 3, dtype=np.float64)
    me.vertices.foreach_get("co", basis)
    basis = basis.reshape(-1, 3)
    tris = np.array([tuple(t.vertices) for t in me.loop_triangles], dtype=np.int64)
    bvh = BVHTree.FromPolygons([tuple(v) for v in basis], [tuple(t) for t in tris])
    to_src = src.matrix_world.inverted() @ dst.matrix_world
    dme = dst.data
    m = len(dme.vertices)
    idx = np.empty((m, 3), dtype=np.int64)
    pts = np.empty((m, 3), dtype=np.float64)
    for i, v in enumerate(dme.vertices):
        co = to_src @ v.co
        loc, nrm, fi, dist = bvh.find_nearest(co)
        if use_normals and nrm is not None and nrm.dot(v.normal) < 0.3:
            best = None
            for cand in bvh.find_nearest_range(co, max(dist * 3.0, 0.004)):
                if cand[1].dot(v.normal) >= 0.3 and (best is None or cand[3] < best[3]):
                    best = cand
            if best is not None:
                loc, nrm, fi, dist = best
        idx[i] = tris[fi]
        pts[i] = loc
    a, b, c = basis[idx[:, 0]], basis[idx[:, 1]], basis[idx[:, 2]]
    v0, v1, v2 = b - a, c - a, pts - a
    d00, d01, d11 = (v0 * v0).sum(1), (v0 * v1).sum(1), (v1 * v1).sum(1)
    d20, d21 = (v2 * v0).sum(1), (v2 * v1).sum(1)
    den = d00 * d11 - d01 * d01
    den[np.abs(den) < 1e-20] = 1e-20
    wb = (d11 * d20 - d01 * d21) / den
    wc = (d00 * d21 - d01 * d20) / den
    w = np.clip(np.stack([1.0 - wb - wc, wb, wc], 1), 0.0, 1.0)
    w /= np.maximum(w.sum(1, keepdims=True), 1e-9)
    return idx, w, basis


def transfer_shape_keys(src, dst):
    """Copy src's shape keys onto dst (a decimated copy of src) by nearest-surface barycentric mapping."""
    names = key_names(src)
    if not names:
        return 0
    idx, w, basis = surface_map(src, dst)
    me, dme = src.data, dst.data
    m = len(dme.vertices)
    dst_basis = np.empty(m * 3, dtype=np.float64)
    dme.vertices.foreach_get("co", dst_basis)
    dst_basis = dst_basis.reshape(-1, 3)
    if not dme.shape_keys:
        dst.shape_key_add(name="Basis", from_mix=False)
    buf = np.empty(len(me.vertices) * 3, dtype=np.float64)
    for kb in me.shape_keys.key_blocks[1:]:
        kb.data.foreach_get("co", buf)
        delta = buf.reshape(-1, 3) - basis
        moved = (delta[idx] * w[..., None]).sum(1)
        new = dst.shape_key_add(name=kb.name, from_mix=False)
        new.data.foreach_set("co", (dst_basis + moved).astype(np.float32).ravel())
        new.value = 0.0
    return len(names)


def smooth_key_falloff(obj, rules):
    """Spec face.smoothFalloff {name: {iterations, protectAboveM}}: Laplacian-smooth a key's deltas on
    every vertex that moves less than protectAboveM, so the edge of the moved region fades over a few
    vertex rings instead of folding (MPFB eyeBlink drops the lid skin right under a still brow row)."""
    sk = obj.data.shape_keys
    if not rules or not sk:
        return []
    me = obj.data
    n = len(me.vertices)
    e = np.empty(len(me.edges) * 2, dtype=np.int64)
    me.edges.foreach_get("vertices", e)
    e = e.reshape(-1, 2)
    deg = np.maximum(np.bincount(e.ravel(), minlength=n), 1)[:, None]
    basis = np.empty(n * 3, dtype=np.float64)
    sk.key_blocks[0].data.foreach_get("co", basis)
    basis = basis.reshape(-1, 3)
    scale = max(obj.matrix_world.to_scale())
    done = []
    for name, rule in rules.items():
        if name.startswith("$") or name not in sk.key_blocks:
            continue
        co = np.empty(n * 3, dtype=np.float64)
        sk.key_blocks[name].data.foreach_get("co", co)
        d = co.reshape(-1, 3) - basis
        free = np.linalg.norm(d, axis=1) * scale <= float(rule.get("protectAboveM", 0.005))
        for _ in range(int(rule.get("iterations", 4))):
            acc = np.zeros_like(d)
            np.add.at(acc, e[:, 0], d[e[:, 1]])
            np.add.at(acc, e[:, 1], d[e[:, 0]])
            d[free] = 0.5 * d[free] + 0.5 * (acc / deg)[free]
        sk.key_blocks[name].data.foreach_set("co", (basis + d).astype(np.float32).ravel())
        done.append(name)
    return done


def apply_part_morph_rules(part_objs, spec, basemesh):
    """Spec face.partMorphs: per part type, "drop" removes keys from the part (it stays still for
    that morph); "fromSurface" rebuilds keys from the skin under the part (nearest-surface deltas of
    the base mesh, helpers already removed) instead of MPFB's MHCLO interpolation, which follows
    the helper geometry. Runs after helper removal, before the LOD copies are made."""
    rules = spec.get("face", {}).get("partMorphs", {})
    done = {}
    for key, obj in part_objs.items():
        rule = rules.get(spec["parts"][key]["type"])
        sk = obj.data.shape_keys
        if not rule or not sk:
            continue
        for name in rule.get("drop", []):
            if name in sk.key_blocks:
                obj.shape_key_remove(sk.key_blocks[name])
                done.setdefault(obj.name, []).append(f"-{name}")
        names = [nm for nm in rule.get("fromSurface", []) if nm in sk.key_blocks]
        if names:
            idx, w, basis = surface_map(basemesh, obj, use_normals=False)
            src_kb = basemesh.data.shape_keys.key_blocks
            n = len(obj.data.vertices)
            dst_basis = np.empty(n * 3, dtype=np.float64)
            sk.key_blocks[0].data.foreach_get("co", dst_basis)
            buf = np.empty(len(basemesh.data.vertices) * 3, dtype=np.float64)
            for name in names:
                src_kb[name].data.foreach_get("co", buf)
                moved = ((buf.reshape(-1, 3) - basis)[idx] * w[..., None]).sum(1)
                sk.key_blocks[name].data.foreach_set("co", (dst_basis.reshape(-1, 3) + moved).astype(np.float32).ravel())
                done.setdefault(obj.name, []).append(f"~{name}")
        if len(sk.key_blocks) <= 1:
            obj.shape_key_clear()
    return done


def strip_shape_keys(obj):
    """Give obj shape-key-free mesh data (single-user copy if the data is shared with a morph LOD)."""
    if not obj.data.shape_keys:
        return
    if obj.data.users > 1:
        obj.data = obj.data.copy()
    obj.shape_key_clear()


def unweighted_vertex_count(obj, bone_names):
    groups = {g.index for g in obj.vertex_groups if g.name in bone_names}
    return sum(1 for v in obj.data.vertices if not any(g.group in groups and g.weight > 0 for g in v.groups))


def mhmat_textures(mhmat_path):
    out = {}
    base = os.path.dirname(mhmat_path)
    with open(mhmat_path, "r", encoding="utf-8", errors="replace") as fh:
        for line in fh:
            parts = line.strip().split(None, 1)
            if len(parts) == 2 and parts[0] in ("diffuseTexture", "normalmapTexture", "specularTexture"):
                out[parts[0]] = os.path.normpath(os.path.join(base, parts[1].strip()))
    return out


def mix_coords(obj):
    """Vertex positions of the current shape-key mix (n, 3)."""
    me = obj.data
    n = len(me.vertices)
    co = np.empty(n * 3, dtype=np.float64)
    if not me.shape_keys:
        me.vertices.foreach_get("co", co)
        return co.reshape(-1, 3)
    tmp = obj.shape_key_add(name="pool_tmp_mix", from_mix=True)
    tmp.data.foreach_get("co", co)
    obj.shape_key_remove(tmp)
    return co.reshape(-1, 3)


def group_masks(obj, names_or_prefixes):
    """Per vertex: weight > 0.5 in any vertex group whose name equals or starts with one of the strings."""
    idx = {g.index for g in obj.vertex_groups if any(g.name == s or g.name.startswith(s) for s in names_or_prefixes)}
    out = np.zeros(len(obj.data.vertices), dtype=bool)
    if not idx:
        return out
    for v in obj.data.vertices:
        for g in v.groups:
            if g.group in idx and g.weight > 0.5:
                out[v.index] = True
                break
    return out


def head_weights(human, contract, TargetService, rule):
    """Spec "bodyFrom" (ART-06 pool heads): per base-mesh vertex, how much of the variant's own shape it keeps.

    The head region is every skin vertex a face-contract source target moves (the same rule 70 uses to split
    the head mesh, before smoothing grows it). Inside it the weight ramps from 0 at headRings vertex rings in
    from its edge to 1 over rampRings more; outside it is 0, so the neck seam, the body and every body joint
    stay exactly the base character's. Helper vertices take the weight of the nearest skin vertex (eye, teeth
    and tongue helpers follow the face); joint cubes are 0 except the eye and mouth joints."""
    sources = sorted({s for m in contract["morphs"] for s in m["sources"]})
    base = mix_coords(human)
    TargetService.bulk_load_targets(human, [{"target": s, "value": 0.0} for s in sources])
    kb = human.data.shape_keys.key_blocks
    n = len(human.data.vertices)
    ref = np.empty(n * 3, dtype=np.float64)
    kb[0].data.foreach_get("co", ref)
    co = np.empty(n * 3, dtype=np.float64)
    moved = np.zeros(n, dtype=bool)
    for name in sources:
        k = kb.get(name)
        if k is None:
            raise RuntimeError(f"bodyFrom: face source {name} did not load")
        k.data.foreach_get("co", co)
        moved |= np.linalg.norm((co - ref).reshape(-1, 3), axis=1) > 1e-5
    helper = group_masks(human, ["HelperGeometry"])
    joint = group_masks(human, ["JointCubes"])
    face_joint = group_masks(human, ["joint-l-eye", "joint-r-eye", "joint-mouth"])
    skin = ~(helper | joint)
    moved &= skin
    e = np.empty(len(human.data.edges) * 2, dtype=np.int64)
    human.data.edges.foreach_get("vertices", e)
    e = e.reshape(-1, 2)
    e = e[skin[e[:, 0]] & skin[e[:, 1]]]
    # Ring distance from the region's outside (multi-source BFS over skin edges).
    dist = np.full(n, -1, dtype=np.int64)
    dist[skin & ~moved] = 0
    frontier = dist == 0
    d = 0
    while frontier.any():
        d += 1
        nxt = np.zeros(n, dtype=bool)
        a, b = e[:, 0], e[:, 1]
        nxt[b[frontier[a]]] = True
        nxt[a[frontier[b]]] = True
        nxt &= dist < 0
        dist[nxt] = d
        frontier = nxt
    dist[dist < 0] = 10 ** 6
    head_rings = int(rule.get("headRings", 3))
    ramp = max(1, int(rule.get("rampRings", 5)))
    t = np.clip((dist - head_rings) / float(ramp), 0.0, 1.0)
    w = t * t * (3.0 - 2.0 * t)
    w[~skin] = 0.0
    from mathutils.kdtree import KDTree
    skin_idx = np.nonzero(skin)[0]
    kd = KDTree(len(skin_idx))
    for i, vi in enumerate(skin_idx):
        kd.insert(base[vi], i)
    kd.balance()
    for vi in np.nonzero(helper & ~joint)[0]:
        _, j, _ = kd.find(base[vi])
        w[vi] = w[skin_idx[j]]
    w[joint] = 0.0
    w[face_joint] = 1.0
    for k in list(kb)[1:]:
        human.shape_key_remove(k)
    band = skin & (dist >= 1) & (dist <= head_rings + 1)
    return base, w, band, {"headVerts": int(moved.sum()), "fullVerts": int((w > 0.999).sum()),
                           "rampVerts": int(((w > 0.0) & (w < 0.999)).sum()), "bandVerts": int(band.sum())}


def similarity_fit(src, dst):
    """Umeyama: scale s, rotation R, translation t minimising |s R src + t - dst|^2 (rows are points)."""
    ms, md = src.mean(0), dst.mean(0)
    a, b = src - ms, dst - md
    u, sig, vt = np.linalg.svd(b.T @ a / len(src))
    d = np.eye(3)
    if np.linalg.det(u) * np.linalg.det(vt) < 0:
        d[2, 2] = -1.0
    r = u @ d @ vt
    var = (a ** 2).sum() / len(src)
    scale = float(np.trace(np.diag(sig) @ d) / var) if var > 0 else 1.0
    return scale, r, md - scale * (r @ ms)


def add_body_restore_key(basemesh, base_co, w, band):
    """Shape key at 1.0 that gives final = (1 - w) * base + w * aligned variant.

    The variant's head sits where the variant's own body puts it (another height, posture and neck), so it
    is first moved onto the base by the similarity transform (scale, rotation, translation) that best maps
    the variant's head-region edge band onto the base's; only then does the face blend in."""
    cur = mix_coords(basemesh)
    if cur.shape != base_co.shape:
        raise RuntimeError(f"bodyFrom: vertex count {len(cur)} != base {len(base_co)}")
    scale, rot, trans = similarity_fit(cur[band], base_co[band])
    aligned = (scale * (rot @ cur.T)).T + trans
    band_err = float(np.linalg.norm(aligned[band] - base_co[band], axis=1).max())
    rot_deg = float(np.degrees(np.arccos(np.clip((np.trace(rot) - 1.0) / 2.0, -1.0, 1.0))))
    kb = basemesh.data.shape_keys.key_blocks
    n = len(basemesh.data.vertices)
    ref = np.empty(n * 3, dtype=np.float64)
    kb[0].data.foreach_get("co", ref)
    key = basemesh.shape_key_add(name="pool_body_restore", from_mix=False)
    final = (1.0 - w)[:, None] * base_co + w[:, None] * aligned
    delta = final - cur
    key.data.foreach_set("co", (ref + delta.ravel()).astype(np.float32))
    key.value = 1.0
    after = mix_coords(basemesh)
    body_err = float(np.abs(after - base_co)[w < 1e-9].max()) if (w < 1e-9).any() else 0.0
    head_move = float(np.linalg.norm(aligned - base_co, axis=1)[w > 0.999].max()) if (w > 0.999).any() else 0.0
    return {"bodyMaxErrM": body_err, "headMaxDiffM": round(head_move, 4), "align": {
        "scale": round(scale, 4), "rotDeg": round(rot_deg, 3), "shiftM": [round(float(x), 4) for x in (trans + (scale * (rot @ cur[band].mean(0))) - cur[band].mean(0))],
        "bandMaxErrM": round(band_err, 4)}}


def load_base_objects(base_id, names):
    """Append objects from work/characters/<base_id>.blend; returns {name: object} (not linked to the scene)."""
    path = os.path.join(WORK_DIR, f"{base_id}.blend")
    if not os.path.exists(path):
        raise RuntimeError(f"bodyFrom: {state.rel(path)} missing (build {base_id} first)")
    with bpy.data.libraries.load(path, link=False) as (src, dst):
        missing = [n for n in names if n not in src.objects]
        if missing:
            raise RuntimeError(f"bodyFrom: {base_id}.blend has no {missing}")
        dst.objects = list(names)
    return dict(zip(names, dst.objects))


def lod_body_from_base(base_id, n, basemesh, rig, name, skin_mat):
    """LOD body with the base character's decimated topology, moved by the variant's LOD0 offset
    (barycentric on the base LOD0 surface), so the head split and the seam match the base exactly."""
    objs = load_base_objects(base_id, [f"{base_id}_LOD0_body", f"{base_id}_LOD{n}_body"])
    b0, bn = objs[f"{base_id}_LOD0_body"], objs[f"{base_id}_LOD{n}_body"]
    for o in (b0, bn):
        bpy.context.collection.objects.link(o)
        o.parent = None
        o.matrix_world = basemesh.matrix_world.copy()
        if o.data.shape_keys:
            o.shape_key_clear()
    if len(b0.data.vertices) != len(basemesh.data.vertices):
        raise RuntimeError(f"bodyFrom: {b0.name} has {len(b0.data.vertices)} verts, variant LOD0 {len(basemesh.data.vertices)}")
    m0 = len(b0.data.vertices)
    base0 = np.empty(m0 * 3, dtype=np.float64)
    b0.data.vertices.foreach_get("co", base0)
    var0 = np.empty(m0 * 3, dtype=np.float64)
    kb = basemesh.data.shape_keys.key_blocks if basemesh.data.shape_keys else None
    (kb[0].data if kb else basemesh.data.vertices).foreach_get("co", var0)
    delta0 = (var0 - base0).reshape(-1, 3)
    idx, wts, _ = surface_map(b0, bn)
    moved = (delta0[idx] * wts[..., None]).sum(1)
    mn = len(bn.data.vertices)
    co = np.empty(mn * 3, dtype=np.float64)
    bn.data.vertices.foreach_get("co", co)
    bn.data.vertices.foreach_set("co", (co.reshape(-1, 3) + moved).astype(np.float32).ravel())
    bn.data.update()
    for m in list(bn.modifiers):
        bn.modifiers.remove(m)
    arm = bn.modifiers.new("Armature", "ARMATURE")
    arm.object = rig
    bn.parent = rig
    bn.data.materials.clear()
    bn.data.materials.append(skin_mat)
    bn.name = bn.data.name = name
    me0 = b0.data
    bpy.data.objects.remove(b0, do_unlink=True)
    bpy.data.meshes.remove(me0)
    for o in list(bpy.data.objects):
        if o.name.startswith(f"{base_id}_rig") and o.users_collection == ():
            bpy.data.objects.remove(o, do_unlink=True)
    return bn, float(np.linalg.norm(moved, axis=1).max())


def normalize_hips(to, rig, lod_objects):
    """Spec "normalizeHips" (child bodies): scale rig and meshes about the origin until the hips sit at the height of
    `to`'s hips. The adult clips then move this body without retargeting (their only translation track is Hips), and
    the loader shrinks the whole member by 1/k (pool head `scale`), back to the child's real size."""
    hip = load_base_objects(to, [f"{to}_rig"])[f"{to}_rig"]
    target = hip.data.bones["Hips"].head_local.z
    bpy.data.objects.remove(hip, do_unlink=True)
    objs = [o for group in lod_objects.values() for o in group]
    for o in [rig] + objs:
        if any(abs(v - (1.0 if i % 5 == 0 else 0.0)) > 1e-6 for i, v in enumerate(c for row in o.matrix_basis for c in row)):
            raise RuntimeError(f"normalizeHips: {o.name} has an object transform")
    k = target / rig.data.bones["Hips"].head_local.z
    m = Matrix.Scale(k, 4)
    rig.data.transform(m)
    for mesh in {o.data.name: o.data for o in objs}.values():
        mesh.transform(m, shape_keys=True)
        mesh.update()
    return {"to": to, "k": round(float(k), 5), "hipM": round(float(target), 4)}


def build(spec):
    cid = spec["id"]
    bpy.ops.preferences.addon_enable(module=MPFB_MODULE)
    from bl_ext.blender_org.mpfb.services.assetservice import AssetService
    from bl_ext.blender_org.mpfb.services.faceservice import FaceService
    from bl_ext.blender_org.mpfb.services.humanservice import HumanService
    from bl_ext.blender_org.mpfb.services.targetservice import TargetService

    clear_scene()
    body_from = spec.get("bodyFrom")
    pool_info = {}
    contract = None
    if spec.get("face", {}).get("contract"):
        contract = state.read_json(os.path.join(state.SPECS_DIR, spec["face"]["contract"]))
    if body_from:
        # ART-06 pool head: the base character's human first, for its shape and the head mask.
        if not contract:
            raise RuntimeError("bodyFrom needs a face contract (the head region is the morph region)")
        bspec = specs.read_character_spec(body_from["character"])
        bmacro = TargetService.get_default_macro_info_dict()
        for k, v in bspec["macros"].items():
            bmacro[k] = v
        bhuman = HumanService.create_human(macro_detail_dict=bmacro)
        if bspec.get("targets"):
            TargetService.bulk_load_targets(bhuman, [{"target": t, "value": v} for t, v in bspec["targets"].items()])
        base_co, head_w, head_band, pool_info["mask"] = head_weights(bhuman, contract, TargetService, body_from)
        clear_scene()
    macro = TargetService.get_default_macro_info_dict()
    for k, v in spec["macros"].items():
        macro[k] = v
    basemesh = HumanService.create_human(macro_detail_dict=macro)
    if spec.get("targets"):
        # Face and head modifiers (MPFB target names, e.g. "nose-scale-horiz-incr"), on top of the macros.
        TargetService.bulk_load_targets(basemesh, [{"target": t, "value": v} for t, v in spec["targets"].items()])
        missing = [t for t in spec["targets"] if t not in basemesh.data.shape_keys.key_blocks]
        if missing:
            raise RuntimeError(f"targets not found: {missing}")
    if body_from:
        pool_info["restore"] = add_body_restore_key(basemesh, base_co, head_w, head_band)
        state.log(f"  bodyFrom {body_from['character']}: head region {pool_info['mask']['headVerts']} verts "
                  f"(full {pool_info['mask']['fullVerts']}, ramp {pool_info['mask']['rampVerts']}); "
                  f"aligned by scale {pool_info['restore']['align']['scale']}, {pool_info['restore']['align']['rotDeg']} deg, "
                  f"shift {pool_info['restore']['align']['shiftM']} m (edge band error up to "
                  f"{pool_info['restore']['align']['bandMaxErrM'] * 1000:.1f} mm); face differs by up to "
                  f"{pool_info['restore']['headMaxDiffM'] * 1000:.1f} mm, body error {pool_info['restore']['bodyMaxErrM'] * 1e6:.2f} um")
    rig = HumanService.add_builtin_rig(basemesh, spec["rig"])
    if rig is None:
        raise RuntimeError(f"rig {spec['rig']} not found")

    skin_path = AssetService.find_asset_absolute_path(spec["skin"], "skins")
    if not skin_path:
        raise RuntimeError(f"skin {spec['skin']} not found")
    HumanService.set_character_skin(skin_path, basemesh, skin_type="GAMEENGINE", material_instances=False)
    skin_mat = basemesh.material_slots[0].material

    # Load every part used by any LOD once.
    used_parts = sorted({p for lod in spec["lods"] for p in lod.get("parts", {})})
    part_objs = {}
    for key in used_parts:
        pdef = spec["parts"][key]
        path = AssetService.find_asset_absolute_path(pdef["asset"], asset_subdir=pdef["type"])
        if not path:
            raise RuntimeError(f"part {key}: {pdef['asset']} not found")
        part_objs[key] = HumanService.add_mhclo_asset(path, basemesh, asset_type=pdef["type"], subdiv_levels=0,
                                                      material_type="MAKESKIN")
    # Proxies for proxy LODs.
    proxy_objs = {}
    for lod in spec["lods"]:
        if lod["body"].startswith("proxy:"):
            frag = lod["body"][6:]
            path = AssetService.find_asset_absolute_path(frag, asset_subdir="proxymeshes")
            if not path:
                raise RuntimeError(f"proxy {frag} not found")
            p = HumanService.add_mhclo_asset(path, basemesh, asset_type="Proxymeshes", subdiv_levels=0,
                                             material_type="NONE")
            p.data.materials.clear()
            p.data.materials.append(skin_mat)
            proxy_objs[lod["lod"]] = p

    # Bake modelling targets and remove helper geometry from the base mesh.
    TargetService.bake_targets(basemesh)

    # Face morphs: load sources on the baked mesh, interpolate to parts (needs helper geometry and
    # the MHCLO bindings, so before helper removal), then rebuild them as the contract's keys.
    if contract:
        if len(contract["morphs"]) > contract["maxMorphs"]:
            raise RuntimeError(f"contract has {len(contract['morphs'])} morphs > {contract['maxMorphs']}")
        sources = load_face_sources(basemesh, contract, FaceService, TargetService)
        made = build_contract_keys(basemesh, contract, require_all=True)
        state.log(f"  face: {len(sources)} MPFB source keys -> {len(made)} contract morphs on the base mesh")
        for obj in list(part_objs.values()) + list(proxy_objs.values()):
            got = build_contract_keys(obj, contract)
            if got:
                state.log(f"    {obj.name}: {len(got)} morphs")
    else:
        for obj in [basemesh] + list(part_objs.values()) + list(proxy_objs.values()):
            if obj.data.shape_keys:
                obj.shape_key_clear()
    removed = delete_vertex_groups_geometry(basemesh, ["HelperGeometry", "JointCubes"])
    for m in list(basemesh.modifiers):
        if m.type == "MASK" or m.type == "SUBSURF":
            basemesh.modifiers.remove(m)
    state.log(f"  base mesh: removed {removed} helper verts, {tris(basemesh)} tris remain")
    if contract:
        smoothed = smooth_key_falloff(basemesh, spec.get("face", {}).get("smoothFalloff", {}))
        if smoothed:
            state.log(f"    base mesh: smoothed falloff of {', '.join(smoothed)}")
        for name, changes in apply_part_morph_rules(part_objs, spec, basemesh).items():
            state.log(f"    {name}: part morph rules {' '.join(changes)}")
    zs = [v.co.z for v in basemesh.data.vertices]
    height_m = round((max(zs) - min(zs)) * basemesh.scale.z, 3)

    # One material per role (for example high- and low-poly eyes share "<id>_eyes").
    skin_mat.name = f"{cid}_skin"
    role_mat = {"skin": skin_mat}
    for key in sorted(part_objs):
        obj = part_objs[key]
        role = spec["parts"][key]["type"]
        for slot in obj.material_slots:
            if not slot.material:
                continue
            if role in role_mat:
                slot.material = role_mat[role]
            else:
                slot.material.name = f"{cid}_{role}"
                role_mat[role] = slot.material

    # Assemble LOD objects.
    lod_objects = {}
    for lod in spec["lods"]:
        n = lod["lod"]
        objs = []
        if lod["body"] == "base":
            ratio = lod.get("bodyRatio", 1.0)
            if ratio >= 0.999 and n == min(l["lod"] for l in spec["lods"]):
                body = basemesh
                body.name = body.data.name = f"{cid}_LOD{n}_body"
            elif body_from and n in body_from.get("lodBodies", []):
                body, moved = lod_body_from_base(body_from["character"], n, basemesh, rig, f"{cid}_LOD{n}_body", skin_mat)
                if lod.get("morphs"):
                    transfer_shape_keys(basemesh, body)
                pool_info.setdefault("lodBodies", {})[n] = {"verts": len(body.data.vertices), "maxMoveM": round(moved, 4)}
                state.log(f"  LOD{n} body: {body_from['character']} topology ({len(body.data.vertices)} verts), face moved up to {moved * 1000:.1f} mm")
            else:
                body = decimated_copy(basemesh, ratio, f"{cid}_LOD{n}_body", rig)
                if lod.get("morphs") and ratio < 0.999:
                    transfer_shape_keys(basemesh, body)
        else:
            body = proxy_objs[n]
            body.name = body.data.name = f"{cid}_LOD{n}_body"
        objs.append(body)
        for key, ratio in lod.get("parts", {}).items():
            role = spec["parts"][key]["type"]
            name = f"{cid}_LOD{n}_{role}"
            if ratio >= 0.999:
                objs.append(linked_copy(part_objs[key], name))
            else:
                obj = decimated_copy(part_objs[key], ratio, name, rig)
                if lod.get("morphs"):
                    transfer_shape_keys(part_objs[key], obj)
                objs.append(obj)
        if not lod.get("morphs"):
            for obj in objs:
                strip_shape_keys(obj)
        lod_objects[n] = objs

    # Remove the source part objects (only their copies are used).
    keep = {o for objs in lod_objects.values() for o in objs} | {rig}
    for obj in list(bpy.data.objects):
        if obj not in keep:
            bpy.data.objects.remove(obj, do_unlink=True)
    for block in (bpy.data.meshes, bpy.data.materials):
        for item in list(block):
            if item.users == 0:
                block.remove(item)

    # Bone names: strip the Mixamo prefix; keep vertex groups in sync.
    prefix = spec.get("stripBonePrefix") or ""
    rig.name = rig.data.name = f"{cid}_rig"
    if prefix:
        renames = {b.name: b.name[len(prefix):] for b in rig.data.bones if b.name.startswith(prefix)}
        for old, new in renames.items():
            rig.data.bones[old].name = new
        for objs in lod_objects.values():
            for obj in objs:
                for vg in obj.vertex_groups:
                    if vg.name in renames and renames[vg.name] not in obj.vertex_groups:
                        vg.name = renames[vg.name]
    bone_names = {b.name for b in rig.data.bones}

    normalized = None
    if spec.get("normalizeHips"):
        normalized = normalize_hips(spec["normalizeHips"]["to"], rig, lod_objects)
        state.log(f"  normalizeHips to {spec['normalizeHips']['to']}: scaled by {normalized['k']} (height {height_m} m real)")

    # Stats.
    lods = []
    for n, objs in sorted(lod_objects.items()):
        meshes = []
        for obj in objs:
            meshes.append({"name": obj.name, "tris": tris(obj), "verts": len(obj.data.vertices),
                           "unweightedVerts": unweighted_vertex_count(obj, bone_names),
                           "morphs": key_names(obj),
                           "materials": [s.material.name for s in obj.material_slots if s.material]})
        lods.append({"lod": n, "tris": sum(m["tris"] for m in meshes), "meshes": meshes,
                     "morphs": max([len(m["morphs"]) for m in meshes] + [0])})
    materials = sorted({m for lod in lods for mesh in lod["meshes"] for m in mesh["materials"]})
    info = {
        "id": cid,
        "rig": spec["rig"],
        "bones": len(rig.data.bones),
        "boneNames": sorted(bone_names),
        "heightM": height_m,
        "lods": lods,
        "materials": materials,
        "skinTextures": mhmat_textures(skin_path),
        "skinMhmat": skin_path,
    }
    bad = [m["name"] for lod in lods for m in lod["meshes"] if m["unweightedVerts"] > 0]
    if bad:
        state.log(f"  WARNING unweighted vertices in: {', '.join(bad)}")
    if contract:
        names = [m["name"] for m in contract["morphs"]]
        for lod, ldef in zip(lods, sorted(spec["lods"], key=lambda l: l["lod"])):
            body = lod["meshes"][0]
            if ldef.get("morphs") and body["morphs"] != names:
                raise RuntimeError(f"{body['name']}: morphs {body['morphs']} != contract")
            if not ldef.get("morphs") and lod["morphs"]:
                raise RuntimeError(f"LOD{lod['lod']} should have no morphs")
        info["morphContract"] = {"version": contract["version"], "names": names}
    if body_from:
        info["bodyFrom"] = {"character": body_from["character"], **pool_info}
    if normalized:
        info["normalizeHips"] = normalized
    return info


def main():
    args = state.script_args()
    cid = args.get("id") or "hero_m"
    spec = specs.read_character_spec(cid)
    os.makedirs(WORK_DIR, exist_ok=True)
    info = build(spec)

    blend = os.path.join(WORK_DIR, f"{cid}.blend")
    build_json = os.path.join(WORK_DIR, f"{cid}.build.json")
    bpy.ops.wm.save_as_mainfile(filepath=blend, compress=True)
    state.write_json(build_json, info)
    for lod in info["lods"]:
        state.log(f"  LOD{lod['lod']}: {lod['tris']} tris, {lod['morphs']} morphs "
                  f"({', '.join(m['name'].split('_LOD')[1] + (f'[{len(m['morphs'])}]' if m['morphs'] else '') for m in lod['meshes'])})")
    state.log(f"  bones {info['bones']}, materials {len(info['materials'])}, height {info['heightM']} m")

    step_key = os.environ.get("PIPELINE_STEP_KEY")
    step_hash = os.environ.get("PIPELINE_INPUTS_HASH")
    if step_key and step_hash:
        state.mark_done(step_key, step_hash,
                        outputs={state.rel(blend): state.describe_output(blend),
                                 state.rel(build_json): state.describe_output(build_json)},
                        info={"lodTris": [l["tris"] for l in info["lods"]], "bones": info["bones"]})
    state.log(f"{STEP}: {cid} OK")


try:
    main()
except Exception as exc:
    state.log(f"{STEP} FAILED: {exc}")
    raise
