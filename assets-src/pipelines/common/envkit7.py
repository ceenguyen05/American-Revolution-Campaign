"""envkit7.py: ART-21 generators for the shared prop kit (pack set-11-props): the field-gun limber. Kept apart from envkit2..6 so no earlier
build hash changes; 63_props_build.py merges BUILDERS with envkit3's and envkit6's (the army wagon is envkit6's). Metres, Z up; the glTF export
turns that into Y up with -Y here facing +Z. Same contract as the older kits: every builder returns (MB, info) for one LOD."""
import math

from envgen import MB
from envkit6 import IRON, _wheel

TIMBER = "timber"
BOARDS = "boards__weathered_brown"


def build_limber(spec, tiles, lod, seed):
    """Two-wheel gun limber: axletree on two 1.3 m wheels, an ammunition chest with a hinged lid and iron straps, the pintle hook at the rear (+Y)
    where the gun's trail ring hangs, and the pole to -Y (kit front +Z) with a splinter bar and two swingletrees for the team. Chest 1.0 by 0.8 by
    0.55 m on the axle; overall about 1.9 m wide and 4.0 m long with the pole. A 3 to 6 pounder's limber, design estimate."""
    mb = MB(f"{spec['id']}_LOD{lod}", tiles, seed)
    R = spec.get("wheel", 0.66)
    gx = 0.62
    for sx in (-1, 1):
        _wheel(mb, sx * (gx + 0.14), 0.0, R, R, lod)
    mb.box((0, 0, R), (gx * 2 + 0.2, 0.16, 0.16), TIMBER, mode="box")  # axletree
    for sx in (-1, 1):  # bed rails (the sides of the carriage) from the axle toward the pole and the pintle
        mb.box((sx * 0.46, -0.1, R + 0.1), (0.1, 1.5, 0.16), TIMBER, mode="box")
    mb.box((0, 0.2, R + 0.22), (1.0, 0.9, 0.12), BOARDS, mode="box", skip=("-z",))  # bed board under the chest
    # ammunition chest and lid
    cz = R + 0.28 + 0.27
    mb.box((0, 0.2, cz), (1.0, 0.8, 0.54), BOARDS, mode="box", skip=("-z", "+z"))
    mb.box((0, 0.2, cz + 0.3), (1.04, 0.84, 0.08), BOARDS, mode="box")  # lid
    if lod <= 1:
        for yy in (-0.12, 0.2, 0.52):
            mb.box((0, yy, cz + 0.05), (1.06, 0.05, 0.6), IRON, mode="box")  # straps over the lid and down the sides
        mb.box((0, -0.24, cz + 0.12), (0.12, 0.05, 0.14), IRON, mode="box")  # hasp
    # pintle hook and ring at the rear
    mb.box((0, 0.75, R + 0.13), (0.26, 0.3, 0.1), TIMBER, mode="box")
    mb.prism((0, 0.85, R + 0.08), (0, 0.85, R + 0.34), 0.035, 6 if lod == 0 else 4, IRON, True, 1.0)
    if lod == 0:
        mb.prism((-0.05, 0.9, R + 0.36), (0.05, 0.9, R + 0.36), 0.06, 8, IRON, False, 1.0)
    # pole: from the bed to a splinter bar, rising a little to the horses
    mb.prism((0, -0.5, R + 0.1), (0, -3.05, R + 0.2), 0.065, 6 if lod == 0 else 4, TIMBER, True, 0.7)
    mb.box((0, -2.8, R + 0.2), (1.5, 0.09, 0.11), TIMBER, mode="box")  # splinter bar
    if lod <= 1:
        for sx in (-1, 1):
            mb.box((sx * 0.5, -3.0, R + 0.2), (0.6, 0.07, 0.08), TIMBER, mode="box")  # swingletrees
            mb.prism((sx * 0.8, -3.0, R + 0.2), (sx * 0.8, -3.06, R + 0.2), 0.04, 5, IRON, True, 1.0)  # trace hooks
    if lod == 0:
        for sx in (-1, 1):
            mb.box((sx * (gx + 0.34), 0.0, R), (0.07, 0.16, 0.16), IRON, mode="box")  # linchpin and cap
    info = {"colliders": [{"c": (0, -0.3, 0.75), "h": (0.95, 1.3, 0.75), "rotz": 0}], "tris": mb.tris(),
            "extra": {"size": [1.9, 4.0, 1.3], "note": "pole toward -Y (glTF +Z), pintle hook at +Y; wheel radius %.2f, axle along X" % R}}
    return mb, info


SACK = "plaster__lime_white"  # the pale paint stands in for sacking (no canvas texture in the library)


def _bag(mb, c, size, lod=0):
    """One flour bag: a body box with a narrower top (a tied sack), centre c, c[2] the underside."""
    x, y, z = c
    sx, sy, sz = size
    mb.box((x, y, z + sz * 0.42), (sx, sy, sz * 0.84), SACK, mode="box")
    if lod == 0:
        mb.box((x, y, z + sz * 0.9), (sx * 0.82, sy * 0.8, sz * 0.2), SACK, mode="box")


def build_flourstack(spec, tiles, lod, seed):
    """A stack of flour bags (Bouquet's convoy carried flour in bags and covered the wounded with them, Bushy Run 1763): bags 0.72 by 0.36 by 0.2 m laid in
    courses that alternate direction and narrow upward; spec.rows is the bags across the bottom course (4 gives about 1 m of stack). Design estimate."""
    mb = MB(f"{spec['id']}_LOD{lod}", tiles, seed)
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
                _bag(mb, (pos[0], pos[1], z), (bw, bl, bh) if along_x else (bl, bw, bh), lod)
        z += bh
    half = rows * (bw + 0.02) / 2
    info = {"colliders": [{"c": (0, 0, z / 2), "h": (max(half, bl + 0.05), max(half, bl + 0.05), z / 2), "rotz": 0}], "tris": mb.tris(),
            "extra": {"size": [2 * max(half, bl + 0.05), 2 * max(half, bl + 0.05), z], "note": "origin on the ground at the stack centre"}}
    return mb, info


def build_litter(spec, tiles, lod, seed):
    """A hand litter lying on the ground for the wounded: two 2.4 m ash poles with a blanket bed slung between them, 0.7 m wide, bed 0.3 m off the
    ground, a rolled coat for a pillow. Design estimate (no source gives a pattern; Bouquet's column carried its wounded)."""
    mb = MB(f"{spec['id']}_LOD{lod}", tiles, seed)
    L, W, H = 2.4, 0.7, 0.3
    for sx in (-1, 1):
        mb.prism((sx * W / 2, -L / 2, H), (sx * W / 2, L / 2, H), 0.03, 6 if lod == 0 else 4, TIMBER, True, 1.0)
        for sy in (-1, 1):
            mb.box((sx * W / 2, sy * 0.6, H / 2), (0.05, 0.05, H), TIMBER, mode="box")  # leg
    mb.box((0, 0, H + 0.02), (W - 0.04, 1.5, 0.05), SACK, mode="box")  # the bed (a blanket)
    if lod <= 1:
        mb.box((0, -0.55, H + 0.08), (0.4, 0.3, 0.1), SACK, mode="box")  # a rolled coat for a pillow
        for yy in (-0.7, 0.7):
            mb.box((0, yy, H), (W, 0.05, 0.05), TIMBER, mode="box")  # cross-bars
    info = {"colliders": [{"c": (0, 0, 0.2), "h": (0.4, 1.3, 0.2), "rotz": 0}], "tris": mb.tris(),
            "extra": {"size": [W + 0.1, L, H + 0.12], "note": "origin on the ground at the centre, poles along Y"}}
    return mb, info


def build_flourpack(spec, tiles, lod, seed):
    """A packhorse's flour load (Bouquet's convoy had about 340 horses): a wooden pack saddle with a sack slung on each side and one lashed on top.
    Origin at the horse's back centre (kit anchor saddleSeat), 1.0 m wide, along Y for the horse, the side sacks hang to -0.5 m. Design estimate."""
    mb = MB(f"{spec['id']}_LOD{lod}", tiles, seed)
    for sx in (-1, 1):
        mb.box((sx * 0.14, 0, 0.05), (0.06, 0.8, 0.16), TIMBER, mode="box")  # saddle bar
        _bag(mb, (sx * 0.34, 0, -0.5), (0.3, 0.62, 0.6), lod)
        if lod <= 1:
            mb.box((sx * 0.2, 0, 0.0), (0.04, 0.5, 0.05), TIMBER, mode="box")  # sling strap
    mb.box((0, 0, 0.1), (0.4, 0.7, 0.06), TIMBER, mode="box")  # saddle top
    _bag(mb, (0, 0, 0.13), (0.4, 0.62, 0.34), lod)
    info = {"colliders": [], "tris": mb.tris(), "extra": {"size": [1.0, 0.8, 1.3], "note": "origin at the horse back centre; sacks hang to -0.5 m"}}
    return mb, info


BUILDERS = {"limber": build_limber, "flourstack": build_flourstack, "litter": build_litter, "flourpack": build_flourpack}
