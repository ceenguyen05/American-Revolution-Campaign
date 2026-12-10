"""gen_british_pools.py: writes specs/pools/redcoat-*.json (ART-07). Idempotent.

  python assets-src/pipelines/tools/gen_british_pools.py

Three pools with the registry ids of src/missions/data/registries.ts: redcoat-line-infantry (battalion companies:
Percy's brigade, the 4th, 23rd, 47th and Marines), redcoat-light-infantry (the flank companies of Smith's column,
ten corps, the 23rd's pinned to the Hughes file, ADR 0012 S-33) and redcoat-gunner. The heads are the five
pool faces of European descent, as no source puts Black or Native men in a regular's coat at these actions
(ADR 0022 source rules); a regiment's colourway is the facing colour (R-08 section 3.2); lace and the button
number are not modelled. Facing colours are R-08 palette values."""

import json
import os

HERE = os.path.dirname(os.path.abspath(__file__))
POOLS = os.path.join(os.path.dirname(HERE), "specs", "pools")

BLUE, GOSLING, GOSLING_WORN, YELLOW, WHITE, BUFF = "#2B4A8B", "#A3A862", "#B4B67A", "#D8B23C", "#EDE9DD", "#D9C08F"
RED = "#9E3B2F"

HEADS = {"pool_m01": 1.0, "pool_m02": 1.0, "pool_m03": 0.8, "pool_m04": 1.0, "pool_m05": 1.0}

# id: (label, facing colour, weight, r08 note)
LINE_CORPS = {
    "cw-4th": ("4th (King's Own): blue facings, wide blue lace", BLUE, 1.0, "4th Foot: blue (royal) facings; battalion companies with Percy [17][20]; lace is not modelled"),
    "cw-23rd": ("23rd (Royal Welch Fusiliers): blue facings", BLUE, 1.0, "23rd Foot: blue (royal) facings; 218 battalion-company men with Percy [15][17][18]; lace (yellow, wide blue, red) not modelled; the fusilier bearskin cap is the grenadier company's, so the battalion company wears the cocked hat"),
    "cw-47th": ("47th: white facings", WHITE, 1.0, "47th Foot: white facings; battalion with Percy [17][20]; lace not modelled"),
    "cw-marines": ("1st Marine Battalion: white facings (G)", WHITE, 0.9, "Marines: red coat, white facings (G, not in the Curtis table); 1st Battalion with Percy [LC 1][16]"),
}
LIGHT_CORPS = {
    "cw-23rd": ("23rd (Royal Welch Fusiliers) light company: blue facings", BLUE, 1.4, "23rd Foot light company (35 men with Smith): blue (royal) facings; the Hughes file (ADR 0012 S-33) [15][17][20]"),
    "cw-4th": ("4th light company: blue facings", BLUE, 1.0, "4th Foot light company with Smith [17][LC 1]"),
    # R-23 (uniforms-and-clothing.md section 3.7 B): gosling green, a pale yellowish green #A3A862, never darker than #8E9650; the sun-faded
    # look toward #B4B67A is a second colourway so the company is not one flat tone (weights 0.75 + 0.25 keep the 5th at one share)
    "cw-5th": ("5th light company: gosling green facings", GOSLING, 0.75, "5th Foot: facing 'Goslin geen' (gosling green) #A3A862, white lining and small clothes, lace white with two red stripes (not modelled); R-23 section 3.7 B, never darker than #8E9650 [17]"),
    "cw-5th-worn": ("5th light company: faded gosling green facings", GOSLING_WORN, 0.25, "5th Foot: the sun-faded gosling green #B4B67A (R-23 section 3.7 B: period dyes faded and ran, one name covers yellowish to grey-green) [17]"),
    "cw-10th": ("10th light company: yellow facings", YELLOW, 1.0, "10th Foot: yellow facings; Smith's own regiment [17][LC 8]"),
    "cw-18th": ("18th light company: blue facings", BLUE, 0.4, "18th (Royal Irish): blue facings; an odd company only (Incorporated Corps) [15][17]"),
    "cw-38th": ("38th light company: yellow facings", YELLOW, 1.0, "38th Foot: yellow facings; 43 light-company names [17][23]"),
    "cw-43rd": ("43rd light company: white facings", WHITE, 1.0, "43rd Foot: white facings [17][20]"),
    "cw-47th": ("47th light company: white facings", WHITE, 1.0, "47th Foot: white facings, light company with Smith [17][LC 1]"),
    "cw-52nd": ("52nd light company: buff facings", BUFF, 1.0, "52nd Foot: buff facings [17]"),
    "cw-marines": ("Marines light company: white facings (G)", WHITE, 0.8, "Marines flank companies under Pitcairn: white facings (G) [LC 1][16]"),
}


def line_cw(facing, wt, label, r08):
    return {"weight": wt, "label": label, "r08": r08,
            "parts": {"coat": RED, "facing": facing}}


def light_cw(facing, wt, label, r08):
    return {"weight": wt, "label": label, "r08": r08,
            "parts": {"red": RED, "facing": facing}}


def write(spec):
    path = os.path.join(POOLS, f"{spec['id']}.json")
    text = json.dumps(spec, indent=2) + "\n"
    old = open(path, encoding="utf-8").read() if os.path.exists(path) else None
    if old != text:
        with open(path, "w", encoding="utf-8", newline="\n") as fh:
            fh.write(text)
    print(("wrote " if old != text else "same  ") + path)


def main():
    write({
        "$comment": "ART-07 pool for the archetype id redcoat-line-infantry (SLICE_CHARACTERS; M12 g-percy: the 4th, 47th, Marines and 23rd battalion companies, R-08 section 2 and 3.2). One colourway per regiment, by facing colour (R-08 section 3.2); the five pool faces of European descent (no source puts Black men in these ranks at the slice actions, ADR 0022 source rules). Lace stripes, the button number and the white hat binding are not modelled. Colourway parts are the outfit's material groups: coat, facing (facing and collar), and for the light company red (coat and waistcoat); the white and black groups keep the outfit tint (the hero tier allows 6 materials). Generated by tools/gen_british_pools.py.",
        "id": "redcoat-line-infantry",
        "label": "British regulars, battalion company, April 1775 (Percy's brigade)",
        "base": "hero_m",
        "outfit": "british-line-infantry",
        "hair": "club",
        "heads": HEADS,
        "colorways": {k: line_cw(f, w, l, n) for k, (l, f, w, n) in LINE_CORPS.items()},
        "guarantees": [],
        "pins": [],
    })
    write({
        "$comment": "ART-07 pool for the archetype id redcoat-light-infantry (SLICE_CHARACTERS; M10 and M11 light companies, M12 g-light-column, g-light-flank, the sergeant and Privates Roberts and Jones). One colourway per corps with a light company in Smith's column (R-08 section 2 and 3.2); the 23rd's carries the highest weight and is pinned to the Hughes file (ADR 0012 S-33: 23rd light-company variant). Short coat, red waistcoat, black slings, leather cap (R-08 section 3.3). Lace, the plate and the feather are not modelled. Generated by tools/gen_british_pools.py.",
        "id": "redcoat-light-infantry",
        "label": "British light companies, April 1775 (Smith's column)",
        "base": "hero_m",
        "outfit": "british-light-infantry",
        "hair": "plait",
        "heads": HEADS,
        "colorways": {k: light_cw(f, w, l, n) for k, (l, f, w, n) in LIGHT_CORPS.items()},
        "guarantees": [],
        "pins": [
            {"actor": a, "missions": ["a4-north-bridge"], "head": h, "colorway": "cw-23rd", "reserve": False,
             "note": "A file of the 23rd Foot light company with Hughes (ADR 0012 S-33; invented privates, pool faces)"}
            for a, h in (("pte-roberts", "pool_m04"), ("pte-jones", "pool_m05"), ("sergeant", "pool_m03"))
        ],
    })
    write({
        "$comment": "ART-07 pool for the archetype id redcoat-gunner (SLICE_CHARACTERS; M12 g-percy-guns, the two six-pounder crews). ART-16 (R-23, uniforms-and-clothing.md section 3.7 A): dark blue coat #26407A with scarlet #C8302A collar, cuffs, half-lapels and lining, yellow worsted lace and hat tape, white waistcoat and breeches, black spatterdashes, plain brass buttons; the lace, tape and lining are fixed in the outfit, the pool tints the two groups coat and facing. The five pool faces of European descent. Generated by tools/gen_british_pools.py.",
        "id": "redcoat-gunner",
        "label": "Royal Artillery gunners, April 1775 (Percy's two six-pounders)",
        "base": "hero_m",
        "outfit": "british-gunner",
        "hair": "club",
        "heads": HEADS,
        "colorways": {
            "cw-ra": {"weight": 1.0, "label": "Royal Artillery: blue coat, scarlet facings", "r08": "R-23 section 3.7 A: dark blue wool #26407A, scarlet #C8302A collar, cuffs, short lapels and lining; yellow worsted lace #D8B23C; white small clothes; black spatterdashes [48][17][49]",
                      "parts": {"coat": "#26407A", "facing": "#C8302A"}},
        },
        "guarantees": [],
        "pins": [],
    })


if __name__ == "__main__":
    main()
