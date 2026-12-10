"""gen_late_cast.py: writes the ART-17 men's outfits and pools for the later missions (M15 to M23). Idempotent.

  "C:/Program Files/Blender Foundation/Blender 5.3/5.3/python/bin/python.exe" assets-src/pipelines/tools/gen_late_cast.py

Outfits (specs/outfits/*.json, built from the British generator's garment set, so no new garment is sewn):
  continental-worn      Continental private, 1776 to 1781: short coat, drab waistcoat, linen, black hat (coat_short)
  loyalist-provincial   provincial regiment coat, green (coat_regimental, facing in the pool colourway)
  hessian-musketeer     German auxiliary (Hesse-Cassel, Brunswick): blue Prussian-cut coat (coat_regimental)
  french-grenadier      French line grenadier, 1781: white coat (coat_regimental)
Pools (specs/pools/*.json, ids are the `character` ids of src/missions/data/m15 to m23):
  continental-private, loyalist-provincial, hessian-musketeer, brunswick-grenadier, french-grenadier  (new outfits)
  loyalist-militia, camp-water-carrier                                                               (farmer outfit)

ART-21: the pools loyalist-provincial, hessian-musketeer, brunswick-grenadier, french-grenadier and french-pioneer wear `british-line-infantry` (the same garments; their colourways set every visible colour), so the three regimental-coat outfits below are no longer in the common pack (about 3 MB); the outfit specs stay as the default-tint sources of the first-person arms variants.

Every colour is a G (guess) unless its row says V: docs/research/uniforms-and-clothing.md sections 5.1 to 5.4 list
the coat colours and name no facing for the German and French regiments. Pool faces: the Continental pool carries
Black and Native men as ordinary soldiers in army clothes (Rhode Island company, M18 and M23; ADR 0022, native-nations.md:
no nation is named, none is claimed)."""

import copy
import importlib.util
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
SPECS = os.path.join(os.path.dirname(HERE), "specs")

spec_ = importlib.util.spec_from_file_location("gen_british_outfits", os.path.join(HERE, "gen_british_outfits.py"))
B = importlib.util.module_from_spec(spec_)
spec_.loader.exec_module(B)

LINEN, WHITE_WOOL, BLACK = "#CBBFA3", "#EDE9DD", "#1E1C1A"


def write(spec, kind):
    path = os.path.join(SPECS, kind, f"{spec['id']}.json")
    text = json.dumps(spec, indent=2) + "\n"
    old = open(path, encoding="utf-8").read() if os.path.exists(path) else None
    if old != text:
        with open(path, "w", encoding="utf-8", newline="\n") as fh:
            fh.write(text)
    print(("wrote " if old != text else "same  ") + path)


def caps_of(src_id):
    return json.load(open(os.path.join(SPECS, "outfits", f"{src_id}.json"), encoding="utf-8"))["fitGate"]


def caps_for_hat_no_gaiters(src_id, hat_src="british-line-infantry"):
    """Caps of src_id with the cocked hat's counts (the light-company cap has none), no gaiters entry, and the
    stockings' caps 15 percent up (bare stockings with no gaiter over them settle a little differently)."""
    caps = copy.deepcopy(caps_of(src_id))
    hat = caps_of(hat_src)

    def fix(c, h):
        sx = c.get("maxSelfIntersections")
        if sx is not None:
            sx.pop("gaiters", None)
            sx["hat"] = (h.get("maxSelfIntersections") or {}).get("hat", 110)
            if "stockings" in sx:
                sx["stockings"] = int(sx["stockings"] * 1.15) + 1
    fix(caps, hat)
    for name, pose in (caps.get("poses") or {}).items():
        fix(pose, (hat.get("poses") or {}).get(name, {}))
    return caps


# ---------- outfits ----------

def continental_worn():
    # coat_short on the light-company fit; facing and collar take the coat's group (a worn coat has no contrasting
    # facing by 1776: R-08 section 5.1 'mixed civilian clothing, captured or imported coats'), no gaiters (Trenton,
    # Valley Forge), groups: white (shirt, breeches, stockings: linen and undyed wool), waist, coat, black (hat, stock, belts).
    tints = {"waistcoat": "#8A7B62", "waistcoatNote": "section 5.1 1775 to 1778: civilian clothing; 'cloth colour' drab waistcoat #8A7B62 (R-08 section 1.1) [1][26]",
             "waistcoatMat": "waist", "coatMat": "coat", "beltsMat": "black",
             "coat": "#3E4F73", "coatNote": "faded indigo blue #3E4F73 (civilian or state-issue coat; the 1779 regulation blue is the pool's second colourway, section 5.1) [26][14]",
             "facing": "#3E4F73", "facingNote": "no contrasting facing in 1776 to 1778: facing and collar share the coat group (section 5.1)",
             "belts": BLACK, "beltsNote": "section 5.1: cartridge box and bayonet belts, leather; worn black-brown here (shares the black group)"}
    notes = [
        "Mixed clothing, section 5.1 (1775 to mid-1776, V [26][14]): a short coat cut from the light-company pattern, drab waistcoat, linen shirt and breeches, grey wool stockings; the 1779 regulation coat (blue, facings by region) is a pool colourway on the same cut, a G simplification of the regimental coat (cut variant: shorter skirts, no lace)",
        "No gaiters and no stockings-over-gaiter: the men at Trenton and Valley Forge are shown in stockings and worn shoes (stand-in black foot cover); no hunting shirt on this outfit (own outfit `hunting-shirt`)",
        "Hat: the cocked hat in black felt (section 5.1 1779 regulations: black felt cocked hat bound with wool tape; earlier, any hat)",
        "Belts: crossed slings carry the cartridge box and bayonet (loadout items); the knapsack and blanket roll are loadout items",
    ]
    o = B.outfit("continental-worn", "Continental private, 1776 to 1781", "coat_short", "coat_facing_short", "belts_crossed_short", tints, notes, B.COCKED)
    o["garments"] = [x for x in o["garments"] if x["part"] != "gaiters"]
    for x in o["garments"]:
        if x["part"] in ("shirt", "breeches", "stockings"):
            x["tint"] = LINEN
            x["r08"] = "section 5.1 / 1.1: natural linen shirt and breeches, undyed wool stockings (shared linen material) [1][26]"
        if x["part"] in ("facing", "collar"):
            x["material"] = "coat"
    o["fitGate"] = caps_for_hat_no_gaiters("british-light-infantry")
    o["fitGate"]["$comment"] = "ART-17: the light-infantry caps with the cocked hat's counts, no gaiters entry and the stockings 15 percent up (no gaiter over them)."
    return o


def hunting_shirt():
    # The knee-length regimental coat pattern cut as a loose frock: one body colour, no facing or contrasting collar, no
    # gaiters, the waistcoat in the shirt's linen. A STAND-IN (G): the real garment is a pullover linen shirt, split at the
    # neck, with a fringed cape (R-08 section 5.5/9.1 'hunting shirts (1775 to 1776, linen, fringed, cape)'); a fringed
    # cape and the round hat are not modelled. The cut hangs to the knee like the 1775 rifle shirt that reached mid-thigh.
    tints = {"waistcoat": "#CBBFA3", "waistcoatNote": "linen waistcoat under the frock (G)", "waistcoatMat": "white",
             "coatMat": "coat", "beltsMat": "black",
             "coat": "#7A6A4A", "coatNote": "leaf brown #7A6A4A, 'a dry or fading leaf' (R-08 palette [26]); natural linen and grey are pool colourways",
             "facing": "#7A6A4A", "facingNote": "no contrasting facing: facing and collar share the coat group (a frock has none)",
             "belts": BLACK, "beltsNote": "a single belt, leather; the shot pouch and powder horn are loadout items (rifle, not a bayonet musket)"}
    notes = ["Hunting shirt (R-08 section 5.5, V as a garment [14][26]): linen or leaf-brown frock, knee-length G stand-in cut from the regimental coat pattern; the fringed cape, the split-front opening and the round hat are NOT modelled (cocked hat stands in, to be replaced)",
             "Rifleman (Morgan's corps at Bemis Heights, M17): no gaiters, stockings and worn shoes",
             "Belts: crossed slings as a stand-in for shot pouch and powder-horn straps (loadout items carry the objects)"]
    o = B.outfit("hunting-shirt", "Hunting shirt, rifleman, 1775 to 1777", "coat_regimental", "coat_facing", "belts_crossed", tints, notes, B.COCKED)
    o["garments"] = [x for x in o["garments"] if x["part"] != "gaiters"]
    for x in o["garments"]:
        if x["part"] in ("shirt", "breeches", "stockings"):
            x["tint"] = LINEN
            x["r08"] = "natural linen shirt and breeches, undyed wool stockings (shared linen material) [1][26]"
        if x["part"] in ("facing", "collar"):
            x["material"] = "coat"
    o["fitGate"] = caps_for_hat_no_gaiters("british-line-infantry")
    o["fitGate"]["$comment"] = "ART-17: the battalion-company caps with no gaiters entry and the stockings 15 percent up."
    return o


def regimental(oid, label, coat, coat_note, facing, facing_note, mats_note, hats, belts_tint=WHITE_WOOL):
    tints = {"waistcoat": WHITE_WOOL, "waistcoatNote": "white or straw waistcoat, regimental small clothes (G) " + mats_note, "waistcoatMat": "white",
             "coatMat": "coat", "beltsMat": "white", "coat": coat, "coatNote": coat_note,
             "facing": facing, "facingNote": facing_note, "belts": belts_tint, "beltsNote": "pipeclayed white belting (G for the German and French lines)"}
    o = B.outfit(oid, label, "coat_regimental", "coat_facing", "belts_crossed", tints, [coat_note, facing_note, mats_note], hats)
    o["fitGate"] = {**caps_of("british-line-infantry")}
    o["fitGate"]["$comment"] = "ART-17: the battalion-company caps (same garments)."
    return o


def outfits():
    write(continental_worn(), "outfits")
    write(hunting_shirt(), "outfits")
    write(regimental("loyalist-provincial", "Loyalist provincial regiment, 1777 to 1781", "#3E5A3B",
                     "section 5.4 Loyalist provincials: green coats early in the war, red after 1778; the Queen's Rangers and Butler's Rangers kept green (V [26]); green #3E5A3B is a G value for the shade",
                     "#9E3B2F", "section 5.4: Butler's Rangers green with red facings (search only [26]); the facing is a pool colourway", "Cut: the section 3 regimental coat with a green body mask (section 5.4 Reuse)", B.COCKED), "outfits")
    write(regimental("hessian-musketeer", "German auxiliary musketeer (Hesse-Cassel, Brunswick), 1776 to 1781", "#2A3C66",
                     "section 5.2: five of the six German contingents wore blue coats in the Prussian style (V [26][28]); #2A3C66 is a G value for the shade",
                     "#A3322B", "section 5.2: regimental facings were not obtained (Gap); red is a pool colourway, not a claim for any regiment", "Prussian cut approximated by the regimental coat (section 9.1 German auxiliary: M2 variant); no miter cap on the musketeer", B.COCKED), "outfits")
    write(regimental("french-grenadier", "French line grenadier, 1780 to 1781", "#E4DECF",
                     "section 5.3: 'white was associated with France'; white wool coat with regimental facings (V partial [26][29]); #E4DECF is a G value for undyed white wool",
                     "#B43A33", "section 5.3: Gatinais (Royal Auvergne) facings are unconfirmed (G); the pool carries red and other regimental colours as guesses, not as a claim", "French cut approximated by the regimental coat; the grenadier's bearskin (bonnet) is not modelled in this pass, the cocked hat stands in (G)", B.COCKED, belts_tint=WHITE_WOOL), "outfits")


# ---------- pools ----------

WHITE5 = {"pool_m01": 1.0, "pool_m02": 1.0, "pool_m03": 0.8, "pool_m04": 1.0, "pool_m05": 1.0}
ARMY_HEADS = {**WHITE5, "pool_m06": 0.12, "pool_m07": 0.12, "pool_m08": 0.1, "pool_m11": 0.12, "pool_m09": 0.08, "pool_m10": 0.07}


def cw(label, r08, parts, weight=1.0):
    return {"weight": weight, "label": label, "r08": r08, "parts": parts}


def pools():
    cont = {
        "cw-faded-blue": cw("Faded indigo coat, drab waistcoat", "Mixed clothing 1776 to 1778: faded indigo civilian or state coat; drab waistcoat (R-08 section 5.1, 1.1) [26][1]",
                            {"coat": "#3E4F73", "waist": "#8A7B62", "white": LINEN, "black": "#2A2622"}, 1.2),
        "cw-brown": cw("Brown homespun coat, drab waistcoat", "R-08 section 5.1: locally dyed brown coats (New York, Pennsylvania units); brown #6B5239 [26][14]",
                       {"coat": "#6B5239", "waist": "#8A7B62", "white": LINEN, "black": "#2A2622"}, 1.2),
        "cw-grey": cw("Grey wool coat, white waistcoat", "Mixed clothing: undyed grey wool, white waistcoat (R-08 section 5.1) [26]",
                      {"coat": "#7A7870", "waist": "#DDD6C4", "white": LINEN, "black": "#2A2622"}, 0.8),
        "cw-captured-red": cw("Captured red coat, drab waistcoat", "R-08 section 5.1: Col. Webb's regiment used captured scarlet coats, mixed with civilian coats; madder red #9E3B2F [26]",
                              {"coat": "#9E3B2F", "waist": "#8A7B62", "white": LINEN, "black": "#2A2622"}, 0.35),
        "cw-green": cw("Dyed green coat, buff waistcoat", "R-08 section 5.1: some New York and Pennsylvania units wore locally dyed blue, green or brown coats; green #4A6B3F (G shade) [26][14]",
                       {"coat": "#4A6B3F", "waist": "#D9C08F", "white": LINEN, "black": "#2A2622"}, 0.4),
        "cw-blue-1779": cw("Blue regulation coat, white waistcoat", "R-08 section 5.1: from 2 October 1779 blue is the official coat colour; smallclothes linen or wool (white) [26][27]. Same cut as the other colourways (G); facings are not modelled on this outfit",
                           {"coat": "#2B4A8B", "waist": "#EDE9DD", "white": "#E9E5D6", "black": "#1E1C1A"}, 1.6),
    }
    write({
        "$comment": "ART-17 pool for the archetype id continental-private (M15, M18 g-ri-company and the camp, M19, M23 american groups; 42 uses in the mission data). One outfit (continental-worn), six coat colourways (R-08 section 5.1): the mixed civilian coats of 1776 to 1778 and the blue 1779 regulation coat. The heads are the eight slice faces (five of European descent, three of African descent) plus pool_m09 and pool_m10 (men of Native descent, nation not stated) and pool_m11 (African descent): a few Black and Native men are in every draw at about the army's share, and the Rhode Island groups are guaranteed several (Valley Forge, February 1778: Rhode Island's Black and Native soldiers were consolidated into one company, NPS; Redoubt 10: a Rhode Island light company). No nation is named and none is claimed (ADR 0011, ADR 0022, native-nations.md section 2). Hair is the natural queue or crop. Generated by tools/gen_late_cast.py.",
        "id": "continental-private",
        "label": "Continental privates, 1776 to 1781 (mixed coats and the 1779 blue)",
        "base": "hero_m",
        "outfit": "continental-worn",
        "hair": "natural",
        "heads": ARMY_HEADS,
        "colorways": cont,
        "guarantees": [
            {"id": "ri-vf-african", "scopes": [{"mission": "a5-valley-forge", "group": "g-ri-company"}], "min": 3, "match": {"ancestry": ["african"]},
             "source": "NPS, Valley Forge: in February 1778 Rhode Island's Black and Native soldiers were consolidated into one company (m18-winter-camp.ts, limit 6); the same army clothes as everyone"},
            {"id": "ri-vf-native", "scopes": [{"mission": "a5-valley-forge", "group": "g-ri-company"}], "min": 2, "match": {"ancestry": ["native"]},
             "source": "NPS, as above; the Park Service names no nation, so the game names none"},
            {"id": "ri-yt-african", "scopes": [{"mission": "a6-redoubts", "group": "g-ri-light"}], "min": 2, "match": {"ancestry": ["african"]},
             "source": "A Rhode Island light company in the column at Redoubt 10 (m23-redoubt-10.ts); the regiment's ranks included Black soldiers (Rhode Island Muster Roll Project, cited in M18)"},
            {"id": "ri-yt-native", "scopes": [{"mission": "a6-redoubts", "group": "g-ri-light"}], "min": 1, "match": {"ancestry": ["native"]},
             "source": "As above; no nation named"},
        ],
        "pins": [],
    }, "pools")

    write({
        "$comment": "ART-17 pool for the archetype id rifleman (M17 Bemis Heights, Morgan's corps) and the player outfit id hunting-shirt. Hunting shirts: linen, leaf brown or grey (section 5.5), a G stand-in cut (the regimental coat pattern as a frock; the cape and fringe are not modelled). Heads: the slice faces; the corps was frontier-raised, so no head is guaranteed here. Generated by tools/gen_late_cast.py.",
        "id": "rifleman", "label": "Riflemen of Morgan's corps, 1777 (hunting shirts)", "base": "hero_m", "outfit": "hunting-shirt", "hair": "natural",
        "heads": WHITE5,
        "colorways": {
            "cw-leaf": cw("Leaf-brown frock", "R-08 section 5.5 / palette: hunting shirts a dry or fading leaf #7A6A4A [26]", {"coat": "#7A6A4A", "white": LINEN, "black": "#2A2622"}, 1.4),
            "cw-linen": cw("Natural linen frock", "R-08 section 5.5: 'linen' hunting shirts, undyed or tow cloth #CBBFA3 [14][26]", {"coat": "#CBBFA3", "white": LINEN, "black": "#2A2622"}, 1.4),
            "cw-grey": cw("Grey frock", "Homespun grey wool or linen-wool (G)", {"coat": "#7A7870", "white": LINEN, "black": "#2A2622"}, 0.7),
            "cw-brown": cw("Brown homespun frock", "Brown homespun #6B5239 (R-08 section 1.1)", {"coat": "#6B5239", "white": LINEN, "black": "#2A2622"}, 0.6),
        },
        "guarantees": [], "pins": [],
    }, "pools")

    write({
        "$comment": "ART-17 stand-in pool for the archetype id continental-sapper (M23 Redoubt 10, the work parties). docs/research/uniforms-and-clothing.md has no sapper or pioneer section (Gap): the working dress is NOT researched. This pool dresses the figure as a Continental private in the worn coat (blue 1779 and mixed colourways); the leather apron, the cap and any distinguishing mark of a sapper are not modelled. Replace when the historian lands a section. Same heads and Rhode Island mix as continental-private. Generated by tools/gen_late_cast.py.",
        "id": "continental-sapper", "label": "Continental sappers, Yorktown 1781 (stand-in: private's dress, no trade marks)", "base": "hero_m", "outfit": "continental-worn", "hair": "natural",
        "heads": ARMY_HEADS, "colorways": {k: cont[k] for k in ("cw-blue-1779", "cw-faded-blue", "cw-brown", "cw-grey")}, "guarantees": [], "pins": [],
    }, "pools")

    reg_heads = WHITE5
    write({
        "$comment": "ART-17 pool for the archetype id loyalist-provincial (M16 Oriskany, M21 Kings Mountain). Provincial regiments: green coats (section 5.4, V [26]) with red or buff facings (G), the regimental coat cut. Heads of European descent. Generated by tools/gen_late_cast.py.",
        "id": "loyalist-provincial", "label": "Loyalist provincial regiments, 1777 to 1781 (green coats)", "base": "hero_m",
        "outfit": "british-line-infantry", "hair": "club", "heads": reg_heads,
        "colorways": {
            "cw-green-red": cw("Green coat, red facings", "R-08 section 5.4: Butler's Rangers green with red facings (search only) [26]", {"coat": "#3E5A3B", "facing": "#9E3B2F"}, 1.4),
            "cw-green-buff": cw("Green coat, buff facings", "R-08 section 5.4: the Queen's Rangers and the British Legion kept green coats (V [26]); buff facing is a G", {"coat": "#3E5A3B", "facing": "#D9C08F"}, 0.8),
            "cw-green-faded": cw("Faded green coat, red facings", "Sun-faded and weathered dye (R-23 section 3.7 B applies the same rule to British facings)", {"coat": "#566B4C", "facing": "#9E3B2F"}, 0.6),
            "cw-red-1778": cw("Red coat, green facings (after 1778)", "R-08 section 5.4: red after 1778 for some provincials; Jessup's and Peters' received red coats (search only) [26]", {"coat": "#9E3B2F", "facing": "#3E5A3B"}, 0.35),
        },
        "guarantees": [], "pins": [],
    }, "pools")

    german_cw = {
        "cw-blue-red": cw("Blue coat, red facings", "R-08 section 5.2: blue coat in the Prussian style (V [26][28]); regimental facing colours not obtained (Gap), this one is a G", {"coat": "#2A3C66", "facing": "#A3322B"}, 1.0),
        "cw-blue-yellow": cw("Blue coat, yellow facings", "As above; facing a G", {"coat": "#2A3C66", "facing": "#D8B23C"}, 1.0),
        "cw-blue-white": cw("Blue coat, white facings", "As above; facing a G", {"coat": "#2A3C66", "facing": "#EDE9DD"}, 0.8),
        "cw-blue-orange": cw("Blue coat, orange facings", "As above; facing a G", {"coat": "#2A3C66", "facing": "#C26B2C"}, 0.5),
        "cw-blue-worn": cw("Faded blue coat, red facings", "Campaign wear: dye lightened by sun and rain", {"coat": "#3A4A75", "facing": "#A3322B"}, 0.5),
    }
    write({
        "$comment": "ART-17 pool for the archetype id hessian-musketeer (M15 Trenton Knyphausen, M23 garrison). Blue Prussian-cut coat, section 5.2. Heads of European descent (hair clubbed). The Hesse-Cassel jager (grass-green, crimson), Anhalt-Zerbst white and the grenadier miter cap are separate outfits (not built). Generated by tools/gen_late_cast.py.",
        "id": "hessian-musketeer", "label": "German auxiliary musketeers, 1776 to 1781 (blue coats)", "base": "hero_m",
        "outfit": "british-line-infantry", "hair": "club", "heads": reg_heads, "colorways": german_cw, "guarantees": [], "pins": [],
    }, "pools")
    write({
        "$comment": "ART-17 pool for the archetype id brunswick-grenadier (M17 Bemis Heights, the Breymann redoubt). Stand-in: the Hessian musketeer outfit in Brunswick colourways (blue coat; section 5.2 names Brunswick among the blue-coated contingents). The grenadier miter cap, the real mark of this archetype, is NOT modelled yet: the cocked hat stands in. Generated by tools/gen_late_cast.py.",
        "id": "brunswick-grenadier", "label": "Brunswick grenadiers, 1777 (blue coats; miter cap not modelled)", "base": "hero_m",
        "outfit": "british-line-infantry", "hair": "club", "heads": reg_heads,
        "colorways": {k: german_cw[k] for k in ("cw-blue-yellow", "cw-blue-white", "cw-blue-worn")}, "guarantees": [], "pins": [],
    }, "pools")
    write({
        "$comment": "ART-17 pool for the archetype id french-grenadier (M23 Redoubt 10, the French segment). White wool coat (section 5.3 V partial [26][29]); facings are unconfirmed for every regiment (G), so the colourways are guesses and the unit is not marked by colour. The grenadier's bearskin is not modelled: the cocked hat stands in. Heads of European descent. Generated by tools/gen_late_cast.py.",
        "id": "french-grenadier", "label": "French line grenadiers, 1781 (white coats)", "base": "hero_m",
        "outfit": "british-line-infantry", "hair": "club", "heads": reg_heads,
        "colorways": {
            "cw-white-red": cw("White coat, red facings", "R-08 section 5.3: Soissonnais white with red facings (search only); the Gatinais facing is unconfirmed (G)", {"coat": "#E4DECF", "facing": "#B43A33"}, 1.2),
            "cw-white-blue": cw("White coat, blue facings", "R-08 section 5.3: Royal Deux-Ponts likely blue (inference, search only); G for the Gatinais", {"coat": "#E4DECF", "facing": "#2B4A8B"}, 0.8),
            "cw-white-black": cw("White coat, black facings", "R-08 section 5.3: Bourbonnais black is unconfirmed (G)", {"coat": "#E4DECF", "facing": "#2A2622"}, 0.6),
            "cw-white-soiled": cw("Soiled white coat, red facings", "Siege wear: the white wool dirtied by earthworks", {"coat": "#CFC8B4", "facing": "#B43A33"}, 0.6),
        },
        "guarantees": [], "pins": [],
    }, "pools")

    write({
        "$comment": "ART-17 stand-in pool for the archetype id french-pioneer (M23, the French sappers). The research gives no pioneer dress (Gap), so this is the French grenadier outfit in siege-soiled colourways with no bearskin, no leather apron and no axe on the body (the axe is a loadout item). Replace when the historian lands a section. Generated by tools/gen_late_cast.py.",
        "id": "french-pioneer", "label": "French pioneers, Yorktown 1781 (stand-in: line dress, soiled)", "base": "hero_m", "outfit": "british-line-infantry", "hair": "club", "heads": reg_heads,
        "colorways": {"cw-white-soiled": cw("Soiled white coat, red facings", "Siege wear: the white wool dirtied by earthworks", {"coat": "#CFC8B4", "facing": "#B43A33"}, 1.0),
                      "cw-white-black": cw("White coat, black facings", "G; facing unconfirmed", {"coat": "#CFC8B4", "facing": "#2A2622"}, 0.8)},
        "guarantees": [], "pins": [],
    }, "pools")

    farmer = json.load(open(os.path.join(SPECS, "pools", "civilian-farmer.json"), encoding="utf-8"))
    for pid, label, note, heads in (
        ("loyalist-militia", "Loyalist militia, Kings Mountain 1780 (civilian clothes)",
         "ART-17 pool for the archetype id loyalist-militia (M21 Kings Mountain, M16). Section 5.4 Civilian Loyalists: dress as other civilians of their class (G). The farmer outfit and its eight colourways; heads of European descent. Generated by tools/gen_late_cast.py.", WHITE5),
        ("camp-water-carrier", "Water carriers with the army, Monmouth 1778 (civilian clothes, shirt sleeves)",
         "ART-17 pool for the outfit id camp-water-carrier (M19 player role, a man's cut; `camp-water-carrier-f` is the woman's). The farmer outfit and its colourways: shirt, waistcoat, breeches, stockings (R-08 section 1.1, 2: no uniform, middling and lower-sort clothes). The bucket and the dipper are loadout items. Heads of the slice library. Generated by tools/gen_late_cast.py.", farmer["heads"]),
    ):
        write({"$comment": note, "id": pid, "label": label, "base": "hero_m", "outfit": "male-civilian-farmer", "hair": "natural", "heads": heads,
               "colorways": farmer["colorways"], "guarantees": [], "pins": []}, "pools")


if __name__ == "__main__":
    outfits()
    pools()
