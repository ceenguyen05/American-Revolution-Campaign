/**
 * E-28: the art horse (horse.glb driven by the kit's gait tables), the placeholder fallback,
 * the frontier and Saratoga kits, and the leaf-season paints.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, it } from 'vitest';
import { Group, Mesh, MeshStandardMaterial, BoxGeometry, type Object3D } from 'three/webgpu';
import { Texture } from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { PACK_FORMAT, summarizePack, type PackIndex } from '../../src/core/assets/pack-format';
import { PackLoader } from '../../src/core/assets/pack-loader';
import {
  horseKit,
  horseLodFor,
  installHorseKit,
  parseHorseKit,
  resetHorseKit,
  requestHorseKit,
  type HorseKit,
} from '../../src/gameplay/horse/horse-kit';
import { HorseRig, coatTint } from '../../src/gameplay/horse/horse-rig';
import { horseProfile } from '../../src/gameplay/horse/horse-profiles';
import { HorseVisual } from '../../src/gameplay/horse/horse-view';
import { KIT_FILES, loadKits, parseKit } from '../../src/render/env/kits';
import {
  LEAF_PAINTS,
  bakedPaint,
  leafPalette,
  leafSpecies,
  repaintLeaves,
  tintImpostor,
} from '../../src/render/env/leaf-paint';

// The glb's coat map is KTX2; node has no transcoder, so an empty texture stands in.
// GLTFLoader reads `self.URL` for embedded images.
(globalThis as { self?: unknown }).self ??= globalThis;
const ktx2Stub = {
  load: (_url: string, onLoad: (t: Texture) => void) => onLoad(new Texture()),
} as unknown as Parameters<GLTFLoader['setKTX2Loader']>[0];

const PACKS = join(process.cwd(), 'public', 'packs');

/** The built folder of a pack (`public/packs/<id>/<hash>`), or null in a tree without packs. */
function packDir(id: string): string | null {
  const base = join(PACKS, id);
  if (!existsSync(base)) return null;
  const hash = readdirSync(base).find((h) => existsSync(join(base, h, 'manifest.json')));
  return hash ? join(base, hash) : null;
}

const commonDir = packDir('common');
const haveHorse = commonDir !== null && existsSync(join(commonDir, 'horse', 'horse.glb'));

/** A scene with the kit's node names and nothing else (no glb needed). */
function fakeScene(): Object3D {
  const mesh = (name: string): Mesh =>
    Object.assign(new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial()), { name });
  const root = new Group();
  const horse = new Group();
  horse.name = 'horse';
  for (let l = 0; l < 3; l++) horse.add(mesh(`horse_body_LOD${l}`));
  for (const id of ['FL', 'FR', 'HL', 'HR']) {
    const hip = new Group();
    hip.name = `leg_${id}`;
    const joint = new Group();
    joint.name = id[0] === 'F' ? `knee_${id}` : `hock_${id}`;
    for (let l = 0; l < 3; l++) {
      hip.add(mesh(`horse_upper${id}_LOD${l}`));
      joint.add(mesh(`horse_lower${id}_LOD${l}`));
    }
    hip.add(joint);
    horse.add(hip);
  }
  const tail = new Group();
  tail.name = 'tail';
  horse.add(tail);
  root.add(horse);
  return root;
}

const KIT_JSON = {
  gaits: {
    walk: gait(1.8, { HL: 0, FL: 0.25, HR: 0.5, FR: 0.75 }, 20, 18, 38, 30, 0.012),
    trot: gait(3.8, { FL: 0, HR: 0, FR: 0.5, HL: 0.5 }, 28, 24, 60, 45, 0.03),
    canter: gait(6, { HR: 0, HL: 0.33, FR: 0.33, FL: 0.66 }, 34, 30, 70, 55, 0.05),
    gallop: gait(11.5, { HR: 0, HL: 0.1, FR: 0.5, FL: 0.6 }, 46, 40, 85, 70, 0.08),
  },
  tailSwing: { walk: 6, trot: 10, canter: 14, gallop: 22 },
  anchors: { saddleSeat: [0, 1.5, -0.05] },
  lodDistances: [0, 18, 45],
};

function gait(
  speed: number,
  phase: Record<string, number>,
  sf: number,
  sh: number,
  ff: number,
  fh: number,
  bob: number,
): unknown {
  return {
    speed,
    stride: 2,
    phase,
    swingFront: sf,
    swingHind: sh,
    flexFront: ff,
    flexHind: fh,
    bob,
  };
}

function fakeKit(): HorseKit {
  return { scene: fakeScene(), data: parseHorseKit(KIT_JSON)! };
}

const state = (speed: number, phase: number, extra = {}) => ({
  speed,
  phase,
  downLeft: 0,
  dead: false,
  deadFor: 0,
  ...extra,
});
const POSE = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 };

beforeEach(() => resetHorseKit());

describe('horse kit tables', () => {
  it('parses the shipped horse.kit.json (speeds match the profiles)', () => {
    if (!haveHorse) return;
    const raw = JSON.parse(readFileSync(join(commonDir!, 'horse', 'horse.kit.json'), 'utf8'));
    const data = parseHorseKit(raw)!;
    expect(data).not.toBeNull();
    const p = horseProfile('horse-bay');
    for (const g of ['walk', 'trot', 'canter', 'gallop'] as const) {
      expect(data.gaits[g].speed).toBeCloseTo(p.speed[g], 1);
      expect(data.gaits[g].swingFront).toBeGreaterThan(0);
    }
    expect(data.anchors.saddleSeat).toBeDefined();
    expect(data.lodDistances).toEqual([0, 18, 45]);
  });

  it('rejects a kit without a gait table', () => {
    expect(parseHorseKit({})).toBeNull();
    expect(parseHorseKit({ gaits: { walk: {} } })).toBeNull();
  });

  it('picks the LOD by distance', () => {
    expect(horseLodFor(3, [0, 18, 45])).toBe(0);
    expect(horseLodFor(18, [0, 18, 45])).toBe(1);
    expect(horseLodFor(100, [0, 18, 45])).toBe(2);
  });
});

describe('HorseRig', () => {
  it('swings the hip by the kit phase, positive toward the nose, and folds the knee', () => {
    const rig = new HorseRig(fakeKit(), 0x4a2f1e, false);
    // Trot, cycle 0.25: FL phase 0 -> sin(pi/2) = 1 (full forward), cos = 0 (no flex yet).
    for (let i = 0; i < 30; i++) rig.update('trot', 0.25, 1);
    const hips = rig.hipAngles();
    expect(hips.FL).toBeCloseTo((28 * Math.PI) / 180, 3);
    expect(hips.HR).toBeCloseTo((24 * Math.PI) / 180, 3);
    // Diagonal pair opposite: FR is half a stride behind FL.
    expect(hips.FR).toBeCloseTo(-hips.FL, 3);
    // Cycle 0: FL sin 0, cos 1 -> hip 0, knee bent back (negative) by the full flex.
    for (let i = 0; i < 30; i++) rig.update('trot', 0, 1);
    const knee = rig.root.getObjectByName('knee_FL')!.rotation.x;
    expect(knee).toBeCloseTo(-(60 * Math.PI) / 180, 3);
    expect(rig.hipAngles().FL).toBeCloseTo(0, 3);
  });

  it('stands still at a halt and lies still when dead', () => {
    const rig = new HorseRig(fakeKit(), 0x4a2f1e, false);
    for (let i = 0; i < 30; i++) rig.update('gallop', 0.3, 1);
    expect(Math.abs(rig.hipAngles().FL)).toBeGreaterThan(0.1);
    for (let i = 0; i < 30; i++) rig.update('gallop', 0.3, 0);
    expect(rig.hipAngles().FL).toBeCloseTo(0, 5);
    for (let i = 0; i < 30; i++) rig.update('halt', 0.3, 1);
    expect(rig.hipAngles().FL).toBeCloseTo(0, 5);
  });

  it('blends a gait change instead of snapping', () => {
    const rig = new HorseRig(fakeKit(), 0x4a2f1e, false);
    for (let i = 0; i < 30; i++) rig.update('walk', 0.4, 1);
    const before = rig.hipAngles().FL;
    rig.update('gallop', 0.4, 1);
    const first = rig.hipAngles().FL;
    for (let i = 0; i < 30; i++) rig.update('gallop', 0.4, 1);
    const after = rig.hipAngles().FL;
    // One update moves a small share of the way, 30 reach the gallop pose.
    expect(Math.abs(first - before)).toBeLessThan(Math.abs(after - before) * 0.2);
    expect(rig.stats.blend).toBe(1);
  });

  it('shows one LOD at a time and tints the coat per horse', () => {
    const rig = new HorseRig(fakeKit(), 0x2a211c, false);
    rig.setViewerDistance(60);
    const vis = (n: string): boolean => rig.root.getObjectByName(n)!.visible;
    expect(vis('horse_body_LOD2')).toBe(true);
    expect(vis('horse_body_LOD0')).toBe(false);
    expect(vis('horse_upperFL_LOD1')).toBe(false);
    rig.setViewerDistance(2);
    expect(vis('horse_body_LOD0')).toBe(true);
    const dark = coatTint(0x2a211c);
    expect(dark.r).toBeLessThan(1);
    const bay = coatTint(0x4a2f1e);
    expect(bay.r).toBeCloseTo(1, 3);
  });
});

describe('HorseVisual fallback', () => {
  it('keeps the placeholder with no kit, then swaps to the art horse when it lands', () => {
    const v = new HorseVisual(horseProfile('horse-bay'), { kit: false });
    v.update(POSE, state(0, 0));
    expect(v.art).toBe(false);
    expect(v.root.getObjectByName('horse-body')).toBeDefined();
    const w = new HorseVisual(horseProfile('horse-bay'));
    w.update(POSE, state(1.8, 0.2));
    expect(w.art).toBe(false); // no pack in a unit test: placeholder stays
    expect(w.root.getObjectByName('horse-body')).toBeDefined();
    installHorseKit(fakeKit());
    w.update(POSE, state(1.8, 0.2));
    expect(w.art).toBe(true);
    expect(w.root.getObjectByName('horse-body')).toBeUndefined();
    expect(w.root.getObjectByName('leg_FL')).toBeDefined();
    // A horse made after the kit loaded is the art horse at once, with the seat socket kept.
    const x = new HorseVisual(horseProfile('horse-bay'));
    expect(x.art).toBe(true);
    expect(x.seat.parent).not.toBeNull();
    // The dead horse lies over and its legs stop.
    for (let i = 0; i < 5; i++) x.update(POSE, state(0, 0.3, { dead: true, deadFor: 5 }));
    expect(x.artRig!.hipAngles().FL).toBeCloseTo(0, 5);
    w.dispose();
    x.dispose();
    v.dispose();
  });

  it('requestHorseKit resolves null (never rejects) when no pack holds the glb', async () => {
    const loader = new PackLoader({ index: { format: PACK_FORMAT, blobOrigin: null, packs: [] } });
    await expect(requestHorseKit(loader)).resolves.toBeNull();
    expect(horseKit()).toBeNull();
  });

  it.runIf(haveHorse)('drives the real glb: all pivots and three LODs are there', async () => {
    const bytes = readFileSync(join(commonDir!, 'horse', 'horse.glb'));
    const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    const gltf = await new GLTFLoader()
      .setMeshoptDecoder(MeshoptDecoder)
      .setKTX2Loader(ktx2Stub)
      .parseAsync(buf as ArrayBuffer, '');
    const raw = JSON.parse(readFileSync(join(commonDir!, 'horse', 'horse.kit.json'), 'utf8'));
    const rig = new HorseRig({ scene: gltf.scene, data: parseHorseKit(raw)! }, 0x4a2f1e, false);
    for (let i = 0; i < 30; i++) rig.update('canter', 0.1, 1);
    const hips = rig.hipAngles();
    expect(Object.values(hips).some((a) => Math.abs(a) > 0.1)).toBe(true);
    rig.setLod(1);
    expect(rig.root.getObjectByName('horse_body_LOD1')!.visible).toBe(true);
    expect(rig.root.getObjectByName('horse_body_LOD0')!.visible).toBe(false);
    rig.dispose();
  });
});

describe('frontier and Saratoga kits', () => {
  it('are in the kit file list', () => {
    expect(KIT_FILES).toContain('env-frontier/env-frontier.kit.json');
    expect(KIT_FILES).toContain('env-saratoga/env-saratoga.kit.json');
  });

  it.runIf(packDir('set-03-frontier') !== null && packDir('set-08-saratoga') !== null)(
    'load through the pack loader with their impostor rings',
    async () => {
      const dirs = new Map([
        ['set-03-frontier', packDir('set-03-frontier')!],
        ['set-08-saratoga', packDir('set-08-saratoga')!],
      ]);
      const index: PackIndex = {
        format: PACK_FORMAT,
        blobOrigin: null,
        packs: [...dirs.values()].map((dir) => {
          const m = JSON.parse(readFileSync(join(dir, 'manifest.json'), 'utf8'));
          return summarizePack(m);
        }),
      };
      const loader = new PackLoader({
        index,
        fetch: async (url: string) => {
          const [, , packId, , ...rest] = url.split('/');
          const file = join(dirs.get(packId!)!, ...rest);
          return {
            ok: true,
            status: 200,
            json: async () => JSON.parse(readFileSync(file, 'utf8')),
          } as unknown as Response;
        },
      });
      const kits = await loadKits(loader);
      expect(kits.loaded).toEqual(
        expect.arrayContaining([
          'env-frontier/env-frontier.kit.json',
          'env-saratoga/env-saratoga.kit.json',
        ]),
      );
      const oak = kits.get('tree_fr_oak_a')!;
      expect(oak.cls).toBe('tree');
      expect(oak.impostor?.ring.frames).toBe(12);
      expect(kits.get('tree_sa_maple_a')?.impostor).not.toBeNull();
      expect(kits.get('fr_log_cabin')?.lods.length).toBeGreaterThan(0);
      expect(kits.get('sa_breastwork_a')).toBeDefined();
      expect(kits.skipped).toEqual([]);
    },
  );

  it('parseKit keeps the frontier glb path as a pack path', () => {
    const { assets } = parseKit(
      {
        assets: {
          tree_fr_oak_a: {
            glb: 'env-frontier/tree_fr_oak_a/tree_fr_oak_a.glb',
            class: 'tree',
            bbox: { min: [0, 0, 0], max: [1, 1, 1] },
          },
        },
      },
      'env-frontier/env-frontier.kit.json',
    );
    expect(assets[0]!.glb.startsWith('env-frontier/')).toBe(true);
  });
});

describe('leaf-season paints', () => {
  function leafTree(names: string[]): Object3D {
    const g = new Group();
    for (const n of names) {
      const m = new MeshStandardMaterial();
      m.name = n;
      m.color.setRGB(...(LEAF_PAINTS[n.replace('env_tree_leaf__', '')] ?? [1, 1, 1]));
      g.add(new Mesh(new BoxGeometry(1, 1, 1), m));
    }
    const bark = new MeshStandardMaterial();
    bark.name = 'env_bark_oak';
    g.add(new Mesh(new BoxGeometry(1, 1, 1), bark));
    return g;
  }

  it('reads the species and the baked paint from names', () => {
    expect(leafSpecies('tree_fr_oak_a')).toBe('oak');
    expect(leafSpecies('tree_sa_maple_b')).toBe('maple');
    expect(leafSpecies('tree_fr_chestnut')).toBe('chestnut');
    expect(leafSpecies('tree_fr_pine_a')).toBeNull();
    // ART-25: elm and apple have a leaf atlas of their own now.
    expect(leafSpecies('tree_elm_a')).toBe('elm');
    expect(leafSpecies('tree_pine_a')).toBeNull();
    expect(bakedPaint('env_tree_leaf__summer_oak_a')).toBe('summer_oak_a');
    expect(bakedPaint('env_bark_oak')).toBeNull();
  });

  it('has a palette for spring, summer and autumn, none for winter', () => {
    expect(leafPalette('oak', 'autumn')![0]).toEqual(LEAF_PAINTS.autumn_oak_a);
    expect(leafPalette('maple', 'autumn')).toHaveLength(3);
    const summer = leafPalette('oak', 'summer')![0]!;
    const spring = leafPalette('oak', 'spring')![0]!;
    expect(spring[1]).toBeGreaterThan(summer[1]);
    expect(leafPalette('oak', 'winter')).toBeNull();
  });

  it('repaints leaf materials on a clone and leaves the cached scene alone', () => {
    const scene = leafTree(['env_tree_leaf__summer_oak_a', 'env_tree_leaf__summer_oak_b']);
    const out = repaintLeaves(scene, 'tree_fr_oak_a', 'autumn')!;
    expect(out).not.toBeNull();
    const leaves = (root: Object3D): MeshStandardMaterial[] => {
      const r: MeshStandardMaterial[] = [];
      root.traverse((o) => {
        if (o instanceof Mesh && (o.material as MeshStandardMaterial).name.includes('leaf'))
          r.push(o.material as MeshStandardMaterial);
      });
      return r.sort((a, b) => a.name.localeCompare(b.name));
    };
    const [a, b] = leaves(out.scene);
    expect(a!.color.r).toBeCloseTo(LEAF_PAINTS.autumn_oak_a![0], 5);
    expect(b!.color.r).toBeCloseTo(LEAF_PAINTS.autumn_oak_b![0], 5);
    // The source scene still wears summer.
    const [sa] = leaves(scene);
    expect(sa!.color.g).toBeCloseTo(LEAF_PAINTS.summer_oak_a![1], 5);
    expect(sa).not.toBe(a);
    // Bark is shared, not cloned.
    let barkSrc: unknown;
    let barkOut: unknown;
    scene.traverse(
      (o) => o instanceof Mesh && o.material.name === 'env_bark_oak' && (barkSrc = o.material),
    );
    out.scene.traverse(
      (o) => o instanceof Mesh && o.material.name === 'env_bark_oak' && (barkOut = o.material),
    );
    expect(barkOut).toBe(barkSrc);
    // Autumn red over summer green: the impostor tint leans red.
    expect(out.tint[0]).toBeGreaterThan(out.tint[2]);
  });

  it('skips trees with no leaf cards, species without a palette, and winter', () => {
    const scene = leafTree(['env_tree_leaf__summer_oak_a']);
    expect(repaintLeaves(scene, 'tree_fr_pine_a', 'autumn')).toBeNull();
    expect(repaintLeaves(scene, 'tree_fr_oak_a', 'winter')).toBeNull();
    const bare = new Group();
    bare.add(new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial()));
    expect(repaintLeaves(bare, 'tree_fr_oak_a', 'autumn')).toBeNull();
  });

  it('tints an impostor clone without touching the original', () => {
    const imp = new Group();
    const mat = new MeshStandardMaterial();
    imp.add(new Mesh(new BoxGeometry(1, 1, 1), mat));
    const out = tintImpostor(imp, [2, 1, 0.5]);
    const m = (out.children[0] as Mesh).material as MeshStandardMaterial;
    // The tint is the exact paint ratio now (no peak normalisation).
    expect(m.color.r).toBeCloseTo(2);
    expect(m.color.g).toBeCloseTo(1);
    expect(m.color.b).toBeCloseTo(0.5);
    expect(mat.color.r).toBe(1);
    expect(mat.color.b).toBe(1);
  });
});
