"""ART-12 landmark and prop generators (church with the 1740 spire, belfry, wharf, headstones, gate, milestone,
lantern, extras for taverns). Built on ART-11's MB mesh builder and house walls (envgen.py, envkit.py), which stay
untouched. Every builder returns (MB, info) for one LOD like the ART-11 ones; the build script (53_env2_build.py)
turns info into anchors and colliders. Metres, Z up, building front toward -Y (three.js +Z after export).
Dimensions are estimates from building types and published descriptions, not surveys (G in the research docs)."""
import math
import random

from mathutils import Matrix, Vector

import envkit
from envgen import MB, opening_unit, wall_rect


# ---------------------------------------------------------------- helpers
def stack(mb, cx, cy, zs, rs, sides, mat, caps_top=True):
    """Stacked tapered prisms (spire with a profile): zs = heights, rs = radius at each height."""
    for i in range(len(zs) - 1):
        z0, z1, r0, r1 = zs[i], zs[i + 1], rs[i], rs[i + 1]
        mb.prism((cx, cy, z0), (cx, cy, z1), r0, sides, mat, caps=(i == 0 or (caps_top and i == len(zs) - 2)), taper=max(0.02, r1 / r0))


def tower_wall(mb, name, P0, ud, vd, n, W, H, wspec, wall_mat, trim, lod, info):
    envkit._wall(mb, name, P0, ud, vd, n, W, H, wspec, wall_mat, trim, lod, info)


def square_stage(mb, cx, cy, z0, z1, s, wall_mat, trim, lod, info, specs, cap=None, cornice=0.0):
    """Four solid walls of a square stage, openings by `specs` = {side: wall spec}, sides '-y','+x','+y','-x'."""
    h = z1 - z0
    sides = {
        "-y": ((cx - s / 2, cy - s / 2, z0), (1, 0, 0), (0, -1, 0)),
        "+x": ((cx + s / 2, cy - s / 2, z0), (0, 1, 0), (1, 0, 0)),
        "+y": ((cx + s / 2, cy + s / 2, z0), (-1, 0, 0), (0, 1, 0)),
        "-x": ((cx - s / 2, cy + s / 2, z0), (0, -1, 0), (-1, 0, 0)),
    }
    for k, (P0, ud, n) in sides.items():
        tower_wall(mb, k, P0, ud, (0, 0, 1), n, s, h, specs.get(k), wall_mat, trim, lod, info if k in ("-y",) else {"doors": [], "windows": []})
    if cap:
        mb.face([(cx - s / 2, cy - s / 2, z1), (cx + s / 2, cy - s / 2, z1), (cx + s / 2, cy + s / 2, z1), (cx - s / 2, cy + s / 2, z1)], (0, 0, 1), cap)
    if cornice and lod == 0:
        mb.box((cx, cy, z1 - 0.1), (s + 2 * cornice, s + 2 * cornice, 0.2), trim)


def louvre_bay(mb, cx, cy, side, s, z0, w, h, lod):
    """Dark louvred opening in a belfry wall (a recessed black panel and slats) on side '-y','+x','+y','-x'."""
    d = {"-y": (0, -1), "+x": (1, 0), "+y": (0, 1), "-x": (-1, 0)}[side]
    ang = math.atan2(d[1], d[0]) - math.pi / 2
    c = (cx + d[0] * (s / 2 - 0.22), cy + d[1] * (s / 2 - 0.22), z0 + h / 2)
    mb.box(c, (w, 0.08, h), "boards__black", rotz=ang)
    if lod == 0:
        for k in range(5):
            zz = z0 + 0.35 + k * (h - 0.5) / 4
            cc = (cx + d[0] * (s / 2 - 0.16), cy + d[1] * (s / 2 - 0.16), zz)
            mb.box(cc, (w - 0.12, 0.14, 0.07), "boards__lime_white", rotz=ang, rotx=0.0)


# ---------------------------------------------------------------- church
def build_church(spec, tiles, lod, seed):
    """Brick nave (gable roof, two tiers of windows) with the front tower and the 1740 wooden steeple."""
    mb = MB(f"{spec['id']}_LOD{lod}", tiles, seed)
    info = {"doors": [], "windows": [], "colliders": [], "lanterns": []}
    nv = spec["nave"]
    # nave through the house builder (long axis X), then turned 90 degrees so the long axis runs along Y
    n0 = len(mb.bm.verts)
    nspec = {**nv, "id": spec["id"], "extras": [], "ells": []}
    envkit._house_into(mb, nspec, lod, {"doors": [], "windows": [], "colliders": []})
    rot = Matrix.Rotation(math.radians(90), 4, "Z")
    for v in list(mb.bm.verts)[n0:]:
        v.co = rot @ v.co
    L = nv["W"]
    ty0 = -L / 2 - spec["tower"]["s"] + 1.2  # tower front plane (tower overlaps the nave end by 1.2 m)
    t = spec["tower"]
    s = t["s"]
    cx, cy = 0.0, ty0 + s / 2
    brick, trim = "brick", "boards__lime_white"
    white = "plaster__lime_white"
    z1 = t["h1"]
    door = {"list": [{"t": "door", "u": s / 2, "w": 2.3, "h": 3.4}, {"t": "win", "u": s / 2, "w": 1.5, "h": 2.6, "z": 7.6, "sash": "12x12"}], "doorMat": "boards__door_green", "recess": 0.25}
    side = {"list": [{"t": "win", "u": s / 2, "w": 0.95, "h": 1.7, "z": 5.2, "sash": "12x12"}, {"t": "win", "u": s / 2, "w": 0.95, "h": 1.7, "z": 11.0, "sash": "12x12"}]}
    square_stage(mb, cx, cy, 0.0, z1, s, brick, trim, lod, info, {"-y": door, "+x": side, "-x": side}, cap=None, cornice=0.18)
    if lod == 0:
        for zz in (6.4, 12.4):  # string courses
            mb.box((cx, cy, zz), (s + 0.16, s + 0.16, 0.22), trim)
        mb.box((cx, cy, 0.12), (s + 0.3, s + 0.3, 0.4), "stone", mode="box")
        # door surround: pilasters and a pediment
        for sx in (-1, 1):
            mb.box((cx + sx * 1.45, cy - s / 2 - 0.08, 2.0), (0.3, 0.2, 4.0), trim)
        envkit._pediment(mb, (cx, cy - s / 2 - 0.1, 4.25), (1, 0, 0), (0, 0, 1), (0, -1, 0), 3.5, 0.8, trim)
    # clock stage, belfry, lantern, spire (white painted wood)
    z2 = t["h2"]
    s2 = s * 0.82
    square_stage(mb, cx, cy, z1, z2, s2, white, trim, lod, info, {}, cap=white, cornice=0.2)
    if lod <= 1:
        for sd in ("-y", "+x", "+y", "-x"):
            d = {"-y": (0, -1), "+x": (1, 0), "+y": (0, 1), "-x": (-1, 0)}[sd]
            ang = math.atan2(d[1], d[0]) - math.pi / 2
            mb.box((cx + d[0] * (s2 / 2 + 0.03), cy + d[1] * (s2 / 2 + 0.03), z1 + (z2 - z1) * 0.55), (1.5, 0.08, 1.5), "boards__black", rotz=ang)
            mb.box((cx + d[0] * (s2 / 2 + 0.06), cy + d[1] * (s2 / 2 + 0.06), z1 + (z2 - z1) * 0.55), (1.2, 0.05, 1.2), "boards__lime_white", rotz=ang)
    z3 = t["h3"]
    s3 = s2 * 0.82
    square_stage(mb, cx, cy, z2, z3, s3, white, trim, lod, info, {}, cap=white, cornice=0.22)
    bay_h = (z3 - z2) * 0.68
    for sd in ("-y", "+x", "+y", "-x"):
        louvre_bay(mb, cx, cy, sd, s3, z2 + 0.9, s3 * 0.5, bay_h, lod)
    if lod <= 1:
        for k in (-1, 1):  # corner pilasters
            for m in (-1, 1):
                mb.box((cx + k * (s3 / 2 + 0.03), cy + m * (s3 / 2 + 0.03), (z2 + z3) / 2), (0.28, 0.28, z3 - z2), trim)
    # two steeple lanterns: in the belfry bays on the +X and -X faces (the level turns the model so one face looks at Charlestown)
    zl = z2 + 0.9 + bay_h * 0.55
    for sx in (-1, 1):
        for dy in (-0.55, 0.55):
            info["lanterns"].append({"p": (cx + sx * (s3 / 2 + 0.05), cy + dy, zl), "n": (sx, 0, 0)})
    # octagonal stage and the spire
    z4 = t["h4"]
    r_oct = s3 * 0.55
    sides = 8 if lod <= 1 else 6
    stack(mb, cx, cy, [z3, z3 + 0.25, z4], [r_oct * 1.18, r_oct * 1.18, r_oct], sides, white)
    if lod == 0:
        for k in range(8):  # balustrade posts
            a = 2 * math.pi * (k + 0.5) / 8
            mb.box((cx + math.cos(a) * r_oct * 1.1, cy + math.sin(a) * r_oct * 1.1, z3 + 0.7), (0.1, 0.1, 0.9), trim, rotz=a)
        mb.prism((cx, cy, z3 + 1.1), (cx, cy, z3 + 1.1 + 0.001), r_oct * 1.1, 8, white, caps=False)
    z5 = t["h5"]
    prof = [(z4, r_oct), (z4 + (z5 - z4) * 0.3, r_oct * 0.62), (z4 + (z5 - z4) * 0.62, r_oct * 0.33), (z4 + (z5 - z4) * 0.88, r_oct * 0.14), (z5, r_oct * 0.07)]
    stack(mb, cx, cy, [p[0] for p in prof], [p[1] for p in prof], sides, white)
    if lod <= 1:
        mb.prism((cx, cy, z5), (cx, cy, z5 + 0.9), 0.1, 6, "boards__black", caps=True, taper=0.7)  # ball and rod
        mb.box((cx, cy, z5 + 1.1), (0.04, 0.9, 0.5), "boards__black")  # vane
    info["colliders"] += [
        {"c": (cx, cy, 8.5), "h": (s / 2, s / 2, 8.5), "rotz": 0},
        {"c": (0, 0, nv["profile"]["zf"] / 2), "h": (nv["D"] / 2, nv["W"] / 2, nv["profile"]["zf"] / 2), "rotz": 0},
    ]
    info["tris"] = mb.tris()
    return mb, info


# ---------------------------------------------------------------- belfry (alarm belfry on the Green)
def build_belfry(spec, tiles, lod, seed):
    mb = MB(f"{spec['id']}_LOD{lod}", tiles, seed)
    s, h = spec.get("s", 3.0), spec.get("h", 5.6)
    info = {"doors": [], "windows": [], "colliders": [{"c": (0, 0, h / 2), "h": (s / 2, s / 2, h / 2), "rotz": 0}]}
    # stone footing, four posts, two girts, braces, a hanging bell, pyramid roof
    mb.box((0, 0, 0.15), (s + 0.5, s + 0.5, 0.3), "stone", mode="box")
    pr = 0.11
    for sx in (-1, 1):
        for sy in (-1, 1):
            mb.box((sx * s / 2, sy * s / 2, h / 2 + 0.15), (pr * 2, pr * 2, h), "timber", mode="box")
    girts = (1.7, 3.4) if lod == 0 else ((3.0,) if lod == 1 else ())
    for gz in girts:
        for (a, b) in (((-s / 2, -s / 2), (s / 2, -s / 2)), ((s / 2, -s / 2), (s / 2, s / 2)), ((s / 2, s / 2), (-s / 2, s / 2)), ((-s / 2, s / 2), (-s / 2, -s / 2))):
            c = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, gz)
            ln = math.hypot(b[0] - a[0], b[1] - a[1])
            mb.box(c, (ln, 0.14, 0.18), "timber", rotz=math.atan2(b[1] - a[1], b[0] - a[0]), mode="box")
    if lod == 0:
        for (a, b, sgn) in (((-s / 2, -s / 2), (s / 2, -s / 2), 1), ((s / 2, s / 2), (-s / 2, s / 2), 1)):
            c = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 2.55)
            mb.box(c, (s * 1.05, 0.1, 0.12), "timber", rotz=math.atan2(b[1] - a[1], b[0] - a[0]), rotx=0.0, mode="box")
    bz = h - 1.0
    if lod <= 1:
        mb.prism((0, 0, bz - 0.35), (0, 0, bz + 0.2), 0.34, 10, "flat_bronze", caps=True, taper=0.62)
        mb.box((0, 0, bz + 0.38), (s * 0.9, 0.12, 0.14), "timber", mode="box")
    ap = h + 1.2
    base = [(-s / 2 - 0.3, -s / 2 - 0.3, h + 0.15), (s / 2 + 0.3, -s / 2 - 0.3, h + 0.15), (s / 2 + 0.3, s / 2 + 0.3, h + 0.15), (-s / 2 - 0.3, s / 2 + 0.3, h + 0.15)]
    for i in range(4):
        a, b = Vector(base[i]), Vector(base[(i + 1) % 4])
        v = [a, b, Vector((0, 0, ap))]
        n = (v[1] - v[0]).cross(v[2] - v[0])
        if n.dot(((a + b) / 2) - Vector((0, 0, h))) < 0:
            n = -n
        mb.face(v, n, "shingle")
    mb.face(list(reversed([Vector(p) for p in base])), (0, 0, -1), "boards__weathered_brown")
    info["tris"] = mb.tris()
    return mb, info


# ---------------------------------------------------------------- wharf
def build_wharf(spec, tiles, lod, seed):
    """Plank pier along +X, deck surface at z 0, piles down into the water, kerb, bollards, a mooring ladder."""
    mb = MB(f"{spec['id']}_LOD{lod}", tiles, seed)
    rnd = random.Random(spec.get("seed", 11))
    L, W = spec["L"], spec["W"]
    t = 0.09
    if lod == 0:
        x = 0.0
        while x < L - 0.05:
            w = min(0.26 + rnd.random() * 0.08, L - x)
            gap = 0.006 + rnd.random() * 0.012
            mb.box((x + w / 2, (rnd.random() - 0.5) * 0.03, -t / 2 + (rnd.random() - 0.5) * 0.012), (w, W + (rnd.random() - 0.5) * 0.05, t), "boards__weathered_brown", rotz=(rnd.random() - 0.5) * 0.02, skip=("-z",), rot=True)
            x += w + gap
    else:
        mb.box((L / 2, 0, -t / 2), (L, W, t), "boards__weathered_brown", skip=("-z",), rot=True)
    for yy in (-W / 2 + 0.3, 0.0, W / 2 - 0.3):
        mb.box((L / 2, yy, -t - 0.15), (L, 0.24, 0.3), "timber", mode="box", skip=("+z",) if lod == 0 else ())
    n = int(L / 2.4) + 1
    for i in range(n):
        px = 0.15 + i * (L - 0.3) / max(1, n - 1)
        for yy in (-W / 2 + 0.2, W / 2 - 0.2):
            mb.prism((px, yy, -3.0), (px, yy, 0.38 if i % 2 == 0 else -0.05), 0.15, 8 if lod == 0 else 5, "timber", caps=lod == 0, taper=0.97)
        if lod == 0:
            mb.box((px, 0, -t - 0.42), (0.2, W - 0.1, 0.18), "timber", mode="box")
    if lod <= 1:
        for yy in (-W / 2 + 0.04, W / 2 - 0.04):  # kerb logs
            mb.box((L / 2, yy, 0.07), (L, 0.16, 0.14), "timber", mode="box")
        for bx in (L * 0.3, L * 0.72):
            mb.prism((bx, W / 2 - 0.4, -0.05), (bx, W / 2 - 0.4, 0.5), 0.15, 8 if lod == 0 else 5, "timber", caps=True, taper=1.0)
    info = {"colliders": [{"c": (L / 2, 0, -0.1), "h": (L / 2, W / 2, 0.15), "rotz": 0}], "berths": [{"p": (L - 0.3, 0.0, 0.0), "n": (1, 0, 0)}], "tris": mb.tris()}
    return mb, info


# ---------------------------------------------------------------- headstones
def _stone(mb, c, w, h, th, yaw, lean, mat, rnd, arc=6):
    """Slate headstone: slab with a round top, standing at c (z = ground), faces toward -Y rotated by yaw."""
    pts = [(-w / 2, 0.0), (w / 2, 0.0)]
    shoulder = h * 0.72
    pts += [(w / 2, shoulder)]
    for k in range(1, arc):
        a = math.pi * k / arc
        pts.append((math.cos(a) * w / 2, shoulder + math.sin(a) * (h - shoulder)))
    pts.append((-w / 2, shoulder))
    cz, sz = math.cos(yaw), math.sin(yaw)

    def P(x, y, z):
        z2 = z + y * lean * 0.5
        return (c[0] + x * cz - y * sz, c[1] + x * sz + y * cz, c[2] + z2 * 1.0)

    front = [P(x, -th / 2, z) for (x, z) in pts]
    back = [P(x, th / 2, z) for (x, z) in reversed(pts)]
    nrm = Vector((-sz, -cz, 0)) * 1.0
    mb.face(front, (-math.sin(yaw), -math.cos(yaw), 0), mat, mode="box")
    mb.face(back, (math.sin(yaw), math.cos(yaw), 0), mat, mode="box")
    for i in range(len(pts)):
        j = (i + 1) % len(pts)
        a, b = pts[i], pts[j]
        q = [P(a[0], -th / 2, a[1]), P(b[0], -th / 2, b[1]), P(b[0], th / 2, b[1]), P(a[0], th / 2, a[1])]
        cen = sum((Vector(v) for v in q), Vector()) / 4
        mid = Vector(P(0, 0, h * 0.4))
        mb.face(q, (cen - mid), mat, mode="box")


def build_headstones(spec, tiles, lod, seed):
    mb = MB(f"{spec['id']}_LOD{lod}", tiles, seed)
    rnd = random.Random(spec.get("seed", 21))
    cols, rows, dx, dy = spec.get("cols", 4), spec.get("rows", 3), spec.get("dx", 1.15), spec.get("dy", 1.7)
    mat = spec.get("mat", "plaster__weathered_grey")
    n = 0
    for r in range(rows):
        for c in range(cols):
            if rnd.random() < spec.get("gap", 0.12):
                continue
            x = (c - (cols - 1) / 2) * dx + (rnd.random() - 0.5) * 0.35
            y = (r - (rows - 1) / 2) * dy + (rnd.random() - 0.5) * 0.4
            w = 0.5 + rnd.random() * 0.25
            h = 0.62 + rnd.random() * 0.4
            arc = (6, 3, 1)[min(lod, 2)]
            _stone(mb, (x, y, 0.0), w, h, 0.1, (rnd.random() - 0.5) * 0.28, (rnd.random() - 0.5) * 0.2, mat, rnd, arc)
            if lod == 0 and rnd.random() < 0.55:
                mb.box((x, y - 0.55, 0.05), (0.3, 0.1, 0.1), mat, mode="box")  # footstone
            n += 1
    mb.box((0, 0, 0.01), (cols * dx, rows * dy, 0.02), "plaster__stain_brown", skip=("-z", "+x", "-x", "+y", "-y")) if lod == 0 and spec.get("pad") else None
    info = {"colliders": [{"c": (0, 0, 0.45), "h": (cols * dx / 2, rows * dy / 2, 0.45), "rotz": 0}], "stones": n, "tris": mb.tris()}
    return mb, info


# ---------------------------------------------------------------- gate, milestone, lantern
def build_gate(spec, tiles, lod, seed):
    mb = MB(f"{spec['id']}_LOD{lod}", tiles, seed)
    gw = spec.get("gap", 2.8)
    for sx in (-1, 1):
        x = sx * (gw / 2 + 0.3)
        mb.box((x, 0, 1.1), (0.6, 0.6, 2.2), "stone", mode="box")
        mb.box((x, 0, 2.28), (0.74, 0.74, 0.16), "stone", mode="box")
        if lod == 0:
            mb.box((x, 0, 2.5), (0.42, 0.42, 0.3), "stone", mode="box")
    if lod <= 1:
        for sx in (-1, 1):  # two plank gate leaves, one with a brace
            c = (sx * gw / 4, 0.05, 0.9)
            mb.box(c, (gw / 2 - 0.08, 0.07, 1.4), "boards__stain_brown", rot=True)
            for zz in (0.35, 1.45):
                mb.box((c[0], 0.11, zz), (gw / 2 - 0.12, 0.05, 0.14), "boards__stain_brown")
    info = {"colliders": [{"c": (-(gw / 2 + 0.3), 0, 1.1), "h": (0.3, 0.3, 1.1), "rotz": 0}, {"c": (gw / 2 + 0.3, 0, 1.1), "h": (0.3, 0.3, 1.1), "rotz": 0}], "anchors": {"doors": [{"p": (0, 0, 0.9), "n": (0, -1, 0), "w": gw, "h": 1.8}]}, "tris": mb.tris()}
    return mb, info


def build_milestone(spec, tiles, lod, seed):
    """Plain stone milestone post: a squared shaft, a bevelled head, a lettered face is left to the decal."""
    mb = MB(f"{spec['id']}_LOD{lod}", tiles, seed)
    w, d, h = 0.36, 0.17, 0.95
    mb.box((0, 0, h / 2 - 0.12), (w, d, h), "stone", mode="box")
    mb.box((0, 0, h - 0.06), (w * 0.9, d * 0.9, 0.13), "stone", mode="box")
    if lod == 0:
        mb.box((0, 0, h + 0.03), (w * 0.7, d * 0.7, 0.07), "stone", mode="box")
    info = {"colliders": [{"c": (0, 0, 0.4), "h": (w / 2, d / 2, 0.45), "rotz": 0}], "tris": mb.tris()}
    return mb, info


def build_lantern(spec, tiles, lod, seed):
    """Pierced tin lantern with a glowing pane band (material env_flat_glow: emissive, set the intensity in the engine)."""
    mb = MB(f"{spec['id']}_LOD{lod}", tiles, seed)
    sides = 8 if lod == 0 else 5
    r, h = 0.075, 0.22
    mb.prism((0, 0, 0.0), (0, 0, 0.03), r * 1.05, sides, "flat_tin", True, 1.0)
    mb.prism((0, 0, 0.03), (0, 0, 0.03 + h), r, sides, "flat_glow", False, 1.02)
    if lod == 0:
        for k in range(4):
            a = math.pi / 2 * k + math.pi / 4
            mb.box((math.cos(a) * r * 1.01, math.sin(a) * r * 1.01, 0.03 + h / 2), (0.014, 0.014, h), "flat_tin", rotz=a)
    mb.prism((0, 0, 0.03 + h), (0, 0, 0.03 + h + 0.07), r * 1.12, sides, "flat_tin", True, 0.45)
    mb.prism((0, 0, 0.03 + h + 0.07), (0, 0, 0.03 + h + 0.1), 0.012, 4, "flat_tin", True, 1.0)
    if lod == 0:  # bail
        for k in range(6):
            a0, a1 = math.pi * k / 6, math.pi * (k + 1) / 6
            p0 = (math.cos(a0) * r, 0, 0.03 + h + 0.09 + math.sin(a0) * 0.08)
            p1 = (math.cos(a1) * r, 0, 0.03 + h + 0.09 + math.sin(a1) * 0.08)
            mb.prism(p0, p1, 0.005, 4, "flat_tin", True, 1.0)
    info = {"colliders": [], "tris": mb.tris(), "anchors": {"lights": [{"p": (0, 0, 0.03 + h / 2), "n": (0, 0, 1)}]}}
    return mb, info


# ---------------------------------------------------------------- tavern forecourt extras
def extra2(mb, ex, lod):
    t = ex["t"]
    if t == "hitching_rail":
        x0, y0, L = ex["at"][0], ex["at"][1], ex["L"]
        for i in range(int(L / 2.0) + 1):
            mb.box((x0 + i * (L / max(1, int(L / 2.0))), y0, 0.55), (0.14, 0.14, 1.1), "timber", mode="box")
        mb.box((x0 + L / 2, y0, 0.95), (L + 0.2, 0.1, 0.12), "timber", mode="box")
    elif t == "bench":
        x, y = ex["at"]
        mb.box((x, y, 0.45), (1.8, 0.4, 0.07), "boards__weathered_brown")
        for sx in (-0.75, 0.75):
            mb.box((x + sx, y, 0.22), (0.1, 0.36, 0.44), "boards__weathered_brown")
    elif t == "block":
        x, y = ex["at"]
        mb.box((x, y, 0.2), (0.7, 0.55, 0.4), "stone", mode="box")
    elif t == "brazier":
        x, y = ex["at"]
        for sx in (-1, 1):
            for sy in (-1, 1):
                mb.box((x + sx * 0.28, y + sy * 0.28, 0.35), (0.05, 0.05, 0.7), "flat_tin")
        mb.prism((x, y, 0.65), (x, y, 0.82), 0.4, 10, "flat_tin", True, 0.82)
        mb.prism((x, y, 0.8), (x, y, 0.84), 0.33, 10, "flat_ember", True, 1.0)
    elif t == "beam":
        mb.box(ex["c"], ex["s"], ex["mat"], rotz=math.radians(ex.get("rotz", 0)), mode="box")


def build_house2(spec, tiles, lod, seed):
    s = dict(spec)
    old = [e for e in spec.get("extras", []) if e["t"] in ("sign", "box")]
    new = [e for e in spec.get("extras", []) if e["t"] not in ("sign", "box")]
    s["extras"] = old
    mb, info = envkit.build_house(s, tiles, lod, seed)
    for ex in new:
        if lod <= ex.get("maxLod", 0):
            extra2(mb, ex, lod)
    info["tris"] = mb.tris()
    return mb, info


def build_hall2(spec, tiles, lod, seed):
    s = dict(spec)
    new = [e for e in spec.get("extras", []) if e["t"] not in ("sign", "box")]
    s["extras"] = [e for e in spec.get("extras", []) if e["t"] in ("sign", "box")]
    mb, info = envkit.build_hall(s, tiles, lod, seed)
    for ex in new:
        if lod <= ex.get("maxLod", 0):
            extra2(mb, ex, lod)
    info["tris"] = mb.tris()
    return mb, info


# ---------------------------------------------------------------- frontier and Saratoga kit (ART-17)
def _segs(a, b, gaps):
    """The parts of the span [a, b] left after cutting the (g0, g1) gaps."""
    out, cur = [], a
    for g0, g1 in sorted(gaps):
        if g0 > cur:
            out.append((cur, min(g0, b)))
        cur = max(cur, g1)
    if cur < b:
        out.append((cur, b))
    return [(p, q) for p, q in out if q - p > 0.05]


def build_logcabin(spec, tiles, lod, seed):
    """Notched round-log cabin: courses of logs with saddle-notched overhanging corners, a plank door, openings cut from the
    log courses (no glass), riven-board gable roof on purlin logs, a stone gable-end chimney on piers. Ridge along X, front
    toward -Y. LOD0 octagonal logs, LOD1 boxed logs, LOD2 four boxes."""
    mb = MB(f"{spec['id']}_LOD{lod}", tiles, seed)
    rnd = random.Random(spec.get("seed", 5))
    W, D = spec["W"], spec["D"]
    dl = spec.get("logD", 0.26)
    r = dl / 2
    pitch = dl * 0.8
    nc = spec.get("courses", 9)
    z0 = spec.get("sill", 0.32)
    ov = spec.get("notch", 0.3)
    logm = spec.get("logMat", "timber")
    plank = spec.get("plankMat", "boards__weathered_brown")
    roofm = spec.get("roofMat", "boards__weathered_brown")
    sides = (8, 5, 4)[min(lod, 2)]
    door = spec.get("door")
    wins = spec.get("windows", [])
    Hw = z0 + nc * pitch + r  # top of the wall logs
    info = {"doors": [], "windows": [], "colliders": []}

    def gaps_for(wall, zl, zh):
        g = []
        if wall == "front" and door and zl < z0 + door["h"]:
            g.append((door["u"] - door["w"] / 2, door["u"] + door["w"] / 2))
        for w in wins:
            if w["wall"] == wall and zh > w["z"] and zl < w["z"] + w["h"]:
                g.append((w["u"] - w["w"] / 2, w["u"] + w["w"] / 2))
        return g

    def log(p0, p1, rad):
        if lod == 0:
            mb.prism(p0, p1, rad, sides, logm, True, 1.0)
        elif lod == 1:
            d = Vector(p1) - Vector(p0)
            mb.box(((p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2, (p0[2] + p1[2]) / 2), (abs(d.x) + 0.0001 if abs(d.x) > 1e-6 else rad * 2, abs(d.y) if abs(d.y) > 1e-6 else rad * 2, rad * 2), logm, mode="box")

    if lod <= 1:
        for i in range(nc):
            zf = z0 + r + i * pitch
            zs = zf + pitch / 2
            jit = (rnd.random() - 0.5) * 0.012 if lod == 0 else 0.0
            for wall, yy in (("front", -D / 2), ("back", D / 2)):
                for a, b in _segs(-W / 2 - ov, W / 2 + ov, [(g0 - 0.0, g1) for g0, g1 in gaps_for(wall, zf - r, zf + r)]):
                    log((a, yy, zf + jit), (b, yy, zf + jit), r * (0.96 + 0.08 * rnd.random()))
            for wall, xx in (("left", -W / 2), ("right", W / 2)):
                for a, b in _segs(-D / 2 - ov, D / 2 + ov, gaps_for(wall, zs - r, zs + r)):
                    log((xx, a, zs + jit), (xx, b, zs + jit), r * (0.96 + 0.08 * rnd.random()))
    else:
        for sx in (-1, 1):
            mb.box((sx * W / 2, 0, (z0 + Hw) / 2), (dl, D + dl, Hw - z0), logm, mode="box")
        for sy in (-1, 1):
            mb.box((0, sy * D / 2, (z0 + Hw) / 2), (W + dl, dl, Hw - z0), logm, mode="box")
    # stone corner piers and the door step
    if lod <= 1:
        for sx in (-1, 1):
            for sy in (-1, 1):
                mb.box((sx * (W / 2 + 0.05), sy * (D / 2 + 0.05), z0 / 2), (0.55, 0.55, z0 + 0.02), "stone", mode="box")
    if door:
        u, w, h = door["u"], door["w"], door["h"]
        if lod == 0:
            for sx in (-1, 1):
                mb.box((u + sx * (w / 2 + 0.05), -D / 2 - r + 0.02, z0 + h / 2), (0.1, 0.1, h + 0.1), logm, mode="box")
            mb.box((u, -D / 2 - r + 0.02, z0 + h + 0.05), (w + 0.2, 0.1, 0.1), logm, mode="box")
            mb.box((u, -D / 2, z0 + h / 2), (w - 0.02, 0.06, h - 0.02), plank, rot=True)
            for zz in (0.35, h - 0.35):
                mb.box((u, -D / 2 - 0.04, z0 + zz), (w - 0.08, 0.04, 0.12), plank)
            mb.box((u, -D / 2 - r - 0.28, 0.07), (w + 0.5, 0.55, 0.14), "stone", mode="box")
        else:
            mb.box((u, -D / 2 - r + 0.01, z0 + h / 2), (w, 0.05, h), plank, rot=True)
        info["doors"].append({"p": (u, -D / 2 - r, z0 + h / 2), "n": (0, -1, 0), "w": w, "h": h})
    for w in wins:
        wall = w["wall"]
        if wall in ("front", "back"):
            sgn = -1 if wall == "front" else 1
            c = (w["u"], sgn * (D / 2 + r - 0.04), w["z"] + w["h"] / 2)
            sz = (w["w"], 0.05, w["h"])
            n = (0, sgn, 0)
        else:
            sgn = -1 if wall == "left" else 1
            c = (sgn * (W / 2 + r - 0.04), w["u"], w["z"] + w["h"] / 2)
            sz = (0.05, w["w"], w["h"])
            n = (sgn, 0, 0)
        mb.box(c, sz, "boards__black", mode="box")
        if lod == 0:
            cc = (c[0], c[1] + n[1] * 0.06, c[2]) if n[1] else (c[0] + n[0] * 0.06, c[1], c[2])
            if n[1]:
                mb.box((cc[0], cc[1], cc[2] + w["h"] / 2 + 0.03), (w["w"] + 0.14, 0.06, 0.07), logm, mode="box")
                mb.box((cc[0], cc[1], cc[2] - w["h"] / 2 - 0.03), (w["w"] + 0.14, 0.06, 0.07), logm, mode="box")
            else:
                mb.box((cc[0], cc[1], cc[2] + w["h"] / 2 + 0.03), (0.06, w["w"] + 0.14, 0.07), logm, mode="box")
                mb.box((cc[0], cc[1], cc[2] - w["h"] / 2 - 0.03), (0.06, w["w"] + 0.14, 0.07), logm, mode="box")
        info["windows"].append({"p": c, "n": n, "w": w["w"], "h": w["h"]})
    # gable: side-wall logs shorten toward the ridge (LOD0, LOD1 as a triangle), purlin ends, then the roof
    pitch_deg = spec.get("roofPitch", 31)
    rh = (D / 2 + 0.05) * math.tan(math.radians(pitch_deg))
    zr = Hw + rh
    if lod <= 1:
        j = 0
        while True:
            zl = Hw + r * 0.6 + j * pitch
            half = (D / 2 + 0.05) * (1 - (zl + r - Hw) / rh)
            if half < 0.28 or zl > zr - 0.1:
                break
            if lod == 0:
                for sx in (-1, 1):
                    mb.prism((sx * W / 2, -half, zl), (sx * W / 2, half, zl), r * 0.95, sides, logm, True, 1.0)
            j += 1
        if lod == 1:
            for sx in (-1, 1):
                mb.face([(sx * W / 2, -D / 2 - 0.1, Hw), (sx * W / 2, D / 2 + 0.1, Hw), (sx * W / 2, 0, zr)], (sx, 0, 0), logm, mode="box")
        if lod == 0:
            for k in range(3):  # purlin and ridge pole ends past the gable
                yy = (-1 + k) * (D / 2) * 0.55 if k != 1 else 0.0
                zz = Hw + rh * (1 - abs(yy) / (D / 2 + 0.05)) + 0.04
                mb.prism((-W / 2 - ov - 0.5, yy, zz), (W / 2 + ov + 0.5, yy, zz), 0.07, 6, logm, True, 1.0)
    else:
        for sx in (-1, 1):
            mb.face([(sx * W / 2, -D / 2 - 0.1, Hw), (sx * W / 2, D / 2 + 0.1, Hw), (sx * W / 2, 0, zr)], (sx, 0, 0), logm, mode="box")
    eave, rake, thick = spec.get("eave", 0.38), spec.get("rake", 0.4), 0.07
    for sy in (-1, 1):
        y0, y1 = sy * (D / 2 + 0.05), 0.0
        mb.slab(y0, Hw, y1, zr, -W / 2 - rake, W / 2 + rake, thick, eave if lod < 2 else eave * 0.5, 0.05, roofm, mat_edge=roofm)
    if lod == 0:
        for sy in (-1, 1):  # riven boards held down by weight poles
            for zz in (0.25, 0.62):
                yy = sy * (D / 2 + 0.05) * (1 - zz / (rh + 0.0001) * 0.55)
                mb.prism((-W / 2 - rake, yy, Hw + (zr - Hw) * (1 - abs(yy) / (D / 2 + 0.05)) + 0.09), (W / 2 + rake, yy, Hw + (zr - Hw) * (1 - abs(yy) / (D / 2 + 0.05)) + 0.09), 0.045, 5, logm, True, 1.0)
    # chimney: a stone stack against the +X gable (a fireplace of fieldstone, narrowing above the roof)
    if spec.get("chimney", True):
        cx = W / 2 + r + 0.5
        zt = zr + 0.9
        mb.box((cx, 0, z0 + 1.1), (1.1, 2.0, z0 + 2.2), "stone", mode="box") if lod <= 1 else None
        zb2 = z0 + 2.2
        mb.box((cx - 0.05, 0, (zb2 + zt) / 2), (0.95, 1.3, zt - zb2), "stone", mode="box")
        if lod <= 1:
            mb.box((cx - 0.05, 0, zt + 0.07), (1.1, 1.45, 0.14), "stone", mode="box")
        info["chimneys"] = [{"p": (cx - 0.05, 0, zt + 0.14)}]
        info["colliders"].append({"c": (cx, 0, zt / 2), "h": (0.55, 0.95, zt / 2), "rotz": 0})
    info["colliders"].append({"c": (0, 0, Hw / 2), "h": (W / 2 + 0.15, D / 2 + 0.15, Hw / 2), "rotz": 0})
    info["extra"] = {"size": [W, D, round(zr, 2)], "courses": nc}
    info["tris"] = mb.tris()
    return mb, info


def build_stockade(spec, tiles, lod, seed):
    """Palisade of pointed upright logs set side by side, two rails behind. L along X from 0; gate variant: two tall posts, a
    lintel and two plank leaves (anchor for the door)."""
    mb = MB(f"{spec['id']}_LOD{lod}", tiles, seed)
    rnd = random.Random(spec.get("seed", 3))
    L, H = spec["L"], spec.get("H", 3.4)
    r = spec.get("logR", 0.115)
    sides = (8, 5, 4)[min(lod, 2)]
    info = {"colliders": [], "anchors": {}}
    if spec.get("gate"):
        gw = spec.get("gap", 3.2)
        PH = H + 0.7
        for sx in (-1, 1):
            x = sx * (gw / 2 + 0.2)
            mb.prism((x, 0, -0.5), (x, 0, PH), 0.2, 8 if lod == 0 else 5, "timber", True, 1.0)
        mb.box((0, 0, PH - 0.35), (gw + 0.8, 0.28, 0.3), "timber", mode="box")
        if lod <= 1:
            for sx in (-1, 1):
                mb.box((sx * gw / 4, 0.02, H / 2 - 0.1), (gw / 2 - 0.06, 0.1, H - 0.3), "boards__weathered_brown", rot=True)
                for zz in (0.5, H - 0.9):
                    mb.box((sx * gw / 4, 0.1, zz), (gw / 2 - 0.1, 0.07, 0.16), "boards__weathered_brown")
        for sx in (-1, 1):  # a short stockade return each side
            if lod >= 2:
                mb.box((sx * (gw / 2 + 0.55 + 0.8), 0, H / 2), (1.6, 0.24, H), "timber", mode="box")
                continue
            n = int(1.6 / (2 * r + 0.015))
            for i in range(n):
                x = sx * (gw / 2 + 0.55 + i * (2 * r + 0.015))
                h = H + (rnd.random() - 0.5) * 0.3
                mb.prism((x, 0, -0.45), (x, 0, h - 0.35), r, sides, "timber", False, 1.0)
                mb.prism((x, 0, h - 0.35), (x, 0, h), r, sides, "timber", True, 0.12)
        info["anchors"]["doors"] = [{"p": (0, 0, 1.2), "n": (0, -1, 0), "w": gw, "h": 2.4}]
        info["colliders"] = [{"c": (-(gw / 2 + 0.2), 0, PH / 2), "h": (0.22, 0.22, PH / 2), "rotz": 0}, {"c": (gw / 2 + 0.2, 0, PH / 2), "h": (0.22, 0.22, PH / 2), "rotz": 0}]
    elif lod <= 1:
        n = int(L / (2 * r + 0.012))
        for i in range(n):
            x = r + i * (2 * r + 0.012)
            h = H + (rnd.random() - 0.5) * 0.34
            y = (rnd.random() - 0.5) * 0.03
            mb.prism((x, y, -0.45), (x, y, h - 0.35), r * (0.96 + 0.1 * rnd.random()), sides, "timber", False, 1.0)
            mb.prism((x, y, h - 0.35), (x, y, h), r, sides, "timber", True, 0.12)
        for zz in (0.9, 2.2):
            mb.box((L / 2, r + 0.07, zz), (L, 0.09, 0.15), "timber", mode="box")
        info["colliders"] = [{"c": (L / 2, 0, H / 2), "h": (L / 2, r + 0.08, H / 2), "rotz": 0}]
    else:
        mb.box((L / 2, 0, H / 2), (L, 0.24, H), "timber", mode="box")
        info["colliders"] = [{"c": (L / 2, 0, H / 2), "h": (L / 2, 0.12, H / 2), "rotz": 0}]
    info["tris"] = mb.tris()
    return mb, info


def build_breastwork(spec, tiles, lod, seed):
    """Log-and-earth breastwork: horizontal logs stacked between paired stakes, an earth bank sloping away behind. L along X,
    the enemy side toward -Y (the log face), the bank toward +Y."""
    mb = MB(f"{spec['id']}_LOD{lod}", tiles, seed)
    rnd = random.Random(spec.get("seed", 9))
    L, H = spec["L"], spec.get("H", 1.5)
    r = 0.16
    nc = int(H / 0.27)
    sides = (8, 5, 4)[min(lod, 2)]
    if lod <= 1:
        for i in range(nc):
            off = 0.0 if i % 2 == 0 else 0.35
            mb.prism((-0.1 + off * 0, (rnd.random() - 0.5) * 0.03, r + i * 0.27), (L + 0.1, (rnd.random() - 0.5) * 0.03, r + i * 0.27), r, sides, "timber", True, 0.97)
        stakes = int(L / 1.5) + 1
        for k in range(stakes):
            x = k * L / max(1, stakes - 1)
            mb.prism((x, -0.2, 0.0), (x, -0.2, H + 0.35), 0.07, 5 if lod == 0 else 4, "timber", True, 0.9)
            mb.prism((x, 0.2, 0.0), (x, 0.2, H + 0.25), 0.07, 5 if lod == 0 else 4, "timber", True, 0.9)
    else:
        mb.box((L / 2, 0, H / 2), (L, 0.36, H), "timber", mode="box")
    # earth bank: a wedge behind the logs
    d = spec.get("bank", 2.6)
    top = H + 0.12
    a, b, c_, e = (-0.1, 0.18, top), (L + 0.1, 0.18, top), (L + 0.1, 0.18 + d, 0.0), (-0.1, 0.18 + d, 0.0)
    mb.face([a, b, c_, e], (0, 0.6, 1), "dirt_road", mode="box")
    mb.face([(-0.1, 0.18, 0.0), (-0.1, 0.18 + d, 0.0), (-0.1, 0.18, top)], (-1, 0, 0), "dirt_road", mode="box")
    mb.face([(L + 0.1, 0.18, 0.0), (L + 0.1, 0.18, top), (L + 0.1, 0.18 + d, 0.0)], (1, 0, 0), "dirt_road", mode="box")
    info = {"colliders": [{"c": (L / 2, 0.9, H / 2), "h": (L / 2, 1.1, H / 2), "rotz": 0}], "tris": mb.tris()}
    return mb, info


def build_abatis(spec, tiles, lod, seed):
    """Abatis: felled trunks lying with their branched crowns toward the enemy (-Y), tangled, in a band L along X."""
    mb = MB(f"{spec['id']}_LOD{lod}", tiles, seed)
    rnd = random.Random(spec.get("seed", 15))
    L = spec["L"]
    n = spec.get("trunks", 7)
    for i in range(n):
        x = -L / 2 + (i + 0.5) * L / n + (rnd.random() - 0.5) * 0.4
        yaw = math.radians(-90 + (rnd.random() - 0.5) * 50)
        rise = math.radians(14 + rnd.random() * 14)
        length = 3.4 + rnd.random() * 1.6
        base = Vector((x, 1.4 + rnd.random() * 0.6, 0.35))
        dirv = Vector((math.cos(yaw) * math.cos(rise), math.sin(yaw) * math.cos(rise), math.sin(rise)))
        tip = base + dirv * length
        mb.prism(base, tip, 0.13, 6 if lod == 0 else 4, "timber", True, 0.45)
        nb = (6, 3)[min(lod, 1)]
        for k in range(nb):
            t = 0.35 + 0.6 * (k + rnd.random() * 0.6) / nb
            p = base + dirv * (length * t)
            side = Vector((-dirv.y, dirv.x, 0)).normalized() * (1 if k % 2 == 0 else -1)
            bd = (dirv * 0.6 + side * 0.55 + Vector((0, 0, 0.5 + rnd.random() * 0.3))).normalized()
            q = p + bd * (1.1 + rnd.random() * 0.8)
            mb.prism(p, q, 0.04, 4, "timber", True, 0.3)
    info = {"colliders": [{"c": (0, -0.4, 0.5), "h": (L / 2, 2.2, 0.55), "rotz": 0}], "tris": mb.tris()}
    return mb, info


_ATLAS_LEAF = None


def build_crop(spec, tiles, lod, seed):
    """Standing grain patch: crossed upright cards from the wheat cells of the leaf atlas, W by D metres centred on the origin."""
    global _ATLAS_LEAF
    import json
    import os

    from treegen import cell_rect

    if _ATLAS_LEAF is None:
        here = os.path.dirname(os.path.abspath(__file__))
        _ATLAS_LEAF = json.load(open(os.path.join(here, "..", "specs", "env", "trees.json"), encoding="utf8"))["atlasLeaf"]
    mb = MB(f"{spec['id']}_LOD{lod}", tiles, seed)
    rnd = random.Random(spec.get("seed", 21))
    W, D = spec["W"], spec["D"]
    dens = spec.get("density", 3.4) / (1, 3.2, 12)[min(lod, 2)]
    n = max(3, int(W * D * dens))
    sc = (1.0, 1.7, 3.2)[min(lod, 2)]
    h0 = spec.get("height", 1.0)
    paints = spec.get("paints", ["wheat_gold", "wheat_pale"])
    for i in range(n):
        x, y = (rnd.random() - 0.5) * W, (rnd.random() - 0.5) * D
        ci = 0 if rnd.random() < 0.65 else 1
        rect = cell_rect(_ATLAS_LEAF, _ATLAS_LEAF["cells"][("wheat_a", "wheat_b")[ci]])
        mat = f"tree_leaf__{paints[ci]}"
        h = h0 * (0.85 + 0.3 * rnd.random()) * (1 if lod == 0 else 0.95)
        w = 0.72 * sc * (0.85 + 0.3 * rnd.random())
        yaw = rnd.random() * math.pi
        lean = (rnd.random() - 0.5) * 0.18
        for k in range(2):
            a = yaw + k * math.pi / 2
            ux, uy = math.cos(a), math.sin(a)
            lx, ly = -math.sin(a) * lean * h, math.cos(a) * lean * h
            p0 = (x - ux * w / 2, y - uy * w / 2, 0.0)
            p1 = (x + ux * w / 2, y + uy * w / 2, 0.0)
            p2 = (p1[0] + lx, p1[1] + ly, h)
            p3 = (p0[0] + lx, p0[1] + ly, h)
            u0, v0, u1, v1 = rect
            mb.face([p0, p1, p2, p3], (-uy, ux, 0), mat, uvs=[(u0, v0), (u1, v0), (u1, v1), (u0, v1)])
    info = {"colliders": [], "tris": mb.tris(), "extra": {"size": [W, D, h0], "clusters": n}}
    return mb, info


BUILDERS = {
    "church": build_church,
    "belfry": build_belfry,
    "wharf": build_wharf,
    "headstones": build_headstones,
    "gate": build_gate,
    "milestone": build_milestone,
    "lantern": build_lantern,
    "house": build_house2,
    "hall": build_hall2,
    "wall": envkit.build_wall,
    "bridge": envkit.build_bridge,
    "splitrail": envkit.build_splitrail,
    "postrail": envkit.build_postrail,
    "logcabin": build_logcabin,
    "stockade": build_stockade,
    "breastwork": build_breastwork,
    "abatis": build_abatis,
    "crop": build_crop,
}
