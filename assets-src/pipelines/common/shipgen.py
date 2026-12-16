"""ART-13 ship generator (Blender bmesh): the HMS Somerset, a two-decker at anchor, built from specs/ships/hms_somerset.json.
Built on ART-11's MB mesh builder (common/envgen.py, untouched). Metres, Z up, waterline at z 0, bow +X, starboard -Y
(the glTF export turns that into Y up, bow +X, starboard +Z). Returns (MB, info) for one LOD like the ART-11/12 builders;
53-style build script: 59_ship_build.py.

Hull: a lofted grid. Row j is a nominal height, station i a fraction u of the way from the stern rake to the stem rake at that
height, so rake of stem and stern come for free. Half-breadth = beam/2 * planform(u) * section(z) with a tumblehome above
the widest point and raised wales; sheer lifts the rows toward both ends. Dimensions are design estimates (G), see the spec."""
import math
import random

import bmesh
import bpy
from mathutils import Vector

from envgen import MB, mesh_solid, tex_of  # noqa: F401


def clamp(v, a=0.0, b=1.0):
    return max(a, min(b, v))


def sstep(a, b, x):
    t = clamp((x - a) / (b - a))
    return t * t * (3 - 2 * t)


def lerp(a, b, t):
    return a + (b - a) * t


def V(*p):
    return Vector(p)


# ------------------------------------------------------------------------------------------------ hull shape
class Hull:
    def __init__(self, spec):
        h = spec["hull"]
        self.s = h
        self.zb = h["keelZ"]
        self.B = h["beam"] / 2 - 0.12  # half beam of the planking; the wales add 0.12 outside it
        self.band_lo, self.band_hi = h["bandLoZ"], h["bandHiZ"]
        self.wale_lo = h["waleLoZ"]
        self.qbx, self.fbx = h["quarterBreakX"], h["forecastleBreakX"]
        self.zd_wl, self.zd_qd, self.zd_fc = h["upperDeckZ"], h["quarterDeckZ"], h["forecastleZ"]
        self.top_nominal = 6.0  # the nominal height that fixes the x extent of the top rows

    def xs(self, z):  # stern rake / sternpost
        if z >= 0.5:
            return -24.35 - 0.075 * (z - 0.5) + 0.0
        return -24.35 + 2.6 * ((0.5 - z) / (0.5 - self.zb)) ** 1.6

    def xb(self, z):  # stem rake / forefoot
        if z >= 0:
            return 23.8 + 0.40 * z + 0.02 * z * z
        return 23.8 + 0.40 * z + 0.035 * z * abs(z)

    def sheer(self, x):
        return 0.9 * ((x + 2.0) / 24.5) ** 2

    def level(self, x, z0):  # nominal -> actual height with the sheer
        return z0 + self.sheer(x) * clamp(z0 / 5.0) if z0 > 0 else z0

    def top(self, x):  # top of the bulwark / planksheer
        return (5.0 + 0.8 * self.sheer(x) + 1.2 * sstep(self.qbx + 1.6, self.qbx - 2.4, x) + 1.0 * sstep(13.0, 16.5, x)
                + 0.9 * sstep(-20.0, -24.5, x))

    def planform(self, u, z):
        d = clamp(-z / (-self.zb))
        if u < 0.34:
            a = 0.62 + 0.38 * sstep(0.0, 0.34, u)
        elif u < 0.52:
            a = 1.0
        else:
            t = (u - 0.52) / 0.48
            a = 1.0 - 0.99 * t ** 2.3
        return a ** (1.0 + 0.9 * d)

    def section(self, z):
        zm = 3.3
        if z <= zm:
            f = (z - self.zb) / (zm - self.zb)
            return max(0.04, math.sin(0.5 * math.pi * clamp(f)) ** 0.5)
        return 1.0 - 0.065 * ((z - zm) / 4.5) ** 1.4

    def half(self, u, z, bump=0.0):
        return max(0.07, self.B * self.planform(u, z) * self.section(z) + bump)

    # row = (nominal z, bump, kind) with kind 'n' normal or ('t', f) for a row between the 4.6 band top and the bulwark top
    def point(self, u, row, side):
        zn, bump, topf = row
        if topf is None:
            xx = self.xs(zn) + u * (self.xb(zn) - self.xs(zn))
            zz = self.level(xx, zn)
        else:
            zr = self.top_nominal
            xx = self.xs(zr) + u * (self.xb(zr) - self.xs(zr))
            zz = lerp(self.level(xx, self.band_hi), self.top(xx), topf)
        return Vector((xx, side * self.half(u, zz, bump), zz))

    def row_mat(self, z_hi, scheme):
        """Paint of the band whose upper edge is z_hi (nominal)."""
        if z_hi <= 0.001:
            return "boards__stain_brown"
        if scheme == "plain_tarred":  # ART-32: a merchant hull, one dark colour above the water (no wale band)
            return "boards__black"
        if scheme == "ochre_sides":
            if self.wale_lo + 0.001 < z_hi <= self.band_lo + 0.001:
                return "boards__black"
            return "boards__yellow_ochre" if z_hi <= self.band_hi + 0.001 else "boards__black"
        if self.band_lo + 0.001 < z_hi <= self.band_hi + 0.001:
            return "boards__yellow_ochre"
        return "boards__black"


def hull_rows(h, lod):
    zb = h.zb
    rows = [(zb, 0, None), (-2.6, 0, None), (-1.6, 0, None), (-0.7, 0, None), (0.0, 0, None), (0.9, 0, None), (1.6, 0, None), (2.2, 0, None),
            (h.wale_lo, 0, None), (h.wale_lo + 0.12, 0.12, None), (h.band_lo - 0.12, 0.12, None), (h.band_lo, 0, None), (3.95, 0, None),
            (h.band_hi, 0, None), (6.0, 0, 0.5), (6.0, 0.06, 1.0)]
    if lod == 1:
        rows = [r for r in rows if r[0] not in (-2.6, -0.7, 0.9, 2.2, 3.95)]
    elif lod >= 2:
        rows = [(zb, 0, None), (0.0, 0, None), (h.wale_lo, 0, None), (h.wale_lo + 0.12, 0.12, None), (h.band_lo - 0.12, 0.12, None), (h.band_lo, 0, None),
                (h.band_hi, 0, None), (6.0, 0.06, 1.0)]
    return rows


# ------------------------------------------------------------------------------------------------ mesh helpers
def smooth_grid(mb, grid, mats, uvs, closed=True):
    """grid[i][j] points (station i, loop index j); faces between i,i+1 and j,j+1 with material mats[j] (per column)."""
    bm = mb.bm
    verts = [[bm.verts.new(p) for p in col] for col in grid]
    for i in range(len(grid) - 1):
        n = len(grid[i])
        for j in range(n - 1 if not closed else n):
            j2 = (j + 1) % n
            idx = ((i, j), (i + 1, j), (i + 1, j2), (i, j2))
            try:
                f = bm.faces.new([verts[a][b] for (a, b) in idx])
            except ValueError:
                continue
            f.material_index = mb.mi(mats[j])
            f.smooth = True
            for loop, (a, b) in zip(f.loops, idx):  # loops follow the creation order of the face verts
                loop[mb.uv].uv = uvs[a][b]
    return verts


def orient_outward(mb, centre_fn):
    """Flip faces whose normal points toward the interior; centre_fn(face centre) -> interior reference point."""
    bm = mb.bm
    bm.faces.ensure_lookup_table()
    for f in bm.faces:
        f.normal_update()
        c = f.calc_center_median()
        if f.normal.dot(c - centre_fn(c)) < 0:
            f.normal_flip()


def quad(mb, pts, n, mat, uvs=None, smooth=False):
    return mb.face(pts, n, mat, uvs=uvs, smooth=smooth)


def card(mb, p, mat, vrep, uspan=1.0):
    """Double-sided alpha card; p = [bottom-left, bottom-right, top-right, top-left]; u 0..uspan across, v 0..vrep up."""
    quad(mb, p, ((p[1] - p[0]).cross(p[3] - p[0])), mat, uvs=[(0, 0), (uspan, 0), (uspan, vrep), (0, vrep)])


def ribbon(mb, a, b, w, mat="flat_rope"):
    """A line of rope as two crossed flat quads (visible from every side)."""
    a, b = Vector(a), Vector(b)
    d = b - a
    if d.length < 1e-4:
        return
    d_n = d.normalized()
    up = Vector((0, 0, 1)) if abs(d_n.z) < 0.9 else Vector((1, 0, 0))
    s1 = d_n.cross(up).normalized() * (w / 2)
    s2 = d_n.cross(s1).normalized() * (w / 2)
    for s in (s1, s2):
        mb.face([a - s, a + s, b + s, b - s], s.cross(d_n), mat, uvs=[(0, 0), (1, 0), (1, 1), (0, 1)])


def tube(mb, p0, p1, radii, sides, mat, caps=True, squash=1.0, lump=None, mode="box"):
    """Shared-vertex smooth tube from p0 to p1; radii = per-ring radius list (rings = len(radii)); squash flattens the
    second axis; lump(i, k) gives a multiplier for ring i vertex k."""
    a, b = Vector(p0), Vector(p1)
    d = b - a
    ln = d.length
    if ln < 1e-4:
        return
    d_n = d / ln
    up = Vector((0, 0, 1)) if abs(d_n.z) < 0.95 else Vector((1, 0, 0))
    e1 = d_n.cross(up).normalized()
    e2 = d_n.cross(e1).normalized()
    nr = len(radii)
    verts, faces = [], []
    for i, r in enumerate(radii):
        c = a + d * (i / (nr - 1))
        for k in range(sides):
            th = 2 * math.pi * k / sides
            m = lump(i, k) if lump else 1.0
            verts.append(c + (e1 * math.cos(th) + e2 * math.sin(th) * squash) * r * m)
    for i in range(nr - 1):
        for k in range(sides):
            k2 = (k + 1) % sides
            faces.append((i * sides + k, (i + 1) * sides + k, (i + 1) * sides + k2, i * sides + k2))
    if caps:
        verts.append(a)
        verts.append(b)
        ia, ib = len(verts) - 2, len(verts) - 1
        for k in range(sides):
            k2 = (k + 1) % sides
            faces.append((ia, k2, k))
            faces.append((ib, (nr - 1) * sides + k, (nr - 1) * sides + k2))
    mesh_solid(mb, verts, faces, (a + b) / 2, mat, True, mode)


def lantern(mb, c, r, tall, lod, glass="flat_lamp"):
    sides = 8 if lod == 0 else 5
    mb.prism((c[0], c[1], c[2]), (c[0], c[1], c[2] + 0.08), r * 1.15, sides, "flat_gilt", True, 1.0)
    mb.prism((c[0], c[1], c[2] + 0.08), (c[0], c[1], c[2] + tall - 0.18), r, sides, glass, False, 1.12)
    if lod == 0:
        for k in range(4):
            a = math.pi / 2 * k + math.pi / 4
            mb.box((c[0] + math.cos(a) * r * 1.02, c[1] + math.sin(a) * r * 1.02, c[2] + tall / 2 - 0.05), (0.03, 0.03, tall - 0.2), "flat_gilt", rotz=a)
    mb.prism((c[0], c[1], c[2] + tall - 0.18), (c[0], c[1], c[2] + tall), r * 1.25, sides, "flat_gilt", True, 0.35)
    if lod == 0:
        mb.prism((c[0], c[1], c[2] + tall), (c[0], c[1], c[2] + tall + 0.22), 0.035, 4, "flat_gilt", True, 0.5)


# ------------------------------------------------------------------------------------------------ the ship
class Ship:
    def __init__(self, spec, tiles, lod, seed):
        self.spec = spec
        self.lod = lod
        self.mb = MB(f"{spec['id']}_LOD{lod}", tiles, seed)
        self.h = Hull(spec)
        self.rnd = random.Random(seed)
        self.info = {"colliders": [], "anchors": {"lights": [], "watch": [], "berths": []}, "extra": {}}
        self.scheme = spec.get("scheme", "black_ochre_band")

    # ---- hull body
    def hull(self):
        h, lod = self.h, self.lod
        mb = self.mb
        rows = hull_rows(h, lod)
        nst = (60, 34, 16)[lod]
        us = [(1 - math.cos(math.pi * i / (nst - 1))) / 2 for i in range(nst)]
        # loop: starboard from the top row down to the keel, then port from the keel up to the top row
        loop_rows = [(r, -1) for r in reversed(rows)] + [(r, 1) for r in rows]
        grid, uvs, mats = [], [], []
        for i, u in enumerate(us):
            col, uvc = [], []
            run = 0.0
            prev = None
            for (r, side) in loop_rows:
                p = h.point(u, r, side)
                if prev is not None:
                    run += (p - prev).length
                prev = p
                col.append(p)
                uvc.append(((p.x + 26.0) / 2.0 + (0.31 if side < 0 else 0.0), run / 2.0 + 0.13))
            grid.append(col)
            uvs.append(uvc)
        key = lambda r: r[0] if r[2] is None else 5.0 + r[2]
        for j in range(len(loop_rows) - 1):
            (ra, _), (rb, _) = loop_rows[j], loop_rows[j + 1]
            mats.append(h.row_mat(max(key(ra), key(rb)), self.scheme))
        smooth_grid(mb, grid, mats, uvs, closed=False)
        orient_outward(mb, lambda c: Vector((c.x, 0.0, c.z * 0.5 + 1.0)))
        self.rows, self.us = rows, us

    def hull_point(self, x, y_sign, z_nom, bump=0.0):
        """A point on the hull side at plan position x (nominal height z_nom)."""
        h = self.h
        u = (x - h.xs(z_nom)) / (h.xb(z_nom) - h.xs(z_nom))
        zz = h.level(x, z_nom)
        return Vector((x, y_sign * h.half(u, zz, bump), zz)), u

    # ---- transom
    def trans_pt(self, y_frac, z_nom, off=0.0):
        h = self.h
        zz = h.level(h.xs(z_nom), z_nom) if z_nom <= h.band_hi else lerp(h.level(h.xs(h.band_hi), h.band_hi), h.top(h.xs(6.0)), clamp((z_nom - h.band_hi) / 3.2))
        hw = h.half(0.0, zz, 0.0)
        y = y_frac * hw
        x = h.xs(z_nom if z_nom <= h.band_hi else 6.0) - 0.9 * (1 - y_frac ** 2) - off
        return Vector((x, y, zz))

    def transom(self):
        h, mb, lod = self.h, self.mb, self.lod
        K = (10, 6, 3)[lod]
        zs = [h.zb, -1.6, 0.0, 1.6, 2.5, 3.37, 4.6, 5.4, 6.0] if lod == 0 else ([h.zb, 0.0, 2.5, 4.6, 6.0] if lod == 1 else [h.zb, 2.5, 6.0])
        bm = mb.bm
        pts = [[None] * (2 * K + 1) for _ in zs]
        for a, z in enumerate(zs):
            for k in range(2 * K + 1):
                yf = (k - K) / K
                if z >= 6.0:
                    p = Vector(self.trans_pt(yf, 6.0))
                    p.z = h.top(h.xs(6.0)) - (0.0)
                else:
                    p = self.trans_pt(yf, z)
                pts[a][k] = p
        verts = [[bm.verts.new(p) for p in row] for row in pts]
        for a in range(len(zs) - 1):
            zhi = zs[a + 1]
            mat = h.row_mat(zhi, self.scheme) if zhi <= 4.6 else "boards__black"
            if self.scheme not in ("ochre_sides", "plain_tarred") and 3.37 < zhi <= 4.6:
                mat = "boards__yellow_ochre"
            if self.scheme == "plain_tarred" and zhi <= 4.6:
                mat = "boards__black"
            if zhi > 4.6:
                mat = "boards__black"
            for k in range(2 * K):
                try:
                    f = bm.faces.new([verts[a][k], verts[a][k + 1], verts[a + 1][k + 1], verts[a + 1][k]])
                except ValueError:
                    continue
                f.material_index = mb.mi(mat)
                f.smooth = True
                for loop in f.loops:
                    p = loop.vert.co
                    loop[mb.uv].uv = (p.y / 2.0 + 0.4, p.z / 2.0 + 0.2)
        # outward = toward -X
        bm.faces.ensure_lookup_table()
        for f in bm.faces:
            if f.material_index >= 0 and all(v.co.x < -21.0 for v in f.verts):
                f.normal_update()
                if f.normal.x > 0:
                    f.normal_flip()
        self.zs_t = zs

    def stern_windows(self):
        h, mb, lod = self.h, self.mb, self.lod
        if lod >= 2:
            return
        tiers = [(2.3, 3.0, 5, 0.52), (3.95, 5.25, 7, 0.62), (5.75, 6.85, 5, 0.58)]
        info_l = self.info["anchors"]["lights"]
        keep_tiers = self.spec.get("features", {}).get("sternTiers")  # ART-33: e.g. [1] for one row of windows
        for ti, (z0, z1, n, wfrac) in enumerate(tiers):
            if keep_tiers is not None and ti not in keep_tiers:
                continue
            for k in range(n):
                yc = (k - (n - 1) / 2) / ((n - 1) / 2) * 0.78 if n > 1 else 0
                pitch = 1.56 / (n - 1) if n > 1 else 1.0
                wf = pitch * wfrac  # window width as a fraction of the transom half width
                zmid = (z0 + z1) / 2
                hw = h.half(0.0, self.trans_pt(0.0, zmid).z, 0.0)
                w = wf * hw
                if lod == 0:
                    p00, p10 = self.trans_pt(yc - wf / 2, z0, 0.03), self.trans_pt(yc + wf / 2, z0, 0.03)
                    p01, p11 = self.trans_pt(yc - wf / 2, z1, 0.03), self.trans_pt(yc + wf / 2, z1, 0.03)
                    mb.face([p00, p10, p11, p01], (-1, 0, 0), "flat_glow", uvs=[(0, 0), (1, 0), (1, 1), (0, 1)])
                    pm0 = self.trans_pt(yc, z0, 0.045)
                    pm1 = self.trans_pt(yc, z1, 0.045)
                    mb.box(((pm0.x + pm1.x) / 2, pm0.y, (pm0.z + pm1.z) / 2), (0.05, 0.05, pm1.z - pm0.z + 0.1), "boards__black")
                    pmid = self.trans_pt(yc, zmid, 0.045)
                    mb.box((pmid.x, pmid.y, pmid.z), (0.05, w + 0.08, 0.05), "boards__black")
                    for zz in (z0, z1):
                        pq = self.trans_pt(yc, zz, 0.05)
                        mb.box((pq.x, pq.y, pq.z), (0.07, w + 0.16, 0.1), "boards__yellow_ochre")
                else:
                    p = self.trans_pt(yc, zmid, 0.02)
                    mb.box((p.x, p.y, p.z), (0.06, w, z1 - z0), "flat_glow")
        if lod == 0 and self.spec.get("features", {}).get("sternTrim", True):
            # rails and pilasters across the transom (ochre), a carved taffrail rail on top
            for zz in (3.55, 5.5, 6.95):
                prev = None
                for k in range(11):
                    yf = -1 + k * 0.2
                    p = self.trans_pt(yf, zz, 0.06)
                    if prev is not None:
                        c = (p + prev) / 2
                        ln = (p - prev).length
                        mb.box((c.x, c.y, c.z), (0.09, ln + 0.02, 0.14), "boards__yellow_ochre", rotz=math.atan2(p.x - prev.x, -(p.y - prev.y)) if False else 0.0)
                    prev = p
            for yf in (-0.91, -0.65, -0.39, -0.13, 0.13, 0.39, 0.65, 0.91):
                p0, p1 = self.trans_pt(yf, 3.55, 0.08), self.trans_pt(yf, 6.95, 0.08)
                mb.box(((p0.x + p1.x) / 2, p0.y, (p0.z + p1.z) / 2), (0.14, 0.16, p1.z - p0.z), "boards__yellow_ochre")
        # stern lanterns (and their light anchors)
        for L in self.spec["lights"]["stern"]:
            lantern(mb, (L["x"], L["y"], L["z"]), L["glass"], L["tall"], lod)
            info_l.append({"id": L["id"], "kind": "stern", "p": (L["x"], L["y"], L["z"] + L["tall"] / 2), "n": (-1, 0, 0)})
            if lod == 0:
                mb.box((L["x"] + 0.05, L["y"], L["z"] - 0.5), (0.2, 0.2, 1.0), "flat_gilt")

    def quarter_galleries(self):
        h, mb, lod = self.h, self.mb, self.lod
        if lod >= 2 or not self.spec.get("features", {}).get("quarterGalleries", True):
            return
        for side in (-1, 1):
            x0 = -23.4
            p, u = self.hull_point(x0, side, 5.0)
            yy = p.y + side * 0.32
            zc = 5.2
            mb.box((x0 - 0.6, yy, zc + 0.9), (2.1, 1.0, 3.3), "boards__black")
            mb.box((x0 - 0.6, yy, zc + 2.6), (2.5, 1.3, 0.16), "boards__yellow_ochre")
            for dz in (0.5, 1.6):
                mb.box((x0 - 1.69, yy, zc + dz), (0.04, 0.5, 0.72), "flat_glow")
                mb.box((x0 - 0.3, yy + side * 0.505, zc + dz), (0.62, 0.04, 0.72), "flat_glow")
            if lod == 0:
                for dz in (0.5, 1.6):
                    mb.box((x0 - 1.7, yy, zc + dz), (0.05, 0.54, 0.05), "boards__black")
                    mb.box((x0 - 0.3, yy + side * 0.51, zc + dz), (0.05, 0.05, 0.76), "boards__black")
                mb.box((x0 - 0.6, yy, zc - 0.7), (1.9, 0.9, 0.5), "boards__yellow_ochre")

    # ---- ports
    def ports(self):
        h, mb, lod = self.h, self.mb, self.lod
        if lod >= 2:
            return
        S = self.spec["hull"]
        decks = [("lowerPorts", None), ("upperPorts", None), ("quarterdeckPorts", None), ("forecastlePorts", None)]
        n_ports = 0
        for key, _ in decks:
            cfg = S.get(key)
            if not cfg or not cfg.get("count"):
                continue
            n = cfg["count"]
            for side in (-1, 1):
                for k in range(n):
                    u = lerp(cfg["u0"], cfg["u1"], k / max(1, n - 1))
                    if key == "quarterdeckPorts":
                        zc = h.zd_qd + 0.55
                        # skip a port where it would land under the mizzen channel; spacing is uniform in x
                        zn = 5.45
                    elif key == "forecastlePorts":
                        zc = h.zd_fc + 0.5
                        zn = 5.3
                    else:
                        zn = cfg["zc"]
                    row = (zn, 0, None)
                    p = h.point(u, row, side)
                    du = 0.004
                    a, b = h.point(u - du, row, side), h.point(u + du, row, side)
                    yaw = math.atan2(b.y - a.y, b.x - a.x)
                    # the port is skipped where the height would leave the band it belongs to (top rows on a high sheer)
                    zmax = h.top(p.x) - 0.35
                    if p.z + cfg["h"] / 2 > zmax:
                        continue
                    self.one_port(p, side, yaw, cfg["w"], cfg["h"], lod)
                    n_ports += 1
        self.info["extra"]["ports"] = n_ports

    def one_port(self, p, side, yaw, w, hh, lod):
        mb = self.mb
        t = Vector((math.cos(yaw), math.sin(yaw), 0.0))
        n = Vector((-t.y, t.x, 0.0))  # outward horizontal normal
        if n.y * side < 0:
            n = -n
        up = Vector((0, 0, 1))
        lid_c = p + n * 0.045
        def q(c, ww, hh_, off, mat):
            c0 = c + n * off
            pts = [c0 - t * ww / 2 - up * hh_ / 2, c0 + t * ww / 2 - up * hh_ / 2, c0 + t * ww / 2 + up * hh_ / 2, c0 - t * ww / 2 + up * hh_ / 2]
            mb.face(pts, n, mat, uvs=[(0, 0), (1, 0), (1, 1), (0, 1)])
        if lod == 0:
            rim = 0.07
            # red-ochre rim as four strips, black lid recessed a little inside it
            for sgn in (-1, 1):
                c = lid_c + up * sgn * (hh / 2 + rim / 2)
                self._strip(c, w + 2 * rim, rim, t, n, "boards__red_ochre")
                c = lid_c + t * sgn * (w / 2 + rim / 2)
                self._strip(c, rim, hh, t, n, "boards__red_ochre", vertical=True)
            q(lid_c, w, hh, 0.012, "boards__black")
            # a lid ring bolt and two straps, flat on the lid
            q(lid_c + up * 0.0, w * 0.86, 0.05, 0.03, "flat_iron")
        else:
            q(lid_c, w, hh, 0.012, "boards__black")

    def _strip(self, c, ww, hh, t, n, mat, vertical=False):
        up = Vector((0, 0, 1))
        pts = [c - t * ww / 2 - up * hh / 2, c + t * ww / 2 - up * hh / 2, c + t * ww / 2 + up * hh / 2, c - t * ww / 2 + up * hh / 2]
        self.mb.face(pts, n, mat, uvs=[(0, 0), (1, 0), (1, 1), (0, 1)])

    # ---- decks and bulwarks
    def deck(self):
        h, mb, lod = self.h, self.mb, self.lod
        n_x = (46, 22, 0)[lod]
        if lod >= 2:
            return
        x0, x1 = h.xs(h.top_nominal) + 0.15, h.xb(h.top_nominal) - 0.9
        xs_ = [lerp(x0, x1, i / (n_x - 1)) for i in range(n_x)]
        for b in (h.qbx, h.fbx):
            xs_ += [b - 0.011, b + 0.011]
        xs_ = sorted(set(round(x, 4) for x in xs_))
        def zd(x):
            return h.zd_qd if x < h.qbx else (h.zd_fc if x > h.fbx else h.zd_wl)
        def top_u(x):
            zr = h.top_nominal
            return clamp((x - h.xs(zr)) / (h.xb(zr) - h.xs(zr)))
        def y_in(x, off):
            return max(0.04, h.half(top_u(x), h.top(x), 0.0) - off)
        # deck surfaces
        for a in range(len(xs_) - 1):
            xa, xb_ = xs_[a], xs_[a + 1]
            xm = (xa + xb_) / 2
            z = zd(xm)
            ya, yb = y_in(xa, 0.2), y_in(xb_, 0.2)
            pts = [Vector((xa, -ya, z)), Vector((xb_, -yb, z)), Vector((xb_, yb, z)), Vector((xa, ya, z))]
            mb.face(pts, (0, 0, 1), "boards__weathered_brown", uvs=[(p.x / 2.0, p.y / 2.0) for p in pts])
        # bulwark inner faces and rail caps (both sides)
        for side in (-1, 1):
            for a in range(len(xs_) - 1):
                xa, xb_ = xs_[a], xs_[a + 1]
                xm = (xa + xb_) / 2
                zlow = zd(xm)
                ta, tb = h.top(xa), h.top(xb_)
                ya, yb = y_in(xa, 0.2), y_in(xb_, 0.2)
                pts = [Vector((xa, side * ya, zlow)), Vector((xb_, side * yb, zlow)), Vector((xb_, side * yb, tb)), Vector((xa, side * ya, ta))]
                mb.face(pts, (0, -side, 0), "boards__weathered_brown", uvs=[(p.x / 2.0, p.z / 2.0) for p in pts])
                oa, ob = y_in(xa, -0.06), y_in(xb_, -0.06)  # outer face of the rail lip is the hull top row; cap spans inner -> outer
                cap = [Vector((xa, side * ya, ta)), Vector((xb_, side * yb, tb)), Vector((xb_, side * ob, tb)), Vector((xa, side * oa, ta))]
                mb.face(cap, (0, 0, 1), "boards__black", uvs=[(p.x / 2.0, p.y / 2.0) for p in cap])
        # the two breaks: risers across the deck
        for bx, z_lo, z_hi in ((h.qbx, h.zd_wl, h.zd_qd), (h.fbx, h.zd_wl, h.zd_fc)):
            ya = y_in(bx, 0.2)
            pts = [Vector((bx, -ya, z_lo)), Vector((bx, ya, z_lo)), Vector((bx, ya, z_hi)), Vector((bx, -ya, z_hi))]
            nrm = (1, 0, 0) if bx == h.qbx else (-1, 0, 0)
            mb.face(pts, nrm, "boards__weathered_brown", uvs=[(p.y / 2.0, p.z / 2.0) for p in pts])
            if lod == 0:
                mb.face(list(reversed(pts)), (-nrm[0], 0, 0), "boards__yellow_ochre", uvs=[(p.y / 2.0, p.z / 2.0) for p in pts])
        # open face of the quarterdeck and forecastle ends: stern bulkhead is the transom, bow is closed by the stem
        # forecastle front bulkhead (the bow end is closed by the stem piece below)

    # ---- bow, beakhead, bowsprit, cable
    def bow(self):
        h, mb, lod = self.h, self.mb, self.lod
        # stem piece: a raked prism from the forefoot to the head
        a = Vector((h.xb(h.zb) + 0.1, 0, h.zb))
        b = Vector((h.xb(0.0) + 0.1, 0, 0.0))
        c = Vector((h.xb(5.0) + 0.2, 0, 5.0))
        tube(mb, a, b, [0.07, 0.12, 0.17], 4, "boards__black", True, mode="box")
        tube(mb, b, c, [0.17, 0.2, 0.22, 0.24], 4 if lod else 6, "boards__black", True, mode="box")
        # beakhead: platform and rails sweeping out over the stem, with the figurehead (a lion, simplified)
        z_bh = h.level(h.xb(5.0), 5.0) + 0.5
        x_bh = h.xb(5.0)
        mb.box((x_bh + 1.5, 0, z_bh), (3.6, 2.2, 0.22), "boards__weathered_brown")
        if lod < 2:
            for sgn in (-1, 1):
                tube(mb, Vector((x_bh - 0.2, sgn * 1.2, z_bh - 0.5)), Vector((x_bh + 3.9, sgn * 0.45, z_bh + 1.5)), [0.11, 0.1, 0.08, 0.07], 5 if lod else 6, "boards__yellow_ochre", True)
            # lion: haunches, chest, head
            lc = Vector((x_bh + 3.2, 0, z_bh + 1.2))
            tube(mb, lc + V(-0.5, 0, -0.1), lc + V(0.9, 0, 0.35), [0.28, 0.4, 0.33, 0.24], 6 if lod else 8, "flat_gilt", True, 0.9)
            tube(mb, lc + V(0.9, 0, 0.35), lc + V(1.45, 0, 0.55), [0.26, 0.2, 0.17], 6 if lod else 8, "flat_gilt", True)
        # anchor cable from the starboard hawse into the water, drooping
        hw = Vector((h.xb(3.7) - 0.7, -0.75, h.level(h.xb(3.7), 3.7)))
        self.hawse = hw
        pts = []
        for i in range(9):
            t = i / 8
            pts.append(hw + Vector((t * 12.0 + t * t * 1.5, -0.2 * t, -hw.z * (1 - (1 - t) ** 1.6) - 0.0)))
        for i in range(len(pts) - 1):
            tube(mb, pts[i], pts[i + 1], [0.12, 0.12], 5 if lod else 6, "flat_rope", i == len(pts) - 2)
        self.info["anchors"]["berths"].append({"id": "hawse", "p": tuple(hw), "n": (1, 0, 0)})
        # cathead and a bower anchor hung from it (starboard)
        if lod == 0:
            p, _ = self.hull_point(h.xb(4.7) - 3.2, -1, 4.9)
            mb.box((p.x, p.y - 0.45, p.z + 0.2), (0.3, 1.4, 0.3), "timber", mode="box")
            ax, ay = p.x + 0.1, p.y - 0.78
            tube(mb, V(ax, ay, p.z - 0.2), V(ax, ay, p.z - 4.4), [0.1, 0.1], 5, "flat_iron", True)
            mb.box((ax, ay, p.z - 0.5), (0.2, 2.0, 0.16), "flat_iron")  # stock
            mb.box((ax, ay, p.z - 4.5), (0.2, 2.2, 0.15), "flat_iron")  # the arms and flukes, seen end-on
            for s in (-1, 1):
                mb.box((ax, ay + s * 1.0, p.z - 4.3), (0.5, 0.22, 0.5), "flat_iron", rotx=0.0)

    def bowsprit(self):
        spec, mb, lod = self.spec, self.mb, self.lod
        bs = spec["bowsprit"]
        a, b, c = Vector(bs["from"]), Vector(bs["to"]), Vector(bs["jibBoomTo"])
        sides = 6 if lod else 8
        tube(mb, a, b, [bs["r0"], (bs["r0"] + bs["r1"]) / 2, bs["r1"]], sides, "timber", True)
        tube(mb, b, c, [0.15, 0.1, 0.05], 5 if lod else 6, "timber", True)
        # spritsail yard (under the bowsprit end) with a furled sail, and a small sprit topmast yard
        yc = lerp_v(a, b, 0.88) + V(0, 0, -0.8)
        self.yard(yc, 14.2, 0.2, 0.0, 0.34, "spritsail")
        if lod == 0:
            # gammoning and bobstay
            ribbon(mb, b, Vector((self.h.xb(0.5), 0, 0.6)), 0.07)
            ribbon(mb, lerp_v(a, b, 0.55), Vector((self.h.xb(2.0), 0.0, 2.2)), 0.06)

    # ---- masts, yards, sails
    def yard(self, c, length, r, sail_r_frac, sail_r, name, cross=True):
        mb, lod = self.mb, self.lod
        sides = (8, 6, 4)[self.lod]
        half = length / 2
        tube(mb, c + V(0, -half, 0), c + V(0, half, 0), [r * 0.45, r * 0.75, r, r * 0.75, r * 0.45] if lod < 2 else [r * 0.6, r, r * 0.6], sides, "timber", True)
        if sail_r > 0:
            self.furled(c + V(0.12 + r * 0.4, 0, r * 0.7 + sail_r * 0.55), length * 0.86, sail_r)

    def furled(self, c, length, r):
        mb, lod = self.mb, self.lod
        sides = (9, 6, 4)[lod]
        rings = (15, 9, 4)[lod]
        rnd = random.Random(int(length * 100 + r * 1000))
        phases = [rnd.random() * 6.28 for _ in range(4)]
        radii = []
        for i in range(rings):
            t = i / (rings - 1)
            ends = 0.58 + 0.42 * math.sin(math.pi * clamp(t * 1.06 - 0.03)) ** 0.4
            radii.append(r * ends * (0.93 + 0.07 * math.sin(t * 17 + phases[0])))
        def lump(i, k):
            return 1.0 + 0.08 * math.sin(k * 2.4 + phases[1] + i * 0.9) * (0.5 if lod else 1.0)
        mat = "canvas" if lod < 2 else "flat_canvas"
        tube(mb, c + V(0, -length / 2, 0), c + V(0, length / 2, 0), radii, sides, mat, True, 0.78, lump if lod < 2 else None)
        if lod == 0:
            for k in range(6):  # gaskets: dark ties round the bundle
                yy = lerp(-length * 0.42, length * 0.42, k / 5)
                mb.prism(c + V(0, yy - 0.04, 0.0), c + V(0, yy + 0.04, 0.0), r * 1.04, 8, "flat_rope", True, 1.0)

    def masts(self):
        spec, mb, lod = self.spec, self.mb, self.lod
        sides = (10, 7, 4)[lod]
        h = self.h
        self.mast_info = {}
        for m in spec["masts"]:
            x0, rk = m["x"], m["rake"]
            dz = m["deckZ"]
            xz = lambda z: x0 + rk * (z - dz)
            lw, tp, gl = m["lower"], m["topmast"], m["gallant"]
            def P(z):
                return V(xz(z), 0.0, z)
            tube(mb, P(dz), P(lw["top"]), [lw["r0"], lw["r0"] * 0.97, (lw["r0"] + lw["r1"]) / 2, lw["r1"]], sides, "timber", True)
            tube(mb, P(tp["base"]), P(tp["top"]), [tp["r0"], (tp["r0"] + tp["r1"]) / 2, tp["r1"]], sides, "timber", True)
            tube(mb, P(gl["base"]), P(gl["top"]), [gl["r0"], gl["r1"] * 1.5, gl["r1"]], max(4, sides - 3), "timber", True)
            if lod < 2:
                # top (platform) at the lower masthead, cap, crosstrees at the topmast head, trucks
                zt = lw["top"] - 0.9
                w_top = lw["r0"] * 7.4
                mb.box((xz(zt) - 0.35, 0, zt), (w_top * 0.7, w_top, 0.24), "boards__black")
                mb.box((xz(lw["top"]), 0, lw["top"] + 0.18), (lw["r1"] * 3.0, lw["r1"] * 3.0, 0.62), "timber", mode="box")
                zc = tp["top"] - 0.7
                mb.box((xz(zc), 0, zc), (tp["r0"] * 5.5, tp["r0"] * 12, 0.16), "boards__black")
                mb.box((xz(tp["top"]), 0, tp["top"] + 0.1), (tp["r1"] * 3.0, tp["r1"] * 3.0, 0.45), "timber", mode="box")
                mb.prism(P(gl["top"]), P(gl["top"] + 0.34), gl["r1"] * 1.8, 6, "timber", True, 0.7)
            # yards
            for yd in m["yards"]:
                cz = yd["z"]
                c = V(xz(cz) + (0.0 if "cross-jack" in yd["name"] else 0.0), 0.0, cz)
                self.yard(c + V(0.38, 0, 0), yd["len"], yd["r"], 0.0, yd["sail"], yd["name"])
                if lod == 0:
                    # lifts and braces: thin lines from the yardarms
                    for s in (-1, 1):
                        arm = c + V(0.38, s * yd["len"] / 2, 0)
                        ribbon(mb, arm, P(cz + 4.0) + V(0, s * 0.7, 0), 0.05)
                        ribbon(mb, arm, V(arm.x - 5.0, s * (7.0 if cz < 22 else 4.0), max(5.0, cz * 0.18)), 0.04)
            self.mast_info[m["name"]] = {"x": x0, "xz": xz, "lw": lw, "tp": tp, "gl": gl, "dz": dz}
            if lod == 0:  # mast partners and a mast coat at the deck
                mb.prism(P(dz), P(dz + 1.1), lw["r0"] * 1.15, 8, "boards__stain_brown", True, 0.95)

    # ---- spanker (gaff and boom) with a furled sail
    def spanker(self):
        mb, lod = self.mb, self.lod
        sides = 6 if lod else 8
        mz = self.mast_info["mizzen"]
        base = V(mz["xz"](14.4) - 0.2, 0, 14.4)
        end = V(-23.6, 0, 19.2)
        tube(mb, base, end, [0.2, 0.17, 0.11, 0.08], sides, "timber", True)
        b0, b1 = V(mz["x"] - 0.5, 0, 7.4), V(-27.8, 0, 8.2)
        tube(mb, b0, b1, [0.22, 0.2, 0.15, 0.09], sides, "timber", True)
        if lod < 2:
            # sail brailed up along the boom
            self.sail_along(b0 + V(-0.4, 0, 0.45), b1 + V(0.5, 0, 0.5), 0.5)
        if lod == 0:
            ribbon(mb, end, b1 + V(0, 0, 0.0), 0.06)
            ribbon(mb, end, V(-25.8, 0, 9.0), 0.05)

    def sail_along(self, a, b, r):
        mb, lod = self.mb, self.lod
        n = 9 if lod == 0 else 5
        radii = [r * (0.6 + 0.4 * math.sin(math.pi * (i / (n - 1)) * 0.96 + 0.06)) for i in range(n)]
        tube(mb, a, b, radii, 8 if lod == 0 else 5, "canvas", True, 0.8)

    # ---- rigging cards and ribbons
    def rigging(self):
        mb, lod = self.mb, self.lod
        h = self.h
        if lod >= 2:
            return
        for name, mi in self.mast_info.items():
            x0, xz, lw, tp, gl, dz = mi["x"], mi["xz"], mi["lw"], mi["tp"], mi["gl"], mi["dz"]
            xm = xz(lw["top"] - 0.9)
            ch_z = 4.7 if name != "mizzen" else 6.4
            xc = x0 - 0.6
            for s in (-1, 1):
                pbase, _ = self.hull_point(xc, s, 4.6 if name != "mizzen" else 5.2)
                y_out = abs(pbase.y) + (1.05 if name != "mizzen" else 0.9)
                half_bot = 2.1 if name == "main" else (1.8 if name == "fore" else 1.4)
                # channel (a plank bolted to the side) and the lower shroud card
                mb.box((xc, s * (abs(pbase.y) + 0.55), ch_z - 0.15), (half_bot * 2.2, 1.1, 0.14), "boards__black")
                top_y = s * 1.2
                zt = lw["top"] - 0.9
                top_half = 0.48
                bl = V(xc - half_bot, s * y_out, ch_z)
                br = V(xc + half_bot, s * y_out, ch_z)
                tr = V(xm + top_half, top_y, zt)
                tl = V(xm - top_half, top_y, zt)
                length = (V(xm, top_y, zt) - V(xc, s * y_out, ch_z)).length
                card(mb, [bl, br, tr, tl], "ratlines", length / 3.2)
                # topmast shrouds: from the crosstrees (futtock plate on the top) up to the topmast head
                zc = tp["top"] - 0.7
                tp_base_y = s * 1.6
                tp_ch = V(xm, tp_base_y, zt + 0.1)
                card(mb, [tp_ch + V(-1.0, 0.0, 0.0), tp_ch + V(1.0, 0.0, 0.0), V(xz(zc) + 0.2, s * 0.35, zc), V(xz(zc) - 0.2, s * 0.35, zc)], "ratlines", (zc - zt) / 3.2 * 0.8)
                # topgallant shrouds
                zg = gl["top"] - 0.5
                card(mb, [V(xz(zc), s * 2.2, zc + 0.1), V(xz(zc) + 0.6, s * 2.2, zc + 0.1), V(xz(zg) + 0.3, s * 0.2, zg), V(xz(zg) - 0.1, s * 0.2, zg)], "ratlines", (zg - zc) / 3.2 * 0.8)
        # stays: mast to mast and mast to bowsprit (ribbons)
        fm, mm, zm = self.mast_info["fore"], self.mast_info["main"], self.mast_info["mizzen"]
        bs = Vector(self.spec["bowsprit"]["to"])
        R = lambda a, b, w=0.06: ribbon(mb, a, b, w)
        R(V(fm["xz"](36.0), 0, 36.0), bs + V(0, 0, 0.3), 0.07)  # fore topmast stay
        R(V(fm["xz"](22.6), 0, 22.6), Vector(self.spec["bowsprit"]["to"]) + V(-4.0, 0, -0.9), 0.1)  # fore stay
        R(V(mm["xz"](38.0), 0, 38.0), V(fm["xz"](32.0), 0, 32.0), 0.07)
        R(V(mm["xz"](25.0), 0, 25.0), V(fm["xz"](20.5), 0, 20.5), 0.1)
        R(V(zm["xz"](28.0), 0, 28.0), V(mm["xz"](33.0), 0, 33.0), 0.06)
        R(V(zm["xz"](20.0), 0, 20.0), V(mm["xz"](22.0), 0, 22.0), 0.08)
        R(bs, V(self.h.xb(0.5), 0, 1.0), 0.06)
        # backstays from the topmast heads to the channels, two each side
        for nm, mi in self.mast_info.items():
            tpz = mi["tp"]["top"] - 0.9
            for s in (-1, 1):
                pb, _ = self.hull_point(mi["x"] - 3.0, s, 4.8)
                R(V(mi["xz"](tpz), s * 0.4, tpz), V(pb.x, pb.y + s * 1.0, 4.8), 0.05)
        # riding lanterns on the forestay and the main top
        for L in self.spec["lights"]["riding"]:
            lantern(mb, (L["x"], L["y"], L["z"]), L["glass"], L["tall"], lod)
            self.info["anchors"]["lights"].append({"id": L["id"], "kind": "riding", "p": (L["x"], L["y"], L["z"] + L["tall"] / 2), "n": (0, 0, 1)})
            if lod == 0:
                ribbon(mb, V(L["x"], L["y"], L["z"] + L["tall"]), V(L["x"] - 0.8, L["y"], L["z"] + L["tall"] + 2.4), 0.04)

    # ---- art pass 2026-12-15: hull trim and rigging detail (LOD0 full, LOD1 rail only)
    def detail_pass(self):
        mb, lod, h = self.mb, self.lod, self.h
        if lod >= 2 or not self.spec.get("detail", True):
            return
        step = 1.9 if lod == 0 else 5.0
        x = -19.5
        xs = []
        while x < 21.0:
            xs.append(x)
            x += step
        # cap rail along the planksheer, both sides (a square-section rail standing on the bulwark top)
        for s in (-1, 1):
            pts = []
            for xx in xs:
                u = (xx - h.xs(6.0)) / (h.xb(6.0) - h.xs(6.0))
                pts.append(Vector((xx, s * (h.half(u, h.top(xx), 0.06) + 0.02), h.top(xx) + 0.06)))
            for a, b in zip(pts, pts[1:]):
                tube(mb, a, b, [0.075, 0.075], 4, "boards__black", False, mode="box")
        if lod >= 1:
            return
        # chain wales under each mast's channel, deadeyes with their shrouds, footropes under the yards
        for name, mi in self.mast_info.items():
            x0, xz, lw = mi["x"], mi["xz"], mi["lw"]
            xc = x0 - 0.6
            ch_z = 4.7 if name != "mizzen" else 6.4
            half_bot = 2.1 if name == "main" else (1.8 if name == "fore" else 1.4)
            n = 7 if name != "mizzen" else 5
            xm = xz(lw["top"] - 0.9)
            zt = lw["top"] - 0.9
            for s in (-1, 1):
                pbase, _ = self.hull_point(xc, s, 4.6 if name != "mizzen" else 5.2)
                y_out = abs(pbase.y) + (1.05 if name != "mizzen" else 0.9)
                tube(mb, V(xc - half_bot, s * (abs(pbase.y) + 0.12), ch_z - 0.55), V(xc + half_bot, s * (abs(pbase.y) + 0.12), ch_z - 0.55), [0.07, 0.07], 4, "boards__black", False, mode="box")
                for i in range(n):
                    f = i / (n - 1)
                    base = V(xc - half_bot + 0.2 + f * (2 * half_bot - 0.4), s * (y_out - 0.1), ch_z + 0.02)
                    top = V(xm - 0.42 + f * 0.84, s * 1.2, zt)
                    mb.prism(base + V(0, 0, 0.0), base + V(0, 0, 0.16), 0.14, 7, "boards__black", True, 1.0)
                    ribbon(mb, base + V(0, 0, 0.16), top, 0.045)
                    # the lanyard: two short turns back to the channel
                    ribbon(mb, base + V(0, 0, 0.0), base + V(0.0, -s * 0.12, -0.5), 0.03)
        for mn in self.spec["masts"]:
            for yd in mn["yards"]:
                cz = yd["z"]
                half = yd["len"] / 2
                xz = self.mast_info[mn["name"]]["xz"]
                base = V(xz(cz) + 0.38, 0.0, cz)
                prev = None
                for k in range(5):
                    t = -0.92 + k * 0.46
                    p = base + V(0.0, t * half, -0.85 - 0.18 * (1 - abs(t / 0.92) ** 2))
                    if prev is not None:
                        ribbon(mb, prev, p, 0.05)
                    if k in (1, 3):
                        ribbon(mb, p, base + V(0.0, t * half, -0.12), 0.03)
                    prev = p

    # ---- deck furniture (LOD0 and a few LOD1)
    def furniture(self):
        mb, lod = self.mb, self.lod
        h = self.h
        if lod >= 2:
            return
        # companion and skylight on the quarterdeck, wheel, binnacle
        mb.box((-14.4 - 2.4 + 0.6, 0.0, h.zd_qd + 0.55), (2.6, 2.6, 1.1), "boards__black")
        mb.box((-17.9, 0.0, h.zd_qd + 0.55), (1.6, 1.8, 1.1), "boards__weathered_brown")
        mb.box((-18.4, 0.0, h.zd_qd + 1.05), (1.4, 1.5, 0.12), "flat_glow") if lod == 0 else None
        mb.prism((-20.4, -0.55, h.zd_qd + 1.0), (-20.4, -0.5, h.zd_qd + 1.04), 0.55, 10, "timber", True, 1.0)
        mb.prism((-20.4, 0.5, h.zd_qd + 1.0), (-20.4, 0.55, h.zd_qd + 1.04), 0.55, 10, "timber", True, 1.0)
        mb.box((-21.2, 0.0, h.zd_qd + 0.5), (0.3, 1.4, 1.0), "boards__black")
        # waist: hatch gratings, capstan, booms with a boat, the cookroom funnel on the forecastle, a belfry
        for hx in (-5.8, 5.6):
            mb.box((hx, 0.0, h.zd_wl + 0.1), (3.2, 2.0, 0.2), "boards__stain_brown")
        mb.prism((7.6, 0.0, h.zd_wl), (7.6, 0.0, h.zd_wl + 1.4), 0.45, 8, "timber", True, 1.2)
        for yy in (-1.6, 0.0, 1.6):
            tube(mb, V(-8.3, yy, h.zd_wl + 2.3), V(8.8, yy, h.zd_wl + 2.3), [0.16, 0.2, 0.16], 5, "timber", True)
        for xx in (-8.0, 0.4, 8.2):
            mb.box((xx, 0.0, h.zd_wl + 1.1), (0.35, 3.4, 1.0), "timber", mode="box")
        # ship's boat (a launch) resting on the booms: lofted hull, upturned planking
        self.boat(V(0.2, 0.0, h.zd_wl + 2.55), 9.0, 2.6)
        mb.prism((17.8, 0.4, h.zd_fc), (17.8, 0.4, h.zd_fc + 2.6), 0.32, 8, "flat_iron", True, 0.8)  # cookroom funnel
        mb.box((12.1, 0.0, h.zd_wl + 1.0), (0.2, 1.4, 2.0), "timber", mode="box")  # belfry posts
        for s in (-1, 1):
            mb.box((12.1, s * 0.6, h.zd_wl + 0.9), (0.16, 0.16, 1.8), "timber")
        mb.prism((12.1, -0.55, h.zd_wl + 1.7), (12.1, 0.55, h.zd_wl + 1.7), 0.2, 7, "flat_gilt", True, 0.6)
        # gangways: planks along the open waist rail
        if lod == 0:
            for s in (-1, 1):
                p, _ = self.hull_point(-1.5, s, 4.6)
                mb.box((-1.5, s * (abs(p.y) - 0.7), 4.62), (14.0, 1.0, 0.1), "boards__weathered_brown")

    def boat(self, c, L, W):
        mb, lod = self.mb, self.lod
        n = 9 if lod == 0 else 5
        rows = 5 if lod == 0 else 3
        verts, faces = [], []
        for i in range(n):
            u = i / (n - 1) * 2 - 1
            wid = W / 2 * (1 - abs(u) ** 2.2) ** 0.7
            for j in range(rows):
                a = math.pi * j / (rows - 1)
                verts.append((c.x + u * L / 2, c.y + math.cos(a) * wid, c.z + math.sin(a) * W * 0.34 * (1 - abs(u) ** 2.6) ** 0.6))
        for i in range(n - 1):
            for j in range(rows - 1):
                faces.append((i * rows + j, (i + 1) * rows + j, (i + 1) * rows + j + 1, i * rows + j + 1))
        mesh_solid(mb, verts, faces, (c.x, c.y, c.z - 0.3), "boards__weathered_brown", True)

    # ---- colliders and report data
    def finish(self):
        h = self.h
        spec = self.spec
        B = spec["hull"]["beam"] / 2
        self.info["colliders"] = [
            {"c": (0.0, 0.0, 1.0), "h": (22.0, B - 0.4, 4.5), "rotz": 0},  # half extents in Blender axes: x along the ship
            {"c": (-23.5, 0.0, 3.2), "h": (3.6, 4.0, 4.2), "rotz": 0},
            {"c": (24.6, 0.0, 2.2), "h": (0.9, 1.5, 4.0), "rotz": 0},
        ]
        for w in spec["watch"]:
            self.info["anchors"]["watch"].append({"id": w["id"], "p": (w["x"], w["y"], w["z"]), "n": (0, 0, 1)})
        self.info["tris"] = self.mb.tris()
        self.info["extra"].update({"hullScheme": self.scheme, "gundeckLengthM": spec["hull"]["gundeckLength"], "beamM": spec["hull"]["beam"], "waterlineY": 0.0,
                                   "bow": "+X", "starboard": "+Z", "hawse": [round(self.hawse.x, 3), round(self.hawse.z, 3), round(-self.hawse.y, 3)] if hasattr(self, "hawse") else None})

    def build(self):
        self.hull()
        self.transom()
        self.stern_windows()
        self.quarter_galleries()
        self.ports()
        self.deck()
        self.bow()
        self.masts()
        self.bowsprit()
        self.spanker()
        self.rigging()
        self.furniture()
        self.detail_pass()
        self.finish()
        return self.mb, self.info


def lerp_v(a, b, t):
    return a + (b - a) * t


def build_ship(spec, tiles, lod, seed):
    mb, info = Ship(spec, tiles, lod, seed).build()
    sc = spec.get("scale")
    if sc:  # ART-32: the merchant transport is the Somerset's hull form scaled (x along the ship, y across, z up), about the waterline origin
        sx, sy, sz = sc
        for v in mb.bm.verts:
            v.co.x *= sx
            v.co.y *= sy
            v.co.z *= sz
        for items in info["anchors"].values():
            for a in items:
                p = a["p"]
                a["p"] = (p[0] * sx, p[1] * sy, p[2] * sz)
        for c in info["colliders"]:
            c["c"] = (c["c"][0] * sx, c["c"][1] * sy, c["c"][2] * sz)
            c["h"] = (c["h"][0] * sx, c["h"][1] * sy, c["h"][2] * sz)
        ex = info["extra"]
        ex["gundeckLengthM"] = round(ex["gundeckLengthM"] * sx, 2)
        ex["beamM"] = round(ex["beamM"] * sy, 2)
        if ex.get("hawse"):
            ex["hawse"] = [round(ex["hawse"][0] * sx, 3), round(ex["hawse"][1] * sz, 3), round(ex["hawse"][2] * sy, 3)]
    return mb, info
