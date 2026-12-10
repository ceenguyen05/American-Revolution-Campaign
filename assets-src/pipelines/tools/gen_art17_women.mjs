// gen_art17_women.mjs: writes the female base body hero_f and its pool heads (specs/characters/hero_f.json,
// pool_f01..f03.json) and their hair entries (specs/hair/heads.json). Idempotent.
//
//   node assets-src/pipelines/tools/gen_art17_women.mjs
//
// hero_f extends hero_m (same rig, same face contract, same LOD recipe) and changes the macros (gender 0), the skin (a
// system skin, colour map only), the brows and lashes, the LOD2 proxy and the face paint. Women's heads are pool heads
// on hero_f (`bodyFrom` hero_f), exactly as the men's are on hero_m (README "Character pools"). ART-08, R-08 section 4.
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { mergeSpec } from '../common/spec.mjs';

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

const m02 = read('characters', 'pool_m02.json');
const lid = JSON.parse(JSON.stringify(m02.skinTextureFixes.find((f) => f.type === 'lidFill')));
const faceDetail = (note, over) => ({ type: 'faceDetail', note, maps: ['diffuse'], ...over });

const heroOver = {
  $comment: 'ART-08 female base body (R-08 section 4: working and middling women of the 1770s). Extends hero_m: same rig, face contract and LOD recipe. Skin: a MakeHuman system skin, colour map only (the shared skin shader supplies the fine detail). The women of the pools are heads on this body (specs/characters/pool_f*.json, bodyFrom hero_f).',
  id: 'hero_f',
  budgetTier: 'hero',
  name: 'Base woman, about 28',
  macros: { gender: 0, age: 0.5, muscle: 0.4, weight: 0.42, height: 0.5, proportions: 0.5, race: { caucasian: 1, african: 0, asian: 0 } },
  skin: 'young_caucasian_female/young_caucasian_female.mhmat',
  skinTextureFixes: [lid, faceDetail('ART-08: a young woman: light weathering only. Colour map only.', { eyeBags: { amount: 0.1 }, flush: { amount: 0.15 } })],
  skinMaps: 'diffuseOnly',
  eyeColor: 'brownlight',
  parts: {
    eyebrows: { type: 'eyebrows', asset: 'eyebrow002/eyebrow002.mhclo' },
    eyelashes: { type: 'eyelashes', asset: 'eyelashes02/eyelashes02.mhclo' },
  },
  lods: [
    { lod: 0, body: 'base', morphs: true, parts: { eyes_hi: 1, eyebrows: 1, eyelashes: 1, teeth: 0.3, tongue: 1 } },
    { lod: 1, body: 'base', bodyRatio: 0.55, morphs: true, parts: { eyes_lo: 1, eyebrows: 1, eyelashes: 1, teeth: 0.12 } },
    { lod: 2, body: 'proxy:female1605/female1605.proxy', parts: { eyes_lo: 1, eyebrows: 1 } },
    { lod: 3, body: 'proxy:proxy741/proxy741.proxy', parts: { eyes_lo: 1 } },
  ],
  materials: { skin: { maxSize: 1024 }, eyes: { maxSize: 512 }, eyebrows: { tintRgb: [58, 44, 34] }, eyelashes: { tintRgb: [36, 28, 22] } },
  pool: { shareTextures: { teeth_basecolor: 'hero_m', tongue_basecolor: 'hero_m' } },
};
// Flattened (no "extends"): the garment builders read a character's raw JSON for the rig and macros.
const { $comment: _c, ...heroM } = read('characters', 'hero_m.json');
const hero = mergeSpec(heroM, heroOver);
write(hero, 'characters', 'hero_f.json');

function head(id, name, skin, macros, targets, fd, brows, lashes, pool, eye) {
  return {
    $comment: 'ART-08 pool head on hero_f; see pool_m01.json for how pool heads inherit their base and keep its body.',
    extends: 'hero_f',
    id,
    budgetTier: 'pool',
    name,
    macros,
    targets,
    bodyFrom: { character: 'hero_f', headRings: 3, rampRings: 5, lodBodies: [1] },
    skin,
    skinTextureFixes: [lid, faceDetail(fd.note, fd.over)],
    eyeColor: eye,
    parts: { eyebrows: { type: 'eyebrows', asset: brows.asset } },
    lods: [
      { lod: 0, body: 'base', morphs: true, parts: { eyes_hi: 1, eyebrows: 1, eyelashes: 1, teeth: 0.3, tongue: 1 } },
      { lod: 1, body: 'base', bodyRatio: 0.55, morphs: true, parts: { eyes_lo: 1, eyebrows: 1, eyelashes: 1, teeth: 0.12 } },
    ],
    materials: { eyebrows: { tintRgb: brows.tint }, eyelashes: { tintRgb: lashes }, skin: { maxSize: 1024 }, eyes: { maxSize: 512 } },
    pool: { base: 'hero_f', headOnly: true, shareTextures: { teeth_basecolor: 'hero_m', tongue_basecolor: 'hero_m' }, ...pool },
    skinMaps: 'diffuseOnly',
  };
}

const f01 = head('pool_f01', 'Pool head F01: young woman of English descent, about 22, fair',
  'young_caucasian_female/young_caucasian_female.mhmat',
  { age: 0.44, muscle: 0.4, weight: 0.4, proportions: 0.5, race: { caucasian: 1, african: 0, asian: 0 } },
  { 'head-oval': 0.45, 'chin-width-decr': 0.2, 'mouth-scale-horiz-incr': 0.1, 'eyebrows-trans-down': 0.1 },
  { note: 'ART-08: a young woman: a light flush, no beard.', over: { flush: { amount: 0.2 }, eyeBags: { amount: 0.05 } } },
  { asset: 'eyebrow002/eyebrow002.mhclo', tint: [86, 62, 40] }, [52, 38, 28],
  { ancestry: 'european', skinTone: 1, ageYears: 22 }, 'brownlight');
const f02 = head('pool_f02', 'Pool head F02: woman of English descent, about 42, weathered',
  'middleage_caucasian_female/middleage_caucasian_female.mhmat',
  { age: 0.62, muscle: 0.42, weight: 0.52, proportions: 0.5, race: { caucasian: 1, african: 0, asian: 0 } },
  { 'head-rectangular': 0.3, 'nose-scale-horiz-incr': 0.25, 'chin-bones-incr': 0.2, 'mouth-scale-horiz-incr': 0.2, 'eyebrows-trans-down': 0.2 },
  { note: 'ART-08: a woman who works outdoors: windburn, eye bags, a few spots.', over: { flush: { amount: 0.3 }, eyeBags: { amount: 0.3 }, spots: { amount: 0.15 }, tanLine: { amount: 0.05 } } },
  { asset: 'eyebrow003/eyebrow003.mhclo', tint: [60, 46, 36] }, [38, 29, 23],
  { ancestry: 'european', skinTone: 2, ageYears: 42 }, 'green');
const f03 = head('pool_f03', 'Pool head F03: woman of African descent, about 30',
  'middleage_african_female/middleage_african_female.mhmat',
  { age: 0.5, muscle: 0.42, weight: 0.46, proportions: 0.5, race: { caucasian: 0, african: 1, asian: 0 } },
  { 'head-oval': 0.3, 'nose-width1-incr': 0.2, 'l-cheek-bones-incr': 0.2, 'r-cheek-bones-incr': 0.2, 'eyebrows-trans-down': 0.15 },
  { note: 'ART-08: about 30, light weathering.', over: { eyeBags: { amount: 0.15 }, spots: { amount: 0.05 } } },
  { asset: 'eyebrow002/eyebrow002.mhclo', tint: [30, 24, 20] }, [22, 18, 15],
  { ancestry: 'african', skinTone: 5, ageYears: 30 }, 'brown');
for (const s of [f01, f02, f03]) write(s, 'characters', `${s.id}.json`);

const heads = read('hair', 'heads.json');
heads.heads.pool_f01 = { natural: 'cap', colour: '#5b4129', recede: 0, thin: 0, seed: 31, dz: -0.139 };
heads.heads.pool_f02 = { natural: 'cap', colour: '#2f2218', recede: 0, thin: 0, seed: 32, dz: -0.139 };
heads.heads.pool_f03 = { natural: 'cap', colour: '#17120f', recede: 0, thin: 0, seed: 33, dz: -0.139 };
write(heads, 'hair', 'heads.json');
