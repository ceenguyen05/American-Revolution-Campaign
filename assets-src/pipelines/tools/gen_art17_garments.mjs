// gen_art17_garments.mjs: writes the ART-08 women's garment specs (specs/garments/*_f.json, cap_lappet.json) and the
// outfit woman-with-army (specs/outfits/woman-with-army.json). Idempotent.
//
//   node assets-src/pipelines/tools/gen_art17_garments.mjs
//
// Every piece is checked against docs/research/uniforms-and-clothing.md section 4.1 (women, 1770s New England; sources
// [1] NPS 1975 pamphlet, [4] Minute Man standards, [25] Larkin and Smith 2017). Built by 26_female_build.py on hero_f.
//   shift_f      linen shift: torso and sleeves to a hand's width past the gown's sleeve, high neckline
//   petticoat_f  petticoat to the shoe top, pleated, a little flare (100 to 120 inches wide, pinned up for work is a pose)
//   bodice_f     the gown's fitted body, scoop neckline, sleeves to just below the elbow
//   overskirt_f  the gown's skirt, open at the front over the petticoat (the open-front gown, R-08 section 4.1)
//   apron_f      half apron to mid-calf, tied at the waist
//   kerchief_f   linen handkerchief folded into a triangle over the shoulders and crossed on the chest
//   cap_lappet   linen cap with a gathered frill, worn small and set back
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SPECS = path.join(path.dirname(HERE), 'specs');
const write = (obj, ...p) => {
  const file = path.join(SPECS, ...p);
  const text = `${JSON.stringify(obj, null, 2)}\n`;
  let old = null;
  try { old = readFileSync(file, 'utf8'); } catch { /* new */ }
  if (old !== text) writeFileSync(file, text);
  console.log(`${old === text ? 'same  ' : 'wrote '}${file}`);
};

const drape = { character: 'hero_f', collideWith: [], clearanceM: 0.0 };
const edges = { smoothIterations: 10, thickMm: 2.5, hemMm: 6.0 };
const base = (id, name, r08, fabric, layer, procedural, extra = {}) => ({
  $comment: `ART-08 women's garment, built by 26_female_build.py (common/femalegen.py, kind ${procedural.kind}). ${r08}`,
  id,
  name,
  builder: 'female',
  r08,
  fabric,
  layer,
  method: 'procedural',
  procedural,
  drape,
  ...extra,
});

write(base('shift_f', 'Shift, linen, 1770s', 'section 4.1 Shift: linen, sleeves just past the elbow, low wide neckline in the period; here a high neck for the layer under the gown (V [1][25][4])', 'linen', 1, {
  kind: 'body_region', zMin: ['waistZ', -0.14], neckline: { z: ['neckZ', -0.012], frontDepthM: 0.04, halfWidthM: 0.1 }, sleeveToElbowPlusM: 0.11, offsetMm: 3.5,
}, { decimate: { ratio: 0.4 }, edges, deleteBody: { marginCm: 1.5, maxGapCm: 2.5 } }), 'garments', 'shift_f.json');

write(base('petticoat_f', 'Petticoat, wool, 1770s', 'section 4.1 Petticoats: wool (calimanco, baize, serge), pleated to a waistband, hem at the shoe top for work (V [25][4])', 'wool_broadcloth', 2, {
  kind: 'skirt', hemZ: 0.13, topFromWaist: 0.0, hemRadiusM: [0.32, 0.30], rings: 20, around: 64, pleats: 18, pleatAmp: 0.04, flarePow: 1.3, layerOffsetM: 0.0,
}, { edges: { smoothIterations: 4, thickMm: 3.0, hemMm: 4.0 }, deleteBody: { marginCm: 0.5, maxGapCm: 45 } }), 'garments', 'petticoat_f.json');

write(base('bodice_f', 'Gown body, 1770s', 'section 4.1 Open-front gown: fitted body, sleeves just below the elbow with small cuffs, scoop neckline over the stays (V [25])', 'wool_broadcloth', 3, {
  kind: 'body_region', zMin: ['waistZ', -0.035], neckline: { z: ['neckZ', -0.012], frontDepthM: 0.075, halfWidthM: 0.115, backDropM: 0.01 }, sleeveToElbowPlusM: 0.05, offsetMm: 6.0,
}, { decimate: { ratio: 0.4 }, edges, deleteBody: { marginCm: 1.5, maxGapCm: 2.5 } }), 'garments', 'bodice_f.json');

write(base('overskirt_f', 'Gown skirt, open at the front, 1770s', 'section 4.1 Open-front gown (en fourreau): robings down the front, large pleats from the back flaring into the skirt, petticoat showing in front (V [25])', 'wool_broadcloth', 4, {
  kind: 'skirt', hemZ: 0.115, topFromWaist: 0.015, hemRadiusM: [0.34, 0.32], rings: 20, around: 56, pleats: 14, pleatAmp: 0.06, flarePow: 1.25, layerOffsetM: 0.014, sector: { mode: 'open', deg: 28 },
}, { edges: { smoothIterations: 4, thickMm: 3.0, hemMm: 4.0 }, deleteBody: { marginCm: 0.5, maxGapCm: 45 } }), 'garments', 'overskirt_f.json');

write(base('apron_f', 'Apron, linen, 1770s', 'section 4.1 Apron: linen rectangle gathered to a waistband, mid-calf for work, white or blue-and-white check (V [4][25][1])', 'linen', 5, {
  kind: 'skirt', hemZ: 0.30, topFromWaist: 0.03, hemRadiusM: [0.29, 0.27], rings: 16, around: 30, pleats: 9, pleatAmp: 0.02, flarePow: 1.0, layerOffsetM: 0.032, sector: { mode: 'only', deg: 40 },
}, { edges: { smoothIterations: 4, thickMm: 2.0, hemMm: 4.0 }, deleteBody: { marginCm: 100, maxGapCm: 0 } }), 'garments', 'apron_f.json');

write(base('kerchief_f', 'Handkerchief, linen, 1770s', 'section 4.1 Handkerchief: white linen folded diagonally, crossed over the front, drapes the shoulders and sits high at the neck (V [4][25])', 'linen', 6, {
  kind: 'body_region', zMin: ['chestZ', -0.03], neckline: { z: ['neckZ', 0.0] }, fichu: { apexZ: ['chestZ', -0.02], slope: 1.25, backZMin: ['chestZ', 0.06] }, offsetMm: 9.0,
}, { decimate: { ratio: 0.4 }, edges: { smoothIterations: 10, thickMm: 1.5, hemMm: 5.0 }, deleteBody: { marginCm: 1.0, maxGapCm: 2.5 } }), 'garments', 'kerchief_f.json');

write(base('cap_lappet', 'Cap, linen, with a gathered frill, 1770s', 'section 4.1 Cap: fine or coarse linen, worn small and set back so hair shows in front; lappet cap most common (V [4][25]); the lappets themselves are not modelled', 'linen', 9, {
  kind: 'lappet_cap', heightM: 0.075, lineBelowTopM: 0.07, frillM: 0.03, around: 40, tiltForwardDeg: 3.0,
}, { edges: null, deleteBody: { marginCm: 0.0, maxGapCm: 2.5 } }), 'garments', 'cap_lappet.json');

// ---------- outfit ----------
const farmer = JSON.parse(readFileSync(path.join(SPECS, 'outfits', 'male-civilian-farmer.json'), 'utf8'));
const WHITE = '#E9E5D6';
const g = (id, part, tint, r08, material) => ({ id, part, tint, r08, material, fabric: undefined });
const garments = [
  { id: 'shift_f', part: 'shift', tint: WHITE, material: 'linen', fabric: 'linen', r08: 'bleached or natural linen shift #E9E5D6 (section 4.1) [25]' },
  { id: 'petticoat_f', part: 'petticoat', tint: '#3E5A8A', material: 'petticoat', fabric: 'wool_broadcloth', r08: 'blue wool petticoat (section 4.1: blue, brown, natural, white, striped); shift to pool colourways [25][4]' },
  { id: 'bodice_f', part: 'bodice', tint: '#7A5C3F', material: 'gown', fabric: 'wool_broadcloth', r08: 'brown gown (section 4.1: brown, blue or striped linsey-woolsey) [25]' },
  { id: 'overskirt_f', part: 'overskirt', tint: '#7A5C3F', material: 'gown', fabric: 'wool_broadcloth', r08: 'same cloth as the body (the gown is one garment in the period; two pieces here)' },
  { id: 'apron_f', part: 'apron', tint: WHITE, material: 'apron', fabric: 'linen', r08: 'white or blue-and-white check apron (section 4.1) [4][25]; check is a pool colourway, the pattern is not modelled' },
  { id: 'kerchief_f', part: 'kerchief', tint: WHITE, material: 'linen', fabric: 'linen', r08: 'white linen handkerchief (section 4.1) [4][25]' },
  { id: 'cap_lappet', part: 'hat', tint: WHITE, material: 'linen', fabric: 'linen', r08: 'white linen cap (section 4.1: no coloured caps) [4][25]' },
];
const outfit = {
  ...farmer,
  $comment: "woman-with-army (M18) and its working-woman cut (ART-08; uniforms-and-clothing.md section 4 and 9.1 'Female civilian, working'): shift, petticoat, open-front gown (body and skirt), apron, handkerchief, linen cap; stays, quilted petticoat, cloak, mitts and shoes are not modelled (stays are under the gown, the cloak is a later pass, the feet are bare). On hero_f, the base woman. Generated by tools/gen_art17_garments.mjs; the pools (specs/pools/woman-with-army.json) tint the groups linen, petticoat, gown and apron.",
  id: 'woman-with-army',
  layer: 'full',
  character: 'hero_f',
  garments: garments.map((x) => (x.fabric ? x : { ...x })),
  fitGate: { $comment: 'ART-08: caps are loose until the first measured fit of this outfit (tools/measure_fit_caps.py); set about 10 % over the measurement.', maxPokeThrough: 100000, maxTriangleIntersections: 100000, maxSelfIntersections: { shift: 100000, petticoat: 100000, bodice: 100000, overskirt: 100000, apron: 100000, kerchief: 100000, hat: 100000 } },
};
delete outfit.dropAtLod;
delete outfit.footCover;
delete outfit.poseCull;
void g;
write(outfit, 'outfits', 'woman-with-army.json');

// ---------- pools (the women of the army and of camp work) ----------
const cw = (label, r08, parts, weight) => ({ weight, label, r08, parts });
const WHITE_LINEN = '#E9E5D6';
const womenColourways = {
  'cw-brown-gown': cw('Brown gown, blue petticoat, white apron', 'R-08 section 4.1 / 4.2 working woman: brown or blue gown, blue petticoat, white apron, linen cap (V [25][1][4])', { gown: '#7A5C3F', petticoat: '#3E5A8A', apron: WHITE_LINEN, linen: WHITE_LINEN }, 1.3),
  'cw-blue-gown': cw('Blue gown, natural petticoat, white apron', 'R-08 section 4.1: blue linen or wool gown; natural wool petticoat (V [25])', { gown: '#4A6798', petticoat: '#8A7B62', apron: WHITE_LINEN, linen: WHITE_LINEN }, 1.0),
  'cw-linsey': cw('Linsey-woolsey gown, brown petticoat', 'R-08 section 4.1: striped linsey-woolsey is the commonest gown in the advertisements; the stripe is not modelled, the mean colour is used (V [25])', { gown: '#A58F6C', petticoat: '#6B5239', apron: '#CBBFA3', linen: '#CBBFA3' }, 1.0),
  'cw-check-apron': cw('Brown gown, blue-and-white check apron', 'R-08 section 4.1 Apron: blue on a mostly white ground; the check is a flat mean colour here (V [4][25])', { gown: '#6B5239', petticoat: '#3E4F73', apron: '#AFC0D8', linen: WHITE_LINEN }, 0.8),
  'cw-grey-gown': cw('Grey gown, blue petticoat', 'R-08 section 4.1: grey is among the documented colours (V [25][1])', { gown: '#8B8A84', petticoat: '#34446A', apron: WHITE_LINEN, linen: WHITE_LINEN }, 0.6),
  'cw-natural': cw('Natural linen gown, white petticoat', 'R-08 section 4.1: linen in brown, blue, white or natural; unbleached for working women (V [25][4])', { gown: '#CBBFA3', petticoat: WHITE_LINEN, apron: '#CBBFA3', linen: '#CBBFA3' }, 0.5),
};
const womenHeads = { pool_f01: 1.0, pool_f02: 1.0, pool_f03: 0.35 };
write({
  $comment: "ART-17 / ART-08 pool for the archetype id woman-with-army and the outfit id of the same name (M18 segment role, `sex: 'female'`; also the `civilian-woman-working` crowd in the Valley Forge camp). One outfit (woman-with-army), six colourways of gown, petticoat and apron (R-08 section 4.1), three faces on hero_f (two of European descent, one of African descent: the Park Service counts about 700 Patriots of African descent at Valley Forge, M18 limit 6). Hair is the cap style under the linen cap. Generated by tools/gen_art17_garments.mjs.",
  id: 'woman-with-army', label: 'Women with the army, 1778 (working dress)', base: 'hero_f', outfit: 'woman-with-army', hair: 'natural', heads: womenHeads, colorways: womenColourways, guarantees: [], pins: [],
}, 'pools', 'woman-with-army.json');
write({
  $comment: "ART-17 pool for `camp-water-carrier-f`, the woman's cut of the M19 player role camp-water-carrier (`sex: 'choice'`, src/gameplay/mission/player-look.ts SEX_OUTFIT_VARIANTS). The working dress of woman-with-army in the plainer colourways: a woman carrying water to the guns at Monmouth wears her working gown and apron (the apron and the bucket are the character, R-08 section 4.2); Generated by tools/gen_art17_garments.mjs.",
  id: 'camp-water-carrier-f', label: 'A woman carrying water to the guns, Monmouth 1778', base: 'hero_f', outfit: 'woman-with-army', hair: 'natural', heads: womenHeads,
  colorways: { 'cw-linsey': womenColourways['cw-linsey'], 'cw-brown-gown': womenColourways['cw-brown-gown'], 'cw-natural': womenColourways['cw-natural'] }, guarantees: [], pins: [],
}, 'pools', 'camp-water-carrier-f.json');
