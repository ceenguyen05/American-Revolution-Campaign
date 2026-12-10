"""tools/underarm_metrics.py: underarm and edge numbers for a fitted outfit (ART-05h review tool).

Runs headless on 21_fit_outfit's review scene (or a kept copy of an older one):
  blender -b --factory-startup -noaudio --python-exit-code 1 \
      --python assets-src/pipelines/tools/underarm_metrics.py -- --id male-civilian-farmer [--blend <path>] [--out <json>]

Per pose (bind, loco_idle, walk 25 / 75 %, crouch idle, crouch forward), per side, on the LOD0 shirt faces near
the armpit (rest-pose centroid within 11 cm of the point below the shoulder joint, a quarter of the way to the
chest, 7 cm down: the same point the armpit.png sheet looks at):
- stretch: largest singular value of the pattern-to-3D map per triangle (UVs are pattern cm / fabric tile,
  so 1.0 = cloth at its cut size, 2.0 = pulled to twice its length); p95, max, faces over 1.5 and over 2.0;
- longest edge (cm) in the region (the grid is 2 cm, so long edges are stretched faces);
- skin through cloth: remaining body vertices within 15 cm of the armpit point whose inward ray meets the
  shirt within 3 cm while the outward ray misses it (the body stands outside the sleeve).
Writes JSON (default work/outfits/<id>/<character>.underarm.json) and prints a summary. Read only: nothing is
marked done; the numbers go in the worker log and the README.
"""

import json
import os
import sys

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from common import state  # noqa: E402

import bpy  # noqa: E402
import numpy as np  # noqa: E402
from mathutils import Vector  # noqa: E402
from mathutils.bvhtree import BVHTree  # noqa: E402

POSES = [("bind", None, 0.5), ("idle", "loco_idle", 0.5), ("walk 25%", "loco_walk_fwd", 0.25), ("walk 75%", "loco_walk_fwd", 0.75),
         ("crouch", "loco_crouch_idle", 0.5), ("crouch fwd", "loco_crouch_fwd", 0.5)]
REGION_M = 0.11
SKIN_REGION_M = 0.15


def evaluated(obj):
    dg = bpy.context.evaluated_depsgraph_get()
    ev = obj.evaluated_get(dg)
    me = ev.to_mesh()
    mw = np.array(obj.matrix_world)
    n = len(me.vertices)
    co = np.empty(n * 3)
    me.vertices.foreach_get("co", co)
    co = co.reshape(-1, 3) @ mw[:3, :3].T + mw[:3, 3]
    nr = np.empty(n * 3)
    me.vertices.foreach_get("normal", nr)
    nr = nr.reshape(-1, 3) @ mw[:3, :3].T
    nr /= np.maximum(np.linalg.norm(nr, axis=1, keepdims=True), 1e-9)
    me.calc_loop_triangles()
    tris = np.array([t.vertices[:] for t in me.loop_triangles], dtype=np.int64)
    uv = None
    if me.uv_layers:
        loops = np.array([t.loops[:] for t in me.loop_triangles], dtype=np.int64)
        luv = np.empty(len(me.loops) * 2)
        me.uv_layers.active.data.foreach_get("uv", luv)
        uv = luv.reshape(-1, 2)[loops]  # (tris, 3, 2)
    polys = [tuple(p.vertices) for p in me.polygons]
    ev.to_mesh_clear()
    return co, nr, tris, uv, polys


def stretch(co, tris, uv, tile_m):
    """Largest singular value of the map pattern (m) -> 3D (m) per triangle."""
    p = co[tris]
    e1, e2 = p[:, 1] - p[:, 0], p[:, 2] - p[:, 0]
    q = uv * tile_m
    d1, d2 = q[:, 1] - q[:, 0], q[:, 2] - q[:, 0]
    det = d1[:, 0] * d2[:, 1] - d2[:, 0] * d1[:, 1]
    ok = np.abs(det) > 1e-10
    det = np.where(ok, det, 1.0)
    # J = [e1 e2] @ inv([d1 d2]) (3x2)
    inv = np.stack([np.stack([d2[:, 1], -d2[:, 0]], -1), np.stack([-d1[:, 1], d1[:, 0]], -1)], 1) / det[:, None, None]  # rows: [i00 i01],[i10 i11]
    E = np.stack([e1, e2], -1)  # (n, 3, 2)
    J = E @ inv
    s = np.linalg.svd(J, compute_uv=False)[:, 0]
    return np.where(ok, s, np.nan)


def set_pose(rig, action, t):
    scene = bpy.context.scene
    # The clips key rotation_quaternion; the character rig's pose bones default to Euler XYZ and would ignore them.
    for pb in rig.pose.bones:
        pb.rotation_mode = "QUATERNION"
    if rig.animation_data is None:
        rig.animation_data_create()
    if action is None:
        rig.animation_data.action = None
        for pb in rig.pose.bones:
            pb.matrix_basis.identity()
        scene.frame_set(1)
    else:
        rig.animation_data.action = action
        if hasattr(rig.animation_data, "action_slot") and rig.animation_data.action_slot is None and action.slots:
            rig.animation_data.action_slot = action.slots[0]
        f0, f1 = action.frame_range
        scene.frame_set(int(round(f0 + (f1 - f0) * t)))
    bpy.context.view_layer.update()


def main():
    args = state.script_args()
    oid = args.get("id") or "male-civilian-farmer"
    outfit = state.read_json(os.path.join(state.SPECS_DIR, "outfits", f"{oid}.json"))
    cid = outfit["character"]
    blend = args.get("blend") or os.path.join(state.ASSETS_SRC, "work", "outfits", oid, f"{cid}.blend")
    out = args.get("out") or os.path.join(state.ASSETS_SRC, "work", "outfits", oid, f"{cid}.underarm.json")
    fabrics = state.read_json(os.path.join(state.SPECS_DIR, "fabrics.json"))["fabrics"]
    part_fabric = {}
    for g in outfit["garments"]:
        gs = state.read_json(os.path.join(state.SPECS_DIR, "garments", f"{g['id']}.json"))
        part_fabric[g["part"]] = float(fabrics[gs["fabric"]]["tileCm"]) / 100.0
    bpy.ops.wm.open_mainfile(filepath=blend)
    rig = bpy.data.objects[f"{cid}_rig"]
    shirt = bpy.data.objects[f"{oid}_LOD0_shirt"]
    body = bpy.data.objects[f"{cid}_LOD0_body"]
    with bpy.data.libraries.load(os.path.join(state.ASSETS_SRC, "work", "anim", "loco_base.blend"), link=False) as (src, dst):
        dst.actions = [a for a in src.actions if a in {p[1] for p in POSES if p[1]}]
    acts = {a.name: a for a in dst.actions}

    set_pose(rig, None, 0)
    bones = {b.name: np.array(rig.matrix_world @ b.head_local) for b in rig.data.bones}
    pits = {}
    for side, bn in (("L", "LeftArm"), ("R", "RightArm")):
        pits[side] = bones[bn] * 0.75 + bones["Spine2"] * 0.25 + np.array([0.0, 0.0, -0.07])
    co0, _, tris, uv, _ = evaluated(shirt)
    cen0 = co0[tris].mean(1)
    region = {s: np.linalg.norm(cen0 - p, axis=1) < REGION_M for s, p in pits.items()}
    bco0 = evaluated(body)[0]
    skin_region = {s: np.where(np.linalg.norm(bco0 - p, axis=1) < SKIN_REGION_M)[0] for s, p in pits.items()}
    tile = part_fabric["shirt"]

    rows = []
    for label, clip, t in POSES:
        if clip and clip not in acts:
            rows.append({"pose": label, "error": f"{clip} missing"})
            continue
        set_pose(rig, acts.get(clip) if clip else None, t)
        co, _, tris_p, _, polys = evaluated(shirt)
        bco, bnr, _, _, _ = evaluated(body)
        s = stretch(co, tris_p, uv, tile)
        tree = BVHTree.FromPolygons([tuple(x) for x in co], polys)
        row = {"pose": label}
        for side in ("L", "R"):
            m = region[side]
            sv = s[m]
            sv = sv[~np.isnan(sv)]
            p = co[tris_p[m]]
            edges = np.concatenate([np.linalg.norm(p[:, 1] - p[:, 0], axis=1), np.linalg.norm(p[:, 2] - p[:, 1], axis=1),
                                    np.linalg.norm(p[:, 0] - p[:, 2], axis=1)])
            poke = 0
            for i in skin_region[side]:
                o = Vector(bco[i] + bnr[i] * 0.0005)
                n = Vector(bnr[i])
                if tree.ray_cast(o, n, 0.03)[0] is None and tree.ray_cast(o, -n, 0.03)[0] is not None:
                    poke += 1
            row[side] = {"faces": int(m.sum()), "stretchP95": round(float(np.percentile(sv, 95)), 3) if len(sv) else None,
                         "stretchMax": round(float(sv.max()), 3) if len(sv) else None,
                         "over1_5": int((sv > 1.5).sum()), "over2": int((sv > 2.0).sum()),
                         "longestEdgeCm": round(float(edges.max()) * 100, 2) if len(edges) else None,
                         "skinThrough": poke, "skinVerts": int(len(skin_region[side]))}
        rows.append(row)
        print("UNDERARM", label, json.dumps({k: v for k, v in row.items() if k != "pose"}))
    set_pose(rig, None, 0)
    tot = {"over1_5": sum(r[s]["over1_5"] for r in rows if "error" not in r for s in "LR"),
           "over2": sum(r[s]["over2"] for r in rows if "error" not in r for s in "LR"),
           "skinThrough": sum(r[s]["skinThrough"] for r in rows if "error" not in r for s in "LR"),
           "stretchMax": max(r[s]["stretchMax"] or 0 for r in rows if "error" not in r for s in "LR")}
    state.write_json(out, {"outfit": oid, "blend": state.rel(blend), "regionM": REGION_M, "poses": rows, "totals": tot})
    print("UNDERARM totals", json.dumps(tot))


main()
