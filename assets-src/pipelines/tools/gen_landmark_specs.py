"""Writes specs/env/landmarks.json (ART-12): the slice landmarks and set-specific buildings, derived from the ART-11
templates in specs/env/assets.json where a type exists. Idempotent: same input, same file. Run with plain Python:
    python assets-src/pipelines/tools/gen_landmark_specs.py
Dimensions are estimates from building types and published descriptions (G in the research docs), not surveys.
set: "lexington" (pack set-05-lexington, key env/) or "boston" (pack set-04-boston, key env-boston/)."""
import copy
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
SPECS = os.path.join(HERE, "..", "specs", "env")
base = json.load(open(os.path.join(SPECS, "assets.json"), encoding="utf8"))["assets"]


def derive(src, **over):
    s = copy.deepcopy(base[src])
    for k, v in over.items():
        s[k] = v
    return s


def wall(cols, storeys, door=None, w=0.95, sash="6x6", doorW=1.0, doorH=2.05):
    d = {"cols": cols, "winW": w, "sash": sash, "storeys": storeys}
    if door is not None:
        d.update({"door": door, "doorW": doorW, "doorH": doorH})
    return d


A = {}

# ------------------------------------------------------------------ Lexington set (set-05-lexington)
tav = derive(
    "bldg_tavern",
    title="Buckman Tavern: two and a half storeys, yellow clapboard, rear ell, sign, forecourt (hitching rail, bench, mounting block, brazier); layout from the type, not measured",
    set="lexington",
    extras=[
        {"t": "sign", "at": [7.2, -5.9], "maxLod": 1},
        {"t": "hitching_rail", "at": [-4.5, -9.4], "L": 6.0, "maxLod": 1},
        {"t": "bench", "at": [4.5, -6.9], "maxLod": 1},
        {"t": "block", "at": [-1.2, -6.6], "maxLod": 1},
        {"t": "brazier", "at": [1.8, -7.5], "maxLod": 1},
    ],
)
tav["budget"] = "tavern"
A["lm_buckman_tavern"] = tav

mh = derive(
    "bldg_meetinghouse",
    title="Lexington meetinghouse of 1713 (not standing today): unpainted clapboard, hip roof and small cupola; exterior only, dimensions estimated; the alarm belfry is a separate asset",
    set="lexington",
    wall="clapboard__weathered_grey",
    trim="weathered_brown",
)
A["lm_lexington_meetinghouse"] = mh

A["lm_belfry_green"] = {"kind": "belfry", "budget": "belfry", "set": "lexington", "title": "Alarm belfry on the south side of the Green: open timber frame, bronze bell, pyramid roof (MG 3.3: stood on the south side)", "s": 3.0, "h": 5.6, "lods": 3}

A["lm_hancock_clarke_house"] = {
    "kind": "house", "budget": "building", "set": "lexington",
    "title": "Hancock-Clarke house: two and a half storeys, five-bay front, two end chimneys, rear ell (type; the real house is on the 0.4 km north-east edge of the Lexington crop)",
    "W": 13.0, "D": 9.0, "zb": 0.5,
    "profile": {"kind": "gable", "zf": 6.2, "zr": 9.4, "ridgeY": 0.0},
    "wall": "clapboard__yellow_ochre", "trim": "lime_white",
    "roof": {"mat": "shingle", "thick": 0.09, "eave": 0.4, "rake": 0.28},
    "chimneys": [{"x": -3.6, "y": 0.0, "w": 1.9, "d": 1.5, "top": 1.0}, {"x": 3.6, "y": 0.0, "w": 1.9, "d": 1.5, "top": 1.0}],
    "front": wall([0.1, 0.3, 0.5, 0.7, 0.9], [{"z": 0.95, "h": 1.65, "sash": "12x12"}, {"z": 3.55, "h": 1.5, "sash": "9x6"}], door=2, w=1.0, sash="12x12", doorW=1.15, doorH=2.2),
    "back": wall([0.12, 0.38, 0.62, 0.88], [{"z": 0.95, "h": 1.5}, {"z": 3.55, "h": 1.4}]),
    "left": wall([0.3, 0.7], [{"z": 0.95, "h": 1.5}, {"z": 3.55, "h": 1.4}]),
    "right": wall([0.3, 0.7], [{"z": 0.95, "h": 1.5}, {"z": 3.55, "h": 1.4}]),
    "ells": [{"at": [3.0, 6.6], "rot": 90, "W": 5.6, "D": 4.6, "zf": 3.6, "profile": {"kind": "gable", "zf": 3.6, "zr": 5.4, "ridgeY": 0.0}, "front": {"cols": [0.3, 0.7], "winW": 0.85, "sash": "6x6", "storeys": [{"z": 0.9, "h": 1.4}], "door": None}, "back": {"cols": [0.5], "winW": 0.85, "sash": "6x6", "storeys": [{"z": 0.9, "h": 1.4}]}, "left": None, "right": None, "chimney": None, "wall": "clapboard__yellow_ochre"}],
    "lods": 3,
}

A["lm_old_manse"] = {
    "kind": "house", "budget": "building", "set": "lexington",
    "title": "Old Manse (Rev. William Emerson's house, built about 1769 to 1770): gambrel roof, two storeys, five-bay front, central chimneys; the M3 crop east bank, type and proportions only",
    "W": 12.4, "D": 9.6, "zb": 0.55,
    "profile": {"kind": "gambrel", "zf": 5.4, "knee": [1.0, 2.2], "zr": 9.0, "ridgeY": 0.0},
    "wall": "clapboard__yellow_ochre", "trim": "lime_white",
    "roof": {"mat": "shingle", "thick": 0.09, "eave": 0.45, "rake": 0.3},
    "chimneys": [{"x": -2.4, "y": 0.0, "w": 1.9, "d": 1.6, "top": 0.95}, {"x": 2.4, "y": 0.0, "w": 1.9, "d": 1.6, "top": 0.95}],
    "front": wall([0.1, 0.3, 0.5, 0.7, 0.9], [{"z": 0.9, "h": 1.7, "sash": "12x12"}, {"z": 3.35, "h": 1.5, "sash": "9x6"}], door=2, w=1.0, sash="12x12", doorW=1.15, doorH=2.2),
    "back": wall([0.15, 0.4, 0.6, 0.85], [{"z": 0.9, "h": 1.5}, {"z": 3.35, "h": 1.4}]),
    "left": wall([0.3, 0.7], [{"z": 0.9, "h": 1.5}]),
    "right": wall([0.3, 0.7], [{"z": 0.9, "h": 1.5}]),
    "lods": 3,
}

A["lm_farmhouse_ell"] = derive(
    "bldg_farmhouse_saltbox",
    title="Farmhouse with a rear ell, gable roof, unpainted clapboard (Buttrick, Meriam and Elisha Jones houselots; variant by paint)",
    set="lexington",
    W=11.2, D=7.6,
    wall="clapboard__weathered_brown",
    profile={"kind": "gable", "zf": 5.0, "zr": 7.6, "ridgeY": 0.0},
    chimney={"x": 0.0, "y": 0.0, "w": 2.2, "d": 1.8, "top": 0.95},
    ells=[{"at": [2.4, 5.8], "rot": 90, "W": 5.2, "D": 4.4, "zf": 3.3, "profile": {"kind": "gable", "zf": 3.3, "zr": 4.9, "ridgeY": 0.0}, "front": {"cols": [0.35, 0.7], "winW": 0.85, "sash": "6x6", "storeys": [{"z": 0.9, "h": 1.4}], "door": None}, "back": {"cols": [0.5], "winW": 0.85, "sash": "6x6", "storeys": [{"z": 0.9, "h": 1.4}]}, "left": None, "right": None, "chimney": None, "wall": "clapboard__weathered_brown"}],
)

A["lm_bridge_elm_brook"] = {"kind": "bridge", "budget": "bridge", "set": "lexington", "title": "Elm Brook plank bridge at Meriam's Corner: small timber bridge, low rails (type; length and width not recorded)", "L": 6.0, "W": 3.0, "seed": 9, "bents": [-1.6, 1.6], "lods": 3}

A["lm_headstones_lex_a"] = {"buildScript": "69_props_detail_build.py", "kind": "headstones", "budget": "headstones", "set": "lexington", "title": "Old Burying Ground, slate headstones, module of 4 by 3", "cols": 4, "rows": 3, "seed": 31, "lods": 3}
A["lm_headstones_lex_b"] = {"buildScript": "69_props_detail_build.py", "kind": "headstones", "budget": "headstones", "set": "lexington", "title": "Old Burying Ground, slate headstones, sparse module", "cols": 3, "rows": 3, "seed": 37, "gap": 0.25, "lods": 3}
A["lm_milestone"] = {"buildScript": "69_props_detail_build.py", "kind": "milestone", "budget": "milestone", "set": "lexington", "title": "Plain stone milestone post (Medford and the Bay Road vignettes)", "lods": 2}
A["lm_lantern_hand_lex"] = {"buildScript": "69_props_detail_build.py", "kind": "lantern", "budget": "lantern", "set": "lexington", "title": "Pierced tin hand lantern with an emissive pane band (Clarke house, tavern doors)", "lods": 2}

# ------------------------------------------------------------------ Boston set (set-04-boston)
A["lm_old_north_church"] = {
    "kind": "church", "budget": "landmark", "set": "boston",
    "title": "Christ Church (Old North), 1723 brick nave with the front tower and the 1740 wooden steeple, about 57 m (the 1775 spire, not the 1955 replica); two lantern anchors in the belfry stage",
    "nave": {
        "W": 21.0, "D": 14.8, "zb": 0.6,
        "profile": {"kind": "gable", "zf": 9.2, "zr": 14.2, "ridgeY": 0.0},
        "wall": "brick", "trim": "lime_white",
        "roof": {"mat": "shingle", "thick": 0.1, "eave": 0.5, "rake": 0.3},
        "cornerBoards": False,
        "front": {"list": [{"t": "win", "u": u, "w": 1.5, "h": 3.2, "z": 1.1, "sash": "12x12"} for u in (3.2, 7.4, 13.6, 17.8)] + [{"t": "win", "u": u, "w": 1.4, "h": 2.4, "z": 5.0, "sash": "12x12"} for u in (3.2, 7.4, 13.6, 17.8)] + [{"t": "door", "u": 10.5, "w": 1.5, "h": 2.7}], "doorMat": "boards__door_green"},
        "back": {"list": [{"t": "win", "u": u, "w": 1.5, "h": 3.2, "z": 1.1, "sash": "12x12"} for u in (3.2, 7.4, 13.6, 17.8)] + [{"t": "win", "u": u, "w": 1.4, "h": 2.4, "z": 5.0, "sash": "12x12"} for u in (3.2, 7.4, 13.6, 17.8)]},
        "left": None,
        "right": {"list": [{"t": "win", "u": 7.4, "w": 1.9, "h": 3.4, "z": 1.5, "sash": "12x12"}]},
    },
    "tower": {"s": 7.4, "h1": 16.4, "h2": 22.8, "h3": 30.0, "h4": 37.0, "h5": 55.0},
    "lods": 3,
}

A["bos_townhouse_brick"] = derive("bldg_townhouse_brick", title="Georgian brick townhouse, five bays (North End gentry house)", set="boston")
A["bos_townhouse_brick_narrow"] = {
    "kind": "house", "budget": "building", "set": "boston",
    "title": "Narrow brick house, three bays, three storeys, end-on to the street (North End)",
    "W": 7.6, "D": 9.0, "zb": 0.6,
    "profile": {"kind": "gable", "zf": 8.2, "zr": 11.0, "ridgeY": 0.0},
    "wall": "brick", "trim": "lime_white",
    "roof": {"mat": "shingle", "thick": 0.09, "eave": 0.3, "rake": 0.2},
    "chimneys": [{"x": -2.6, "y": 0.0, "w": 1.5, "d": 1.2, "top": 1.0}, {"x": 2.6, "y": 0.0, "w": 1.5, "d": 1.2, "top": 1.0}],
    "cornerBoards": False,
    "belts": [{"z": 3.4, "h": 0.2, "paint": "lime_white"}],
    "front": wall([0.2, 0.5, 0.8], [{"z": 1.0, "h": 1.9, "sash": "12x12"}, {"z": 3.9, "h": 1.8, "sash": "12x12"}, {"z": 6.4, "h": 1.4, "sash": "9x6"}], door=1, w=0.95, sash="12x12", doorW=1.05, doorH=2.2),
    "back": wall([0.2, 0.5, 0.8], [{"z": 1.0, "h": 1.8}, {"z": 3.9, "h": 1.7}, {"z": 6.4, "h": 1.3}]),
    "left": wall([0.3, 0.7], [{"z": 1.0, "h": 1.6}, {"z": 3.9, "h": 1.5}]),
    "right": wall([0.3, 0.7], [{"z": 1.0, "h": 1.6}, {"z": 3.9, "h": 1.5}]),
    "pediment": False, "lods": 3,
}
A["lm_revere_house"] = {
    "kind": "house", "budget": "building", "set": "boston",
    "title": "Paul Revere House (North Square), built about 1680: two and a half storeys, clapboard, overhanging upper storey, steep gable roof, central chimney (the 1775 form, type and proportions)",
    "W": 9.2, "D": 7.4, "zb": 0.35,
    "profile": {"kind": "gable", "zf": 5.6, "zr": 9.0, "ridgeY": 0.0},
    "wall": "clapboard__weathered_brown", "trim": "weathered_grey",
    "roof": {"mat": "shingle", "thick": 0.09, "eave": 0.3, "rake": 0.25},
    "chimney": {"x": 0.0, "y": 0.0, "w": 2.3, "d": 1.9, "top": 1.0},
    "front": wall([0.12, 0.38, 0.62, 0.88], [{"z": 0.8, "h": 1.5, "sash": "6x6"}, {"z": 3.2, "h": 1.4, "sash": "6x6"}], door=1, w=0.85, sash="6x6", doorW=1.0, doorH=2.0),
    "back": wall([0.2, 0.5, 0.8], [{"z": 0.8, "h": 1.4}, {"z": 3.2, "h": 1.3}]),
    "left": wall([0.35, 0.7], [{"z": 0.8, "h": 1.4}, {"z": 3.2, "h": 1.3}]),
    "right": wall([0.35, 0.7], [{"z": 0.8, "h": 1.4}, {"z": 3.2, "h": 1.3}]),
    "extras": [
        {"t": "beam", "c": [0.0, -3.82, 2.98], "s": [9.3, 0.34, 0.26], "mat": "timber", "maxLod": 1},
        {"t": "beam", "c": [-4.4, -3.8, 2.7], "s": [0.2, 0.3, 0.55], "mat": "timber", "maxLod": 0},
        {"t": "beam", "c": [4.4, -3.8, 2.7], "s": [0.2, 0.3, 0.55], "mat": "timber", "maxLod": 0},
        {"t": "beam", "c": [0.0, -3.82, 6.12], "s": [9.0, 0.22, 0.16], "mat": "boards__weathered_grey", "maxLod": 0},
    ],
    "lods": 3,
}
A["bos_wood_gambrel"] = derive(
    "bldg_farmhouse_saltbox", title="Wood gambrel house, clapboard (North End, Charlestown)", set="boston",
    W=9.6, D=8.4, wall="clapboard__yellow_ochre", trim="lime_white",
    profile={"kind": "gambrel", "zf": 5.0, "knee": [0.9, 2.0], "zr": 8.4, "ridgeY": 0.0},
    chimney={"x": 0.0, "y": 0.0, "w": 2.2, "d": 1.8, "top": 0.9},
    front=wall([0.15, 0.5, 0.85], [{"z": 0.9, "h": 1.5, "sash": "9x6"}, {"z": 3.2, "h": 1.35, "sash": "6x6"}], door=1, w=0.95, sash="9x6", doorW=1.0, doorH=2.05),
    back=wall([0.2, 0.8], [{"z": 0.9, "h": 1.4}, {"z": 3.2, "h": 1.3}]),
    left=wall([0.35, 0.7], [{"z": 0.9, "h": 1.4}]), right=wall([0.35, 0.7], [{"z": 0.9, "h": 1.4}]),
)
A["bos_charlestown_house"] = derive(
    "bldg_farmhouse_saltbox", title="Charlestown clapboard house, gable roof, painted (Larkin's house type)", set="boston",
    W=9.0, D=7.4, wall="clapboard__lime_white", trim="weathered_grey",
    profile={"kind": "gable", "zf": 5.2, "zr": 7.8, "ridgeY": 0.0},
    chimney={"x": -2.6, "y": 0.0, "w": 1.9, "d": 1.6, "top": 0.95},
    front=wall([0.13, 0.38, 0.62, 0.87], [{"z": 0.9, "h": 1.5, "sash": "6x6"}, {"z": 3.2, "h": 1.3, "sash": "6x6"}], door=1, w=0.9, sash="6x6", doorW=1.0, doorH=2.05),
    back=wall([0.2, 0.5, 0.8], [{"z": 0.9, "h": 1.4}, {"z": 3.2, "h": 1.3}]),
    left=wall([0.3, 0.7], [{"z": 0.9, "h": 1.4}, {"z": 3.2, "h": 1.3}]), right=wall([0.3, 0.7], [{"z": 0.9, "h": 1.4}, {"z": 3.2, "h": 1.3}]),
)
A["bos_warehouse"] = derive(
    "bldg_barn", title="Wharf warehouse, vertical boards, double doors toward the water", set="boston",
    W=13.4, D=8.6, profile={"kind": "gable", "zf": 4.4, "zr": 7.6, "ridgeY": 0.0},
    wall="boards__weathered_grey", trim="weathered_grey",
    front={"list": [{"t": "barndoor", "u": 4.2, "w": 2.2, "h": 3.0}, {"t": "barndoor", "u": 9.2, "w": 2.2, "h": 3.0}, {"t": "win", "u": 6.7, "w": 0.9, "h": 1.2, "z": 3.2, "sash": "4x4"}], "doorMat": "boards__weathered_brown", "recess": 0.1},
    back={"list": [{"t": "barndoor", "u": 6.7, "w": 2.2, "h": 3.0}], "doorMat": "boards__weathered_brown", "recess": 0.1},
)
A["lm_wharf_pier_a"] = {"kind": "wharf", "budget": "wharf", "set": "boston", "title": "Plank wharf, 16 m by 3.6 m on timber piles, kerb logs and bollards (North End waterfront; deck at z 0, boat berth anchor at the end)", "L": 16.0, "W": 3.6, "seed": 11, "lods": 3}
A["lm_wharf_pier_b"] = {"kind": "wharf", "budget": "wharf", "set": "boston", "title": "Short plank landing, 9 m by 2.6 m (the north shore boat landing)", "L": 9.0, "W": 2.6, "seed": 17, "lods": 3}
A["lm_headstones_copps_a"] = {"buildScript": "69_props_detail_build.py", "kind": "headstones", "budget": "headstones", "set": "boston", "title": "Copp's Hill burying ground, slate headstones, module of 4 by 3", "cols": 4, "rows": 3, "seed": 41, "lods": 3}
A["lm_headstones_copps_b"] = {"buildScript": "69_props_detail_build.py", "kind": "headstones", "budget": "headstones", "set": "boston", "title": "Copp's Hill burying ground, slate headstones, dense module 3 by 4", "cols": 3, "rows": 4, "seed": 43, "gap": 0.08, "lods": 3}
A["lm_burying_gate"] = {"kind": "gate", "budget": "gate", "set": "boston", "title": "Burying ground gate: two stone posts and plank leaves (Copp's Hill; anchor for the door)", "gap": 2.8, "lods": 2}
A["lm_lantern_hand"] = {"buildScript": "69_props_detail_build.py", "kind": "lantern", "budget": "lantern", "set": "boston", "title": "Pierced tin hand lantern with an emissive pane band (street, houses, boat)", "lods": 2}

# art pass 2026-12-15: board shutters on the two-storey frame and brick houses (kit materials only, so no extra draw)
for _k in ("lm_buckman_tavern", "lm_hancock_clarke_house", "lm_old_manse", "lm_farmhouse_ell", "bos_townhouse_brick", "bos_townhouse_brick_narrow", "bos_wood_gambrel", "bos_charlestown_house", "lm_revere_house"):
    for _w in ("front", "back"):
        if _k in A and A[_k].get("kind") == "house" and isinstance(A[_k].get(_w), dict) and not A[_k][_w].get("list"):
            A[_k][_w]["shutters"] = "boards__door_green"

out = {
    "$comment": "ART-12 landmark and set-building specs, written by tools/gen_landmark_specs.py (do not hand edit). Same format as assets.json plus `set` (lexington: pack set-05-lexington, key env/; boston: pack set-04-boston, key env-boston/).",
    "version": 1,
    "flatMaterials": {
        "flat_tin": {"base": [0.42, 0.42, 0.44], "metallic": 0.85, "roughness": 0.42},
        "flat_bronze": {"base": [0.46, 0.31, 0.13], "metallic": 0.85, "roughness": 0.5},
        "flat_glow": {"base": [0.2, 0.12, 0.05], "metallic": 0.0, "roughness": 0.6, "emissive": [1.0, 0.62, 0.26]},
        "flat_ember": {"base": [0.05, 0.03, 0.02], "metallic": 0.0, "roughness": 0.9, "emissive": [1.0, 0.33, 0.08]},
    },
    "assets": A,
}
path = os.path.join(SPECS, "landmarks.json")
text = json.dumps(out, indent=1) + "\n"
if not os.path.exists(path) or open(path, encoding="utf8").read() != text:
    open(path, "w", encoding="utf8").write(text)
    print("wrote", path, len(A), "assets")
else:
    print("unchanged", path)
