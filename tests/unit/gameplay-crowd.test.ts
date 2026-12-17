/**
 * E-11c: crowds and pools. Pool looks for mission actors and groups (seeded, S-58), the
 * crowd detail governor, dressed members (composition from synthetic rigs, the driver, the
 * capsule hand-off), the smoke bank cache, the mission-flag exposure modifiers, and the
 * search back-off that keeps a blocked line from scanning the field every step.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import {
  AnimationClip,
  Bone,
  BufferAttribute,
  BufferGeometry,
  Group,
  MeshStandardMaterial,
  Scene,
  Skeleton,
  SkinnedMesh,
  type Object3D,
} from 'three/webgpu';
import { Rng } from '../../src/core/rng';
import { LookBook, poolManifestPath, poolsUsed } from '../../src/gameplay/npc/looks';
import {
  type CrowdBudget,
  assignLodFloors,
  crowdCapFor,
  dressRangeFor,
  farTrimKeeps,
  floorCounts,
  lodFloorForRank,
  shadowBudgetFor,
} from '../../src/gameplay/npc/crowd-tiers';
import { EXPOSURE_FLAGS, PlayerExposure, RAN_SECONDS } from '../../src/gameplay/npc/exposure';
import { DressedCrowd } from '../../src/gameplay/npc/npc-dressed';
import { TIMING_TIMEOUT_MS, bestOf, timeMs } from './helpers/timing';
import { NpcView } from '../../src/gameplay/npc/npc-view';
import {
  ColorwayMaterials,
  type Composed,
  PoolDresser,
  composeMember,
  hairPathOf,
} from '../../src/gameplay/npc/pool-dress';
import { benchBattle } from '../../src/gameplay/npc/npc-system';
import { NpcWorld } from '../../src/gameplay/npc/npc-world';
import type { PlayerCues } from '../../src/gameplay/npc/perception';
import {
  POOL_FORMAT,
  POOL_VERSION,
  validatePoolManifest,
  type PoolEntry,
  type PoolManifest,
} from '../../src/gameplay/npc/pool-source';
import { SmokeField } from '../../src/gameplay/weapons/smoke';
import { FIRE_SPREAD } from '../../src/gameplay/npc/npc-combat-tuning';
import { M11 } from '../../src/missions/data/m11-the-green';
import { M12 } from '../../src/missions/data/m12-bridge-and-road';
import type { GroupDef, MissionDef } from '../../src/missions/schema';
import { ANIM_CONTRACT, type AnimSetManifest } from '../../src/render/anim/contract';
import type { CharacterAsset } from '../../src/render/anim/assets';
import type { AnimSystem } from '../../src/render/anim/anim-system';
import { AnimatedCharacter, type Placement } from '../../src/render/anim/character';
import { sampleMission } from './fixtures/sample-mission';

const DT = 1 / 60;

// ---------------------------------------------------------------------------
// Manifests composed from the tracked pool specs (the built ones are pipeline output).
// ---------------------------------------------------------------------------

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

const OUTFIT = 'male-civilian-farmer';
const PARTS = ['shirt', 'waistcoat', 'breeches', 'stockings'] as const;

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
    outfits: {
      [spec.outfit]: {
        glb: `outfits/${spec.outfit}/hero_m/${spec.outfit}.glb`,
        materials: Object.fromEntries(PARTS.map((p) => [p, `${spec.outfit}_${p}`])),
        lods: {},
      },
    },
    colorways: Object.fromEntries(
      cwIds.map((c) => [
        c,
        {
          label: colorways[c]!.label,
          parts: Object.fromEntries(
            PARTS.map((p, i) => [
              p,
              {
                tint: '#808080',
                baseColorFactor: [0.1 * (i + 1), 0.2, 0.3] as [number, number, number],
              },
            ]),
          ),
        },
      ]),
    ),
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
const MANIFESTS = new Map(POOL_IDS.map((id) => [id, composeManifest(id)]));

const african = (m: PoolManifest, e: PoolEntry): boolean => m.heads[e.head]!.ancestry === 'african';

// ---------------------------------------------------------------------------
// Looks
// ---------------------------------------------------------------------------

describe('pool looks (E-11c)', () => {
  it('the composed manifests are valid and addressed by the character id', () => {
    for (const m of MANIFESTS.values()) expect(validatePoolManifest(m)).toEqual([]);
    expect(poolManifestPath('militia-man')).toBe('pools/militia-man/militia-man.pool.json');
    // The civilian, militia and British pools M12 draws from all have a manifest (ART-07, ART-23).
    expect(poolsUsed(M12, (id) => MANIFESTS.has(id))).toEqual([
      'civilian-farmer',
      'militia-man',
      'militia-minuteman',
      'redcoat-gunner',
      'redcoat-light-infantry',
      'redcoat-line-infantry',
      'redcoat-officer',
    ]);
    expect(poolsUsed(M12, () => false)).toEqual([]);
  });

  it('S-58: g-concord members 4 and 8 are the two Black militiamen, by seat, every time', () => {
    const book = new LookBook(M12, MANIFESTS);
    const g = M12.groups.find((x) => x.id === 'g-concord')!;
    const m = MANIFESTS.get(g.character)!;
    const seats = [4, 8].map((n) =>
      book.forAgent({
        id: `g-concord#${n}`,
        actor: null,
        group: 'g-concord',
        member: n,
        character: g.character,
      }),
    );
    expect(seats.every((e) => e && african(m, e))).toBe(true);
    expect(new Set(seats.map((e) => e!.head)).size).toBe(2);
    // A fresh book (a new load, a restored save) gives the same men in the same seats.
    const again = new LookBook(M12, MANIFESTS);
    for (let n = 0; n < g.count; n++) {
      const a = book.forAgent({
        id: `g-concord#${n}`,
        actor: null,
        group: 'g-concord',
        member: n,
        character: g.character,
      });
      const b = again.forAgent({
        id: `g-concord#${n}`,
        actor: null,
        group: 'g-concord',
        member: n,
        character: g.character,
      });
      expect(a!.id).toBe(b!.id);
    }
  });

  it('Estabrook wears the pinned head; no M11 militia group shares it; barrett and brown are pinned in M12', () => {
    const book = new LookBook(M11, MANIFESTS);
    const e = book.forAgent({
      id: 'estabrook',
      actor: 'estabrook',
      group: null,
      member: 0,
      character: 'militia-man',
    });
    expect(e!.head).toBe('pool_m07');
    expect(e!.colorway).toBe('cw-brown');
    for (const g of M11.groups.filter((x) => x.character === 'militia-man')) {
      for (let n = 0; n < g.count; n++) {
        const l = book.forAgent({
          id: `${g.id}#${n}`,
          actor: null,
          group: g.id,
          member: n,
          character: g.character,
        });
        expect(l!.head).not.toBe('pool_m07');
      }
    }
    const b12 = new LookBook(M12, MANIFESTS);
    expect(
      b12.forAgent({
        id: 'barrett',
        actor: 'barrett',
        group: null,
        member: 0,
        character: 'civilian-farmer',
      })!.head,
    ).toBe('pool_m03');
    expect(
      b12.forAgent({
        id: 'brown',
        actor: 'brown',
        group: null,
        member: 0,
        character: 'civilian-farmer',
      })!.head,
    ).toBe('pool_m02');
  });

  it('a character with no pool stays a placeholder', () => {
    const book = new LookBook(M12, MANIFESTS);
    expect(
      book.forAgent({
        id: 'x#0',
        actor: null,
        group: 'g-guard',
        member: 0,
        character: 'native-man',
      }),
    ).toBeNull();
    expect(book.hasPool('militia-man')).toBe(true);
    expect(book.hasPool('redcoat-line-infantry')).toBe(true);
    expect(book.hasPool('redcoat-grenadier')).toBe(true);
    expect(book.hasPool('native-man')).toBe(false);
  });

  it('describes every group and actor with a pool, and preloads each distinct entry once', () => {
    const book = new LookBook(M11, MANIFESTS);
    const d = book.describe();
    const g = M11.groups.find((x) => x.id === 'g-militia-line')!;
    expect(d['g-militia-line']).toHaveLength(g.count);
    expect(d['estabrook']).toEqual(['pool_m07 cw-brown']);
    const ids = book.allEntries().map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

// ---------------------------------------------------------------------------
// Crowd tiers
// ---------------------------------------------------------------------------

describe('crowd detail tiers', () => {
  const low = { fullRig: 24, midLod: 60 };

  it('nearest fullRig unrestricted, next midLod at LOD2, the rest LOD3', () => {
    expect(lodFloorForRank(0, low)).toBe(0);
    expect(lodFloorForRank(23, low)).toBe(0);
    expect(lodFloorForRank(24, low)).toBe(2);
    expect(lodFloorForRank(83, low)).toBe(2);
    expect(lodFloorForRank(84, low)).toBe(3);
  });

  it('ranks by distance whatever the order men are listed in; ties go to the lower index', () => {
    const d = [30, 5, 5, 12, 80];
    const out = new Int8Array(d.length);
    assignLodFloors(d, { fullRig: 2, midLod: 2 }, out);
    // Nearest: index 1 and 2 (tie), then 3 and 0 (mid), then 4 (far).
    expect([...out]).toEqual([2, 0, 0, 2, 3]);
    expect(floorCounts(out)).toEqual({ full: 2, mid: 2, far: 1 });
  });

  it('79 men on Low: 24 unrestricted, 55 at LOD2, none at LOD3', () => {
    const d = Array.from({ length: 79 }, (_, i) => 3 + i * 0.7);
    const out = new Int8Array(79);
    assignLodFloors(d, low, out);
    expect(floorCounts(out)).toEqual({ full: 24, mid: 55, far: 0 });
  });

  it('shadow casters per preset grow with the preset', () => {
    expect(shadowBudgetFor('low')).toBe(8);
    expect(shadowBudgetFor('medium')).toBeGreaterThan(shadowBudgetFor('low'));
    expect(shadowBudgetFor('high')).toBeGreaterThan(shadowBudgetFor('medium'));
    expect(shadowBudgetFor('ultra')).toBeGreaterThan(shadowBudgetFor('high'));
  });

  it('caps the dressed men on Low, ranges grow with the preset, far trim keeps the body and garments', () => {
    expect(crowdCapFor('low', 60)).toBe(48);
    expect(crowdCapFor('medium', 120)).toBe(120);
    expect(dressRangeFor('low')).toBeLessThan(dressRangeFor('medium'));
    expect(dressRangeFor('medium')).toBeLessThan(dressRangeFor('high'));
    expect(dressRangeFor('ultra')).toBe(Number.POSITIVE_INFINITY);
    for (const part of ['body', 'coat', 'waistcoat', 'hat', 'hair', 'shoes', 'breeches'])
      expect([farTrimKeeps(part, 2), farTrimKeeps(part, 3)]).toEqual([true, true]);
    expect(farTrimKeeps('buttons', 2)).toBe(false);
    expect([farTrimKeeps('belts', 2), farTrimKeeps('belts', 3)]).toEqual([true, false]);
  });

  it(
    'is cheap: 300 men a frame in well under a millisecond',
    () => {
      const d = Array.from({ length: 300 }, (_, i) => ((i * 7919) % 300) + 1);
      const out = new Int8Array(300);
      const scratch: number[] = [];
      assignLodFloors(d, low, out, scratch);
      const perCall = bestOf(
        5,
        () =>
          timeMs(() => {
            for (let k = 0; k < 200; k++) assignLodFloors(d, low, out, scratch);
          }) / 200,
      );
      expect(perCall).toBeLessThan(1);
    },
    TIMING_TIMEOUT_MS,
  );
});

// ---------------------------------------------------------------------------
// Dressed members
// ---------------------------------------------------------------------------

function fixtureManifest(): AnimSetManifest {
  const standSpeeds = [1.0189, 1.0189, 2.9251, 4.1165, 2.0901, 1.6321, 1.6503, 1.5416];
  const crouchSpeeds = [1.0119, 1.1205, 1.2113];
  let k = 0;
  let kc = 0;
  return {
    set: 'fixture',
    contractVersion: ANIM_CONTRACT.version,
    glb: 'fixture.glb',
    bytes: 0,
    sampleFps: 30,
    clips: ANIM_CONTRACT.clips.map((c) => {
      const moving = c.blend.speed === 'manifest';
      let speed = 0;
      if (moving && c.stance === 'stand') speed = standSpeeds[k++] ?? 2;
      else if (moving) speed = crouchSpeeds[kc++] ?? 1;
      return {
        name: c.name,
        loop: c.loop,
        stance: c.stance,
        durationS: 1,
        frames: 31,
        rootSpeedMps: speed,
      };
    }),
  };
}

/** A tiny skinned mesh on the given bones. */
function skinned(name: string, material: MeshStandardMaterial, bones: Bone[]): SkinnedMesh {
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array([0, 0, 0, 0, 1, 0, 1, 0, 0]), 3));
  g.setAttribute('skinIndex', new BufferAttribute(new Uint16Array(12), 4));
  g.setAttribute(
    'skinWeight',
    new BufferAttribute(new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]), 4),
  );
  const mesh = new SkinnedMesh(g, material);
  mesh.name = name;
  mesh.bind(new Skeleton(bones));
  return mesh;
}

/** A rig with the bones the character code reads by name (root first). */
function bones(): Bone[] {
  const names = ['Hips', 'Head', 'LeftEye', 'RightEye'];
  const out = names.map((n) => {
    const b = new Bone();
    b.name = n;
    return b;
  });
  out[0]!.add(out[1]!);
  out[1]!.add(out[2]!, out[3]!);
  return out;
}

const mat = (name: string): MeshStandardMaterial => {
  const m = new MeshStandardMaterial();
  m.name = name;
  return m;
};

function headScene(head: string): Group {
  const b = bones();
  const g = new Group();
  g.add(b[0]!);
  // One skin material per head file, shared by its LODs, as in a glb.
  const skin = mat(`${head}_skin`);
  g.add(skinned(`${head}_LOD0_head`, skin, b));
  g.add(skinned(`${head}_LOD0_eyes`, mat(`${head}_eyes`), b));
  g.add(skinned(`${head}_LOD1_head`, skin, b));
  return g;
}

function outfitScene(): Group {
  const b = bones();
  const g = new Group();
  g.add(b[0]!);
  for (let lod = 0; lod <= 3; lod++) {
    g.add(skinned(`hero_m_LOD${lod}_body`, mat('hero_m_skin'), b));
    for (const p of PARTS) g.add(skinned(`${OUTFIT}_LOD${lod}_${p}`, mat(`${OUTFIT}_${p}`), b));
  }
  return g;
}

function baseScene(): Group {
  const b = bones();
  const g = new Group();
  g.add(b[0]!);
  for (let lod = 0; lod <= 3; lod++) {
    g.add(skinned(`hero_m_LOD${lod}_body`, mat('hero_m_skin'), b));
    g.add(skinned(`hero_m_LOD${lod}_eyes`, mat('hero_m_eyes'), b));
  }
  return g;
}

function baseAsset(): CharacterAsset {
  const manifest = fixtureManifest();
  const clips = new Map(
    manifest.clips.map((c) => [c.name, new AnimationClip(c.name, c.durationS, [])]),
  );
  return {
    id: 'hero_m',
    template: baseScene(),
    set: { manifest, clips, rig: new Group() },
    tier: '512',
    skin: null,
  };
}

const meshNames = (root: Object3D): string[] => {
  const out: string[] = [];
  root.traverse((o) => {
    if ((o as SkinnedMesh).isSkinnedMesh) out.push(o.name);
  });
  return out;
};

describe('dressed pool members', () => {
  const m = MANIFESTS.get('militia-man')!;
  const entry = m.entries.find((e) => e.head === 'pool_m02' && e.colorway === 'cw-brown')!;
  const other = m.entries.find((e) => e.head === 'pool_m04' && e.colorway === 'cw-brown')!;

  it('composes head, outfit and base face parts on the head skeleton, body in the head skin', () => {
    const mats = new ColorwayMaterials(m);
    const c = composeMember(
      { head: headScene('pool_m02'), outfit: outfitScene(), base: baseScene() },
      entry,
      m,
      mats,
    );
    expect(c.unbound).toBe(0);
    const names = meshNames(c.template);
    // LOD0 as built; from LOD1 on two meshes a LOD (skin, cloth); no face parts of the base.
    expect(names).toContain('pool_m02_LOD0_head');
    for (const lod of [1, 2, 3]) {
      expect(names).toContain(`${OUTFIT}_LOD${lod}_cloth`);
      expect(names).toContain(`hero_m_LOD${lod}_body`);
      expect(names.filter((n) => n.includes(`_LOD${lod}_`))).toHaveLength(2);
    }
    expect(names.filter((n) => /_eyes$/.test(n))).toEqual(['pool_m02_LOD0_eyes']);
    // The outfit body wears the head's skin (neck and hands match the face).
    const body = (c.template.getObjectByName('hero_m_LOD1_body') as SkinnedMesh)
      .material as MeshStandardMaterial;
    expect(body.name).toBe('pool_m02_skin');
    // All skinned meshes share one skeleton's bones.
    const skeletons = new Set<Skeleton>();
    c.template.traverse((o) => {
      if ((o as SkinnedMesh).isSkinnedMesh) skeletons.add((o as SkinnedMesh).skeleton);
    });
    const all = new Set<Object3D>();
    for (const s of skeletons) for (const b of s.bones) all.add(b);
    expect(all.size).toBe(4);
  });

  it('ART-26: the hair is its own glb, bound to the head skeleton with its own material', () => {
    const hair = (id: string): Group => {
      const b = bones();
      const g = new Group();
      g.add(b[0]!);
      for (const lod of [0, 1, 2]) g.add(skinned(`${id}_LOD${lod}_hair`, mat(`${id}_hair`), b));
      return g;
    };
    const mats = new ColorwayMaterials(m);
    const withHair = composeMember(
      {
        head: headScene('pool_m02'),
        hair: hair('pool_m02'),
        outfit: outfitScene(),
        base: baseScene(),
      },
      entry,
      m,
      mats,
    );
    expect(withHair.unbound).toBe(0);
    const names = meshNames(withHair.template);
    // LOD0 hair stays a mesh; the far hair joins the cloth mesh of its LOD.
    expect(names.filter((n) => n.endsWith('_hair'))).toEqual(['pool_m02_LOD0_hair']);
    expect(names).toContain('pool_m02_LOD2_cloth');
    const mesh = withHair.template.getObjectByName('pool_m02_LOD0_hair') as SkinnedMesh;
    // Its own material (not the skin, not a colourway), on the member's one skeleton.
    expect((mesh.material as MeshStandardMaterial).name).toBe('pool_m02_hair');
    const skeletons = new Set<Skeleton>();
    withHair.template.traverse((o) => {
      if ((o as SkinnedMesh).isSkinnedMesh) skeletons.add((o as SkinnedMesh).skeleton);
    });
    const all = new Set<Object3D>();
    for (const sk of skeletons) for (const bn of sk.bones) all.add(bn);
    expect(all.size).toBe(4);
    // No hair file, a bare head.
    const bare = composeMember(
      { head: headScene('pool_m02'), outfit: outfitScene(), base: baseScene() },
      entry,
      m,
      mats,
    );
    expect(meshNames(bare.template).some((n) => n.endsWith('_hair'))).toBe(false);
  });

  it('hairPathOf reads the variant an entry wears, else the head default, else none', () => {
    const e = {
      ...entry,
      lods: [{ files: ['a.head.glb', 'b.hair-club.glb', 'o.glb'], nodes: [] }],
    };
    expect(hairPathOf(e as never, undefined)).toBe('b.hair-club.glb');
    const bald = { ...entry, lods: [{ files: ['a.head.glb', 'o.glb'], nodes: [] }] };
    expect(hairPathOf(bald as never, undefined)).toBeNull();
    expect(
      hairPathOf(
        bald as never,
        { hair: { glb: 'h.hair-natural.glb', nodes: {}, bytes: 1 } } as never,
      ),
    ).toBe('h.hair-natural.glb');
  });

  it('the dresser fetches the hair file, waits for it, and makes a bald man if it fails', async () => {
    const hairEntry = (hairFile: string): PoolEntry =>
      ({
        ...entry,
        id: entry.id + '-hair',
        lods: [{ files: ['x.head.glb', hairFile, 'outfits/x.glb'], nodes: [] }],
      }) as PoolEntry;
    const loads: string[] = [];
    const dresser = new PoolDresser({
      renderer: null,
      packs: null as never,
      tier: '512',
      base: baseAsset(),
      manifests: MANIFESTS,
      load: async (path) => {
        loads.push(path);
        if (path.includes('hair-broken')) throw new Error('missing');
        if (path.includes('hair')) {
          const b = bones();
          const g = new Group();
          g.add(b[0]!);
          g.add(skinned('pool_m02_LOD0_hair', mat('pool_m02_hair'), b));
          return { scene: g };
        }
        return { scene: path.includes('outfits') ? outfitScene() : headScene(path.split('/')[1]!) };
      },
    });
    const good = hairEntry('characters/pool_m02/pool_m02.hair-club.glb');
    expect(dresser.request(good, 'militia-man')).toBeNull();
    await new Promise((r) => setTimeout(r, 0));
    expect(loads).toContain('characters/pool_m02/pool_m02.hair-club.glb');
    const asset = dresser.request(good, 'militia-man')!;
    expect(meshNames(asset.template)).toContain('pool_m02_LOD0_hair');
    // A hair file that fails: bald, not a placeholder.
    const broken: PoolEntry = {
      ...hairEntry('characters/pool_m02/pool_m02.hair-broken.glb'),
      id: 'x/broken',
    };
    dresser.request(broken, 'militia-man');
    await new Promise((r) => setTimeout(r, 0));
    const bald = dresser.request(broken, 'militia-man');
    expect(bald).not.toBeNull();
    expect(meshNames(bald!.template).some((n) => n.endsWith('_hair'))).toBe(false);
  });

  it('a head with a scale scales the whole composed member (a child on the adult rig)', () => {
    const kid: PoolManifest = {
      ...m,
      heads: { ...m.heads, pool_m02: { ...m.heads['pool_m02']!, scale: 0.74 } },
    };
    const c = composeMember(
      { head: headScene('pool_m02'), outfit: outfitScene(), base: baseScene() },
      entry,
      kid,
      new ColorwayMaterials(kid),
    );
    expect(c.template.scale.x).toBeCloseTo(0.74, 6);
    expect(c.template.scale.y).toBeCloseTo(0.74, 6);
    const adult = composeMember(
      { head: headScene('pool_m02'), outfit: outfitScene(), base: baseScene() },
      entry,
      m,
      new ColorwayMaterials(m),
    );
    expect(adult.template.scale.x).toBe(1);
  });

  it('a colourway that hides a part leaves that part off every LOD of the outfit', () => {
    const hidden: PoolManifest = {
      ...m,
      colorways: {
        ...m.colorways,
        'cw-brown': { ...m.colorways['cw-brown']!, hide: ['waistcoat'] },
      },
    };
    const c = composeMember(
      { head: headScene('pool_m02'), outfit: outfitScene(), base: baseScene() },
      entry,
      hidden,
      new ColorwayMaterials(hidden),
    );
    const names = meshNames(c.template);
    expect(names.filter((n) => n.endsWith('_waistcoat'))).toEqual([]);
    expect(names).toContain(`${OUTFIT}_LOD1_cloth`);
    // The body is never a hideable part, and an unrelated colourway still wears the part.
    expect(names).toContain('hero_m_LOD1_body');
    const plain = composeMember(
      { head: headScene('pool_m02'), outfit: outfitScene(), base: baseScene() },
      entry,
      m,
      new ColorwayMaterials(m),
    );
    expect(meshNames(plain.template).filter((n) => n.endsWith('_waistcoat')).length).toBe(1);
    const verts = (c: Composed): number =>
      (c.template.getObjectByName(`${OUTFIT}_LOD1_cloth`) as SkinnedMesh).geometry.getAttribute(
        'position',
      ).count;
    // The hidden waistcoat's vertices are not in the far cloth mesh either.
    expect(verts(c)).toBeLessThan(verts(plain));
  });

  it('outfit parts of one material are one mesh from LOD1 on; LOD0 is as built, and the geometry is shared', () => {
    // Shirt and waistcoat wear one original material (as the redcoat's belts, breeches, shirt, ...).
    const sharedOutfit = (): Group => {
      const b = bones();
      const g = new Group();
      g.add(b[0]!);
      const white = mat(`${OUTFIT}_shirt`);
      for (let lod = 0; lod <= 3; lod++) {
        g.add(skinned(`hero_m_LOD${lod}_body`, mat('hero_m_skin'), b));
        const shirt = skinned(`${OUTFIT}_LOD${lod}_shirt`, white, b);
        shirt.geometry.setAttribute(
          'uv',
          new BufferAttribute(new Float32Array([0, 0, 1, 0, 0, 1]), 2),
        );
        g.add(shirt);
        // One part carries a tangent attribute the other lacks, as real glb parts do.
        const waist = skinned(`${OUTFIT}_LOD${lod}_waistcoat`, white, b);
        waist.geometry.setAttribute('tangent', new BufferAttribute(new Float32Array(12), 4));
        // And stores its uv as normalised Uint16 where the shirt has Float32 (quantised glb parts).
        waist.geometry.setAttribute(
          'uv',
          new BufferAttribute(new Uint16Array([0, 0, 65535, 0, 0, 65535]), 2, true),
        );
        g.add(waist);
        g.add(skinned(`${OUTFIT}_LOD${lod}_breeches`, mat(`${OUTFIT}_breeches`), b));
      }
      return g;
    };
    const mats = new ColorwayMaterials(m);
    const outfitFile = sharedOutfit();
    const compose = (e: PoolEntry) =>
      composeMember({ head: headScene(e.head), outfit: outfitFile, base: baseScene() }, e, m, mats);
    const a = compose(entry);
    const count = (c: Composed, lod: number): number =>
      c.meshes.filter((n) => n.startsWith(`${OUTFIT}_LOD${lod}_`)).length;
    // LOD0 keeps all three parts; LOD1 to LOD3 draw every garment as one cloth mesh.
    expect(count(a, 0)).toBe(3);
    for (const lod of [1, 2, 3]) expect(count(a, lod)).toBe(1);
    const cloth = a.template.getObjectByName(`${OUTFIT}_LOD1_cloth`) as SkinnedMesh;
    // Shirt, waistcoat and breeches (3 vertices each) with one vertex colour per part.
    expect(cloth.geometry.getAttribute('position').count).toBe(9);
    expect(cloth.geometry.getAttribute('color').itemSize).toBe(3);
    expect(cloth.geometry.getAttribute('tangent')).toBeUndefined();
    expect((cloth.material as MeshStandardMaterial).vertexColors).toBe(true);
    expect(a.template.getObjectByName(`${OUTFIT}_LOD0_waistcoat`)).toBeDefined();
    // A second man of the same outfit and colourway reuses the joined geometry, not another copy.
    const b = compose(other);
    const cloth1b = b.template.getObjectByName(`${OUTFIT}_LOD1_cloth`) as SkinnedMesh;
    expect(mats.mergedAway).toBeGreaterThan(0);
    expect(cloth1b.material).toBe(cloth.material);
  });

  it('a colourway with a skinTint gives face and body one cloned, tinted skin; the shared one is untouched', () => {
    const tinted: PoolManifest = {
      ...m,
      colorways: {
        ...m.colorways,
        'cw-brown': { ...m.colorways['cw-brown']!, skinTint: [0.5, 0.25, 1] },
      },
    };
    const head = headScene('pool_m02');
    const shared = (head.getObjectByName('pool_m02_LOD0_head') as SkinnedMesh)
      .material as MeshStandardMaterial;
    shared.color.setRGB(0.8, 0.8, 0.8);
    const mats = new ColorwayMaterials(tinted);
    const c = composeMember(
      { head, outfit: outfitScene(), base: baseScene() },
      entry,
      tinted,
      mats,
    );
    const face = (c.template.getObjectByName('pool_m02_LOD0_head') as SkinnedMesh)
      .material as MeshStandardMaterial;
    // From LOD1 the head and the body are one skin mesh (named for the body).
    const face1 = (c.template.getObjectByName('hero_m_LOD1_body') as SkinnedMesh)
      .material as MeshStandardMaterial;
    expect(c.template.getObjectByName('pool_m02_LOD1_head')).toBeUndefined();
    const body = (c.template.getObjectByName('hero_m_LOD1_body') as SkinnedMesh)
      .material as MeshStandardMaterial;
    // Face (every LOD) and hands (the body) wear the same tinted clone.
    expect(face).not.toBe(shared);
    expect(face1).toBe(face);
    expect(body).toBe(face);
    expect([face.color.r, face.color.g, face.color.b]).toEqual([
      expect.closeTo(0.4, 5),
      expect.closeTo(0.2, 5),
      expect.closeTo(0.8, 5),
    ]);
    // The shared head material keeps its colour, and a second member reuses the clone.
    expect([shared.color.r, shared.color.g, shared.color.b]).toEqual([
      expect.closeTo(0.8, 5),
      expect.closeTo(0.8, 5),
      expect.closeTo(0.8, 5),
    ]);
    expect(mats.skin(shared, 'cw-brown')).toBe(mats.skin(shared, 'cw-brown'));
    // An untinted colourway wears the shared skin as before.
    const plain = composeMember(
      { head: headScene('pool_m02'), outfit: outfitScene(), base: baseScene() },
      entry,
      m,
      new ColorwayMaterials(m),
    );
    expect((plain.template.getObjectByName('hero_m_LOD1_body') as SkinnedMesh).material).toBe(
      (plain.template.getObjectByName('pool_m02_LOD0_head') as SkinnedMesh).material,
    );
  });

  it('colourway materials are cloned once per colourway and part and carry the manifest colour', () => {
    const mats = new ColorwayMaterials(m);
    const a = composeMember(
      { head: headScene('pool_m02'), outfit: outfitScene(), base: baseScene() },
      entry,
      m,
      mats,
    );
    const b = composeMember(
      { head: headScene('pool_m04'), outfit: outfitScene(), base: baseScene() },
      other,
      m,
      mats,
    );
    const shirtA = (a.template.getObjectByName(`${OUTFIT}_LOD0_shirt`) as SkinnedMesh)
      .material as MeshStandardMaterial;
    const shirtB = (b.template.getObjectByName(`${OUTFIT}_LOD0_shirt`) as SkinnedMesh)
      .material as MeshStandardMaterial;
    expect(shirtA).toBe(shirtB);
    expect(shirtA.name).toBe(`${OUTFIT}_shirt@cw-brown`);
    const k = m.colorways['cw-brown']!.parts['shirt']!.baseColorFactor;
    expect([shirtA.color.r, shirtA.color.g, shirtA.color.b]).toEqual(k);
    // The far cloth material is one per colourway too, shared by both men.
    const clothA = (a.template.getObjectByName(`${OUTFIT}_LOD1_cloth`) as SkinnedMesh).material;
    const clothB = (b.template.getObjectByName(`${OUTFIT}_LOD1_cloth`) as SkinnedMesh).material;
    expect(clothA).toBe(clothB);
    // Another colourway is another material.
    const third = m.entries.find((e) => e.head === 'pool_m02' && e.colorway === 'cw-grey')!;
    const c = composeMember(
      { head: headScene('pool_m02'), outfit: outfitScene(), base: baseScene() },
      third,
      m,
      mats,
    );
    const shirtC = (c.template.getObjectByName(`${OUTFIT}_LOD0_shirt`) as SkinnedMesh).material;
    expect(shirtC).not.toBe(shirtA);
  });

  it('the dresser loads files once, answers null while loading, then an asset (and survives a failure)', async () => {
    const loads: string[] = [];
    const dresser = new PoolDresser({
      renderer: null,
      packs: null as never,
      tier: '512',
      base: baseAsset(),
      manifests: MANIFESTS,
      load: async (path) => {
        loads.push(path);
        if (path.includes('pool_m03')) throw new Error('missing');
        return { scene: path.includes('outfits') ? outfitScene() : headScene(path.split('/')[1]!) };
      },
    });
    expect(dresser.request(entry, 'militia-man')).toBeNull();
    await Promise.resolve();
    await new Promise((r) => setTimeout(r, 0));
    const asset = dresser.request(entry, 'militia-man');
    expect(asset).not.toBeNull();
    expect(asset!.id).toBe(entry.id);
    expect(dresser.request(entry, 'militia-man')).toBe(asset);
    // A second entry on the same outfit loads only its own head.
    dresser.request(other, 'militia-man');
    await new Promise((r) => setTimeout(r, 0));
    expect(loads.filter((p) => p.includes('outfits'))).toHaveLength(1);
    expect(dresser.stats.composed).toBe(1);
    // A head that fails to load: the man stays a placeholder.
    const bad = m.entries.find((e) => e.head === 'pool_m03')!;
    dresser.request(bad, 'militia-man');
    await new Promise((r) => setTimeout(r, 0));
    expect(dresser.request(bad, 'militia-man')).toBeNull();
    expect(dresser.stats.failed).toBe(1);
  });
});

/** A patriot militia-man group of `count` standing in the open, plus a redcoat line with no pool. */
function crowdMission(count: number): MissionDef {
  const mission = sampleMission();
  delete mission.role.mount;
  mission.id = 'a4-lexington-green';
  mission.environment = { startHour: 12, weather: 'clear', season: 'spring' };
  mission.actors = [];
  const base: Omit<GroupDef, 'id' | 'side' | 'character' | 'count'> = {
    unit: 'Test',
    formation: 'line',
    spawn: { position: { x: 0, y: 0, z: 0 }, headingDeg: 0 },
    behavior: 'idle',
  };
  mission.groups = [
    { ...base, id: 'g-militia-line', side: 'patriot', character: 'militia-man', count },
    {
      ...base,
      id: 'g-reg',
      side: 'british',
      character: 'redcoat-line-infantry',
      count: 4,
      spawn: { position: { x: 0, y: 0, z: -30 }, headingDeg: 180 },
    },
  ];
  return mission;
}

const CUES: PlayerCues = { x: 0, y: 0, z: 20, speed: 0, crouched: false, seat: null, active: true };

describe('the dressed crowd', () => {
  function setup(
    count: number,
    budget: CrowdBudget = { fullRig: 24, midLod: 60, shadows: 8 },
    extra: Partial<ConstructorParameters<typeof DressedCrowd>[0]> = {},
  ) {
    const def = crowdMission(count);
    const manifests = new Map([['militia-man', MANIFESTS.get('militia-man')!]]);
    const looks = new LookBook(def, manifests);
    const dresser = new PoolDresser({
      renderer: null,
      packs: null as never,
      tier: '512',
      base: baseAsset(),
      manifests,
      load: async (path) => ({
        scene: path.includes('outfits') ? outfitScene() : headScene(path.split('/')[1]!),
      }),
    });
    for (const e of looks.allEntries()) dresser.preload(e, 'militia-man');
    const added: Array<{
      ch: AnimatedCharacter;
      driver: (ch: AnimatedCharacter, dt: number) => Placement;
    }> = [];
    let removed = 0;
    const anim = {
      add: (ch: AnimatedCharacter, driver: (c: AnimatedCharacter, dt: number) => Placement) => {
        added.push({ ch, driver });
        return () => {
          removed++;
          const i = added.findIndex((x) => x.ch === ch);
          if (i >= 0) added.splice(i, 1);
        };
      },
    } as unknown as AnimSystem;
    const scene = new Scene();
    // A frozen clock: the attach time budget never runs out, so the per-frame cap (6) rules and
    // these tests do not depend on how fast the machine is (E-11d; the budget has its own tests).
    const crowd = new DressedCrowd({ scene, anim, dresser, looks, budget, now: () => 0, ...extra });
    const world = new NpcWorld(def);
    return { def, world, crowd, scene, added, removed: () => removed, dresser };
  }

  const settle = (): Promise<void> => new Promise((r) => setTimeout(r, 5));

  it('dresses men whose pool is loaded (a few frames, capped), leaves the redcoats as capsules', async () => {
    const { world, crowd, scene, added } = setup(20);
    crowd.sync(world, 0, { x: 0, z: 20 });
    expect(crowd.count).toBe(0);
    await settle();
    crowd.sync(world, 0, { x: 0, z: 20 });
    // Six new characters per frame.
    expect(crowd.count).toBe(6);
    expect(crowd.stats.deferred).toBeGreaterThan(0);
    for (let i = 0; i < 4; i++) crowd.sync(world, 0, { x: 0, z: 20 });
    expect(crowd.count).toBe(20);
    expect(added).toHaveLength(20);
    expect(world.agents.filter((a) => crowd.has(a.id))).toHaveLength(20);
    expect(world.agents.filter((a) => a.group === 'g-reg' && crowd.has(a.id))).toHaveLength(0);
    expect(scene.children.length).toBe(20);
  });

  it('drives the character from the agent: heading, speed, stance, tipping over', async () => {
    const { world, crowd, added } = setup(8);
    await settle();
    // Six a frame, nearest first: two frames dress all eight.
    crowd.sync(world, 0.5, { x: 0, z: 20 });
    crowd.sync(world, 0.5, { x: 0, z: 20 });
    const a = world.agents.find((x) => x.group === 'g-militia-line')!;
    const { ch, driver } = added.find((x) => x.ch === crowd.character(a.id))!;
    // Walking east at 1.5 m/s: previous pose one step behind the current.
    a.px = a.st.x - 1.5 * DT;
    a.pz = a.st.z;
    a.st.heading = Math.PI / 2;
    a.pheading = Math.PI / 2;
    const place = driver(ch, DT);
    expect(ch.params.speed).toBeCloseTo(1.5, 5);
    expect(ch.params.vx).toBeCloseTo(1.5, 5);
    expect(ch.params.stance).toBe('stand');
    expect(ch.params.heading).toBeCloseTo(Math.PI / 2, 9);
    expect(place.x).toBeCloseTo(a.px + (a.st.x - a.px) * 0.5, 9);
    a.st.crouch = true;
    driver(ch, DT);
    expect(ch.params.stance).toBe('crouch');
    // Down: stops walking and tips over about the feet, to near flat.
    a.st.down = true;
    a.st.fall = 1;
    driver(ch, DT);
    expect(ch.params.speed).toBe(0);
    expect(Math.abs(ch.model.rotation.x)).toBeGreaterThan(1.4);
    expect(Math.abs(ch.model.rotation.x)).toBeLessThanOrEqual(Math.PI / 2);
  });

  it('a man dressed after a casualty beside him does not flinch for it; the next one still does', async () => {
    const { world, crowd, added } = setup(8);
    await settle();
    const men = world.agents.filter((a) => a.group === 'g-militia-line');
    const a = men[1]!;
    world.hitAgent(men[0]!, 'test', true);
    expect(a.st.flinch).toBe(1);
    crowd.sync(world, 0, { x: 0, z: 20 });
    crowd.sync(world, 0, { x: 0, z: 20 });
    const ch = crowd.character(a.id)!;
    const flinch = vi.spyOn(ch.life!, 'flinch');
    const { driver } = added.find((x) => x.ch === ch)!;
    driver(ch, DT);
    expect(flinch).not.toHaveBeenCalled();
    world.hitAgent(men[2]!, 'test', true);
    driver(ch, DT);
    expect(flinch).toHaveBeenCalledTimes(1);
  });

  it('governs detail by rank: the budget sets the floors, nearest first', async () => {
    const { world, crowd } = setup(30, { fullRig: 5, midLod: 10, shadows: 7 });
    await settle();
    for (let i = 0; i < 6; i++) crowd.sync(world, 0, { x: 0, z: 20 });
    expect(crowd.count).toBe(30);
    const floors = world.agents
      .filter((a) => crowd.has(a.id))
      .map((a) => crowd.character(a.id)!.lodFloor);
    expect(floors.filter((f) => f === 0)).toHaveLength(5);
    expect(floors.filter((f) => f === 2)).toHaveLength(10);
    expect(floors.filter((f) => f === 3)).toHaveLength(15);
    // Only the nearest seven cast shadows.
    const casters = world.agents.filter(
      (a) => crowd.has(a.id) && crowd.character(a.id)!.shadowAllowed,
    );
    expect(casters).toHaveLength(7);
    crowd.governor = false;
    crowd.sync(world, 0, { x: 0, z: 20 });
    expect(
      world.agents
        .filter((a) => crowd.has(a.id))
        .every((a) => crowd.character(a.id)!.lodFloor === 0),
    ).toBe(true);
    const v = crowd.view() as { dressed: number; tiers: { full: number } };
    expect(v.dressed).toBe(30);
    expect(v.tiers.full).toBe(30);
  });

  it('dressed far men keep garments and drop only the face parts', async () => {
    const { world, crowd } = setup(3);
    await settle();
    crowd.sync(world, 0, { x: 0, z: 20 });
    const a = world.agents.find((x) => x.group === 'g-militia-line')!;
    const ch = crowd.character(a.id)!;
    // As made (at far detail), before any change of detail: already clothed.
    expect(
      ch.parts
        .filter((p) => p.mesh.visible)
        .map((p) => p.part)
        .sort(),
    ).toEqual(['body', 'cloth']);
    ch.setLod(2);
    const visible = ch.parts.filter((p) => p.mesh.visible).map((p) => p.mesh.name);
    expect(visible.some((n) => n.endsWith('_cloth'))).toBe(true);
    expect(visible).toHaveLength(2);
    expect(visible.some((n) => n.endsWith('_body'))).toBe(true);
    expect(visible.some((n) => n.endsWith('_eyes'))).toBe(false);
    // The bare rig default still shows the body alone.
    const bare = new AnimatedCharacter(baseAsset(), { footIk: false });
    bare.setLod(2);
    expect(bare.parts.filter((p) => p.mesh.visible).every((p) => p.part === 'body')).toBe(true);
  });

  it('a dropped man lets the renderer go of every mesh (E-21)', async () => {
    const { world, crowd } = setup(3);
    await settle();
    crowd.sync(world, 0, { x: 0, z: 20 });
    const a = world.agents.find((x) => x.group === 'g-militia-line')!;
    const ch = crowd.character(a.id)!;
    const told = new Set<unknown>();
    for (const p of ch.parts) p.mesh.addEventListener('dispose', () => told.add(p.mesh));
    expect(ch.parts.length).toBeGreaterThan(0);
    ch.dispose();
    expect(told.size).toBe(ch.parts.length);
    // Geometry and materials are shared with the asset: they stay usable.
    expect(ch.parts.every((p) => p.mesh.geometry.getAttribute('position') !== undefined)).toBe(
      true,
    );
  });

  it('removes a despawned group and re-dresses men the world rebuilt', async () => {
    const { world, crowd, added, removed } = setup(8);
    await settle();
    crowd.sync(world, 0, { x: 0, z: 20 });
    crowd.sync(world, 0, { x: 0, z: 20 });
    expect(crowd.count).toBe(8);
    world.despawnGroup('g-militia-line');
    crowd.sync(world, 0, { x: 0, z: 20 });
    expect(crowd.count).toBe(0);
    expect(removed()).toBe(8);
    expect(added).toHaveLength(0);
    world.spawnGroup('g-militia-line');
    crowd.sync(world, 0, { x: 0, z: 20 });
    crowd.sync(world, 0, { x: 0, z: 20 });
    expect(crowd.count).toBe(8);
    // The look is the same after the rebuild (seeded by mission, group and seat).
    const a = world.agents.find((x) => x.id === 'g-militia-line#3')!;
    expect(crowd.character(a.id)!.asset.id).toBe(
      new LookBook(
        crowdMission(8),
        new Map([['militia-man', MANIFESTS.get('militia-man')!]]),
      ).forAgent(a)!.id,
    );
  });

  it('hands bodies over from the capsule view and takes them back when dressing is off', async () => {
    const { world, crowd } = setup(6);
    await settle();
    const view = new NpcView(new Scene());
    view.setCrowd(crowd);
    view.update(world, 0, { x: 0, z: 20 }, false);
    expect(crowd.count).toBe(6);
    // 4 redcoats keep their capsules; the 6 dressed men have none.
    const bodies = (view as unknown as { bodies: { count: number } }).bodies;
    expect(bodies.count).toBe(4);
    crowd.enabled = false;
    view.update(world, 0, { x: 0, z: 20 }, false);
    expect(crowd.count).toBe(0);
    expect(bodies.count).toBe(10);
    view.dispose();
  });

  describe('attach queue (E-11d)', () => {
    const FOCUS = { x: 0, z: 20 };

    it('makes men under a per-frame time budget, at least one a frame', async () => {
      let t = 0;
      // Every clock read costs 1 ms; a man is made across several reads.
      const { world, crowd } = setup(20, undefined, {
        now: () => ++t,
        attach: { budgetMs: 3.5, hitchMs: 1e9 },
      });
      await settle();
      crowd.sync(world, 0, FOCUS);
      expect(crowd.count).toBe(1);
      expect(crowd.stats.deferred).toBeGreaterThan(0);
      for (let i = 0; i < 40 && crowd.count < 20; i++) crowd.sync(world, 0, FOCUS);
      expect(crowd.count).toBe(20);
      expect(crowd.queued).toBe(0);
    });

    it('makes the nearest men first, and men in front before men behind', async () => {
      const { world, crowd } = setup(20, undefined, { attach: { maxPerFrame: 3 } });
      await settle();
      const focus = { x: 0, z: 20 };
      crowd.sync(world, 0, focus);
      const men = world.agents.filter((a) => a.group === 'g-militia-line');
      const byDistance = [...men].sort(
        (a, b) =>
          Math.hypot(a.st.x - focus.x, a.st.z - focus.z) -
          Math.hypot(b.st.x - focus.x, b.st.z - focus.z),
      );
      const first = new Set(byDistance.slice(0, 3).map((a) => a.id));
      expect(men.filter((a) => crowd.has(a.id)).map((a) => a.id)).toEqual(
        men.filter((a) => first.has(a.id)).map((a) => a.id),
      );
      // A man behind the player ranks as farther: facing north (heading 0) from z = 20 the
      // line at z = 0 is ahead; facing south (heading pi) it is behind, so its score doubles.
      const { attachScore } = await import('../../src/gameplay/npc/attach-queue');
      expect(attachScore(0, -20, 0, 2.5)).toBe(20);
      expect(attachScore(0, -20, Math.PI, 2.5)).toBe(50);
    });

    it('skips frames while a long frame is in progress, but never starves the queue', async () => {
      let t = 0;
      const { world, crowd } = setup(20, undefined, { now: () => t });
      await settle();
      crowd.sync(world, 0, FOCUS);
      expect(crowd.count).toBe(6);
      for (let i = 0; i < 3; i++) {
        t += 200; // a 200 ms frame: a shader compile on the GPU thread
        crowd.sync(world, 0, FOCUS);
        expect(crowd.count).toBe(6);
      }
      expect(crowd.skippedFrames).toBe(3);
      t += 200;
      crowd.sync(world, 0, FOCUS); // the fourth long frame in a row: make some anyway
      expect(crowd.count).toBeGreaterThan(6);
    });

    it('shows no man of a new kind until a hidden stand-in has had its shaders compiled', async () => {
      let release!: () => void;
      const compile = vi.fn(
        () =>
          new Promise<void>((res) => {
            release = res;
          }),
      );
      const { world, crowd, scene } = setup(20, undefined, { compile });
      await settle();
      // The warm-up is a loading-screen step: it runs while something awaits whenReady().
      void crowd.whenReady({ timeoutMs: 0 });
      crowd.sync(world, 0, FOCUS);
      expect(compile).toHaveBeenCalledTimes(1);
      expect(crowd.count).toBe(0);
      // The stand-ins sit in the scene under the ground while the compile runs.
      expect(scene.children.length).toBeGreaterThan(0);
      expect(scene.children.every((c) => c.position.y < -1)).toBe(true);
      expect((crowd.view() as { priming: boolean }).priming).toBe(true);
      crowd.sync(world, 0, FOCUS);
      expect(crowd.count).toBe(0);
      release();
      await settle();
      crowd.sync(world, 0, FOCUS);
      // Stand-ins gone, men through.
      expect(crowd.count).toBe(6);
      expect(scene.children.length).toBe(6);
      expect(crowd.stats.primed).toBeGreaterThan(0);
      expect(compile).toHaveBeenCalledTimes(1);
    });

    it('with nobody waiting there is no warm-up: men are made at once under the budget', async () => {
      const compile = vi.fn(() => Promise.resolve());
      const { world, crowd } = setup(8, undefined, { compile });
      await settle();
      crowd.sync(world, 0, FOCUS);
      expect(compile).not.toHaveBeenCalled();
      expect(crowd.count).toBe(6);
    });

    it('survives a failing shader warm-up: the men come through anyway', async () => {
      const compile = vi.fn(() => Promise.reject(new Error('lost device')));
      const { world, crowd } = setup(8, undefined, { compile });
      await settle();
      void crowd.whenReady({ timeoutMs: 0 });
      crowd.sync(world, 0, FOCUS);
      await settle();
      crowd.sync(world, 0, FOCUS);
      expect(crowd.count).toBe(6);
    });

    it('whenReady resolves once every dressable man is dressed, with a larger budget meanwhile', async () => {
      let t = 0;
      const { world, crowd } = setup(20, undefined, {
        now: () => ++t,
        attach: { budgetMs: 3.5, drainBudgetMs: 60, hitchMs: 1e9 },
      });
      await settle();
      let result: { dressed: number; waiting: number; timedOut: boolean } | null = null;
      void crowd.whenReady().then((r) => (result = r));
      crowd.sync(world, 0, FOCUS);
      // Loading budget: several men in the first frame (play budget would allow one).
      expect(crowd.count).toBeGreaterThan(1);
      await Promise.resolve();
      expect(result).toBeNull();
      for (let i = 0; i < 40 && result === null; i++) {
        crowd.sync(world, 0, FOCUS);
        await Promise.resolve();
      }
      expect(crowd.count).toBe(20);
      expect(result).toEqual({ dressed: 20, waiting: 0, timedOut: false });
      expect((crowd.view() as { ready: boolean }).ready).toBe(true);
    });

    it('men past the dress range are capsules, a man walking out leaves past 1.15 times it and comes back inside it', async () => {
      const { world, crowd } = setup(6, { fullRig: 24, midLod: 60, shadows: 8, dressRange: 30 });
      await settle();
      for (let i = 0; i < 20; i++) {
        crowd.sync(world, 0, FOCUS);
        await Promise.resolve();
      }
      const all = world.agents.filter((a) => crowd.has(a.id));
      expect(all.length).toBeGreaterThan(0);
      const m = all[0]!;
      m.st.x = FOCUS.x;
      m.st.z = FOCUS.z - 32; // beyond the range, inside the hysteresis band: stays
      crowd.sync(world, 0, FOCUS);
      expect(crowd.has(m.id)).toBe(true);
      m.st.z = FOCUS.z - 40;
      crowd.sync(world, 0, FOCUS);
      expect(crowd.has(m.id)).toBe(false);
      expect((crowd.view() as { rangeDrops: number }).rangeDrops).toBe(1);
      for (let i = 0; i < 10; i++) {
        crowd.sync(world, 0, FOCUS);
        await settle();
      }
      expect(crowd.has(m.id)).toBe(false); // not re-dressed while out there
      m.st.z = FOCUS.z - 20;
      for (let i = 0; i < 20; i++) {
        crowd.sync(world, 0, FOCUS);
        await settle();
      }
      expect(crowd.has(m.id)).toBe(true);
    });

    it('whenReady gives up at its timeout, and a disposed crowd releases its waiters', async () => {
      const a = setup(4);
      // Never synced and never loaded: the wait times out.
      const r = await a.crowd.whenReady({ timeoutMs: 15 });
      expect(r.timedOut).toBe(true);
      const b = setup(4);
      const p = b.crowd.whenReady({ timeoutMs: 60_000 });
      b.crowd.dispose();
      expect(await p).toMatchObject({ timedOut: true });
    });

    it('the preset cap holds the dressed men to its number, the rest stay capsules the muster ignores, and a nearer man takes the place of the farthest', async () => {
      const { world, crowd } = setup(20, { fullRig: 24, midLod: 60, shadows: 8, crowd: 6 });
      await settle();
      let done = false;
      void crowd.whenReady().then(() => (done = true));
      for (let i = 0; i < 20; i++) {
        crowd.sync(world, 0, FOCUS);
        await Promise.resolve();
      }
      expect(crowd.count).toBe(6);
      expect(done).toBe(true);
      const view = crowd.view() as { capped: number; cap: number };
      expect(view.cap).toBe(6);
      expect(view.capped).toBe(14);
      // A capsule walks up to the player and one dressed man walks far off: they trade places.
      const militia = world.agents.filter((a) => a.character === 'militia-man');
      const near = militia.find((a) => !crowd.has(a.id))!;
      const far = militia.find((a) => crowd.has(a.id))!;
      near.st.x = 0;
      near.st.z = 19;
      far.st.x = 0;
      far.st.z = -80;
      for (let i = 0; i < 12; i++) {
        crowd.sync(world, 0, FOCUS);
        await settle();
      }
      expect(crowd.has(near.id)).toBe(true);
      expect(crowd.has(far.id)).toBe(false);
      expect(crowd.count).toBe(6);
      expect((crowd.view() as { capSwaps: number }).capSwaps).toBeGreaterThan(0);
      // Lowering the cap at run time sheds the farthest men at once.
      crowd.budget.crowd = 3;
      crowd.sync(world, 0, FOCUS);
      expect(crowd.count).toBe(3);
      expect(crowd.has(near.id)).toBe(true);
      // Without a cap everyone is dressed (the existing behaviour).
      const open = setup(20);
      await settle();
      for (let i = 0; i < 40; i++) {
        open.crowd.sync(open.world, 0, FOCUS);
        await Promise.resolve();
      }
      expect(open.crowd.count).toBe(20);
    });

    it('men whose pack is held are not waited for, request no files, and are dressed in place once it is released', async () => {
      const def = crowdMission(4);
      const manifests = new Map([['militia-man', MANIFESTS.get('militia-man')!]]);
      const looks = new LookBook(def, manifests);
      let held = true;
      const asked: string[] = [];
      const dresser = new PoolDresser({
        renderer: null,
        packs: { isHeld: () => held } as never,
        tier: '512',
        base: baseAsset(),
        manifests,
        load: async (path) => {
          asked.push(path);
          return {
            scene: path.includes('outfits') ? outfitScene() : headScene(path.split('/')[1]!),
          };
        },
      });
      for (const e of looks.allEntries()) dresser.preload(e, 'militia-man');
      expect(asked).toEqual([]);
      const anim = { add: () => () => undefined } as unknown as AnimSystem;
      const crowd = new DressedCrowd({
        scene: new Scene(),
        anim,
        dresser,
        looks,
        budget: { fullRig: 24, midLod: 60, shadows: 8 },
        now: () => 0,
      });
      const world = new NpcWorld(def);
      let done = false;
      void crowd.whenReady().then(() => (done = true));
      for (let i = 0; i < 8; i++) {
        crowd.sync(world, 0, FOCUS);
        await Promise.resolve();
      }
      // The muster is released at once: nobody waits for a pack that is still arriving.
      expect(done).toBe(true);
      expect(asked).toEqual([]);
      expect(crowd.count).toBe(0);
      expect((crowd.view() as { held: number }).held).toBe(4);
      // The pack is in: the files are asked for, and the same men are dressed where they stand.
      held = false;
      for (let i = 0; i < 30 && crowd.count < 4; i++) {
        crowd.sync(world, 0, FOCUS);
        await settle();
      }
      expect(asked.length).toBeGreaterThan(0);
      expect(crowd.count).toBe(4);
      expect((crowd.view() as { held: number }).held).toBe(0);
    });

    it('men whose files failed stay capsules and do not hold whenReady', async () => {
      const def = crowdMission(3);
      const manifests = new Map([['militia-man', MANIFESTS.get('militia-man')!]]);
      const looks = new LookBook(def, manifests);
      const dresser = new PoolDresser({
        renderer: null,
        packs: null as never,
        tier: '512',
        base: baseAsset(),
        manifests,
        load: () => Promise.reject(new Error('missing')),
      });
      for (const e of looks.allEntries()) dresser.preload(e, 'militia-man');
      const anim = { add: () => () => undefined } as unknown as AnimSystem;
      const crowd = new DressedCrowd({
        scene: new Scene(),
        anim,
        dresser,
        looks,
        budget: { fullRig: 24, midLod: 60, shadows: 8 },
        now: () => 0,
      });
      const world = new NpcWorld(def);
      await settle();
      let done = false;
      void crowd.whenReady().then(() => (done = true));
      for (let i = 0; i < 6; i++) {
        crowd.sync(world, 0, FOCUS);
        await Promise.resolve();
      }
      expect(crowd.count).toBe(0);
      expect(done).toBe(true);
    });
  });
});

// ---------------------------------------------------------------------------
// Smoke bank cache
// ---------------------------------------------------------------------------

type P3 = { x: number; y: number; z: number };

/** The uncached sight maths (what lineVisibility did before the cache), as the reference. */
function referenceVisibility(f: SmokeField, a: P3, b: P3): number {
  const sx = b.x - a.x;
  const sy = b.y - a.y;
  const sz = b.z - a.z;
  const len = Math.hypot(sx, sy, sz);
  if (len < 1e-6) return 1;
  const ux = sx / len;
  const uy = sy / len;
  const uz = sz / len;
  let depth = 0;
  for (const p of f.puffs) {
    const r = f.radius(p);
    const px = p.x - a.x;
    const py = p.y - a.y;
    const pz = p.z - a.z;
    const along = px * ux + py * uy + pz * uz;
    const cx = px - ux * along;
    const cy = py - uy * along;
    const cz = pz - uz * along;
    const d2 = cx * cx + cy * cy + cz * cz;
    if (d2 >= r * r) continue;
    const half = Math.sqrt(r * r - d2);
    const t0 = Math.max(0, along - half);
    const t1 = Math.min(len, along + half);
    if (t1 > t0) depth += (t1 - t0) * f.opacity(p);
  }
  return Math.exp(-depth * 1.2);
}

function bank(): SmokeField {
  const f = new SmokeField(new Rng('bank-cache'));
  for (let i = 0; i < 48; i++) {
    const p = f.spawn(
      'muzzle',
      { x: (i % 12) * 0.8, y: 1.4, z: -Math.floor(i / 12) * 1.5 },
      { x: 0, y: 0, z: 1 },
    );
    p.age = 1 + (i % 8);
  }
  f.step(DT);
  return f;
}

describe('smoke bank sight cache (E-11c)', () => {
  it('gives the same visibility and density as the uncached maths, rays through and past the bank', () => {
    const f = bank();
    const r = new Rng('rays');
    for (let i = 0; i < 400; i++) {
      const a = { x: r.range(-30, 50), y: r.range(0.2, 3), z: r.range(-40, 20) };
      const b =
        i % 2
          ? { x: r.range(0, 8), y: 1.4, z: r.range(-5, 0) }
          : { x: r.range(-30, 50), y: r.range(0.2, 3), z: r.range(-40, 20) };
      expect(f.lineVisibility(a, b)).toBeCloseTo(referenceVisibility(f, a, b), 12);
    }
    expect(f.densityAt({ x: 3, y: 1.4, z: -2 })).toBeGreaterThan(0);
    expect(f.densityAt({ x: 300, y: 1.4, z: 300 })).toBe(0);
  });

  it('rebuilds once per step (or spawn), not per ray, and notices a puff aged by hand', () => {
    const f = bank();
    const a = { x: -10, y: 1.5, z: -3 };
    const b = { x: 12, y: 1.5, z: -3 };
    const before = f.rebuilds;
    const v0 = f.lineVisibility(a, b);
    for (let i = 0; i < 100; i++) f.lineVisibility(a, b);
    expect(f.rebuilds - before).toBeLessThanOrEqual(1);
    expect(v0).toBeLessThan(1);
    // The musket's debug fill sets `age` directly: the cache must see it.
    for (const p of f.puffs) p.age = 60;
    const v1 = f.lineVisibility(a, b);
    expect(v1).toBeCloseTo(referenceVisibility(f, a, b), 12);
    f.step(DT);
    expect(f.lineVisibility(a, b)).toBeCloseTo(referenceVisibility(f, a, b), 12);
    f.clear();
    expect(f.lineVisibility(a, b)).toBe(1);
  });

  it('follows a tuning change', () => {
    const f = bank();
    const a = { x: -10, y: 1.4, z: -2 };
    const b = { x: 12, y: 1.4, z: -2 };
    const thick = f.lineVisibility(a, b);
    f.tuning.opacity = 0.2;
    expect(f.lineVisibility(a, b)).toBeGreaterThan(thick);
    expect(f.lineVisibility(a, b)).toBeCloseTo(referenceVisibility(f, a, b), 12);
  });
});

// ---------------------------------------------------------------------------
// Search back-off under a smoke bank
// ---------------------------------------------------------------------------

describe('blocked lines do not scan the field every step (E-11c)', () => {
  it('with every sight line blocked, each man searches about once per look, not once per step', () => {
    const mission = crowdMission(0);
    const line = (
      id: string,
      side: 'british' | 'patriot',
      x: number,
      headingDeg: number,
    ): GroupDef => ({
      id,
      unit: 'Test',
      side,
      character: side === 'british' ? 'redcoat-line-infantry' : 'militia-man',
      loadout: side === 'british' ? ['brown-bess-long'] : ['militia-musket'],
      count: 20,
      formation: 'line',
      spawn: { position: { x, y: 0, z: 0 }, headingDeg },
      behavior: 'line-hold',
    });
    mission.groups = [line('g-a', 'british', 0, 270), line('g-b', 'patriot', -50, 90)];
    let rays = 0;
    const w = new NpcWorld(mission, {
      sightLine: () => {
        rays++;
        return 0;
      },
    });
    w.setAlertness(3);
    for (let i = 0; i < 60; i++) w.step(DT, { ...CUES, z: -500 });
    rays = 0;
    for (let i = 0; i < 300; i++) w.step(DT, { ...CUES, z: -500 });
    // 40 men; unblocked this would be about 3 tries per man per step. A look every 0.25 s
    // (15 steps) with at most DRILL.sightTries rays each bounds it far lower.
    expect(rays / 300 / 40).toBeLessThan(0.5);
  });

  it('a real battle through a growing smoke bank costs the step no more than a few times a clear one', () => {
    // Headless numbers are noisy; this only guards against the old behaviour (a full scan per man per step).
    const run = (smoke: boolean): number => {
      let best = Infinity;
      for (let k = 0; k < 3; k++) best = Math.min(best, benchBattle(80, 6, { smoke }).usPerStep);
      return best;
    };
    run(true);
    const clear = run(false);
    const smoky = run(true);
    expect(smoky).toBeLessThan(clear * 4 + 400);
  });
});

// ---------------------------------------------------------------------------
// Mission-flag exposure
// ---------------------------------------------------------------------------

describe('player exposure from mission flags (E-11c, M12 7.5)', () => {
  it('maps the flags to exposure and aim spread', () => {
    const e = new PlayerExposure();
    e.poll(() => false);
    expect(e.mult).toBe(1);
    expect(e.spread).toBe(1);
    e.poll((f) => f === 'at-wall');
    expect(e.mult).toBe(EXPOSURE_FLAGS['at-wall']);
    expect(e.spread).toBeCloseTo(Math.sqrt(2), 9);
    e.poll((f) => f === 'flank-route');
    expect(e.spread).toBeCloseTo(1 / Math.sqrt(1.5), 9);
    e.poll((f) => f === 'flank-route' || f === 'at-wall');
    expect(e.mult).toBeCloseTo(0.75, 9);
    // A flag set to something other than true (a number, a string) is not these flags.
    e.poll(() => 'yes');
    expect(e.mult).toBe(1);
  });

  it('`ran` opens an 8 s window when it turns on, not when it was already set', () => {
    const e = new PlayerExposure();
    e.poll((f) => f === 'ran');
    expect(e.running).toBe(false);
    const f = new PlayerExposure();
    f.poll(() => false);
    f.poll((x) => x === 'ran');
    expect(f.running).toBe(true);
    expect(f.ranLeft).toBe(RAN_SECONDS);
    for (let i = 0; i < 60 * 7; i++) f.step(DT);
    expect(f.running).toBe(true);
    for (let i = 0; i < 90; i++) f.step(DT);
    expect(f.running).toBe(false);
    f.reset();
    f.poll((x) => x === 'ran');
    expect(f.running).toBe(false);
  });

  function exposureWorld(seed: number): NpcWorld {
    const mission = crowdMission(0);
    mission.id = `flags-${seed}`;
    mission.groups = [
      {
        id: 'g-light',
        unit: 'Test',
        side: 'british',
        character: 'redcoat-light-infantry',
        loadout: ['brown-bess-short'],
        count: 36,
        formation: 'line',
        spawn: { position: { x: 58, y: 0, z: 0 }, headingDeg: 270 },
        behavior: 'skirmish',
      },
    ];
    const w = new NpcWorld(mission);
    w.setAlertness(3);
    return w;
  }

  it('a wall cuts the hits the player takes, the open meadow raises them (N = 60 per case)', () => {
    const N = 60;
    const hitsFor = (mult: number): number => {
      let hits = 0;
      for (let i = 0; i < N; i++) {
        const w = exposureWorld(i);
        // The same spread the flags give, applied directly so the comparison is not a polling one.
        w.combat.exposure.mult = mult;
        w.combat.god = true;
        for (let s = 0; s < 60 * 12; s++)
          for (const e of w.step(DT, { ...CUES, z: 0, x: 0 })) if (e.type === 'playerHit') hits++;
      }
      return hits;
    };
    const wall = hitsFor(EXPOSURE_FLAGS['at-wall']!);
    const open = hitsFor(1);
    const meadow = hitsFor(EXPOSURE_FLAGS['flank-route']!);
    expect(wall).toBeLessThan(open);
    expect(open).toBeLessThan(meadow);
    expect(open).toBeGreaterThan(20);
  }, 120_000);

  it('the moving-mark factor is the M11 acceptance one', () => {
    // Re-measured in E-11c (see npc-combat-tuning.ts): x3 meets 10 to 15 % hit, under 3 % dead,
    // over 50 % dead standing.
    expect(FIRE_SPREAD.movingMark).toBe(3);
  });
});
