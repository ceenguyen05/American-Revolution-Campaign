// gen_p0.mjs: ART-25 child heads for the pool `civilian-boy` (docs/ART-NEEDS.md section 4, P0): pool_c01 and pool_c02, a boy of about 9 and one of about 11. Idempotent.
//
//   node assets-src/pipelines/tools/gen_p0.mjs
//
// There is no child body. A child head is built on the adult rig (the MPFB age macro, fitted to the base's neck like every pool head) and the member is
// scaled as a whole by `pool.scale` 0.74 (about 1.3 m): the manifest carries it as `heads[id].scale` and the loader multiplies the model. Plain faces, no marks.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SPECS = path.join(path.dirname(HERE), 'specs');
const read = (...p) => JSON.parse(readFileSync(path.join(SPECS, ...p), 'utf8'));
const write = (obj, ...p) => {
  const file = path.join(SPECS, ...p);
  const text = `${JSON.stringify(obj, null, 2)}\n`;
  let old = null;
  try { old = readFileSync(file, 'utf8'); } catch { /* new */ }
  if (old !== text) writeFileSync(file, text);
  console.log(`${old === text ? 'same  ' : 'wrote '}${file}`);
};

const src = read('characters', 'pool_m04.json');
function boy(id, name, age, ageYears, targets, skin, brows, hairCol) {
  const s = JSON.parse(JSON.stringify(src));
  s.id = id;
  s.name = name;
  s.$comment = 'ART-25 child pool head (civilian-boy); see pool_m01.json for how pool heads inherit hero_m. Cloned from pool_m04, age macro lowered, worn on the adult rig scaled by pool.scale.';
  s.macros = { age, muscle: 0.3, weight: 0.36, proportions: 0.5, race: { caucasian: 1, african: 0, asian: 0 } };
  s.targets = targets;
  s.skin = skin;
  const fd = s.skinTextureFixes.find((f) => f.type === 'faceDetail');
  fd.note = 'ART-25: a child: no stubble, a light flush. Colour map only.';
  delete fd.stubble;
  fd.flush = { amount: 0.14 };
  fd.scalpTint = { ...fd.scalpTint, colour: hairCol };
  s.materials.eyebrows.tintRgb = brows;
  s.materials.eyelashes.tintRgb = brows.map((v) => Math.round(v * 0.8));
  s.eyeColor = 'brown';
  s.pool = { ...s.pool, ancestry: 'european', skinTone: 1, ageYears, scale: 0.74, seamTolerance: { 1: 3 } }; // the LOD1 head decimates a vertex off the adult's (70 allows 3)
  s.pool.ageYears = ageYears;
  return s;
}
const c01 = boy('pool_c01', 'Pool head C01: boy of about 9, brown hair', 0.15, 9,
  { 'head-round': 0.5, 'nose-scale-vert-decr': 0.3, 'nose-point-up': 0.3, 'l-cheek-volume-incr': 0.3, 'r-cheek-volume-incr': 0.3, 'chin-prominent-decr': 0.3 },
  'young_caucasian_male/young_caucasian_male.mhmat', [70, 50, 34], [0.23, 0.16, 0.1]);
const c02 = boy('pool_c02', 'Pool head C02: boy of about 11, fair hair', 0.19, 11,
  { 'head-oval': 0.3, 'nose-scale-vert-decr': 0.2, 'mouth-scale-horiz-decr': 0.2, 'l-cheek-volume-incr': 0.2, 'r-cheek-volume-incr': 0.2 },
  'young_caucasian_male2/young_caucasian_male2.mhmat', [120, 90, 56], [0.4, 0.3, 0.17]);
// the age macro stays in the contract range; ageYears is descriptive
for (const s of [c01, c02]) write(s, 'characters', `${s.id}.json`);

const heads = read('hair', 'heads.json');
heads.heads.pool_c01 = { natural: 'short', colour: '#5b4129', recede: 0, thin: 0, seed: 41 };
heads.heads.pool_c02 = { natural: 'short', colour: '#a98a5c', recede: 0, thin: 0, seed: 42 };
write(heads, 'hair', 'heads.json');
