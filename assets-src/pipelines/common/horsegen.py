"""ART-10 horse generator (Blender, bmesh): a period saddle horse of about 14.3 hands, own work (no third-party mesh).

Second pass (2026-12-15, audit item 3): the first horse was a lofted potato on banana legs. This one follows a side-view
anatomy table (withers 1.50 m, chest 0.70 m deep, body length 1.58 m, head 0.60 m, cannon bones thin and vertical):
 - the torso (barrel, neck, head, ears, shoulder, chest, haunch, stifle and cheek muscle blobs) is fused by a voxel remesh
   and re-meshed to clean quads with QuadriFlow (one source, a target per LOD), so the skin is smooth and the edge flow
   runs round the body, not triangle soup;
 - every leg segment is a direct elliptical loft with muscle, joint and hoof stations (forearm, knee, cannon, fetlock,
   pastern, hoof; thigh, stifle, gaskin, hock), the joint is a ball so the leg bends without a crack;
 - the mane and tail are layered hair-lock ribbons (overlapping, tapering, wavy, lying on the neck and hanging from the
   dock), two-sided so they need no alpha texture.
Per-vertex coat colour (COLOR_0) carries the bay coat with black points; the build adds the finer coat detail.

Horse space (Blender, Z up): nose toward +Y, tail toward -Y, the horse's right side +X, origin on the ground at the
middle of the barrel (between the fore and hind legs). The glTF export turns +Y into -Z, so in three.js the nose points to
-Z and the right side is +X, which is the engine's horse space (src/gameplay/horse/horse-view.ts).
Metres. Withers 1.50 m, head 0.60 m."""
import math

import bmesh
from mathutils import Euler, Matrix, Vector

# ---------------------------------------------------------------- rings and lofts


def _ring_pts(c, ax_u, ax_v, ru, rv, n, squash=0.0):
    pts = []
    for i in range(n):
        a = 2 * math.pi * i / n
        cu, sv = math.cos(a), math.sin(a)
        # a slightly flatter underside (squash > 0 pulls the lower half in toward a belly line)
        if sv < 0:
            sv *= 1.0 - squash * (-sv)
        pts.append(c + ax_u * (cu * ru) + ax_v * (sv * rv))
    return pts


def loft(bm, rings, n, cap_start=True, cap_end=True):
    """Bridge a list of rings (each a list of n Vector points) into a closed tube; returns the new vertices."""
    verts = [[bm.verts.new(p) for p in ring] for ring in rings]
    for r in range(len(verts) - 1):
        for i in range(n):
            j = (i + 1) % n
            try:
                bm.faces.new([verts[r][i], verts[r][j], verts[r + 1][j], verts[r + 1][i]])
            except ValueError:
                pass
    for flag, ring, idx in ((cap_start, verts[0], 0), (cap_end, verts[-1], -1)):
        if flag:
            c = sum((v.co for v in ring), Vector()) / n
            cv = bm.verts.new(c)
            for i in range(n):
                j = (i + 1) % n
                try:
                    bm.faces.new([cv, ring[j], ring[i]] if idx == 0 else [cv, ring[i], ring[j]])
                except ValueError:
                    pass
    return [v for ring in verts for v in ring]


def tube(bm, pts, radii, n=14, squash=0.0, side=Vector((1, 0, 0)), caps=(True, True)):
    """Loft along a polyline: ring i is an ellipse (radius rx across `side`, ry the other way) at pts[i]."""
    rings = []
    for i, p in enumerate(pts):
        if i == 0:
            t = (pts[1] - pts[0]).normalized()
        elif i == len(pts) - 1:
            t = (pts[-1] - pts[-2]).normalized()
        else:
            t = ((pts[i] - pts[i - 1]).normalized() + (pts[i + 1] - pts[i]).normalized()).normalized()
        u = side - t * side.dot(t)
        u.normalize()
        v = t.cross(u)
        v.normalize()
        rx, ry = radii[i]
        rings.append(_ring_pts(Vector(p), u, v, rx, ry, n, squash))
    return loft(bm, rings, n, caps[0], caps[1])


def spline(points, per_seg=4):
    """Catmull-Rom through points (list of Vector): returns a denser list."""
    out = []
    P = [points[0]] + list(points) + [points[-1]]
    for i in range(1, len(P) - 2):
        p0, p1, p2, p3 = P[i - 1], P[i], P[i + 1], P[i + 2]
        for k in range(per_seg):
            t = k / per_seg
            t2, t3 = t * t, t * t * t
            out.append(0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3))
    out.append(points[-1].copy())
    return out


def lerp_list(vals, tt):
    """Piecewise-linear lookup of a list of (t, value) at tt."""
    if tt <= vals[0][0]:
        return vals[0][1]
    for (t0, v0), (t1, v1) in zip(vals, vals[1:]):
        if tt <= t1:
            f = (tt - t0) / max(1e-9, t1 - t0)
            return v0 + (v1 - v0) * f
    return vals[-1][1]


def blob(bm, c, r, rot=(0.0, 0.0, 0.0), seg=(16, 10)):
    """An ellipsoid (radii r, Euler rotation rot about its own centre) merged into bm."""
    m = Matrix.LocRotScale(Vector(c), Euler(rot, "XYZ"), Vector(r))
    return bmesh.ops.create_uvsphere(bm, u_segments=seg[0], v_segments=seg[1], radius=1.0, matrix=m)["verts"]


# ---------------------------------------------------------------- the torso
# body stations: (y, zc, half width, half height). The top line (zc + hh) is the one the tack was fitted to.
BODY = [
    (-0.86, 1.27, 0.075, 0.12),
    (-0.82, 1.24, 0.150, 0.20),
    (-0.70, 1.245, 0.215, 0.245),
    (-0.50, 1.22, 0.250, 0.270),
    (-0.25, 1.16, 0.240, 0.300),
    (0.00, 1.115, 0.245, 0.325),
    (0.25, 1.12, 0.255, 0.35),
    (0.48, 1.155, 0.245, 0.355),
    (0.66, 1.155, 0.205, 0.315),
    (0.78, 1.14, 0.160, 0.255),
    (0.85, 1.12, 0.095, 0.165),
]

NECK_AXIS = [Vector(p) for p in ((0, 0.52, 1.28), (0, 0.80, 1.50), (0, 1.00, 1.72), (0, 1.15, 1.93))]
NECK_R = [(0.170, 0.31), (0.140, 0.25), (0.108, 0.195), (0.090, 0.150)]  # (half width, half depth)

POLL = Vector((0, 1.15, 1.94))
NOSE = Vector((0, 1.47, 1.43))

HEAD_PROF = [  # (s along poll to nose, jaw depth, half width)
    (0.0, 0.24, 0.115),
    (0.12, 0.32, 0.140),
    (0.28, 0.28, 0.130),
    (0.45, 0.21, 0.100),
    (0.62, 0.16, 0.085),
    (0.82, 0.145, 0.080),
    (0.96, 0.14, 0.078),
    (1.0, 0.11, 0.058),
]


def head_rings(n=14):
    """Head: face line from the poll to the nose; depth below the line follows the jaw. Returns (pts, radii)."""
    axis = NOSE - POLL
    L = axis.length
    fwd = axis.normalized()
    down = Vector((1, 0, 0)).cross(fwd)  # perpendicular to the face line in the YZ plane, pointing toward the chin
    if down.z > 0:
        down = -down
    pts, radii = [], []
    for s, depth, hw in HEAD_PROF:
        top = POLL + fwd * (L * s)
        c = top + down * (depth * 0.5 - 0.012)
        pts.append(c)
        radii.append((hw, depth * 0.5 + 0.012))
    return pts, radii


def head_frame():
    fwd = (NOSE - POLL).normalized()
    down = Vector((1, 0, 0)).cross(fwd)
    if down.z > 0:
        down = -down
    return fwd, down


def eye_positions():
    """Eyes sit on the side of the skull, a little above the middle of the face line, about a fifth of the way down."""
    fwd, down = head_frame()
    L = (NOSE - POLL).length
    out = []
    for sx in (-1, 1):
        out.append(POLL + fwd * (L * 0.24) + down * 0.083 + Vector((sx * 0.1215, 0, 0)))
    return out


def torso_source(bm):
    """Barrel, neck, head, ears and muscle blobs, all overlapping, for the voxel union."""
    B = [Vector(s) for s in BODY]
    sp = spline(B, 3)
    rings = []
    for q in sp:
        y, zc, hw, hh = q
        rings.append(_ring_pts(Vector((0, y, zc)), Vector((1, 0, 0)), Vector((0, 0, 1)), max(hw, 0.04), max(hh, 0.05), 28, 0.10))
    loft(bm, rings, 28)
    na = spline(NECK_AXIS, 4)
    nr = []
    for i in range(len(na)):
        t = i / (len(na) - 1)
        stops = [(0, NECK_R[0]), (1 / 3, NECK_R[1]), (2 / 3, NECK_R[2]), (1, NECK_R[3])]
        nr.append((lerp_list([(a, b[0]) for a, b in stops], t), lerp_list([(a, b[1]) for a, b in stops], t)))
    tube(bm, na, nr, 20, 0.18)
    hp, hr = head_rings()
    hs = spline(hp, 3)
    hrs = []
    for i in range(len(hs)):
        f = i / (len(hs) - 1) * (len(hr) - 1)
        k = min(len(hr) - 2, int(f))
        u = f - k
        hrs.append((hr[k][0] + (hr[k + 1][0] - hr[k][0]) * u, hr[k][1] + (hr[k + 1][1] - hr[k][1]) * u))
    tube(bm, hs, hrs, 20, 0.12)
    for sx in (-1, 1):
        # muscle: shoulder blade, point of chest, haunch, stifle fold, cheek, brow
        blob(bm, (sx * 0.175, 0.52, 1.15), (0.08, 0.19, 0.25), (math.radians(-28), 0, 0), (18, 12))
        blob(bm, (sx * 0.135, -0.64, 1.20), (0.10, 0.25, 0.27), (math.radians(14), 0, 0), (18, 12))
        fwd, down = head_frame()
        cheek = POLL + fwd * 0.16 + down * 0.17
        blob(bm, (sx * 0.075, cheek.y, cheek.z), (0.055, 0.10, 0.11), (math.radians(-32), 0, 0), (14, 10))
        base = POLL + Vector((sx * 0.060, -0.012, 0.0))
        tip = base + Vector((sx * 0.035, 0.02, 0.185))
        # leaf-shaped ear: a flat ellipse section with a pointed tip
        tube(bm, [base, base.lerp(tip, 0.45), base.lerp(tip, 0.8), tip], [(0.030, 0.014), (0.032, 0.0155), (0.018, 0.009), (0.004, 0.003)], 8, 0.0, Vector((sx, 0.3, 0)))
    blob(bm, (0.0, 0.50, 1.50), (0.07, 0.14, 0.045), (0, 0, 0), (12, 8))  # the withers


# ---------------------------------------------------------------- legs
# control stations per segment: (y, z, half width across, half length along) in horse space, right-hand leg
# (x is added by the caller). The first two stations of the upper segment are the dome hidden in the body.
FRONT_UP = [
    (0.585, 1.20, 0.040, 0.050),
    (0.585, 1.14, 0.080, 0.105),
    (0.575, 1.02, 0.100, 0.135),
    (0.555, 0.88, 0.094, 0.120),
    (0.552, 0.72, 0.074, 0.088),
    (0.560, 0.58, 0.058, 0.068),
    (0.565, 0.50, 0.056, 0.062),
]
FRONT_LO = [
    (0.565, 0.50, 0.056, 0.062),
    (0.567, 0.435, 0.043, 0.050),
    (0.569, 0.30, 0.036, 0.045),
    (0.574, 0.225, 0.040, 0.050),
    (0.580, 0.190, 0.048, 0.055),
    (0.597, 0.125, 0.035, 0.040),
    (0.608, 0.088, 0.042, 0.046),
    (0.620, 0.048, 0.052, 0.058),
    (0.632, 0.006, 0.062, 0.076),
]
HIND_UP = [
    (-0.585, 1.32, 0.050, 0.070),
    (-0.585, 1.22, 0.115, 0.170),
    (-0.560, 1.08, 0.132, 0.205),
    (-0.520, 0.92, 0.120, 0.185),
    (-0.585, 0.76, 0.088, 0.140),
    (-0.665, 0.60, 0.062, 0.088),
    (-0.700, 0.50, 0.056, 0.076),
]
HIND_LO = [
    (-0.700, 0.50, 0.056, 0.076),
    (-0.690, 0.425, 0.043, 0.062),
    (-0.675, 0.30, 0.038, 0.050),
    (-0.668, 0.225, 0.042, 0.052),
    (-0.662, 0.190, 0.049, 0.057),
    (-0.645, 0.125, 0.035, 0.040),
    (-0.634, 0.088, 0.042, 0.046),
    (-0.626, 0.048, 0.052, 0.058),
    (-0.612, 0.006, 0.062, 0.076),
]
LEG_X = 0.145

# the pivots (pivotTop = the leg_XX empty, pivotJoint = knee or hock)
PIV_TOP = {"front": (0.60, 1.10), "hind": (-0.60, 1.16)}
PIV_JOINT = {"front": (0.565, 0.50), "hind": (-0.70, 0.50)}


def leg_pivots(leg, sx):
    X = sx * LEG_X
    ty, tz = PIV_TOP[leg]
    jy, jz = PIV_JOINT[leg]
    return Vector((X, ty, tz)), Vector((X, jy, jz))


def _leg_chain(stations, per_seg, sx):
    pts = [Vector((sx * LEG_X, y, z)) for (y, z, _, _) in stations]
    rad = [(a, b) for (_, _, a, b) in stations]
    sp = spline(pts, per_seg)
    out_r = []
    n = len(sp)
    for i in range(n):
        f = i / (n - 1) * (len(rad) - 1)
        k = min(len(rad) - 2, int(f))
        u = f - k
        out_r.append((rad[k][0] + (rad[k + 1][0] - rad[k][0]) * u, rad[k][1] + (rad[k + 1][1] - rad[k][1]) * u))
    return sp, out_r


def leg_segment(bm, leg, sx, part, sides=12, per_seg=2):
    """One leg segment ('upper' or 'lower') into bm, in horse space. The lower segment carries the joint ball."""
    if leg == "front":
        st = FRONT_UP if part == "upper" else FRONT_LO
    else:
        st = HIND_UP if part == "upper" else HIND_LO
    pts, rad = _leg_chain(st, per_seg, sx)
    tube(bm, pts, rad, sides)
    if part == "lower":
        _, jt = leg_pivots(leg, sx)
        r = max(st[0][2], st[0][3]) * 0.95
        blob(bm, jt, (st[0][2] * 0.95, r, r), (0, 0, 0), (max(6, sides - 2), max(4, sides // 2 - 1)))


# ---------------------------------------------------------------- hair: mane and tail
def _ribbon(bm, pts, widths, hint):
    """A tapering two-sided strip along pts (Vectors), widths per point, facing roughly along hint (a Vector or list)."""
    rows = []
    for i, p in enumerate(pts):
        if i == 0:
            t = (pts[1] - pts[0]).normalized()
        elif i == len(pts) - 1:
            t = (pts[-1] - pts[-2]).normalized()
        else:
            t = (pts[i + 1] - pts[i - 1]).normalized()
        h = hint[i] if isinstance(hint, list) else hint
        s = t.cross(h)
        if s.length < 1e-6:
            s = t.cross(Vector((1, 0, 0)))
        s.normalize()
        w = widths[i] * 0.5
        rows.append((bm.verts.new(p - s * w), bm.verts.new(p + s * w)))
    for i in range(len(rows) - 1):
        a, b = rows[i]
        c, d = rows[i + 1]
        try:
            bm.faces.new([a, b, d, c])
        except ValueError:
            pass
    return [v for r in rows for v in r]


def build_mane(bm, rnd, count, width=1.0, segs=5):
    """Mane: `count` overlapping locks from the withers to the poll, plus a forelock; returns the vertices."""
    verts = []
    ax = spline(NECK_AXIS, 12)
    stops = [(0, NECK_R[0]), (1 / 3, NECK_R[1]), (2 / 3, NECK_R[2]), (1, NECK_R[3])]
    n = len(ax)
    for k in range(count):
        tt = 0.06 + 0.94 * k / max(1, count - 1)
        i = min(n - 1, int(round(tt * (n - 1))))
        t = (ax[min(n - 1, i + 1)] - ax[max(0, i - 1)]).normalized()
        u = Vector((1, 0, 0))
        v = t.cross(u).normalized()
        up = -v  # toward the crest
        hw = lerp_list([(a, b[0]) for a, b in stops], i / (n - 1))
        hd = lerp_list([(a, b[1]) for a, b in stops], i / (n - 1))
        ln = rnd.uniform(0.24, 0.36) * (0.85 + 0.35 * (1 - tt))
        ang0 = math.radians(rnd.uniform(78, 90))  # root angle from the right side over the crest
        pts, wid, hint = [], [], []
        for j in range(segs + 1):
            f = j / segs
            # slide down the right side of the neck, then hang
            ang = ang0 - math.radians(78) * min(1.0, f * 1.15) ** 0.9
            lat = hw * math.cos(ang) + 0.012 + 0.03 * f * f
            vert = hd * math.sin(ang) * 0.97
            c = ax[i] + u * lat + up * vert
            # extra drop under gravity for the tail of the lock
            c = c + Vector((0.0, -0.03 * f * rnd.uniform(0.7, 1.3), -ln * 0.55 * f * f))
            c = c + Vector((rnd.uniform(-0.004, 0.004), rnd.uniform(-0.004, 0.004), 0))
            pts.append(c)
            wid.append(0.062 * width * (1.0 - 0.72 * f) if j < segs else 0.008 * width)
            hint.append(u * 0.9 + up * 0.25)
        verts += _ribbon(bm, pts, wid, hint)
    # forelock: three locks falling between the ears over the face line
    fwd, down = head_frame()
    for dx in (-0.025, 0.0, 0.025):
        root = POLL + fwd * 0.04 + Vector((dx, 0, 0.012))
        pts = [root, root + fwd * 0.03 + down * 0.015, root + fwd * 0.05 + down * 0.07, root + fwd * 0.058 + down * 0.14]
        verts += _ribbon(bm, pts, [0.040 * width, 0.036 * width, 0.026 * width, 0.006 * width], Vector((1, 0, 0)).cross(fwd))
    return verts


def build_tail(bm, rnd, count, width=1.0, head=Vector((0.0, -0.84, 1.28)), segs=6):
    """Tail, relative to the tail head (the tail pivot): the dock plus `count` hanging locks; returns (dock, locks)."""
    dock = tube(
        bm,
        [Vector((0, 0.01, 0.01)), Vector((0, -0.06, -0.015)), Vector((0, -0.11, -0.07)), Vector((0, -0.14, -0.15))],
        [(0.06, 0.07), (0.05, 0.055), (0.042, 0.045), (0.036, 0.036)],
        10,
    )
    locks = []
    for k in range(count):
        a = 2 * math.pi * k / count + rnd.uniform(-0.15, 0.15)
        r0 = rnd.uniform(0.015, 0.045)
        ox, oy = math.cos(a) * r0, math.sin(a) * r0 * 0.7
        ln = rnd.uniform(0.80, 1.05)
        flare = rnd.uniform(0.015, 0.07)
        pts, wid, hint = [], [], []
        for j in range(segs + 1):
            f = j / segs
            pts.append(Vector((ox * (1 + 1.3 * f) + math.cos(a) * flare * f * f + 0.012 * math.sin(f * 6 + k), -0.07 - 0.17 * f + oy * (1 + f) - 0.03 * math.sin(f * 4 + a), -0.05 - ln * f)))
            wid.append(0.056 * width * (1.0 - 0.62 * f) if j < segs else 0.010 * width)
            hint.append(Vector((math.cos(a), math.sin(a) * 0.5, 0.0)))
        locks += _ribbon(bm, pts, wid, hint)
    return dock, locks
