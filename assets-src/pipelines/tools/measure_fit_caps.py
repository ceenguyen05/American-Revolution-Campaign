"""measure_fit_caps.py (ART-07): turns the fit test of the last 21_fit_outfit run of each British outfit into
regression caps (about 10 % over the measured count) in tools/british_caps.json, which gen_british_outfits.py
merges into each outfit's fitGate. The first fit of a new outfit is measured with the farmer caps, which fail it
(outputs are still written for review); run this, regenerate the specs, run again.

  python assets-src/pipelines/tools/measure_fit_caps.py [outfit ...]"""

import json
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
WORK = os.path.join(os.path.dirname(os.path.dirname(HERE)), "work", "outfits")
OUT = os.path.join(HERE, "british_caps.json")
OUTFITS = ["british-line-infantry", "british-light-infantry", "british-gunner"]


def cap(n):
    return int(math.ceil(n * 1.1)) + 2 if n else 0


def main():
    ids = sys.argv[1:] or OUTFITS
    caps = json.load(open(OUT, encoding="utf-8")) if os.path.exists(OUT) else {}
    for oid in ids:
        path = os.path.join(WORK, oid, "hero_m.fit.json")
        if not os.path.exists(path):
            print("no fit for", oid)
            continue
        rows = {r["label"]: r for r in json.load(open(path, encoding="utf-8"))["fitTest"]}
        bind = rows["bind"]
        gate = {"maxPokeThrough": bind["pokeThroughTotal"], "maxTriangleIntersections": bind["triangleIntersectionsTotal"],
                "maxSelfIntersections": {k: cap(v) for k, v in bind["selfIntersections"].items()}, "poses": {}}
        for label, r in rows.items():
            if label == "bind":
                continue
            gate["poses"][label] = {"maxPokeThrough": cap(r["pokeThroughTotal"]), "maxTriangleIntersections": cap(r["triangleIntersectionsTotal"]),
                                    "maxSelfIntersections": {k: cap(v) for k, v in r["selfIntersections"].items()}}
        caps[oid] = gate
        print(oid, "bind", gate["maxSelfIntersections"])
    with open(OUT, "w", encoding="utf-8", newline="\n") as fh:
        fh.write(json.dumps(caps, indent=2) + "\n")


if __name__ == "__main__":
    main()
