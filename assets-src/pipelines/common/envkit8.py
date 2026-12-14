"""envkit8.py: ART-37 generator for the split field gun of the gun drill (pack set-11-props, asset pr_gun_6pdr). Kept apart from envkit2..7 so no
earlier build hash changes; 68_fieldgun_build.py is the only caller. Metres, Z up; the glTF export turns that into Y up with -Y here facing +Z.

A 6-pounder in four rigid parts, each with its origin on the point it turns about, so the engine can drive them without re-centring:
  carriage  the static body: axletree, bracket cheeks, trail, transom, spade, cap squares (origin at the ground under the axle)
  barrel    the tube with trunnions and cascabel (origin on the trunnion axis, so a pitch about X is a muzzle jump and a slide along Y is a recoil)
  wheel     one spoked wheel (origin on the hub, axle along X; the two wheels share one mesh)
Same contract as the older kits: build_* returns (parts, info) for one LOD. A 6-pounder's size is a type estimate (Royal Artillery light 6-pdr
tube about 1.6 m; bore 3.67 in); the field-gun carriage of ys_fieldgun is the pattern."""
import math

from envgen import MB
from envkit6 import IRON

TIMBER = "timber"
BRASS = "plaster__yellow_ochre"  # a cast-bronze tube: the library paint nearest to gun metal that needs no new texture


def _wheel(mb, R, lod):
    """Spoked wheel about its own origin, axle along X: 14 spokes, 20 felloes and an iron-banded nave at LOD0 (envkit6's 12 and 16 read as a polygon
    at this size); a plain disc at the far level."""
    rim_w, rim_d = 0.1, 0.07
    if lod >= 2:
        mb.prism((-rim_w / 2, 0, 0), (rim_w / 2, 0, 0), R, 8, TIMBER, True, 1.0)
        return
    nspoke, nfel = (14, 20) if lod == 0 else (8, 12)
    for k in range(nspoke):
        th = 2 * math.pi * k / nspoke
        rm = (R - rim_d + 0.08) / 2
        mb.box((0, -rm * math.sin(th), rm * math.cos(th)), (0.05, 0.06, R - rim_d - 0.06), TIMBER, rotx=th, mode="box")
    for k in range(nfel):
        th = 2 * math.pi * (k + 0.5) / nfel
        arc = 2 * math.pi * R / nfel * 1.04
        mb.box((0, -(R - rim_d / 2) * math.sin(th), (R - rim_d / 2) * math.cos(th)), (rim_w, arc, rim_d), TIMBER, rotx=th, mode="box")
    sides = 10 if lod == 0 else 6
    mb.prism((-0.12, 0, 0), (0.12, 0, 0), 0.1, sides, TIMBER, True, 1.0)  # nave
    if lod == 0:
        for xx in (-0.1, 0.1):
            mb.prism((xx - 0.015, 0, 0), (xx + 0.015, 0, 0), 0.112, sides, IRON, True, 1.0)  # nave bands


def _barrel(mb, lod):
    """The tube about the trunnion axis (origin), breech at +Y, muzzle at -Y. Length 1.62 m: breech face +0.62, muzzle face -1.00."""
    sides = (16, 10, 6)[min(lod, 2)]
    segs = [  # (y_start, y_end, r_start, r_end)
        (0.50, 0.24, 0.150, 0.142),   # breech reinforce
        (0.24, -0.10, 0.138, 0.118),  # first reinforce and chase
        (-0.10, -0.78, 0.116, 0.092),  # chase
        (-0.78, -0.96, 0.092, 0.112),  # muzzle swell
    ]
    for (y0, y1, r0, r1) in segs:
        mb.prism((0, y0, 0), (0, y1, 0), r0, sides, BRASS, False, r1 / r0)
    # base ring, cascabel neck and knob (the breech end)
    mb.prism((0, 0.62, 0), (0, 0.50, 0), 0.145, sides, BRASS, True, 1.04)
    mb.prism((0, 0.62, 0), (0, 0.69, 0), 0.052, max(6, sides // 2), BRASS, False, 0.9)
    mb.prism((0, 0.69, 0), (0, 0.80, 0), 0.07, max(6, sides // 2), BRASS, True, 0.72)
    # muzzle: lip ring and the dark mouth of the bore
    mb.prism((0, -0.96, 0), (0, -1.0, 0), 0.118, sides, BRASS, True, 1.0)
    mb.prism((0, -1.0, 0), (0, -1.004, 0), 0.047, max(6, sides // 2), IRON, True, 1.0)
    if lod <= 1:
        for (yy, rr) in ((0.24, 0.153), (-0.10, 0.133), (-0.54, 0.108)):  # reinforce rings
            mb.prism((0, yy + 0.02, 0), (0, yy - 0.02, 0), rr, sides, BRASS, True, 1.0)
        mb.prism((-0.31, 0, 0), (0.31, 0, 0), 0.052, 8 if lod == 0 else 6, BRASS, True, 1.0)  # trunnions
    else:
        mb.prism((-0.31, 0, 0), (0.31, 0, 0), 0.05, 4, BRASS, True, 1.0)
    if lod == 0:
        mb.box((0, 0.44, 0.158), (0.035, 0.05, 0.03), IRON, mode="box")  # the vent field, a dark patch on top of the breech
        for sx in (-1, 1):  # dolphins (the lifting handles) on the first reinforce
            mb.prism((sx * 0.02, -0.02, 0.15), (sx * 0.02, -0.14, 0.2), 0.022, 5, BRASS, True, 1.0)


def _carriage(mb, lod, R, zc, y_t):
    """Axletree, bracket cheeks that cradle the trunnions, a sloped trail with transom and spade, cap squares, linchpins. Muzzle -Y, trail +Y."""
    gx = 0.62
    mb.box((0, 0, R), (gx * 2 + 0.2, 0.16, 0.16), TIMBER, mode="box")  # axletree
    for sx in (-1, 1):
        # bracket cheek, stepped down from the trunnion seat into the trail
        mb.box((sx * 0.28, -0.1, R + 0.155), (0.11, 0.8, 0.43), TIMBER, mode="box")
        mb.box((sx * 0.28, 0.525, R + 0.08), (0.11, 0.45, 0.28), TIMBER, mode="box")
        # trail cheek: from the bracket to the spade, closing toward the rear, sloping to the ground
        mb.box((sx * 0.19, 1.48, 0.44), (0.11, 2.0, 0.22), TIMBER, rotz=sx * 0.1, rotx=-0.27, mode="box")
    mb.box((0, 1.3, 0.56), (0.36, 0.1, 0.1), TIMBER, mode="box")  # transom between the trail cheeks
    mb.box((0, 0.42, R + 0.08), (0.46, 0.72, 0.1), TIMBER, mode="box")  # bed under the breech
    mb.box((0, 2.42, 0.15), (0.34, 0.12, 0.3), TIMBER, mode="box")  # spade end
    if lod <= 1:
        mb.box((0, 2.5, 0.12), (0.4, 0.03, 0.24), IRON, mode="box")  # iron shoe on the spade
        mb.box((0, y_t + 0.02, R + 0.36), (0.62, 0.14, 0.05), IRON, mode="box")  # strap over both cheeks behind the trunnions
        for sx in (-1, 1):
            mb.box((sx * 0.28, y_t, zc + 0.065), (0.15, 0.2, 0.04), IRON, mode="box")  # cap square over each trunnion
            mb.box((sx * 0.28, 1.0, R + 0.2), (0.13, 0.04, 0.4), IRON, mode="box")  # bolt strap on the cheek
    if lod == 0:
        mb.box((0, 0.5, zc - 0.115), (0.18, 0.3, 0.06), TIMBER, rotx=0.12, mode="box")  # quoin under the breech
        for sx in (-1, 1):
            mb.box((sx * (gx + 0.3), 0.0, R), (0.07, 0.16, 0.16), IRON, mode="box")  # linchpin and cap
            mb.box((sx * 0.19, 2.38, 0.2), (0.07, 0.16, 0.2), IRON, mode="box")  # trail handspike eye
        mb.prism((-0.12, 2.5, 0.22), (0.12, 2.5, 0.22), 0.03, 6, IRON, True, 1.0)  # lunette ring at the spade


def build_fieldgun_split(spec, tiles, lod, seed):
    """Returns ({'carriage': (mb, origin), 'barrel': (mb, origin), 'wheel': (mb, origin)}, info). Origins are the points the parts turn about,
    in the gun frame (Blender, Z up, origin on the ground under the axle midpoint). Vertices of each part are relative to its origin."""
    R = spec.get("wheel", 0.66)
    y_t = 0.05
    zc = R + 0.3
    name = spec["id"]
    car = MB(f"{name}_LOD{lod}", tiles, seed)
    _carriage(car, lod, R, zc, y_t)
    bar = MB(f"{name}_LOD{lod}_barrel", tiles, seed + 1)
    _barrel(bar, lod)
    whl = MB(f"{name}_LOD{lod}_wheel", tiles, seed + 2)
    _wheel(whl, R, lod)
    gx = 0.62
    parts = {
        "carriage": (car, (0.0, 0.0, 0.0)),
        "barrel": (bar, (0.0, y_t, zc)),
        "wheel": (whl, (gx + 0.14, 0.0, R)),  # the +X wheel; the -X wheel is the same mesh at the mirrored origin
    }
    info = {
        "colliders": [{"c": (0, 0.6, 0.55), "h": (0.8, 1.9, 0.55), "rotz": 0}],
        "tris": car.tris() + bar.tris() + 2 * whl.tris(),
        "pivots": [
            {"p": (0.0, y_t, zc), "n": (0, -1, 0)},       # barrel: trunnion axis midpoint, bore toward -Y (glTF +Z)
            {"p": (-(gx + 0.14), 0.0, R), "n": (-1, 0, 0)},  # wheel on -X
            {"p": (gx + 0.14, 0.0, R), "n": (1, 0, 0)},      # wheel on +X
        ],
        "muzzles": [{"p": (0.0, y_t - 1.0, zc), "n": (0, -1, 0)}],
        "vents": [{"p": (0.0, y_t + 0.44, zc + 0.158), "n": (0, 0, 1)}],
        "extra": {"size": [1.74, 3.4, 1.3], "wheelRadius": R, "tubeLengthM": 1.62, "recoilAxis": "gun -Y is the muzzle (glTF +Z); the barrel slides along its own Y",
                  "note": "carriage static, barrel turns about X at its origin (trunnions), the two wheels turn about X at their origins; the LOD node is the carriage, the other three are its children"},
    }
    return parts, info
