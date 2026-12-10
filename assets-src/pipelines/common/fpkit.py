"""ART-09 rig kit for the first-person drill clips (Blender): FK/IK on the hero rig, pose blending, baking.

Everything is computed with mathutils (no constraints, no bake operator), like 30_retarget_anim.py, whose helpers
this module re-implements (30 runs its main at import, so it cannot be imported).

Conventions (Blender armature space, the hero rig at the origin): Z up, the character faces -Y, the character's
left is +X. Gun frame: origin at the pan, muzzle toward -Y, lock on -X (common/gungen.py). A "gun matrix" is
T(pos) @ Rz(yaw left) @ Rx(-pitch up) @ Ry(roll): positive pitch raises the muzzle, positive yaw turns the muzzle toward
the character's left (+X), positive roll cants the gun's top toward the character's left.
"""
import math

import bpy  # noqa: F401
from mathutils import Matrix, Quaternion, Vector

PROP_BONES = ["prop_gun", "prop_rammer", "prop_cock", "prop_frizzen"]
ARM_BONES = {
    "L": ["LeftShoulder", "LeftArm", "LeftForeArm", "LeftHand"],
    "R": ["RightShoulder", "RightArm", "RightForeArm", "RightHand"],
}
FINGERS = ["Index", "Middle", "Ring", "Pinky", "Thumb"]


def finger_bones(side):
    p = "Left" if side == "L" else "Right"
    return [f"{p}Hand{f}{i}" for f in FINGERS for i in (1, 2, 3)]


def rot_about(point, quat):
    return Matrix.Translation(point) @ quat.to_matrix().to_4x4() @ Matrix.Translation(-point)


def signed_angle(a, b, axis):
    a = a - axis * a.dot(axis)
    b = b - axis * b.dot(axis)
    if a.length < 1e-6 or b.length < 1e-6:
        return 0.0
    a.normalize()
    b.normalize()
    return math.atan2(axis.dot(a.cross(b)), max(-1.0, min(1.0, a.dot(b))))


def smoothstep(u):
    u = max(0.0, min(1.0, u))
    return u * u * (3 - 2 * u)


EASES = {
    "smooth": smoothstep,
    "linear": lambda u: max(0.0, min(1.0, u)),
    "in": lambda u: max(0.0, min(1.0, u)) ** 2,
    "out": lambda u: 1 - (1 - max(0.0, min(1.0, u))) ** 2,
    "snap": lambda u: 1 - (1 - max(0.0, min(1.0, u))) ** 3,
    "hold": lambda u: 0.0 if u < 1.0 else 1.0,
}


def gun_matrix(pos, rot):
    """pos (x, y, z); rot [pitchUpDeg, yawLeftDeg, rollDeg]."""
    pitch, yaw, roll = (math.radians(a) for a in rot)
    return (Matrix.Translation(Vector(pos)) @ Matrix.Rotation(yaw, 4, "Z") @ Matrix.Rotation(-pitch, 4, "X")
            @ Matrix.Rotation(roll, 4, "Y"))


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


class Rig:
    def __init__(self, tgt):
        self.tgt = tgt
        bones = list(tgt.data.bones)

        def depth(b):
            d = 0
            while b.parent:
                b, d = b.parent, d + 1
            return d

        self.order = sorted(bones, key=depth)
        self.rl = {b.name: (b.parent.matrix_local.inverted() @ b.matrix_local if b.parent else b.matrix_local.copy())
                   for b in bones}
        self.curl_sign = {}
        self.seg = {}

    # --- FK ------------------------------------------------------------------------------
    def identity_basis(self):
        return {b.name: Matrix.Identity(4) for b in self.order}

    def fk(self, basis):
        posed = {}
        for b in self.order:
            pp = posed[b.parent.name] if b.parent else Matrix.Identity(4)
            posed[b.name] = pp @ self.rl[b.name] @ basis[b.name]
        return posed

    def set_posed(self, fr, name, M):
        b = self.tgt.data.bones[name]
        pp = fr["posed"][b.parent.name] if b.parent else Matrix.Identity(4)
        fr["basis"][name] = self.rl[name].inverted() @ pp.inverted() @ M

    def refresh(self, fr):
        fr["posed"] = self.fk(fr["basis"])

    def seg_len(self, a, b):
        key = (a, b)
        if key not in self.seg:
            self.seg[key] = (self.tgt.data.bones[b].head_local - self.tgt.data.bones[a].head_local).length
        return self.seg[key]

    def rest_head(self, name):
        return self.tgt.data.bones[name].head_local.copy()

    # --- hand frames -----------------------------------------------------------------------
    def palm(self, posed, side):
        p = "Left" if side == "L" else "Right"
        a = posed[f"{p}HandIndex1"].to_translation()
        b = posed[f"{p}HandPinky1"].to_translation()
        w = posed[f"{p}Hand"].to_translation()
        m = posed[f"{p}HandMiddle1"].to_translation()
        n = (b - a).cross(m - w) if side == "L" else (m - w).cross(b - a)
        return n.normalized(), (m - w).normalized()

    def aim_chain(self, fr, upper, lower, end, K, A):
        posed = fr["posed"]
        H = posed[upper].to_translation()
        old = (posed[lower].to_translation() - H).normalized()
        q = old.rotation_difference((K - H).normalized())
        self.set_posed(fr, upper, rot_about(H, q) @ posed[upper])
        self.refresh(fr)
        posed = fr["posed"]
        Kc = posed[lower].to_translation()
        old = (posed[end].to_translation() - Kc).normalized()
        q = old.rotation_difference((A - Kc).normalized())
        self.set_posed(fr, lower, rot_about(Kc, q) @ posed[lower])
        self.refresh(fr)

    def solve_arm(self, fr, side, W, d, n, pole, reach_shrug=0.12, twist_share=0.6):
        """Wrist at W, hand direction d (wrist to middle knuckle), palm normal n, elbow toward `pole` (armature space)."""
        p = "Left" if side == "L" else "Right"
        sh, arm, fore, hand = (f"{p}Shoulder", f"{p}Arm", f"{p}ForeArm", f"{p}Hand")
        posed = fr["posed"]
        S0 = posed[arm].to_translation()
        # protract / elevate the clavicle a little toward the target (the shoulder moves with the reach)
        C = posed[sh].to_translation()
        to = W - S0
        reach = self.seg_len(arm, fore) + self.seg_len(fore, hand)
        pull = max(0.0, to.length - reach * 0.78) * reach_shrug * 3.0
        pull = min(pull, 0.05)
        tgt_s = S0 + to.normalized() * pull
        old = (S0 - C).normalized()
        new = (tgt_s - C).normalized()
        if pull > 1e-5:
            self.set_posed(fr, sh, rot_about(C, old.rotation_difference(new)) @ posed[sh])
            self.refresh(fr)
        posed = fr["posed"]
        S = posed[arm].to_translation()
        K = two_bone(S, W, self.seg_len(arm, fore), self.seg_len(fore, hand), pole)
        self.aim_chain(fr, arm, fore, hand, K, W)
        posed = fr["posed"]
        # hand orientation: fingers along d, palm facing n
        n0, d0 = self.palm(posed, side)
        Wp = posed[hand].to_translation()
        self.set_posed(fr, hand, rot_about(Wp, d0.rotation_difference(d)) @ posed[hand])
        self.refresh(fr)
        posed = fr["posed"]
        n1, d1 = self.palm(posed, side)
        ang = signed_angle(n1, n, d1)
        self.set_posed(fr, hand, rot_about(Wp, Quaternion(d1, ang)) @ posed[hand])
        self.refresh(fr)
        posed = fr["posed"]
        # share the roll with the forearm so the wrist does not take all of it
        if twist_share > 0:
            qf = posed[fore].to_quaternion()
            qh = posed[hand].to_quaternion()
            rel = qf.inverted() @ qh
            tw = 2.0 * math.atan2(rel.y, rel.w)
            if tw > math.pi:
                tw -= 2 * math.pi
            if tw < -math.pi:
                tw += 2 * math.pi
            Hh = posed[hand].copy()
            E = posed[fore].to_translation()
            axis = (Wp - E).normalized()
            self.set_posed(fr, fore, rot_about(E, Quaternion(axis, tw * twist_share)) @ posed[fore])
            self.refresh(fr)
            # restore the hand's world orientation
            Hn = Hh.copy()
            self.set_posed(fr, hand, Hn)
            self.refresh(fr)

    def curl(self, fr, side, fingers, thumb):
        """fingers: {name: [a, b, c]} degrees (Index, Middle, Ring, Pinky); thumb: [a, b, c]."""
        p = "Left" if side == "L" else "Right"
        basis = fr["basis"]
        for f in FINGERS:
            names = [f"{p}Hand{f}{i}" for i in (1, 2, 3)]
            if not all(n in self.tgt.data.bones for n in names):
                continue
            key = names[0]
            if key not in self.curl_sign:
                posed = fr["posed"]
                nrm, _ = self.palm(posed, side)
                tip0 = posed[names[2]] @ Vector((0, self.tgt.data.bones[names[2]].length, 0))
                b = basis[names[0]].copy()
                basis[names[0]] = b @ Quaternion((1, 0, 0), math.radians(20)).to_matrix().to_4x4()
                p2 = self.fk(basis)
                tip1 = p2[names[2]] @ Vector((0, self.tgt.data.bones[names[2]].length, 0))
                basis[names[0]] = b
                self.curl_sign[key] = 1.0 if (tip1 - tip0).dot(nrm) > 0 else -1.0
            angs = thumb if f == "Thumb" else fingers.get(f, fingers.get("default", [0, 0, 0]))
            for nme, a in zip(names, angs):
                basis[nme] = basis[nme] @ Quaternion((1, 0, 0), self.curl_sign[key] * math.radians(a)).to_matrix().to_4x4()
        self.refresh(fr)


def add_prop_bones(arm):
    """Four free bones for the gun, the ramrod, the cock and the frizzen (rest: identity at the armature origin).
    prop_gun hangs on Root; the others on prop_gun. Tracks on them carry full gun-frame transforms."""
    prev = bpy.context.view_layer.objects.active
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    eb = arm.data.edit_bones
    root = eb.get("Root")
    for name in PROP_BONES:
        if name in eb:
            continue
        b = eb.new(name)
        b.head = (0, 0, 0)
        b.tail = (0, 0.1, 0)
        b.roll = 0.0
        b.parent = root if name == "prop_gun" else eb["prop_gun"]
        b.use_connect = False
    bpy.ops.object.mode_set(mode="OBJECT")
    for pb in arm.pose.bones:
        pb.rotation_mode = "QUATERNION"
    bpy.context.view_layer.objects.active = prev
