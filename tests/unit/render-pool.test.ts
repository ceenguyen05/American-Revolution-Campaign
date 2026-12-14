/**
 * ART-06 character pools: the seeded member pick (assets-src/pipelines/runtime/pool-pick.ts) on the
 * slice pool specs and the slice mission groups. The built manifests are pipeline output (not in git),
 * so this test composes a manifest from the tracked specs the way 78_pool_manifest.mjs does, with
 * placeholder LOD lists.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { M10 } from '../../src/missions/data/m10-midnight-ride';
import { M11 } from '../../src/missions/data/m11-the-green';
import { M12 } from '../../src/missions/data/m12-bridge-and-road';
import {
  POOL_FORMAT,
  POOL_VERSION,
  groupSeed,
  pickActor,
  pickGroup,
  validatePoolManifest,
  type PoolEntry,
  type PoolManifest,
} from '../../assets-src/pipelines/runtime/pool-pick';

const SPECS = new URL('../../assets-src/pipelines/specs/', import.meta.url);
const readSpec = <T>(rel: string): T => JSON.parse(readFileSync(new URL(rel, SPECS), 'utf8')) as T;

interface PoolSpec {
  id: string;
  label: string;
  base: string;
  outfit: string;
  heads: Record<string, number>;
  colorways?: Record<string, { weight?: number; label: string; parts: Record<string, string> }>;
  colorwaysFrom?: string;
  guarantees: PoolManifest['guarantees'];
  pins: PoolManifest['pins'];
}
interface HeadSpec {
  name: string;
  pool: { ancestry: string; skinTone: number; ageYears: number };
}

function composeManifest(id: string): PoolManifest {
  const spec = readSpec<PoolSpec>(`pools/${id}.json`);
  const colorways = spec.colorwaysFrom
    ? readSpec<PoolSpec>(`pools/${spec.colorwaysFrom}.json`).colorways!
    : spec.colorways!;
  const cwIds = Object.keys(colorways).sort();
  const cwTotal = cwIds.reduce((s, c) => s + (colorways[c]!.weight ?? 1), 0);
  const heads: PoolManifest['heads'] = {};
  const entries: PoolEntry[] = [];
  const lod = { files: ['x.glb'], nodes: ['x'] };
  for (const hid of Object.keys(spec.heads).sort()) {
    const h = readSpec<HeadSpec>(`characters/${hid}.json`);
    heads[hid] = {
      glb: `characters/${hid}/${hid}.glb`,
      skinMaterial: `${hid}_skin`,
      lods: { '0': [], '1': [] },
      ancestry: h.pool.ancestry,
      skinTone: h.pool.skinTone,
      ageYears: h.pool.ageYears,
      label: h.name,
      bytes: {},
    };
    for (const cid of cwIds) {
      entries.push({
        id: `${id}/${hid}/${cid}`,
        head: hid,
        skinTone: h.pool.skinTone,
        outfit: spec.outfit,
        colorway: cid,
        accessories: [],
        weight: (spec.heads[hid]! * (colorways[cid]!.weight ?? 1)) / cwTotal,
        lods: [lod, lod, lod, lod],
      });
    }
  }
  return {
    format: POOL_FORMAT,
    version: POOL_VERSION,
    id,
    label: spec.label,
    base: { character: spec.base, glb: `characters/${spec.base}/${spec.base}.glb` },
    heads,
    outfits: { [spec.outfit]: { glb: 'o.glb', materials: {}, lods: {} } },
    colorways: Object.fromEntries(cwIds.map((c) => [c, { label: colorways[c]!.label, parts: {} }])),
    accessories: {},
    entries,
    guarantees: spec.guarantees,
    pins: spec.pins,
  };
}

const POOL_IDS = readdirSync(new URL('pools/', SPECS))
  .filter((f) => f.endsWith('.json'))
  .map((f) => f.slice(0, -5))
  .sort();
const MANIFESTS = Object.fromEntries(POOL_IDS.map((id) => [id, composeManifest(id)]));
const MISSIONS = [M10, M11, M12];
const CIVILIAN_POOLS = ['civilian-farmer', 'militia-man'];
const REDCOAT_POOLS = ['redcoat-gunner', 'redcoat-light-infantry', 'redcoat-line-infantry'];
/** ART-17: the later cast (M15 to M23); every pool validates like the slice pools. */
const LATE_POOLS = [
  'brunswick-grenadier',
  'camp-water-carrier',
  'camp-water-carrier-f',
  'continental-private',
  'continental-sapper',
  'french-grenadier',
  'french-pioneer',
  'hessian-musketeer',
  'loyalist-militia',
  'loyalist-provincial',
  'rifleman',
  'woman-with-army',
];
/** ART-21: the character backlog (officers, sergeants, artillery, dragoons, winter militia and the rest). */
const BACKLOG_POOLS = [
  'continental-sergeant',
  'continental-officer',
  'continental-artillery',
  'continental-dragoon',
  'continental-light-infantry',
  'continental-line',
  'redcoat-officer',
  'redcoat-grenadier',
  'redcoat-drummer',
  'redcoat-sergeant',
  'british-dragoon',
  'british-dragoon-officer',
  'french-officer',
  'brunswick-officer',
  'militia-officer',
  'militia-winter',
  'civilian-gentleman',
  'civilian-artisan',
  'sailor',
  'civilian-woman-working',
  'civilian-woman-middling',
];
/** ART-24: the M16 Oriskany people (one plain trade-cloth kit; no paint, feather or regalia). */
const ORISKANY_POOLS = [
  'oneida-man',
  'seneca-man',
  'mohawk-man',
  'oneida-woman',
  'haudenosaunee-trade-cloth',
  'haudenosaunee-trade-cloth-f',
];
/** ART-25: the M1 Lenape pools and the M2/M3 Ulster emigrant pools. */
const ACT1_POOLS = [
  'lenape-man',
  'lenape-woman',
  'lenape-plain',
  'lenape-plain-f',
  'ulster-emigrant',
  'ulster-emigrant-f',
  'highland-soldier',
  'packhorse-driver',
  'civilian-surtout',
  'militia-minuteman',
  'naval-watch',
  'civilian-boy',
  'virginia-provincial',
  'french-marine',
  'canadian-militia',
  'trade-cloth-man',
  'tea-party-man',
  'tea-party-disguise',
  'civilian-gown',
  'militia-farmer',
  'militia-summer',
  'civilian-boatman',
  'british-highlander',
];
const african = (m: PoolManifest, e: PoolEntry): boolean => m.heads[e.head]!.ancestry === 'african';

describe('character pools (ART-06)', () => {
  it('has the two civilian slice pools, the three British pools and the later cast, valid', () => {
    expect(POOL_IDS).toEqual(
      [
        ...CIVILIAN_POOLS,
        ...REDCOAT_POOLS,
        ...LATE_POOLS,
        ...BACKLOG_POOLS,
        ...ORISKANY_POOLS,
        ...ACT1_POOLS,
      ].sort(),
    );
    for (const m of Object.values(MANIFESTS)) expect(validatePoolManifest(m)).toEqual([]);
    expect(Object.keys(MANIFESTS['militia-man']!.heads)).toEqual(
      Object.keys(MANIFESTS['civilian-farmer']!.heads),
    );
  });

  it('dresses the Oriskany people in one plain kit with a plain hat on about one in four men', () => {
    for (const id of ORISKANY_POOLS) {
      const m = MANIFESTS[id]!;
      expect(Object.values(m.heads).every((h) => h.ancestry === 'native')).toBe(true);
      expect(Object.keys(m.outfits)[0]!.startsWith('haudenosaunee-trade-cloth')).toBe(true);
      const spec = readSpec<{
        colorways: Record<
          string,
          { weight?: number; hide?: string[]; parts: Record<string, string> }
        >;
      }>(`pools/${id}.json`);
      let total = 0;
      let hatted = 0;
      for (const cw of Object.values(spec.colorways)) {
        total += cw.weight ?? 1;
        if (!(cw.hide ?? []).includes('hat')) hatted += cw.weight ?? 1;
        // nothing sourced: no paint, feather, headband or silver part in any colourway
        expect(
          Object.keys(cw.parts).every((p) => !/paint|feather|band|silver|sash|kilt/.test(p)),
        ).toBe(true);
      }
      if (id.endsWith('-man') || id === 'haudenosaunee-trade-cloth') {
        expect(hatted / total).toBeGreaterThan(0.2);
        expect(hatted / total).toBeLessThan(0.3);
      }
    }
  });

  it('spans light to dark skin, with at least three heads of African descent', () => {
    for (const m of CIVILIAN_POOLS.map((id) => MANIFESTS[id]!)) {
      const tones = Object.values(m.heads).map((h) => h.skinTone);
      expect(Math.min(...tones)).toBe(1);
      expect(Math.max(...tones)).toBeGreaterThanOrEqual(5);
      expect(
        Object.values(m.heads).filter((h) => h.ancestry === 'african').length,
      ).toBeGreaterThanOrEqual(3);
    }
  });

  it('flags bad manifests', () => {
    const m = structuredClone(MANIFESTS['civilian-farmer']!);
    m.entries[0]!.weight = 0;
    m.entries[1]!.head = 'nobody';
    m.guarantees[0]!.min = 9;
    const problems = validatePoolManifest(m);
    expect(problems.some((p) => p.includes('weight'))).toBe(true);
    expect(problems.some((p) => p.includes('unknown head nobody'))).toBe(true);
    expect(problems.some((p) => p.includes('matching heads < min 9'))).toBe(true);
  });

  it('gives every slice group a fixed look: same members for the same mission and group', () => {
    for (const mission of MISSIONS) {
      for (const g of mission.groups) {
        const m = MANIFESTS[g.character];
        if (!m) continue;
        const a = pickGroup(m, mission.id, g.id, g.count);
        const b = pickGroup(m, mission.id, g.id, g.count);
        expect(a.members.map((e) => e.id)).toEqual(b.members.map((e) => e.id));
        expect(a.members).toHaveLength(g.count);
        expect(a.seed).toBe(groupSeed(m.id, mission.id, g.id));
      }
    }
  });

  it('S-58: g-concord shows two Black militiamen with different faces, spread through the column', () => {
    const g = M12.groups.find((x) => x.id === 'g-concord')!;
    const m = MANIFESTS[g.character]!;
    const pick = pickGroup(m, M12.id, g.id, g.count);
    const black = pick.members.filter((e) => african(m, e));
    expect(black.length).toBeGreaterThanOrEqual(2);
    const seats = pick.guaranteed['s58-g-concord']!;
    expect(seats).toHaveLength(2);
    expect(new Set(seats.map((i) => pick.members[i]!.head)).size).toBe(2);
    expect(seats.every((i) => african(m, pick.members[i]!))).toBe(true);
    // Not both at the back: seats spread through the 14-man column.
    expect(Math.min(...seats)).toBeLessThan(g.count / 2);
    // The rule, not the seed, guarantees them: any salt still gives two.
    for (const salt of ['a', 'b', 'c', 'd', 'e']) {
      expect(
        pickGroup(m, M12.id, g.id, g.count, salt).members.filter((e) => african(m, e)).length,
      ).toBeGreaterThanOrEqual(2);
    }
  });

  it('pins Prince Estabrook to his head in M11 and keeps it out of the M11 groups', () => {
    const m = MANIFESTS['militia-man']!;
    const actor = M11.actors.find((a) => a.id === 'estabrook')!;
    expect(actor.character).toBe('militia-man');
    const e = pickActor(m, M11.id, 'estabrook');
    expect(e.head).toBe('pool_m07');
    expect(m.heads[e.head]!.ancestry).toBe('african');
    for (const g of M11.groups.filter((x) => x.character === 'militia-man')) {
      expect(pickGroup(m, M11.id, g.id, g.count).members.some((x) => x.head === 'pool_m07')).toBe(
        false,
      );
    }
  });

  it('keeps rare heads rare and repeats faces as little as the pool allows', () => {
    for (const mission of MISSIONS) {
      for (const g of mission.groups) {
        const m = MANIFESTS[g.character];
        if (!m) continue;
        const pick = pickGroup(m, mission.id, g.id, g.count);
        const uses = new Map<string, number>();
        for (const e of pick.members) uses.set(e.head, (uses.get(e.head) ?? 0) + 1);
        const common = Object.keys(m.heads).filter(
          (h) => (m.entries.find((e) => e.head === h)?.weight ?? 0) > 0.05,
        );
        // Common heads share the seats evenly (floor or floor + 1 of the proportional share).
        expect(Math.max(...uses.values())).toBeLessThanOrEqual(
          Math.ceil(g.count / (common.length - 1)) + 1,
        );
        // No head + colourway pair twice while the head has unused colourways.
        const ids = pick.members.map((e) => e.id);
        if (g.count <= common.length * Object.keys(m.colorways).length)
          expect(new Set(ids).size).toBe(ids.length);
        // No twins side by side: no head within two seats of itself (rank neighbours, column of twos).
        const heads = pick.members.map((e) => e.head);
        heads.forEach((h, i) => {
          expect(heads[i + 1]).not.toBe(h);
          expect(heads[i + 2]).not.toBe(h);
        });
        // Outside a guarantee, Black heads are about 2 % of draws: at most one in a slice group.
        const guaranteed = Object.values(pick.guaranteed).flat().length;
        if (!guaranteed)
          expect(pick.members.filter((e) => african(m, e)).length).toBeLessThanOrEqual(1);
      }
    }
  });

  it('ART-07: the British pools use only the five heads of European descent, as no source puts Black men in these ranks', () => {
    for (const id of REDCOAT_POOLS) {
      const m = MANIFESTS[id]!;
      expect(Object.keys(m.heads).sort()).toEqual([
        'pool_m01',
        'pool_m02',
        'pool_m03',
        'pool_m04',
        'pool_m05',
      ]);
      expect(Object.values(m.heads).every((h) => h.ancestry !== 'african')).toBe(true);
    }
  });

  it('ART-07: one colourway per regiment (facing colour), the 23rd light company pinned to its file (S-33)', () => {
    const spec = (id: string) => readSpec<PoolSpec>(`pools/${id}.json`);
    expect(Object.keys(spec('redcoat-line-infantry').colorways!).sort()).toEqual([
      'cw-23rd',
      'cw-47th',
      'cw-4th',
      'cw-marines',
    ]);
    expect(Object.keys(spec('redcoat-light-infantry').colorways!)).toContain('cw-23rd');
    expect(Object.keys(spec('redcoat-gunner').colorways!)).toEqual(['cw-ra']);
    const light = spec('redcoat-light-infantry').colorways!;
    expect(Math.max(...Object.values(light).map((c) => c.weight ?? 1))).toBe(
      light['cw-23rd']!.weight,
    );
    const m = MANIFESTS['redcoat-light-infantry']!;
    for (const actor of ['pte-roberts', 'pte-jones', 'sergeant']) {
      expect(M12.actors.find((a) => a.id === actor)!.character).toBe('redcoat-light-infantry');
      expect(pickActor(m, M12.id, actor).colorway).toBe('cw-23rd');
    }
  });

  it('ART-07: every colourway part names a material group of the outfit', () => {
    for (const id of REDCOAT_POOLS) {
      const spec = readSpec<PoolSpec>(`pools/${id}.json`);
      const outfit = readSpec<{ garments: { part: string; material?: string }[] }>(
        `outfits/${spec.outfit}.json`,
      );
      const groups = new Set(outfit.garments.map((g) => g.material ?? g.part));
      for (const cw of Object.values(spec.colorways!))
        for (const part of Object.keys(cw.parts)) expect(groups.has(part)).toBe(true);
      // The hero tier allows 6 materials: groups + buttons + the body placeholder. The gunner is
      // allowed 7 on purpose: ART-16 added the lace and the hat tape as their own groups.
      expect(groups.size + 2).toBeLessThanOrEqual(spec.outfit === 'british-gunner' ? 7 : 6);
    }
  });
});
