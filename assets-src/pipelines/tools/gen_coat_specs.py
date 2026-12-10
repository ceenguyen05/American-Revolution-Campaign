"""gen_coat_specs.py: writes the ART-07 garment specs for the British regimental coat from a few numbers.

  python assets-src/pipelines/tools/gen_coat_specs.py            # writes specs/garments/coat_*.json

The pieces are long lists of grid-aligned points (a row per grid row), which are tedious to keep consistent by
hand: the generator keeps the row indices of the armhole, waist and lapel in one place and writes them into the
seams and regions. Re-running it with the same numbers gives byte-identical files (idempotent).

Measurements follow docs/research/uniforms-and-clothing.md section 3 (R-08): knee-length skirts on the battalion
coat (about 20 to 24 inches from the waist), a short coat for the light company ("cut down"), lapels 3 inches
(7.6 cm) wide from the collar to the waist, small round cuff (3 inches) without slit, coat 'fitted, not baggy or
tight', skirts closed at the back with an overlapped vent, fronts cut away below the waist.
"""

import json
import math
import os

HERE = os.path.dirname(os.path.abspath(__file__))
SPECS = os.path.join(os.path.dirname(HERE), "specs", "garments")

R2 = lambda x: round(float(x), 3)  # noqa: E731


def rows_for(v0, body_h=55.7, under=37.9, arm_rows=12, skirt_step=2.0):
    """Row heights (pattern cm, hem = 0): skirt rows, the body up to the underarm, the armhole rows to the top."""
    n_sk = max(int(round(v0 / skirt_step)), 1) if v0 > 0.5 else 0
    v = [v0 * k / n_sk for k in range(n_sk)] if n_sk else []
    n_lo = 19
    v += [v0 + under * k / n_lo for k in range(n_lo)]
    v += [v0 + under + (body_h - under) * k / arm_rows for k in range(arm_rows + 1)]
    return v, n_sk, n_lo, arm_rows


def coat(gid, name, v0, hem_edge_u, flare, comment, fabric="wool_broadcloth"):
    W = 30.0           # pattern cm from the centre line (front) or the centre back (back) to the side seam
    NS = 16            # columns per body piece
    EDGE = 5.0         # front edge u at the chest (the lapel covers it)
    v, n_sk, n_lo, arm_rows = rows_for(v0)
    nt = len(v) - 1
    ju = n_sk + n_lo                 # underarm row
    jw = n_sk + 10                   # waist row (about 20 cm above the skirt line, waist z 1.096)
    top = v[-1]

    def edge_u(vv):
        """Front edge u (cm from the centre line): straight above the waist, curving away below it."""
        vw = v[jw]
        if vv >= vw:
            return EDGE
        d = (vw - vv) / max(vw, 1e-6)
        return EDGE + (hem_edge_u - EDGE) * d ** 1.5

    def side_list(f):
        return {"pts": [[R2(f(x)[0]), R2(f(x)[1])] for x in v], "n": [1] * nt}

    straight = lambda u: (lambda vv: (u, vv))  # noqa: E731
    cf_edge = lambda vv: (edge_u(vv), vv)      # noqa: E731
    cf_edge_r = lambda vv: (W - edge_u(vv), vv)  # noqa: E731
    # Station map (pattern v -> height): v0 is the skirt line, hipZ - 0.05 (just above the crotch: at the crotch
    # height the rays from the torso axis hit the cleft and the row collapses to x = 0). Rows below it are the
    # skirt (place.skirt). The upper stations are the shirt's (underarm, shoulder).
    st = [[R2(v0), ["hipZ", -0.05]], [R2(v0 + 43.7), ["shoulderZ", -0.07]], [R2(v0 + 55.7), ["shoulderZ", 0.05]]]

    def place_common(u, capkeys):
        place = {"axis": "torso", "u": u, "station": st,
                 "cap": {"fromV": R2(v0 + 43.7), "toV": R2(top), "top": capkeys}}
        place["skirt"] = {"fromV": R2(v0), "flare": flare, "drop": 0.93}
        return place

    with_skirt = lambda place: place  # noqa: E731

    shoulder_L = "shoulder_L>tip_L:0.5"
    shoulder_R = "shoulder_R>tip_R:0.5"
    pieces = {}
    pieces["front_L"] = {
        "sides": {
            "bottom": [[R2(edge_u(0)), 0], [W, 0]],
            "right": side_list(straight(W)),
            "top": [[EDGE, R2(top)], [W, R2(top)]],
            "left": side_list(cf_edge),
        },
        "grid": [NS, nt],
        "place": place_common([[0, 0], [W, 92]], [[0, "throat"], [9, "neck_L"], [16, "ridge_L"], [W, shoulder_L]]),
    }
    pieces["front_R"] = {
        "sides": {
            "bottom": [[0, 0], [R2(W - edge_u(0)), 0]],
            "right": side_list(cf_edge_r),
            "top": [[0, R2(top)], [R2(W - EDGE), R2(top)]],
            "left": side_list(straight(0)),
        },
        "grid": [NS, nt],
        "place": place_common([[0, -92], [W, 0]], [[0, shoulder_R], [14, "ridge_R"], [21, "neck_R"], [W, "throat"]]),
    }
    pieces["back_L"] = {
        "sides": {"bottom": [[0, 0], [W, 0]], "right": side_list(straight(W)), "top": [[0, R2(top)], [W, R2(top)]], "left": side_list(straight(0))},
        "grid": [NS, nt],
        "place": place_common([[0, 92], [W, 180]], [[0, shoulder_L], [10, "ridge_L"], [22, "neck_L"], [W, "nape"]]),
    }
    pieces["back_R"] = {
        "sides": {"bottom": [[0, 0], [W, 0]], "right": side_list(straight(W)), "top": [[0, R2(top)], [W, R2(top)]], "left": side_list(straight(0))},
        "grid": [NS, nt],
        "place": place_common([[0, 180], [W, 268]], [[0, "nape"], [8, "neck_R"], [20, "ridge_R"], [W, shoulder_R]]),
    }
    SL = 43.0   # sleeve length (pattern cm), wrist to the top of the cap
    SNT = 22
    for side, axis, sgn in (("L", "arm_L", 1), ("R", "arm_R", -1)):
        pieces[f"sleeve_{side}"] = {
            "sides": {
                "bottom": [[7, 0], [31, 0]],
                "top": [[0, SL], [38, SL]],
                "left": [[7, 0], [0, SL]],
                "right": [[31, 0], [38, SL]],
            },
            "grid": [2 * arm_rows, SNT],
            "place": {
                "axis": axis,
                "inflateMax": 1.0,
                "rowNormalize": True,
                "u": [[0, -90], [1, 270]],
                "station": [[0, ["wristAlong", -0.02]], [SL, 0.07]],
            },
        }
    ns_s = 2 * arm_rows
    seams = [
        {"name": "left side", "a": f"front_L.right[0:{ju}]", "b": f"back_L.left[0:{ju}]"},
        {"name": "right side", "a": f"front_R.left[0:{ju}]", "b": f"back_R.right[0:{ju}]"},
        {"name": "left shoulder", "a": f"front_L.top[{NS}:4]", "b": "back_L.top[0:12]"},
        {"name": "right shoulder", "a": "back_R.top[4:16]", "b": f"front_R.top[12:0]"},
        {"name": "centre back above the vent", "a": f"back_L.right[{jw}:{nt}]", "b": f"back_R.left[{jw}:{nt}]"},
        {"name": "centre back vent (lapped)", "a": f"back_L.right[0:{jw}]", "b": f"back_R.left[0:{jw}]",
         "open": {"over": "a", "overlapMm": 24, "liftMm": 3.0, "sinkMm": 1.0, "rows": 3}},
        {"name": "left sleeve underarm", "a": f"sleeve_L.left[0:{SNT}]", "b": f"sleeve_L.right[0:{SNT}]"},
        {"name": "right sleeve underarm", "a": f"sleeve_R.left[0:{SNT}]", "b": f"sleeve_R.right[0:{SNT}]"},
        {"name": "left armhole", "a": f"sleeve_L.top[0:{ns_s}]", "b": [f"front_L.right[{ju}:{nt}]", f"back_L.left[{nt - 1}:{ju}]"], "snap": {"rows": 6}},
        {"name": "right armhole", "a": f"sleeve_R.top[0:{ns_s}]", "b": [f"front_R.left[{ju}:{nt}]", f"back_R.right[{nt - 1}:{ju}]"], "snap": {"rows": 6}},
    ]
    HEM_FREE = 3   # rows from the hem left to the sim (the rest holds the tailored shape; the sim only settles the hem)
    pins = [{"piece": p, "rows": [HEM_FREE, nt], "note": "tailored body held where the placement put it: a free skirt gathered into a sack behind the legs"} for p in ("front_L", "front_R", "back_L", "back_R")]
    # the sleeves hang from the armhole and a cloth sim lets the lower sleeve fall away from the arm; a fitted wool
    # sleeve keeps the arm's shape, so the whole sleeve is held where the placement put it (the sim closes the seams)
    pins += [{"piece": f"sleeve_{sd}", "rows": [0, SNT], "note": "set sleeve: wool this thick holds the shape of the arm"} for sd in ("L", "R")]
    spec = {
        "$comment": comment,
        "id": gid,
        "name": name,
        "builder": "coat",
        "r08": "section 3.1 and 3.6 (British regulars 1768 Warrant cut): fitted wool coat, lapelled to the waist, small round cuff, skirts closed at the back with an overlapped vent, fronts cut away below the waist; facing, lace and buttons by regiment (section 3.2); the facing is a separate garment (coat_facing) cut from this coat's lapel and cuff faces",
        "fabric": fabric,
        "layer": 5,
        "drape": {"character": "hero_m", "collideWith": ["shirt_linen", "waistcoat_wool", "breeches_wool"], "frames": 60,
                  "clearanceM": 0.006, "compressLowerMm": 7, "settleFrames": 20},
        "sim": {"mass": 0.45, "tension": 55, "compression": 35, "shear": 22, "bending": 60.0, "air": 1.0, "quality": 10,
                "collisionDistance": 0.004, "sewingForceMax": 30.0, "gravity": 1.0, "selfCollision": True,
                "patternShrink": {"above": 2.2, "target": 1.5, "max": 0.45}},
        "seams": seams,
        "seamSnap": {"rows": 3, "minGapCm": 0.5},
        "preWeld": True,
        "seamRelax": {"rings": 4, "iterations": 8},
        "pins": pins,
        "postSmooth": {"iterations": 2, "factor": 0.5},
        "untangle": {"passes": 20, "rings": 3, "iterations": 3, "factor": 0.5},
        "edges": {"smoothIterations": 12, "thickMm": 3.0, "hemMm": 8.0, "repairPasses": 8},
        "regions": {
            "lapel_L": {"piece": "front_L", "cols": [0, 4], "rows": [jw, nt - 1]},
            "lapel_R": {"piece": "front_R", "cols": [NS - 5, NS - 1], "rows": [jw, nt - 1]},
            "cuff_L": {"piece": "sleeve_L", "cols": [0, ns_s - 1], "rows": [0, 3]},
            "cuff_R": {"piece": "sleeve_R", "cols": [0, ns_s - 1], "rows": [0, 3]},
        },
        "pieces": pieces,
        "deleteBody": {"marginCm": 4, "maxGapCm": 10},
        "grid": {"rows": nt, "waistRow": jw, "underarmRow": ju, "skirtRows": n_sk, "hemFrontEdgeU": hem_edge_u},
    }
    return spec



def facing(coat_id, grid, gid="coat_facing"):
    """Facing garment cut from the coat's lapel and cuff faces (25 method 'extract')."""
    ju, jw, nt = grid["underarmRow"], grid["waistRow"], grid["rows"]
    return {
        "$comment": "Coat facings (lapels and cuffs) for the British regimental coat, R-08 section 3.1 and 3.2: lapels 3 inches wide from the collar to the waist, small round cuff; the facing colour is by regiment (the outfit tint, section 9.3). Cut from the coat's own faces (25 method 'extract': lapel_L/R and cuff_L/R regions along grid lines, copied and offset 2.5 mm), so the edges are straight lines on the coat and nothing can float. Buttons (white metal, 3 pairs per lapel) are anchored on the lapel grid. Generated by tools/gen_coat_specs.py.",
        "id": gid,
        "name": "Coat facings (lapels, cuffs), 1775" + (" (short coat)" if gid.endswith("_short") else ""),
        "builder": "coat",
        "method": "extract",
        "r08": "section 3.1 Lapels, collar, cuffs; 3.2 facing colour by regiment (V [17][18][19])",
        "fabric": "wool_broadcloth",
        "layer": 6,
        "drape": {"character": "hero_m", "collideWith": [], "clearanceM": 0.0},
        "extract": {"from": coat_id, "regions": ["lapel_L", "lapel_R", "cuff_L", "cuff_R"], "offsetMm": 2.5},
        "gridButtons": [
            {"piece": "front_L", "cols": [1.5, 3.5], "rows": [nt - 3, jw + 2], "count": 4},
            {"piece": "front_R", "cols": [16 - 3.5 - 1, 16 - 1.5 - 1], "rows": [nt - 3, jw + 2], "count": 4},
        ],
        "buttons": {"$comment": "R-08 section 3.1: white (pewter or tin) buttons bearing the regiment number; the number is below the texel size at game distance, so the dome is plain. Pairs on the lapels.",
                    "count": 16, "topCm": 0, "bottomCm": 0, "insetMm": 0, "diameterMm": 20, "heightMm": 4.0, "segments": 12, "lodSegments": [12, 8, 6, 0],
                    "material": {"name": "white-metal", "baseColor": "#C9C7BF", "metallic": 1.0, "roughness": 0.4}},
        "edges": {"smoothIterations": 6, "thickMm": 2.5, "hemMm": 4.0, "repairPasses": 4},
        "deleteBody": {"marginCm": 6, "maxGapCm": 1},
    }


def collar_and_stock():
    collar = {
        "$comment": "Standing coat collar in the facing colour (R-08 section 3.1 'Lapels, collar, cuffs'), a ring about 5 cm tall round the neck, open 2 cm at the throat. Placed on the coat's outer surface (25 method 'overlay', no cloth sim).",
        "id": "coat_collar",
        "name": "Coat collar (facing colour), 1775",
        "builder": "coat",
        "method": "overlay",
        "r08": "section 3.1 Lapels, collar, cuffs (V [18][19])",
        "fabric": "wool_broadcloth",
        "layer": 6,
        "drape": {"character": "hero_m", "collideWith": ["coat_regimental"], "clearanceM": 0.010},
        "pieces": {"collar": {"rect": [42, 5], "grid": [28, 3],
                              "place": {"axis": "torso", "u": [[0, 12], [42, 348]], "station": [[0, ["neckZ", -0.012]], [5, ["neckZ", 0.052]]]}}},
        "edges": {"smoothIterations": 4, "thickMm": 2.5, "hemMm": 4.0, "repairPasses": 4},
        "deleteBody": {"marginCm": 6, "maxGapCm": 1},
    }
    stock = {
        "$comment": "Black leather stock (R-08 section 3.1 'Stock'): a band at the throat under the collar. Overlay on the neck.",
        "id": "stock_leather",
        "name": "Stock, black leather, 1775",
        "builder": "coat",
        "method": "overlay",
        "r08": "section 3.1 Stock: leather, black, 'a reminder to look forward always' (V [3][21])",
        "fabric": "linen",
        "layer": 5,
        "drape": {"character": "hero_m", "collideWith": [], "clearanceM": 0.004},
        "pieces": {"stock": {"rect": [38, 4.5], "grid": [28, 3],
                             "place": {"axis": "torso", "u": [[0, 8], [38, 352]], "station": [[0, ["neckZ", 0.015]], [4.5, ["neckZ", 0.060]]]}}},
        "edges": {"smoothIterations": 4, "thickMm": 2.0, "hemMm": 3.0, "repairPasses": 4},
        "deleteBody": {"marginCm": 6, "maxGapCm": 1},
    }
    return collar, stock


def belts(coat_id, gid="belts_crossed"):
    def strap(theta_a, za, theta_b, zb, mid=None):
        path = [[theta_a, za]] + ([mid] if mid else []) + [[theta_b, zb]]
        return {"rect": [7, 72], "grid": [4, 32], "place": {"axis": "torso", "diag": {"path": path}}}
    sh, hp = ["shoulderZ", -0.04], ["hipZ", -0.03]
    pieces = {
        "front_A": strap(36, sh, -92, hp),
        "front_B": strap(-36, sh, 92, hp),
        "back_A": strap(-268, hp, -214, sh) if False else strap(268, hp, 144, sh),
        "back_B": strap(92, hp, 216, sh),
    }
    return {
        "$comment": "Cross belts (R-08 section 3.1 Belts: shoulder belts 2.75 inches wide; white, buff or black by company): two straps, each a closed loop over one shoulder to the opposite hip, so an X on the chest and one on the back. Four overlay strips (front and back of each strap) lie on the coat's outer surface (25 method 'overlay'), 7 mm off it. The strap ends at the shoulder top and at the hip side.",
        "id": gid,
        "name": "Cross belts, 1775" + (" (over the short coat)" if gid.endswith("_short") else ""),
        "builder": "coat",
        "method": "overlay",
        "r08": "section 3.1 Belts; 3.3 company types (white for battalion, black slings for light infantry) (V [2][19])",
        "fabric": "linen",
        "layer": 7,
        "drape": {"character": "hero_m", "collideWith": [coat_id], "clearanceM": 0.007},
        "pieces": pieces,
        "edges": None,   # straps are cut edges of a double-sided strip: no turned hem (it was 1,150 of the belts' 3,200 triangles)
        "deleteBody": {"marginCm": 6, "maxGapCm": 1},
    }


def gaiters():
    return {
        "$comment": "Half gaiters of black painted linen (R-08 section 3.1 Gaiters: 'half gaiters ... just below the calf, tongue covering the shoe buckle'). Knit-style 'fit' garment like the stockings: the body's lower leg and foot surface offset 4.5 mm, lifted over the stockings, toes closed; the foot reads as shoe and gaiter in one black piece (no separate shoe or buckle at this scale). Top just below the knee, so the white stocking shows between the breeches' knee band and the gaiter.",
        "id": "gaiters_linen",
        "name": "Half gaiters, black linen, 1775",
        "builder": "coat",
        "r08": "section 3.1 Gaiters, Shoes (V [2][21][3]); conflict flagged there: NPS describes long gaiters, the standards half gaiters; half gaiters used",
        "fabric": "linen",
        "layer": 4,
        "method": "fit",
        "drape": {"character": "hero_m", "collideWith": [], "over": ["stockings_wool"], "clearanceM": 0.0},
        "fit": {"top": ["kneeZ", -0.115], "offsetMm": 4.5, "overOffsetMm": 3.0, "toeSmoothIterations": 12, "toeSmoothBelowM": 0.06, "seamAngleDeg": 180},
        "deleteBody": {"marginCm": 2, "maxGapCm": 3},
        "decimate": {"ratio": 0.5},
        "untangle": {"passes": 12, "rings": 2, "iterations": 3, "factor": 0.5, "minOffMm": 3.0},
        "edges": {"smoothIterations": 6, "thickMm": 3.0, "hemMm": 12.0},
    }


def write(spec):
    path = os.path.join(SPECS, f"{spec['id']}.json")
    text = json.dumps(spec, indent=2) + "\n"
    old = open(path, encoding="utf-8").read() if os.path.exists(path) else None
    if old != text:
        with open(path, "w", encoding="utf-8", newline="\n") as fh:
            fh.write(text)
    print(("wrote " if old != text else "same  ") + path)


def write_all_extras():
    long_coat = json.load(open(os.path.join(SPECS, "coat_regimental.json"), encoding="utf-8"))
    write(facing("coat_regimental", long_coat["grid"]))
    collar, stock = collar_and_stock()
    write(collar)
    write(stock)
    write(belts("coat_regimental"))
    write(gaiters())


def write_short_extras():
    short_coat = json.load(open(os.path.join(SPECS, "coat_short.json"), encoding="utf-8"))
    write(facing("coat_short", short_coat["grid"], "coat_facing_short"))
    write(belts("coat_short", "belts_crossed_short"))


def headwear(gid, name, fabric, kind, extra, r08):
    return {
        "$comment": "Headwear built procedurally by 25_coat_build.py (method 'procedural') from the character's head size; part of the outfit (the accessories library has no attach convention yet). " + r08,
        "id": gid, "name": name, "builder": "coat", "r08": r08, "fabric": fabric, "layer": 9, "method": "procedural",
        "procedural": {"kind": kind, "part": "body", **extra},
        "drape": {"character": "hero_m", "collideWith": [], "clearanceM": 0.0},
        "edges": None, "deleteBody": {"marginCm": 0.0, "maxGapCm": 2.5},
    }


def write_headwear():
    """Single sheets (thicknessM 0: both faces show through the double-sided material), 36 segments round."""
    tail = {"around": 36, "brimRings": 5, "thicknessM": 0}
    write(headwear("hat_cocked", "Cocked hat, black felt, 1775", "wool_broadcloth", "cocked_hat",
                   {"crownM": 0.088, "cornerRadiusM": 0.17, "midRadiusM": 0.1, "liftM": 0.075, "lineBelowTopM": 0.076,
                    "clearanceM": 0.008, "tiltForwardDeg": 6.0, **tail},
                   "section 3.1 Hat: black felt cocked hat, three corners, white worsted binding on the brim edge (V [2][21]); the cockade and loop are not modelled"), newline=False)
    write(headwear("cap_light", "Light-company cap, black leather, 1775", "linen", "light_cap",
                   {"heightM": 0.14, "peakM": 0.045, "lineBelowTopM": 0.072, "clearanceM": 0.008, "tiltForwardDeg": 3.0,
                    "frontRiseM": 0.035, **tail},
                   "section 3.3 Light infantry: the cocked hat cut down into a leather cap with a short peak and the regiment's front plate (G for 1775: the cap came in with the 1770s light-company orders); the plate and the white feather are not modelled"), newline=False)


def main():
    write_headwear()
    write(coat("coat_regimental", "Regimental coat, battalion company, 1775 (knee-length skirts)", 33.4, 22.0, 1.3,
               "British regular's regimental coat (docs/research/uniforms-and-clothing.md section 3.1, 3.3, 3.6; ART-07): "
               "battalion company, skirts to just above the knee, lapelled to the waist, closed back vent, fronts cut away. "
               "Generated by tools/gen_coat_specs.py. Built by 25_coat_build.py (a fork of 20 with skirt placement, tapered "
               "sleeves and face regions). Facing, buttons and lace are separate garments; this one carries the body colour "
               "(madder red for privates, blue for the artillery). The sleeve is a tapered piece (38 cm at the cap, 24 cm at "
               "the wrist) placed with place.rowNormalize so each row goes all the way round the arm."))
    write_all_extras()
    write(coat("coat_short", "Short coat, light company, 1775 (cut-down skirts)", 9.8, 16.0, 0.5,
               "British light company coat (section 3.3: 'short coat, cut down from the battalion coat'; ART-07): the same pattern "
               "with the skirt rows cut to about 12 inches below the waist."))
    write_short_extras()


if __name__ == "__main__":
    main()
