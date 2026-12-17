"""Period shoes and moccasins for fitted outfits (all LODs).

The fitted outfits closed the foot with the stockings (or gaiters) shrink-wrapped over the bare foot and painted dark,
so the toes showed. This module builds a lofted shoe around the character's own foot instead, trims what it covers and
skins it from the body.

Style "shoe": low black leather shoe, blunt toe, no left or right (straights), low heel, tongue and buckle
(docs/research/uniforms-and-clothing.md, "Shoes" rows). Under half gaiters the gaiter tongue covers the buckle, so
no buckle is built there. Style "moccasin": soft sole, no heel, no buckle, collar above the ankle.

Character faces -Y, Z up, the left foot is at +X.
"""
import math

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.kdtree import KDTree

REF_LENGTH = 0.264  # adult foot; constants below scale with the character's own foot length

# stations along the foot (0 heel, 1 toe), points across the top, points down each side, points across the sole
RES = {
    0: {"s": (0.0, 0.05, 0.12, 0.20, 0.28, 0.35, 0.41, 0.47, 0.53, 0.60, 0.67, 0.74, 0.81, 0.88, 0.94, 0.98, 1.0), "top": 8, "side": 5, "sole": 2},
    1: {"s": (0.0, 0.10, 0.26, 0.40, 0.50, 0.62, 0.75, 0.87, 0.95, 1.0), "top": 4, "side": 3, "sole": 1},
    2: {"s": (0.0, 0.18, 0.45, 0.65, 0.86, 1.0), "top": 4, "side": 2, "sole": 0},
    3: {"s": (0.0, 0.45, 0.85, 1.0), "top": 2, "side": 2, "sole": 0},
}


def coords(obj):
    out = np.empty(len(obj.data.vertices) * 3, dtype=np.float64)
    obj.data.vertices.foreach_get("co", out)
    return out.reshape(-1, 3)


class Last:
    """The shoemaker's last: measurements of one bare foot, smoothed, with the style's topline and sole."""

    def __init__(self, pts, side, ankle, style, under_gaiter):
        self.side, self.ankle, self.style, self.under_gaiter = side, float(ankle), style, under_gaiter
        foot = pts[(pts[:, 0] * side > 0) & (pts[:, 2] < ankle + 0.07)]
        low = foot[foot[:, 2] < ankle]
        self.heel_y, self.toe_y = float(low[:, 1].max()), float(low[:, 1].min())
        self.length = self.heel_y - self.toe_y
        self.k = self.length / REF_LENGTH
        self.t = (0.003 if style == "moccasin" else 0.0048) * self.k  # leather plus ease
        self.z_min = float(low[:, 2].min())
        self.heel_y += 0.005 * self.k
        self.toe_y -= (0.008 if style == "moccasin" else 0.012) * self.k
        self.length = self.heel_y - self.toe_y
        self.pts = foot
        self.line = None

    def y(self, s):
        return self.heel_y - s * self.length

    def s(self, y):
        return (self.heel_y - y) / self.length

    def slab(self, s, z=None, reach=None):
        reach = reach or 0.014 * self.k
        y = float(np.clip(self.y(s), self.toe_y + 0.022 * self.k, self.heel_y - 0.016 * self.k))
        p = self.pts[np.abs(self.pts[:, 1] - y) < reach]
        if z is not None:
            q = p[np.abs(p[:, 2] - z) < 0.014 * self.k]
            if len(q) >= 3:
                p = q
        return p

    def centre_x(self, s):
        """A straight last: one line from the middle of the heel to the middle of the ball.

        Measured station by station the centre jumped 2 cm at the arch, where only the inner side has points."""
        if self.line is None:
            mids = []
            for station in (0.16, 0.70):
                p = self.slab(station)
                p = p[p[:, 2] < self.z_min + 0.045 * self.k]
                mids.append(0.5 * float(p[:, 0].max() + p[:, 0].min()))
            self.line = mids
        return float(np.interp(s, (0.16, 0.70), self.line))

    def taper(self, s):
        """Plan outline: rounded heel counter, blunt toe."""
        if s < 0.12:
            return 0.80 + 0.20 * math.sqrt(max(s, 0.0) / 0.12)
        if s > 0.86:
            f = (s - 0.86) / 0.14
            end = 0.50 if self.style == "moccasin" else 0.62
            return 1.0 - (1.0 - end) * f ** 2.4
        return 1.0

    def half_width(self, s, z):
        cx = self.centre_x(s)
        ref = min(max(s, 0.08), 0.84)  # the ends take their width from just inside, then the outline tapers them
        p = self.slab(ref, z=z)
        w = float(np.abs(p[:, 0] - cx).max())
        if s > 0.84:  # the big toe reaches further in than the ball does
            q = self.slab(s, z=z)
            w = max(w * 0.97, float(np.abs(q[:, 0] - cx).max()))
        return (w + self.t) * self.taper(s)

    def top(self, s, dx=0.0):
        """Height of the upper over the foot at station s, dx from the centre line."""
        cx = self.centre_x(s)
        p = self.slab(min(s, 0.9))
        near = p[np.abs(p[:, 0] - (cx + dx)) < 0.014 * self.k]
        z = float(near[:, 2].max()) if len(near) else float(p[:, 2].max()) * 0.8
        z = z + self.t
        if s > 0.78:  # toe box: never lower than a shoe's toe puff
            floor = self.z_min + (0.030 if self.style == "moccasin" else 0.037) * self.k
            z = max(z, floor - 0.35 * abs(dx))
        return z

    def bottom(self, s):
        """Underside: a heel block, a raised waist under the arch, then the tread."""
        if self.style == "moccasin":
            return self.z_min - 0.003 * self.k
        heel, ball = self.z_min - 0.007 * self.k, self.z_min - 0.004 * self.k
        arch = self.z_min + 0.012 * self.k
        if s <= 0.27:
            return heel
        if s < 0.36:
            return heel + (arch - heel) * (s - 0.27) / 0.09
        if s < 0.52:
            return arch
        if s < 0.66:
            return arch + (ball - arch) * (s - 0.52) / 0.14
        if s > 0.90:
            return ball + 0.008 * self.k * (s - 0.90) / 0.10  # toe spring
        return ball

    def topline(self, s):
        """Rim of the opening; above the foot from the instep forward, where the upper is closed."""
        a, k = self.ankle, self.k
        if self.style == "moccasin":
            front = self.top(0.47)  # the collar runs down into the vamp at the height of the instep
            keys = ((0.0, a + 0.014 * k), (0.25, max(a + 0.002 * k, front)), (0.455, front))
        else:
            keys = ((0.0, a + 0.004 * k), (0.12, a - 0.002 * k), (0.30, a - 0.014 * k), (0.42, a - 0.006 * k), (0.52, 1.0))
        return float(np.interp(s, [x for x, _ in keys], [z for _, z in keys]))

    def is_open(self, s):
        # by station, not by the measured top: over the heel the centre strip of the foot holds only sole points
        return s < 0.455

    def rim(self, s, dx=0.0):
        return self.topline(s) if self.is_open(s) else self.top(s, dx)

    def ring(self, s, res):
        """Vertices of one cross-section: top (left to right), right side down, sole, left side up."""
        cx, y = self.centre_x(s), self.y(s)
        zb, opening = self.bottom(s), self.is_open(s)
        # past 0.42 a shoe's topline climbs out of the mouth (to "closed"), so an open ring keeps the height at 0.42
        zt = self.topline(min(s, 0.42) if self.style == "shoe" else s) if opening else self.top(s)
        n_top, n_side, n_sole = res["top"], res["side"], res["sole"]
        # height where the side turns into the top
        turn = 0.55 if s > 0.5 else 0.7
        if self.style == "moccasin":  # no step in the side wall where the collar becomes the vamp
            turn = float(np.interp(s, (0.455, 0.7), (1.0, 0.55)))
        zs = zt if opening else zb + (zt - zb) * turn
        sides = []
        for i in range(n_side):  # from the upper edge down to the sole
            f = i / max(n_side - 1, 1)
            z = zs + (zb - zs) * f
            w = self.half_width(s, max(z, self.z_min + 0.008 * self.k))
            if i == n_side - 1:  # sole edge: a welt on shoes, a soft round on moccasins
                w = self.half_width(s, self.z_min + 0.012 * self.k) * (0.92 if self.style == "moccasin" else 1.035)
            if opening and self.style == "moccasin":  # the collar never stands wider than the foot below it
                w = min(w, 0.94 * self.half_width(s, self.z_min + 0.022 * self.k))
            sides.append((z, w))
        right = [(cx + w, y, z) for z, w in sides]
        left = [(cx - w, y, z) for z, w in reversed(sides)]
        sole = [(cx + sides[-1][1] * (1.0 - 2.0 * (j + 1) / (n_sole + 1)), y, zb) for j in range(n_sole)]
        top = []
        half = n_top // 2
        w_up = sides[0][1]
        for j in range(n_top):
            sign = -1.0 if j < half else 1.0
            rank = j if j < half else n_top - 1 - j  # 0 at the outer edge, rising towards the middle
            if opening:  # an open rim: outer edge, leather thickness, then a short way down inside
                inset = (0.0, 0.0045, 0.0055, 0.006)[min(rank, 3)] * self.k
                drop = (0.0, 0.0, 0.010, 0.014)[min(rank, 3)] * self.k if s > 0.0 else 0.0  # a level heel counter
                top.append((cx + sign * max(w_up - inset, 0.004), y, zt - drop))
            else:
                u = -1.0 + 2.0 * (j + 1) / (n_top + 1)
                dx = u * w_up
                crown = self.top(s, dx * 0.8)
                arc = zs + (max(self.top(s), zt) - zs) * math.sqrt(max(0.0, 1.0 - abs(u) ** 2.2))
                top.append((cx + dx, y, max(crown, arc)))
        pts = top + right + sole + left
        if s > 0.86:  # the toe puff rounds over instead of ending in a square box
            g = 1.0 - 0.36 * ((s - 0.86) / 0.14) ** 2
            pts = [(x, py, zb + (z - zb) * g) for x, py, z in pts]
        return pts, opening


def body_weights(body):
    me = body.data
    names = [g.name for g in body.vertex_groups]
    return [[(names[g.group], g.weight) for g in v.groups if g.weight > 1e-4] for v in me.vertices]


def make_object(name, verts, faces, face_mats, mats, rig, weights, kd, collection):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    me.update()
    for m in mats:
        me.materials.append(m)
    uv = me.uv_layers.new(name="UVMap")
    for poly, mi in zip(me.polygons, face_mats):
        poly.material_index = mi
        poly.use_smooth = True
        n = poly.normal
        for li in poly.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            a = (co.x, co.y) if abs(n.z) > 0.7 else (co.y, co.z) if abs(n.x) > abs(n.y) else (co.x, co.z)
            uv.data[li].uv = (a[0] * 6.0, a[1] * 6.0)
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    for e in bm.edges:
        if len(e.link_faces) == 2 and e.calc_face_angle(0.0) > math.radians(50):
            e.smooth = False
    bm.to_mesh(me)
    bm.free()
    obj = bpy.data.objects.new(name, me)
    collection.objects.link(obj)
    groups = {}
    for i, v in enumerate(me.vertices):
        _, j, _ = kd.find(v.co)
        for g, w in weights[j]:
            vg = groups.get(g) or groups.setdefault(g, obj.vertex_groups.new(name=g))
            vg.add([i], w, "REPLACE")
    obj.parent = rig
    obj.modifiers.new("Armature", "ARMATURE").object = rig
    return obj


def add_box(verts, faces, face_mats, centre, size, mat):
    cx, cy, cz = centre
    sx, sy, sz = (d / 2 for d in size)
    base = len(verts)
    for z in (-sz, sz):
        verts += [(cx - sx, cy - sy, cz + z), (cx + sx, cy - sy, cz + z), (cx + sx, cy + sy, cz + z), (cx - sx, cy + sy, cz + z)]
    for f in ((0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)):
        faces.append(tuple(base + i for i in f))
        face_mats.append(mat)


def surface_z(rings, stations, n_top, s, x):
    """Height of the built upper at station s and position x (the flap lies on the faces, not on the foot)."""
    i = max(0, min(int(np.searchsorted(stations, s, side="right")) - 1, len(stations) - 2))
    heights = []
    for pts, _ in (rings[i], rings[i + 1]):
        line = sorted([(p[0], p[2]) for p in pts[:n_top]] + [(pts[n_top][0], pts[n_top][2]), (pts[-1][0], pts[-1][2])])
        heights.append(float(np.interp(x, [a for a, _ in line], [b for _, b in line])))
    f = (s - stations[i]) / (stations[i + 1] - stations[i])
    return heights[0] + (heights[1] - heights[0]) * f


def flap(last, lod, rings, res, verts, faces, face_mats):
    k = last.k
    cols = (-1.0, -0.5, 0.0, 0.5, 1.0) if lod == 0 else (-1.0, 0.0, 1.0)
    # station, half width, lift above the leather
    rows = ((0.63, 0.010, 0.0022), (0.60, 0.020, 0.0034), (0.53, 0.027, 0.0040), (0.46, 0.029, 0.0036), (0.40, 0.027, None))
    if lod > 0:
        rows = (rows[0], rows[2], rows[4])
    start = len(verts)
    for sr, half, lift in rows:
        for c in cols:
            dx = c * half * k
            if lift is None:  # the upper edge stands against the front of the leg, above the cut
                verts.append((last.centre_x(sr) + dx, last.y(sr), last.ankle + (0.024 - 0.008 * c * c) * k))
            else:
                z = max(surface_z(rings, res["s"], res["top"], sr + d, last.centre_x(sr) + dx) for d in (-0.03, 0.0, 0.03))
                z += lift * k
                verts.append((last.centre_x(sr) + dx, last.y(sr), z))
    m = len(cols)
    for r in range(len(rows) - 1):
        for c in range(m - 1):
            a = start + r * m + c
            faces.append((a, a + 1, a + m + 1, a + m))
            face_mats.append(2)


def build_one(last, lod, verts, faces, face_mats, buckle):
    res = RES[lod]
    rings = [last.ring(s, res) for s in res["s"]]
    n = len(rings[0][0])
    # even out the plan outline from station to station (only ever outwards, so the foot stays inside)
    mid = [last.centre_x(s) for s in res["s"]]
    for i in range(1, len(rings) - 1):
        pts, opening = rings[i]
        for j, (x, y, z) in enumerate(pts):
            near = 0.5 * (abs(rings[i - 1][0][j][0] - mid[i - 1]) + abs(rings[i + 1][0][j][0] - mid[i + 1]))
            if near > abs(x - mid[i]):
                pts[j] = (mid[i] + math.copysign(near, x - mid[i]), y, z)
    n_top = res["top"]
    base = len(verts)
    for r, _ in rings:
        verts += r
    for i in range(len(rings) - 1):
        a, b = base + i * n, base + (i + 1) * n
        both_open = rings[i][1] and rings[i + 1][1]
        for j in range(n):
            if both_open and j == n_top // 2 - 1 and lod <= 1:
                continue  # the mouth of the shoe; far off it is closed so nothing shows through into the inside
            faces.append((a + j, a + (j + 1) % n, b + (j + 1) % n, b + j))
            face_mats.append(0)
    for i, flip in ((0, True), (len(rings) - 1, False)):
        ring = [base + i * n + j for j in range(n)]
        centre = np.mean([verts[v] for v in ring], axis=0)
        out = (1.0 if flip else -1.0) * last.k  # the heel end points to +Y, the toe to -Y
        if lod <= 1:  # a part-way ring so the end is domed, not a flat lid
            inner = []
            for v in ring:
                q = centre + (np.array(verts[v]) - centre) * 0.66
                q[1] += 0.0045 * out
                inner.append(len(verts))
                verts.append(tuple(q))
            for j in range(n):
                quad = (ring[j], inner[j], inner[(j + 1) % n], ring[(j + 1) % n])
                faces.append(quad if flip else quad[::-1])
                face_mats.append(0)
            ring = inner
        centre[1] += 0.006 * out
        apex = len(verts)
        verts.append(tuple(centre))
        for j in range(n):
            tri = (apex, ring[j], ring[(j + 1) % n])
            faces.append(tri if flip else tri[::-1])
            face_mats.append(0)
    if last.style != "shoe":
        return
    k = last.k
    if last.under_gaiter:  # the half gaiter's tongue: a rounded flap of gaiter cloth over the instep and buckle
        if lod <= 2:
            flap(last, lod, rings, res, verts, faces, face_mats)
        return
    if lod > 1:
        return
    s = 0.54
    cx, y = last.centre_x(s), last.y(s)
    z = last.top(s) + 0.002 * k
    w, ln, bar = 0.044 * k, 0.030 * k, 0.0065 * k
    # tongue: from under the buckle up to the front of the ankle
    cols = (-1.0, 0.0, 1.0) if lod == 0 else (-1.0, 1.0)
    rows = ((0.55, None), (0.48, None), (0.42, last.ankle + 0.016 * k))  # the last row stands against the ankle
    start = len(verts)
    for sr, fixed in rows:
        for c in cols:
            dx = c * (0.022 if fixed is None else 0.017) * k
            high = fixed if fixed is not None else last.top(sr, dx) + 0.0028 * k
            verts.append((last.centre_x(sr) + dx, last.y(sr), high))
    m = len(cols)
    for r in range(len(rows) - 1):
        for c in range(m - 1):
            a = start + r * m + c
            faces.append((a, a + 1, a + m + 1, a + m))
            face_mats.append(0)
    zb = z + 0.0045 * k
    if lod == 0:
        add_box(verts, faces, face_mats, (cx, y - ln / 2, zb), (w, bar, 0.0045 * k), 1)
        add_box(verts, faces, face_mats, (cx, y + ln / 2, zb), (w, bar, 0.0045 * k), 1)
        add_box(verts, faces, face_mats, (cx - w / 2 + bar / 2, y, zb), (bar, ln - bar, 0.0045 * k), 1)
        add_box(verts, faces, face_mats, (cx + w / 2 - bar / 2, y, zb), (bar, ln - bar, 0.0045 * k), 1)
    else:
        add_box(verts, faces, face_mats, (cx, y, zb - 0.001 * k), (w, ln, 0.003 * k), 1)


def cut_below(obj, lasts):
    """Cut a leg layer (stocking, gaiter, legging, skin) on a level plane inside the shoe's mouth and drop the foot.

    A level cut hides its own edge: deleting whole faces left spikes over the rim, most of all on the coarse far LODs.
    Returns the number of faces removed.
    """
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    removed = 0
    for last in lasts:
        height = last.ankle - 0.022 * last.k

        def near(f):
            c = f.calc_center_median()
            return c.x * last.side > 0 and c.z < last.ankle + 0.06 * last.k and last.toe_y - 0.04 < c.y < last.heel_y + 0.04

        local = [f for f in bm.faces if near(f)]
        if not local:
            continue
        geom = list({v for f in local for v in f.verts}) + list({e for f in local for e in f.edges}) + local
        bmesh.ops.bisect_plane(bm, geom=geom, plane_co=(0.0, 0.0, height), plane_no=(0.0, 0.0, 1.0), dist=1e-5)
        gone = [f for f in bm.faces if near(f) and f.calc_center_median().z < height]
        removed += len(gone)
        if gone:
            bmesh.ops.delete(bm, geom=gone, context="FACES")
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()
    return removed


def drop_far_shins(body, lasts):
    """Far off, skin inside stockings only pokes through them: drop the leg below mid shin (hose end above it)."""
    height = 4.2 * lasts[0].ankle
    bm = bmesh.new()
    bm.from_mesh(body.data)
    gone = [f for f in bm.faces if f.calc_center_median().z < height]
    if gone:
        bmesh.ops.delete(bm, geom=gone, context="FACES")
        bm.to_mesh(body.data)
    bm.free()
    body.data.update()
    return len(gone)


def settle(obj, lasts, clearance):
    """Pull what stays of a leg layer to the inside of the shoe leather."""
    co = coords(obj)
    moved = 0
    for last in lasts:
        # the leg goes down inside the mouth: nothing below the top of the tongue stands in front of it
        front = last.ankle + 0.026 * last.k if last.style == "shoe" else last.topline(0.42) + 0.012 * last.k
        sel = np.nonzero((co[:, 0] * last.side > 0) & (co[:, 2] < max(front, last.ankle + 0.02 * last.k))
                         & (co[:, 1] < last.heel_y + 0.02) & (co[:, 1] > last.toe_y - 0.02))[0]
        for i in sel:
            x, y, z = co[i]
            s = min(max(last.s(y), 0.0), 1.0)
            rim = min(last.rim(s), last.ankle + 0.018 * last.k)
            if z > rim + 0.012 * last.k:
                if z < front and y < last.y(0.415):
                    co[i] = (x, last.y(0.415), z)
                    moved += 1
                continue
            cx = last.centre_x(s)
            w = last.half_width(s, max(z, last.z_min + 0.012 * last.k)) - clearance
            if abs(x - cx) > w:
                x = cx + math.copysign(w, x - cx)
            if z < rim:
                y = min(y, last.heel_y - clearance)
            if z < front:
                y = max(y, last.y(0.415))
            co[i] = (x, y, z)
            moved += 1
    obj.data.vertices.foreach_set("co", co.astype(np.float32).ravel())
    obj.data.update()
    return moved


def apply(oid, rig, lod_objects, last_body, cover_mat, buckle_mat, style, under_gaiter, flap_mat=None):
    """Build shoes for LOD0..3 into the scene.

    lod_objects: {lod: [garment and body objects of that LOD]}; last_body: the character's uncut LOD0 body.
    Returns {lod: {"tris": shoe triangles, "removed": covered faces deleted}} and the new objects by LOD.
    """
    pts = coords(last_body)
    weights = body_weights(last_body)
    kd = KDTree(len(pts))
    for i, p in enumerate(pts):
        kd.insert(Vector(p), i)
    kd.balance()
    lasts = []
    for side, bone in ((1, "LeftFoot"), (-1, "RightFoot")):
        lasts.append(Last(pts, side, rig.data.bones[bone].head_local.z, style, under_gaiter))
    report, built = {}, {}
    for lod, objects in sorted(lod_objects.items()):
        verts, faces, face_mats = [], [], []
        for last in lasts:
            build_one(last, lod, verts, faces, face_mats, buckle_mat)
        mats = [cover_mat, buckle_mat or cover_mat]
        if 2 in face_mats:
            mats.append(flap_mat or cover_mat)
        shoe = make_object(f"{oid}_LOD{lod}_shoes", verts, faces, face_mats, mats, rig, weights, kd,
                           bpy.context.scene.collection)
        removed = 0
        hose = any(o.name.rsplit("_", 1)[-1] in ("stockings", "leggings") for o in objects)
        for obj in objects:
            part = obj.name.rsplit("_", 1)[-1]
            is_body = obj.name.endswith("_body")
            if not (is_body or part in ("stockings", "gaiters", "leggings")):
                continue
            removed += cut_below(obj, lasts)
            if is_body:
                if hose and lod >= 2:
                    removed += drop_far_shins(obj, lasts)
                continue
            if part in ("stockings", "leggings"):  # the shoe covers the foot now: no painted-on leather above the rim
                for poly in obj.data.polygons:
                    poly.material_index = 0
            settle(obj, lasts, 0.0015 * lasts[0].k)
        shoe.data.calc_loop_triangles()
        report[lod] = {"tris": len(shoe.data.loop_triangles), "removed": removed}
        built[lod] = shoe
    return report, built
