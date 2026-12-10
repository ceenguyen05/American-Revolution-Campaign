"""ART-12 tree generator (Blender bmesh): a seeded branch skeleton, smooth-shaded bark tubes with shared vertices, and
alpha-cut twig or needle spray cards from the procedural atlas (54_tree_textures.mjs). No add-ons: Blender's Sapling
add-on is not part of the factory startup the pipeline runs, and the budget needs control over every triangle.

Species: oak (spreading crown), elm (vase, drooping tips), apple (low, twisted), white pine (whorled tiers). The
skeleton is built once per tree with its own random stream, so LOD0 and LOD1 are the same tree: LOD1 keeps the trunk,
primaries and secondaries with fewer sides, and swaps the many small cards for fewer, larger ones.
Metres, Z up, trunk base at the origin. Output is turned into glTF space (Y up) by the glTF exporter."""
import math
import random
from types import SimpleNamespace

import bmesh
from mathutils import Vector

from envgen import MB, tex_of

GOLD = math.radians(137.508)


def _frame(d):
    up = Vector((0, 0, 1)) if abs(d.z) < 0.95 else Vector((1, 0, 0))
    e1 = d.cross(up)
    e1.normalize()
    e2 = d.cross(e1)
    e2.normalize()
    return e1, e2


def _rot_about(v, axis, ang):
    axis = axis.normalized()
    c, s = math.cos(ang), math.sin(ang)
    return v * c + axis.cross(v) * s + axis * axis.dot(v) * (1 - c)


class Branch:
    __slots__ = ("pts", "radii", "level", "parent", "tip_dir")

    def __init__(self, pts, radii, level):
        self.pts, self.radii, self.level = pts, radii, level
        d = pts[-1] - pts[-2]
        d.normalize()
        self.tip_dir = d

    def length(self):
        return sum((b - a).length for a, b in zip(self.pts, self.pts[1:]))

    def at(self, t):
        """Point, direction and radius at fraction t of the polyline."""
        n = len(self.pts) - 1
        f = max(0.0, min(0.9999, t)) * n
        i = int(f)
        u = f - i
        p = self.pts[i].lerp(self.pts[i + 1], u)
        d = (self.pts[i + 1] - self.pts[i]).normalized()
        r = self.radii[i] * (1 - u) + self.radii[i + 1] * u
        return p, d, r


class TreeSkeleton:
    def __init__(self, spec):
        self.s = spec
        self.rnd = random.Random(spec["seed"])
        self.branches = []
        self.H = spec["height"]
        self.crown = spec["crown"]
        self.build()

    # crown radius allowed at height z
    def envelope(self, z):
        s = self.s
        H, clear, cr = self.H, s["clear"], self.crown
        if z <= clear:
            return 0.0
        t = (z - clear) / max(0.01, H - clear)
        if s.get("pine"):
            return cr * max(0.12, (1 - t) ** 0.85) * (0.55 + 0.45 * min(1.0, t * 5))
        if s.get("vase"):
            return cr * (0.25 + 0.75 * math.sin(min(1.0, t * 1.15) * math.pi * 0.55 + 0.25)) if t < 0.9 else cr * 0.7
        return cr * (0.4 + 0.6 * math.sin(min(1.0, t * 1.25 + 0.05) * math.pi * 0.62 + 0.1)) if t < 0.95 else cr * 0.5

    def grow(self, start, d, length, r0, r1, level, wander, tropism, droop, seg_len, flare=1.0, steer=True, up_bias=0.0):
        rnd = self.rnd
        n = max(2, int(round(length / seg_len)))
        pts, d = [Vector(start)], Vector(d).normalized()
        for i in range(n):
            f = (i + 1) / n
            d = d + Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-1, 1))) * wander * 0.20
            d.z += tropism + up_bias
            d.z -= droop * f * f * 0.5
            if steer:
                p = pts[-1]
                lim = self.envelope(p.z + 0.5) + 0.3
                rr = math.hypot(p.x, p.y)
                if lim > 0 and rr > lim * 0.92:
                    d.x -= p.x / rr * 0.45
                    d.y -= p.y / rr * 0.45
            d.normalize()
            pts.append(pts[-1] + d * (length / n))
        radii = []
        for i in range(n + 1):
            f = i / n
            r = r0 + (r1 - r0) * (f ** 0.85)
            if i == 0:
                r *= flare
            radii.append(max(r, 0.008))
        b = Branch(pts, radii, level)
        self.branches.append(b)
        return b

    def spawn_children(self, parent, count, level, len_range, ang_range, r_scale, wander, tropism, droop, seg_len, t_range=(0.25, 0.92)):
        rnd = self.rnd
        for k in range(count):
            t = t_range[0] + (t_range[1] - t_range[0]) * (k + rnd.random() * 0.8) / count
            p, d, r = parent.at(t)
            if r < 0.012 and level < 3:
                continue
            ang = math.radians(rnd.uniform(*ang_range))
            az = k * GOLD + rnd.uniform(-0.5, 0.5)
            e1, e2 = _frame(d)
            side = e1 * math.cos(az) + e2 * math.sin(az)
            cd = d * math.cos(ang) + side * math.sin(ang)
            rem = max(0.2, 1.0 - t)
            L = rnd.uniform(*len_range) * parent.length() * (0.55 + 0.6 * rem)
            L = max(L, 0.35)
            r0 = max(0.012, r * r_scale)
            self.grow(p, cd, L, r0, max(0.006, r0 * 0.25), level, wander, tropism, droop, seg_len, steer=(level <= 2))

    def build(self):
        s, rnd = self.s, self.rnd
        H, clear = self.H, s["clear"]
        # trunk (leader): straight up with a slight lean and wander; oak and elm fork at `clear`, the leader goes on thinner
        lead_end = H * (0.98 if s.get("pine") else 0.72 if s.get("vase") else 0.8)
        lead_r1 = s["forkR"] * (0.55 if not s.get("pine") else 1.0)
        trunk = self.grow((0, 0, 0), (rnd.uniform(-0.05, 0.05), rnd.uniform(-0.05, 0.05), 1.0), lead_end, s["trunkR"], lead_r1 if s.get("pine") else s["forkR"] * 0.4,
                          0, 0.18 if not s.get("pine") else 0.05, 0.0, 0.0, 1.1, flare=1.3, steer=False)
        # reshape the radius profile: the trunk thins mostly above the fork
        n = len(trunk.pts) - 1
        for i in range(n + 1):
            z = trunk.pts[i].z
            if s.get("pine"):
                f = z / H
                trunk.radii[i] = max(0.03, s["trunkR"] * (1 - f) ** 0.8 * (1.25 if i == 0 else 1.0) + 0.02)
            elif z <= clear:
                trunk.radii[i] = s["trunkR"] + (s["forkR"] - s["trunkR"]) * (z / clear) * 1.0 * (1.28 if i == 0 else 1.0)
            else:
                f = (z - clear) / max(0.01, lead_end - clear)
                trunk.radii[i] = max(0.03, s["forkR"] * (1 - f) ** 0.9 * 0.85)
        if s.get("pine"):
            self.pine(trunk)
        else:
            self.crown_branches(trunk)

    def crown_branches(self, trunk):
        s, rnd = self.s, self.rnd
        H, clear = self.H, s["clear"]
        np_ = s["primaries"]
        e0, e1 = s["elev"]
        z_top = clear + (H - clear) * (0.55 if not s.get("vase") else 0.12)
        for i in range(np_):
            f = (i + rnd.random() * 0.6) / np_
            z0 = clear + (z_top - clear) * f
            p, d, r = trunk.at(min(0.98, z0 / max(0.01, trunk.pts[-1].z)))
            az = i * GOLD + rnd.uniform(-0.35, 0.35)
            el = math.radians(rnd.uniform(e0, e1))
            cd = Vector((math.cos(az) * math.cos(el), math.sin(az) * math.cos(el), math.sin(el)))
            reach = self.envelope(z0 + 3.0) / max(0.4, math.cos(el) * 0.9)
            L = max(1.6, min(reach * rnd.uniform(0.85, 1.15), self.crown * 1.5) * (1.0 if not s.get("vase") else 1.25))
            L = min(L, (H - z0) / max(0.2, math.sin(el)) * 1.1) if math.sin(el) > 0.2 else L
            r0 = max(0.05, min(r * 0.62, s["forkR"] * 0.8))
            pb = self.grow(p, cd, L, r0, max(0.02, r0 * 0.22), 1, s["wander"], s["tropism"], s["droop"], 0.9, flare=1.15)
            self.spawn_children(pb, s["secondaries"] + 1, 2, (0.38, 0.6), (30, 62), 0.6, s["wander"] * 0.8, s["tropism"] * 0.8 + 0.01, s["droop"] * 0.7, 0.55)
        # upper crown: the leader's own small side shoots, so the top is not bare
        self.spawn_children(trunk, max(3, np_ // 2), 1, (0.14, 0.22), (28, 50), 0.34, s["wander"], s["tropism"] + 0.02, s["droop"] * 0.5, 0.7, t_range=(0.62, 0.97))
        for b in list(self.branches):
            if b.level == 1 and b.length() > 0.8:
                pass
        # tertiary twigs along the secondaries
        for b in list(self.branches):
            if b.level == 2 and b.length() > 0.8:
                self.spawn_children(b, s["tertiary"], 3, (0.35, 0.65), (25, 60), 0.5, s["wander"] * 1.1, s["tropism"], s["droop"] * 0.5, 0.35, t_range=(0.3, 0.95))

    def pine(self, trunk):
        s, rnd = self.s, self.rnd
        H, clear = self.H, s["clear"]
        z = clear
        tier = 0
        while z < H - 0.8:
            nb = s["whorlBranches"] + (1 if tier % 2 else 0)
            base_az = rnd.uniform(0, math.tau)
            t = (z - clear) / max(0.01, H - clear)
            for k in range(nb):
                az = base_az + math.tau * k / nb + rnd.uniform(-0.25, 0.25)
                el = math.radians(rnd.uniform(-4, 12) + 12 * t)
                cd = Vector((math.cos(az) * math.cos(el), math.sin(az) * math.cos(el), math.sin(el)))
                L = self.envelope(z) * rnd.uniform(0.75, 1.1) + 0.3
                p, d, r = trunk.at(z / trunk.pts[-1].z)
                pb = self.grow(p, cd, L, max(0.025, r * 0.34), 0.012, 1, 0.25, s["tropism"] * 0.5, s["droop"], 0.8, flare=1.0, steer=False)
                if L > 1.0:
                    self.spawn_children(pb, s["secondaries"], 2, (0.28, 0.5), (45, 70), 0.5, 0.25, 0.0, s["droop"] * 0.6, 0.45, t_range=(0.3, 0.95))
            z += s["whorlStep"] * rnd.uniform(0.85, 1.15)
            tier += 1


# ---------------------------------------------------------------- meshing
def _tube(mb, b, sides, tile, mat, mi, cap_base=False):
    """Smooth tube along a branch: shared vertices per ring (plus a UV seam column), world-scale bark UVs."""
    bm = mb.bm
    uvl = mb.uv
    pts, radii = b.pts, b.radii
    n = len(pts)
    ring_verts = []
    d_prev = None
    e1 = None
    vlen = 0.0
    U = max(1, round(2 * math.pi * radii[0] / tile[0]))
    for i in range(n):
        if i < n - 1:
            d = (pts[i + 1] - pts[i]).normalized()
        else:
            d = (pts[i] - pts[i - 1]).normalized()
        if i > 0 and i < n - 1:
            d = ((pts[i] - pts[i - 1]).normalized() + (pts[i + 1] - pts[i]).normalized()).normalized()
        if e1 is None:
            e1, e2 = _frame(d)
        else:  # parallel transport
            e1 = (e1 - d * e1.dot(d)).normalized()
            e2 = d.cross(e1).normalized()
        ring = []
        for k in range(sides + 1):
            a = 2 * math.pi * (k % sides) / sides
            ring.append(bm.verts.new(pts[i] + (e1 * math.cos(a) + e2 * math.sin(a)) * radii[i]))
        ring_verts.append(ring)
        if i > 0:
            vlen += (pts[i] - pts[i - 1]).length
    vs = [0.0]
    for i in range(1, n):
        vs.append(vs[-1] + (pts[i] - pts[i - 1]).length / tile[1])
    for i in range(n - 1):
        for k in range(sides):
            quad = [ring_verts[i][k], ring_verts[i][k + 1], ring_verts[i + 1][k + 1], ring_verts[i + 1][k]]
            try:
                f = bm.faces.new(quad)
            except ValueError:
                continue
            f.material_index = mi
            f.smooth = True
            uvs = [(k / sides * U, vs[i]), ((k + 1) / sides * U, vs[i]), ((k + 1) / sides * U, vs[i + 1]), (k / sides * U, vs[i + 1])]
            for loop, uv in zip(f.loops, uvs):
                loop[uvl].uv = uv
    if cap_base:
        try:
            f = bm.faces.new([ring_verts[0][k] for k in reversed(range(sides))])
            f.material_index = mi
            for loop in f.loops:
                loop[uvl].uv = (0.5, 0.5)
        except ValueError:
            pass


def cell_rect(atlas, idx):
    cols, rows = atlas["cols"], atlas["rows"]
    c, r = idx % cols, idx // cols
    e = 0.004
    return (c / cols + e, 1 - (r + 1) / rows + e, (c + 1) / cols - e, 1 - r / rows - e)


def _card(mb, p, d, s_vec, w, l, rect, mat):
    """Spray card: base centre p, growth direction d, width along s_vec. The twig base is the bottom of the cell."""
    u0, v0, u1, v1 = rect
    a = p - s_vec * (w / 2)
    b = p + s_vec * (w / 2)
    c = b + d * l
    e = a + d * l
    n = (b - a).cross(e - a)
    mb.face([a, b, c, e], n, mat, uvs=[(u0, v0), (u1, v0), (u1, v1), (u0, v1)])


def build_tree(spec, tiles, lod, seed, atlas, skeleton=None):
    sk = skeleton or TreeSkeleton(spec)
    mb = MB(f"{spec['id']}_LOD{lod}", tiles, seed)
    rnd = random.Random(spec["seed"] * 7 + lod)
    bark = "bark_" + {"oak": "oak", "elm": "oak", "apple": "apple", "pine": "pine"}[spec["species"]] if "bark" not in spec else spec["bark"]
    bark_mat = bark
    mi = mb.mi(bark_mat)
    tile = tiles[bark_mat]
    pine = bool(spec.get("pine"))
    sides_by_level = {0: (8, 6), 1: (6, 4), 2: (4, 3)}
    n1 = 0
    for b in sk.branches:
        lvl = min(3, b.level)
        if pine and lvl == 1:
            n1 += 1
            if lod >= 1 and n1 % 4 == 0:
                continue  # every fourth whorl branch dropped for the far LOD
        # tertiary twigs (level 3) are carried by the cards at every LOD; a pine's needle twigs (level 2) likewise
        if lvl >= 3 or (pine and lvl >= 2):
            continue
        if (lod >= 1 or spec.get("leafy")) and lvl >= 2:
            continue  # a leafy crown hides its finest wood: the cards carry it
        sides = sides_by_level[lvl][min(lod, 1)]
        if pine and lvl == 1:
            sides = 5 if lod == 0 else 3
        pts, radii = b.pts, b.radii
        if lod >= 1 and lvl >= 1 and len(pts) > 3:  # half the rings for the far LOD, tip kept
            idx = list(range(0, len(pts) - 1, 2)) + [len(pts) - 1]
            pts, radii = [pts[i] for i in idx], [radii[i] for i in idx]
        _tube(mb, SimpleNamespace(pts=pts, radii=radii), sides, tile, bark_mat, mi, cap_base=(b.level == 0))
    # cards: tips of the finest branches first, then midpoints, so the sprays sit on twigs
    cands = []
    fine = [b for b in sk.branches if b.level >= 2]
    for b in fine:
        p, d, r = b.at(0.999)
        cands.append((p, d, 1.0))
        if b.length() > 0.7:
            for t in (0.55, 0.78):
                p2, d2, r2 = b.at(t)
                cands.append((p2, d2, 0.8))
    if not cands:
        for b in sk.branches:
            cands.append((b.pts[-1], b.tip_dir, 1.0))
    key = "cardCount" if lod == 0 else None
    n_cards = spec["cardCount"] if lod == 0 else spec["lod1"]["cardCount"]
    scale = 1.0 if lod == 0 else spec["lod1"]["cardScale"]
    rnd.shuffle(cands)
    cands = cands[:n_cards] if len(cands) >= n_cards else cands + [cands[i % len(cands)] for i in range(n_cards - len(cands))]
    cw, cl = spec["cardSize"]
    centre = Vector((0, 0, spec["clear"] + (spec["height"] - spec["clear"]) * 0.5))
    mats_cells = [mb_cell for mb_cell in spec["cards"]]
    card_mat = spec.get("cardMaterial", "tree_cards")
    card_paints = spec.get("cardPaints")  # one paint (colour factor) per cell, so a leafy crown mixes two tones
    for (p, d, w8) in cands:
        out = (p - centre)
        out.z *= 0.4
        out = out.normalized() if out.length > 0.01 else Vector((0, 0, 1))
        dd = (d * 0.55 + out * 0.3 + Vector((0, 0, 0.15 if not pine else -0.05))).normalized()
        sv = dd.cross(Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), rnd.uniform(-0.3, 0.3)))).normalized()
        k = rnd.random()
        ci = 0 if k < 0.62 else 1 % len(mats_cells)
        cell = mats_cells[ci]
        rect = cell_rect(atlas, atlas["cells"][cell])
        s_ = scale * rnd.uniform(0.8, 1.2) * w8
        _card(mb, p - dd * 0.05, dd, sv, cw * s_, cl * s_ * (0.9 if lod == 0 else 1.0), rect, f"{card_mat}__{card_paints[ci]}" if card_paints else card_mat)
    return mb, sk


def finalize_normals(obj, bark_index):
    """Smooth the bark: average the normals of vertices that share a position (the UV seam duplicates), keep card normals."""
    mesh = obj.data
    mesh.calc_loop_triangles()
    acc = {}
    nv = len(mesh.vertices)
    vn = [Vector((0, 0, 0)) for _ in range(nv)]
    for poly in mesh.polygons:
        n = poly.normal * poly.area
        for vi in poly.vertices:
            vn[vi] += n
    bark_verts = set()
    for poly in mesh.polygons:
        if poly.material_index == bark_index:
            bark_verts.update(poly.vertices)
    for vi in bark_verts:
        k = tuple(round(c, 4) for c in mesh.vertices[vi].co)
        acc[k] = acc.get(k, Vector((0, 0, 0))) + vn[vi]
    out = []
    for vi in range(nv):
        if vi in bark_verts:
            n = acc[tuple(round(c, 4) for c in mesh.vertices[vi].co)]
        else:
            n = vn[vi]
        n = n.normalized() if n.length > 1e-9 else Vector((0, 0, 1))
        out.append(n)
    mesh.normals_split_custom_set_from_vertices(out)
