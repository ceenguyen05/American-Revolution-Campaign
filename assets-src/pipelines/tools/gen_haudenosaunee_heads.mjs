// gen_haudenosaunee_heads.mjs: writes the ART-24 pool head pool_f04 (specs/characters/pool_f04.json) and its hair entry
// (specs/hair/heads.json). Idempotent: cloned from pool_f02 and changed field by field.
//
//   node assets-src/pipelines/tools/gen_haudenosaunee_heads.mjs
//
// Why this head: Tyonajanegen (M16, the one woman in the Oneida group; NPS gives her birth year as about 1740) and the player's
// woman's cut need an adult face of Native descent. The library pool_f01..f03 are of English and African descent. The face uses
// the MPFB `toigo_light_skin_female_bronze` skin with the same per-channel `toneShift` that pool_m09 and pool_m10 use for the men
// (60_export_gltf.py), generic face sliders, dark eyes and near-black hair. No nation is named and none is claimed (ADR 0011,
// ADR 0022, native-nations.md 2.6): `pool.ancestry` is "native" and the label says the nation is not stated. No portrait of her
// exists in the sources (native-dress-oriskany.md 3.4), so this is nobody's likeness.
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
  try { old = readFileSync(file, 'utf8'); } catch { /* new file */ }
  if (old !== text) writeFileSync(file, text);
  console.log(`${old === text ? 'same  ' : 'wrote '}${file}`);
};

const src = read('characters', 'pool_f02.json');
const s = JSON.parse(JSON.stringify(src));
s.id = 'pool_f04';
s.name = 'Pool head F04: woman of Native descent (nation not stated), about 37';
s.$comment = 'ART-24 pool head on hero_f; see pool_f01.json. Cloned from pool_f02 (same age band, weathered by outdoor work) with the bronze library skin and a toneShift.';
s.macros = { ...s.macros, age: 0.55, muscle: 0.45, weight: 0.45 };
s.targets = { 'head-oval': 0.3, 'l-cheek-bones-incr': 0.5, 'r-cheek-bones-incr': 0.5, 'nose-hump-incr': 0.15, 'chin-width-incr': 0.15, 'mouth-scale-horiz-incr': 0.15, 'eyebrows-trans-down': 0.2 };
s.skin = 'toigo_light_skin_female_bronze/toigo_light_skin_female_bronze.mhmat';
s.eyeColor = 'brown';
// The face morphs stay (ART-25): the Lenape woman of M1 speaks (an elder and kin with captions), so the head keeps the 32 contract morphs. `pool.dropMorphs` (79_hair_attach) is
// available for a head that never speaks.
// The brown eye map is the library's (identical bytes to pool_m09's): point at it instead of shipping a second copy.
s.pool.shareTextures = { ...s.pool.shareTextures, eyes_basecolor: 'pool_m09' };
const fd = s.skinTextureFixes.find((f) => f.type === 'faceDetail');
fd.note = 'ART-24: a woman of about 37 who works outdoors: light weathering, a little flush, no spots. Colour map only.';
fd.flush = { amount: 0.12 };
fd.eyeBags = { amount: 0.12 };
fd.spots = { amount: 0.04 };
fd.tanLine = { amount: 0.04 };
s.skinTextureFixes.splice(s.skinTextureFixes.indexOf(fd), 0, {
  type: 'toneShift', maps: ['diffuse'], gain: [0.74, 0.6, 0.5],
  note: 'ART-24: bronze library skin to a warm brown (linear gain per channel), as pool_m09; a generic complexion, no nation implied.',
});
s.materials = JSON.parse(JSON.stringify(src.materials));
s.materials.eyebrows.tintRgb = [26, 20, 17];
s.materials.eyelashes.tintRgb = [20, 16, 14];
s.pool = { ...s.pool, ancestry: 'native', skinTone: 4, ageYears: 37 };
write(s, 'characters', 'pool_f04.json');

const heads = read('hair', 'heads.json');
heads.heads.pool_f04 = { natural: 'cap', colour: '#17120f', recede: 0, thin: 0, seed: 34, dz: -0.139 };
write(heads, 'hair', 'heads.json');

// ART-25: one more man of Native descent for the generic `trade-cloth-man` pool (M4, M5, M6), cloned from pool_m10 (same complexion, nation not stated): a
// lean man of about 33 with a longer face, so the pool's faces differ person to person.
const m10 = read('characters', 'pool_m10.json');
const m12 = JSON.parse(JSON.stringify(m10));
m12.id = 'pool_m12';
m12.name = 'Pool head 12: man of Native descent (nation not stated), about 33, lean';
m12.macros = { ...m12.macros, age: 0.5, muscle: 0.52, weight: 0.34 };
m12.targets = { 'head-oval': 0.45, 'l-cheek-bones-incr': 0.5, 'r-cheek-bones-incr': 0.5, 'nose-greek-incr': 0.1, 'nose-scale-horiz-decr': 0.2, 'chin-prominent-incr': 0.3, 'mouth-scale-horiz-decr': 0.1, 'eyebrows-trans-down': 0.25 };
const fd12 = m12.skinTextureFixes.find((f) => f.type === 'faceDetail');
fd12.note = 'ART-25: a lean man of about 33: a light stubble, light weathering. Colour map only.';
fd12.stubble = { amount: 0.14, colour: [0.08, 0.065, 0.055] };
fd12.eyeBags = { amount: 0.15 };
fd12.spots = { amount: 0.05 };
m12.pool = { ...m12.pool, ageYears: 33 };
write(m12, 'characters', 'pool_m12.json');
const heads2 = read('hair', 'heads.json');
heads2.heads.pool_m12 = { natural: 'queue', colour: '#19130f', recede: 0, thin: 0, seed: 22 };
write(heads2, 'hair', 'heads.json');
