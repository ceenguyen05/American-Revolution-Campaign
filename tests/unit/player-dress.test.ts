import {
  Bone,
  BufferAttribute,
  BufferGeometry,
  Group,
  MeshStandardMaterial,
  Skeleton,
  SkinnedMesh,
} from 'three/webgpu';
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import type { PackLoader } from '../../src/core/assets/pack-loader';
import type { Engine } from '../../src/core/engine';
import {
  attachPlayerDress,
  bodyMeshNames,
  firstPersonSkin,
  ROLE_COLORWAYS,
  ROLE_OUTFIT_POOLS,
  underShirt,
} from '../../src/gameplay/player/player-dress';
import { POOL_FORMAT, POOL_VERSION, type PoolManifest } from '../../src/gameplay/npc/pool-source';
import type { AnimatedCharacter } from '../../src/render/anim';

const BONES = ['Hips', 'Spine2', 'Neck', 'LeftHand'];

function rig(): Bone[] {
  const out = BONES.map((name) => Object.assign(new Bone(), { name }));
  for (const b of out.slice(1)) out[0]!.add(b);
  return out;
}

/** One triangle per bone index given, each fully weighted to that bone. */
function geometry(boneOfTriangle: number[]): BufferGeometry {
  const n = boneOfTriangle.length * 3;
  const joints = new Uint16Array(n * 4);
  const weights = new Float32Array(n * 4);
  boneOfTriangle.forEach((bone, t) => {
    for (let v = t * 3; v < t * 3 + 3; v++) {
      joints[v * 4] = bone;
      weights[v * 4] = 1;
    }
  });
  const g = new BufferGeometry();
  g.setAttribute('position', new BufferAttribute(new Float32Array(n * 3), 3));
  g.setAttribute('skinIndex', new BufferAttribute(joints, 4));
  g.setAttribute('skinWeight', new BufferAttribute(weights, 4));
  g.setIndex([...Array(n).keys()]);
  return g;
}

function skinned(name: string, bones: Bone[], material = new MeshStandardMaterial()): SkinnedMesh {
  const mesh = new SkinnedMesh(geometry([1, 2, 3]), material);
  mesh.name = name;
  mesh.bind(new Skeleton(bones));
  return mesh;
}

function scene(names: string[]): Group {
  const bones = rig();
  const g = new Group();
  g.add(bones[0]!);
  for (const n of names) g.add(skinned(n, bones));
  return g;
}

function manifest(id: string): PoolManifest {
  const lod = { files: ['x.glb'], nodes: ['x'] };
  return {
    format: POOL_FORMAT,
    version: POOL_VERSION,
    id,
    label: id,
    base: { character: 'hero_m', glb: 'characters/hero_m/hero_m.glb' },
    heads: {
      h: {
        glb: `${id}/head.glb`,
        skinMaterial: 'h_skin',
        lods: { '0': [], '1': [] },
        ancestry: 'european',
        skinTone: 2,
        ageYears: 25,
        label: 'h',
        bytes: {},
      },
    },
    outfits: { o: { glb: `${id}/outfit.glb`, materials: {} } },
    colorways: { c: { label: 'c', parts: {} } },
    accessories: {},
    guarantees: [],
    pins: [],
    entries: [
      {
        id: `${id}/h/c`,
        head: 'h',
        skinTone: 2,
        outfit: 'o',
        colorway: 'c',
        accessories: [],
        weight: 1,
        lods: [lod, lod, lod, lod],
      },
    ],
  } as unknown as PoolManifest;
}

function setup() {
  const model = scene(['hero_m_LOD0_body']);
  const bare = model.getObjectByName('hero_m_LOD0_body') as SkinnedMesh;
  const commands = new Map<string, (arg: unknown) => unknown>();
  let state: () => { meshes: string[] } = () => ({ meshes: [] });
  const engine = {
    bus: { on: () => () => undefined },
    hasCommand: () => false,
    addCommand: (name: string, run: (arg: unknown) => unknown) => {
      commands.set(name, run);
      return () => commands.delete(name);
    },
    addStateSection: (_: string, read: () => { meshes: string[] }) => {
      state = read;
      return () => undefined;
    },
  } as unknown as Engine;
  const packs = {
    has: (path: string) => /(continental-private|rifleman)\.pool\.json$/.test(path),
    packFor: () => ({ id: 'test' }),
    json: (_: unknown, path: string) => Promise.resolve(manifest(path.split('/')[1]!)),
  } as unknown as PackLoader;
  const waiting: Array<() => void> = [];
  let hold = false;
  const load = (path: string): Promise<{ scene: Group }> => {
    const file = {
      scene: path.endsWith('head.glb')
        ? scene(['h_LOD0_head'])
        : scene(['hero_m_LOD1_body', 'o_LOD1_coat', 'o_LOD1_hat']),
    };
    return hold ? new Promise((done) => waiting.push(() => done(file))) : Promise.resolve(file);
  };
  const dispose = attachPlayerDress(engine, {
    character: { model } as unknown as AnimatedCharacter,
    rigId: 'hero_m',
    renderer: null,
    tier: '512',
    preset: { id: 'low' },
    packs,
    load,
  });
  return {
    model,
    bare,
    dispose,
    wear: (outfit: string) => commands.get('player.wear')!(outfit) as Promise<void>,
    meshes: () => state().meshes,
    worn: () => model.children.filter((c) => c.name.endsWith('@player')) as SkinnedMesh[],
    holdLoads: () => (hold = true),
    release: () => waiting.splice(0).forEach((done) => done()),
  };
}

describe('player dress', () => {
  it('names a colourway every role pool has', () => {
    const spec = (pool: string) =>
      JSON.parse(
        readFileSync(
          new URL(`../../assets-src/pipelines/specs/pools/${pool}.json`, import.meta.url),
          'utf8',
        ),
      ) as { colorways?: Record<string, unknown>; colorwaysFrom?: string };
    for (const [role, colorway] of Object.entries(ROLE_COLORWAYS)) {
      const own = spec(ROLE_OUTFIT_POOLS[role] ?? role);
      const colorways = own.colorways ?? spec(own.colorwaysFrom!).colorways!;
      expect(Object.keys(colorways), role).toContain(colorway);
    }
  });

  it('wears the body and cloth of one LOD, never the head gear', () => {
    expect(
      bodyMeshNames(['a_LOD0_coat', 'a_LOD1_cloth', 'a_LOD1_hat', 'h_LOD1_head', 'x_LOD1_body'], 1),
    ).toEqual(['a_LOD1_cloth', 'x_LOD1_body']);
  });

  it('keeps only the limbs as skin: no neck, and the trunk is left to the shirt', () => {
    const out = firstPersonSkin(geometry([1, 2, 3]), BONES);
    expect([...out.getIndex()!.array]).toEqual([6, 7, 8]);
    expect(out.groups).toEqual([{ start: 0, count: 3, materialIndex: 0 }]);
  });

  it('makes a shirt of the trunk and the neck, closed at the collar', () => {
    const bones = rig();
    bones[2]!.position.y = 1;
    bones[0]!.updateMatrixWorld(true);
    const mesh = skinned('hero_m_LOD1_body', bones);
    const p = mesh.geometry.getAttribute('position') as BufferAttribute;
    for (let v = 0; v < p.count; v++) p.setXYZ(v, 0.1, 0.9, 0);
    // The neck: one triangle whose edges are open, above the neck joint.
    p.setXYZ(3, 0.05, 1.05, 0);
    p.setXYZ(4, -0.05, 1.05, 0);
    p.setXYZ(5, 0, 1.05, 0.05);
    mesh.geometry.setAttribute('normal', new BufferAttribute(new Float32Array(p.count * 3), 3));
    // A player far from the origin: the shirt stays in the body's own space.
    mesh.position.set(10, -3, 266);
    mesh.updateMatrixWorld(true);
    const out = underShirt(mesh)!;
    expect([...out.getIndex()!.array]).toEqual([0, 1, 2, 3, 4, 5]);
    const moved = out.getAttribute('position');
    for (let v = 0; v < moved.count; v++) {
      expect(moved.getY(v)).toBeGreaterThan(0.8);
      expect(moved.getY(v)).toBeLessThanOrEqual(1.0301);
    }
    // The open rim of the neck is drawn together on the axis of the neck.
    for (const v of [3, 4, 5]) {
      expect(moved.getX(v)).toBeCloseTo(0, 5);
      expect(moved.getZ(v)).toBeCloseTo(0, 5);
    }
  });

  it('dresses the player, follows a rebuilt skin and frees what it took off', async () => {
    const t = setup();
    await t.wear('continental-worn');
    expect(t.meshes()).toHaveLength(2);
    expect(t.bare.layers.mask).toBe(0);
    const body = t.worn().find((m) => m.name.includes('_body'))!;
    const rebuilt = new MeshStandardMaterial();
    t.bare.material = rebuilt;
    expect((body.material as MeshStandardMaterial[])[0]).toBe(rebuilt);
    const freed = vi.spyOn(body.skeleton, 'dispose');
    await t.wear('hunting-shirt');
    expect(freed).toHaveBeenCalled();
    expect(t.worn()).toHaveLength(2);
    t.dispose();
    expect(t.worn()).toHaveLength(0);
  });

  it('lets only the newest request dress (A, B, A)', async () => {
    const t = setup();
    t.holdLoads();
    const all = [t.wear('continental-worn'), t.wear('hunting-shirt'), t.wear('continental-worn')];
    await new Promise((r) => setTimeout(r, 0));
    t.release();
    await Promise.all(all);
    expect(t.worn()).toHaveLength(2);
    expect(t.meshes()).toHaveLength(2);
  });
});
