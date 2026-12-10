"""ART-10 horse generator (Blender, bmesh): a period saddle horse of about 15 hands, own work (no third-party mesh).

Shape: elliptical ring lofts (barrel, neck, head, legs, hooves, ears) fused by a voxel remesh into seamless skins, smoothed and decimated to the LOD counts.
The mane and tail are tapering strand locks (small three-sided tubes), so they need no alpha texture. Per-vertex coat colour
(COLOR_0) carries a bay coat with black points (lower legs, mane, tail, muzzle) and a lighter belly.

Horse space (Blender, Z up): nose toward +Y, tail toward -Y, the horse's right side +X, origin on the ground at the
middle of the barrel (between the fore and hind legs). The glTF export turns +Y into -Z, so in three.js the nose points to
-Z and the right side is +X, which is the engine's horse space (src/gameplay/horse/horse-view.ts).
Metres. Withers 1.50 m (about 14.3 hands, a 1775 saddle horse), body length 1.75 m, head 0.58 m."""
import math
import random

import bmesh
import bpy
from mathutils import Vector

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
    """Bridge a list of rings (each a list of n Vector points) into a closed tube; returns the new faces' vertex set."""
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


def tube(bm, pts, radii, n=14, squash=0.0, side=Vector((1, 0, 0))):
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
    return loft(bm, rings, n)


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


# ---------------------------------------------------------------- the horse (parts)
# body stations: (y, zc, half width, half height)
BODY = [
    (-0.86, 1.28, 0.07, 0.09),
    (-0.82, 1.27, 0.15, 0.17),
    (-0.70, 1.22, 0.215, 0.27),
    (-0.50, 1.19, 0.255, 0.32),
    (-0.25, 1.16, 0.235, 0.30),
    (0.00, 1.10, 0.245, 0.34),
    (0.25, 1.07, 0.27, 0.40),
    (0.48, 1.10, 0.255, 0.41),
    (0.66, 1.13, 0.215, 0.34),
    (0.78, 1.12, 0.165, 0.27),
    (0.85, 1.10, 0.09, 0.17),
]

NECK_AXIS = [Vector(p) for p in ((0, 0.52, 1.28), (0, 0.80, 1.50), (0, 1.00, 1.72), (0, 1.15, 1.93))]
NECK_R = [(0.20, 0.34), (0.165, 0.27), (0.13, 0.205), (0.115, 0.155)]  # (half width, half depth)

POLL = Vector((0, 1.15, 1.94))
NOSE = Vector((0, 1.47, 1.43))


def head_rings(n=14):
    """Head: face line from the poll to the nose; depth below the line follows the jaw. Returns (pts, radii, side)."""
    axis = (NOSE - POLL)
    L = axis.length
    fwd = axis.normalized()
    down = Vector((1, 0, 0)).cross(fwd)  # perpendicular to the face line in the YZ plane, pointing toward the chin
    if down.z > 0:
        down = -down
    # (s fraction, jaw depth, half width)
    prof = [(0.0, 0.21, 0.10), (0.12, 0.255, 0.125), (0.28, 0.23, 0.115), (0.45, 0.16, 0.092), (0.62, 0.125, 0.075), (0.82, 0.115, 0.068), (0.96, 0.11, 0.065), (1.0, 0.09, 0.05)]
    pts, radii = [], []
    for s, depth, hw in prof:
        top = POLL + fwd * (L * s)
        c = top + down * (depth * 0.5 - 0.012)
        pts.append(c)
        radii.append((hw, depth * 0.5 + 0.012))
    return pts, radii


LEGS = {
    # (x sign, front?) joint chains: points (y, z) and radii (half width across, half length fore-aft)
    "front": {
        "pts": [(0.60, 1.10), (0.55, 0.86), (0.565, 0.50), (0.57, 0.22), (0.60, 0.075)],
        "rad": [(0.10, 0.12), (0.095, 0.105), (0.058, 0.07), (0.040, 0.048), (0.048, 0.05)],
        "x": 0.145,
    },
    "hind": {
        "pts": [(-0.60, 1.16), (-0.42, 0.90), (-0.70, 0.50), (-0.665, 0.22), (-0.62, 0.075)],
        "rad": [(0.115, 0.16), (0.125, 0.16), (0.062, 0.085), (0.042, 0.052), (0.048, 0.05)],
        "x": 0.145,
    },
}
HOOF = {"front": (0.62, 0.0), "hind": (-0.60, 0.0)}


def build_parts(rnd, voxel=0.017):
    """All source shells joined into one bmesh; returns (bm, part_of_vertex dict name->list of verts)."""
    bm = bmesh.new()
    parts = {}
    # barrel
    pts = [Vector((0, y, zc)) for y, zc, hw, hh in BODY]
    rad = [(hw, hh) for y, zc, hw, hh in BODY]
    rings = [_ring_pts(Vector((0, y, zc)), Vector((1, 0, 0)), Vector((0, 0, 1)), hw, hh, 18, 0.12) for y, zc, hw, hh in BODY]
    parts["body"] = loft(bm, rings, 18)
    # neck
    na = spline(NECK_AXIS, 3)
    nr = [(lerp_list([(0, NECK_R[0][0]), (1 / 3, NECK_R[1][0]), (2 / 3, NECK_R[2][0]), (1, NECK_R[3][0])], i / (len(na) - 1)),
           lerp_list([(0, NECK_R[0][1]), (1 / 3, NECK_R[1][1]), (2 / 3, NECK_R[2][1]), (1, NECK_R[3][1])], i / (len(na) - 1))) for i in range(len(na))]
    parts["neck"] = tube(bm, na, nr, 14)
    hp, hr = head_rings()
    parts["head"] = tube(bm, hp, hr, 14)
    # ears
    for sx in (-1, 1):
        base = POLL + Vector((sx * 0.055, -0.01, 0.0))
        tip = base + Vector((sx * 0.03, 0.025, 0.19))
        parts["ear" + ("L" if sx < 0 else "R")] = tube(bm, [base, base.lerp(tip, 0.5), tip], [(0.026, 0.02), (0.027, 0.017), (0.006, 0.004)], 8)
    # legs
    for leg, spec in LEGS.items():
        for sx in (-1, 1):
            pts = [Vector((sx * spec["x"] * (1.0 if i > 0 else 0.9), y, z)) for i, (y, z) in enumerate(spec["pts"])]
            name = ("F" if leg == "front" else "H") + ("L" if sx < 0 else "R")
            pts_s = spline(pts, 3)
            n = len(pts_s)
            rr = []
            for i in range(n):
                f = i / (n - 1) * (len(spec["rad"]) - 1)
                k = min(len(spec["rad"]) - 2, int(f))
                u = f - k
                a, b = spec["rad"][k], spec["rad"][k + 1]
                rr.append((a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u))
            parts[name] = tube(bm, pts_s, rr, 12)
            # hoof: a wedge from the pastern down to the ground
            hy = HOOF[leg][0]
            top = Vector((sx * spec["x"], spec["pts"][-1][0], spec["pts"][-1][1] + 0.01))
            bot = Vector((sx * spec["x"], hy + (0.015 if leg == "front" else -0.0), 0.0))
            mid = top.lerp(bot, 0.5)
            parts[name + "_hoof"] = tube(bm, [top, mid, bot], [(0.05, 0.052), (0.062, 0.068), (0.068, 0.078)], 12)
    return bm, parts


def segments(leg, sx):
    """Split one leg into (upper, lower) point/radius chains around the knee or hock (chain index 2): returns dict with
    pivot points (shoulder or hip, knee or hock) and tube inputs for the two segments, hoof included in the lower one."""
    spec = LEGS[leg]
    X = sx * spec["x"]
    P = [Vector((X, y, z)) for (y, z) in spec["pts"]]
    R = spec["rad"]
    up_pts = spline(P[0:3], 4)
    up_rad = []
    n = len(up_pts)
    for i in range(n):
        f = i / (n - 1) * 2
        k = min(1, int(f))
        u = f - k
        a, b = R[k], R[k + 1]
        up_rad.append((a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u))
    lo_pts = spline(P[2:5], 4)
    lo_rad = []
    n = len(lo_pts)
    for i in range(n):
        f = i / (n - 1) * 2
        k = min(1, int(f))
        u = f - k
        a, b = R[2 + k], R[3 + k]
        lo_rad.append((a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u))
    hy = HOOF[leg][0]
    top = Vector((X, spec["pts"][-1][0], spec["pts"][-1][1] + 0.01))
    bot = Vector((X, hy, 0.0))
    hoof = ([top, top.lerp(bot, 0.5), bot], [(0.05, 0.052), (0.062, 0.068), (0.068, 0.078)])
    return {"pivotTop": P[0], "pivotJoint": P[2], "upper": (up_pts, up_rad), "lower": (lo_pts, lo_rad), "hoof": hoof}


def lock(bm, pts, radii, sides=3):
    """One tapering strand lock: a small closed tube along pts (Vectors), radii as (a, b) pairs per point."""
    return tube(bm, pts, radii, n=sides)


def mane_locks(rnd, density=1.0, thick=1.0):
    """Mane locks along the crest, falling to the right: list of (pts, radii)."""
    out = []
    ax = spline(NECK_AXIS, 8)
    crest = []
    for i, p in enumerate(ax):
        t = (ax[min(len(ax) - 1, i + 1)] - ax[max(0, i - 1)]).normalized()
        nrm = Vector((0.0, -t.z, t.y))
        depth = lerp_list([(0, NECK_R[0][1]), (1 / 3, NECK_R[1][1]), (2 / 3, NECK_R[2][1]), (1, NECK_R[3][1])], i / (len(ax) - 1))
        crest.append(p + nrm * depth * 0.9)
    step = max(1, int(round(1.0 / density)))
    for i in range(0, len(crest), step):
        p = crest[i]
        ln = rnd.uniform(0.26, 0.40)
        hw = lerp_list([(0, NECK_R[0][0]), (1 / 3, NECK_R[1][0]), (2 / 3, NECK_R[2][0]), (1, NECK_R[3][0])], min(1.0, i / max(1, len(crest) - 1)))
        base = p + Vector((0.015, 0.0, -0.01))
        pts = [base, base + Vector((hw * 0.6, 0.0, -ln * 0.3)), base + Vector((hw * 0.95 + 0.02, -0.015, -ln * 0.65)), base + Vector((hw + 0.045, -0.03, -ln))]
        w = 0.026 * thick
        out.append((pts, [(w, w * 0.7), (w * 0.9, w * 0.6), (w * 0.6, w * 0.4), (w * 0.25, w * 0.2)]))
    # forelock
    fl = POLL + Vector((0.0, 0.02, 0.01))
    out.append(([fl, fl + Vector((0.0, 0.05, -0.04)), fl + Vector((0.0, 0.09, -0.11))], [(0.014 * thick, 0.012 * thick), (0.012 * thick, 0.010 * thick), (0.004, 0.004)]))
    return out


def tail_locks(rnd, count=22, thick=1.0, head=Vector((0.0, -0.84, 1.28))):
    """Tail locks hanging from the tail head: points relative to `head` (the tail pivot), so the tail object origin is head."""
    out = []
    for i in range(count):
        a = 2 * math.pi * i / count + rnd.uniform(-0.2, 0.2)
        r0 = rnd.uniform(0.0, 0.035)
        dx, dy = math.cos(a) * r0, math.sin(a) * r0 * 0.6
        ln = rnd.uniform(0.85, 1.05)
        flare = rnd.uniform(0.02, 0.07)
        pts = []
        for t in (0.0, 0.18, 0.45, 0.75, 1.0):
            pts.append(Vector((dx * (1 + 1.6 * t) + math.cos(a) * flare * t * t, -0.03 - 0.17 * t + dy * (1 + t), -ln * t - 0.03 * (1 - t))))
        w = 0.021 * thick
        out.append((pts, [(w * 0.9, w * 0.8), (w, w * 0.9), (w * 0.9, w * 0.8), (w * 0.6, w * 0.5), (w * 0.2, w * 0.2)]))
    return out
