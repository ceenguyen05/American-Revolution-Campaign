"""envkit9.py: art pass 2026-12-15 (audit item 4), better shapes for the small props the M10 to M12 missions put in front of the camera:
the hand lantern (round glass, tin ribs, pierced cone, candle, ring), the milestone (footing, shaft, half-round head), the slate headstones
(tripartite and arched tops, chamfered edge, a raised emblem and lichen), and the flour sacks (a lofted sack with a tied neck, replacing the
boxes). Kept apart from envkit2 and envkit7 so no earlier asset changes its build hash; 69_props_detail_build.py runs these builders.
Same contract as the older kits: every builder returns (MB, info) for one LOD. Metres, Z up; the glTF export turns that into Y up with
-Y here facing +Z. Own geometry, no third-party source."""
import math
import random

from mathutils import Vector

from envgen import MB

SACK = "plaster__lime_white"  # the pale paint stands in for sacking (no canvas texture in the library)
STRING = "plaster__weathered_brown"
TIMBER = "timber"


# ---------------------------------------------------------------- helpers
def solid(mb, verts, faces, axis_of, mat, smooth=True):
    """Shared-vertex mesh; each face is wound outward from `axis_of(point)` (the nearest point of the solid's axis)."""
    bv = [mb.bm.verts.new(Vector(v)) for v in verts]
    tu, tv = mb.tiles[mat.split("__")[0]]
    for fi in faces:
        hint = None
        if isinstance(fi, tuple):  # (indices, outward direction): end caps, where the radial test has no say
            fi, hint = fi
        pts = [bv[i].co for i in fi]
        n = (pts[1] - pts[0]).cross(pts[2] - pts[0])
        cen = sum(pts, Vector()) / len(pts)
        order = list(fi)
        ref = Vector(hint) if hint is not None else cen - Vector(axis_of(cen))
        if n.dot(ref) < 0:
            order.reverse()
            n = -n
        try:
            f = mb.bm.faces.new([bv[i] for i in order])
        except ValueError:
            continue
        f.material_index = mb.mi(mat)
        f.smooth = smooth
        nn = n.normalized() if n.length > 1e-9 else Vector((0, 0, 1))
        ax = max(range(3), key=lambda i: abs(nn[i]))
        a, b = [(1, 2), (0, 2), (0, 1)][ax]
        for loop in f.loops:
            p = loop.vert.co
            loop[mb.uv].uv = (p[a] / tu + mb.off[0], p[b] / tv + mb.off[1])


def ring_faces(nrings, n, base=0, close_first=False, close_last=False):
    """Quad faces between consecutive rings of n vertices (ring r starts at base + r * n), plus optional fan caps (centre vertices follow)."""
    faces = []
    for r in range(nrings - 1):
        for i in range(n):
            j = (i + 1) % n
            faces.append([base + r * n + i, base + r * n + j, base + (r + 1) * n + j, base + (r + 1) * n + i])
    return faces


def _lerp_table(tab, t):
    if t <= tab[0][0]:
        return tab[0][1]
    for (t0, v0), (t1, v1) in zip(tab, tab[1:]):
        if t <= t1:
            return v0 + (v1 - v0) * (t - t0) / max(1e-9, t1 - t0)
    return tab[-1][1]


# ---------------------------------------------------------------- flour sacks
SACK_PROFILE = [(0.0, 0.50), (0.05, 0.86), (0.18, 1.0), (0.45, 1.0), (0.72, 0.95), (0.84, 0.66), (0.90, 0.36), (1.0, 0.46)]


def bag(mb, c, size, lod=0, along_x=True, yaw=0.0, rnd=None):
    """One flour sack: a lofted body, full belly, rounded closed end and a tied neck with a tuft, lying with its underside at c[2].
    size = (across, along, height) of the sack as it lies; along_x puts the long axis on X, else on Y."""
    rnd = rnd or random.Random(7)
    x, y, z = c
    hgt = size[2]
    b = hgt / 2
    L = max(size[0], size[1])  # the long axis follows the bigger of the two plan sizes
    a = min(size[0], size[1]) / 2
    sides = (6, 5, 4)[min(lod, 2)]
    if lod >= 2:
        mb.box((x, y, z + hgt * 0.42), (size[0], size[1], hgt * 0.84), SACK, mode="box")
        return
    stations = [SACK_PROFILE[i] for i in ((0, 1, 2, 3, 4, 5, 6, 7) if lod == 0 else (0, 2, 5, 7))]
    flat = 0.72
    long_axis_is_x = size[0] >= size[1]
    cz = z + hgt / 2
    cs, sn = math.cos(yaw), math.sin(yaw)
    verts, faces = [], []
    for k, (t, rf) in enumerate(stations):
        s = (t - 0.5) * L
        sag = -0.02 * math.sin(math.pi * t) * hgt
        for i in range(sides):
            ang = 2 * math.pi * i / sides + math.pi / sides
            u = math.cos(ang) * a * rf
            v = math.sin(ang) * b * rf
            if v < -b * flat * (rf if rf > 0.3 else 1.0):
                v = -b * flat * (rf if rf > 0.3 else 1.0)  # the sack sits on its flat belly
            v += sag
            # a small irregularity so a stack does not look cloned
            u *= 1.0 + 0.04 * math.sin(i * 1.7 + k + (c[0] * 13 + c[1] * 7))
            px, py = (s, u) if long_axis_is_x else (u, s)
            verts.append((x + px * cs - py * sn, y + px * sn + py * cs, cz + v))
    n = sides
    faces += ring_faces(len(stations), n)
    axis_dir = Vector((cs, sn, 0.0)) if long_axis_is_x else Vector((-sn, cs, 0.0))
    for ring, idx in ((0, 0), (len(stations) - 1, 1)):
        cx = sum(verts[ring * n + i][0] for i in range(n)) / n
        cy = sum(verts[ring * n + i][1] for i in range(n)) / n
        czz = sum(verts[ring * n + i][2] for i in range(n)) / n
        verts.append((cx, cy, czz))
        cv = len(verts) - 1
        for i in range(n):
            faces.append(([cv, ring * n + i, ring * n + (i + 1) % n], axis_dir * (1.0 if idx else -1.0)))

    def axis_pt(p):
        # nearest point on the sack's long axis through the underside centre
        dx, dy = p.x - x, p.y - y
        px, py = dx * cs + dy * sn, -dx * sn + dy * cs
        s = px if long_axis_is_x else py
        ax_, ay_ = (s, 0.0) if long_axis_is_x else (0.0, s)
        return (x + ax_ * cs - ay_ * sn, y + ax_ * sn + ay_ * cs, cz)

    solid(mb, verts, faces, axis_pt, SACK, smooth=True)


def build_flourstack(spec, tiles, lod, seed):
    """A stack of flour sacks (Bouquet's convoy carried flour in bags, Bushy Run 1763): sacks 0.72 by 0.36 by 0.2 m laid in courses that alternate
    direction and narrow upward; spec.rows is the sacks across the bottom course. Design estimate."""
    mb = MB(f"{spec['id']}_LOD{lod}", tiles, seed)
    rnd = random.Random(seed)
    rows = int(spec.get("rows", 4))
    bw, bl, bh = 0.36, 0.72, 0.2
    z = 0.0
    for course in range(max(2, rows - 1)):
        n = rows - course
        along_x = course % 2 == 0
        for i in range(n):
            off = (i - (n - 1) / 2) * (bw + 0.02)
            for j in (-1, 1):
                pos = (off, j * (bl * 0.5 + 0.015)) if along_x else (j * (bl * 0.5 + 0.015), off)
                size = (bw, bl, bh) if along_x else (bl, bw, bh)
                bag(mb, (pos[0] + rnd.uniform(-0.012, 0.012), pos[1] + rnd.uniform(-0.012, 0.012), z), size, lod, True, rnd.uniform(-0.05, 0.05), rnd)
        z += bh
    half = rows * (bw + 0.02) / 2
    info = {"colliders": [{"c": (0, 0, z / 2), "h": (max(half, bl + 0.05), max(half, bl + 0.05), z / 2), "rotz": 0}], "tris": mb.tris(),
            "extra": {"size": [2 * max(half, bl + 0.05), 2 * max(half, bl + 0.05), z], "note": "origin on the ground at the stack centre"}}
    return mb, info


def build_flourpack(spec, tiles, lod, seed):
    """A packhorse's flour load (Bouquet's convoy had about 340 horses): a wooden pack saddle with a sack slung on each side and one lashed on
    top. Origin at the horse's back centre (kit anchor saddleSeat), 1.0 m wide, along Y for the horse, the side sacks hang to -0.5 m."""
    mb = MB(f"{spec['id']}_LOD{lod}", tiles, seed)
    rnd = random.Random(seed)
    for sx in (-1, 1):
        mb.box((sx * 0.14, 0, 0.05), (0.06, 0.8, 0.16), TIMBER, mode="box")  # saddle bar
        bag(mb, (sx * 0.34, 0, -0.5), (0.3, 0.62, 0.6), lod, False, 0.0, rnd)
        if lod <= 1:
            mb.box((sx * 0.2, 0, 0.0), (0.04, 0.5, 0.05), TIMBER, mode="box")  # sling strap
    mb.box((0, 0, 0.1), (0.4, 0.7, 0.06), TIMBER, mode="box")  # saddle top
    bag(mb, (0, 0, 0.13), (0.4, 0.62, 0.34), lod, False, 0.0, rnd)
    info = {"colliders": [], "tris": mb.tris(), "extra": {"size": [1.0, 0.8, 1.3], "note": "origin at the horse back centre; sacks hang to -0.5 m"}}
    return mb, info


# ---------------------------------------------------------------- hand lantern
def build_lantern(spec, tiles, lod, seed):
    """Hand lantern: a round tin base with a rim, a round glass chimney (emissive pane, flat_glow) held by six tin ribs, a candle inside, a
    pierced tin cone with a vent cap and a ring handle. The pierced holes are dark spots on the cone. About 0.36 m tall to the ring."""
    mb = MB(f"{spec['id']}_LOD{lod}", tiles, seed)
    sides = (12, 8, 6)[min(lod, 2)]
    r, h = 0.068, 0.175
    z0 = 0.0
    # base: disc with a stepped rim
    mb.prism((0, 0, z0), (0, 0, z0 + 0.012), r * 1.18, sides, "flat_tin", True, 1.0)
    mb.prism((0, 0, z0 + 0.012), (0, 0, z0 + 0.03), r * 1.06, sides, "flat_tin", True, 0.94)
    zg = z0 + 0.03
    # glass chimney
    mb.prism((0, 0, zg), (0, 0, zg + h), r, sides, "flat_glow", False, 1.0)
    if lod == 0:
        nb = 6
        for k in range(nb):
            a = 2 * math.pi * k / nb + math.pi / nb
            mb.prism((math.cos(a) * r * 1.005, math.sin(a) * r * 1.005, zg), (math.cos(a) * r * 1.005, math.sin(a) * r * 1.005, zg + h), 0.0055, 4, "flat_tin", False, 1.0)
    if lod <= 1:
        for zz in (zg + h * 0.02, zg + h - 0.008):
            mb.prism((0, 0, zz), (0, 0, zz + 0.012), r * 1.04, sides, "flat_tin", False, 1.0)  # top and bottom bands
    if lod == 0:
        mb.prism((0, 0, zg), (0, 0, zg + 0.085), 0.011, 6, "plaster__lime_white", True, 0.9)  # candle
        mb.prism((0, 0, zg + 0.085), (0, 0, zg + 0.1), 0.0025, 3, "plaster__black", False, 1.0)  # wick
    zt = zg + h
    # pierced cone, vent chimney and cap
    mb.prism((0, 0, zt), (0, 0, zt + 0.075), r * 1.08, sides, "flat_tin", True, 0.34)
    mb.prism((0, 0, zt + 0.075), (0, 0, zt + 0.1), 0.026, 6 if lod == 0 else 4, "flat_tin", True, 0.9)
    mb.prism((0, 0, zt + 0.1), (0, 0, zt + 0.112), 0.034, 6 if lod == 0 else 4, "flat_tin", True, 0.5)
    if lod == 0:
        for row, (zz, rr, cnt) in enumerate(((zt + 0.016, r * 0.99, 7), (zt + 0.037, r * 0.80, 7), (zt + 0.056, r * 0.62, 5))):
            for k in range(cnt):
                a = 2 * math.pi * (k + 0.5 * (row % 2)) / cnt
                c = Vector((math.cos(a) * rr, math.sin(a) * rr, zz))
                nrm = Vector((math.cos(a), math.sin(a), 0.42)).normalized()
                tdir = Vector((-math.sin(a), math.cos(a), 0.0))
                up = nrm.cross(tdir)
                s = 0.0075
                pts = [c + tdir * s + up * s, c - tdir * s + up * s, c - tdir * s - up * s, c + tdir * s - up * s]
                pts = [p + nrm * 0.002 for p in pts]
                mb.face(pts, nrm, "plaster__black", mode="box")
        # ring handle on the cap and a loop bail on the side
        zc = zt + 0.112
        for k in range(10):
            a0, a1 = math.pi * k / 10, math.pi * (k + 1) / 10
            p0 = (math.cos(a0) * 0.045, 0, zc + 0.004 + math.sin(a0) * 0.05)
            p1 = (math.cos(a1) * 0.045, 0, zc + 0.004 + math.sin(a1) * 0.05)
            mb.prism(p0, p1, 0.0045, 4, "flat_tin", False, 1.0)
    elif lod == 1:
        mb.prism((-0.045, 0, zt + 0.112), (0.045, 0, zt + 0.112), 0.006, 4, "flat_tin", True, 1.0)
    info = {"colliders": [], "tris": mb.tris(), "anchors": {"lights": [{"p": (0, 0, zg + h * 0.45), "n": (0, 0, 1)}]}}
    return mb, info


# ---------------------------------------------------------------- milestone
def build_milestone(spec, tiles, lod, seed):
    """Stone milestone: a footing course, a squared shaft with chamfered corners, and a half-round head. 0.36 m wide, 0.17 m deep, about 0.95 m
    above the ground (the lettered face is left to the decal)."""
    mb = MB(f"{spec['id']}_LOD{lod}", tiles, seed)
    w, d, h = 0.36, 0.17, 0.95
    r = w / 2
    ch = 0.022 if lod == 0 else 0.0

    def section(hw, hd, c):
        if c <= 0:
            return [(-hw, -hd), (hw, -hd), (hw, hd), (-hw, hd)]
        return [(-hw + c, -hd), (hw - c, -hd), (hw, -hd + c), (hw, hd - c), (hw - c, hd), (-hw + c, hd), (-hw, hd - c), (-hw, -hd + c)]

    stations = [(-0.12, w * 1.12, d * 1.3), (0.08, w * 1.12, d * 1.3), (0.095, w * 1.0, d), (h - r, w * 1.0, d)]
    arch = (4, 3, 2)[min(lod, 2)] if lod < 2 else 2
    for k in range(1, arch + 1):
        a = (math.pi / 2) * k / arch
        stations.append((h - r + math.sin(a) * r, 2 * r * math.cos(a) * (1.0 if k < arch else 0.18) + (0.0 if k < arch else 0.02), d * (1.0 if k < arch else 0.55)))
    n = len(section(0.1, 0.1, ch))
    verts, faces = [], []
    for z, ww, dd in stations:
        for (px, py) in section(ww / 2, dd / 2, min(ch, ww / 2 * 0.9)):
            verts.append((px, py, z))
    faces += ring_faces(len(stations), n)
    for ring in (0, len(stations) - 1):
        cx = sum(verts[ring * n + i][0] for i in range(n)) / n
        cy = sum(verts[ring * n + i][1] for i in range(n)) / n
        cz = verts[ring * n][2]
        verts.append((cx, cy, cz))
        cv = len(verts) - 1
        for i in range(n):
            faces.append(([cv, ring * n + i, ring * n + (i + 1) % n], (0.0, 0.0, 1.0 if ring else -1.0)))
    solid(mb, verts, faces, lambda p: (0.0, 0.0, p.z), "stone", smooth=False)
    info = {"colliders": [{"c": (0, 0, 0.4), "h": (w / 2, d / 2, 0.45), "rotz": 0}], "tris": mb.tris()}
    return mb, info


# ---------------------------------------------------------------- headstones
def _outline(w, h, style, lod):
    """Front outline of a slate stone as (x, z) points, counter-clockwise from the lower left, z up."""
    hw = w / 2
    if lod >= 2:
        return [(-hw, 0.0), (hw, 0.0), (hw * 0.92, h), (-hw * 0.92, h)]
    if style == "arch":
        zs = h - hw
        k = 8 if lod == 0 else 3
        pts = [(-hw, 0.0), (hw, 0.0), (hw, zs)]
        for i in range(1, k):
            a = math.pi * i / k
            pts.append((math.cos(a) * hw, zs + math.sin(a) * hw))
        pts.append((-hw, zs))
        return pts
    # tripartite: a central arch with two quarter-round shoulders
    sh = h * 0.78
    cr = hw * 0.55
    sr = hw - cr
    k = 6 if lod == 0 else 2
    pts = [(-hw, 0.0), (hw, 0.0), (hw, sh - sr * 0.4)]
    for i in range(1, 4 if lod == 0 else 2):  # right shoulder, a quarter turn toward the arch
        a = (math.pi / 2) * i / (3 if lod == 0 else 1)
        pts.append((hw - sr + math.cos(math.pi / 2 - a) * sr * 0.9 + 0.0, sh - sr * 0.4 + math.sin(a) * sr * 0.55))
    zc = h - cr
    for i in range(0, k + 1):
        a = math.pi * i / k
        pts.append((cr * math.cos(a), zc + math.sin(a) * cr))
    for i in range(1, 4 if lod == 0 else 2):  # left shoulder
        a = (math.pi / 2) * ((3 if lod == 0 else 1) - i) / (3 if lod == 0 else 1)
        pts.append((-(hw - sr + math.cos(math.pi / 2 - a) * sr * 0.9), sh - sr * 0.4 + math.sin(a) * sr * 0.55))
    pts.append((-hw, sh - sr * 0.4))
    # drop duplicates in order
    out = []
    for p in pts:
        if not out or abs(p[0] - out[-1][0]) + abs(p[1] - out[-1][1]) > 1e-4:
            out.append(p)
    return out


def stone(mb, c, w, h, th, yaw, lean, mat, rnd, style, lod):
    outline = _outline(w, h, style, lod)
    cz, sz = math.cos(yaw), math.sin(yaw)

    def P(x, y, z):
        z2 = z + y * lean * 0.5
        return (c[0] + x * cz - y * sz, c[1] + x * sz + y * cz, c[2] + z2)

    cx0 = 0.0
    cz0 = h * 0.45
    bev = 0.014 if lod == 0 else 0.0
    n = len(outline)

    def inset(p, e):
        return (cx0 + (p[0] - cx0) * (1 - 2 * e / w), cz0 + (p[1] - cz0) * (1 - 2 * e / h))

    verts, faces = [], []
    rings = []
    if bev > 0:
        rings = [(-th / 2, bev), (-th / 2 + bev, 0.0), (th / 2, 0.0)]
    else:
        rings = [(-th / 2, 0.0), (th / 2, 0.0)]
    for y, e in rings:
        for p in outline:
            q = inset(p, e) if e > 0 else p
            verts.append(P(q[0], y, q[1]))
    faces += ring_faces(len(rings), n)
    for ring, _ in ((0, 0), (len(rings) - 1, 1)):
        cx = sum(verts[ring * n + i][0] for i in range(n)) / n
        cy = sum(verts[ring * n + i][1] for i in range(n)) / n
        cz_ = sum(verts[ring * n + i][2] for i in range(n)) / n
        verts.append((cx, cy, cz_))
        cv = len(verts) - 1
        for i in range(n):
            faces.append([cv, ring * n + i, ring * n + (i + 1) % n])
    mid = P(0, 0, h * 0.45)
    solid(mb, verts, faces, lambda p: (mid[0], mid[1], p.z), mat, smooth=False)
    if lod == 0:
        # a raised emblem (a round face with two wings) on the front and two lichen patches
        fy = -th / 2 - 0.004
        ez = h * 0.78 if style == "arch" else h - w * 0.28
        er = w * 0.12
        pts = [P(math.cos(a) * er, fy, ez + math.sin(a) * er) for a in [2 * math.pi * i / 8 for i in range(8)]]
        mb.face(list(reversed(pts)), (-sz, -cz, 0.0), "plaster__stain_brown", mode="box")
        for sx in (-1, 1):
            wing = [P(sx * er * 0.9, fy, ez), P(sx * er * 2.2, fy, ez + er * 0.9), P(sx * er * 1.9, fy, ez - er * 0.1), P(sx * er * 0.9, fy, ez - er * 0.5)]
            mb.face(wing if sx > 0 else list(reversed(wing)), (-sz, -cz, 0.0), "plaster__stain_brown", mode="box")
        for k in range(2):
            lx = rnd.uniform(-w * 0.3, w * 0.3)
            lz = rnd.uniform(h * 0.12, h * 0.4)
            ls = rnd.uniform(0.03, 0.06)
            pts = [P(lx - ls, fy, lz), P(lx + ls * 0.8, fy, lz - ls * 0.3), P(lx + ls, fy, lz + ls * 0.6), P(lx - ls * 0.3, fy, lz + ls)]
            mb.face(list(reversed(pts)), (-sz, -cz, 0.0), "plaster__stain_brown", mode="box")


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
            style = "arch" if rnd.random() < 0.4 else "tri"
            th = 0.09 + rnd.random() * 0.04
            stone(mb, (x, y, -0.04), w, h + 0.04, th, (rnd.random() - 0.5) * 0.28, (rnd.random() - 0.5) * 0.2, mat, rnd, style, lod)
            if lod == 0 and rnd.random() < 0.55:
                mb.box((x, y - 0.55, 0.05), (0.3, 0.1, 0.1), mat, mode="box")  # footstone
            n += 1
    if lod == 0 and spec.get("pad"):
        mb.box((0, 0, 0.01), (cols * dx, rows * dy, 0.02), "plaster__stain_brown", skip=("-z", "+x", "-x", "+y", "-y"))
    info = {"colliders": [{"c": (0, 0, 0.45), "h": (cols * dx / 2, rows * dy / 2, 0.45), "rotz": 0}], "stones": n, "tris": mb.tris()}
    return mb, info


BUILDERS = {"flourstack": build_flourstack, "flourpack": build_flourpack, "lantern": build_lantern, "milestone": build_milestone, "headstones": build_headstones}
