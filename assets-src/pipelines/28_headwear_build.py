"""28_headwear_build.py: rigid period headwear of the outfits (ART-07, 2026-12-15): 25_coat_build.py plus the kinds of common/headwear.py
(`grenadier_cap` with parts body and plate, `dragoon_helmet` with parts body and crest).

A fork of 25 (the same source injection 26 and 27 use) so that editing headwear.py never re-runs a coat, women's or breech garment. A garment spec with
"builder": "headwear" is a 25 spec with method "procedural" and one of those kinds (any 25 kind still works). Runs headless like 25:
  blender -b --factory-startup -noaudio --python-exit-code 1 --python assets-src/pipelines/28_headwear_build.py -- --id cap_grenadier [--no-render]
"""

import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
SRC25 = os.path.join(HERE, "25_coat_build.py")
GEN = os.path.join(HERE, "common", "headwear.py")

src = open(SRC25, encoding="utf-8").read()
inject = open(GEN, encoding="utf-8").read()

CALL = "obj, fit_info = build_procedural(spec, co, lm, tile_cm)"
DEF = "def build_procedural(spec, co, lm, tile_cm):"
MARK = "def render_preview("
for needle in (CALL, DEF, MARK):
    if src.count(needle) != 1:
        raise RuntimeError(f"28_headwear_build: expected one occurrence of {needle!r} in 25_coat_build.py, found {src.count(needle)}")
src = src.replace(CALL, "obj, fit_info = build_procedural(spec, co, lm, tile_cm, basemesh=basemesh, bp=bp, body_bvh=body_bvh)")
src = src.replace(DEF, "def _build_procedural_25(spec, co, lm, tile_cm):")
src = src.replace(MARK, inject + "\n\n\n" + MARK, 1)

# the review renders frame the head for headwear only (25 assumes every procedural garment is a hat)
HEAD_ONLY = 'method == "procedural" and spec["procedural"]["kind"] in ("cocked_hat", "light_cap", "grenadier_cap", "dragoon_helmet"))'
if src.count('method == "procedural")') < 1:
    raise RuntimeError("28_headwear_build: render_preview calls not found")
src = src.replace('method == "procedural")', HEAD_ONLY)

g = {"__name__": "__main__", "__file__": SRC25}
sys.argv[0] = SRC25
exec(compile(src, SRC25, "exec"), g)
