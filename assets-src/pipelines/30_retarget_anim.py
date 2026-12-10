"""30_retarget_anim.py: retarget source clips onto the hero rig and bake them (one animation set).

Runs headless:
  blender -b --factory-startup -noaudio --python-exit-code 1 \
      --python assets-src/pipelines/30_retarget_anim.py -- --id loco_base

Input:  specs/anim/<id>.json (set: target rig, source zip member, bone map, clip list)
        specs/anim/rigs/<rig>.json (bone map), specs/anim-contract.json (names, loop flags)
        assets-src/raw/<source zip> (extracted to assets-src/work/anim/src/ when missing or changed)
        assets-src/work/characters/<target>.export.blend (the hero rig as exported)
Output: assets-src/work/anim/<id>.export.glb  (rig nodes + one animation per clip, no meshes)
        assets-src/work/anim/<id>.blend       (baked actions on NLA tracks, for inspection)
        assets-src/work/anim/<id>.retarget.json (root speed, loop seam, foot-slide metrics per clip)

Method (no constraints, no bake operator; everything is computed with mathutils):
  1. Reference pose. The target rig is posed, parent first, to look like the source rest pose:
     mode "rest" bones (trunk, clavicles) keep their rest orientation; mode "aim" bones rotate so
     head->aim matches the source direction, then twist so the side vector (palm plane, left-right)
     matches. offset[b] = R_src_rest[b]^-1 * R_tgt_ref[b] (armature space).
  2. Per frame: R_tgt[b] = R_src[b] * offset[b], with source rotations taken relative to the
     source root bone (root motion removed). Hips position = target rest hips + legScale *
     (source pelvis offset from its rest), legScale = target / source leg length (hip-knee-ankle).
  3. Root motion: the source root bone's travel over the clip / duration * legScale = rootSpeedMps
     (in-place loops; the engine scales playback rate by ground speed / rootSpeedMps).
  4. Metrics: loop seam (max bone angle between first and last frame) and foot slide: a foot
     landmark (ankle, ball) is planted while within plantHeightM of its lowest point; drift is its
     horizontal travel during a plant, with root motion added back. Measured on the source too.
"""

import math
import os
import sys
import zipfile

sys.dont_write_bytecode = True
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from common import cmu_amc, state  # noqa: E402

import bpy  # noqa: E402
from mathutils import Matrix, Quaternion, Vector  # noqa: E402

STEP = "30_retarget_anim"
WORK_DIR = os.path.join(state.ASSETS_SRC, "work", "anim")


# ---------- source extraction ----------

def extract_member(zip_path, member, dest_dir):
    """Extract one zip member to dest_dir/<basename>; skip when the size and CRC already match."""
    os.makedirs(dest_dir, exist_ok=True)
    dest = os.path.join(dest_dir, os.path.basename(member))
    with zipfile.ZipFile(zip_path) as zf:
        info = zf.getinfo(member)
        if os.path.exists(dest) and os.path.getsize(dest) == info.file_size:
            import zlib
            crc = 0
            with open(dest, "rb") as fh:
                for chunk in iter(lambda: fh.read(1 << 20), b""):
                    crc = zlib.crc32(chunk, crc)
            if crc == info.CRC:
                return dest, False
        tmp = dest + ".part"
        with zf.open(info) as src, open(tmp, "wb") as out:
            for chunk in iter(lambda: src.read(1 << 20), b""):
                out.write(chunk)
        os.replace(tmp, dest)
    return dest, True


# ---------- helpers ----------

def depth_order(arm):
    def depth(b):
        d = 0
        while b.parent:
            b, d = b.parent, d + 1
        return d
    return sorted(arm.data.bones, key=depth)


def rest_head(arm, name):
    return arm.data.bones[name].head_local.copy()


def rot_about(point, quat):
    return Matrix.Translation(point) @ quat.to_matrix().to_4x4() @ Matrix.Translation(-point)


def side_from(spec, arm, bone_name, frame_rot=None):
    """Side vector in armature space at rest: two bone heads (list) or a world axis ('+X')."""
    if isinstance(spec, list):
        return rest_head(arm, spec[1]) - rest_head(arm, spec[0])
    axis = {"+X": Vector((1, 0, 0)), "-X": Vector((-1, 0, 0)), "+Y": Vector((0, 1, 0)), "+Z": Vector((0, 0, 1))}[spec]
    return axis.copy()


def aim_point_rest(arm, bone_name, aim):
    b = arm.data.bones[bone_name]
    if aim == "@tail":
        return b.tail_local.copy()
    return rest_head(arm, aim)


def signed_angle(a, b, axis):
    a = (a - axis * a.dot(axis))
    b = (b - axis * b.dot(axis))
    if a.length < 1e-6 or b.length < 1e-6:
        return 0.0
    a.normalize()
    b.normalize()
    return math.atan2(axis.dot(a.cross(b)), max(-1.0, min(1.0, a.dot(b))))


def leg_length(arm, chain):
    pts = [rest_head(arm, n) for n in chain]
    return sum((pts[i + 1] - pts[i]).length for i in range(len(pts) - 1))


# ---------- reference pose ----------

def reference_pose(src, tgt, rig):
    """Target armature-space matrices (4x4) in the pose that matches the source rest pose."""
    by_tgt = {m["tgt"]: m for m in rig["bones"]}
    ref = {}
    for b in depth_order(tgt):
        rest = b.matrix_local
        if b.parent:
            M = ref[b.parent.name] @ (b.parent.matrix_local.inverted() @ rest)
        else:
            M = rest.copy()
        m = by_tgt.get(b.name)
        if m and m["mode"] == "aim":
            to_local = rest.inverted()
            head = M.to_translation()
            aim_w = M @ (to_local @ aim_point_rest(tgt, b.name, m["tgtAim"]))
            s_head = rest_head(src, m["src"])
            s_dir = (aim_point_rest(src, m["src"], m["srcAim"]) - s_head).normalized()
            q = (aim_w - head).normalized().rotation_difference(s_dir)
            M = rot_about(head, q) @ M
            if m.get("tgtSide"):
                if isinstance(m["tgtSide"], list):
                    a = M @ (to_local @ rest_head(tgt, m["tgtSide"][0]))
                    c = M @ (to_local @ rest_head(tgt, m["tgtSide"][1]))
                    side_t = c - a
                else:
                    side_t = (M.to_3x3() @ rest.to_3x3().inverted()) @ side_from(m["tgtSide"], tgt, b.name)
                side_s = side_from(m["srcSide"], src, m["src"])
                ang = signed_angle(side_t, side_s, s_dir)
                M = rot_about(head, Quaternion(s_dir, ang)) @ M
        ref[b.name] = M
    return ref


# ---------- per-clip retarget ----------

def set_action(obj, action):
    obj.animation_data_create()
    obj.animation_data.action = action
    if hasattr(obj.animation_data, "action_slot") and obj.animation_data.action_slot is None and action.slots:
        obj.animation_data.action_slot = action.slots[0]


def sample_source(scene, src, action, names, fps_ratio):
    set_action(src, action)
    f0, f1 = action.frame_range
    frames = []
    n = int(round((f1 - f0) * fps_ratio))
    mw = src.matrix_world
    for i in range(n + 1):
        f = f0 + i / fps_ratio
        scene.frame_set(int(math.floor(f)), subframe=f - math.floor(f))
        frames.append({nm: mw @ src.pose.bones[nm].matrix for nm in names})
    return frames, (f1 - f0) / scene.render.fps


def retarget_clip(src_frames, src, tgt, rig, offsets, leg_scale):
    """Returns per-frame {bone: basis quaternion}, hips basis locations, target world matrices."""
    order = depth_order(tgt)
    by_tgt = {m["tgt"]: m for m in rig["bones"]}
    root_rest = src.data.bones[rig["rootBone"]].matrix_local
    pelvis_rest_head = rest_head(src, rig["hipsBone"])
    hips_name = rig["targetHips"]
    hips_rest = tgt.data.bones[hips_name].matrix_local
    out = []
    for fr in src_frames:
        D = fr[rig["rootBone"]] @ root_rest.inverted()  # root motion this frame
        Dinv = D.inverted()
        posed = {}
        basis = {}
        for b in order:
            rest = b.matrix_local
            rest_local = b.parent.matrix_local.inverted() @ rest if b.parent else rest.copy()
            parent_posed = posed[b.parent.name] if b.parent else Matrix.Identity(4)
            carried = parent_posed @ rest_local
            m = by_tgt.get(b.name)
            if m:
                r_src = (Dinv @ fr[m["src"]]).to_3x3().normalized()
                r_tgt = (r_src @ offsets[b.name]).normalized()
                if b.name == hips_name:
                    p_src = (Dinv @ fr[m["src"]]).to_translation()
                    head = hips_rest.to_translation() + (p_src - pelvis_rest_head) * leg_scale
                else:
                    head = carried.to_translation()
                M = Matrix.Translation(head) @ r_tgt.to_4x4()
            else:
                M = carried
            posed[b.name] = M
            basis[b.name] = rest_local.inverted() @ parent_posed.inverted() @ M
        out.append({"posed": posed, "basis": basis, "D": D})
    return out


def write_action(tgt, name, frames, bone_names, hips_name):
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    set_action(tgt, act)
    if hasattr(tgt.animation_data, "action_slot") and tgt.animation_data.action_slot is None:
        slot = act.slots.new(id_type="OBJECT", name=tgt.name)
        tgt.animation_data.action_slot = slot
    n = len(frames)
    for bn in bone_names:
        quats = []
        prev = None
        for fr in frames:
            q = fr["basis"][bn].to_quaternion().normalized()
            if prev is not None and prev.dot(q) < 0:
                q.negate()
            quats.append(q)
            prev = q
        paths = [(f'pose.bones["{bn}"].rotation_quaternion', 4, lambda i, k: quats[i][k])]
        if bn == hips_name:
            locs = [fr["basis"][bn].to_translation() for fr in frames]
            paths.append((f'pose.bones["{bn}"].location', 3, lambda i, k: locs[i][k]))
        for path, comps, getter in paths:
            for k in range(comps):
                fc = act.fcurve_ensure_for_datablock(tgt, path, index=k, group_name=bn)
                fc.keyframe_points.add(n)
                co = []
                for i in range(n):
                    co += [float(i), float(getter(i, k))]
                fc.keyframe_points.foreach_set("co", co)
                fc.keyframe_points.foreach_set("interpolation", [bpy.types.Keyframe.bl_rna.properties["interpolation"].enum_items["LINEAR"].value] * n)
                fc.update()
    tgt.animation_data.action = None
    track = tgt.animation_data.nla_tracks.new()
    track.name = name
    strip = track.strips.new(name, 0, act)
    strip.name = name
    return act


# ---------- CMU mocap sources (kind "cmu-amc") ----------

def build_cmu_source(scene, asf_path, name):
    """Armature from a CMU .asf: one bone per segment, `root` (pelvis) and a synthetic `ground`."""
    asf = cmu_amc.parse_asf(asf_path)
    rest = cmu_amc.rest(asf)
    data = bpy.data.armatures.new(name)
    obj = bpy.data.objects.new(name, data)
    scene.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    bpy.ops.object.mode_set(mode="EDIT")

    # Rest floor at z = 0 (the ASF rest pose has the pelvis at the origin; AMC root
    # translations are already measured from the capture floor).
    lift = -min(cmu_amc.to_blender_vec(rest[n][2])[2] for n in ("ltoes", "rtoes", "lfoot", "rfoot"))

    def V(v):
        return Vector(cmu_amc.to_blender_vec(v)) + Vector((0, 0, lift))
    g = data.edit_bones.new("ground")
    g.head, g.tail, g.roll = (0, 0, 0), (0, 0.1, 0), 0.0
    r = data.edit_bones.new("root")
    r.head = V(rest["root"][1])
    r.tail = r.head + Vector((0, 0, 0.1))
    r.parent = g
    for n in asf["order"]:
        _, s, e = rest[n]
        x = data.edit_bones.new(n)
        x.head, x.tail = V(s), V(e)
        if (x.tail - x.head).length < 1e-4:
            x.tail = x.head + Vector((0, 0, 0.01))
        x.parent = data.edit_bones[asf["bones"][n]["parent"]]
    bpy.ops.object.mode_set(mode="OBJECT")
    return obj, asf


def cmu_local_rots(P, asf, names):
    out = []
    for n in names:
        R = P[n][0]
        Rp = P[asf["bones"][n]["parent"]][0]
        out.append(Matrix(cmu_amc.mul(cmu_amc.tr(Rp), R)))
    return out


LOOP_BONES = ["lfemur", "ltibia", "lfoot", "rfemur", "rtibia", "rfoot", "lowerback", "thorax",
              "lhumerus", "rhumerus", "lradius", "rradius", "lclavicle", "rclavicle"]


def find_loop(asf, amc, window, step, min_f, max_f):
    """Best loop (a, b) in 30 fps sample indices of the window: pose distance between a and b
    (local rotations + pelvis height) plus the same one sample later (velocity match)."""
    idxs = list(range(window[0], min(window[1], len(amc) - 1) + 1, step))
    feats = []
    for i in idxs:
        P = cmu_amc.pose(asf, amc[i])
        feats.append((cmu_local_rots(P, asf, LOOP_BONES), P["root"][1][1]))

    def dist(i, j):
        d = sum(abs(math.degrees(a.to_quaternion().rotation_difference(b.to_quaternion()).angle))
                for a, b in zip(feats[i][0], feats[j][0]))
        return d + 300.0 * abs(feats[i][1] - feats[j][1])
    best = None
    for a in range(len(idxs) - 1):
        for b in range(a + min_f, min(len(idxs) - 1, a + max_f + 1)):
            d = dist(a, b) + dist(a + 1, b + 1)
            if best is None or d < best[0]:
                best = (d, a, b)
    if best is None:
        raise RuntimeError(f"no loop of {min_f}-{max_f} samples in window {window}")
    d, a, b = best
    return idxs[a], idxs[b], d / 2


def heading(v):
    return math.atan2(v.x, -v.y)


def sample_cmu(src, asf, amc, i0, i1, step, src_fps, travel_deg, extra_tails):
    """Armature-space matrices per sample like sample_source, from the AMC frames i0..i1."""
    rest_rot = {b.name: b.matrix_local.to_3x3() for b in src.data.bones}
    idxs = list(range(i0, i1 + 1, step))
    poses = [cmu_amc.pose(asf, amc[i]) for i in idxs]

    def ground_xy(P):
        v = Vector(cmu_amc.to_blender_vec(P["root"][1]))
        return Vector((v.x, v.y, 0.0))
    p0, p1 = ground_xy(poses[0]), ground_xy(poses[-1])
    travel = p1 - p0
    if travel_deg is None or travel.length < 0.05:
        # Stationary: face the average hip facing (forward = left x up).
        f = Vector((0, 0, 0))
        for P in poses:
            lh = Vector(cmu_amc.to_blender_vec(P["lhipjoint"][2]))
            rh = Vector(cmu_amc.to_blender_vec(P["rhipjoint"][2]))
            f += (lh - rh).cross(Vector((0, 0, 1)))
        yaw = heading(f)
    else:
        yaw = heading(travel) - math.radians(travel_deg)
    Ryaw = Matrix.Rotation(yaw, 4, "Z")
    frames = []
    n = len(idxs)
    for k, P in enumerate(poses):
        fr = {}
        for name, (R, s, e) in P.items():
            Rb = Matrix(cmu_amc.to_blender_rot(R))
            fr[name] = Matrix.Translation(Vector(cmu_amc.to_blender_vec(s))) @ (Rb @ rest_rot[name]).to_4x4()
            if name in extra_tails:
                fr["@tail:" + name] = Matrix.Translation(Vector(cmu_amc.to_blender_vec(e)))
        t = k / (n - 1) if n > 1 else 0.0
        fr["ground"] = Matrix.Translation(p0.lerp(p1, t)) @ Ryaw
        frames.append(fr)
    return frames, (n - 1) * step / float(src_fps), yaw


# ---------- target-side FK, loop closing and post ops ----------

def rest_locals(tgt):
    return {b.name: (b.parent.matrix_local.inverted() @ b.matrix_local if b.parent else b.matrix_local.copy())
            for b in tgt.data.bones}


def fk(order, rl, basis):
    posed = {}
    for b in order:
        pp = posed[b.parent.name] if b.parent else Matrix.Identity(4)
        posed[b.name] = pp @ rl[b.name] @ basis[b.name]
    return posed


def set_posed(tgt, rl, posed, basis, name, M):
    b = tgt.data.bones[name]
    pp = posed[b.parent.name] if b.parent else Matrix.Identity(4)
    basis[name] = rl[name].inverted() @ pp.inverted() @ M


def loop_close(frames_t, order, rl, hips_name):
    """Spread the first-last residual over the clip so the last frame equals the first."""
    n = len(frames_t)
    if n < 3:
        return
    first, last = frames_t[0]["basis"], frames_t[-1]["basis"]
    deltas = {}
    for b in order:
        q0 = first[b.name].to_quaternion()
        q1 = last[b.name].to_quaternion()
        if q0.dot(q1) < 0:
            q1.negate()
        deltas[b.name] = q0 @ q1.inverted()
    dloc = first[hips_name].to_translation() - last[hips_name].to_translation()
    for i, fr in enumerate(frames_t):
        t = i / (n - 1)
        for b in order:
            M = fr["basis"][b.name]
            q = Quaternion().slerp(deltas[b.name], t) @ M.to_quaternion()
            loc = M.to_translation() + (dloc * t if b.name == hips_name else Vector((0, 0, 0)))
            fr["basis"][b.name] = Matrix.Translation(loc) @ q.to_matrix().to_4x4()
        fr["posed"] = fk(order, rl, fr["basis"])


def two_bone(H, A, l1, l2, pole):
    d_vec = A - H
    d = min(max(d_vec.length, 1e-4), (l1 + l2) * 0.9995)
    u = d_vec.normalized()
    p = pole - u * pole.dot(u)
    if p.length < 1e-5:
        p = Vector((0, -1, 0)) - u * (-u.y)
    p.normalize()
    ca = max(-1.0, min(1.0, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d)))
    return H + u * (l1 * ca) + p * (l1 * math.sqrt(max(0.0, 1 - ca * ca)))


def aim_chain(tgt, rl, order, fr, upper, lower, end, K, A):
    """Rotate upper so its child sits at K, then lower so its child sits at A (minimal rotations)."""
    posed, basis = fr["posed"], fr["basis"]
    H = posed[upper].to_translation()
    old = (posed[lower].to_translation() - H).normalized()
    q = old.rotation_difference((K - H).normalized())
    set_posed(tgt, rl, posed, basis, upper, rot_about(H, q) @ posed[upper])
    fr["posed"] = posed = fk(order, rl, basis)
    Kc = posed[lower].to_translation()
    old = (posed[end].to_translation() - Kc).normalized()
    q = old.rotation_difference((A - Kc).normalized())
    set_posed(tgt, rl, posed, basis, lower, rot_about(Kc, q) @ posed[lower])
    fr["posed"] = fk(order, rl, basis)


def seg_len(tgt, a, b):
    return (tgt.data.bones[b].head_local - tgt.data.bones[a].head_local).length


def eye_height(posed, tgt):
    eyes = [n for n in ("LeftEye", "RightEye") if n in tgt.data.bones]
    return sum(posed[n].to_translation().z for n in eyes) / max(1, len(eyes))


def post_crouch(frames_t, tgt, rl, order, op):
    """Lower the body to a target eye height: trunk lean (head counter-rotated to keep the gaze
    level), hips down and back, legs re-solved with two-bone IK so the feet stay where the
    source put them (no added foot slide)."""
    lean = [math.radians(a) for a in op.get("leanDeg", [6, 6, 4])]
    spine = ["Spine", "Spine1", "Spine2"]
    gaze = op.get("gazeKeep", 0.8)
    legs = [("LeftUpLeg", "LeftLeg", "LeftFoot"), ("RightUpLeg", "RightLeg", "RightFoot")]
    # Pass 1: lean, measure the eye height.
    orig = []
    for fr in frames_t:
        posed = fr["posed"]
        orig.append({f: (posed[f].copy(), posed[k].to_translation(), posed[u].to_translation()) for u, k, f in legs})
        basis = fr["basis"]
        for name, a in zip(spine, lean):
            h = posed[name].to_translation()
            set_posed(tgt, rl, posed, basis, name, rot_about(h, Quaternion((1, 0, 0), a)) @ posed[name])
            posed = fk(order, rl, basis)
        back = -sum(lean) * gaze
        for name, k in (("Neck", 0.4), ("Head", 0.6)):
            h = posed[name].to_translation()
            set_posed(tgt, rl, posed, basis, name, rot_about(h, Quaternion((1, 0, 0), back * k)) @ posed[name])
            posed = fk(order, rl, basis)
        fr["posed"] = posed
    mean_eye = sum(eye_height(fr["posed"], tgt) for fr in frames_t) / len(frames_t)
    drop = mean_eye - op["eyeM"] if op.get("eyeM") is not None else 0.0  # eyeM null: lean only
    back_m = op.get("hipsBackM", 0.0)
    for fr, o in zip(frames_t, orig):
        posed, basis = fr["posed"], fr["basis"]
        M = Matrix.Translation(Vector((0, back_m, -drop))) @ posed["Hips"]
        set_posed(tgt, rl, posed, basis, "Hips", M)
        fr["posed"] = fk(order, rl, basis)
        for u, k, f in legs:
            foot_M, K0, H0 = o[f]
            A = foot_M.to_translation()
            line = (A - H0).normalized()
            pole = (K0 - H0) - line * (K0 - H0).dot(line)
            pole = pole if pole.length > 0.01 else Vector((0, -1, 0))
            # Deeper knees bend forward: bias the pole toward the character's forward (-Y).
            pole = pole.normalized() + Vector((0, -op.get("kneeForward", 0.5), 0))
            H = fr["posed"][u].to_translation()
            K = two_bone(H, A, seg_len(tgt, u, k), seg_len(tgt, k, f), pole)
            aim_chain(tgt, rl, order, fr, u, k, f, K, A)
            posed, basis = fr["posed"], fr["basis"]
            set_posed(tgt, rl, posed, basis, f, foot_M)
            fr["posed"] = fk(order, rl, basis)
    return round(drop, 3)


def palm_normal(posed, side):
    p = "Left" if side == "L" else "Right"
    a = posed[f"{p}HandIndex1"].to_translation()
    b = posed[f"{p}HandPinky1"].to_translation()
    w = posed[f"{p}Hand"].to_translation()
    m = posed[f"{p}HandMiddle1"].to_translation()
    n = (b - a).cross(m - w) if side == "L" else (m - w).cross(b - a)
    return n.normalized(), (m - w).normalized()


def post_grip(frames_t, tgt, rl, order, op):
    """Two hands on a long arm (musket): hand targets in the chest frame, two-bone arm IK with an
    elbow pole, hands turned so the palms close on the musket axis, fingers curled."""
    chest = op.get("chestBone", "Spine2")
    for fr in frames_t:
        targets = {}
        posed = fr["posed"]
        # Body frame: the chest position with the pelvis heading only (yaw), so the musket keeps
        # its angle to the ground whatever the trunk lean.
        hips_rest = tgt.data.bones["Hips"].matrix_local
        fwd = (posed["Hips"].to_3x3() @ hips_rest.to_3x3().inverted()) @ Vector((0, -1, 0))
        C = Matrix.Rotation(heading(Vector((fwd.x, fwd.y, 0))), 4, "Z")
        ch = posed[chest].to_translation()
        for side, key in (("R", "right"), ("L", "left")):
            off = Vector(op[key]["chestOffsetM"])
            targets[side] = ch + C.to_3x3() @ off
        axis = (targets["L"] - targets["R"]).normalized()
        for side in ("R", "L"):
            p = "Left" if side == "L" else "Right"
            pole = C.to_3x3() @ Vector(op["right" if side == "R" else "left"]["elbowPole"])
            S = fr["posed"][f"{p}Arm"].to_translation()
            W = targets[side]
            K = two_bone(S, W, seg_len(tgt, f"{p}Arm", f"{p}ForeArm"), seg_len(tgt, f"{p}ForeArm", f"{p}Hand"), pole)
            aim_chain(tgt, rl, order, fr, f"{p}Arm", f"{p}ForeArm", f"{p}Hand", K, W)
            posed, basis = fr["posed"], fr["basis"]
            # Hand: fingers point across the musket (forearm direction with the axis removed),
            # then twist so the palm faces the musket side the fingers wrap around.
            fdir = (posed[f"{p}Hand"].to_translation() - posed[f"{p}ForeArm"].to_translation()).normalized()
            want = fdir - axis * fdir.dot(axis)
            want = want.normalized() if want.length > 1e-4 else fdir
            n0, d0 = palm_normal(posed, side)
            q = d0.rotation_difference(want)
            Wp = posed[f"{p}Hand"].to_translation()
            Mh = rot_about(Wp, q) @ posed[f"{p}Hand"]
            set_posed(tgt, rl, posed, basis, f"{p}Hand", Mh)
            posed = fr["posed"] = fk(order, rl, basis)
            n1, d1 = palm_normal(posed, side)
            wanted_n = axis.cross(d1)
            if wanted_n.dot(n1) < 0:
                wanted_n.negate()
            ang = signed_angle(n1, wanted_n, d1) + math.radians(op.get("palmRollDeg", 0.0)) * (1 if side == "R" else -1)
            set_posed(tgt, rl, posed, basis, f"{p}Hand", rot_about(Wp, Quaternion(d1, ang)) @ posed[f"{p}Hand"])
            fr["posed"] = fk(order, rl, basis)
        curl_fingers(fr, tgt, rl, order, op.get("curlDeg", [55, 70, 50]), op.get("thumbDeg", 25))


_CURL_SIGN = {}


def curl_fingers(fr, tgt, rl, order, curl, thumb):
    basis = fr["basis"]
    for p, side in (("Left", "L"), ("Right", "R")):
        for f in ("Index", "Middle", "Ring", "Pinky", "Thumb"):
            names = [f"{p}Hand{f}{i}" for i in (1, 2, 3)]
            if not all(n in tgt.data.bones for n in names):
                continue
            key = names[0]
            if key not in _CURL_SIGN:
                # Pick the local-X sign that moves the fingertip toward the palm.
                posed = fr["posed"]
                n, _ = palm_normal(posed, side)
                tip0 = posed[names[2]] @ Vector((0, tgt.data.bones[names[2]].length, 0))
                b = basis[names[0]].copy()
                basis[names[0]] = b @ Quaternion((1, 0, 0), math.radians(20)).to_matrix().to_4x4()
                p2 = fk(order, rl, basis)
                tip1 = p2[names[2]] @ Vector((0, tgt.data.bones[names[2]].length, 0))
                basis[names[0]] = b
                _CURL_SIGN[key] = 1.0 if (tip1 - tip0).dot(n) > 0 else -1.0
            s = _CURL_SIGN[key]
            angs = [thumb, thumb * 0.8, thumb * 0.6] if f == "Thumb" else curl
            for n_, a in zip(names, angs):
                basis[n_] = basis[n_] @ Quaternion((1, 0, 0), s * math.radians(a)).to_matrix().to_4x4()
    fr["posed"] = fk(order, rl, basis)


def post_foot_lock(frames_t, tgt, rl, order, v, dt, plant_h, plant_v, plant_frac, blend=2):
    """Pin planted feet. Per foot, frames where the ankle (or else the toe tip) is within
    plant_h of its lowest point and slow (root motion added back) form plants on the cyclic
    clip; each plant gets one world anchor (its mean position) and the ankle target is shifted
    horizontally onto it, faded over `blend` frames at the plant edges. Legs are re-solved
    with two-bone IK; foot rotations are kept."""
    n = len(frames_t)
    m = n - 1
    if m < 4:
        return {}
    gate = max(plant_v, plant_frac * v.length)
    out = {}
    for side, (u, k, f, toe) in (("left", ("LeftUpLeg", "LeftLeg", "LeftFoot", "LeftToeBase")),
                                 ("right", ("RightUpLeg", "RightLeg", "RightFoot", "RightToeBase"))):
        corr = [None] * m
        for lm in (f, "@tail:" + toe):
            loc = [landmark(frames_t[i]["posed"], tgt, lm) for i in range(m)]
            zmin = min(p.z for p in loc)

            def w(i):
                return loc[i % m] + v * (i * dt)

            def hs(i):
                a, b = w(i - 1 + m), w(i + 1 + m)
                return Vector((b.x - a.x, b.y - a.y)).length / (2 * dt)
            planted = [loc[i].z <= zmin + plant_h and hs(i) < gate for i in range(m)]
            if all(planted) or not any(planted):
                if all(planted):
                    runs = [(0, m)]
                else:
                    continue
            else:
                start = next(i for i in range(m) if not planted[i])
                runs, i = [], start
                while i < start + m:
                    if planted[i % m]:
                        j = i
                        while j < start + m and planted[j % m]:
                            j += 1
                        runs.append((i, j - i))
                        i = j
                    else:
                        i += 1
            for s0, L in runs:
                pts = [w(s0 + t) for t in range(L)]
                anchor = sum(pts, Vector((0, 0, 0))) / L
                for t in range(L):
                    j = (s0 + t) % m
                    c = anchor - pts[t]
                    c.z = 0.0
                    if corr[j] is None:
                        corr[j] = c
        # Fade corrections in and out around the plants.
        final = [Vector((0, 0, 0)) for _ in range(m)]
        for j in range(m):
            if corr[j] is not None:
                final[j] = corr[j]
                continue
            best = None
            for d in range(1, blend + 1):
                for jj in ((j - d) % m, (j + d) % m):
                    if corr[jj] is not None and best is None:
                        best = corr[jj] * (1 - d / (blend + 1))
                if best is not None:
                    break
            if best is not None:
                final[j] = best
        worst = 0.0
        for i in range(n):
            c = final[i % m]
            worst = max(worst, c.length)
            if c.length < 1e-5:
                continue
            fr = frames_t[i]
            posed = fr["posed"]
            foot_M = posed[f].copy()
            A = foot_M.to_translation() + c
            H = posed[u].to_translation()
            K0 = posed[k].to_translation()
            line = (A - H).normalized()
            pole = (K0 - H) - line * (K0 - H).dot(line)
            pole = pole if pole.length > 1e-3 else Vector((0, -1, 0))
            K = two_bone(H, A, seg_len(tgt, u, k), seg_len(tgt, k, f), pole)
            aim_chain(tgt, rl, order, fr, u, k, f, K, A)
            set_posed(tgt, rl, fr["posed"], fr["basis"], f, Matrix.Translation(A) @ foot_M.to_3x3().to_4x4())
            fr["posed"] = fk(order, rl, fr["basis"])
        out[side] = round(worst * 100, 2)
    return out


def resample_frames(frames, n_new):
    """Source frames (armature-space matrices per key) resampled to n_new frames over the same
    span: positions lerped, rotations slerped. Used to give a paired clip its partner's length."""
    n = len(frames)
    out = []
    for i in range(n_new):
        t = i * (n - 1) / (n_new - 1)
        a = min(int(math.floor(t)), n - 2)
        f = t - a
        fr = {}
        for key, Ma in frames[a].items():
            Mb = frames[a + 1][key]
            la, ra, _ = Ma.decompose()
            lb, rb, _ = Mb.decompose()
            fr[key] = Matrix.Translation(la.lerp(lb, f)) @ ra.slerp(rb, f).to_matrix().to_4x4()
        out.append(fr)
    return out


def post_reach(frames_t, tgt, rl, order, op):
    """Put one or both hands on a point near the body (a partner's shoulder or back): target =
    anchor bone head + offset in the pelvis-heading frame, two-bone arm IK with an elbow pole."""
    hips_rest = tgt.data.bones["Hips"].matrix_local
    for fr in frames_t:
        for side, h in op["hands"].items():
            p = "Left" if side == "left" else "Right"
            posed = fr["posed"]
            fwd = (posed["Hips"].to_3x3() @ hips_rest.to_3x3().inverted()) @ Vector((0, -1, 0))
            C = Matrix.Rotation(heading(Vector((fwd.x, fwd.y, 0))), 3, "Z")
            W = posed[h.get("anchor", "Neck")].to_translation() + C @ Vector(h["offsetM"])
            S = posed[f"{p}Arm"].to_translation()
            K = two_bone(S, W, seg_len(tgt, f"{p}Arm", f"{p}ForeArm"), seg_len(tgt, f"{p}ForeArm", f"{p}Hand"), C @ Vector(h["elbowPole"]))
            aim_chain(tgt, rl, order, fr, f"{p}Arm", f"{p}ForeArm", f"{p}Hand", K, W)
        curl_fingers(fr, tgt, rl, order, op.get("curlDeg", [25, 35, 20]), op.get("thumbDeg", 15))


# ---------- metrics ----------

def loop_seam_deg(frames, bone_names):
    worst = 0.0
    for bn in bone_names:
        q0 = frames[0]["basis"][bn].to_quaternion()
        q1 = frames[-1]["basis"][bn].to_quaternion()
        worst = max(worst, math.degrees(q0.rotation_difference(q1).angle) if q0.dot(q1) >= 0 else math.degrees(q0.rotation_difference(-q1).angle))
    return worst


def foot_slide(points, vel, dt, plant_h, plant_v):
    """points: per-frame world positions (Vector) without root motion; vel: root velocity (Vector).
    Planted = within plant_h of the landmark's lowest point and slower than plant_v horizontally."""
    pts = [p + vel * (i * dt) for i, p in enumerate(points)]
    zmin = min(p.z for p in pts)
    n = len(pts)

    def hspeed(i):
        a, b = pts[max(0, i - 1)], pts[min(n - 1, i + 1)]
        span = (min(n - 1, i + 1) - max(0, i - 1)) * dt
        return Vector((b.x - a.x, b.y - a.y)).length / span if span > 0 else 0.0
    planted = [p.z <= zmin + plant_h and hspeed(i) < plant_v for i, p in enumerate(pts)]
    worst, seg_start, segs = 0.0, None, 0
    for i, pl in enumerate(planted + [False]):
        if pl and seg_start is None:
            seg_start = i
        elif not pl and seg_start is not None:
            a = pts[seg_start]
            for j in range(seg_start, i):
                d = Vector((pts[j].x - a.x, pts[j].y - a.y)).length
                worst = max(worst, d)
            segs += 1
            seg_start = None
    return worst, segs


def landmark(posed, tgt, name):
    if name.startswith("@tail:"):
        bn = name[6:]
        return posed[bn] @ Vector((0.0, tgt.data.bones[bn].length, 0.0))
    return posed[name].to_translation()


def joint_angle_error(frames_t, src_frames, rig):
    """Max |source - target| bend angle (deg) per checked joint: angle between the segment into
    the joint and the segment out of it, from bone heads. Catches lost elbow/knee flexion."""
    out = {}
    for j in rig.get("fidelityJoints", []):
        worst = 0.0
        for ft, fs in zip(frames_t, src_frames):
            def bend(pts):
                a, b, c = pts
                u, v = (b - a), (c - b)
                return math.degrees(u.angle(v)) if u.length > 1e-6 and v.length > 1e-6 else 0.0
            t = bend([ft["posed"][n].to_translation() for n in j["tgt"]])
            s_ = bend([fs[n].to_translation() for n in j["src"]])
            worst = max(worst, abs(t - s_))
        out[j["name"]] = round(worst, 2)
    return out


def clip_metrics(frames_t, src_frames, rig, tgt, src, leg_scale, duration, plant_h, plant_v, plant_frac, v_override=None):
    n = len(frames_t)
    dt = duration / max(1, n - 1)
    root_rest = src.data.bones[rig["rootBone"]].matrix_local
    D0 = src_frames[0][rig["rootBone"]] @ root_rest.inverted()
    d0 = D0.to_translation()
    d1 = (src_frames[-1][rig["rootBone"]] @ root_rest.inverted()).to_translation()
    # Root travel in the root's own frame (a CMU ground bone carries a constant yaw).
    v_src = D0.to_3x3().inverted() @ ((d1 - d0) / duration) if duration > 0 else Vector((0, 0, 0))
    v_tgt = v_src * leg_scale
    if v_override is not None:
        # Paired clip played at its partner's speed (syncTo): publish and measure at that speed.
        v_tgt = Vector(v_override)
        v_src = v_tgt / leg_scale
    yaw = 0.0
    for fr in src_frames:
        D = D0.inverted() @ fr[rig["rootBone"]] @ root_rest.inverted()
        yaw = max(yaw, abs(math.degrees(D.to_euler().z)))
    slide = {}
    for side, f in rig["feet"].items():
        tgt_w = 0.0
        src_w = 0.0
        for k in range(2):
            tp = [landmark(fr["posed"], tgt, f["tgt"][k]) for fr in frames_t]
            # source landmarks relative to its root (root motion re-added with v_src)
            sp = []
            for fr in src_frames:
                D = fr[rig["rootBone"]] @ root_rest.inverted()
                sp.append((D.inverted() @ fr[f["src"][k]]).to_translation())
            # The speed gate grows with clip speed so fast clips' short contacts still count.
            tgt_w = max(tgt_w, foot_slide(tp, v_tgt, dt, plant_h, max(plant_v, plant_frac * v_tgt.length))[0])
            src_w = max(src_w, foot_slide(sp, v_src, dt, plant_h, max(plant_v, plant_frac * v_src.length))[0])
        slide[side] = {"targetCm": round(tgt_w * 100, 2), "sourceCm": round(src_w * 100, 2)}
    return {
        "rootVelocityBlender": [round(v, 4) for v in v_tgt],
        "rootSpeedMps": round(v_tgt.length, 4),
        "rootForwardMps": round(-v_tgt.y, 4),
        "rootYawMaxDeg": round(yaw, 2),
        "footSlide": slide,
    }


# ---------- main ----------

def main():
    args = state.script_args()
    set_id = args.get("id") or "loco_base"
    spec = state.read_json(os.path.join(state.SPECS_DIR, "anim", f"{set_id}.json"))
    contract = state.read_json(os.path.join(state.SPECS_DIR, "anim-contract.json"))
    known = {c["name"]: c for c in contract["clips"]}
    for c in spec["clips"]:
        if c["name"] not in known:
            raise RuntimeError(f"clip {c['name']} is not in specs/anim-contract.json")
    os.makedirs(WORK_DIR, exist_ok=True)

    sources = {"default": {**spec["source"], "kind": spec["source"].get("kind", "gltf")}, **spec.get("sources", {})}
    used = []
    for c in spec["clips"]:
        k = c.get("source", "default")
        if k not in sources:
            raise RuntimeError(f"clip {c['name']}: unknown source {k}")
        if k not in used:
            used.append(k)

    bpy.ops.wm.open_mainfile(filepath=state.abspath(spec["target"]["blend"]))
    scene = bpy.context.scene
    tgt = bpy.data.objects[spec["target"]["armature"]]
    for ob in list(bpy.data.objects):
        if ob != tgt:
            bpy.data.objects.remove(ob, do_unlink=True)
    tgt.name = f"{set_id}_rig"
    tgt.data.name = f"{set_id}_rig"
    tgt.animation_data_clear()
    for pb in tgt.pose.bones:
        pb.rotation_mode = "QUATERNION"
        pb.location = (0, 0, 0)
        pb.rotation_quaternion = (1, 0, 0, 0)
        pb.scale = (1, 1, 1)
    for a in list(bpy.data.actions):
        bpy.data.actions.remove(a)
    order = depth_order(tgt)
    rl = rest_locals(tgt)
    fingers = [b.name for b in tgt.data.bones if "Hand" in b.name and b.name[-1].isdigit()]

    def prepare(src, rig):
        missing = [m["src"] for m in rig["bones"] if m["src"] not in src.data.bones] + \
                  [m["tgt"] for m in rig["bones"] if m["tgt"] not in tgt.data.bones]
        if missing:
            raise RuntimeError(f"bone map names not found: {missing}")
        ref = reference_pose(src, tgt, rig)
        offsets = {}
        for m in rig["bones"]:
            r_src_rest = src.data.bones[m["src"]].matrix_local.to_3x3().normalized()
            offsets[m["tgt"]] = r_src_rest.inverted() @ ref[m["tgt"]].to_3x3().normalized()
        leg_scale = leg_length(tgt, rig["legChain"]["tgt"]) / leg_length(src, rig["legChain"]["src"])
        names = sorted({m["src"] for m in rig["bones"]} | {rig["rootBone"]} |
                       {n for f in rig["feet"].values() for n in f["src"]} |
                       {n for j in rig.get("fidelityJoints", []) for n in j["src"]})
        return {"src": src, "rig": rig, "offsets": offsets, "legScale": leg_scale, "names": names}

    plant_h = spec["footSlide"]["plantHeightM"]
    plant_v = spec["footSlide"]["plantSpeedMps"]
    plant_frac = spec["footSlide"]["plantSpeedFrac"]
    max_drift = spec["footSlide"]["maxDriftM"] * 100
    report = {"set": set_id, "source": spec["source"]["sourceId"], "legScale": None,
              "sampleFps": spec["sampleFps"], "clips": []}
    entries = {}
    src_objects = []
    for key in used:
        sdef = sources[key]
        rig = state.read_json(os.path.join(state.SPECS_DIR, sdef["rig"]))
        if sdef["kind"] == "gltf":
            zip_path = os.path.join(state.RAW_DIR, sdef["zip"])
            src_file, extracted = extract_member(zip_path, sdef["member"], os.path.join(WORK_DIR, "src", sdef["sourceId"]))
            state.log(f"  source {state.rel(src_file)} ({'extracted' if extracted else 'already extracted'})")
            scene.render.fps = int(sdef["importFps"])
            scene.render.fps_base = 1.0
            before = set(bpy.data.objects)
            bpy.ops.import_scene.gltf(filepath=src_file)
            imported = [o for o in bpy.data.objects if o not in before]
            src = next(o for o in imported if o.type == "ARMATURE")
            for o in imported:
                if o != src:
                    bpy.data.objects.remove(o, do_unlink=True)
            src.name = f"src_{key}"
            src_objects.append(src)
            g = prepare(src, rig)
            if key == "default":
                report["legScale"] = round(g["legScale"], 4)
            state.log(f"  [{key}] bones mapped {len(rig['bones'])}/{len(tgt.data.bones)}, legScale {g['legScale']:.4f}")
            fps_ratio = spec["sampleFps"] / sdef["importFps"]
            for c in [c for c in spec["clips"] if c.get("source", "default") == key]:
                action = bpy.data.actions.get(c["from"])
                if action is None:
                    raise RuntimeError(f"source clip {c['from']} not found in {os.path.basename(src_file)}")
                src_frames, duration = sample_source(scene, src, action, g["names"], fps_ratio)
                entries[c["name"]] = (c, g, src_frames, duration, {})
        elif sdef["kind"] == "cmu-amc":
            fps = int(sdef.get("fps", 120))
            step = fps // int(spec["sampleFps"])
            tails = {n[6:] for f in rig["feet"].values() for n in f["src"] if n.startswith("@tail:")}
            subjects = {}
            for c in [c for c in spec["clips"] if c.get("source", "default") == key]:
                subj = c["from"].split("_")[0]
                if subj not in subjects:
                    src, asf = build_cmu_source(scene, os.path.join(state.RAW_DIR, sdef["dir"], f"{subj}.asf"), f"src_cmu_{subj}")
                    src_objects.append(src)
                    subjects[subj] = (src, asf, prepare(src, rig))
                    state.log(f"  [cmu {subj}] bones mapped {len(rig['bones'])}/{len(tgt.data.bones)}, legScale {subjects[subj][2]['legScale']:.4f}")
                src, asf, g = subjects[subj]
                amc = cmu_amc.parse_amc(os.path.join(state.RAW_DIR, sdef["dir"], f"{c['from']}.amc"))
                lo, hi = c["cycleS"]
                i0, i1, d = find_loop(asf, amc, c["window"], step, int(round(lo * 30)), int(round(hi * 30)))
                src_frames, duration, yaw = sample_cmu(src, asf, amc, i0, i1, step, fps, c.get("travelDeg"), tails)
                state.log(f"  {c['name']}: {c['from']} frames {i0}-{i1} ({duration:.2f} s), loop distance {d:.1f}, yaw {math.degrees(yaw):.0f} deg")
                entries[c["name"]] = (c, g, src_frames, duration, {"range": [i0, i1], "loopDistance": round(d, 2)})
        else:
            raise RuntimeError(f"unknown source kind {sdef['kind']}")

    done = {}
    for c in spec["clips"]:
        c, g, src_frames, duration, extra = entries[c["name"]]
        rig, src, leg_scale = g["rig"], g["src"], g["legScale"]
        v_override = None
        if c.get("syncTo"):
            partner = done.get(c["syncTo"])
            if partner is None:
                raise RuntimeError(f"{c['name']}: syncTo {c['syncTo']} must come earlier in the set")
            extra["sourceDurationS"] = round(duration, 4)
            src_frames = resample_frames(src_frames, partner["frames"])
            duration = partner["durationS"]
            v_override = partner["rootVelocityBlender"]
            extra["syncTo"] = c["syncTo"]
        frames_t = retarget_clip(src_frames, src, tgt, rig, g["offsets"], leg_scale)
        animated = [m["tgt"] for m in rig["bones"]]
        if c.get("loopClose"):
            loop_close(frames_t, order, rl, rig["targetHips"])
        for op in c.get("post", []):
            if isinstance(op, str) and op.startswith("@"):
                op = spec[op[1:]]
            if op["op"] == "crouch":
                extra["crouchDropM"] = post_crouch(frames_t, tgt, rl, order, op)
                animated += [n for n in ("Neck", "Head") if n not in animated]
            elif op["op"] == "footLock":
                rv = Vector(clip_metrics(frames_t, src_frames, rig, tgt, src, leg_scale, duration, plant_h, plant_v, plant_frac, v_override)["rootVelocityBlender"])
                if known[c["name"]].get("blend", {}).get("speed") == 0:
                    rv = Vector((0, 0, 0))
                extra["footLockMaxCm"] = post_foot_lock(frames_t, tgt, rl, order, rv, duration / max(1, len(frames_t) - 1),
                                                        plant_h, plant_v, plant_frac, op.get("blendFrames", 2))
            elif op["op"] == "reach":
                post_reach(frames_t, tgt, rl, order, op)
                animated += [n for n in fingers if n not in animated]
            elif op["op"] == "relaxHands":
                for fr in frames_t:
                    curl_fingers(fr, tgt, rl, order, op.get("curlDeg", [12, 18, 10]), op.get("thumbDeg", 8))
                animated += [n for n in fingers if n not in animated]
            elif op["op"] == "grip":
                post_grip(frames_t, tgt, rl, order, op)
                animated += [n for n in fingers if n not in animated]
            else:
                raise RuntimeError(f"unknown post op {op['op']}")
        if c.get("post") and c.get("loopClose"):
            loop_close(frames_t, order, rl, rig["targetHips"])
        write_action(tgt, c["name"], frames_t, animated, rig["targetHips"])
        met = clip_metrics(frames_t, src_frames, rig, tgt, src, leg_scale, duration, plant_h, plant_v, plant_frac, v_override)
        if known[c["name"]].get("blend", {}).get("speed") == 0:
            # Stationary by contract: report the source drift but publish speed 0.
            met["sourceDriftMps"] = met["rootSpeedMps"]
            met["rootSpeedMps"] = met["rootForwardMps"] = 0.0
        entry = {"name": c["name"], "from": c["from"], "source": c.get("source", "default"), "legScale": round(leg_scale, 4),
                 "frames": len(frames_t), "durationS": round(duration, 4),
                 "loopSeamDeg": round(loop_seam_deg(frames_t, animated), 3), **extra, **met}
        entry["eyeHeightM"] = round(sum(eye_height(fr["posed"], tgt) for fr in frames_t) / len(frames_t), 3)
        entry["jointAngleErrDeg"] = joint_angle_error(frames_t, src_frames, rig)
        fs = met["footSlide"]
        entry["footSlideFlag"] = max(fs["left"]["targetCm"], fs["right"]["targetCm"]) > max_drift
        report["clips"].append(entry)
        done[c["name"]] = entry
        state.log(f"  {c['name']:<18} {len(frames_t):>3} fr {duration:5.2f} s  speed {met['rootSpeedMps']:.2f} m/s  "
                  f"seam {entry['loopSeamDeg']:.2f} deg  eye {entry['eyeHeightM']:.2f} m  slide L {fs['left']['targetCm']} cm (src {fs['left']['sourceCm']}) "
                  f"R {fs['right']['targetCm']} cm (src {fs['right']['sourceCm']}){'  FOOT SLIDE' if entry['footSlideFlag'] else ''}")
        state.log(f"      joint angle error (deg): {entry['jointAngleErrDeg']}")

    # Drop the source, keep only the baked target rig; export one animation per NLA track.
    src_actions = {a for a in bpy.data.actions if a.name not in {c["name"] for c in spec["clips"]}}
    for src in src_objects:
        bpy.data.objects.remove(src, do_unlink=True)
    for a in src_actions:
        bpy.data.actions.remove(a)
    scene.render.fps = int(spec["sampleFps"])
    scene.frame_start = 0
    scene.frame_end = max(e["frames"] - 1 for e in report["clips"])
    tgt.animation_data.action = None
    for pb in tgt.pose.bones:
        pb.location = (0, 0, 0)
        pb.rotation_quaternion = (1, 0, 0, 0)

    out_glb = os.path.join(WORK_DIR, f"{set_id}.export.glb")
    for o in scene.objects:
        o.select_set(o == tgt)
    bpy.context.view_layer.objects.active = tgt
    bpy.ops.export_scene.gltf(
        filepath=out_glb,
        export_format="GLB",
        use_selection=True,
        export_yup=True,
        export_animations=True,
        export_animation_mode="NLA_TRACKS",
        export_force_sampling=True,
        export_frame_step=1,
        export_optimize_animation_size=True,
        export_anim_slide_to_zero=True,
        export_reset_pose_bones=True,
        export_skins=False,
        export_morph=False,
        export_materials="NONE",
        export_cameras=False,
        export_lights=False,
        export_extras=False,
    )
    if not os.path.exists(out_glb):
        raise RuntimeError("glTF exporter wrote no file")
    blend = os.path.join(WORK_DIR, f"{set_id}.blend")
    bpy.ops.wm.save_as_mainfile(filepath=blend, copy=True, compress=True)
    report_path = os.path.join(WORK_DIR, f"{set_id}.retarget.json")
    state.write_json(report_path, report)
    state.log(f"  exported {state.rel(out_glb)} ({os.path.getsize(out_glb) / 1024:.0f} KB), {len(report['clips'])} clips")

    step_key = os.environ.get("PIPELINE_STEP_KEY")
    step_hash = os.environ.get("PIPELINE_INPUTS_HASH")
    if step_key and step_hash:
        outputs = {state.rel(p): state.describe_output(p) for p in (out_glb, blend, report_path)}
        state.mark_done(step_key, step_hash, outputs=outputs,
                        info={"clips": [c["name"] for c in report["clips"]], "legScale": report["legScale"]})
    state.log(f"{STEP}: {set_id} OK")


try:
    main()
except Exception as exc:
    state.log(f"{STEP} FAILED: {exc}")
    raise
