"""ART-10b tack generator (Blender, bmesh): saddle, saddle cloth, girth, stirrup leathers and irons, bridle (browband,
cheekpieces, noseband, throatlatch, bit) and reins for the procedural horse (common/horsegen.py). Own work.

Everything is built in horse space (nose +Y, right side +X, Z up, origin on the ground at mid barrel) and is rigid with
the body: one mesh `horse_tack_LOD<n>` with per-vertex colour (leather, wool cloth, steel). The saddle and the cloth are
patches laid on the same elliptical barrel stations the body is lofted from, so they follow the body without a ray cast.
The stirrup leathers, irons and the reins end on the kit anchors (`stirrupL/R`, `bit`, `reinHandL/R`)."""
import math

from mathutils import Vector

import horsegen as hg

# colours are sRGB here, the build converts to linear
LEATHER = (0.45, 0.27, 0.125)
SEAT = (0.36, 0.205, 0.095)
BRIDLE = (0.11, 0.07, 0.042)
CLOTH = (0.40, 0.385, 0.345)
STEEL = (0.47, 0.47, 0.49)

HEAD_S = [0.0, 0.12, 0.28, 0.45, 0.62, 0.82, 0.96, 1.0]
NECK_K = [(0.52, 1.28, 0.170, 0.31), (0.80, 1.50, 0.140, 0.25), (1.00, 1.72, 0.108, 0.195), (1.15, 1.93, 0.090, 0.150)]

# LOD tables: grid sizes and path densities
LODS = [
    dict(cloth=(10, 9), saddle=(13, 11), girth=26, leather=7, iron=14, strap=1.0, ring=10, rein=9, solid=True, band=True),
    dict(cloth=(7, 7), saddle=(9, 8), girth=14, leather=5, iron=9, strap=0.6, ring=0, rein=6, solid=True, band=True),
    dict(cloth=(5, 5), saddle=(6, 5), girth=0, leather=2, iron=0, strap=0.0, ring=0, rein=3, solid=False, band=False),
]


def lin(c):
    return tuple((v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4) for v in c)


def sstep(e0, e1, x):
    t = max(0.0, min(1.0, (x - e0) / (e1 - e0)))
    return t * t * (3 - 2 * t)


def _lerp(a, b, f):
    return a + (b - a) * f


def station(y):
    """(zc, hw, hh) of the barrel at y from the body stations (linear)."""
    B = hg.BODY
    if y <= B[0][0]:
        return B[0][1:]
    for s0, s1 in zip(B, B[1:]):
        if y <= s1[0]:
            f = (y - s0[0]) / (s1[0] - s0[0])
            return tuple(_lerp(s0[i], s1[i], f) for i in (1, 2, 3))
    return B[-1][1:]


def barrel(y, phi, off):
    """Point on the barrel at station y, angle phi from the top (positive toward +X), pushed out by off along the normal."""
    zc, hw, hh = station(y)
    s, c = math.sin(phi), math.cos(phi)
    nx, nz = s / hw, c / hh
    n = math.hypot(nx, nz)
    return Vector((hw * s + nx / n * off, y, zc + hh * c + nz / n * off))


class Builder:
    def __init__(self, bm):
        self.bm = bm
        self.colors = {}   # vertex -> sRGB

    def tag(self, verts, color):
        for v in verts:
            self.colors[v] = color

    def grid(self, ys, phis_fn, nphi, off_fn, color, flip=False):
        """Quad patch over the barrel: rows along y, columns across phi in [-lim(y), lim(y)]; returns (verts[row][col], faces)."""
        bm = self.bm
        rows = []
        for y in ys:
            lim = phis_fn(y)
            row = []
            for j in range(nphi):
                phi = -lim + 2 * lim * j / (nphi - 1)
                row.append(bm.verts.new(barrel(y, phi, off_fn(y, phi))))
            rows.append(row)
        faces = []
        for i in range(len(ys) - 1):
            for j in range(nphi - 1):
                a, b, c, d = rows[i][j], rows[i][j + 1], rows[i + 1][j + 1], rows[i + 1][j]
                try:
                    faces.append(bm.faces.new([a, d, c, b] if flip else [a, b, c, d]))
                except ValueError:
                    pass
        self.tag([v for r in rows for v in r], color)
        return rows, faces

    def strap(self, pts, w, th, side, color, n=4):
        bm = self.bm
        before = len(bm.verts)
        hg.tube(bm, pts, [(w, th)] * len(pts), n, 0.0, side)
        bm.verts.ensure_lookup_table()
        self.tag([bm.verts[i] for i in range(before, len(bm.verts))], color)


def ys_between(a, b, n):
    return [a + (b - a) * i / (n - 1) for i in range(n)]


def rounded_lim(y, y0, y1, phi_max, k=5.0, shrink=0.45):
    """Half-angle that closes in toward the ends of the patch (rounded skirt corners)."""
    t = (y - (y0 + y1) / 2) / ((y1 - y0) / 2)
    return phi_max * (1 - shrink * abs(t) ** k)


# ---------------------------------------------------------------- head and neck helpers
def head_point(s, a, grow=0.006):
    pts, rad = hg.head_rings()
    i = 0
    while i < len(HEAD_S) - 2 and s > HEAD_S[i + 1]:
        i += 1
    f = (s - HEAD_S[i]) / (HEAD_S[i + 1] - HEAD_S[i])
    c = pts[i].lerp(pts[i + 1], f)
    rx = _lerp(rad[i][0], rad[i + 1][0], f) + grow
    ry = _lerp(rad[i][1], rad[i + 1][1], f) + grow
    t = (pts[i + 1] - pts[i]).normalized()
    u = Vector((1, 0, 0)) - t * t.x
    u.normalize()
    v = t.cross(u)
    v.normalize()
    if v.z < 0:   # make v the "up" perpendicular, so a = pi/2 is the top of the face
        v = -v
    return c + u * (math.cos(a) * rx) + v * (math.sin(a) * ry), t


def head_path(spec, grow=0.006):
    return [head_point(s, a, grow)[0] for s, a in spec]


def head_ring(s, grow, n, a0=0.0, a1=2 * math.pi - 0.14):
    return [head_point(s, a0 + (a1 - a0) * i / (n - 1), grow)[0] for i in range(n)]


def rein_x(y, z):
    """Lateral distance from the neck's middle for a rein running along its side at (y, z)."""
    K = NECK_K
    if y <= K[0][0]:
        k = K[0]
    else:
        k = K[-1]
        for k0, k1 in zip(K, K[1:]):
            if y <= k1[0]:
                f = (y - k0[0]) / (k1[0] - k0[0])
                k = tuple(_lerp(k0[i], k1[i], f) for i in range(4))
                break
    _, zc, hw, hd = k
    q = 1 - ((z - zc) / hd) ** 2
    return hw * math.sqrt(max(q, 0.12)) + 0.014


# ---------------------------------------------------------------- the tack
STIRRUP_Z = 0.8
HAND = (0.13, 0.45, 1.83)       # rein hands (horse space, x mirrored)
BIT_RING = (0.088, 1.43, 1.455)


def build_tack(bm, lod):
    """Adds the tack for LOD index `lod` to bm; returns {vertex: sRGB colour}."""
    P = LODS[lod]
    B = Builder(bm)

    # saddle cloth (open, double sided): the wool housing under the saddle, longer and wider than the saddle
    y0, y1 = -0.37, 0.40
    ny, nphi = P["cloth"]
    B.grid(ys_between(y0, y1, ny), lambda y: rounded_lim(y, y0, y1, 1.42, 4.0, 0.5), nphi, lambda y, p: 0.011, CLOTH)

    # saddle: skirts, padded seat, pommel and cantle rise; a closed shell (top and underside) where the LOD allows
    s0, s1 = -0.27, 0.27
    ny, nphi = P["saddle"]
    ys = ys_between(s0, s1, ny)

    def top_off(y, phi):
        seat = 0.030 + 0.018 * math.exp(-(phi / 0.34) ** 2)
        pommel = 0.078 * sstep(0.12, 0.25, y) * math.exp(-(phi / 0.38) ** 2)
        cantle = 0.064 * sstep(-0.12, -0.25, y) * math.exp(-(phi / 0.62) ** 2)
        return 0.017 + seat + pommel + cantle

    lim = lambda y: rounded_lim(y, s0, s1, 1.02, 5.0, 0.4)   # noqa: E731
    rows, _ = B.grid(ys, lim, nphi, top_off, LEATHER)
    # seat colour: darker on the seat itself
    for r in rows:
        for j in range(len(r)):
            if abs(j - (nphi - 1) / 2) <= nphi * 0.18:
                B.colors[r[j]] = SEAT
    if P["solid"]:
        under, _ = B.grid(ys, lim, nphi, lambda y, phi: 0.0125, LEATHER, flip=True)
        # rim: join the top and underside boundary
        def quad(a, b, c, d):
            try:
                bm.faces.new([a, b, c, d])
            except ValueError:
                pass
        for i in range(len(ys) - 1):
            quad(rows[i][0], under[i][0], under[i + 1][0], rows[i + 1][0])
            quad(rows[i][-1], rows[i + 1][-1], under[i + 1][-1], under[i][-1])
        for j in range(nphi - 1):
            quad(rows[0][j], rows[0][j + 1], under[0][j + 1], under[0][j])
            quad(rows[-1][j], under[-1][j], under[-1][j + 1], rows[-1][j + 1])

    # girth strap: from under the skirts round the belly
    if P["girth"]:
        n = P["girth"]
        pts = [barrel(0.31, 0.92 + (2 * math.pi - 1.84) * i / (n - 1), 0.011) for i in range(n)]
        B.strap(pts, 0.024, 0.0045, Vector((0, 1, 0)), LEATHER)

    # stirrup leathers and irons
    for sx in (-1, 1):
        L = P["leather"]
        path = [barrel(0.05, sx * 0.82, 0.05), barrel(0.06, sx * 1.12, 0.036), barrel(0.07, sx * 1.42, 0.030)]
        end = Vector((sx * 0.30, 0.10, STIRRUP_Z + 0.135))
        mid = Vector((sx * 0.30, 0.09, 1.05))
        pts = path + [mid, end]
        if L <= 2:
            pts = [path[0], end]
        elif L <= 5:
            pts = [path[0], path[2], mid, end]
        B.strap(pts, 0.0125, 0.003, Vector((0, 1, 0)), LEATHER)
        if P["iron"]:
            n = P["iron"]
            c = Vector((sx * 0.30, 0.10, STIRRUP_Z + 0.066))
            loop = [c + Vector((sx * 0.056 * math.cos(2 * math.pi * i / n + math.pi * 1.5), 0.0, 0.066 * math.sin(2 * math.pi * i / n + math.pi * 1.5))) for i in range(n)]
            # open at the top so the leather passes through the eye
            B.strap(loop, 0.0065, 0.0065, Vector((0, 1, 0)), STEEL)

    # reins
    for sx in (-1, 1):
        n = P["rein"]
        hand = Vector((sx * HAND[0], HAND[1], HAND[2]))
        bit = Vector((sx * BIT_RING[0], BIT_RING[1], BIT_RING[2]))
        pts = []
        for i in range(n):
            f = i / (n - 1)
            y = _lerp(HAND[1], BIT_RING[1], f)
            z = _lerp(HAND[2], BIT_RING[2], f) - 0.07 * math.sin(math.pi * f)   # a little slack
            if i == 0:
                pts.append(hand)
            elif i == n - 1:
                pts.append(bit)
            else:
                x = max(rein_x(y, z), _lerp(HAND[0], BIT_RING[0], f)) if y < 1.14 else _lerp(0.115, BIT_RING[0], (y - 1.14) / 0.29)
                pts.append(Vector((sx * x, y, z)))
        B.strap(pts, 0.0055, 0.0045, Vector((0, 0, 1)), BRIDLE)

    # bridle
    k = P["strap"]
    if k > 0:
        def seg(n):
            return max(4, int(round(n * k)))
        # browband across the forehead and the cheekpieces
        brow = head_ring(0.11, 0.006, seg(9), 0.30, math.pi - 0.30)
        B.strap(brow, 0.0125, 0.0035, Vector((0, 0.5, -0.85)).normalized(), BRIDLE)
        for sx in (-1, 1):
            spec = [(0.11, 0.32), (0.30, 0.10), (0.50, -0.08), (0.70, -0.16), (0.88, -0.22)]
            if sx < 0:
                spec = [(s, math.pi - a) for s, a in spec]
            if k < 1:
                spec = [spec[0], spec[2], spec[4]]
            pts = head_path(spec, 0.006)
            B.strap(pts, 0.0105, 0.003, Vector((0, 0, 1)), BRIDLE)
        # noseband and throatlatch
        nose = head_ring(0.62, 0.005, seg(14))
        B.strap(nose, 0.014, 0.0035, Vector((0, 0.5, -0.85)).normalized(), BRIDLE)
        if P["band"]:
            throat = head_ring(0.19, 0.006, seg(9), 0.0, -math.pi)
            B.strap(throat, 0.011, 0.003, Vector((0, 0.5, -0.85)).normalized(), BRIDLE)
        # bit: a bar through the mouth, rings at the ends
        mouth_l, _ = head_point(0.88, math.pi * 0.98, 0.008)
        mouth_r, _ = head_point(0.88, 0.02, 0.008)
        B.strap([mouth_l, mouth_l.lerp(mouth_r, 0.5), mouth_r], 0.005, 0.005, Vector((0, 0, 1)), STEEL)
        if P["ring"]:
            n = P["ring"]
            for sx in (-1, 1):
                c = Vector((sx * (BIT_RING[0] - 0.006), BIT_RING[1], BIT_RING[2]))
                loop = [c + Vector((0, 0.021 * math.cos(2 * math.pi * i / n), 0.021 * math.sin(2 * math.pi * i / n))) for i in range(n)]
                B.strap(loop, 0.0035, 0.0035, Vector((1, 0, 0)), STEEL)
    return B.colors
