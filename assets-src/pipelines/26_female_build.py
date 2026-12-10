"""26_female_build.py: women's garments (ART-08): skirts, body-region bodices and shifts, a linen cap.

Runs headless, like 25:
  blender -b --factory-startup -noaudio --python-exit-code 1 \
      --python assets-src/pipelines/26_female_build.py -- --id petticoat_f [--no-render] [--draft]

This is 25_coat_build.py with extra procedural kinds. Rather than fork a 2,000-line file (and re-run every coat when it
changes), the script reads 25's text, renames its build_procedural, splices common/femalegen.py in front of
render_preview, passes the extra arguments to the call and runs the result as __main__. Inputs, outputs, MHCLO
writing and the state record are 25's, so a garment spec with "builder": "female" is a 25 spec whose
procedural.kind is one of the kinds in femalegen.py (skirt, body_region, lappet_cap)."""

import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
SRC25 = os.path.join(HERE, "25_coat_build.py")
GEN = os.path.join(HERE, "common", "femalegen.py")

src = open(SRC25, encoding="utf-8").read()
inject = open(GEN, encoding="utf-8").read()

CALL = "obj, fit_info = build_procedural(spec, co, lm, tile_cm)"
DEF = "def build_procedural(spec, co, lm, tile_cm):"
MARK = "def render_preview("
for needle in (CALL, DEF, MARK):
    if src.count(needle) != 1:
        raise RuntimeError(f"26_female_build: expected one occurrence of {needle!r} in 25_coat_build.py, found {src.count(needle)}")
src = src.replace(CALL, "obj, fit_info = build_procedural(spec, co, lm, tile_cm, basemesh=basemesh, bp=bp, body_bvh=body_bvh)")
src = src.replace(DEF, "def _build_procedural_25(spec, co, lm, tile_cm):")
src = src.replace(MARK, inject + "\n\n\n" + MARK, 1)

# the review renders frame the head for headwear only (25 assumes every procedural garment is a hat)
HEAD_ONLY = 'method == "procedural" and spec["procedural"]["kind"] in ("cocked_hat", "light_cap", "lappet_cap"))'
if src.count('method == "procedural")') < 1:
    raise RuntimeError("26_female_build: render_preview calls not found")
src = src.replace('method == "procedural")', HEAD_ONLY)

g = {"__name__": "__main__", "__file__": SRC25}
sys.argv[0] = SRC25
exec(compile(src, SRC25, "exec"), g)
