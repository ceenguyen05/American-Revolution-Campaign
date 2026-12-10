"""envkit3.py: ART-18 prop generators for pack set-11-props (rock family, log corduroy road). Kept apart from envkit2.py so a
change here does not make the ART-12 and ART-17 buildings stale. Same contract as envkit2: every builder returns (MB, info)
for one LOD; 53_env2_build.py merges BUILDERS. Metres, Z up."""
import math
import random

from mathutils import Vector

from envgen import MB

# ---------------------------------------------------------------- rocks and corduroy road (ART-18, set-11-props)
def _faceted_rock(mb, c, size, rnd, seg, rings, cuts, noise, flat_bottom=0.55, flat_top=None, sink=0.18, smooth=True, depth=(0.62, 0.92)):
    """Convex rock: an ellipsoid (a ring grid of seg by rings points) trimmed by `cuts` random planes, so it shows a few
    large split faces, with small seeded noise. The base is flattened and sunk by `sink` of its height."""
    sx, sy, sz = size[0] / 2, size[1] / 2, size[2] / 2
    planes = []
    for _ in range(cuts):
        th, ph = rnd.random() * 2 * math.pi, math.acos(1 - 2 * rnd.random() * 0.92)
        n = Vector((math.sin(ph) * math.cos(th), math.sin(ph) * math.sin(th), math.cos(ph)))
        planes.append((n, depth[0] + (depth[1] - depth[0]) * rnd.random()))  # plane at depth[0]..depth[1] of the radius along n (unit space)
    yaw = rnd.random() * 2 * math.pi
    cz, sn = math.cos(yaw), math.sin(yaw)
    verts = []

    def put(u):
        p = Vector(u)
        for n, d in planes:
            e = p.dot(n) - d
            if e > 0:
                p = p - n * e
        p = p * (1 + (rnd.random() - 0.5) * 2 * noise)
        x, y, z = p.x * sx, p.y * sy, p.z * sz
        if z < -sz * flat_bottom:
            z = -sz * flat_bottom
        if flat_top and z > sz * flat_top:
            z = sz * flat_top
        verts.append((c[0] + x * cz - y * sn, c[1] + x * sn + y * cz, c[2] + z + sz * (flat_bottom - 2 * sink)))

    put((0, 0, 1))
    for r in range(1, rings):
        phi = math.pi * r / rings
        for i in range(seg):
            th = 2 * math.pi * (i + 0.5 * (r % 2)) / seg
            put((math.sin(phi) * math.cos(th), math.sin(phi) * math.sin(th), math.cos(phi)))
    put((0, 0, -1))
    faces = [(0, 1 + i, 1 + (i + 1) % seg) for i in range(seg)]
    for r in range(rings - 2):
        for i in range(seg):
            a, b = 1 + r * seg + i, 1 + r * seg + (i + 1) % seg
            faces.append((a, a + seg, b + seg, b))
    last, bot = 1 + (rings - 2) * seg, len(verts) - 1
    faces += [(bot, last + (i + 1) % seg, last + i) for i in range(seg)]
    from envgen import mesh_solid

    centre = (c[0], c[1], c[2] + sz * (flat_bottom - 2 * sink))
    mesh_solid(mb, verts, faces, centre, "stone", smooth)


def build_rock(spec, tiles, lod, seed):
    """Rock family: one faceted stone (kind rock) or a cluster (spec.cluster extra stones inside spec.span). Z up, origin on the
    ground at the centre; the base sinks into the ground. LOD0 rings 12 by 24 segments, LOD1 7 by 12, LOD2 4 by 7."""
    mb = MB(f"{spec['id']}_LOD{lod}", tiles, seed)
    rnd = random.Random(spec.get("seed", 301))
    seg, rings = ((24, 12), (12, 7), (7, 4))[min(lod, 2)]
    size = spec["size"]
    depth = tuple(spec.get("depth", (0.62, 0.92)))
    cuts, noise = spec.get("cuts", 5), spec.get("noise", 0.04) * (1, 0.6, 0.2)[min(lod, 2)]
    fb, ft = spec.get("flatBottom", 0.55), spec.get("flatTop")
    lim = [size[0], size[1], size[2]]
    if spec.get("cluster"):
        sx, sy = spec["span"]
        _faceted_rock(mb, (0, 0, 0), size, random.Random(spec["seed"]), seg, rings, cuts, noise, fb, ft, depth=depth)
        placed = [(0.0, 0.0, max(size[0], size[1]) / 2)]
        for k in range(spec["cluster"] if lod < 2 else min(2, spec["cluster"])):
            for _try in range(30):
                r_ = 0.22 + rnd.random() * 0.3
                x, y = (rnd.random() - 0.5) * (sx - r_), (rnd.random() - 0.5) * (sy - r_)
                if all(math.hypot(x - px, y - py) > r_ + pr * 0.8 for px, py, pr in placed):
                    break
            placed.append((x, y, r_))
            k_size = (r_ * 2 * (0.9 + 0.3 * rnd.random()), r_ * 2 * (0.9 + 0.3 * rnd.random()), r_ * 2 * (0.55 + 0.35 * rnd.random()))
            _faceted_rock(mb, (x, y, 0), k_size, random.Random(spec["seed"] + 13 * (k + 1)), max(6, seg - 8), max(4, rings - 4), 4, noise, 0.5, None, depth=(0.6, 0.85))
        lim = [sx, sy, size[2]]
    else:
        _faceted_rock(mb, (0, 0, 0), size, rnd, seg, rings, cuts, noise, fb, ft, depth=depth)
    info = {"colliders": [{"c": (0, 0, lim[2] * 0.4), "h": (lim[0] * 0.42, lim[1] * 0.42, lim[2] * 0.45), "rotz": 0}], "tris": mb.tris(), "extra": {"size": [round(v, 2) for v in lim]}}
    return mb, info


def build_corduroy(spec, tiles, lod, seed):
    """Corduroy road: round poles laid crosswise (along Y) every `pitch` metres on two stringers, over a mud bed. L along X from 0,
    width W centred on y 0. `worn` drops, tilts and sinks poles; `taper` sinks them into the mud toward +X and opens the spacing."""
    mb = MB(f"{spec['id']}_LOD{lod}", tiles, seed)
    rnd = random.Random(spec.get("seed", 401))
    L, W, r0 = spec["L"], spec["W"], spec.get("logR", 0.1)
    pitch = spec.get("pitch", 0.2) * (1, 1.3, 1.6)[min(lod, 2)]
    worn, taper = spec.get("worn", 0.0), spec.get("taper", False)
    sides = (8, 5, 4)[min(lod, 2)]
    mud = "dirt_road"
    # mud bed under and around the poles, with raised verges either side
    top = 0.07
    mb.box((L / 2, 0, top / 2), (L + 0.1, W + 0.3, top), mud, mode="box", skip=("-z",))
    if lod <= 1:
        for sy in (-1, 1):  # churned verge
            mb.box((L / 2, sy * (W / 2 + 0.28), 0.1), (L + 0.1, 0.34, 0.2), mud, mode="box", skip=("-z",))
        for sy in (-1, 1):  # stringers
            mb.prism((-0.05, sy * W * 0.3, 0.1), (L + 0.05, sy * W * 0.3, 0.1), 0.11, sides, "timber", True, 1.0)
    n = int(L / pitch)
    x = pitch / 2
    placed = 0
    while x < L:
        t = x / L
        if worn and rnd.random() < worn * 0.8:
            x += pitch * (1 + (1 if rnd.random() < 0.5 else 0))
            continue
        r = r0 * (0.85 + 0.35 * rnd.random())
        ln = W * (0.94 + 0.1 * rnd.random())
        sink_ = (0.0 if not taper else (t ** 1.5) * 0.17) + (rnd.random() * 0.06 if worn else 0.0)
        yaw = (rnd.random() - 0.5) * (0.06 + 0.35 * worn)
        tilt = (rnd.random() - 0.5) * 0.05 * (1 + 4 * worn) * ln / 2
        cx, cy = math.sin(yaw) * ln / 2, math.cos(yaw) * ln / 2
        zc = top + r - 0.02 - sink_
        if lod <= 1:
            mb.prism((x - cx, -cy, zc + tilt), (x + cx, cy, zc - tilt), r, sides, "timber", True, 0.97)
        elif placed % 2 == 0:
            mb.box((x, 0, zc), (r * 2 * 1.6, ln, r * 2), "timber", mode="box", skip=("-z",))
        placed += 1
        x += pitch * ((1 + 1.2 * t) if taper else 1.0) * (0.96 + 0.1 * rnd.random())
    h = r0 * 2 + top
    info = {"colliders": [{"c": (L / 2, 0, h / 2), "h": (L / 2, W / 2 + 0.3, h / 2), "rotz": 0}], "tris": mb.tris(), "extra": {"size": [L, W, round(h, 2)], "logs": placed}}
    return mb, info


BUILDERS = {"rock": build_rock, "corduroy": build_corduroy}
