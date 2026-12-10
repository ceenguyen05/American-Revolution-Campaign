// Character spec inheritance (ART-06): a spec may name "extends": "<base id>" and override only what differs.
// Kept out of common/state.mjs on purpose: state.mjs is an input of every Node step.
import path from 'node:path';
import { SPECS_DIR, readJson } from './state.mjs';

/** Spec inheritance (ART-06): objects merge key by key, arrays and scalars replace, null deletes. */
export function mergeSpec(base, over) {
  const isObj = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
  if (!isObj(base) || !isObj(over)) return over;
  const out = { ...base };
  for (const [k, v] of Object.entries(over)) {
    if (v === null) delete out[k];
    else if (isObj(v) && isObj(out[k])) out[k] = mergeSpec(out[k], v);
    else out[k] = v;
  }
  return out;
}

/** Spec files of a character, base first (follows "extends"). */
export function characterSpecChain(id) {
  const chain = [];
  const seen = new Set();
  for (let cur = id; cur; ) {
    if (seen.has(cur)) throw new Error(`character spec extends loop at ${cur}`);
    seen.add(cur);
    const file = path.join(SPECS_DIR, 'characters', `${cur}.json`);
    chain.unshift(file);
    cur = readJson(file).extends;
  }
  return chain;
}

/** specs/characters/<id>.json with its "extends" chain merged; "$comment" keys are not inherited. */
export function readCharacterSpec(id) {
  let spec = {};
  for (const file of characterSpecChain(id)) {
    const { $comment: _drop, ...rest } = spec;
    spec = mergeSpec(rest, readJson(file));
  }
  delete spec.extends;
  return spec;
}
