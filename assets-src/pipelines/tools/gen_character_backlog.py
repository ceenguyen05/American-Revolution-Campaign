"""gen_character_backlog.py: writes the ART-21 outfit `officer-coat` and the pools for the mission character ids that had none. Idempotent.

  "C:/Program Files/Blender Foundation/Blender 5.3/5.3/python/bin/python.exe" assets-src/pipelines/tools/gen_character_backlog.py

Outfit (specs/outfits/officer-coat.json, no new garment cloth: the regimental coat set of gen_british_outfits.py plus two overlay
garments, `sash_waist` and `epaulette`; no belts, no gaiters):
  officer-coat   regimental coat, waistcoat, breeches, stockings, stock, cocked hat, a waist band (sash or sword belt) and one epaulette

Pools (specs/pools/<id>.json; ids are the `character` ids of src/missions/data):
  on officer-coat       continental-officer, continental-sergeant, redcoat-officer, french-officer, brunswick-officer, militia-officer, civilian-gentleman
  on british-gunner     continental-artillery
  on british-light-infantry  continental-dragoon, british-dragoon, british-dragoon-officer, continental-light-infantry
  on british-line-infantry   redcoat-grenadier, redcoat-drummer, redcoat-sergeant
  on continental-worn   continental-line
  on hunting-shirt      militia-winter
  on male-civilian-farmer    sailor, civilian-artisan
  on woman-with-army    civilian-woman-working, civilian-woman-middling

Every colour is a G (guess) unless its row says V: docs/research/uniforms-and-clothing.md sections 3.2, 3.4, 5.1 to 5.5 give the
coat colours and facings. Not built (no research or no body): native-man, native-woman (ADR 0011, ADR 0022, native-nations.md section 2:
no nation-specific kit), civilian-boy (no child body), naval-watch."""

import copy
import importlib.util
import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
SPECS = os.path.join(os.path.dirname(HERE), "specs")


def _load(name):
    spec_ = importlib.util.spec_from_file_location(name, os.path.join(HERE, name + ".py"))
    mod = importlib.util.module_from_spec(spec_)
    spec_.loader.exec_module(mod)
    return mod


B = _load("gen_british_outfits")
L = _load("gen_late_cast")
write, cw, WHITE5, ARMY_HEADS, LINEN, WHITE_WOOL, BLACK = L.write, L.cw, L.WHITE5, L.ARMY_HEADS, L.LINEN, L.WHITE_WOOL, L.BLACK

SCARLET, CRIMSON, GOLD, SILVER = "#B3322A", "#8C1B2A", "#C9A24A", "#C8C8C2"
ROYAL, BUFF, YELLOW, GOSLING = "#2B4A8B", "#D9C08F", "#D8B23C", "#A3A862"
CONT_BLUE, RED_FACING, WHITE_FACING = "#2B4A8B", "#9E3B2F", "#EDE9DD"
ARMY_AFR = {**WHITE5, "pool_m06": 0.1, "pool_m07": 0.1, "pool_m08": 0.08, "pool_m11": 0.1}


def read(kind, pid):
    return json.load(open(os.path.join(SPECS, kind, f"{pid}.json"), encoding="utf-8"))


# ---------- outfit ----------

def officer_coat():
    """The regimental coat without cross belts or gaiters, plus a waist band and one epaulette on the right shoulder.
    Material groups (8 with the body and buttons, so budgetOverride maxMaterials 8): white (shirt, breeches, stockings, waistcoat),
    black (stock, hat), coat, facing (lapels, cuffs, collar), lace (epaulette), sash (waist band), buttons, body."""
    tints = {"waistcoat": WHITE_WOOL, "waistcoatNote": "white or buff waistcoat, regimental small clothes (G)", "waistcoatMat": "white",
             "coatMat": "coat", "beltsMat": "white", "coat": SCARLET,
             "coatNote": "officers' scarlet coat, finer cloth than the men's madder (section 3.4) [19][3]",
             "facing": ROYAL, "facingNote": "regimental facing colour (section 3.2, pool colourways)", "belts": WHITE_WOOL, "beltsNote": "unused"}
    notes = [
        "Coat: the regimental pattern of the men (section 3.1), fitted, lapelled, laced buttonholes not modelled; scarlet for British officers, the regulation blue for Continental ones (V [26][27]), white for French (V partial [26]); civil colours for militia officers and gentlemen, whose coat is their own [1]",
        "Marks of rank (section 3.4, 3.6 item 7): one epaulette on the right shoulder (battalion officers; grenadier officers wore one on each, not modelled), gold or silver lace at the colonel's choice (V [19]); the gorget, the sword and the sword-knot are not modelled",
        "Waist band: the British officer's crimson silk sash (V [19][3]); in black leather it is the sword belt of Continental officers and sergeants (G); for civil coats it is coat-coloured and reads as a plain band",
        "No cross belts: an officer wore a single shoulder belt for the sword (white or buff, V [19]); not modelled. No gaiters: stockings and shoes (officers wore boots or gaiters; G simplification)",
        "Hat: black cocked hat, hat lace not modelled (a second shell on the brim intersects it)",
    ]
    o = B.outfit("officer-coat", "Officer, sergeant and gentleman's coat, 1775 to 1783", "coat_regimental", "coat_facing", "belts_crossed", tints, notes, B.COCKED)
    gar = [x for x in o["garments"] if x["part"] not in ("gaiters", "belts")]
    gar.append({"id": "sash_waist", "part": "sash", "tint": CRIMSON, "r08": "section 3.4 Officers: crimson silk sash [19][3]", "material": "sash", "fabric": "wool_broadcloth"})
    gar.append({"id": "epaulette", "part": "epaulette", "tint": GOLD, "r08": "section 3.4 Officers: a single epaulette on the right shoulder, gold or silver at the colonel's choice [19][3]", "material": "lace", "fabric": "wool_broadcloth"})
    o["garments"] = gar
    caps = L.caps_for_hat_no_gaiters("british-line-infantry")

    def extend(c):
        sx = c.get("maxSelfIntersections")
        if sx is not None:
            sx.pop("belts", None)
            sx["sash"] = sx.get("sash", 600)
            sx["epaulette"] = sx.get("epaulette", 80)
    extend(caps)
    for pose in (caps.get("poses") or {}).values():
        extend(pose)
    caps["$comment"] = "ART-21: the battalion-company caps with no belts or gaiters entries and two guessed caps for the new overlay parts (sash 600, epaulette 80) until the first measured fit (tools/measure_fit_caps.py officer-coat)."
    o["fitGate"] = caps
    o["budgetOverride"] = {"$comment": "ART-21: the epaulette's metal lace and the sash need materials of their own; eight with the body and the brass buttons.", "maxMaterials": 8}
    return o


# ---------- pools ----------

def pool(pid, label, note, outfit, heads, colorways, hair="club", guarantees=None, base="hero_m"):
    write({"$comment": note + " Generated by tools/gen_character_backlog.py.", "id": pid, "label": label, "base": base, "outfit": outfit, "hair": hair,
           "heads": heads, "colorways": colorways, "guarantees": guarantees or [], "pins": []}, "pools")


def officer_cw(label, r08, coat, facing, lace, waist=WHITE_WOOL, sash="#1E1C1A", weight=1.0):
    return cw(label, r08, {"coat": coat, "facing": facing, "lace": lace, "white": waist, "sash": sash, "black": BLACK}, weight)


def pools_officers():
    # British officers: scarlet coat, facing by regiment (section 3.2), lace gold or silver (colonel's choice, G per regiment), crimson sash.
    def red(tag, facing, lace, weight, n):
        return f"cw-{tag}", officer_cw(f"{n}: scarlet coat, {facing[1]} facings", f"R-08 section 3.2 (1768 table, V [17][20]): {n} facing {facing[1]}; section 3.4: scarlet coat, gold or silver lace at the colonel's choice, lace colour a G; crimson sash [19]",
                                         SCARLET, facing[0], lace, sash=CRIMSON, weight=weight)
    rc = dict([
        red("4th", (ROYAL, "blue"), GOLD, 1.0, "4th (King's Own)"),
        red("5th", (GOSLING, "gosling green"), SILVER, 0.8, "5th"),
        red("10th", (YELLOW, "yellow"), GOLD, 1.0, "10th"),
        red("23rd", (ROYAL, "blue"), GOLD, 1.0, "23rd (Royal Welch Fusiliers)"),
        red("38th", (YELLOW, "yellow"), GOLD, 1.0, "38th"),
        red("43rd", (WHITE_FACING, "white"), SILVER, 0.9, "43rd"),
        red("47th", (WHITE_FACING, "white"), SILVER, 0.9, "47th"),
        red("52nd", (BUFF, "buff"), SILVER, 0.8, "52nd"),
        red("marines", (WHITE_FACING, "white"), GOLD, 0.8, "Marines"),
    ])
    pool("redcoat-officer", "British officers, 1775 to 1781 (scarlet, regimental facings, one epaulette, crimson sash)",
         "ART-21 pool for the archetype id redcoat-officer (M11, M12, M13, M19; 17 uses). Section 3.4: scarlet coat, gold or silver lace, one epaulette on the right shoulder, crimson sash; facings by regiment from the 1768 table (3.2). Heads of European descent (no source puts Black or Native men in a British officer's coat, ADR 0022 source rules). Gorget, sword-knot, laced buttonholes and the grenadier officer's second epaulette are not modelled.",
         "officer-coat", WHITE5, rc)

    # Continental officers: blue coat, facings by region (section 5.1), buff or white small clothes, gold or silver epaulette, black sword belt.
    def blue(tag, facing, lace, small, weight, region):
        return f"cw-{tag}", officer_cw(f"Blue coat, {facing[1]} facings ({region})", f"R-08 section 5.1, 1779 regulations (V [26][27]): blue coat, facings by region ({region}: {facing[1]}); small clothes white or buff (G); gold or silver epaulette by rank (G); sword belt in black leather (G)",
                                         CONT_BLUE, facing[0], lace, waist=small, weight=weight)
    cc = dict([
        blue("ne-white", (WHITE_FACING, "white"), SILVER, WHITE_WOOL, 1.4, "New England"),
        blue("ny-buff", (BUFF, "buff"), GOLD, "#E4DDC8", 1.0, "New York and New Jersey"),
        blue("pa-red", (RED_FACING, "red"), GOLD, WHITE_WOOL, 1.0, "Pennsylvania, Delaware, Maryland, Virginia"),
        blue("south-blue", (CONT_BLUE, "blue"), SILVER, "#E4DDC8", 0.6, "the Carolinas and Georgia"),
        ("cw-faded", officer_cw("Faded blue coat, buff facings", "Campaign wear: the blue lightened by sun and rain (R-23 section 3.7 B applies the same rule to British facings)", "#3E5273", BUFF, SILVER, waist="#DDD3B8", weight=0.7)),
    ])
    pool("continental-officer", "Continental officers, 1777 to 1783 (blue coats, facings by region)",
         "ART-21 pool for the archetype id continental-officer (M15, M17, M18, M19, M22, M23, M24; 22 uses). Section 5.1: 1775 to 1778 officers dressed in their own good coats or captured ones, the blue regulation coat came on 2 October 1779; the regional facings, small clothes and the lace metal are G. The long regimental cut of the men's coat with an epaulette and a sword belt; no sash (not a Continental officer's mark, G). Heads of European descent (the clubbed-hair library; no source in the research doc puts a Black or Native man in an officer's coat, ADR 0022).",
         "officer-coat", WHITE5, cc)

    # Continental sergeants: the same coat, the worsted epaulette, black sword belt.
    def sgt(tag, facing, label, weight):
        return f"cw-{tag}", officer_cw(label, "R-08 section 5.1 (blue coat V [26][27], facing by region); a worsted epaulette marks a non-commissioned officer (the British corporal's is on the right shoulder, V [19]; the Continental colour and side are not settled here, G); sword belt black (G)",
                                         CONT_BLUE, facing, "#D8D0B8", waist="#E4DDC8", weight=weight)
    sc = dict([sgt("white", WHITE_FACING, "Blue coat, white facings, worsted epaulette", 1.2), sgt("buff", BUFF, "Blue coat, buff facings, worsted epaulette", 1.0),
               sgt("red", RED_FACING, "Blue coat, red facings, worsted epaulette", 1.0),
               ("cw-faded", officer_cw("Faded blue coat, plain facings, worsted epaulette", "Mixed or worn coat of 1777 to 1779 (R-08 section 5.1) [26]", "#3E4F73", "#3E4F73", "#D8D0B8", waist="#DDD6C4", weight=0.8))])
    pool("continental-sergeant", "Continental sergeants, 1777 to 1783 (blue coats, worsted epaulette)",
         "ART-21 pool for the archetype id continental-sergeant (M17, M20). The officer outfit's cut (long regimental coat, no cross belts: a sergeant carried a halberd or sword, V [19] for the British pattern) with a worsted epaulette and a black sword belt as the mark; Continental sergeants' dress is not in the research doc beyond the 1779 coat, so the marks are G.",
         "officer-coat", ARMY_AFR, sc, hair="natural")

    # French officers: white coat, regimental facings (G), silver or gold lace.
    fc = {
        "cw-white-red": officer_cw("White coat, red facings", "R-08 section 5.3: white coat (V [26][29]); the regimental facing is unconfirmed (G); lace metal G", "#E4DECF", "#B43A33", SILVER, weight=1.2),
        "cw-white-blue": officer_cw("White coat, blue facings", "As above; Royal Deux-Ponts likely blue (inference, search only)", "#E4DECF", "#2B4A8B", GOLD, weight=0.9),
        "cw-white-black": officer_cw("White coat, black facings", "As above; Bourbonnais black is unconfirmed (G)", "#E4DECF", "#2A2622", SILVER, weight=0.7),
    }
    pool("french-officer", "French officers, 1781 (white coats)",
         "ART-21 pool for the archetype id french-officer (M23). White coat with regimental facings (G, section 5.3); an epaulette and a black sword belt; no bearskin or sash. Heads of European descent.",
         "officer-coat", WHITE5, fc)

    bc = {
        "cw-blue-yellow": officer_cw("Blue coat, yellow facings", "R-08 section 5.2: blue coat in the Prussian style for Brunswick (V [26][28]); facings not obtained, G", "#2A3C66", YELLOW, SILVER, weight=1.0),
        "cw-blue-white": officer_cw("Blue coat, white facings", "As above, facing a G", "#2A3C66", WHITE_FACING, SILVER, weight=0.8),
    }
    pool("brunswick-officer", "Brunswick officers, 1777 (blue coats)",
         "ART-21 pool for the archetype id brunswick-officer (M17). Same colours as the brunswick-grenadier pool (G), with the epaulette and a black sword belt; no miter cap, sash or gorget. Heads of European descent.",
         "officer-coat", WHITE5, bc)

    # Militia officers and gentlemen: their own coats, so the rank mark and the band take the coat's colour.
    def civil(tag, label, coat, small, weight, r08):
        return f"cw-{tag}", officer_cw(label, r08, coat, coat, coat, waist=small, sash=coat, weight=weight)
    mc = dict([
        civil("brown", "Brown homespun coat", "#6B5239", "#CBBFA3", 1.3, "R-08 section 1.1, 1.3: brown wool frock coat, buff or linen small clothes (V [1][5])"),
        civil("blue", "Blue wool coat", "#3E4F73", "#DDD6C4", 1.3, "R-08 section 1.1: blue homespun or imported cloth (V [1])"),
        civil("grey", "Grey wool coat", "#7A7870", "#CBBFA3", 0.8, "R-08 section 1.1: grey (V [1])"),
        civil("green", "Green coat", "#4A6B3F", "#D9C08F", 0.4, "R-08 section 1.1 palette (G shade)"),
        civil("dark", "Dark coat, buff small clothes", "#3F3127", "#D9C08F", 0.6, "R-08 section 1.1: a better coat of dark broadcloth (V [1])"),
    ])
    pool("militia-officer", "Militia officers, 1775 to 1780 (their own coats)",
         "ART-21 pool for the archetype id militia-officer (M13 Breed's Hill, M16 Oriskany). A militia officer wore no uniform (R-08 section 1; Prescott in his banyan, Herkimer in his own clothes): a civil coat with the regimental cut, the rank mark and the band in the coat's colour, a cocked hat. Gorget, sash and sword not modelled. Heads of European descent, natural hair.",
         "officer-coat", WHITE5, mc, hair="natural")

    gc = dict([
        civil("indigo", "Dark blue broadcloth, buff small clothes", "#26304A", "#D9C08F", 1.2, "R-08 section 2: merchant and gentleman, silk or fine wool coat, matched small clothes, colours by taste (V [1])"),
        civil("plum", "Plum coat, white small clothes", "#4B2E3F", "#EDE9DD", 0.8, "R-08 section 2: colours by taste (V [1]); plum (G shade)"),
        civil("green", "Bottle-green coat, buff small clothes", "#2F4A3A", "#D9C08F", 0.8, "R-08 section 2: colours by taste (V [1]); green (G shade)"),
        civil("black", "Black coat, white small clothes", "#2A2622", "#EDE9DD", 0.7, "R-08 section 2: black for lawyers, clergy and the sober (V [1])"),
        civil("chestnut", "Chestnut brown coat, buff small clothes", "#5A3A28", "#D9C08F", 1.0, "R-08 section 2 (V [1])"),
        civil("grey", "Grey wool coat, white small clothes", "#7A7870", "#EDE9DD", 0.6, "R-08 section 2 (V [1])"),
    ])
    pool("civilian-gentleman", "Merchants and gentlemen, 1770s to 1780s (matched fine-cloth coats)",
         "ART-21 pool for the archetype id civilian-gentleman (M10, M14, M22; 10 uses). R-08 section 2 and 9.1: wig or queue, fine coat, waistcoat and breeches in colours by taste, silver buckles, cane. The officer outfit's coat with every mark in the coat's colour and a cocked hat: no lace, no buckles, no wig (queue hair, the head hair stands for it). Heads of European descent; hair clubbed.",
         "officer-coat", WHITE5, gc)


def pools_arms():
    # Artillery: the RA outfit in Continental colours (blue coat faced scarlet, yellow buttons; R-08 5.1 'artillery blue faced scarlet', 'artillery yellow').
    ac = {
        "cw-blue-scarlet": cw("Blue coat, scarlet facings, yellow buttons", "R-08 section 5.1, 1779 regulations: artillery blue faced scarlet, artillery buttons yellow (V [26][27]); the lace and hat tape take the coat's colour (the British yellow worsted lace is not Continental)",
                              {"coat": CONT_BLUE, "facing": "#C8302A", "lace": CONT_BLUE, "white": WHITE_WOOL, "black": BLACK}, 1.5),
        "cw-faded": cw("Faded blue coat, scarlet facings", "Campaign wear: dye lightened by sun and rain",
                       {"coat": "#3E5273", "facing": "#B0362F", "lace": "#3E5273", "white": "#DDD6C4", "black": BLACK}, 0.8),
    }
    pool("continental-artillery", "Continental artillery, 1779 to 1783 (blue coat, scarlet facings)",
         "ART-21 pool for the archetype id continental-artillery (M20 Camden, M24). The british-gunner outfit (long coat, half-lapels, spatterdashes, cocked hat) in Continental colours: blue faced scarlet with yellow buttons (V [26][27]); a stand-in for the cut, which the research does not give (G). Heads of the slice faces.",
         "british-gunner", ARMY_AFR, ac, hair="natural")


def pools_light():
    # The light-infantry outfit has one shared group `red` for coat and waistcoat, plus `facing`, `white`, `black`.
    dc = {
        "cw-white": cw("White short coat", "Washington's 3rd Continental Light Dragoons at Cowpens, white coats (Fleming's plates, m22-cowpens.md; CW not green, which is the Legion's); the facing colour is not documented (G); short coat, leather cap (R-08 section 5.1: dragoons in felt or black leather caps)",
                       {"red": "#E4DECF", "facing": "#E4DECF", "white": "#CBBFA3", "black": BLACK}, 1.0),
        "cw-white-soiled": cw("Soiled white short coat", "Campaign wear on undyed wool", {"red": "#CFC8B4", "facing": "#CFC8B4", "white": "#C2B795", "black": "#2A2622"}, 0.6),
        "cw-blue-white": cw("Blue short coat, white facings", "R-08 section 5.1, 1779 regulations: light dragoons blue faced white (V [26][27])", {"red": CONT_BLUE, "facing": WHITE_FACING, "white": "#CBBFA3", "black": BLACK}, 0.5),
    }
    pool("continental-dragoon", "Continental light dragoons, 1780 to 1781 (white short coats, leather caps)",
         "ART-21 pool for the archetype id continental-dragoon (M22, the 3rd Dragoons under William Washington; mounted). The british-light-infantry outfit: short coat, buff-white small clothes, black slings, leather cap; the dragoon helmet with its crest is not modelled, the leather cap stands in (G). The coat and the waistcoat share one colour. Heads of the slice faces.",
         "british-light-infantry", WHITE5, dc, hair="natural")
    lc = {
        "cw-green": cw("Green short jacket", "m22-cowpens.md and Fleming: the British Legion dragoons wore green coats; the facing is not documented, so it is self-coloured (G); leather cap or helmet stand-in",
                       {"red": "#3E5A3B", "facing": "#3E5A3B", "white": "#CBBFA3", "black": BLACK}, 1.4),
        "cw-green-faded": cw("Faded green short jacket", "Sun-faded dye (R-23 section 3.7 B applies the same rule to British facings)", {"red": "#566B4C", "facing": "#566B4C", "white": "#C2B795", "black": "#2A2622"}, 0.7),
    }
    pool("british-dragoon", "British Legion dragoons, 1781 (green short jackets)",
         "ART-21 pool for the archetype id british-dragoon (M22, the Legion). The british-light-infantry outfit in green; the Legion's helmet and crest are not modelled, the leather cap stands in; the 17th Light Dragoons are not drawn (no source in the research doc). Heads of European descent.",
         "british-light-infantry", WHITE5, lc, hair="natural")
    pool("british-dragoon-officer", "British Legion officer (Tarleton), 1781 (green short jacket)",
         "ART-21 pool for the archetype id british-dragoon-officer (M22, Tarleton at 25 m or more, mounted). The Legion dragoon's green short jacket, no officer marks (the sash, lace and epaulette are below the 25 m resolution). Heads of European descent.",
         "british-light-infantry", {"pool_m01": 1.0, "pool_m02": 1.0, "pool_m04": 1.0}, {"cw-green": lc["cw-green"]}, hair="natural")
    li = {
        "cw-blue-white": cw("Blue short coat, white facings", "R-08 section 5.1, 1779 regulations: blue regimental coat, white for New England (V [26][27]); the waistcoat takes the coat's colour on this outfit (G); leather cap",
                            {"red": CONT_BLUE, "facing": WHITE_FACING, "white": "#E9E5D6", "black": BLACK}, 1.4),
        "cw-blue-buff": cw("Blue short coat, buff facings", "R-08 section 5.1: New York and New Jersey buff (V [26][27])", {"red": CONT_BLUE, "facing": BUFF, "white": "#E9E5D6", "black": BLACK}, 1.0),
        "cw-blue-red": cw("Blue short coat, red facings", "R-08 section 5.1: Pennsylvania to Virginia red (V [26][27])", {"red": CONT_BLUE, "facing": RED_FACING, "white": "#E9E5D6", "black": BLACK}, 0.8),
        "cw-faded": cw("Faded blue short coat, white facings", "Siege wear", {"red": "#3E5273", "facing": "#DDD6C4", "white": "#DDD6C4", "black": "#2A2622"}, 0.6),
    }
    pool("continental-light-infantry", "Continental light infantry, 1780 to 1783 (blue short coats, leather caps)",
         "ART-21 pool for the archetype id and the role outfit id continental-light-infantry (M23 and M24 player role; groups of Gimat's and Hamilton's battalions). The british-light-infantry outfit in Continental colours; plume, cap plate and the white waistcoat are not modelled. Heads of the slice faces, army mix.",
         "british-light-infantry", ARMY_AFR, li, hair="natural")


def pools_line():
    line = read("pools", "redcoat-line-infantry")
    # Grenadiers: the battalion coat, wings and bearskin not modelled (cocked hat stands in). All the Lexington and Breed's Hill regiments.
    def g(tag, facing, n, w):
        return f"cw-{tag}", cw(f"{n}: red coat, {facing[1]} facings", f"R-08 section 3.2: {n} facing {facing[1]} (1768 table, V [17][20]); grenadier wings (six loops of lace) and the bearskin cap are not modelled (G stand-in: cocked hat)", {"coat": "#9E3B2F", "facing": facing[0]}, w)
    gc = dict([g("4th", (ROYAL, "blue"), "4th", 1.0), g("5th", (GOSLING, "gosling green"), "5th", 0.8), g("10th", (YELLOW, "yellow"), "10th", 1.0), g("23rd", (ROYAL, "blue"), "23rd", 1.0),
               g("38th", (YELLOW, "yellow"), "38th", 1.0), g("43rd", (WHITE_FACING, "white"), "43rd", 0.9), g("47th", (WHITE_FACING, "white"), "47th", 0.9),
               g("52nd", (BUFF, "buff"), "52nd", 0.8), g("marines", (WHITE_FACING, "white"), "Marines", 0.8)])
    pool("redcoat-grenadier", "British grenadier companies, 1775 to 1781 (battalion coat; wings and bearskin not modelled)",
         "ART-21 pool for the archetype id redcoat-grenadier (M11, M13, M19). Stand-in on the battalion outfit: the grenadier's marks are the bearskin cap (12 in, black, King's crest) and the red wings with six loops of lace (R-08 section 3.3, V [18][3]), neither modelled yet; the cocked hat stands in. Heads of European descent.",
         "british-line-infantry", line["heads"], gc)
    dr = {
        "cw-royal": cw("Royal regiment drummer: red coat, blue facings", "R-08 section 3.4: royal regiments (4th, 18th, 23rd) drummers wear red coats faced and lapelled blue with royal lace (V [18][19]); the lace is not modelled", {"coat": "#9E3B2F", "facing": ROYAL}, 1.0),
        "cw-yellow": cw("Drummer: yellow coat, red facings", "R-08 section 3.4: regiments with a facing colour other than red: a coat in the facing colour faced and lapelled red (V [18][19]); the 10th and the 38th (yellow)", {"coat": YELLOW, "facing": "#9E3B2F"}, 1.0),
        "cw-white": cw("Drummer: white coat, red facings", "R-08 section 3.4: red-faced regiments wear white coats faced red (V [18][19]); also the Marines' drummer in a white-faced corps takes a red coat (not drawn)", {"coat": "#EDE9DD", "facing": "#9E3B2F"}, 0.4),
    }
    pool("redcoat-drummer", "British drummers, 1775 (reversed coats)",
         "ART-21 pool for the archetype id redcoat-drummer (M11, one drummer). Reversed colours (R-08 section 3.4, V [18][19]) on the battalion outfit; the bearskin cap, royal lace and the drum are not modelled here (the drum is a prop). Heads of European descent.",
         "british-line-infantry", line["heads"], dr)
    sg = {
        "cw-mock-scarlet": cw("Mock scarlet coat, white lapels", "R-08 section 3.4 Sergeants: 'mock scarlet' coat, buttonholes of white braid, silver-laced hat (V [2][19]); mock scarlet is a duller red than the officer's, madder-brown; braid and hat lace not modelled", {"coat": "#A8452F", "facing": "#EDE9DD"}, 1.0),
    }
    pool("redcoat-sergeant", "British sergeants, 1775 (mock scarlet)",
         "ART-21 pool for the archetype id redcoat-sergeant (M10 registry). Battalion outfit in mock scarlet; the halberd is a loadout item. Heads of European descent.",
         "british-line-infantry", line["heads"], sg)


def pools_misc():
    cp = read("pools", "continental-private")
    pool("continental-line", "Continental line infantry, 1781 (blue coats)",
         "ART-21 pool for the archetype id continental-line (M23, one actor). The same outfit and colourways as continental-private without the mission guarantees. Heads of the slice faces, army mix.",
         "continental-worn", ARMY_HEADS, {k: cp["colorways"][k] for k in ("cw-blue-1779", "cw-faded-blue", "cw-brown", "cw-grey")}, hair="natural")

    # Winter militia: the knee-length frock stands in for the great coat; the cocked hat stands in for a round hat.
    def w(tag, label, coat, r08, weight, white=LINEN):
        return f"cw-{tag}", cw(label, r08, {"coat": coat, "white": white, "black": "#2A2622"}, weight)
    wc = dict([
        w("brown", "Brown wool great coat", "#6B5239", "R-08 section 1.1 (palette): brown homespun, the commonest cold-weather coat; the great coat was worn by men who owned one (V [1])", 1.4),
        w("grey", "Grey wool great coat", "#7A7870", "R-08 section 1.1: grey wool (V [1])", 1.0),
        w("blue", "Blue wool great coat", "#3E4F73", "R-08 section 1.1: blue homespun (V [1])", 1.0),
        w("dark", "Dark brown great coat", "#4A3A2C", "Weathered and greased wool (G shade)", 0.6),
        w("drab", "Drab great coat, white small clothes", "#8A7B62", "R-08 section 1.1: 'cloth colour' (V [1])", 0.7, white="#E9E5D6"),
    ])
    mm = read("pools", "militia-man")
    pool("militia-winter", "Militia in winter dress, Cowpens 17 January 1781 (great coats)",
         "ART-21 pool for the archetype id militia-winter (M22 Cowpens, the camp and the line). R-08 section 1.1 and 2: wool great coats, mittens and woollen caps in the cold (V [1]). The knee-length frock of the hunting-shirt outfit stands in for the great coat (no collar cape); the cocked hat stands in for a round hat or a woollen cap; the cross belts carry the cartridge box. Heads of the militia-man library.",
         "hunting-shirt", mm["heads"], wc, hair="natural")

    # Sailors on the farmer outfit: waistcoat as the jacket, canvas slop breeches, bare or grey stockings; the jacket and the knit cap are not modelled.
    def s(tag, label, shirt, waist, breeches, stock, r08, weight):
        return f"cw-{tag}", cw(label, r08, {"shirt": shirt, "waistcoat": waist, "breeches": breeches, "stockings": stock}, weight)
    sc = dict([
        s("blue", "Blue jacket, canvas trousers", "#E9E5D6", "#2E3F66", "#C9BFA3", "#8B8A84", "R-08 section 5.5: short jacket, often blue (dark indigo #2E3F66), trousers of sailcloth or slops, white or checked shirt (V [1][13][14], details search only); shown as the waistcoat layer", 1.3),
        s("check", "Check shirt, canvas trousers", "#7F93B5", "#CBBFA3", "#C9BFA3", "#8B8A84", "R-08 section 5.5: a checked shirt (blue and white) (V [1])", 1.0),
        s("red", "Red waistcoat, white trousers", "#E9E5D6", "#9E3B2F", "#DCD5C3", "#8B8A84", "R-08 section 5.5: waistcoat, trousers or slops (search only [37])", 0.6),
        s("striped", "Striped waistcoat, grey breeches", "#E9E5D6", "#5E6E8E", "#8B8A84", "#6E5A44", "Copley's Watson and the Shark shows a range of seamen's clothing (V [1])", 0.6),
        s("tarred", "Dark jacket, tarred trousers", "#CBBFA3", "#3F3127", "#4A4036", "#5A5148", "R-08 section 5.5: tarred round hat and slops, old sailcloth (V [13]); darker for the dockhand", 0.5),
    ])
    pool("sailor", "Sailors and dockhands, 1770s (jacket and trousers as the waistcoat layer)",
         "ART-21 pool for the archetype id sailor (M10, M14; 7 uses). R-08 section 5.5: check or white shirt, short jacket, trousers or slops, neckerchief, tarred round hat or knit cap. The farmer outfit's layers stand in (shirt, waistcoat as the jacket, breeches as trousers); the knit cap, jacket skirts and neckerchief are not modelled; no hat. Heads of the civilian-farmer library.",
         "male-civilian-farmer", read("pools", "civilian-farmer")["heads"], sc, hair="natural")

    fm = read("pools", "civilian-farmer")
    ar = {k: v for k, v in fm["colorways"].items()}
    ar["cw-leather"] = cw("Leather-brown breeches, linen shirt", "R-08 section 2 Artisan: leather bib apron, shirt sleeves rolled, woollen cap (V [1]); the leather breeches here stand in for the apron, which is not modelled", {"shirt": "#E9E5D6", "waistcoat": "#6B5239", "breeches": "#5A3F2A", "stockings": "#8B8A84"}, 1.0)
    pool("civilian-artisan", "Artisans and tradesmen, 1770s to 1780s (shirt, waistcoat, breeches)",
         "ART-21 pool for the archetype id civilian-artisan (M10, M18, M19, M21, M24; 10 uses). The farmer outfit and its colourways (R-08 section 2: the base garments are the same); the leather apron and the woollen cap are not modelled (G). Heads of the civilian-farmer library.",
         "male-civilian-farmer", fm["heads"], ar, hair="natural")

    wa = read("pools", "woman-with-army")
    wk = {k: wa["colorways"][k] for k in ("cw-brown-gown", "cw-linsey", "cw-check-apron", "cw-grey-gown", "cw-natural")}
    pool("civilian-woman-working", "Working women, 1770s to 1780s (shift, gown, apron, kerchief, cap)",
         "ART-21 pool for the archetype id civilian-woman-working (M10, M18, M19, M24; 6 uses). The woman-with-army outfit and its working colourways (R-08 section 4, V [25][4]); the cloak and bonnet are not modelled. Heads pool_f01 to pool_f03.",
         "woman-with-army", wa["heads"], wk, hair="natural", base="hero_f")
    mw = {
        "cw-blue-best": cw("Blue worsted gown, white apron", "R-08 section 4.2: better cloth, blue or scarlet worsted gown, linen apron (V [25][1])", {"gown": "#4A6798", "petticoat": "#E9E5D6", "apron": "#EDE9DD", "linen": "#EDE9DD"}, 1.2),
        "cw-scarlet": cw("Scarlet gown, white apron", "R-08 section 4.2: scarlet (V [25][1])", {"gown": "#9E3B2F", "petticoat": "#E9E5D6", "apron": "#EDE9DD", "linen": "#EDE9DD"}, 0.8),
        "cw-brown-best": cw("Brown gown, quilted blue petticoat", "R-08 section 4.2: quilted petticoat (V [25])", {"gown": "#7A5C3F", "petticoat": "#34446A", "apron": "#EDE9DD", "linen": "#EDE9DD"}, 1.0),
        "cw-black": cw("Black gown, white apron", "R-08 section 4.2: black for the sober and widowed (V [25][1])", {"gown": "#2A2622", "petticoat": "#8B8A84", "apron": "#EDE9DD", "linen": "#EDE9DD"}, 0.5),
    }
    pool("civilian-woman-middling", "Middling and town women, 1770s to 1780s (better cloth)",
         "ART-21 pool for the archetype id civilian-woman-middling (M24). The woman-with-army outfit in better cloth (R-08 section 4.2, V [25][1]): the bonnet, fan and quilted petticoat pattern are not modelled. Heads pool_f01 to pool_f03.",
         "woman-with-army", wa["heads"], mw, hair="natural", base="hero_f")


def main():
    write(officer_coat(), "outfits")
    pools_officers()
    pools_arms()
    pools_light()
    pools_line()
    pools_misc()


if __name__ == "__main__":
    main()
