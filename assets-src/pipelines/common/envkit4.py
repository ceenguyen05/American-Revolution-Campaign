"""envkit4.py: ART-19 generators for pack set-07-delaware (Durham boat, oar, ice floes, snow drifts). Kept apart from envkit2/3
so a change here does not make earlier assets stale. Same contract as envkit2: every builder returns (MB, info) for one LOD;
64_delaware_build.py merges BUILDERS with envkit2's. Metres, Z up; the glTF export turns that into Y up with -Y here facing +Z."""
import math
import random

from mathutils import Vector

from envgen import MB, mesh_solid


# ---------------------------------------------------------------- Durham boat
def _hull_sections(spec, t):
    """Outer section at t in [-1, 1] along the hull (-1 = bow, which faces -Y here and +Z in the glTF): half beam at the gunwale,
    gunwale height, keel height."""
    B, fb = spec["B"], spec["freeboard"]
    a = abs(t)
    b = 0.05 + (B / 2 - 0.05) * (1 - a ** spec.get("fullness", 2.3)) ** 0.8
    zg = fb + spec["sheer"] * a ** 2.6
    zk = -spec["draft"] + spec["rocker"] * a ** 3.2
    return b, zg, zk


def _outward_quad(mb, pts, ref, mat, outward=True, rot=False):
    p0, p1, p3 = Vector(pts[0]), Vector(pts[1]), Vector(pts[3])
    n = (p1 - p0).cross(p3 - p0)
    if n.length < 1e-9:
        n = (Vector(pts[2]) - p1).cross(Vector(pts[3]) - p1)
    if n.length < 1e-9:
        return
    n.normalize()
    cen = sum((Vector(p) for p in pts), Vector()) / len(pts)
    if (n.dot(cen - Vector(ref)) > 0) != outward:
        n = -n
    mb.face(pts, n, mat, rot=rot)


def build_durham(spec, tiles, lod, seed):
    """Durham boat: a pointed, flat-floored river freight boat with a rocker, flared sides, a gunwale cap, thwarts, thole pins at the
    oar positions and a steering sweep at the stern. L along Y (bow -Y here), midships at 0, waterline at z 0, beam B."""
    mb = MB(f"{spec['id']}_LOD{lod}", tiles, seed)
    L, B = spec["L"], spec["B"]
    n = (30, 16, 8)[min(lod, 2)]
    wth = spec.get("plank", 0.035)
    outer, inner = [], []
    for i in range(n + 1):
        t = -1 + 2 * i / n
        y = t * L / 2
        b, zg, zk = _hull_sections(spec, t)
        # port to starboard: gunwale, chine, keel, keel, chine, gunwale
        outer.append([(-b, y, zg), (-0.64 * b, y, zk + 0.07), (-0.24 * b, y, zk), (0.24 * b, y, zk), (0.64 * b, y, zk + 0.07), (b, y, zg)])
        bi = max(0.02, b - wth * 1.2)
        inner.append([(-bi, y, zg), (-0.64 * bi, y, zk + 0.07 + wth), (-0.24 * bi, y, zk + wth), (0.24 * bi, y, zk + wth), (0.64 * bi, y, zk + 0.07 + wth), (bi, y, zg)])
    hull_mat, in_mat, cap_mat = "boards__weathered_brown", "boards__weathered_grey", "timber"
    for i in range(n):
        yc = (outer[i][0][1] + outer[i + 1][0][1]) / 2
        for j in range(5):
            po = [outer[i][j], outer[i + 1][j], outer[i + 1][j + 1], outer[i][j + 1]]
            _outward_quad(mb, po, (0, yc, -0.1), hull_mat, True, rot=True)
            if lod <= 1 or j in (1, 2, 3):
                pi = [inner[i][j], inner[i + 1][j], inner[i + 1][j + 1], inner[i][j + 1]]
                _outward_quad(mb, pi, (0, yc, -0.1), in_mat, False, rot=True)
        for sgn, k in ((-1, 0), (1, 5)):  # gunwale cap, outer edge to inner edge
            q = [outer[i][k], outer[i + 1][k], inner[i + 1][k], inner[i][k]]
            mb.face(q, (0, 0, 1), cap_mat, mode="box")
    # end posts (stem and sternpost) in solid timber
    for sgn in (-1, 1):
        b, zg, zk = _hull_sections(spec, sgn)
        y = sgn * L / 2
        mb.prism((0, y - sgn * 0.05, zk + 0.02), (0, y, zg + 0.04), 0.055, 6 if lod <= 1 else 4, "timber", True, 1.0)
    # thole pins and thwarts
    oar_z = spec.get("oarPairs", [-1.8, -0.6, 0.6])  # engine boat space: z toward the bow = -Y here
    oarlocks, thwarts = [], []
    for oz in oar_z:
        y = -oz
        t = y / (L / 2)
        b, zg, zk = _hull_sections(spec, t)
        for sgn in (-1, 1):
            if lod <= 1:
                mb.prism((sgn * (b - 0.02), y, zg), (sgn * (b - 0.02), y, zg + 0.22), 0.025, 5, "timber", True, 0.9)
                mb.prism((sgn * (b - 0.02), y + 0.12, zg), (sgn * (b - 0.02), y + 0.12, zg + 0.22), 0.025, 5, "timber", True, 0.9)
            oarlocks.append({"p": (sgn * (b - 0.02), y + 0.06, zg + 0.16)})
    ys = [-L / 2 + 1.7 + k * (L - 3.4) / 8 for k in range(9)]
    for y in ys:
        t = y / (L / 2)
        b, zg, zk = _hull_sections(spec, t)
        zt = spec.get("thwartZ", 0.3)
        bi = b - wth * 1.2 - 0.01
        zt_eff = min(zt, zg - 0.08)
        if lod <= 1:
            mb.box((0, y, zt_eff - 0.03), (2 * bi * (0.78 + 0.22 * 0.64), 0.3, 0.05), "boards__weathered_grey", mode="box")
            for sgn in (-1, 1):  # knees under the thwart
                mb.box((sgn * (bi - 0.07), y, zt_eff - 0.16), (0.05, 0.22, 0.2), "timber", mode="box")
        else:
            mb.box((0, y, zt_eff - 0.03), (2 * bi * 0.86, 0.3, 0.05), "boards__weathered_grey", mode="box")
        thwarts.append({"p": (0, y, zt_eff)})
    if lod == 0:
        # floor ribs and two side stringers along the inside of the hull
        for y in [-L / 2 + 1.2 + k * (L - 2.4) / 30 for k in range(31)]:
            t = y / (L / 2)
            b, zg, zk = _hull_sections(spec, t)
            mb.box((0, y, zk + wth + 0.03), (2 * 0.3 * b, 0.06, 0.05), "timber", mode="box")
        for sgn in (-1, 1):
            mb.prism((sgn * 0.88, -L / 2 + 1.5, -0.1), (sgn * 0.88, L / 2 - 1.5, -0.1), 0.035, 5, "timber", True, 1.0)
    # steering sweep at the stern, angled out and down; blade at the water end
    if lod <= 2:
        y0 = L / 2 - 0.35
        mb.prism((0, y0, _hull_sections(spec, 1)[1] + 0.05), (0, y0 + 4.2, -0.15), 0.045, 6 if lod <= 1 else 4, "timber", True, 0.9)
        mb.box((0, y0 + 4.5, -0.2), (0.28, 1.0, 0.04), "boards__weathered_grey", mode="box", rotz=0.0)
    body = [{"c": (0, 0, 0.1), "h": (B / 2, L / 2, 0.4), "rotz": 0}]
    info = {"colliders": body, "tris": mb.tris(), "anchors": {"oarlocks": oarlocks, "thwarts": thwarts},
            "extra": {"size": [B, L, round(spec["freeboard"] + spec["sheer"], 2)], "freeboard": spec["freeboard"], "draft": spec["draft"], "oarPairsZ": oar_z}}
    return mb, info


def build_oar(spec, tiles, lod, seed):
    """Oar for the Durham boat: pivot (thole position) at the origin, handle toward -X, blade toward +X. Length L, loom radius r."""
    mb = MB(f"{spec['id']}_LOD{lod}", tiles, seed)
    L, inb = spec["L"], spec.get("inboard", 1.5)
    r = spec.get("r", 0.04)
    sides = (8, 5, 4)[min(lod, 2)]
    bl = spec.get("blade", 1.05)
    if lod == 0:
        # art pass 2026-12-16: hand grip, loom swelling to a leathered button at the thole, tapering neck, lens-section blade with a rounded tip
        w = spec.get("bladeW", 0.17)
        xb = L - inb - bl
        mb.prism((-inb - 0.12, 0, 0), (-inb + 0.2, 0, 0), r * 0.9, 8, "timber", True, 1.0)
        mb.prism((-inb + 0.2, 0, 0), (-0.1, 0, 0), r * 0.9, 8, "timber", False, 1.15)
        mb.prism((-0.1, 0, 0), (0.1, 0, 0), r * 1.55, 8, "timber", True, 1.0)  # leather button
        mb.prism((0.1, 0, 0), (xb, 0, 0), r * 1.1, 8, "timber", False, 0.72)
        st = [(0.0, 0.46, 0.028), (0.3, 0.8, 0.034), (0.62, 1.0, 0.03), (0.88, 0.94, 0.02), (1.0, 0.7, 0.008)]
        rings = []
        for fx, fw, th in st:
            x = xb + (L - inb - xb) * fx
            hw = w * fw / 2
            rings.append([(x, -hw, 0.0), (x, 0.0, th), (x, hw, 0.0), (x, 0.0, -th)])
        for i in range(len(rings) - 1):
            for k in range(4):
                a0, a1, b0, b1 = rings[i][k], rings[i][(k + 1) % 4], rings[i + 1][(k + 1) % 4], rings[i + 1][k]
                cy = (a0[1] + a1[1] + b0[1] + b1[1]) / 4
                cz = (a0[2] + a1[2] + b0[2] + b1[2]) / 4
                mb.face([a0, a1, b0, b1], n=(0, cy, cz), mat="boards__weathered_grey", mode="box")
        tip = (L - inb + 0.03, 0.0, 0.0)
        for k in range(4):
            a0, a1 = rings[-1][k], rings[-1][(k + 1) % 4]
            mb.face([a0, a1, tip], n=(1, (a0[1] + a1[1]) / 2, (a0[2] + a1[2]) / 2), mat="boards__weathered_grey", mode="box")
        mb.prism((xb - 0.05, 0, 0), (xb + 0.04, 0, 0), r * 0.95, 8, "timber", True, 1.0)  # whipping at the throat
        info = {"colliders": [], "tris": mb.tris(), "anchors": {"pivots": [{"p": (0, 0, 0)}]}, "extra": {"length": L, "inboard": inb}}
        return mb, info
    mb.prism((-inb, 0, 0), (L - inb - bl, 0, 0), r, sides, "timber", True, 0.82)
    # blade: a flat paddle, slightly thicker at the loom
    x0, x1 = L - inb - bl, L - inb
    w = spec.get("bladeW", 0.17)
    mb.box(((x0 + x1) / 2, 0, 0), (x1 - x0, w, 0.03), "boards__weathered_grey", mode="box")
    if lod <= 1:
        mb.prism((-inb - 0.12, 0, 0), (-inb + 0.05, 0, 0), r * 0.75, sides, "timber", True, 0.8)  # grip
    info = {"colliders": [], "tris": mb.tris(), "anchors": {"pivots": [{"p": (0, 0, 0)}]}, "extra": {"length": L, "inboard": inb}}
    return mb, info


# ---------------------------------------------------------------- ice floes and snow drifts
def build_floe(spec, tiles, lod, seed):
    """Ice floe: an irregular plate (radial noise, a few notches), flat top slightly above the water (z 0), sloped broken edges and a
    deep base. Plan size spec.size = [X, Y], thickness spec.thick; top at +rise."""
    mb = MB(f"{spec['id']}_LOD{lod}", tiles, seed)
    rnd = random.Random(spec.get("seed", 501))
    sx, sy = spec["size"][0] / 2, spec["size"][1] / 2
    seg = (22, 12, 7)[min(lod, 2)]
    rise, thick = spec.get("rise", 0.12), spec.get("thick", 0.4)
    ph = [rnd.random() * 6.283 for _ in range(4)]
    top, bot = [], []
    for i in range(seg):
        a = 2 * math.pi * i / seg
        k = 1 + 0.16 * math.sin(2 * a + ph[0]) + 0.1 * math.sin(3 * a + ph[1]) + 0.06 * math.sin(5 * a + ph[2]) + (rnd.random() - 0.5) * 0.14 * (1 if lod == 0 else 0.4)
        if rnd.random() < 0.12:
            k *= 0.8  # notch
        x, y = sx * k * math.cos(a), sy * k * math.sin(a)
        tilt = (x * 0.012 + y * 0.008) * (1 if sx > 2 else 0.5)
        top.append((x, y, rise + tilt + (rnd.random() - 0.5) * 0.03 * (lod == 0)))
        bot.append((x * 0.82, y * 0.82, -thick))
    # raised rim of broken ice on the top edge: second ring a little inside and higher
    rim = [(x * 0.9, y * 0.9, z + 0.05) for (x, y, z) in top] if lod <= 1 else top
    mat = "river_ice"
    rim_k = len(rim)
    verts = top + bot + rim + [(0, 0, rise + 0.06 if lod <= 1 else rise), (0, 0, -thick)]
    faces = []
    for i in range(seg):
        j = (i + 1) % seg
        faces.append((i, j, seg + j, seg + i))  # side
        if lod <= 1:
            faces.append((i, j, 2 * seg + j, 2 * seg + i))  # sloped shoulder to the rim
            faces.append((2 * seg + i, 2 * seg + j, 3 * seg))  # top fan
        else:
            faces.append((i, j, 3 * seg))
        faces.append((seg + i, seg + j, 3 * seg + 1))  # underside
    mesh_solid(mb, verts, faces, (0, 0, -thick / 2), mat, smooth=False, mode="box")
    if lod == 0:
        # art pass 2026-12-16: pressure-ridge rubble, a few tilted broken blocks on the top and a lip of slush ice at the waterline
        rr = random.Random(spec.get("seed", 501) + 3)
        for _ in range(int(3 + sx)):
            ang = rr.random() * 6.283
            d = rr.uniform(0.15, 0.62)
            cx, cy = sx * d * math.cos(ang), sy * d * math.sin(ang)
            s = rr.uniform(0.22, 0.5) * min(1.0, sx / 2.5)
            mb.box((cx, cy, rise + 0.03 + s * 0.18), (s * 1.25, s, s * 0.5), mat, rotz=rr.random() * 3.0, rotx=(rr.random() - 0.5) * 0.5, mode="box")
        for i in range(seg):
            if i % 2 == 0:
                x, y, _z = top[i]
                mb.box((x * 1.02, y * 1.02, rise - 0.1), (0.34, 0.2 + 0.1 * rr.random(), 0.12), mat, rotz=math.atan2(y, x), mode="box")
    info = {"colliders": [{"c": (0, 0, -0.1), "h": (sx * 0.9, sy * 0.9, (thick + rise) / 2), "rotz": 0}], "tris": mb.tris(),
            "extra": {"size": [round(sx * 2, 2), round(sy * 2, 2), round(rise + thick, 2)], "waterline": "z 0 is the water surface; the plate floats with its top about rise above it"}}
    return mb, info


def _dome(mb, cx, cy, rx, ry, h, rnd, rings, seg, noise, skew, mat):
    """One lumpy dome centred (cx, cy), radii rx, ry, apex height h; profile (1 - d^2)^0.75, a sunk skirt at the rim."""
    ph = [rnd.random() * 6.283 for _ in range(2)]
    verts = [(cx, cy + skew * ry * 0.25, h * (1 + (rnd.random() - 0.5) * noise))]
    ring_pts = []
    for r in range(1, rings + 1):
        f = r / rings
        row = []
        for i in range(seg):
            a = 2 * math.pi * i / seg
            k = 1 + noise * (math.sin(3 * a + ph[0]) + 0.6 * math.sin(5 * a + ph[1])) + (rnd.random() - 0.5) * noise * 0.8
            ux, uy = f * k * math.cos(a), f * k * math.sin(a)
            x, y = cx + rx * ux, cy + ry * uy * (1 + skew * 0.25 * math.sin(a))
            d2 = min(0.999, (f * k) ** 2)
            hh = h * (1 - d2) ** 0.75 * (1 + (rnd.random() - 0.5) * noise * 0.6)
            row.append(len(verts))
            verts.append((x, y, max(hh, 0.0) - (0.08 if r == rings else 0.0)))
        ring_pts.append(row)
    faces = [(0, ring_pts[0][i], ring_pts[0][(i + 1) % seg]) for i in range(seg)]
    for r in range(rings - 1):
        for i in range(seg):
            j = (i + 1) % seg
            faces.append((ring_pts[r][i], ring_pts[r + 1][i], ring_pts[r + 1][j], ring_pts[r][j]))
    base = len(verts)
    verts.append((cx, cy, -0.08))
    faces += [(ring_pts[-1][i], base, ring_pts[-1][(i + 1) % seg]) for i in range(seg)]
    mesh_solid(mb, verts, faces, (cx, cy, h * 0.3), mat, smooth=True, mode="box")


def build_drift(spec, tiles, lod, seed):
    """Snow drift or bank: one lumpy dome, or `lobes` overlapping domes along X for a long drift or bank. spec.size = [X, Y, H];
    skew moves the crest toward -Y (the river side of a bank)."""
    mb = MB(f"{spec['id']}_LOD{lod}", tiles, seed)
    rnd = random.Random(spec.get("seed", 601))
    sx, sy, sh = spec["size"][0] / 2, spec["size"][1] / 2, spec["size"][2]
    rings, seg = ((7, 24), (5, 14), (3, 8))[min(lod, 2)]
    lobes = spec.get("lobes", 1)
    noise = spec.get("noise", 0.07) * (1, 0.6, 0.2)[min(lod, 2)]
    mat = spec.get("mat", "snow")
    skew = spec.get("skew", 0.0)
    rx = sx if lobes == 1 else sx / lobes * 1.55
    for k in range(lobes):
        cx = 0.0 if lobes == 1 else -sx + rx * 0.65 + (2 * sx - 1.3 * rx) * k / (lobes - 1)
        _dome(mb, cx, 0.0, rx, sy * (0.8 + 0.25 * rnd.random()), sh * (0.75 + 0.3 * rnd.random()), rnd, rings, seg, noise, skew, mat)
    info = {"colliders": [], "tris": mb.tris(), "extra": {"size": [round(sx * 2, 2), round(sy * 2, 2), sh]}}
    return mb, info


BUILDERS = {"durham": build_durham, "oar": build_oar, "floe": build_floe, "drift": build_drift}
