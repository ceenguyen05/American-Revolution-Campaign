// gen_art17_heads.mjs: writes the ART-17 pool heads (specs/characters/pool_m09..m11.json) and their hair entries
// (specs/hair/heads.json). Idempotent: heads are cloned from pool_m05 (bronze skin) and pool_m06 (African skin) and
// then changed field by field.
//
//   node assets-src/pipelines/tools/gen_art17_heads.mjs
//
// Why these heads: the Continental line of M15 to M23 includes the Rhode Island regiment's Black soldiers and Native
// men who served in army clothes (published sources; docs/research/native-nations.md rules). Library MPFB skins have
// no Native-descent complexion, so pool_m09 and pool_m10 use the bronze skin with a per-channel `toneShift` (60). The
// face targets are generic (cheek, brow, nose, jaw sliders); no nation is named, no nation is claimed (ADR 0011,
// ADR 0022): `pool.ancestry` is "native" and the label says the nation is not stated.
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

const bronze = read('characters', 'pool_m05.json');
const african = read('characters', 'pool_m06.json');

function fix(spec, type) { return spec.skinTextureFixes.find((f) => f.type === type); }

function head(base, id, name, macros, targets, over) {
  const s = JSON.parse(JSON.stringify(base));
  s.id = id;
  s.name = name;
  s.macros = { ...s.macros, ...macros };
  s.targets = targets;
  Object.assign(s, over.top ?? {});
  const fd = fix(s, 'faceDetail');
  Object.assign(fd, over.faceDetail ?? {});
  fd.note = over.note;
  if (over.toneShift) {
    // after lidFill (it repairs the lids on the library colours), before faceDetail (paint on top)
    s.skinTextureFixes.splice(s.skinTextureFixes.indexOf(fd), 0, { type: 'toneShift', maps: ['diffuse'], gain: over.toneShift, note: over.toneNote });
  }
  s.materials = JSON.parse(JSON.stringify(base.materials));
  if (over.brows) s.materials.eyebrows.tintRgb = over.brows;
  if (over.lashes) s.materials.eyelashes.tintRgb = over.lashes;
  s.pool = { ...s.pool, ...over.pool };
  return s;
}

// Native-descent men: a warm brown (the bronze skin's red kept, green and blue pulled down), dark eyes, near-black hair.
const m09 = head(bronze, 'pool_m09', 'Pool head 09: young man of Native descent (nation not stated), about 27',
  { age: 0.47, muscle: 0.58, weight: 0.4, race: { caucasian: 1, african: 0, asian: 0 } },
  { 'head-oval': 0.4, 'l-cheek-bones-incr': 0.55, 'r-cheek-bones-incr': 0.55, 'nose-hump-incr': 0.25, 'nose-width1-decr': 0.1, 'chin-prominent-incr': 0.25, 'eyebrows-trans-down': 0.2 },
  {
    top: { eyeColor: 'brown' },
    toneShift: [0.74, 0.6, 0.5], toneNote: 'ART-17: bronze library skin to a warm brown (linear gain per channel); a generic complexion, no nation implied.',
    note: 'ART-17: a young soldier in army clothes: a trace of beard, light weathering. Colour map only.',
    faceDetail: { stubble: { amount: 0.1, colour: [0.07, 0.055, 0.045] }, flush: { amount: 0.12 }, eyeBags: { amount: 0.1 }, tanLine: { amount: 0.05 }, scalpTint: { ...fix(bronze, 'faceDetail').scalpTint, colour: [0.05, 0.04, 0.034] } },
    brows: [24, 19, 16], lashes: [18, 15, 13],
    pool: { ancestry: 'native', skinTone: 4, ageYears: 27 },
  });
const m10 = head(bronze, 'pool_m10', 'Pool head 10: man of Native descent (nation not stated), about 42, weathered',
  { age: 0.62, muscle: 0.6, weight: 0.52, race: { caucasian: 1, african: 0, asian: 0 } },
  { 'head-rectangular': 0.35, 'l-cheek-bones-incr': 0.4, 'r-cheek-bones-incr': 0.4, 'nose-greek-incr': 0.25, 'nose-scale-horiz-incr': 0.3, 'chin-width-incr': 0.45, 'mouth-scale-horiz-incr': 0.2, 'eyebrows-trans-down': 0.3 },
  {
    top: { eyeColor: 'brown' },
    toneShift: [0.68, 0.55, 0.46], toneNote: 'ART-17: bronze library skin to a deeper warm brown; a generic complexion, no nation implied.',
    note: 'ART-17: an older soldier: weathered, a little age, short grey-flecked stubble. Colour map only.',
    faceDetail: { stubble: { amount: 0.3, colour: [0.1, 0.085, 0.075] }, flush: { amount: 0.15 }, eyeBags: { amount: 0.3 }, spots: { amount: 0.12 }, tanLine: { amount: 0.08 }, scalpTint: { ...fix(bronze, 'faceDetail').scalpTint, colour: [0.06, 0.05, 0.043] } },
    brows: [34, 28, 24], lashes: [20, 17, 15],
    pool: { ancestry: 'native', skinTone: 4, ageYears: 42 },
  });
// A fourth Black soldier's face for the Rhode Island company: older than pool_m06, broader than pool_m08.
const m11 = head(african, 'pool_m11', 'Pool head 11: man of African descent, about 38',
  { age: 0.56, muscle: 0.62, weight: 0.5 },
  { 'head-square': 0.35, 'nose-width1-incr': 0.25, 'chin-width-incr': 0.35, 'l-cheek-bones-incr': 0.2, 'r-cheek-bones-incr': 0.2, 'mouth-scale-horiz-incr': 0.25, 'eyebrows-trans-down': 0.2 },
  {
    top: { skin: 'middleage_african_male/middleage_african_male.mhmat', eyeColor: 'brown' },
    note: 'ART-17: about 38: a short beard line and a little age. Colour map only.',
    faceDetail: { stubble: { amount: 0.3, colour: [0.07, 0.06, 0.055] }, eyeBags: { amount: 0.2 }, spots: { amount: 0.08 } },
    brows: [28, 22, 18], lashes: [20, 16, 14],
    pool: { ancestry: 'african', skinTone: 5, ageYears: 38 },
  });
for (const s of [m09, m10, m11]) write(s, 'characters', `${s.id}.json`);

const heads = read('hair', 'heads.json');
const hair = (colour, seed, recede, thin, natural) => ({ natural, colour, recede, thin, seed });
heads.heads.pool_m09 = hair('#17120f', 19, 0, 0, 'queue');
heads.heads.pool_m10 = hair('#1d1713', 20, 3, 0.1, 'queue');
heads.heads.pool_m11 = hair('#1a1410', 21, 3, 0, 'crop');
write(heads, 'hair', 'heads.json');
