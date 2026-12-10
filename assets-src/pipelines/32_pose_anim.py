"""32_pose_anim.py: ART-10b seated and fallen pose clips on the hero rig (Blender, headless). Own work, no source clip.

  blender -b --factory-startup -noaudio --python-exit-code 1 --python assets-src/pipelines/32_pose_anim.py -- \
      [--only clip,clip] [--no-export] [--no-render] [--horse]

Input:  specs/pose/loco_pose.json (clip list: name, duration, loop), the hero rig (work/characters/hero_m.export.blend),
        work/horse/horse.blend for the mounted preview (34_horse_build.py)
Output: work/anim/loco_pose.export.glb   rig nodes and one animation per clip, no mesh (like loco_base)
        work/anim/loco_pose.retarget.json   per clip duration, frames, seam, so 75_optimize_anim.mjs can read the set
        work/anim/loco_pose.blend, work/anim/prev/*.png   check frames (tools/pose_sheet.mjs composes them)

Method: a pose is a small set of numbers (pelvis move and turn, spine and neck bend, a wrist target and hand direction per arm,
an ankle target per leg, each target either fixed in the armature frame or carried by the pelvis). Per frame the keys are blended
(smoothstep, or a cyclic Hermite for loops), then the rig is solved with the ART-09 kit (common/fpkit.py): pelvis, spine and neck
rotate about their own heads, two-bone IK for the arms (hand direction and palm) and the legs (foot on a point), fingers curl.
Clips are authored on the character at the origin: the Root is the seat (riding, boat) or the ground (collapse). Armature axes:
Z up, the character faces -Y, its left is +X."""
import json
import math
import os
import sys

sys.dont_write_bytecode = True
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import bpy  # noqa: E402
from mathutils import Euler, Matrix, Quaternion, Vector  # noqa: E402

from common import state  # noqa: E402
from common.fpkit import Rig, rot_about, smoothstep, two_bone  # noqa: E402

STEP = "32_pose_anim"
WORK = os.path.join(state.ASSETS_SRC, "work", "anim")
FPS = 30
SEAT_HIPS_Z = -0.841   # Hips head from 0.941 to 0.10: the Root plane is the seat surface (ischium about 9 mm below it)

RELAXED = {"fingers": [16, 22, 14], "thumb": [10, 8, 6]}
WRAP = {"fingers": [58, 72, 52], "thumb": [22, 16, 10]}
OPEN = {"fingers": [4, 6, 4], "thumb": [4, 4, 4]}


# ---------------------------------------------------------------- pose data
def V(*a):
    return [float(x) for x in a]


def arm(W, d, n, pole, curl=0.2, follow=1.0):
    return {"W": V(*W), "d": V(*d), "n": V(*n), "pole": V(*pole), "curl": [curl], "follow": [follow]}


def leg(A, pole, fd, follow=0.0):
    return {"A": V(*A), "pole": V(*pole), "fd": V(*fd), "follow": [follow]}


def mirror(v):
    return [-v[0], v[1], v[2]]


def arm_pair(L, **kw):
    """Left arm spec (dict of tuples) and its mirror for the right."""
    r = {k: (mirror(v) if k in ("W", "d", "n", "pole") else v) for k, v in L.items()}
    return arm(**L, **kw), arm(**r, **kw)


def pose(hips=(0, 0, 0), hrot=(0, 0, 0), spine=(0, 0, 0), neck=(0, 0, 0), L=None, R=None, legL=None, legR=None):
    return {"hips": V(*hips), "hrot": V(*hrot), "spine": V(*spine), "neck": V(*neck), "L": L, "R": R, "legL": legL, "legR": legR}


def hang_arms(curl=0.15, follow=1.0, spread=0.0, fwd=0.0, up=0.0):
    """Arms hanging from the shoulders (wrist near the thigh), optionally spread or raised."""
    L = dict(W=(0.27 + spread, -0.03 + fwd, 0.93 + up), d=(0.1, -0.25, -1), n=(-1, -0.1, 0), pole=(0.5, 0.7, -0.5))
    R = dict(W=(-0.27 - spread, -0.03 + fwd, 0.93 + up), d=(-0.1, -0.25, -1), n=(1, -0.1, 0), pole=(-0.5, 0.7, -0.5))
    return arm(**L, curl=curl, follow=follow), arm(**R, curl=curl, follow=follow)


def stand_legs(width=0.195, follow=0.0):
    a = leg((width, -0.017, 0.072), (0.05, -1, 0), (0.0, -0.9, -0.45), follow)
    b = leg((-width, -0.017, 0.072), (-0.05, -1, 0), (0.0, -0.9, -0.45), follow)
    return a, b


def flat(p):
    """Pose -> {path: [floats]} (leaves only)."""
    out = {}

    def walk(prefix, v):
        if isinstance(v, dict):
            for k, x in v.items():
                walk(prefix + (k,), x)
        elif v is not None:
            out[prefix] = list(v)
    walk((), p)
    return out


def unflat(f):
    out = {}
    for path, v in f.items():
        d = out
        for k in path[:-1]:
            d = d.setdefault(k, {})
        d[path[-1]] = v
    for k in ("L", "R", "legL", "legR"):
        out.setdefault(k, None)
    return out


def blend(pa, pb, u):
    fa, fb = flat(pa), flat(pb)
    out = {}
    for k in fa.keys() | fb.keys():
        a = fa.get(k, fb.get(k))
        b = fb.get(k, fa.get(k))
        out[k] = [x + (y - x) * u for x, y in zip(a, b)]
    return unflat(out)


def hermite(keys, t, period):
    """Cyclic Hermite through [(time, pose)], times in [0, period); finite-difference tangents."""
    n = len(keys)
    times = [k[0] for k in keys]
    flats = [flat(k[1]) for k in keys]
    t = t % period
    i = max(j for j in range(n) if times[j] <= t + 1e-9)
    j = (i + 1) % n
    t0 = times[i]
    t1 = times[j] + (period if j <= i else 0.0)
    if t < t0 - 1e-9:
        t += period
    h = t1 - t0
    u = (t - t0) / h
    h00, h10, h01, h11 = 2 * u ** 3 - 3 * u ** 2 + 1, u ** 3 - 2 * u ** 2 + u, -2 * u ** 3 + 3 * u ** 2, u ** 3 - u ** 2
    out = {}
    keys_all = set().union(*[set(f) for f in flats])
    for k in keys_all:
        def val(idx):
            return flats[idx % n].get(k, flats[i].get(k))

        def tan(idx):
            tp = times[(idx - 1) % n] - (period if idx == 0 else 0.0)
            tn = times[(idx + 1) % n] + (period if idx == n - 1 else 0.0)
            vp, vn = val(idx - 1), val(idx + 1)
            return [(b - a) / (tn - tp) for a, b in zip(vp, vn)]
        p0, p1, m0, m1 = val(i), val(j), tan(i), tan(j)
        out[k] = [h00 * a + h10 * h * ma + h01 * b + h11 * h * mb for a, b, ma, mb in zip(p0, p1, m0, m1)]
    return unflat(out)


def linear_keys(keys, t):
    """Smoothstep between non-cyclic keys [(time, pose)] (holds the last pose)."""
    if t <= keys[0][0]:
        return keys[0][1]
    for (t0, pa), (t1, pb) in zip(keys, keys[1:]):
        if t <= t1:
            return blend(pa, pb, smoothstep((t - t0) / (t1 - t0)))
    return keys[-1][1]


# ---------------------------------------------------------------- the solver
def rot_quat(deg):
    return Euler(tuple(math.radians(a) for a in (deg[0], deg[1], deg[2])), "XYZ").to_quaternion()


BONE_R = [("Hips", 0.14), ("Spine", 0.14), ("Spine1", 0.14), ("Spine2", 0.13), ("Neck", 0.06), ("Head", 0.10),
          ("Shoulder", 0.05), ("ForeArm", 0.045), ("Arm", 0.05), ("Hand", 0.035), ("UpLeg", 0.08), ("Leg", 0.055),
          ("Foot", 0.04), ("ToeBase", 0.0), ("Buttock", 0.08)]


def ground_min(rig, posed):
    lo = 1e9
    for b in rig.order:
        n = b.name
        if n.startswith(("Left", "Right")) and any(s in n for s in ("Breast", "Orbicularis", "Eye", "Lid", "Cheek", "Brow")):
            continue
        r = None
        base = n.replace("Left", "").replace("Right", "")
        if base in ("Hips", "Spine", "Spine1", "Spine2", "Neck", "Head", "Shoulder", "Arm", "ForeArm", "UpLeg", "Leg", "Foot", "ToeBase", "Buttock"):
            r = dict(BONE_R)[base]
        elif base.startswith("Hand") and not base[4:]:
            r = 0.035
        if r is None:
            continue
        M = posed[n]
        for p in (M.to_translation(), M @ Vector((0, b.length, 0))):
            lo = min(lo, p.z - r)
    return lo


class Solver:
    def __init__(self, arm_obj):
        self.rig = Rig(arm_obj)
        self.rest = self.rig.fk(self.rig.identity_basis())
        self.rest_hips = self.rest["Hips"]

    def solve(self, P, ground=False):
        fr = self._solve(P)
        if ground:
            for _ in range(2):
                lift = -ground_min(self.rig, fr["posed"])
                if lift > 5e-4:
                    P = dict(P)
                    P["hips"] = [P["hips"][0], P["hips"][1], P["hips"][2] + lift]
                    fr = self._solve(P)
        return fr

    def _solve(self, P):
        rig = self.rig
        fr = {"basis": rig.identity_basis()}
        rig.refresh(fr)
        posed = fr["posed"]
        H0 = posed["Hips"].to_translation()
        hips_t = Vector(P["hips"])
        q = rot_quat(P["hrot"])
        rig.set_posed(fr, "Hips", Matrix.Translation(hips_t) @ rot_about(H0, q) @ posed["Hips"])
        rig.refresh(fr)
        for names, tot, split in ((("Spine", "Spine1", "Spine2"), P["spine"], (0.3, 0.35, 0.35)), (("Neck", "Head"), P["neck"], (0.45, 0.55))):
            for nm, f in zip(names, split):
                p = fr["posed"][nm].to_translation()
                rig.set_posed(fr, nm, rot_about(p, rot_quat([a * f for a in tot])) @ fr["posed"][nm])
                rig.refresh(fr)
        Mh = fr["posed"]["Hips"] @ self.rest_hips.inverted()
        R3 = Mh.to_3x3()
        for side, key in (("L", "L"), ("R", "R")):
            s = P.get(key)
            if not s:
                continue
            f = s["follow"][0]
            W = Vector(s["W"]).lerp(Mh @ Vector(s["W"]), f)
            d = Vector(s["d"]).normalized().lerp(R3 @ Vector(s["d"]).normalized(), f).normalized()
            n = Vector(s["n"]).normalized().lerp(R3 @ Vector(s["n"]).normalized(), f).normalized()
            pole = Vector(s["pole"]).normalized().lerp(R3 @ Vector(s["pole"]).normalized(), f).normalized()
            rig.solve_arm(fr, side, W, d, n, pole, reach_shrug=0.12)
            c = max(0.0, min(1.0, s["curl"][0]))
            fing = [a + (b - a) * c for a, b in zip(RELAXED["fingers"], WRAP["fingers"])]
            th = [a + (b - a) * c for a, b in zip(RELAXED["thumb"], WRAP["thumb"])]
            rig.curl(fr, side, {"default": fing, "Index": [x * 0.85 for x in fing]}, th)
        for side, key in (("L", "legL"), ("R", "legR")):
            s = P.get(key)
            if not s:
                continue
            p = "Left" if side == "L" else "Right"
            f = s["follow"][0]
            A = Vector(s["A"]).lerp(Mh @ Vector(s["A"]), f)
            pole = Vector(s["pole"]).normalized().lerp(R3 @ Vector(s["pole"]).normalized(), f).normalized()
            fd = Vector(s["fd"]).normalized().lerp(R3 @ Vector(s["fd"]).normalized(), f).normalized()
            up, lo, ft, toe = f"{p}UpLeg", f"{p}Leg", f"{p}Foot", f"{p}ToeBase"
            H = fr["posed"][up].to_translation()
            K = two_bone(H, A, rig.seg_len(up, lo), rig.seg_len(lo, ft), pole)
            rig.aim_chain(fr, up, lo, ft, K, A)
            posed = fr["posed"]
            Ap = posed[ft].to_translation()
            cur = (posed[toe].to_translation() - Ap).normalized()
            rig.set_posed(fr, ft, rot_about(Ap, cur.rotation_difference(fd)) @ posed[ft])
            rig.refresh(fr)
        return fr


# ---------------------------------------------------------------- the clips
def ride_base(lean=0.0):
    L, R = arm_pair(dict(W=(0.13, -0.40, 0.31), d=(-0.15, -0.9, -0.4), n=(-1, 0, 0.1), pole=(0.5, 0.4, -0.7)), curl=0.85, follow=0.0)
    legL = leg((0.27, 0.03, -0.62), (0.35, -0.9, 0.15), (0.1, -0.6, -0.55))
    legR = leg((-0.27, 0.03, -0.62), (-0.35, -0.9, 0.15), (-0.1, -0.6, -0.55))
    return pose(hips=(0, 0.0, SEAT_HIPS_Z), hrot=(0, 0, 0), spine=(3 + lean, 0, 0), neck=(-2, 0, 0), L=L, R=R, legL=legL, legR=legR)


def clip_ride_idle(t, T):
    ph = 2 * math.pi * t / T
    p = ride_base()
    p["spine"] = [3 + 0.9 * math.sin(ph), 0.6 * math.sin(ph + 1.2), 0.0]
    p["hips"][2] += 0.003 * math.sin(ph)
    p["neck"] = [-2 - 0.8 * math.sin(ph), 0, 2.0 * math.sin(ph * 0.5 + 0.7)]
    p["hips"] = list(p["hips"])
    return p


def clip_ride_gait(t, T):
    """One stride cycle: the pelvis absorbs two bounces (trot beat), rocks and sways once; the hands stay."""
    ph = 2 * math.pi * t / T
    p = ride_base()
    p["hips"] = [0.008 * math.sin(ph), 0.0, SEAT_HIPS_Z + 0.014 * math.sin(2 * ph + 0.4)]
    p["hrot"] = [-3.0 * math.sin(2 * ph + 1.1), 0.0, 2.0 * math.sin(ph + 0.3)]
    p["spine"] = [4 + 2.2 * math.sin(2 * ph + 1.9), 1.6 * math.sin(ph), -2.0 * math.sin(ph + 0.3)]
    p["neck"] = [-3 + 2.0 * math.sin(2 * ph + 1.4), 0, 1.5 * math.sin(ph + 0.9)]
    return p


def clip_ride_gallop(t, T):
    """Two-point seat: pelvis up and back, trunk and hands forward, one gather-and-reach per stride."""
    ph = 2 * math.pi * t / T
    p = ride_base()
    p["hips"] = [0.0, 0.11, SEAT_HIPS_Z + 0.075 + 0.018 * math.sin(ph)]
    p["hrot"] = [14 + 2.5 * math.sin(ph + 0.5), 0.0, 0.0]
    p["spine"] = [12 + 3.0 * math.sin(ph + 0.9), 0, 0]
    p["neck"] = [-20 + 2.0 * math.sin(ph + 1.5), 0, 0]
    L, R = arm_pair(dict(W=(0.13, -0.43, 0.35), d=(-0.15, -0.9, -0.35), n=(-1, 0, 0.1), pole=(0.5, 0.4, -0.7)), curl=0.85, follow=0.0)
    p["L"], p["R"] = L, R
    return p


ROW_PATH = [  # (u, spine lean deg, hand y, hand z): catch, drive, finish, release, recovery
    (0.00, 26.0, -0.60, 0.20),
    (0.14, 15.0, -0.52, 0.23),
    (0.30, 0.0, -0.38, 0.29),
    (0.43, -15.0, -0.22, 0.36),
    (0.52, -14.0, -0.23, 0.31),
    (0.75, 10.0, -0.46, 0.265),
]


def row_pose(lean, hy, hz, sway=0.0, hx=0.15):
    L, R = arm_pair(dict(W=(hx, hy, hz), d=(-0.2, -0.9, -0.3), n=(0.1, -0.3, -0.9), pole=(0.8, 0.5, 0.1)), curl=0.9, follow=0.0)
    legL = leg((0.17, -0.52, -0.36), (0.2, -0.4, 1.0), (0.0, -0.8, 0.25))
    legR = leg((-0.17, -0.52, -0.36), (-0.2, -0.4, 1.0), (0.0, -0.8, 0.25))
    return pose(hips=(0.0, 0.0, SEAT_HIPS_Z), hrot=(lean * 0.45, 0, sway), spine=(lean * 0.55, 0, 0), neck=(-lean * 0.35, 0, 0), L=L, R=R, legL=legL, legR=legR)


def clip_row_stroke(t, T):
    keys = [(u * T, row_pose(lean, hy, hz)) for u, lean, hy, hz in ROW_PATH]
    return hermite(keys, t, T)


def clip_sit_boat(t, T):
    ph = 2 * math.pi * t / T
    L, R = arm_pair(dict(W=(0.17, -0.37, 0.19), d=(-0.1, -0.9, -0.4), n=(0, 0, -1), pole=(0.6, 0.5, -0.2)), curl=0.35, follow=0.0)
    legL = leg((0.17, -0.42, -0.33), (0.15, -1, 0.3), (0, -0.95, -0.1))
    legR = leg((-0.17, -0.42, -0.33), (-0.15, -1, 0.3), (0, -0.95, -0.1))
    return pose(hips=(0.0, 0.0, SEAT_HIPS_Z), hrot=(2, 0, 1.0 * math.sin(ph)), spine=(6 + 1.2 * math.sin(ph), 1.0 * math.sin(ph + 0.8), 0.0),
                neck=(-4, 0, 7 * math.sin(ph * 0.5)), L=L, R=R, legL=legL, legR=legR)


# heat collapse: weary stand, sway with a hand to the brow, knees go, kneel, slump, topple to the left, lie
def collapse_key(name):
    hangL, hangR = hang_arms(curl=0.12)
    sL, sR = stand_legs()
    if name == "stand":
        return pose(spine=(9, 0, 0), neck=(14, 0, 0), L=hangL, R=hangR, legL=sL, legR=sR)
    if name == "sway":
        brow = arm(W=(-0.10, -0.33, 1.64), d=(0.5, -0.1, 0.85), n=(0.2, 0.9, 0), pole=(-0.8, 0.2, 0.2), curl=0.2, follow=1.0)
        la, lb = stand_legs(0.23)
        return pose(hips=(0.05, -0.02, -0.03), hrot=(4, 3, 7), spine=(15, 4, -3), neck=(18, 6, -2), L=hang_arms(0.12, spread=0.08)[0], R=brow, legL=la, legR=lb)
    if name == "buckle":
        la = leg((0.24, 0.12, 0.072), (0.05, -1, 0), (0.0, -0.9, -0.45))
        lb = leg((-0.24, 0.12, 0.072), (-0.05, -1, 0), (0.0, -0.9, -0.45))
        Lw = arm(W=(0.60, -0.15, 1.02), d=(1, -0.2, -0.2), n=(0, 0, -1), pole=(0.3, 0.6, 0.0), curl=0.1, follow=1.0)
        Rw = arm(W=(-0.40, -0.40, 1.25), d=(-0.3, -0.6, -0.5), n=(0.6, 0.2, 0.7), pole=(-0.6, 0.6, 0.2), curl=0.3, follow=1.0)
        return pose(hips=(0.03, -0.02, -0.26), hrot=(10, 0, 5), spine=(22, 3, -4), neck=(26, 5, 0), L=Lw, R=Rw, legL=la, legR=lb)
    if name == "kneel":
        la = leg((0.12, 0.40, 0.07), (0.05, -1, 0), (0.0, 0.9, -0.2))
        lb = leg((-0.12, 0.40, 0.07), (-0.05, -1, 0), (0.0, 0.9, -0.2))
        h = arm(W=(0.24, -0.42, 0.55), d=(0, -0.4, -1), n=(-1, 0, 0), pole=(0.5, 0.8, 0.0), curl=0.1, follow=1.0)
        h2 = arm(W=(-0.24, -0.42, 0.55), d=(0, -0.4, -1), n=(1, 0, 0), pole=(-0.5, 0.8, 0.0), curl=0.1, follow=1.0)
        return pose(hips=(0.0, 0.0, -0.49), hrot=(6, 0, 0), spine=(32, 0, 2), neck=(24, 0, 0), L=h, R=h2, legL=la, legR=lb)
    if name == "tip":
        la = leg((0.14, 0.40, 0.07), (0.05, -1, 0), (0.0, 0.9, -0.2))
        lb = leg((-0.12, 0.40, 0.07), (-0.05, -1, 0), (0.0, 0.9, -0.2))
        Lh = arm(W=(0.30, -0.45, 0.90), d=(0.2, -0.5, -1), n=(-1, 0, 0), pole=(0.6, 0.6, 0.0), curl=0.1, follow=1.0)
        Rh = arm(W=(-0.18, -0.38, 1.12), d=(-0.3, -0.6, -0.7), n=(0.6, 0.3, 0.6), pole=(-0.6, 0.6, 0.1), curl=0.2, follow=1.0)
        return pose(hips=(0.14, 0.0, -0.58), hrot=(10, 6, 28), spine=(25, 0, 6), neck=(20, 0, 8), L=Lh, R=Rh, legL=la, legR=lb)
    if name == "lie":
        return lie_pose()
    raise KeyError(name)


def lie_pose(breath=0.0):
    la = leg((0.17, -0.22, 0.52), (0.15, -1, 0.1), (0.0, -0.85, -0.5), follow=1.0)
    lb = leg((-0.17, -0.38, 0.62), (-0.15, -1, 0.3), (0.0, -0.85, -0.5), follow=1.0)
    Lh = arm(W=(0.24, -0.42, 1.34), d=(0.2, -0.7, 0.4), n=(-0.4, 0.4, 0.8), pole=(0.8, 0.4, 0.2), curl=0.15, follow=1.0)
    Rh = arm(W=(-0.18, -0.40, 1.14), d=(-0.3, -0.9, -0.3), n=(0.5, 0.3, 0.8), pole=(-0.6, 0.6, 0.2), curl=0.2, follow=1.0)
    return pose(hips=(0.18, 0.0, 0.0), hrot=(12, 90, 6), spine=(14 + breath, 0, 8), neck=(16, 0, 14), L=Lh, R=Rh, legL=la, legR=lb)


def clip_collapse(t, T):
    times = [0.0, 0.70, 1.45, 2.05, 2.55, 3.30, T]
    names = ["stand", "sway", "buckle", "kneel", "tip", "lie", "lie"]
    keys = list(zip(times, [collapse_key(n) for n in names]))
    return linear_keys(keys, t)


def clip_lie(t, T):
    ph = 2 * math.pi * t / T
    p = lie_pose(breath=1.3 * math.sin(ph))
    p["spine"] = [14 + 1.3 * math.sin(ph), 0.0, 8 + 0.6 * math.sin(ph)]
    p["neck"] = [16 + 0.6 * math.sin(ph + 0.4), 0.0, 14]
    return p


CLIPS = {
    "ride_seat_idle": (clip_ride_idle, False),
    "ride_seat_gait": (clip_ride_gait, False),
    "ride_seat_gallop": (clip_ride_gallop, False),
    "row_stroke": (clip_row_stroke, False),
    "sit_boat_idle": (clip_sit_boat, False),
    "collapse_heat": (clip_collapse, True),
    "lie_heat": (clip_lie, True),
}


# ---------------------------------------------------------------- baking and export
def animated_names(rig, all_frames):
    out = []
    for b in rig.order:
        n = b.name
        moved = False
        for frames in all_frames.values():
            for fr in frames:
                B = fr["basis"][n]
                ang = 2 * math.degrees(math.acos(min(1.0, abs(B.to_quaternion().w))))
                if B.to_translation().length > 5e-4 or ang > 0.05:
                    moved = True
                    break
            if moved:
                break
        if moved:
            out.append(n)
    return out


def write_action(arm_obj, name, frames, bone_names):
    act = bpy.data.actions.new(name)
    act.use_fake_user = True
    if arm_obj.animation_data is None:
        arm_obj.animation_data_create()
    arm_obj.animation_data.action = act
    if hasattr(arm_obj.animation_data, "action_slot") and arm_obj.animation_data.action_slot is None:
        slot = act.slots.new(id_type="OBJECT", name=arm_obj.name)
        arm_obj.animation_data.action_slot = slot
    n = len(frames)
    lin = bpy.types.Keyframe.bl_rna.properties["interpolation"].enum_items["LINEAR"].value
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
                fc = act.fcurve_ensure_for_datablock(arm_obj, path, index=k, group_name=bn)
                fc.keyframe_points.add(n)
                co = []
                for i in range(n):
                    co += [float(i), float(getter(i, k))]
                fc.keyframe_points.foreach_set("co", co)
                fc.keyframe_points.foreach_set("interpolation", [lin] * n)
                fc.update()
    arm_obj.animation_data.action = None
    track = arm_obj.animation_data.nla_tracks.new()
    track.name = name
    strip = track.strips.new(name, 0, act)
    strip.name = name


def seam_deg(frames, bones):
    worst = 0.0
    a, b = frames[0], frames[-1]
    for bn in bones:
        d = math.degrees(abs(a["basis"][bn].to_quaternion().rotation_difference(b["basis"][bn].to_quaternion()).angle))
        worst = max(worst, d)
    return worst


# ---------------------------------------------------------------- preview
def setup_preview(arm_obj, with_horse):
    sc = bpy.context.scene
    sc.render.engine = "BLENDER_WORKBENCH"
    sh = sc.display.shading
    sh.light = "STUDIO"
    sh.color_type = "OBJECT"
    sh.show_shadows = True
    sc.world = bpy.data.worlds.new("w")
    sc.world.color = (0.55, 0.6, 0.68)
    for o in bpy.data.objects:
        if o.type == "MESH":
            keep = "_LOD0_" in o.name and not o.name.endswith(("teeth", "tongue", "eyelashes", "eyebrows"))
            o.hide_render = not keep
            if keep:
                o.color = (0.78, 0.55, 0.42, 1) if o.name.endswith("body") or o.name.endswith("head") else (0.1, 0.1, 0.12, 1)
    props = []
    if with_horse:
        horse_blend = os.path.join(WORK, "..", "horse", "horse.blend")
        with bpy.data.libraries.load(horse_blend, link=False) as (src, dst):
            dst.objects = list(src.objects)
        for o in dst.objects:
            if o is None:
                continue
            bpy.context.scene.collection.objects.link(o)
            if o.type == "MESH":
                if not o.name.endswith("_LOD0"):
                    o.hide_render = True
                else:
                    o.color = (0.30, 0.15, 0.08, 1)
                    if "tack" in o.name:
                        o.color = (0.5, 0.3, 0.14, 1)
            props.append(o)
    return props


def add_box(name, size, loc, color):
    bpy.ops.mesh.primitive_cube_add(size=1.0, location=loc)
    o = bpy.context.active_object
    o.name = name
    o.scale = size
    o.color = color
    return o


def pose_scene(arm_obj, fr):
    for pb in arm_obj.pose.bones:
        pb.rotation_mode = "QUATERNION"
        B = fr["basis"].get(pb.name)
        if B is not None:
            pb.matrix_basis = B
    bpy.context.view_layer.update()


def render_sheet(arm_obj, name, frames, picks, cams, outdir, size):
    sc = bpy.context.scene
    os.makedirs(outdir, exist_ok=True)
    for k, idx in enumerate(picks):
        pose_scene(arm_obj, frames[idx])
        for tag, cam in cams.items():
            sc.camera = cam
            sc.render.resolution_x, sc.render.resolution_y = size
            sc.render.filepath = os.path.join(outdir, f"{name}__{k:02d}_{tag}.png")
            bpy.ops.render.render(write_still=True)


def compose(outdir, name, npicks, tags, size):
    import numpy as np
    w, h = size
    rows = []
    for k in range(npicks):
        row = []
        for tag in tags:
            im = bpy.data.images.load(os.path.join(outdir, f"{name}__{k:02d}_{tag}.png"))
            row.append(np.array(im.pixels[:], dtype=np.float32).reshape(h, w, 4))
            bpy.data.images.remove(im)
        rows.append(np.concatenate(row, axis=1))
    sheet = np.concatenate(rows[::-1], axis=0)   # image rows are bottom-up
    out = bpy.data.images.new(name, sheet.shape[1], sheet.shape[0])
    out.pixels.foreach_set(sheet.reshape(-1))
    out.filepath_raw = os.path.join(outdir, f"sheet_{name}.png")
    out.file_format = "PNG"
    out.save()
    bpy.data.images.remove(out)


def make_cams(spec_cams):
    sc = bpy.context.scene
    cams = {}
    for tag, c in spec_cams.items():
        d = bpy.data.cameras.new(tag)
        d.lens = c.get("lens", 50)
        o = bpy.data.objects.new(tag, d)
        sc.collection.objects.link(o)
        o.location = Vector(c["loc"])
        o.rotation_euler = (Vector(c["look"]) - o.location).to_track_quat("-Z", "Y").to_euler()
        cams[tag] = o
    return cams


def main():
    args = state.script_args()
    spec = state.read_json(os.path.join(state.SPECS_DIR, "pose", "loco_pose.json"))
    os.makedirs(WORK, exist_ok=True)
    bpy.ops.wm.open_mainfile(filepath=state.abspath(spec["target"]["blend"]))
    arm_obj = bpy.data.objects[spec["target"]["armature"]]
    arm_obj.name = "pose_rig"
    arm_obj.animation_data_clear()
    for a in list(bpy.data.actions):
        bpy.data.actions.remove(a)
    for pb in arm_obj.pose.bones:
        pb.rotation_mode = "QUATERNION"
        pb.location = (0, 0, 0)
        pb.rotation_quaternion = (1, 0, 0, 0)
        pb.scale = (1, 1, 1)
    solver = Solver(arm_obj)
    only = args.get("only")
    only = only.split(",") if isinstance(only, str) else None
    render = "no-render" not in args
    results, meta = {}, {}
    for c in spec["clips"]:
        name = c["name"]
        if only and name not in only:
            continue
        fn, oneshot = CLIPS[name]
        T = float(c["duration"])
        n = int(round(T * FPS))
        ground = bool(c.get("ground", False))
        frames = []
        for i in range(n + 1):
            P = fn(i / FPS if oneshot else T * i / n, T)
            fr = solver.solve(P, ground=ground)
            frames.append(fr)
        results[name] = frames
        def kn(fr):
            p = fr["posed"]
            h, k, a = (p[x].to_translation() for x in ("LeftUpLeg", "LeftLeg", "LeftFoot"))
            return math.degrees((h - k).angle(a - k))
        state.log(f"    left knee interior angle {kn(frames[0]):.0f} deg at start, {min(kn(f) for f in frames):.0f} to {max(kn(f) for f in frames):.0f} over the clip")
        meta[name] = {"duration": T, "frames": n + 1, "loop": bool(c.get("loop", not oneshot))}
        state.log(f"  {name}: {len(frames)} frames, {T:.2f} s")
    if render:
        with_horse = "horse" in args or any(k.startswith("ride") for k in results)
        # preview scene is set after solving so the horse and props are in place for the poses
        props = setup_preview(arm_obj, with_horse)
        ride = [n for n in results if n.startswith("ride")]
        boat = [n for n in results if n.startswith(("row", "sit"))]
        cams_all = {}
        if ride:
            arm_obj.matrix_world = Matrix.Translation((0, 0.05, 1.5)) @ Matrix.Rotation(math.pi, 4, "Z")
            cams = make_cams({"side": dict(loc=(4.2, 0.2, 1.55), look=(0, 0.1, 1.55), lens=62), "q": dict(loc=(2.6, 2.7, 2.35), look=(0, 0.2, 1.5), lens=55),
                              "front": dict(loc=(0.4, 3.6, 2.0), look=(0, 0.3, 1.5), lens=55)})
            for nme in ride:
                fr_ = results[nme]
                render_sheet(arm_obj, nme, fr_, [0, len(fr_) // 3], cams, os.path.join(WORK, "prev"), (460, 400))
                compose(os.path.join(WORK, "prev"), nme, 2, list(cams), (460, 400))
        for o in props:
            o.hide_render = True
        if boat:
            arm_obj.matrix_world = Matrix.Identity(4)
            add_box("thwart", (0.9, 0.28, 0.04), (0, 0.05, -0.021), (0.35, 0.25, 0.15, 1))
            add_box("floor", (1.6, 2.2, 0.03), (0, -0.7, -0.44), (0.25, 0.2, 0.15, 1))
            add_box("stretcher", (0.6, 0.05, 0.12), (0, -0.62, -0.32), (0.3, 0.22, 0.14, 1))
            cams = make_cams({"side": dict(loc=(3.4, -0.3, 0.55), look=(0, -0.3, 0.45), lens=55), "q": dict(loc=(-1.7, -2.2, 1.1), look=(0, -0.3, 0.45), lens=45),
                              "front": dict(loc=(0.3, -3.2, 0.9), look=(0, -0.3, 0.5), lens=50)})
            for nme in boat:
                fr_ = results[nme]
                picks = [0, len(fr_) // 4, len(fr_) // 2, (3 * len(fr_)) // 4] if nme == "row_stroke" else [0, len(fr_) // 2]
                render_sheet(arm_obj, nme, fr_, picks, cams, os.path.join(WORK, "prev"), (420, 360))
                compose(os.path.join(WORK, "prev"), nme, len(picks), list(cams), (420, 360))
        grd = [n for n in results if n.startswith(("collapse", "lie"))]
        if grd:
            arm_obj.matrix_world = Matrix.Identity(4)
            add_box("ground", (6.0, 6.0, 0.02), (0, 0, -0.01), (0.35, 0.3, 0.2, 1))
            cams = make_cams({"side": dict(loc=(3.6, -0.3, 1.0), look=(0, 0, 0.8), lens=50), "front": dict(loc=(0.4, -3.6, 1.2), look=(0, 0, 0.75), lens=50),
                              "top": dict(loc=(0.2, -0.5, 3.8), look=(0, 0, 0.0), lens=45)})
            for nme in grd:
                fr_ = results[nme]
                picks = [0, int(0.7 * FPS), int(1.45 * FPS), int(2.05 * FPS), int(2.55 * FPS), int(3.3 * FPS), len(fr_) - 1] if nme == "collapse_heat" else [0, len(fr_) // 2]
                picks = sorted({min(len(fr_) - 1, p) for p in picks})
                render_sheet(arm_obj, nme, fr_, picks, cams, os.path.join(WORK, "prev"), (380, 340))
                compose(os.path.join(WORK, "prev"), nme, len(picks), list(cams), (380, 340))
        arm_obj.matrix_world = Matrix.Identity(4)
    if "no-export" in args:
        state.log(f"{STEP} done (no export)")
        return
    bones = animated_names(solver.rig, results)
    for pb in arm_obj.pose.bones:
        pb.location = (0, 0, 0)
        pb.rotation_quaternion = (1, 0, 0, 0)
    for name, frames in results.items():
        write_action(arm_obj, name, frames, bones)
    sc = bpy.context.scene
    sc.render.fps = FPS
    sc.frame_start = 0
    sc.frame_end = max(len(f) for f in results.values()) - 1
    arm_obj.animation_data.action = None
    for o in sc.objects:
        o.select_set(o == arm_obj)
    bpy.context.view_layer.objects.active = arm_obj
    glb = os.path.join(WORK, "loco_pose.export.glb")
    bpy.ops.export_scene.gltf(
        filepath=glb, export_format="GLB", use_selection=True, export_yup=True, export_animations=True,
        export_animation_mode="NLA_TRACKS", export_force_sampling=True, export_frame_step=1,
        export_optimize_animation_size=True, export_anim_slide_to_zero=True, export_reset_pose_bones=True,
        export_skins=False, export_morph=False, export_materials="NONE", export_cameras=False, export_lights=False, export_extras=False)
    bpy.ops.wm.save_as_mainfile(filepath=os.path.join(WORK, "loco_pose.blend"), copy=True, compress=True)
    report = {"set": "loco_pose", "sampleFps": FPS, "legScale": 1.0, "clips": []}
    for name, frames in results.items():
        m = meta[name]
        report["clips"].append({
            "name": name, "durationS": m["duration"], "frames": m["frames"], "rootSpeedMps": 0.0, "rootVelocityBlender": [0.0, 0.0, 0.0],
            "loopSeamDeg": round(seam_deg(frames, bones), 3) if m["loop"] else None,
            "footSlide": {"left": {"targetCm": 0.0, "sourceCm": 0.0}, "right": {"targetCm": 0.0, "sourceCm": 0.0}}, "footSlideFlag": False,
            "hipsStartM": [round(v, 3) for v in frames[0]["basis"]["Hips"].to_translation()], "hipsEndM": [round(v, 3) for v in frames[-1]["basis"]["Hips"].to_translation()]})
    state.write_json(os.path.join(WORK, "loco_pose.retarget.json"), report)
    state.log(f"{STEP} OK ({len(results)} clips, {os.path.getsize(glb) / 1024:.0f} KB raw, {len(bones)} animated bones)")


try:
    main()
except Exception as exc:
    state.log(f"{STEP} FAILED: {exc}")
    raise
