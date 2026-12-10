"""Character spec inheritance (ART-06): a spec may name "extends": "<base id>" and override only what differs.

Kept out of common/state.py on purpose: state.py is an input of every Blender step, so editing it would
re-run all of them (the garment drapes take about 40 minutes)."""

import os

from common.state import SPECS_DIR, read_json


def merge_spec(base, over):
    """Spec inheritance (ART-06): objects merge key by key, arrays and scalars replace, null deletes."""
    if not isinstance(base, dict) or not isinstance(over, dict):
        return over
    out = dict(base)
    for k, v in over.items():
        if v is None:
            out.pop(k, None)
        elif isinstance(v, dict) and isinstance(out.get(k), dict):
            out[k] = merge_spec(out[k], v)
        else:
            out[k] = v
    return out


def character_spec_chain(cid):
    """Spec files of a character, base first (follows "extends")."""
    chain, seen = [], set()
    while cid:
        if cid in seen:
            raise RuntimeError(f"character spec extends loop at {cid}")
        seen.add(cid)
        path = os.path.join(SPECS_DIR, "characters", f"{cid}.json")
        chain.insert(0, path)
        cid = read_json(path).get("extends")
    return chain


def read_character_spec(cid):
    """specs/characters/<cid>.json with its "extends" chain merged (merge_spec); "$comment" keys are not inherited."""
    spec = {}
    for path in character_spec_chain(cid):
        part = read_json(path)
        spec = {k: v for k, v in spec.items() if k != "$comment"}
        spec = merge_spec(spec, part)
    spec.pop("extends", None)
    return spec
