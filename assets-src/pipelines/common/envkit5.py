"""envkit5.py: ART-21 generators for pack set-06-new-york (burned-out house and church shells, standing chimney stacks, burnt foundations,
canvas huts, the empty plinth, iron railing, a dismounted gun). Kept apart from envkit2/3/4 so no earlier build hash changes;
65_newyork_build.py merges BUILDERS with envkit4's and envkit2's. Metres, Z up; the glTF export turns that into Y up with -Y here facing +Z.
Every builder returns (MB, info) for one LOD like the older kits."""
import math
import random

from envgen import MB, rock
from mathutils import Vector

CHAR = "boards__black"   # charred timber and dark iron (the paint is a dark multiplier on the boards texture)
IRON = "plaster__black"  # smooth dark iron


# ---------------------------------------------------------------- broken wall runs
def _wall_run(mb, rnd, p0, p1, H, t, mat, lod, openings=(), rise=0.0, stepped=False, jag=0.4, z0=0.0, cw=None):
    """A wall from p0 to p1 (x, y) as a row of columns whose tops follow one continuous broken skyline (each column is a wedge, so the crest
    reads as torn masonry, not stair-steps). openings are (u0, u1, sill, lintel) in metres along the run: a column inside one keeps only its
    stub below the sill and what stands above the lintel. rise makes a gable (peak mid-run), stepped turns the gable into stair-steps
    (a stepped gable end, flat-topped columns)."""
    ax, ay = p1[0] - p0[0], p1[1] - p0[1]
    length = math.hypot(ax, ay)
    dx, dy = ax / length, ay / length
    nx, ny = dy, -dx
    cw = cw or (0.7, 1.4, 2.8)[min(lod, 2)]
    n = max(1, round(length / cw))
    w = length / n

    def top_at(u):
        base = H
        if rise:
            f = 1 - abs(2 * u / length - 1)
            if stepped:
                f = math.floor(f * 5 + 1e-6) / 5
            base = H + rise * f
        return base

    hb = []
    for i in range(n + 1):
        u = i * w
        base = top_at(u if not stepped else min(max(u, 1e-3), length - 1e-3))
        k = jag * (0.5 if (rise and lod > 0) else 1.0)
        hb.append(max(0.45, base * (1 - k * rnd.random() ** 2.2)))
    P = lambda u, s_, z: (p0[0] + dx * u + nx * s_ * t / 2, p0[1] + dy * u + ny * s_ * t / 2, z0 + z)
    for i in range(n):
        u0, u1 = i * w, (i + 1) * w
        uc = (u0 + u1) / 2
        hl, hr = hb[i], hb[i + 1]
        if stepped:
            hl = hr = top_at(uc)
        pieces = [(0.0, True)]
        for (a, b, sill, lintel) in openings:
            if a - 0.01 <= uc <= b + 0.01 and (b - a) > 0.1:
                pieces = [(0.0, False, sill)] + ([(lintel, True)] if min(hl, hr) > lintel + 0.25 else [])
                break
        for pc in pieces:
            za = pc[0]
            if pc[1]:
                zl, zr = hl, hr
            else:
                zl = zr = min(min(hl, hr), pc[2])
            if min(zl, zr) - za < 0.1:
                continue
            q = lambda s_: [P(u0, s_, za), P(u1, s_, za), P(u1, s_, zr), P(u0, s_, zl)]
            mb.face(q(1), (nx, ny, 0), mat, mode="box")
            mb.face(list(reversed(q(-1))), (-nx, -ny, 0), mat, mode="box")
            mb.face([P(u0, 1, zl), P(u1, 1, zr), P(u1, -1, zr), P(u0, -1, zl)], (0, 0, 1), mat, mode="box")
            for (uu, sg) in ((u0, -1), (u1, 1)):
                zz = zl if sg < 0 else zr
                mb.face([P(uu, -1, za), P(uu, 1, za), P(uu, 1, zz), P(uu, -1, zz)], (dx * sg, dy * sg, 0), mat, mode="box")


def _auto_openings(length, bay, rows, skip=()):
    out = []
    for j in range(int(length / bay)):
        uc = bay * (j + 0.5)
        if any(abs(uc - s) < 1.2 for s in skip):
            continue
        for (sill, lintel) in rows:
            out.append((uc - 0.5, uc + 0.5, sill, lintel))
    return out


def _rubble(mb, rnd, area, n, lod, mat="brick", size=(0.3, 0.7)):
    (x0, y0, x1, y1) = area
    for _ in range(n if lod == 0 else max(0, n // 3) if lod == 1 else 0):
        s = size[0] + rnd.random() * (size[1] - size[0])
        rock(mb, (x0 + rnd.random() * (x1 - x0), y0 + rnd.random() * (y1 - y0), s * 0.15), (s * 1.3, s, s * 0.7), rnd.random() * 3.14, rnd, seg=5, rings=3, mat=mat, flat_bottom=0.4, tilt=0.2)


def _beam(mb, rnd, base, top, w=0.18):
    """A charred timber from base (x, y, z) to top (x, y, z): a box on a lean."""
    b, t = Vector(base), Vector(top)
    d = t - b
    L = d.length
    # lean in the XY direction of the span about Z, tilt about X (box long axis is Z)
    rotz = math.atan2(d.y, d.x) - math.pi / 2 if (abs(d.x) > 1e-6 or abs(d.y) > 1e-6) else 0
    horiz = math.hypot(d.x, d.y)
    rotx = -math.atan2(horiz, d.z)
    mid = (b + t) / 2
    mb.box((mid.x, mid.y, mid.z), (w, w * 0.9, L), CHAR, rotz=rotz, rotx=rotx, mode="box")


def build_ruin(spec, tiles, lod, seed):
    """Burned-out house or church shell: four broken walls with window and door gaps, floor-joist stubs, a standing chimney, charred beams,
    rubble. spec: W, D, H (wall height), t, wall (material), gableAxis ('x': gables on the left and right walls, 'y': front and back),
    rise, stepped, door (u along the front), bay, rows [(sill, lintel)...], chimney {wall, w, d, top}, tower {w, h}, beams, rubble."""
    mb = MB(f"{spec['id']}_LOD{lod}", tiles, seed)
    rnd = random.Random(spec.get("seed", 5))
    W, D, H = spec["W"], spec["D"], spec["H"]
    t, mat = spec.get("t", 0.5), spec.get("wall", "brick")
    rise, stepped = spec.get("rise", 0.0), spec.get("stepped", False)
    gx = spec.get("gableAxis", "x")
    bay = spec.get("bay", 2.8)
    rows = spec.get("rows", [(0.9, 2.1)] + ([(3.5, 4.7)] if H >= 6.5 else []) + ([(6.1, 7.3)] if H >= 9 else []))
    jag = spec.get("jag", 0.4)
    door_u = spec.get("door", W / 2)
    walls = {
        "front": ((-W / 2, -D / 2), (W / 2, -D / 2), gx == "y", W),
        "back": ((W / 2, D / 2), (-W / 2, D / 2), gx == "y", W),
        "left": ((-W / 2, D / 2), (-W / 2, -D / 2), gx == "x", D),
        "right": ((W / 2, -D / 2), (W / 2, D / 2), gx == "x", D),
    }
    for name, (p0, p1, gable, ln) in walls.items():
        ops = _auto_openings(ln, bay if name in ("front", "back") else bay * 1.2, rows, skip=[door_u] if name == "front" else [])
        if name == "front":
            ops.append((door_u - 0.7, door_u + 0.7, 0.0, 2.35))
        _wall_run(mb, rnd, p0, p1, H, t, mat, lod, ops, rise=rise if gable else 0.0, stepped=stepped and gable, jag=jag * (0.4 if gable else 1.0))
    tw = spec.get("tower")
    if tw:
        w_, h_ = tw["w"], tw["h"]
        cy = -D / 2 - w_ / 2 + t / 2
        sq = [((-w_ / 2, cy - w_ / 2), (w_ / 2, cy - w_ / 2)), ((w_ / 2, cy + w_ / 2), (-w_ / 2, cy + w_ / 2)), ((-w_ / 2, cy + w_ / 2), (-w_ / 2, cy - w_ / 2)), ((w_ / 2, cy - w_ / 2), (w_ / 2, cy + w_ / 2))]
        for a, b in sq:
            _wall_run(mb, rnd, a, b, h_, t * 1.3, mat, lod, [], jag=0.35)
    ch = spec.get("chimney")
    if ch:
        cwid, cd, top = ch.get("w", 1.9), ch.get("d", 1.1), ch.get("top", 1.3)
        side = ch.get("wall", "right")
        hh = H + rise + top
        cx = {"right": W / 2 - t / 2 - cd / 2 - 0.02, "left": -W / 2 + t / 2 + cd / 2 + 0.02}.get(side, 0.0)
        cy = ch.get("y", 0.0)
        mb.box((cx, cy, hh / 2), (cd, cwid, hh), "brick", mode="box", skip=("-z",))
        if lod <= 1:
            mb.box((cx, cy, hh - 0.2), (cd + 0.18, cwid + 0.18, 0.22), "brick", mode="box")
            mb.box((cx, cy, 0.12), (cd + 0.5, cwid + 0.5, 0.24), "stone", mode="box", skip=("-z",))
    if lod == 0:
        if H >= 5:
            for name in ("front", "back"):
                p0, p1, _, ln = walls[name]
                sgn = 1 if name == "front" else -1
                for k in range(int(ln / 1.0)):
                    if rnd.random() < 0.5:
                        u = 0.5 + k * 1.0 + (rnd.random() - 0.5) * 0.2
                        x = (-W / 2 + u) if name == "front" else (W / 2 - u)
                        y = -D / 2 + 0.55 if name == "front" else D / 2 - 0.55
                        mb.box((x, y, 3.25), (0.16, 0.9, 0.26), CHAR, mode="box")
        nb = spec.get("beams", 4)
        for _ in range(nb):
            x = (rnd.random() - 0.5) * (W - 3)
            by = D / 2 - 0.7
            _beam(mb, rnd, (x, by - 2.2 - rnd.random() * 1.5, 0.15), (x + (rnd.random() - 0.5) * 0.6, by, 2.6 + rnd.random() * 0.8))
        for _ in range(3):
            mb.box(((rnd.random() - 0.5) * (W - 3), (rnd.random() - 0.5) * (D - 3), 0.12), (0.2, 1.4 + rnd.random() * 1.6, 0.22), CHAR, rotz=rnd.random() * 3.14, mode="box")
    _rubble(mb, rnd, (-W / 2 + 1.0, -D / 2 + 1.0, W / 2 - 1.0, D / 2 - 1.0), spec.get("rubble", 14), lod)
    # collider boxes per wall (half-height; the engine treats a ruin as a low obstacle with gaps handled by the walk zone)
    hz = H * 0.5
    cols = [
        {"c": (0, -D / 2, hz), "h": (W / 2, t / 2, hz), "rotz": 0},
        {"c": (0, D / 2, hz), "h": (W / 2, t / 2, hz), "rotz": 0},
        {"c": (-W / 2, 0, hz), "h": (t / 2, D / 2, hz), "rotz": 0},
        {"c": (W / 2, 0, hz), "h": (t / 2, D / 2, hz), "rotz": 0},
    ]
    info = {"colliders": cols, "tris": mb.tris(), "extra": {"footprint": [W, D], "wallHeight": H, "note": "ruin: broken tops, window and door gaps are real openings; colliders are whole-wall boxes (the door gap is not cut out)"},
            "anchors": {"doors": [{"p": (door_u - W / 2, -D / 2, 1.1), "n": (0, -1, 0), "w": 1.4, "h": 2.35}]}}
    return mb, info


# ---------------------------------------------------------------- standing chimney stack
def build_chimney(spec, tiles, lod, seed):
    """A lone brick chimney stack with its open fireplace (burned house, camp). Origin at the centre of the footing, opening toward -Y."""
    mb = MB(f"{spec['id']}_LOD{lod}", tiles, seed)
    rnd = random.Random(spec.get("seed", 9))
    W, D, H = spec.get("W", 2.0), spec.get("D", 1.3), spec.get("H", 5.2)
    ow, oh = spec.get("open", 1.15), spec.get("openH", 1.0)
    cheek = (W - ow) / 2
    mb.box((0, 0, 0.1), (W + 0.4, D + 0.4, 0.2), "stone", mode="box", skip=("-z",))
    mb.box((0, D / 2 - 0.2, H / 2 + 0.2), (W, 0.4, H), "brick", mode="box", skip=("-z",))
    hl, hr = H * (0.7 + 0.2 * rnd.random()), H
    mb.box((-(W / 2 - cheek / 2), -0.1, hl / 2 + 0.2), (cheek, D - 0.2, hl), "brick", mode="box", skip=("-z",))
    mb.box(((W / 2 - cheek / 2), -0.1, hr / 2 + 0.2), (cheek, D - 0.2, hr), "brick", mode="box", skip=("-z",))
    mb.box((0, -0.1, oh + (H * 0.8 - oh) / 2 + 0.2), (ow, D - 0.2, H * 0.8 - oh), "brick", mode="box")
    mb.box((0, -0.05, 0.22), (ow, D - 0.3, 0.05), "stone", mode="box")  # hearth stone
    if lod <= 1:
        mb.box((0, -D / 2 - 0.02, oh + 0.2), (ow + 0.3, 0.1, 0.12), "stone", mode="box")  # lintel
        mb.box(((W / 2 - cheek / 2), 0, H + 0.26), (cheek + 0.2, D + 0.1, 0.12), "brick", mode="box")
    _rubble(mb, rnd, (-W, -D - 1.6, W, -D / 2), 8, lod)
    info = {"colliders": [{"c": (0, 0, H / 2), "h": (W / 2, D / 2, H / 2), "rotz": 0}], "tris": mb.tris(), "extra": {"height": H}}
    return mb, info


# ---------------------------------------------------------------- burnt foundation
def build_foundation(spec, tiles, lod, seed):
    """Low broken foundation ring around an ash floor with a hearth stone and a few bricks: the lot of a burned house, flush with the ground."""
    mb = MB(f"{spec['id']}_LOD{lod}", tiles, seed)
    rnd = random.Random(spec.get("seed", 21))
    W, D = spec.get("W", 6.0), spec.get("D", 5.0)
    ring = [((-W / 2, -D / 2), (W / 2, -D / 2)), ((W / 2, -D / 2), (W / 2, D / 2)), ((W / 2, D / 2), (-W / 2, D / 2)), ((-W / 2, D / 2), (-W / 2, -D / 2))]
    for a, b in ring:
        _wall_run(mb, rnd, a, b, 0.55, 0.55, "stone", lod, [], jag=0.7, cw=(0.6, 1.2, 2.4)[min(lod, 2)])
    mb.box((0, 0, 0.03), (W - 0.5, D - 0.5, 0.06), IRON, mode="box", skip=("-z",))
    if lod <= 1:
        mb.box((W / 2 - 1.2, 0, 0.12), (1.5, 1.1, 0.24), "stone", mode="box")  # hearth
    _rubble(mb, rnd, (-W / 2 + 0.6, -D / 2 + 0.6, W / 2 - 0.6, D / 2 - 0.6), 10, lod, size=(0.25, 0.5))
    if lod == 0:
        for _ in range(3):
            mb.box(((rnd.random() - 0.5) * (W - 1.5), (rnd.random() - 0.5) * (D - 1.5), 0.1), (0.18, 1.0 + rnd.random() * 1.4, 0.2), CHAR, rotz=rnd.random() * 3.14, mode="box")
    info = {"colliders": [], "tris": mb.tris(), "extra": {"footprint": [W, D], "note": "flush with the ground; no collider (walkable)"}}
    return mb, info


# ---------------------------------------------------------------- canvas hut
def build_hut(spec, tiles, lod, seed):
    """Refugee hut: canvas stretched from a ruined brick wall stub to the ground (a ridge tent when spec.lean is false). Wall stub at -X,
    open end at +X, ridge along X. Canvas is the plaster material with a pale paint (no canvas texture in the library)."""
    mb = MB(f"{spec['id']}_LOD{lod}", tiles, seed)
    rnd = random.Random(spec.get("seed", 31))
    Lh, Wh, Hh = spec.get("L", 3.4), spec.get("W", 3.2), spec.get("H", 2.1)
    canvas = spec.get("canvas", "plaster__yellow_ochre")
    lean = spec.get("lean", False)
    x0, x1 = -Lh / 2 + 0.2, Lh / 2
    th = 0.025
    wall_h = 2.5
    _wall_run(mb, rnd, (-Lh / 2 - 0.1, Wh / 2 + 0.6), (-Lh / 2 - 0.1, -Wh / 2 - 0.6), wall_h, 0.5, "brick", lod, [], jag=0.45, cw=(0.8, 1.6, 3.2)[min(lod, 2)])
    if lean:
        mb.slab(-Wh / 2 - 0.3, 0.05, Wh / 2 - 0.2, wall_h * 0.82, x0, x1, th, 0, 0.0, canvas, mat_edge=canvas)  # one pitch from the ground up to the wall
        mb.face([(x0, -Wh / 2 - 0.3, 0.05), (x0, Wh / 2 - 0.2, 0.05), (x0, Wh / 2 - 0.2, wall_h * 0.82)], (-1, 0, 0), canvas)
        mb.face([(x1, -Wh / 2 - 0.3, 0.05), (x1, Wh / 2 - 0.2, wall_h * 0.82), (x1, Wh / 2 - 0.2, 0.05)], (1, 0, 0), canvas)
        poles = [(x1 - 0.1, -Wh / 2 - 0.3, 0.05, x1 - 0.1, -Wh / 2 - 0.3, 0.9)]
        if lod == 0:
            for sy in (-1, 1):
                mb.prism((x1 - 0.15, sy * (Wh / 2 - 0.3), 0.0), (x1 - 0.15, sy * (Wh / 2 - 0.3), wall_h * 0.78), 0.04, 5, "timber", True, 0.9)
    else:
        mb.slab(-Wh / 2, 0.05, 0.0, Hh, x0, x1, th, 0, 0, canvas, mat_edge=canvas)
        mb.slab(0.0, Hh, Wh / 2, 0.05, x0, x1, th, 0, 0, canvas, mat_edge=canvas)
        mb.face([(x0, -Wh / 2, 0.05), (x0, 0, Hh), (x0, Wh / 2, 0.05)], (-1, 0, 0), canvas)
        if lod <= 1:
            mb.face([(x1, -Wh / 2, 0.05), (x1, 0, Hh), (x1, Wh / 2, 0.05)], (1, 0, 0), canvas)
        if lod == 0:
            mb.prism((x0, 0, Hh - 0.02), (x1 + 0.3, 0, Hh - 0.02), 0.045, 6, "timber", True, 1.0)
            for sy in (-1, 1):
                mb.prism((x1 - 0.1, sy * Wh / 2, 0.0), (x1 - 0.1, sy * Wh / 2 + sy * 0.2, 0.0), 0.02, 4, "timber", True, 1.0)
    if lod == 0:
        # art pass 2026-12-15: tie-down lines and pegs along the free canvas edges, stones holding the hem
        edge = (-Wh / 2 - 0.3) if lean else (-Wh / 2)
        for sy, yy, zz in ((-1, edge, 0.06), (1, (Wh / 2 - 0.2) if lean else Wh / 2, 0.9 if lean else 0.06)):
            for xx in (x0 + 0.5, (x0 + x1) / 2, x1 - 0.2):
                peg = (xx, yy + sy * 0.9, 0.0)
                mb.prism((xx, yy, zz), peg, 0.013, 3, "timber", False, 1.0)
                mb.prism(peg, (peg[0], peg[1], 0.28), 0.025, 4, "timber", True, 0.5)
    if lod == 0:
        for _ in range(3):
            mb.box((rnd.random() * (Lh - 1) - Lh / 2 + 0.6, (rnd.random() - 0.5) * (Wh - 1), 0.12), (0.5 + rnd.random() * 0.4, 0.34, 0.24), "boards__weathered_brown", rotz=rnd.random() * 3.14, mode="box")  # crates and bedding
    info = {"colliders": [{"c": (-Lh / 2 - 0.1, 0, wall_h / 2), "h": (0.25, Wh / 2 + 0.6, wall_h / 2), "rotz": 0}], "tris": mb.tris(), "extra": {"size": [Lh, Wh, Hh], "note": "open at +X; the wall stub is the only collider"}}
    return mb, info


# ---------------------------------------------------------------- plinth (empty pedestal)
def build_plinth(spec, tiles, lod, seed):
    """Square pedestal of grey stone with base, die and cornice, empty on top but for the stumps of the iron fixings (Bowling Green)."""
    mb = MB(f"{spec['id']}_LOD{lod}", tiles, seed)
    rnd = random.Random(spec.get("seed", 41))
    s = spec.get("size", 2.6)
    H = spec.get("H", 3.6)
    mb.box((0, 0, 0.3), (s, s, 0.6), "stone", mode="box", skip=("-z",))
    if lod >= 2:
        mb.box((0, 0, 0.6 + (H - 0.9) / 2), (s * 0.66, s * 0.66, H - 0.9), "stone", mode="box", skip=("-z",))
        mb.box((0, 0, H - 0.15), (s * 0.9, s * 0.9, 0.3), "stone", mode="box", skip=("-z",))
        return mb, {"colliders": [{"c": (0, 0, H / 2), "h": (s / 2, s / 2, H / 2), "rotz": 0}], "tris": mb.tris(), "extra": {"height": H}}
    mb.box((0, 0, 0.7), (s * 0.82, s * 0.82, 0.2), "stone", mode="box")
    mb.box((0, 0, 0.8 + (H - 1.45) / 2 + 0.1), (s * 0.66, s * 0.66, H - 1.45), "stone", mode="box")
    mb.box((0, 0, H - 0.55), (s * 0.76, s * 0.76, 0.2), "stone", mode="box")
    mb.box((0, 0, H - 0.3), (s * 0.9, s * 0.9, 0.3), "stone", mode="box")
    if lod <= 1:
        mb.box((0, 0, H - 0.1 + 0.07), (s * 0.7, s * 0.7, 0.14), "stone", mode="box")
        for sx in (-1, 1):
            for sy in (-1, 1):
                mb.prism((sx * s * 0.22, sy * s * 0.22, H), (sx * s * 0.22, sy * s * 0.22, H + 0.28 + 0.1 * rnd.random()), 0.04, 6, IRON, True, 0.8)
    info = {"colliders": [{"c": (0, 0, H / 2), "h": (s / 2, s / 2, H / 2), "rotz": 0}], "tris": mb.tris(), "extra": {"height": H}}
    return mb, info


# ---------------------------------------------------------------- iron railing (Bowling Green)
def build_ironrail(spec, tiles, lod, seed):
    """3 m panel of iron railing on a low stone kerb, a stone post at each end (the post at x = 0 only, so panels tile along +X)."""
    mb = MB(f"{spec['id']}_LOD{lod}", tiles, seed)
    L, H = spec.get("L", 3.0), spec.get("H", 1.25)
    mb.box((L / 2, 0, 0.11), (L, 0.34, 0.22), "stone", mode="box", skip=("-z",))
    mb.box((0, 0, 0.5 + 0.11), (0.34, 0.34, H - 0.1), "stone", mode="box", skip=("-z",))
    if lod <= 1:
        mb.prism((0, 0, 1.18), (0, 0, 1.18 + 0.24), 0.2, 8, "stone", True, 0.7)
    step = 0.16 if lod == 0 else 0.34 if lod == 1 else 0.8
    n = int((L - 0.4) / step)
    sides = 4 if lod == 0 else 4
    for i in range(1, n + 1):
        x = 0.2 + i * step
        mb.prism((x, 0, 0.2), (x, 0, H - 0.05), 0.014, sides, IRON, False, 1.0)
        if lod == 0:
            mb.prism((x, 0, H - 0.05), (x, 0, H + 0.1), 0.026, 4, IRON, True, 0.05)
    for z in (0.42, H - 0.15):
        mb.box((L / 2, 0, z), (L, 0.045, 0.045), IRON, mode="box")
    info = {"colliders": [{"c": (L / 2, 0, H / 2), "h": (L / 2, 0.17, H / 2), "rotz": 0}], "tris": mb.tris(), "extra": {"length": L, "height": H}}
    return mb, info


# ---------------------------------------------------------------- dismounted gun
def build_gun(spec, tiles, lod, seed):
    """Iron gun barrel lying on two timber blocks (taken off its carriage), muzzle toward +X, with trunnions and cascabel. A field piece, about 2.6 m."""
    mb = MB(f"{spec['id']}_LOD{lod}", tiles, seed)
    L, R = spec.get("L", 2.6), spec.get("r", 0.2)
    sides = (12, 8, 6)[min(lod, 2)]
    zc = 0.3 + R
    mb.box((-L * 0.2, 0, 0.15), (0.5, 0.8, 0.3), "timber", mode="box", skip=("-z",))
    mb.box((L * 0.22, 0, 0.15), (0.5, 0.8, 0.3), "timber", mode="box", skip=("-z",))
    mb.prism((-L / 2, 0, zc), (L / 2, 0, zc), R, sides, IRON, True, 0.6)
    mb.prism((-L / 2 - 0.22, 0, zc), (-L / 2, 0, zc), R * 0.45, max(5, sides - 4), IRON, True, 0.75)
    if lod <= 1:
        for fx, rr in ((-L / 2 + 0.5, R * 1.18), (-L / 2 + 0.62, R * 1.12), (L / 2 - 0.06, 0.145)):
            mb.prism((fx - 0.05, 0, zc), (fx + 0.05, 0, zc), rr, sides, IRON, True, 1.0)
        mb.prism((-0.1, -0.5, zc), (-0.1, 0.5, zc), 0.06, 6, IRON, True, 1.0)  # trunnions
    info = {"colliders": [{"c": (0, 0, zc), "h": (L / 2 + 0.1, 0.4, zc), "rotz": 0}], "tris": mb.tris(), "extra": {"length": L, "calibreNote": "a 4 to 6 pounder, design estimate"}}
    return mb, info


BUILDERS = {"ruin": build_ruin, "chimney": build_chimney, "foundation": build_foundation, "hut": build_hut, "plinth": build_plinth, "ironrail": build_ironrail, "gun": build_gun}
