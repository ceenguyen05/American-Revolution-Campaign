"""31_drill_anim.py: ART-09 first-person musket drill clips on the hero rig (Blender, headless).

  blender -b --factory-startup -noaudio --python-exit-code 1 --python assets-src/pipelines/31_drill_anim.py -- \
      [--only clip,clip] [--pose name,name] [--no-export] [--no-render]

Input:  specs/fp/drill.json (pose table, grips, clips; documented in the README "First-person arms and drill clips"),
        work/fp/guns.build.json + guns.blend (33), the hero rig + dressed meshes of one outfit (work/outfits/<id>/hero_m.blend)
Output: work/fp/drill.export.glb   rig nodes (64 bones + prop_gun, prop_rammer, prop_cock, prop_frizzen) and one animation
                                    per clip, no mesh (like loco_base); `clip@variant` entries only where a variant's
                                    gun geometry changes the motion (the muzzle-dependent load stages)
        work/fp/drill.blend, drill.report.json, work/fp/prev/*.png (check frames, composed by tools/check_fp.mjs)

Method: a clip is a list of keys (time, pose name or inline pose). A pose places the gun (anchor at a world point, or a
position, plus rotation), the ramrod (in the gun frame), the cock and the frizzen, and says where each hand goes
(wrist point, hand direction, palm normal, in the character, gun or ramrod frame, grip preset, elbow pole). Per frame the
keys are blended (smoothstep or another ease; hands are blended after being resolved to the character frame, so a hand
can change frame between keys), then two-bone arm IK + hand orientation + finger curl solve the arms from the rest pose.
The prop bones carry the gun, the ramrod (its stored frame -> its pose), and the cock and frizzen about their pivots.
"""
import copy
import json
import math
import os
import sys

sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import bpy  # noqa: E402
from mathutils import Matrix, Quaternion, Vector  # noqa: E402

from common import fpkit, state  # noqa: E402
from common.fpkit import ARM_BONES, EASES, PROP_BONES, Rig, finger_bones, gun_matrix  # noqa: E402

STEP = "31_drill_anim"
WORK = os.path.join(state.ASSETS_SRC, "work", "fp")
FPS = 30


# ---------- scene ----------

def load_scene(spec):
    bpy.ops.wm.open_mainfile(filepath=state.abspath(spec["base"]["blend"]))
    arm = bpy.data.objects[spec["base"]["armature"]]
    arm.name = "fp_rig"
    arm.animation_data_clear()
    for a in list(bpy.data.actions):
        bpy.data.actions.remove(a)
    fpkit.add_prop_bones(arm)
    for pb in arm.pose.bones:
        pb.rotation_mode = "QUATERNION"
        pb.location = (0, 0, 0)
        pb.rotation_quaternion = (1, 0, 0, 0)
        pb.scale = (1, 1, 1)
    return arm


def keep_preview_meshes(spec):
    """Show the dressed LOD0 only (body, garments, eyes, brows) for the check renders."""
    for o in bpy.data.objects:
        if o.type != "MESH":
            continue
        ok = "_LOD0_" in o.name and not o.name.endswith(("teeth", "tongue", "eyelashes"))
        o.hide_render = not ok
        o.hide_viewport = not ok


def add_head_masks():
    """FP renders: hide the vertices weighted to the head (the engine's FP body does the same, E-08a)."""
    masks = []
    for o in bpy.data.objects:
        if o.type == "MESH" and not o.hide_render and "Head" in o.vertex_groups:
            m = o.modifiers.new("fpmask", "MASK")
            m.vertex_group = "Head"
            m.invert_vertex_group = True
            m.show_render = False
            masks.append(m)
        elif o.type == "MESH" and not o.hide_render and (o.name.endswith(("eyes", "eyebrows"))):
            o.hide_render = True
    return masks


def load_gun_objects(variant):
    guns_blend = os.path.join(WORK, "guns.blend")
    names = []
    with bpy.data.libraries.load(guns_blend, link=False) as (src, dst):
        names = [n for n in src.objects if n.startswith(f"{variant}_LOD0_")]
        dst.objects = names
    objs = {}
    for o in dst.objects:
        if o is None:
            continue
        bpy.context.scene.collection.objects.link(o)
        objs[o.name.split("_LOD0_")[1]] = o
    return objs


# ---------- pose resolution ----------

def merge(base, over):
    out = copy.deepcopy(base)
    for k, v in over.items():
        if isinstance(v, dict) and isinstance(out.get(k), dict):
            out[k] = merge(out[k], v)
        else:
            out[k] = copy.deepcopy(v)
    return out


def flat_pose(spec, name_or_pose, seen=()):
    """Resolve `from` inheritance into one plain pose dict."""
    pose = spec["poses"][name_or_pose] if isinstance(name_or_pose, str) else name_or_pose
    if "from" in pose:
        base = flat_pose(spec, pose["from"], seen + (pose["from"],))
        pose = merge(base, {k: v for k, v in pose.items() if k != "from"})
    return pose


class GunInfo:
    def __init__(self, vid, build):
        v = build["variants"][vid]
        self.id = vid
        self.anchors = {k: Vector(p) for k, p in v["anchorsBlender"].items()}
        self.y_muzzle = v["yMuzzle"]
        self.rod_axis_z = v["rod"]["axisZ"]
        self.rod_y0 = v["rod"]["y0"]
        self.rod_len = v["rod"]["length"]
        self.cock_pivot = Vector(build["lock"]["cockPivotBlender"])
        self.frizzen_pivot = Vector(build["lock"]["frizzenPivotBlender"])
        self.cock_half = build["lock"]["cockHalfDeg"]
        self.cock_full = build["lock"]["cockFullDeg"]
        self.frizzen_open = build["lock"]["frizzenOpenDeg"]
        self.bayonet = v["bayonet"]


def euler_matrix(rot):
    rx, ry, rz = (math.radians(a) for a in rot)
    return Matrix.Rotation(rz, 4, "Z") @ Matrix.Rotation(ry, 4, "Y") @ Matrix.Rotation(rx, 4, "X")


def resolve_gun(p, gi):
    """-> (pos Vector, rot [pitch, yaw, roll])."""
    rot = p.get("rot", [0, 0, 0])
    if "pos" in p:
        return Vector(p["pos"]), rot
    a = p["anchor"]
    R = gun_matrix((0, 0, 0), rot).to_3x3()
    local = gi.anchors[a["name"]] + Vector(a.get("off", [0, 0, 0]))
    return Vector(a["at"]) - R @ local, rot


def rammer_local(p, gi):
    """Rammer frame pose in the gun frame (origin: the head tip); stored pose when absent."""
    stored = Matrix.Translation(Vector((0, gi.rod_y0, gi.rod_axis_z)))
    if p is None or p.get("stored"):
        return stored
    if "slide" in p:
        return Matrix.Translation(Vector((0, gi.rod_y0 - p["slide"], gi.rod_axis_z)))
    pos = Vector(p.get("pos", (0, gi.rod_y0, gi.rod_axis_z)))
    if "at" in p:
        pos = gi.anchors[p["at"]["anchor"]] + Vector(p["at"].get("add", [0, 0, 0]))
    return Matrix.Translation(pos) @ euler_matrix(p.get("rot", [0, 0, 0]))


class Pose:
    """A fully resolved pose at one instant (the blend of two keys is another Pose)."""

    def __init__(self):
        self.gun_pos = Vector()
        self.gun_quat = Quaternion()
        self.rod = Matrix.Identity(4)           # rammer frame in the gun frame
        self.cock = 0.0
        self.frizzen = 0.0
        self.hands = {"L": None, "R": None}      # raw specs (resolved with the frames at solve time)


def expand_hand(spec, h):
    """A hand is a name from spec['hands'], or {use: name, ...overrides}, or a full spec."""
    if h is None:
        return None
    if isinstance(h, str):
        return expand_hand(spec, spec["hands"][h])
    if "use" in h:
        return merge(expand_hand(spec, spec["hands"][h["use"]]), {k: v for k, v in h.items() if k != "use"})
    return h


def pose_from_spec(p, gi, spec=None):
    out = Pose()
    out.gun_pos, rot = resolve_gun(p["gun"], gi)
    out.gun_quat = gun_matrix((0, 0, 0), rot).to_quaternion()
    out.rod = rammer_local(p.get("rammer"), gi)
    out.cock = float(p.get("cock", 0.0))
    out.frizzen = float(p.get("frizzen", 0.0))
    out.hands = {"L": expand_hand(spec, p.get("L")), "R": expand_hand(spec, p.get("R"))}
    return out


def blend_matrix(a, b, u):
    qa, qb = a.to_quaternion(), b.to_quaternion()
    q = qa.slerp(qb, u)
    t = a.to_translation().lerp(b.to_translation(), u)
    return Matrix.Translation(t) @ q.to_matrix().to_4x4()


def gun_frame(pose):
    return Matrix.Translation(pose.gun_pos) @ pose.gun_quat.to_matrix().to_4x4()


def resolve_hand(h, gi, spec, gun_M, rod_M, rig):
    """Hand spec -> (W, d, n, pole, grip) in the character frame."""
    if h is None:
        return None
    frame = h.get("frame", "char")
    F = {"char": Matrix.Identity(4), "gun": gun_M, "rammer": gun_M @ rod_M}[frame]
    if "anchor" in h:
        p = gi.anchors[h["anchor"]] + Vector(h.get("off", [0, 0, 0]))
    elif "landmark" in h:
        p = Vector(spec["landmarks"][h["landmark"]]) + Vector(h.get("off", [0, 0, 0]))
    else:
        p = Vector(h["p"])
    R = F.to_3x3()
    W = F @ p
    d = (R @ Vector(h["d"])).normalized()
    n = (R @ Vector(h["n"])).normalized()
    grip = spec["grips"][h.get("grip", "relaxed")] if isinstance(h.get("grip", "relaxed"), str) else h["grip"]
    return {"W": W, "d": d, "n": n, "pole": Vector(h.get("pole", spec["defaultPole"][h["side"]])).normalized(),
            "curl": grip}


def blend_hand(a, b, u):
    if a is None or b is None:
        return a if u < 0.5 else b
    d = a["d"].lerp(b["d"], u)
    n = a["n"].lerp(b["n"], u)
    ca, cb = a["curl"], b["curl"]
    fingers = {}
    for k in set(ca["fingers"]) | set(cb["fingers"]):
        fa = ca["fingers"].get(k, ca["fingers"]["default"])
        fb = cb["fingers"].get(k, cb["fingers"]["default"])
        fingers[k] = [x + (y - x) * u for x, y in zip(fa, fb)]
    th = [x + (y - x) * u for x, y in zip(ca["thumb"], cb["thumb"])]
    return {"W": a["W"].lerp(b["W"], u), "d": d.normalized(), "n": n.normalized(), "pole": a["pole"].lerp(b["pole"], u).normalized(),
            "curl": {"fingers": fingers, "thumb": th}}


def pose_key(spec, clip, key, base_poses):
    p = flat_pose(spec, key["pose"]) if "pose" in key else {}
    if key.get("set"):
        p = merge(p, key["set"])
    return p


def sample_clip(spec, clip, gi, rig, t_s):
    """Blend the clip's keys at time t_s; returns the interpolated frames and resolved hands."""
    keys = clip["keys"]
    # find segment
    i = 0
    while i + 1 < len(keys) and keys[i + 1]["t"] <= t_s + 1e-9:
        i += 1
    ka = keys[i]
    kb = keys[min(i + 1, len(keys) - 1)]
    span = max(1e-6, kb["t"] - ka["t"])
    u = 0.0 if kb is ka else (t_s - ka["t"]) / span
    ease = EASES[kb.get("ease", ka.get("easeOut", "smooth"))]
    e = ease(u)
    pa = clip["_poses"][i]
    pb = clip["_poses"][min(i + 1, len(keys) - 1)]
    out = Pose()
    out.gun_pos = pa.gun_pos.lerp(pb.gun_pos, e)
    out.gun_quat = pa.gun_quat.slerp(pb.gun_quat, e)
    out.rod = blend_matrix(pa.rod, pb.rod, e)
    out.cock = pa.cock + (pb.cock - pa.cock) * e
    out.frizzen = pa.frizzen + (pb.frizzen - pa.frizzen) * e
    sway = clip.get("sway")
    if sway:
        cyc = max(1, round(sway.get("hz", 0.25) * clip["duration"]))
        ph = 2 * math.pi * cyc * t_s / clip["duration"]
        s1, s2 = math.sin(ph), math.sin(ph * 2 + 0.7)
        amp = sway.get("pos", [0.002, 0.0, 0.003])
        out.gun_pos = out.gun_pos + Vector((amp[0] * s1, amp[1] * s2, amp[2] * s2))
        rr = sway.get("rotDeg", [0.0, 0.0, 0.0])
        out.gun_quat = out.gun_quat @ Quaternion((0, 0, 1), math.radians(rr[1]) * s1) @ Quaternion((1, 0, 0), math.radians(rr[0]) * s2)
    gM = gun_frame(out)
    hands = {}
    for side in ("L", "R"):
        res = []
        for pp, kk in ((pa, ka), (pb, kb)):
            gM_k = gM   # frames at the instant (see module doc: hands are blended after resolving)
            h = pp.hands[side]
            if h is not None:
                h = dict(h, side=side)
            res.append(resolve_hand(h, gi, spec, gM_k, out.rod, rig))
        hands[side] = blend_hand(res[0], res[1], e)
    return out, hands


# ---------- solving a frame ----------

def solve_frame(rig, gi, pose, hands, spec, arm):
    fr = {"basis": rig.identity_basis()}
    rig.refresh(fr)
    for side in ("L", "R"):
        h = hands[side]
        if h is None:
            continue
        rig.solve_arm(fr, side, h["W"], h["d"], h["n"], h["pole"], reach_shrug=spec.get("shrug", 0.12))
        rig.curl(fr, side, h["curl"]["fingers"], h["curl"]["thumb"])
    # props
    gM = gun_frame(pose)
    rig.set_posed(fr, "prop_gun", gM)
    rig.refresh(fr)
    gi_ = gi
    S = Matrix.Translation(Vector((0, gi_.rod_y0, gi_.rod_axis_z)))
    B_rod = pose.rod @ S.inverted()
    rig.set_posed(fr, "prop_rammer", gM @ B_rod)
    c = pose.cock
    # cock: 0 down, 0.5 half, 1 full (blend of the two angles)
    if c <= 0.5:
        deg = gi_.cock_half * (c / 0.5)
    else:
        deg = gi_.cock_half + (gi_.cock_full - gi_.cock_half) * ((c - 0.5) / 0.5)
    Rc = Quaternion((1, 0, 0), math.radians(deg)).to_matrix().to_4x4()
    P = gi_.cock_pivot
    rig.set_posed(fr, "prop_cock", gM @ (Matrix.Translation(P) @ Rc @ Matrix.Translation(-P)))
    Rf = Quaternion((1, 0, 0), math.radians(gi_.frizzen_open * pose.frizzen)).to_matrix().to_4x4()
    Q = gi_.frizzen_pivot
    rig.set_posed(fr, "prop_frizzen", gM @ (Matrix.Translation(Q) @ Rf @ Matrix.Translation(-Q)))
    rig.refresh(fr)
    return fr


def clip_frames(spec, clip, gi, rig, arm):
    n = int(round(clip["duration"] * FPS))
    out = []
    for i in range(n + 1):
        pose, hands = sample_clip(spec, clip, gi, rig, i / FPS)
        out.append(solve_frame(rig, gi, pose, hands, spec, arm))
    return out


# ---------- actions ----------

def animated_bones():
    names = []
    for s in ("L", "R"):
        names += ARM_BONES[s] + finger_bones(s)
    return names + PROP_BONES


def write_action(arm, name, frames, bone_names):
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    if arm.animation_data is None:
        arm.animation_data_create()
    arm.animation_data.action = act
    if hasattr(arm.animation_data, "action_slot") and arm.animation_data.action_slot is None:
        slot = act.slots.new(id_type="OBJECT", name=arm.name)
        arm.animation_data.action_slot = slot
    n = len(frames)
    for bn in bone_names:
        quats, prev = [], None
        for fr in frames:
            q = fr["basis"][bn].to_quaternion().normalized()
            if prev is not None and prev.dot(q) < 0:
                q.negate()
            quats.append(q)
            prev = q
        locs = [fr["basis"][bn].to_translation() for fr in frames]
        for path, comps, getter in ((f'pose.bones["{bn}"].rotation_quaternion', 4, lambda i, k: quats[i][k]),
                                    (f'pose.bones["{bn}"].location', 3, lambda i, k: locs[i][k])):
            for k in range(comps):
                fc = act.fcurve_ensure_for_datablock(arm, path, index=k, group_name=bn)
                fc.keyframe_points.add(n)
                co = []
                for i in range(n):
                    co += [float(i), float(getter(i, k))]
                fc.keyframe_points.foreach_set("co", co)
                fc.keyframe_points.foreach_set("interpolation", [bpy.types.Keyframe.bl_rna.properties["interpolation"].enum_items["LINEAR"].value] * n)
                fc.update()
    arm.animation_data.action = None
    track = arm.animation_data.nla_tracks.new()
    track.name = name
    strip = track.strips.new(name, 0, act)
    strip.name = name
    return act


def frames_differ(fa, fb, bones, tol_m=0.0007, tol_deg=0.15):
    for a, b in zip(fa, fb):
        for bn in bones:
            Ma, Mb = a["basis"][bn], b["basis"][bn]
            if (Ma.to_translation() - Mb.to_translation()).length > tol_m:
                return True
            qa, qb = Ma.to_quaternion(), Mb.to_quaternion()
            if math.degrees(abs(qa.rotation_difference(qb).angle)) > tol_deg:
                return True
    return False


# ---------- preview ----------

def setup_preview(spec):
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_WORKBENCH"
    sh = sc.display.shading
    sh.light = "STUDIO"
    sh.color_type = "MATERIAL"
    sh.show_cavity = True
    sc.render.film_transparent = False
    sc.world = bpy.data.worlds.new("w")
    sc.world.color = (0.5, 0.52, 0.56)
    for m in bpy.data.materials:
        m.use_backface_culling = True
    cams = {}
    cam_d = bpy.data.cameras.new("fpcam")
    cam_d.sensor_fit = "VERTICAL"
    cam_d.angle = math.radians(spec["preview"]["fovDeg"])
    cam_d.clip_start = 0.1
    cam = bpy.data.objects.new("fpcam", cam_d)
    sc.collection.objects.link(cam)
    cam.location = Vector(spec["eyeRef"])
    cam.rotation_euler = (math.radians(90), 0, math.radians(180))   # looks along -Y
    cams["fp"] = cam
    for name, c in spec["preview"]["cams"].items():
        d_ = bpy.data.cameras.new(name)
        d_.lens = c.get("lens", 45)
        o = bpy.data.objects.new(name, d_)
        sc.collection.objects.link(o)
        o.location = Vector(c["loc"])
        o.rotation_euler = (Vector(c["look"]) - o.location).to_track_quat("-Z", "Y").to_euler()
        cams[name] = o
    return cams


def pose_scene(arm, gun_objs, fr):
    for pb in arm.pose.bones:
        pb.rotation_mode = "QUATERNION"
        B = fr["basis"].get(pb.name)
        if B is not None:
            pb.matrix_basis = B
    bpy.context.view_layer.update()
    for part, bone in (("body", "prop_gun"), ("bayonet", "prop_gun"), ("rammer", "prop_rammer"), ("cock", "prop_cock"), ("frizzen", "prop_frizzen")):
        o = gun_objs.get(part)
        if o is not None:
            o.matrix_world = arm.matrix_world @ fr["posed"][bone]


def render_frames(spec, arm, gun_objs, cams, clipname, frames, picks, which, size=(480, 270)):
    sc = bpy.context.scene
    outdir = os.path.join(WORK, "prev")
    os.makedirs(outdir, exist_ok=True)
    masks = [m for o in bpy.data.objects if o.type == "MESH" for m in o.modifiers if m.name == "fpmask"]
    eyes = [o for o in bpy.data.objects if o.type == "MESH" and o.name.endswith(("eyes", "eyebrows")) and "_LOD0_" in o.name]
    for k, idx in enumerate(picks):
        pose_scene(arm, gun_objs, frames[idx])
        for tag in which:
            cam = cams[tag]
            for m in masks:
                m.show_render = tag == "fp"
            for o in eyes:
                o.hide_render = tag == "fp"
            sc.camera = cam
            big = tag not in ("fp", "side")
            sc.render.resolution_x, sc.render.resolution_y = (size[0] * (2 if big else 1), size[1] * (2 if big else 1))
            sc.render.filepath = os.path.join(outdir, f"{clipname}__{k:02d}_{tag}.png")
            bpy.ops.render.render(write_still=True)


def main():
    args = state.script_args()
    spec = state.read_json(os.path.join(state.SPECS_DIR, "fp", "drill.json"))
    build = state.read_json(os.path.join(WORK, "guns.build.json"))
    os.makedirs(WORK, exist_ok=True)
    arm = load_scene(spec)
    rig = Rig(arm)
    rig_variant = spec["variant"]
    variants = [rig_variant] + [v for v in spec["otherVariants"] if v != rig_variant]
    only = args.get("only")
    only = only.split(",") if isinstance(only, str) else None
    pose_only = args.get("pose")
    render = "no-render" not in args
    base_info = GunInfo(rig_variant, build)
    gun_objs = load_gun_objects(rig_variant) if render else {}
    cams = setup_preview(spec) if render else None
    if render:
        keep_preview_meshes(spec)
        add_head_masks()

    clips = {k: v for k, v in spec["clips"].items() if not only or k in only}
    report = {"version": spec["version"], "fps": FPS, "variant": rig_variant, "clips": {}, "variantClips": {}}
    results = {}
    exported = []
    for vid in variants:
        gi = base_info if vid == rig_variant else GunInfo(vid, build)
        for cname, c in clips.items():
            if vid != rig_variant and not c.get("muzzle"):
                continue
            clip = copy.deepcopy(c)
            clip["_poses"] = [pose_pose for pose_pose in (pose_from_spec(pose_key(spec, clip, k, None), gi, spec) for k in clip["keys"])]
            frames = clip_frames(spec, clip, gi, rig, arm)
            if vid == rig_variant:
                results[cname] = frames
                report["clips"][cname] = {"duration": clip["duration"], "frames": len(frames), "loop": bool(clip.get("loop"))}
            else:
                if frames_differ(frames, results[cname], animated_bones()):
                    results[f"{cname}@{vid}"] = frames
                    report["variantClips"].setdefault(cname, []).append(vid)
            state.log(f"  {cname}{'' if vid == rig_variant else '@' + vid}: {len(frames)} frames")
    if pose_only:
        pass
    if render:
        for cname, c in clips.items():
            frames = results[cname]
            n = len(frames)
            picks = sorted({0, n // 4, n // 2, (3 * n) // 4, n - 1})
            if "previewTimes" in c:
                picks = [min(n - 1, int(round(t * FPS))) for t in c["previewTimes"]]
            which = ["fp"] + [w for w in str(args.get("cams", "side")).split(",") if w]
            render_frames(spec, arm, gun_objs, cams, cname, frames, picks, which)
    if "no-export" in args:
        state.log(f"{STEP} done (no export)")
        return
    # actions + export
    for pb in arm.pose.bones:
        pb.location = (0, 0, 0)
        pb.rotation_quaternion = (1, 0, 0, 0)
    bones = animated_bones()
    for name, frames in results.items():
        write_action(arm, name, frames, bones)
        exported.append(name)
    bpy.context.scene.render.fps = FPS
    bpy.context.scene.frame_start = 0
    bpy.context.scene.frame_end = max(len(f) for f in results.values()) - 1
    arm.animation_data.action = None
    for o in bpy.context.scene.objects:
        o.select_set(o == arm)
    bpy.context.view_layer.objects.active = arm
    glb = os.path.join(WORK, "drill.export.glb")
    bpy.ops.export_scene.gltf(
        filepath=glb, export_format="GLB", use_selection=True, export_yup=True, export_animations=True,
        export_animation_mode="NLA_TRACKS", export_force_sampling=True, export_frame_step=1,
        export_optimize_animation_size=True, export_anim_slide_to_zero=True, export_reset_pose_bones=True,
        export_skins=False, export_morph=False, export_materials="NONE", export_cameras=False, export_lights=False, export_extras=False)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(WORK, "drill.blend"), copy=True, compress=True)
    report["exported"] = exported
    state.write_json(os.path.join(WORK, "drill.report.json"), report)
    state.log(f"{STEP} OK ({len(exported)} animations, {os.path.getsize(glb) / 1024:.0f} KB)")


try:
    main()
except Exception as exc:
    state.log(f"{STEP} FAILED: {exc}")
    raise
