"""envkit6.py: ART-22 generators for pack set-10-yorktown (siege earthworks, fraise, gabions, fascines, tents, field gun, baggage wagon,
river bluff). Kept apart from envkit2..5 so no earlier build hash changes; 66_yorktown_build.py merges BUILDERS with envkit5's, envkit4's
and envkit2's. Metres, Z up; the glTF export turns that into Y up with -Y here facing +Z. Same contract as the older kits:
every builder returns (MB, info) for one LOD. -Y is the enemy (outside) face of every work piece."""
import math
import random

from envgen import MB
from mathutils import Vector

EARTH = "dirt_road"
BRUSH = "brush"  # ART-28: the procedural brush material (66_winter_textures.mjs, out/shared/env-winter); thatch before
CANVAS = "plaster__lime_white"
IRON = "plaster__black"


def _sheet(mb, pts, n, mat, t=0.012):
    """Thin double-sided panel: the outward face and a copy a hair inside, so a tent or cover reads from both sides."""
    n = Vector(n).normalized()
    mb.face([Vector(p) for p in pts], n, mat)
    mb.face([Vector(p) - n * t for p in reversed(pts)], -n, mat)


# ---------------------------------------------------------------- earthwork (parapet section)
def _profile(h, zcut=None):
    """Parapet cross-section (y, z): -Y outside. Outer slope steep (revetted), flat top, inner face, banquette, back to the ground."""
    pts = [(-1.9, 0.0), (-0.9, h - 0.08), (0.9, h), (1.05, h - 0.05), (1.2, 0.95), (2.3, 0.95), (2.5, 0.0)]
    if zcut is not None:
        pts = [(y, min(z, zcut)) for (y, z) in pts]
        out = []
        for p in pts:
            if not out or abs(out[-1][0] - p[0]) + abs(out[-1][1] - p[1]) > 1e-4:
                out.append(p)
        pts = out
    return pts


def _leg_faces(mb, O, phi, x0, x1, prof, mat):
    c, s = math.cos(phi), math.sin(phi)
    P = lambda x, y, z: (O[0] + x * c - y * s, O[1] + x * s + y * c, z)
    n = len(prof)
    for i in range(n):
        j = (i + 1) % n
        (y0, z0), (y1, z1) = prof[i], prof[j]
        if abs(y1 - y0) < 1e-6 and abs(z1 - z0) < 1e-6:
            continue
        # outward normal of the profile edge in (y, z), the polygon runs clockwise in (y, z), so the outward edge normal is (-dz, dy)
        ny, nz = -(z1 - z0), (y1 - y0)
        nn = (-s * ny, c * ny, nz)
        mb.face([P(x0, y0, z0), P(x1, y0, z0), P(x1, y1, z1), P(x0, y1, z1)], nn, mat)
    for x, sg in ((x0, -1), (x1, 1)):
        mb.face([P(x, y, z) for (y, z) in prof], (sg * c, sg * s, 0), mat)


def build_earthwork(spec, tiles, lod, seed):
    """Parapet section 6 m along +X: earth bank 2.2 m high with a steep fascine-faced outer slope (-Y), flat top, banquette on the inside (+Y).
    spec: L, H, facing ('fascine' | 'gabion'), embrasures [x centres, width 1.1 at the throat], bend (degrees, 0 = straight; a salient corner with
    two legs of L, turning toward +Y)."""
    mb = MB(f"{spec['id']}_LOD{lod}", tiles, seed)
    rnd = random.Random(spec.get("seed", 3))
    L, H = spec.get("L", 6.0), spec.get("H", 2.2)
    bend = math.radians(spec.get("bend", 0))
    legs = [((0.0, 0.0), 0.0, 0.0, L)]
    if bend:
        legs = [((0.0, 0.0), 0.0, -1.9, L), ((L, 0.0), bend, -1.9, L)]
    cuts = spec.get("embrasures", [])
    for (O, phi, x0, x1) in legs:
        xs = [x0, x1]
        if cuts and not bend:
            xs = [x0]
            for cx in sorted(cuts):
                xs += [cx - 0.55, cx + 0.55]
            xs.append(x1)
        for k in range(0, len(xs) - 1, 1):
            a, b = xs[k], xs[k + 1]
            gap = bool(cuts) and not bend and k % 2 == 1
            _leg_faces(mb, O, phi, a, b, _profile(H, 1.05 if gap else None), EARTH)
        # fascine or gabion facing on the outer slope
        c, s = math.cos(phi), math.sin(phi)
        spans = [(x0, x1)]
        if cuts and not bend:
            spans = [(x0, min(cuts) - 0.55)] + [(sorted(cuts)[i] + 0.55, sorted(cuts)[i + 1] - 0.55) for i in range(len(cuts) - 1)] + [(max(cuts) + 0.55, x1)]
        if lod <= 1 and spec.get("facing", "fascine") == "fascine":
            rows = 7 if lod == 0 else 4
            for r in range(rows):
                f = (r + 0.5) / rows
                zc, yc = f * (H - 0.15), -1.9 + f * 1.0 - 0.1
                for (sa, sb) in spans:
                    if sb - sa > 0.3:
                        mb.prism((O[0] + sa * c - yc * s, O[1] + sa * s + yc * c, zc), (O[0] + sb * c - yc * s, O[1] + sb * s + yc * c, zc), 0.1, 6 if lod == 0 else 4, BRUSH, True, 1.0)
        elif lod <= 1:
            for r in range(2):
                z0 = r * 0.9
                yc = -1.9 + (z0 + 0.45) / H * 1.0 + 0.3
                for (sa, sb) in spans:
                    n = int((sb - sa) / 0.62)
                    for gi in range(n):
                        gx = sa + (gi + 0.5) * (sb - sa) / n
                        mb.prism((O[0] + gx * c - yc * s, O[1] + gx * s + yc * c, z0), (O[0] + gx * c - yc * s, O[1] + gx * s + yc * c, z0 + 0.9), 0.3, 8 if lod == 0 else 5, BRUSH, True, 1.0)
        if lod == 0 and spec.get("facing", "fascine") == "fascine":
            u = x0 + 0.3
            while u < x1 - 0.1:
                yy = -1.95
                mb.prism((O[0] + u * c - yy * s, O[1] + u * s + yy * c, 0.0), (O[0] + u * c - (yy + 1.0) * s, O[1] + u * s + (yy + 1.0) * c, H - 0.1), 0.035, 4, "timber", True, 1.0)
                u += 0.62
    span = L * (2 if bend else 1)
    info = {"colliders": [{"c": (L / 2, 0.3, H / 2), "h": (L / 2, 2.2, H / 2), "rotz": 0}], "tris": mb.tris(), "extra": {"length": L, "height": H, "note": "outside faces -Y (glTF +Z); banquette on +Y; tiles along +X"}}
    if bend:
        info["colliders"] = [{"c": (L / 2, 0.3, H / 2), "h": (L / 2 + 1.9, 2.2, H / 2), "rotz": 0}, {"c": (L, L / 2 + 0.3, H / 2), "h": (2.2, L / 2 + 1.9, H / 2), "rotz": 0}]
        info["extra"]["bendDeg"] = spec.get("bend", 0)
    del span
    return mb, info


# ---------------------------------------------------------------- fraise (stakes pointing out of the parapet foot)
def build_fraise(spec, tiles, lod, seed):
    """6 m row of sharpened stakes laid nearly flat and pointing outward (-Y), tilted slightly up, on a horizontal timber."""
    mb = MB(f"{spec['id']}_LOD{lod}", tiles, seed)
    rnd = random.Random(spec.get("seed", 5))
    L = spec.get("L", 6.0)
    mb.prism((0, 0.1, 1.0), (L, 0.1, 1.0), 0.09, 6 if lod == 0 else 4, "timber", True, 1.0)
    step = 0.2 if lod == 0 else 0.4 if lod == 1 else 0.7
    x = 0.12
    sides = 5 if lod == 0 else 4
    while x < L:
        a = 0.2 + (rnd.random() - 0.5) * 0.06
        ln = 1.65 + rnd.random() * 0.2
        mb.prism((x, 0.35, 0.92 - 0.1 * rnd.random()), (x + (rnd.random() - 0.5) * 0.06, 0.35 - ln * math.cos(a), 0.92 + ln * math.sin(a)), 0.05, sides, "timber", True, 0.25)
        x += step
    info = {"colliders": [], "tris": mb.tris(), "extra": {"length": L, "note": "stakes point toward -Y; set at the foot of the parapet's outer slope; no collider"}}
    return mb, info


# ---------------------------------------------------------------- gabions and fascines
def build_gabion(spec, tiles, lod, seed):
    """A 6 m row of wicker gabions (cylinders 0.6 m wide, 0.9 m high) filled with earth; rows=2 stacks a second course on the first. -Y outer."""
    mb = MB(f"{spec['id']}_LOD{lod}", tiles, seed)
    rnd = random.Random(spec.get("seed", 7))
    L, rows = spec.get("L", 6.0), spec.get("rows", 1)
    n = max(1, int(L / 0.62))
    sides = (10, 7, 5)[min(lod, 2)]
    for r in range(rows):
        off = 0.31 if r % 2 else 0.0
        cnt = n - (1 if r % 2 else 0)
        for i in range(cnt):
            x = 0.31 + i * 0.62 + off
            y = (rnd.random() - 0.5) * 0.03
            z0 = r * 0.9
            mb.prism((x, y, z0), (x, y, z0 + 0.9), 0.3, sides, BRUSH, True, 1.0)
            if lod == 0:
                mb.prism((x, y, z0 + 0.89), (x, y, z0 + 0.93), 0.27, sides, EARTH, True, 0.9)
    mb.box((L / 2, 0.55, 0.45 * rows), (L, 0.5, 0.9 * rows - 0.1), EARTH, mode="box", skip=("-z", "-y"))
    info = {"colliders": [{"c": (L / 2, 0.15, 0.45 * rows), "h": (L / 2, 0.55, 0.45 * rows), "rotz": 0}], "tris": mb.tris(), "extra": {"length": L, "height": 0.9 * rows}}
    return mb, info


def build_fascines(spec, tiles, lod, seed):
    """A stack of fascines (brush bundles 3 m long) in a pyramid, 5 rows; bundles run along X; stack front -Y."""
    mb = MB(f"{spec['id']}_LOD{lod}", tiles, seed)
    rnd = random.Random(spec.get("seed", 9))
    Lb = spec.get("L", 3.0)
    rowsn = spec.get("rows", 4)
    sides = (7, 5, 4)[min(lod, 2)]
    for r in range(rowsn):
        n = rowsn - r
        for i in range(n):
            y = (i - (n - 1) / 2) * 0.3
            z = 0.14 + r * 0.26
            mb.prism((0, y + (rnd.random() - 0.5) * 0.02, z), (Lb * (0.96 + 0.08 * rnd.random()), y, z), 0.15, sides, BRUSH, True, 1.0)
        if lod == 0:
            for bx in (Lb * 0.25, Lb * 0.75):
                mb.box((bx, 0, 0.14 + r * 0.26), (0.05, (n) * 0.3 + 0.04, 0.05), "timber", mode="box")
    info = {"colliders": [{"c": (Lb / 2, 0, rowsn * 0.13 + 0.1), "h": (Lb / 2, rowsn * 0.15, rowsn * 0.13 + 0.1), "rotz": 0}], "tris": mb.tris(), "extra": {"length": Lb}}
    return mb, info


# ---------------------------------------------------------------- tents
def _rope(mb, a, b, r=0.014):
    """A guy line: a three-sided thin prism from a to b (no caps)."""
    mb.prism(a, b, r, 3, "timber", False, 1.0)


def _scallops(mb, pts_a, pts_b, drop, mat, n):
    """A valance of triangular tabs hanging from the line a-b (art pass 2026-12-15)."""
    a, b = Vector(pts_a), Vector(pts_b)
    for i in range(n):
        t0, t1 = i / n, (i + 1) / n
        p0, p1 = a.lerp(b, t0), a.lerp(b, t1)
        tip = a.lerp(b, (t0 + t1) / 2) - Vector((0, 0, drop))
        nrm = (p1 - p0).cross(tip - p0)
        mb.face([p0, p1, tip], nrm if nrm.dot(p0 - Vector((0, 0, 0))) > 0 else -nrm, mat)


def build_tent(spec, tiles, lod, seed):
    """Canvas tent, door on the -Y end (open flap), ridge along Y. type: 'ridge' (wall tent), 'marquee' (hospital or staff, taller and longer),
    'bell' (round, a cone on a short wall). Canvas is the plaster material with a pale paint (no canvas texture in the library)."""
    mb = MB(f"{spec['id']}_LOD{lod}", tiles, seed)
    kind = spec.get("type", "ridge")
    canvas = spec.get("canvas", CANVAS)
    if kind == "bell":
        r, wh, h = spec.get("r", 2.3), spec.get("wall", 0.5), spec.get("H", 3.2)
        n = (12, 8, 6)[min(lod, 2)]
        for i in range(n):
            a0, a1 = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
            p0, p1 = (r * math.cos(a0), r * math.sin(a0)), (r * math.cos(a1), r * math.sin(a1))
            am = (a0 + a1) / 2
            _sheet(mb, [(p0[0], p0[1], 0.02), (p1[0], p1[1], 0.02), (p1[0], p1[1], wh), (p0[0], p0[1], wh)], (math.cos(am), math.sin(am), 0), canvas)
            _sheet(mb, [(p0[0], p0[1], wh), (p1[0], p1[1], wh), (0, 0, h)], (math.cos(am) * (h - wh), math.sin(am) * (h - wh), r), canvas)
        if lod <= 1:
            mb.prism((0, 0, 0), (0, 0, h + 0.4), 0.05, 6, "timber", True, 0.8)
        if lod == 0:
            # art pass 2026-12-15: a scalloped skirt, rope ring and top knob, guy lines to pegs, a door flap rolled back
            for i in range(n):
                a0, a1 = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
                _scallops(mb, (r * math.cos(a0), r * math.sin(a0), wh), (r * math.cos(a1), r * math.sin(a1), wh), 0.16, canvas, 1)
            mb.prism((0, 0, h - 0.02), (0, 0, h + 0.22), 0.16, 8, canvas, True, 0.35)
            for i in range(0, n, 2):
                am = 2 * math.pi * (i + 0.5) / n
                top = (r * 0.5 * math.cos(am), r * 0.5 * math.sin(am), wh + (h - wh) * 0.5)
                peg = ((r + 1.3) * math.cos(am), (r + 1.3) * math.sin(am), 0.0)
                _rope(mb, top, peg)
                mb.prism(peg, (peg[0], peg[1], 0.3), 0.025, 4, "timber", True, 0.5)
            ad = 2 * math.pi * (n - 0.5) / n
            mb.prism((r * 0.97 * math.cos(ad), r * 0.97 * math.sin(ad), 0.15), (r * 0.72 * math.cos(ad + 0.12), r * 0.72 * math.sin(ad + 0.12), wh + (h - wh) * 0.4), 0.09, 5, canvas, True, 0.8)
        info = {"colliders": [{"c": (0, 0, h / 2), "h": (r, r, h / 2), "rotz": 0}], "tris": mb.tris(), "extra": {"size": [2 * r, 2 * r, h]}}
        return mb, info
    Wd, Ln, wh, H = spec.get("W", 3.4), spec.get("L", 3.8), spec.get("wall", 0.7), spec.get("H", 2.3)
    hw, hl = Wd / 2, Ln / 2
    # side walls and roof slopes
    for sx in (-1, 1):
        _sheet(mb, [(sx * hw, -hl, 0.02), (sx * hw, hl, 0.02), (sx * hw, hl, wh), (sx * hw, -hl, wh)], (sx, 0, 0), canvas)
        _sheet(mb, [(sx * hw, -hl, wh), (sx * hw, hl, wh), (0, hl, H), (0, -hl, H)], (sx * (H - wh), 0, hw), canvas)
    # back gable
    _sheet(mb, [(-hw, hl, 0.02), (hw, hl, 0.02), (hw, hl, wh), (0, hl, H), (-hw, hl, wh)], (0, 1, 0), canvas)
    # front gable with the door flaps tied open: two triangles of canvas at the corners and a head piece
    dh = spec.get("door", 1.0)
    _sheet(mb, [(-hw, -hl, 0.02), (-dh / 2, -hl, 0.02), (-dh / 2, -hl, 1.75), (0, -hl, H), (-hw, -hl, wh)], (0, -1, 0), canvas)
    _sheet(mb, [(dh / 2, -hl, 0.02), (hw, -hl, 0.02), (hw, -hl, wh), (0, -hl, H), (dh / 2, -hl, 1.75)], (0, -1, 0), canvas)
    if lod <= 1:
        mb.prism((0, -hl - 0.3, H), (0, hl + 0.3, H), 0.035, 5, "timber", True, 1.0)  # ridge pole
        for yy in (-hl - 0.3, hl + 0.3):
            mb.prism((0, yy, 0.0), (0, yy, H + 0.05), 0.04, 5, "timber", True, 0.9)
    if lod == 0:
        for sx in (-1, 1):
            for yy in (-hl, 0.0, hl):
                mb.prism((sx * (hw + 0.5), yy, 0.0), (sx * (hw + 0.5), yy, 0.35), 0.025, 4, "timber", True, 0.5)  # pegs
        # art pass 2026-12-15: guy lines, eave valance, rolled door flaps and a ridge seam
        for sx in (-1, 1):
            for yy in (-hl, 0.0, hl):
                _rope(mb, (sx * hw, yy, wh), (sx * (hw + 0.5), yy, 0.35))
            _scallops(mb, (sx * hw, -hl, wh), (sx * hw, hl, wh), 0.17, canvas, max(6, int(Ln / 0.45)))
            mb.prism((sx * dh / 2, -hl - 0.02, 0.08), (sx * (dh / 2 + 0.12), -hl - 0.02, 1.7), 0.06, 5, canvas, True, 0.85)
        for yy, sgn in ((-hl - 0.3, -1), (hl + 0.3, 1)):
            _rope(mb, (0, yy, H), (0, yy + sgn * 1.6, 0.35))
            mb.prism((0, yy + sgn * 1.6, 0.0), (0, yy + sgn * 1.6, 0.35), 0.025, 4, "timber", True, 0.5)
    info = {"colliders": [{"c": (0, 0, H / 2), "h": (hw, hl, H / 2), "rotz": 0}], "tris": mb.tris(), "extra": {"size": [Wd, Ln, H], "note": "door at -Y"}}
    return mb, info


# ---------------------------------------------------------------- wheels, field gun, wagon
def _wheel(mb, cx, cy, cz, r, lod, hub_w=0.22, rim_w=0.1, rim_d=0.07):
    """Spoked wheel, axle along X, centre (cx, cy, cz), radius r."""
    if lod >= 2:
        mb.prism((cx - rim_w / 2, cy, cz), (cx + rim_w / 2, cy, cz), r, 8, "timber", True, 1.0)
        return
    nspoke, nfel = (12, 16) if lod == 0 else (8, 10)
    for k in range(nspoke):
        th = 2 * math.pi * k / nspoke
        rm = (r - rim_d + 0.08) / 2
        mb.box((cx, cy - rm * math.sin(th), cz + rm * math.cos(th)), (0.05, 0.06, r - rim_d - 0.06), "timber", rotx=th, mode="box")
    for k in range(nfel):
        th = 2 * math.pi * (k + 0.5) / nfel
        arc = 2 * math.pi * r / nfel * 1.04
        mb.box((cx, cy - (r - rim_d / 2) * math.sin(th), cz + (r - rim_d / 2) * math.cos(th)), (rim_w, arc, rim_d), "timber", rotx=th, mode="box")
    mb.prism((cx - hub_w / 2, cy, cz), (cx + hub_w / 2, cy, cz), 0.1, 8 if lod == 0 else 6, "timber", True, 1.0)


def build_fieldgun(spec, tiles, lod, seed):
    """Light field piece on its carriage: iron barrel, trail with two cheeks, axletree and two wheels (1.3 m). Muzzle toward -Y (kit front +Z),
    trail toward +Y, axle along X. A 3 to 6 pounder, design estimate."""
    mb = MB(f"{spec['id']}_LOD{lod}", tiles, seed)
    R = spec.get("wheel", 0.66)
    gx = 0.62
    sides = (12, 8, 6)[min(lod, 2)]
    zc = R + 0.2
    for sx in (-1, 1):
        _wheel(mb, sx * (gx + 0.14), 0.0, R, R, lod)
    mb.box((0, 0, R), (gx * 2 + 0.2, 0.16, 0.16), "timber", mode="box")  # axletree
    ang = 0.1
    for sx in (-1, 1):
        # trail cheeks sloping down to the rear (+Y)
        mb.box((sx * 0.28, 1.1, R + 0.12 - 0.1), (0.11, 2.7, 0.3), "timber", rotx=-ang, mode="box")
    mb.box((0, 2.25, 0.2), (0.7, 0.12, 0.12), "timber", mode="box")  # trail transom at the spade
    mb.box((0, 2.5, 0.08), (0.5, 0.35, 0.14), "timber", mode="box")   # spade
    mb.box((0, 0.7, R + 0.04), (0.7, 0.6, 0.18), "timber", mode="box")  # bed
    # barrel: breech at +Y, muzzle -Y
    mb.prism((0, 0.55, zc), (0, -1.25, zc), 0.14, sides, IRON, True, 0.62)
    mb.prism((0, 0.78, zc), (0, 0.55, zc), 0.07, max(5, sides - 4), IRON, True, 0.8)
    if lod <= 1:
        for yy, rr in ((0.35, 0.165), (0.25, 0.16), (-1.15, 0.1)):
            mb.prism((0, yy, zc), (0, yy - 0.08, zc), rr, sides, IRON, True, 1.0)
        mb.prism((-0.34, 0.0, zc - 0.02), (0.34, 0.0, zc - 0.02), 0.05, 6, IRON, True, 1.0)  # trunnions
    if lod == 0:
        for sx in (-1, 1):
            mb.box((sx * (gx + 0.3), 0.0, R), (0.07, 0.16, 0.16), IRON, mode="box")  # linchpin and cap
    info = {"colliders": [{"c": (0, 0.6, 0.55), "h": (0.8, 1.9, 0.55), "rotz": 0}], "tris": mb.tris(),
            "extra": {"size": [1.7, 3.8, 1.0], "note": "muzzle -Y (glTF +Z); wheel radius %.2f" % R}}
    return mb, info


def build_wagon(spec, tiles, lod, seed):
    """Four-wheel army baggage wagon: boat-shaped bed, rear wheels 1.4 m, front wheels 1.1 m, tongue toward -Y, optional canvas cover on bows,
    otherwise a load of crates and barrels. Bed 3.7 by 1.2 m."""
    mb = MB(f"{spec['id']}_LOD{lod}", tiles, seed)
    rnd = random.Random(spec.get("seed", 11))
    cover = spec.get("cover", True)
    Rr, Rf = 0.7, 0.55
    gx = 0.76
    bed_z = Rr + 0.12
    for sx in (-1, 1):
        _wheel(mb, sx * (gx + 0.1), 0.95, Rr, Rr, lod)
        _wheel(mb, sx * (gx - 0.06), -1.2, Rf, Rf, lod)
    mb.box((0, 0.95, Rr), (gx * 2 + 0.1, 0.14, 0.14), "timber", mode="box")
    mb.box((0, -1.2, Rf), (gx * 2 - 0.1, 0.14, 0.14), "timber", mode="box")
    # bed: floor, side boards (rising a little at the ends), end gates
    Lb, Wb = 3.7, 1.2
    mb.box((0, 0, bed_z), (Wb, Lb, 0.1), "boards__weathered_brown", mode="box", skip=("-z",))
    for sx in (-1, 1):
        mb.box((sx * (Wb / 2 - 0.03), 0, bed_z + 0.32), (0.06, Lb + 0.3, 0.55), "boards__weathered_brown", mode="box")
    for sy in (-1, 1):
        mb.box((0, sy * (Lb / 2 + 0.12), bed_z + 0.28), (Wb, 0.06, 0.5), "boards__weathered_brown", mode="box")
    for yy in (-1.2, 0.95):
        mb.box((0, yy, bed_z - 0.1), (0.1, 0.12, 0.2), "timber", mode="box")
    # tongue and reach
    mb.prism((0, -1.2, Rf + 0.1), (0, -4.1, Rf + 0.35), 0.06, 6 if lod == 0 else 4, "timber", True, 0.7)
    mb.prism((0, -1.2, Rf + 0.1), (0, 0.95, Rr + 0.08), 0.045, 5 if lod == 0 else 4, "timber", True, 1.0)
    if cover:
        nb = 5 if lod == 0 else 3 if lod == 1 else 2
        bows = []
        for i in range(nb + 1):
            y = -Lb / 2 + 0.1 + i * (Lb - 0.2) / nb
            bows.append(y)
        seg = 8 if lod == 0 else 5 if lod == 1 else 4
        zb = bed_z + 0.55
        def arch(y, ht):
            return [(math.cos(math.pi * k / seg) * (Wb / 2 + 0.12), y, zb + math.sin(math.pi * k / seg) * ht) for k in range(seg + 1)]
        ht = 1.0
        for k in range(seg):
            for a, b in zip(bows[:-1], bows[1:]):
                pa, pb = arch(a, ht), arch(b, ht)
                mid = ((pa[k][0] + pa[k + 1][0]) / 2, (pa[k][2] + pa[k + 1][2]) / 2 - zb)
                nn = (mid[0], 0, mid[1])
                _sheet(mb, [pa[k], pa[k + 1], pb[k + 1], pb[k]], nn, CANVAS)
        if lod == 0:
            for y in bows:
                pts = arch(y, ht)
                for p, q in zip(pts[:-1], pts[1:]):
                    mb.prism(p, q, 0.022, 4, "timber", False, 1.0)
        # puckered ends: a short skirt of canvas over the end gates
    else:
        for i in range(3):
            mb.box(((rnd.random() - 0.5) * 0.4, -1.1 + i * 1.1, bed_z + 0.3 + 0.28), (0.8, 0.8, 0.6), "boards__weathered_brown", rotz=rnd.random() * 0.2 - 0.1, mode="box")
        if lod <= 1:
            for i in range(2):
                mb.prism((-0.25 + i * 0.5, 0.9 + (rnd.random() - 0.5) * 0.2, bed_z + 0.05), (-0.25 + i * 0.5, 0.9, bed_z + 0.75), 0.24, 8, "timber", True, 0.95)
    info = {"colliders": [{"c": (0, -0.1, 1.1), "h": (0.9, 2.1, 1.1), "rotz": 0}], "tris": mb.tris(), "extra": {"size": [1.8, 7.8, 2.2], "note": "tongue toward -Y (glTF +Z); wheels on the ground at z 0"}}
    return mb, info


# ---------------------------------------------------------------- river bluff
def build_bluff(spec, tiles, lod, seed):
    """Strip of eroded river bluff, L along X: foot at z 0 (y = 0), face rising to H at y = +depth, a flat collar behind. Seen from the river (-Y).
    A backdrop piece; origin at the middle of the foot."""
    mb = MB(f"{spec['id']}_LOD{lod}", tiles, seed)
    rnd = random.Random(spec.get("seed", 13))
    L, H, dep = spec.get("L", 14.0), spec.get("H", 7.0), spec.get("depth", 3.5)
    nx, ny = (14, 8) if lod == 0 else (7, 4) if lod == 1 else (3, 2)
    ph = [rnd.random() * 6.28 for _ in range(3)]
    verts = []
    for j in range(ny + 1):
        f = j / ny
        for i in range(nx + 1):
            x = -L / 2 + L * i / nx
            rough = math.sin(x * 0.9 + ph[0]) * 0.5 + math.sin(x * 2.1 + f * 4 + ph[1]) * 0.25
            y = dep * f * (1 - 0.15 * math.sin(f * 3.14)) + rough * 0.45 * math.sin(f * 3.14) * (1 if lod == 0 else 0.5)
            z = H * f ** 1.15 + (rnd.random() - 0.5) * 0.18 * (lod == 0)
            verts.append((x, y, z))
    row = nx + 1
    # collar behind the lip
    for i in range(nx + 1):
        verts.append((-L / 2 + L * i / nx, dep + 2.4, H))
    for j in range(ny):
        for i in range(nx):
            a = j * row + i
            mb.face([verts[a], verts[a + 1], verts[a + 1 + row], verts[a + row]], (0, -1, 0.35), EARTH, mode="box")
    top = ny * row
    for i in range(nx):
        mb.face([verts[top + i], verts[top + i + 1], verts[top + row + i + 1], verts[top + row + i]], (0, 0, 1), "grass_field", mode="box")
    # side closing walls (so the strip can stand alone)
    for sx, ii in ((-1, 0), (1, nx)):
        pts = [verts[j * row + ii] for j in range(ny + 1)] + [verts[top + row + ii]]
        pts += [(pts[0][0], dep + 2.4, 0.0)]
        mb.face(pts, (sx, 0, 0), EARTH, mode="box")
    mb.face([(-L / 2, dep + 2.4, 0.0), (L / 2, dep + 2.4, 0.0), (L / 2, dep + 2.4, H), (-L / 2, dep + 2.4, H)], (0, 1, 0), EARTH, mode="box")
    info = {"colliders": [{"c": (0, dep / 2 + 1.2, H / 2), "h": (L / 2, dep / 2 + 1.2, H / 2), "rotz": 0}], "tris": mb.tris(), "extra": {"size": [L, dep + 2.4, H], "note": "face toward -Y; the foot is z 0; collar flat behind the lip"}}
    return mb, info


BUILDERS = {"earthwork": build_earthwork, "fraise": build_fraise, "gabion": build_gabion, "fascines": build_fascines, "tent": build_tent, "fieldgun": build_fieldgun, "wagon": build_wagon, "bluff": build_bluff}
