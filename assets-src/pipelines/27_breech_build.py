"""27_breech_build.py: the breechcloth flaps of the M1 Lenape kit (ART-25): 26_female_build.py plus the `flap` kind of common/breechgen.py.

A fork of 26 so that editing femalegen.py never re-runs the women's garments. A garment spec with "builder": "breech" is a 25 spec whose procedural.kind is `flap`
(or any kind femalegen supports). Runs headless like 25:
  blender -b --factory-startup -noaudio --python-exit-code 1 --python assets-src/pipelines/27_breech_build.py -- --id breech_flap_f [--no-render]
"""

import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
SRC25 = os.path.join(HERE, "25_coat_build.py")
GEN = os.path.join(HERE, "common", "femalegen.py")
GEN2 = os.path.join(HERE, "common", "breechgen.py")

src = open(SRC25, encoding="utf-8").read()
inject = open(GEN, encoding="utf-8").read() + "\n\n" + open(GEN2, encoding="utf-8").read()

CALL = "obj, fit_info = build_procedural(spec, co, lm, tile_cm)"
DEF = "def build_procedural(spec, co, lm, tile_cm):"
MARK = "def render_preview("
for needle in (CALL, DEF, MARK):
    if src.count(needle) != 1:
        raise RuntimeError(f"27_breech_build: expected one occurrence of {needle!r} in 25_coat_build.py, found {src.count(needle)}")
src = src.replace(CALL, "obj, fit_info = build_procedural(spec, co, lm, tile_cm, basemesh=basemesh, bp=bp, body_bvh=body_bvh)")
src = src.replace(DEF, "def _build_procedural_25(spec, co, lm, tile_cm):")
src = src.replace(MARK, inject + "\n\n\n" + MARK, 1)

# the review renders frame the head for headwear only (25 assumes every procedural garment is a hat)
HEAD_ONLY = 'method == "procedural" and spec["procedural"]["kind"] in ("cocked_hat", "light_cap", "lappet_cap"))'
if src.count('method == "procedural")') < 1:
    raise RuntimeError("27_breech_build: render_preview calls not found")
src = src.replace('method == "procedural")', HEAD_ONLY)

g = {"__name__": "__main__", "__file__": SRC25}
sys.argv[0] = SRC25
exec(compile(src, SRC25, "exec"), g)
