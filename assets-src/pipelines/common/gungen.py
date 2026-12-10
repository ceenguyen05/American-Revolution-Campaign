"""ART-09 flintlock long-arm generator (pure geometry; Blender's bpy is only used to turn a PB into an object).

Gun frame (metres, Blender axes): origin at the pan, muzzle toward -Y, up +Z, the lock on the gun's right side
(-X, as seen looking along the barrel; the character's right is -X in the rig). The bore axis is z = 0, x = 0.
Every variant keeps the same lock geometry (tumbler and frizzen pivots), so the animation bones for the cock and
the frizzen share one rest transform; barrel and stock lengths, furniture and ramrod differ.

A PB (part builder) holds vertices, faces (vertex index lists), a material name per face (`wood`, `iron`,
`brass`), a smooth flag and per-loop UVs. Wood UVs run along the grain (u = y / WOOD_TILE, v = arc length / WOOD_TILE);
metals use a planar projection (METAL_TILE). Sizes are from docs/research/weapons-and-tactics.md 1.1
(Long Land barrel 46 in, Short Land 42 in, Charleville barrel about 45 in, bayonets 17 and 15 in, rifle 54 to 70 in).
"""
import math

WOOD_TILE = 0.4
METAL_TILE = 0.3

# Shared lock geometry (x is the outer face of the lock plate; the cock and frizzen sit outside it).
LOCK_X = -0.0295
COCK_PIVOT = (-0.0335, 0.065, 0.005)
FRIZZEN_PIVOT = (-0.0245, -0.030, 0.018)
COCK_HALF_DEG = -22.0   # rotation about +X from the "down" pose (jaws on the frizzen); negative = jaws back and up
COCK_FULL_DEG = -48.0
FRIZZEN_OPEN_DEG = 82.0  # positive = the face tips forward, the pan cover lifts


def _sgnpow(v, p):
    return math.copysign(abs(v) ** p, v)


def lerp(a, b, t):
    return a + (b - a) * t


class PB:
    def __init__(self, name):
        self.name = name
        self.v = []
        self.f = []   # (vertex indices, material, smooth, [uv per loop])

    # --- primitives -------------------------------------------------------------------
    def orient(self, start_face):
        """Make the faces added since `start_face` face outward (volume or radial test, whole shell at once)."""
        faces = self.f[start_face:]
        verts = sorted({i for f in faces for i in f[0]})
        c = [sum(self.v[i][k] for i in verts) / len(verts) for k in range(3)]
        score = 0.0
        for idx, _m, _s, _u in faces:
            p = [self.v[i] for i in idx]
            nx = ny = nz = 0.0
            for a in range(len(p)):
                b = p[(a + 1) % len(p)]
                q = p[a]
                nx += (q[1] - b[1]) * (q[2] + b[2])
                ny += (q[2] - b[2]) * (q[0] + b[0])
                nz += (q[0] - b[0]) * (q[1] + b[1])
            fc = [sum(x[k] for x in p) / len(p) for k in range(3)]
            score += nx * (fc[0] - c[0]) + ny * (fc[1] - c[1]) + nz * (fc[2] - c[2])
        if score < 0:
            for n, (idx, m, sm, uvs) in enumerate(faces):
                self.f[start_face + n] = (idx[::-1], m, sm, uvs[::-1])

    def add_face(self, idx, mat, smooth, uvs=None):
        if uvs is None:
            uvs = [self.planar_uv(self.v[i]) for i in idx]
        self.f.append((list(idx), mat, smooth, uvs))

    @staticmethod
    def planar_uv(p):
        return (p[1] / METAL_TILE, (p[0] + p[2] * 1.3) / METAL_TILE)

    def loft(self, rings, mat, smooth=True, caps=(True, True), uv_rings=None):
        """Quad strips between rings (lists of equal length of 3D points); optional n-gon caps.
        uv_rings: per ring a list of n+1 (u, v) tuples (the extra one closes the seam)."""
        n = len(rings[0])
        base = len(self.v)
        f0 = len(self.f)
        for r in rings:
            self.v.extend(tuple(p) for p in r)
        idx = lambda i, j: base + i * n + (j % n)
        for i in range(len(rings) - 1):
            for j in range(n):
                f = [idx(i, j), idx(i, j + 1), idx(i + 1, j + 1), idx(i + 1, j)]
                uvs = None
                if uv_rings is not None:
                    uvs = [uv_rings[i][j], uv_rings[i][j + 1], uv_rings[i + 1][j + 1], uv_rings[i + 1][j]]
                self.add_face(f, mat, smooth, uvs)
        if caps[0]:
            self.add_face([idx(0, j) for j in range(n)], mat, False)
        if caps[1]:
            self.add_face([idx(len(rings) - 1, j) for j in range(n)][::-1], mat, False)
        self.orient(f0)

    def poly_extrude(self, poly_yz, x0, x1, mat, smooth=False):
        """Closed prism: polygon in the (y, z) plane extruded from x0 to x1."""
        n = len(poly_yz)
        base = len(self.v)
        f0 = len(self.f)
        for x in (x0, x1):
            for (y, z) in poly_yz:
                self.v.append((x, y, z))
        for j in range(n):
            k = (j + 1) % n
            self.add_face([base + j, base + k, base + n + k, base + n + j], mat, smooth)
        self.add_face([base + j for j in range(n)], mat, False)
        self.add_face([base + n + j for j in range(n)][::-1], mat, False)
        self.orient(f0)

    def box(self, c, s, mat, rot_x=0.0):
        hx, hy, hz = s[0] / 2, s[1] / 2, s[2] / 2
        pts = []
        for sx in (-1, 1):
            for sy in (-1, 1):
                for sz in (-1, 1):
                    y, z = sy * hy, sz * hz
                    if rot_x:
                        cs, sn = math.cos(rot_x), math.sin(rot_x)
                        y, z = y * cs - z * sn, y * sn + z * cs
                    pts.append((c[0] + sx * hx, c[1] + y, c[2] + z))
        b = len(self.v)
        f0 = len(self.f)
        self.v.extend(pts)
        # vertex order: index = sx*4 + sy*2 + sz (with -1 -> 0, +1 -> 1)
        faces = [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)]
        for f in faces:
            self.add_face([b + i for i in f], mat, False)
        self.orient(f0)

    def tube(self, p0, p1, r0, r1, sides, mat, smooth=True, caps=(True, True), axis_roll=0.0):
        """Cylinder or cone from p0 to p1 (any direction)."""
        ax = _norm(_sub(p1, p0))
        ref = (1.0, 0.0, 0.0) if abs(ax[0]) < 0.9 else (0.0, 0.0, 1.0)
        u = _norm(_cross(ax, ref))
        w = _cross(ax, u)
        rings = []
        for p, r in ((p0, r0), (p1, r1)):
            ring = []
            for j in range(sides):
                a = 2 * math.pi * j / sides + axis_roll
                ring.append(tuple(p[k] + r * (math.cos(a) * u[k] + math.sin(a) * w[k]) for k in range(3)))
            rings.append(ring)
        self.loft(rings, mat, smooth, caps)

    def merge(self, other, dx=0.0, dy=0.0, dz=0.0):
        base = len(self.v)
        self.v.extend((p[0] + dx, p[1] + dy, p[2] + dz) for p in other.v)
        for idx, mat, smooth, uvs in other.f:
            self.f.append(([i + base for i in idx], mat, smooth, uvs))

    def tri_count(self):
        return sum(len(i) - 2 for i, _, _, _ in self.f)

    def mats(self):
        out = []
        for _, m, _, _ in self.f:
            if m not in out:
                out.append(m)
        return out


def _sub(a, b):
    return (a[0] - b[0], a[1] - b[1], a[2] - b[2])


def _cross(a, b):
    return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


def _norm(a):
    l = math.sqrt(a[0] ** 2 + a[1] ** 2 + a[2] ** 2) or 1.0
    return (a[0] / l, a[1] / l, a[2] / l)


def ribbon(points, widths):
    """Closed polygon (list of (y, z)) round a polyline with a half width at each point."""
    left, right = [], []
    n = len(points)
    for i, (p, w) in enumerate(zip(points, widths)):
        a = points[max(i - 1, 0)]
        b = points[min(i + 1, n - 1)]
        dy, dz = b[0] - a[0], b[1] - a[1]
        l = math.hypot(dy, dz) or 1.0
        ny, nz = -dz / l, dy / l
        left.append((p[0] + ny * w, p[1] + nz * w))
        right.append((p[0] - ny * w, p[1] - nz * w))
    return left + right[::-1]


def catmull(pts, t):
    """pts: list of (key, v1, v2, ...); piecewise cubic through them at key t."""
    if t <= pts[0][0]:
        return pts[0][1:]
    if t >= pts[-1][0]:
        return pts[-1][1:]
    i = 0
    while pts[i + 1][0] < t:
        i += 1
    p0 = pts[max(i - 1, 0)]
    p1, p2 = pts[i], pts[i + 1]
    p3 = pts[min(i + 2, len(pts) - 1)]
    u = (t - p1[0]) / (p2[0] - p1[0])
    out = []
    for k in range(1, len(p1)):
        m1 = 0.5 * (p2[k] - p0[k]) if p0 is not p1 else (p2[k] - p1[k])
        m2 = 0.5 * (p3[k] - p1[k]) if p3 is not p2 else (p2[k] - p1[k])
        h00, h10, h01, h11 = 2 * u ** 3 - 3 * u ** 2 + 1, u ** 3 - 2 * u ** 2 + u, -2 * u ** 3 + 3 * u ** 2, u ** 3 - u ** 2
        out.append(h00 * p1[k] + h10 * m1 + h01 * p2[k] + h11 * m2)
    return out


# ---------------------------------------------------------------------------------------------------
# Variants. Lengths in metres. y positive toward the butt.
# ---------------------------------------------------------------------------------------------------
BASE = dict(
    kind="musket",
    barrel_len=1.12, r_breech=0.0158, r_muzzle=0.0128, bore_r=0.0095, breech_back=0.09, sides=16,
    stock_fore=0.07,                    # stock stops this far short of the muzzle
    butt_y=0.33, furniture="brass", ramrod="iron", pipes=3, bands=0, swivels=False, sideplate=True,
    bayonet=dict(socket=0.075, blade=0.43, offset=0.031),
    wood=(0.30, 0.17, 0.09, 1.0), iron=(0.20, 0.20, 0.21, 1.0), brass=(0.78, 0.55, 0.24, 1.0),
    # stock profile: (y, ztop, zbot, halfwidth) relative to the muzzle-end-of-stock y (filled in by profile())
    comb=0.0,
)

VARIANTS = {
    "militia-musket": dict(BASE, id="militia-musket", label="Militia musket (country-made, plain furniture)",
                           barrel_len=1.12, furniture="brass_small", ramrod="wood", pipes=2, sideplate=False,
                           bayonet=None, wood=(0.27, 0.15, 0.08, 1.0), butt_y=0.325),
    "brown-bess-long": dict(BASE, id="brown-bess-long", label="Brown Bess, Long Land pattern",
                            barrel_len=1.17, bayonet=dict(socket=0.075, blade=0.43, offset=0.031)),
    "brown-bess-short": dict(BASE, id="brown-bess-short", label="Brown Bess, Short Land pattern (1768 warrant)",
                             barrel_len=1.067, bayonet=dict(socket=0.075, blade=0.43, offset=0.031)),
    "charleville": dict(BASE, id="charleville", label="Charleville, models 1763 and 1766 (Continental musket)",
                        barrel_len=1.13, r_breech=0.0152, r_muzzle=0.0125, bore_r=0.0090, furniture="iron", ramrod="iron", pipes=0, bands=3,
                        swivels=True, sideplate=False, bayonet=dict(socket=0.07, blade=0.38, offset=0.029),
                        stock_fore=0.025, butt_y=0.315, wood=(0.31, 0.19, 0.10, 1.0)),
    "long-rifle": dict(BASE, id="long-rifle", label="Pennsylvania long rifle",
                       kind="rifle", barrel_len=1.07, r_breech=0.0140, r_muzzle=0.0130, bore_r=0.0072, sides=8, breech_back=0.07,
                       furniture="brass", ramrod="wood", pipes=0, bands=2, sideplate=False, bayonet=None, stock_fore=0.012,
                       butt_y=0.345, wood=(0.36, 0.17, 0.065, 1.0)),
}

DETAIL = {  # detail level -> counts
    2: dict(sections=54, ring=20, barrel_rings=12, rod=8, lock=True, small=True),
    1: dict(sections=20, ring=12, barrel_rings=4, rod=6, lock=True, small=False),
    0: dict(sections=8, ring=8, barrel_rings=2, rod=0, lock=False, small=False),
}


def profile(v):
    """Stock outline control points (y, ztop, zbot, halfwidth, slant) from the muzzle end to the butt."""
    L = v["barrel_len"]
    y_end = -(L - v["breech_back"]) + v["stock_fore"]
    by = v["butt_y"]
    rifle = v["kind"] == "rifle"
    fh = 0.0185 if rifle else 0.0165
    pts = [
        (y_end, 0.003, -0.030 if not rifle else -0.034, fh, 0.0),
        (lerp(y_end, 0.0, 0.35), 0.003, -0.033, fh * 1.08 + 0.0015, 0.0),
        (lerp(y_end, 0.0, 0.75), 0.003, -0.040, fh * 1.25 + 0.002, 0.0),
        (-0.09, 0.005, -0.048, 0.0235, 0.0),
        (0.0, 0.013, -0.064, 0.0262, 0.0),
        (0.10, 0.017, -0.076, 0.0245, 0.0),
        (0.17, 0.013, -0.077, 0.0215, 0.0),
        (0.225, 0.003, -0.083, 0.0215, 0.0),
        (lerp(0.225, by, 0.6), -0.013, -0.107, 0.0235, 0.0),
        (by - 0.012, -0.030 if not rifle else -0.024, -0.152 if not rifle else -0.158, 0.0245, 0.06),
        (by, -0.031 if not rifle else -0.025, -0.158 if not rifle else -0.166, 0.0245, 0.12),
    ]
    if rifle:  # cheek piece: the comb swells, the butt is deeper and curves down
        pts[7] = (0.225, 0.006, -0.085, 0.024, 0.0)
        pts[8] = (lerp(0.225, by, 0.6), -0.006, -0.112, 0.026, 0.0)
    return pts, y_end


def ring_pts(y, zt, zb, hw, n, slant=0.0, e=3.2):
    pts = []
    zm, hh = (zt + zb) / 2, (zt - zb) / 2
    for j in range(n):
        t = 2 * math.pi * j / n
        s, c = math.sin(t), math.cos(t)
        x = hw * _sgnpow(s, 2 / e)
        z = zm + hh * _sgnpow(c, 2 / e)
        pts.append((x, y + slant * (zt - z), z))
    return pts


def wood_uv(rings):
    out = []
    for r in rings:
        cum = [0.0]
        for j in range(len(r)):
            a, b = r[j], r[(j + 1) % len(r)]
            cum.append(cum[-1] + math.dist(a, b))
        out.append([(r[0][1] / WOOD_TILE, c / WOOD_TILE) for c in cum])
    return out


def build_stock(v, d):
    pts, y_end = profile(v)
    n = d["ring"]
    keys = [p[0] for p in pts]
    ys = [lerp(keys[0], keys[-1], (i / (d["sections"] - 1)) ** 1.0) for i in range(d["sections"])]
    # bias a few rings to the control points that matter (lock, wrist, butt)
    ys = sorted(set([round(y, 5) for y in ys] + [round(k, 5) for k in keys]))
    rings = []
    for y in ys:
        zt, zb, hw, sl = catmull(pts, y)
        rings.append(ring_pts(y, zt, zb, hw, n, slant=sl))
    pb = PB("stock")
    pb.loft(rings, "wood", True, (True, True), uv_rings=wood_uv(rings))
    return pb, y_end


def build_barrel(v, d):
    L = v["barrel_len"]
    y_b = v["breech_back"]
    y_m = -(L - y_b)
    n = v["sides"] if d is DETAIL[2] or v["kind"] == "rifle" else max(8, d["ring"] - 4)
    if d is DETAIL[0]:
        n = 8
    nb = d["barrel_rings"]
    rings = []
    for i in range(nb + 1):
        y = lerp(y_b, y_m, i / nb)
        r = lerp(v["r_breech"], v["r_muzzle"], (y_b - y) / (y_b - y_m))
        if v["kind"] == "rifle":
            r *= 1.0 / math.cos(math.pi / n)  # octagon flats at the nominal radius
        rings.append([(r * math.sin(2 * math.pi * j / n + (math.pi / n if v["kind"] == "rifle" else 0)), y,
                       r * math.cos(2 * math.pi * j / n + (math.pi / n if v["kind"] == "rifle" else 0))) for j in range(n)])
    # muzzle face: step to the bore radius, then run inside the barrel and close
    bore = v["bore_r"]
    depth = 0.045 if d is DETAIL[2] else 0.02
    ring_bore = lambda y: [(bore * math.sin(2 * math.pi * j / n), y, bore * math.cos(2 * math.pi * j / n)) for j in range(n)]
    rings.append(ring_bore(y_m))
    rings.append(ring_bore(y_m + depth))
    pb = PB("barrel")
    pb.loft(rings, "iron", v["kind"] != "rifle", (True, True))
    return pb, y_m


def build_lock(v, d):
    pb = PB("lock")
    x_out = LOCK_X
    if d is DETAIL[0]:
        pb.box((x_out + 0.003, 0.02, 0.0), (0.006, 0.19, 0.03), "iron")
        return pb
    plate = [(-0.078, 0.000), (-0.058, 0.011), (-0.01, 0.0165), (0.045, 0.0165), (0.085, 0.0165), (0.112, 0.006),
             (0.12, -0.012), (0.094, -0.023), (0.03, -0.021), (-0.035, -0.014), (-0.07, -0.006)]
    pb.poly_extrude(plate, x_out, x_out + 0.0052, "iron", False)
    # pan and bridle (a small iron bowl against the barrel, on the plate)
    pb.poly_extrude([(-0.038, 0.006), (-0.038, 0.017), (-0.008, 0.019), (0.004, 0.0125), (0.004, 0.006)], -0.0345, -0.0145, "iron", False)
    # lock plate rear screw heads and the tumbler screw
    if d["small"]:
        for (y, z, r) in ((0.065, 0.005, 0.0058), (0.098, -0.008, 0.0032), (-0.018, 0.001, 0.0032)):
            pb.tube((x_out - 0.0012, y, z), (x_out - 0.0068, y, z), r, r * 0.9, 8, "iron", True)
    return pb


def build_cock(v, d):
    """Cock in the down pose (jaws on the frizzen), gun frame; pivot is COCK_PIVOT."""
    pb = PB("cock")
    px, py, pz = COCK_PIVOT
    body = [(0.0735, 0.000), (0.0735, 0.012), (0.066, 0.026), (0.052, 0.037), (0.037, 0.0415), (0.036, 0.0495), (0.010, 0.0495),
            (0.006, 0.0460), (0.010, 0.0430), (0.034, 0.0390), (0.046, 0.0300), (0.0575, 0.0190), (0.0575, 0.000)]
    pb.poly_extrude(body, px - 0.0035, px + 0.0035, "iron", False)
    # the jaws stand inward of the body so the flint meets the frizzen face over the pan
    pb.poly_extrude([(0.040, 0.0395), (0.038, 0.0500), (0.004, 0.0500), (0.000, 0.0460), (0.004, 0.0425), (0.030, 0.0395)],
                    -0.0345, -0.0185, "iron", False)
    if d["small"]:
        pb.tube((px - 0.0045, 0.066, 0.005), (px + 0.0045, 0.066, 0.005), 0.0075, 0.0075, 12, "iron", True)
        pb.tube((-0.0265, 0.030, 0.0495), (-0.0265, 0.030, 0.0585), 0.0036, 0.0036, 8, "iron", True)
        pb.box((-0.0265, -0.004, 0.0445), (0.0125, 0.016, 0.0055), "iron", rot_x=0.18)   # the flint
    return pb


def build_frizzen(v, d):
    """Frizzen (steel) closed: the face stands in front of the pan, the foot lies over it. Pivot FRIZZEN_PIVOT."""
    pb = PB("frizzen")
    px, py, pz = FRIZZEN_PIVOT
    poly = [(py - 0.005, pz - 0.001), (py - 0.005, pz + 0.012), (py + 0.001, pz + 0.040), (py + 0.016, pz + 0.040),
            (py + 0.018, pz + 0.031), (py + 0.010, pz + 0.007), (py + 0.043, pz + 0.007), (py + 0.043, pz + 0.001)]
    pb.poly_extrude(poly, px - 0.0100, px + 0.0100, "iron", False)
    if d["small"]:
        pb.tube((px - 0.0125, py + 0.0, pz + 0.0), (px + 0.0125, py + 0.0, pz + 0.0), 0.0042, 0.0042, 8, "iron", True)
    return pb


def build_furniture(v, d, y_end, y_m):
    """Trigger guard, trigger, butt plate, side plate, pipes or bands, nose cap, swivels, patch box."""
    mat = "brass" if v["furniture"].startswith("brass") else "iron"
    big = v["furniture"] == "brass"
    pb = PB("furniture")
    rifle = v["kind"] == "rifle"
    by = v["butt_y"]
    # trigger guard: a bow under the wrist
    ctrl = [(0.0, 0.016, -0.062), (1.0, 0.032, -0.088), (2.0, 0.07, -0.099), (3.0, 0.12, -0.094), (4.0, 0.15, -0.078), (5.0, 0.175, -0.080)]
    bow = [tuple(catmull(ctrl, 5.0 * i / 20)) for i in range(21)]
    hw_bow = 0.0035 if big else 0.003
    pb.poly_extrude(ribbon(bow, [hw_bow] * len(bow)), -0.0045, 0.0045, mat, False)
    if d["small"]:
        pb.poly_extrude([(0.062, -0.074), (0.060, -0.097), (0.064, -0.097), (0.067, -0.074)], -0.0015, 0.0015, "iron", False)
        if rifle:  # a second (set) trigger
            pb.poly_extrude([(0.080, -0.076), (0.079, -0.096), (0.083, -0.096), (0.085, -0.076)], -0.0015, 0.0015, "iron", False)
    # butt plate: a shell round the end of the butt plus a tang up the comb
    pts, _ = profile(v)
    zt, zb, hw, sl = pts[-1][1:]
    rings = []
    for (y, k) in ((by - 0.014, 1.045), (by - 0.002, 1.05), (by + 0.003, 1.0)):
        r = ring_pts(y, zt, zb, hw, 16, slant=sl)
        zm = (zt + zb) / 2
        rings.append([(p[0] * k, p[1], zm + (p[2] - zm) * k) for p in r])
    pb.loft(rings, mat, True, (False, True))
    tang_y0, tang_y1 = by - 0.045, by - 0.004
    pb.poly_extrude([(tang_y0, zt + 0.0015), (tang_y1, zt + 0.001), (tang_y1, zt - 0.004), (tang_y0, zt - 0.003)], -0.0055, 0.0055, mat, False)
    # side plate (brass muskets with a side plate): opposite the lock
    if v["sideplate"] and d["small"]:
        pb.poly_extrude([(0.03, -0.004), (0.062, 0.004), (0.098, 0.0), (0.12, -0.014), (0.096, -0.021), (0.056, -0.013)], 0.0235, 0.0265, mat, False)
    # barrel retention: ramrod pipes (brass or iron) or bands, plus a nose cap
    ax_z = -0.0245
    L = v["barrel_len"]
    n_p = v["pipes"]
    if n_p and d["rod"]:
        for i in range(n_p):
            y = lerp(y_end + 0.03, -0.10, (i + 0.5) / n_p) if n_p > 1 else y_end + 0.1
            pb.tube((0, y - 0.011, ax_z), (0, y + 0.011, ax_z), 0.0084, 0.0084, 10, mat, True)
    if v["bands"] and d["small"]:
        for i in range(v["bands"]):
            y = lerp(y_end + 0.05, -0.12, (i + 0.5) / v["bands"])
            pts_s, _ = profile(v)
            zt2, zb2, hw2, _s = catmull(pts_s, y)
            r = ring_pts(y - 0.011, zt2 + 0.012, zb2 - 0.0012, hw2 + 0.0012, 16)
            r2 = ring_pts(y + 0.011, zt2 + 0.012, zb2 - 0.0012, hw2 + 0.0012, 16)
            pb.loft([r, r2], mat, True, (False, False))
    if v["furniture"] == "iron" and d["small"]:  # Charleville nose cap
        r = ring_pts(y_end - 0.010, 0.0155, -0.026, 0.0185, 14)
        r2 = ring_pts(y_end + 0.012, 0.0155, -0.030, 0.0185, 14)
        pb.loft([r, r2], mat, True, (True, False))
    if v["swivels"] and d["small"]:
        for y in (0.145, lerp(y_end + 0.05, -0.12, 1.0 / 6.0)):
            pb.tube((0, y, -0.100 if y > 0 else -0.039), (0, y, -0.100 if y > 0 else -0.039 - 0.012), 0.0035, 0.0035, 6, "iron", True)
            pb.tube((-0.006, y, -0.110 if y > 0 else -0.051), (0.006, y, -0.110 if y > 0 else -0.051), 0.0032, 0.0032, 6, "iron", True)
    if rifle and d["small"]:
        # brass patch box on the right side of the butt and thimbles
        pb.poly_extrude([(by - 0.115, -0.014), (by - 0.035, -0.012), (by - 0.035, -0.046), (by - 0.115, -0.050)], -0.0270, -0.0245, mat, False)
        for i in range(2):
            y = lerp(y_end + 0.05, -0.3, i)
            pb.tube((0, y - 0.008, ax_z), (0, y + 0.008, ax_z), 0.0079, 0.0079, 10, mat, True)
    # barrel lug (bayonet stud) near the muzzle, and sights
    if d["small"]:
        if v["bayonet"]:
            pb.box((0.0, y_m + 0.02, v["r_muzzle"] + 0.003), (0.006, 0.012, 0.006), "iron")
        elif rifle:
            pb.box((0.0, y_m + 0.02, v["r_muzzle"] * 1.1 + 0.004), (0.003, 0.008, 0.008), "iron")
            pb.box((0.0, 0.015 if False else -0.28, v["r_breech"] * 1.1 + 0.003), (0.012, 0.012, 0.006), "iron")
    return pb


def build_rammer(v, d, y_end):
    """The rod in its stored place (head at the stock end), gun frame."""
    pb = PB("rammer")
    ax_z = -0.0245
    L = v["barrel_len"]
    Lr = L - 0.12
    y0 = y_end - 0.0
    y1 = y0 + Lr
    if not d["rod"]:
        return pb, ax_z, y0, Lr
    wood = v["ramrod"] == "wood"
    r_rod = 0.0046 if wood else 0.0040
    mat = "wood" if wood else "iron"
    s = d["rod"]
    pb.tube((0, y0 + 0.028, ax_z), (0, y1, ax_z), r_rod, r_rod, s, mat, True, (False, True))
    if wood:
        pb.tube((0, y0 + 0.012, ax_z), (0, y0 + 0.028, ax_z), 0.0058, r_rod, s, "brass", True, (False, False))
        pb.tube((0, y0, ax_z), (0, y0 + 0.012, ax_z), 0.0058, 0.0058, s, "brass", True, (True, False))
    else:
        pb.tube((0, y0, ax_z), (0, y0 + 0.028, ax_z), 0.0088, r_rod, s + 2, "iron", True, (True, False))
    return pb, ax_z, y0, Lr


def build_bayonet(v, d, y_m):
    b = v["bayonet"]
    pb = PB("bayonet")
    if not b:
        return pb
    s = 10 if d is DETAIL[2] else 6 if d is DETAIL[1] else 5
    y0 = y_m + 0.012
    y1 = y0 - b["socket"]
    pb.tube((0, y0, 0), (0, y1, 0), v["r_muzzle"] + 0.0042, v["r_muzzle"] + 0.0042, s, "iron", True, (True, False))
    # elbow out to the blade (offset toward the gun's right)
    ox = -b["offset"]
    pb.box((ox * 0.5, y1 + 0.012, 0.0), (abs(ox) + 0.008, 0.024, 0.009), "iron")
    # triangular blade, offset to the right, tapering to a point
    L = b["blade"]
    ring = lambda y, k: [(ox + k * 0.0100 * math.sin(2 * math.pi * j / 3), y, k * 0.0100 * math.cos(2 * math.pi * j / 3)) for j in range(3)]
    rings = [ring(y1 - 0.01, 1.0), ring(y1 - L * 0.7, 0.9), ring(y1 - L, 0.04)]
    pb.loft(rings, "iron", False, (True, False))
    return pb


def anchors(v, y_end, y_m):
    L = v["barrel_len"]
    by = v["butt_y"]
    return {
        "pan": (-0.022, -0.012, 0.012),
        "muzzle": (0.0, y_m, 0.0),
        "butt": (0.0, by, -0.095),
        "buttTop": (0.0, by - 0.01, -0.03),
        "wrist": (0.0, 0.105, -0.045),
        "foreEnd": (0.0, y_end, -0.01),
        "foreMid": (0.0, lerp(y_end, 0.0, 0.45), -0.02),
        "foreNear": (0.0, lerp(y_end, 0.0, 0.8), -0.022),
        "trigger": (0.0, 0.07, -0.085),
        "rodHead": (0.0, y_end, -0.0245),
        "cockPivot": COCK_PIVOT,
        "frizzenPivot": FRIZZEN_PIVOT,
        "lockPlate": (LOCK_X, 0.02, 0.0),
        "bayonetTip": (-(v["bayonet"]["offset"]) if v["bayonet"] else 0.0,
                       y_m + 0.012 - (v["bayonet"]["socket"] + v["bayonet"]["blade"] + 0.01) if v["bayonet"] else y_m, 0.0),
    }


def build_variant(v, lod):
    """-> dict: body PB, rammer PB (+ stored frame), cock, frizzen, bayonet, anchors and dimensions."""
    d = DETAIL[2 - lod]   # LOD0 = the most detailed (DETAIL[2])
    stock, y_end = build_stock(v, d)
    barrel, y_m = build_barrel(v, d)
    body = PB("body")
    body.merge(stock)
    body.merge(barrel)
    lock = build_lock(v, d)
    body.merge(lock)
    out = {"anchors": anchors(v, y_end, y_m), "yEnd": y_end, "yMuzzle": y_m}
    if lod <= 1:
        body.merge(build_furniture(v, d, y_end, y_m))
        cock = build_cock(v, d)
        friz = build_frizzen(v, d)
        out["cock"], out["frizzen"] = cock, friz
        out["rammer"], out["rodAxisZ"], out["rodY0"], out["rodLen"] = build_rammer(v, d, y_end)
    else:
        # far LOD: the lock parts and rod fold into the body; furniture reduced to the butt plate
        body.merge(build_furniture(v, d, y_end, y_m))
        c, f = build_cock(v, d), build_frizzen(v, d)
        body.merge(c)
        body.merge(f)
        out["cock"] = out["frizzen"] = None
    out["bayonet"] = build_bayonet(v, d, y_m)
    out["body"] = body
    return out
