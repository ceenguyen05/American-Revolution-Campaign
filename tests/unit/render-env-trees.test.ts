/**
 * E-22: tree level of detail (bands, hysteresis, ring frames), the instanced tree field with
 * fake meshes, and the kit tables read through the pack loader.
 */
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  BoxGeometry,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  PerspectiveCamera,
  Texture,
} from 'three/webgpu';
import { PACK_FORMAT, summarizePack, type PackIndex } from '../../src/core/assets/pack-format';
import { PackLoader } from '../../src/core/assets/pack-loader';
import { KIT_FILES, KitCatalog, loadKits, parseKit, lodIndex } from '../../src/render/env/kits';
import { TreeField, type TreeSpecies } from '../../src/render/env/tree-field';
import {
  TREE_LOD,
  cameraAzimuthDeg,
  ringCell,
  ringFrame,
  treeBand,
} from '../../src/render/env/tree-lod';

describe('treeBand', () => {
  const cfg = { ...TREE_LOD };

  it('uses 26 m and 75 m without a history', () => {
    expect(treeBand(10, -1, cfg)).toBe(0);
    expect(treeBand(25.9, -1, cfg)).toBe(0);
    expect(treeBand(26, -1, cfg)).toBe(1);
    expect(treeBand(74.9, -1, cfg)).toBe(1);
    expect(treeBand(75, -1, cfg)).toBe(2);
    expect(treeBand(400, -1, cfg)).toBe(2);
  });

  it('does not flicker at an edge: a tree has to pass it by the hysteresis to change', () => {
    expect(treeBand(27, 0, cfg)).toBe(0);
    expect(treeBand(28.9, 0, cfg)).toBe(0);
    expect(treeBand(29.1, 0, cfg)).toBe(1);
    expect(treeBand(25, 1, cfg)).toBe(1);
    expect(treeBand(22.9, 1, cfg)).toBe(0);
    expect(treeBand(76, 1, cfg)).toBe(1);
    expect(treeBand(78.1, 1, cfg)).toBe(2);
    expect(treeBand(74, 2, cfg)).toBe(2);
    expect(treeBand(71.9, 2, cfg)).toBe(1);
  });
});

describe('ring frames', () => {
  it('has frame 0 seen from +Z and frame 3 (90 degrees) from +X', () => {
    expect(cameraAzimuthDeg(0, 10)).toBeCloseTo(0);
    expect(cameraAzimuthDeg(10, 0)).toBeCloseTo(90);
    expect(cameraAzimuthDeg(0, -10)).toBeCloseTo(180);
    expect(cameraAzimuthDeg(-10, 0)).toBeCloseTo(270);
    expect(ringFrame(0)).toBe(0);
    expect(ringFrame(90)).toBe(3);
    expect(ringFrame(180)).toBe(6);
    expect(ringFrame(270)).toBe(9);
  });

  it('rounds to the nearest 30 degrees and wraps at the top', () => {
    expect(ringFrame(14.9)).toBe(0);
    expect(ringFrame(15)).toBe(1);
    expect(ringFrame(44)).toBe(1);
    expect(ringFrame(345)).toBe(0);
    expect(ringFrame(344.9)).toBe(11);
    expect(ringFrame(-30)).toBe(11);
    expect(ringFrame(740)).toBe(1);
    expect(ringFrame(725)).toBe(0);
  });

  it('subtracts the tree turn and finds the atlas cell', () => {
    expect(ringFrame(90, 90)).toBe(0);
    expect(ringFrame(0, 90)).toBe(9);
    expect(ringCell(0, 4)).toEqual({ col: 0, row: 0 });
    expect(ringCell(5, 4)).toEqual({ col: 1, row: 1 });
    expect(ringCell(11, 4)).toEqual({ col: 3, row: 2 });
  });
});

function fakeSpecies(id: string, withRing = false): TreeSpecies {
  const part = (): { mesh: Mesh; base: Matrix4 } => ({
    mesh: new Mesh(new BoxGeometry(2, 8, 2), new MeshBasicMaterial()),
    base: new Matrix4().makeTranslation(0, 4, 0),
  });
  return {
    id,
    lod0: [part(), part()],
    lod1: [part(), part()],
    cross: [part()],
    ring: withRing
      ? { frames: 12, cols: 4, rows: 3, azimuthStepDeg: 30, frameWorld: [20, 16] }
      : null,
    atlas: withRing ? new Texture() : null,
    centerY: 8,
    radius: 11,
  };
}

function camera(x: number, y: number, z: number, yawDeg = 0): PerspectiveCamera {
  const c = new PerspectiveCamera(70, 16 / 9, 0.1, 600);
  c.position.set(x, y, z);
  c.rotation.set(0, (yawDeg * Math.PI) / 180, 0);
  c.updateMatrixWorld();
  return c;
}

function drawn(field: TreeField): { count: number; draws: number } {
  let count = 0;
  let draws = 0;
  field.group.traverse((o) => {
    if (o instanceof InstancedMesh && o.visible && o.count > 0) {
      draws++;
      count += o.count;
    }
  });
  return { count, draws };
}

describe('TreeField', () => {
  it('puts trees in bands by distance and culls those behind the camera', () => {
    const field = new TreeField();
    field.addSpecies(fakeSpecies('oak'));
    field.add([
      { id: 'oak', x: 0, y: 0, z: -10 },
      { id: 'oak', x: 0, y: 0, z: -40 },
      { id: 'oak', x: 0, y: 0, z: -120 },
      { id: 'oak', x: 0, y: 0, z: 50 }, // behind the camera
      { id: 'nope', x: 0, y: 0, z: -5 }, // unknown species
    ]);
    expect(field.count).toBe(4);
    field.update(camera(0, 1.7, 0));
    const s = field.stats();
    expect(s.bands).toEqual([1, 1, 1]);
    expect(s.culled).toBe(1);
    // LOD0 has two parts and LOD1 two, the crossed impostor one: five draws for the species.
    expect(s.draws).toBe(5);
    expect(drawn(field).draws).toBe(5);
    expect(s.triangles).toBe(2 * 12 + 2 * 12 + 12);
  });

  it('crossed-quad impostors cast shadows only when asked (E-34); mesh bands always do', () => {
    const casters = (field: TreeField): number => {
      let n = 0;
      field.group.traverse((o) => {
        if (o instanceof InstancedMesh && o.castShadow) n++;
      });
      return n;
    };
    const build = (impostorShadows: boolean): TreeField => {
      const field = new TreeField({ impostorShadows });
      field.addSpecies(fakeSpecies('oak'));
      field.add([{ id: 'oak', x: 0, y: 0, z: -120 }]);
      field.update(camera(0, 1.7, 0));
      return field;
    };
    // Four mesh parts (two per band) cast either way; the impostor's one adds with the option.
    expect(casters(build(false))).toBe(4);
    expect(casters(build(true))).toBe(5);
    // A ring impostor never casts, option or not.
    const ring = new TreeField({ impostor: 'ring', impostorShadows: true });
    ring.addSpecies(fakeSpecies('oak', true));
    ring.add([{ id: 'oak', x: 0, y: 0, z: -120 }]);
    ring.update(camera(0, 1.7, 0));
    expect(casters(ring)).toBe(4);
  });

  it('keeps thousands of trees to the same few draws', () => {
    const field = new TreeField();
    field.addSpecies(fakeSpecies('oak'));
    field.addSpecies(fakeSpecies('elm'));
    const list = [];
    for (let i = 0; i < 2000; i++) {
      list.push({
        id: i % 2 ? 'oak' : 'elm',
        x: (i % 40) * 6 - 120,
        y: 0,
        z: -5 - Math.floor(i / 40) * 6,
      });
    }
    field.add(list);
    field.update(camera(0, 1.7, 0));
    const s = field.stats();
    expect(s.trees).toBe(2000);
    expect(s.bands[0] + s.bands[1] + s.bands[2] + s.culled).toBe(2000);
    expect(s.draws).toBeLessThanOrEqual(10);
    expect(drawn(field).count).toBeGreaterThan(0);
  });

  it('holds a band across the hysteresis margin as the camera moves', () => {
    const field = new TreeField();
    field.addSpecies(fakeSpecies('oak'));
    field.add([{ id: 'oak', x: 0, y: 0, z: -27.5 }]);
    field.update(camera(0, 0, 0)); // 27.5 m: LOD1
    expect(field.stats().bands).toEqual([0, 1, 0]);
    field.update(camera(0, 0, -4)); // 23.5 m: still LOD1, the edge coming in is 23
    expect(field.stats().bands).toEqual([0, 1, 0]);
    field.update(camera(0, 0, -6)); // 21.5 m: LOD0
    expect(field.stats().bands).toEqual([1, 0, 0]);
    field.update(camera(0, 0, 0)); // 27.5 m again: still LOD0 (edge is 29 going out)
    expect(field.stats().bands).toEqual([1, 0, 0]);
    field.update(camera(0, 0, 2)); // 29.5 m
    expect(field.stats().bands).toEqual([0, 1, 0]);
  });

  it('does no work while the camera and the trees stand still, and redoes it after a change', () => {
    const field = new TreeField();
    field.addSpecies(fakeSpecies('oak'));
    field.add([{ id: 'oak', x: 0, y: 0, z: -10 }]);
    const cam = camera(0, 1.7, 0);
    field.update(cam);
    field.update(cam);
    expect(field.stats().updates).toBe(1);
    field.config.lod0Max = 5;
    field.refresh();
    field.update(cam);
    expect(field.stats().updates).toBe(2);
    expect(field.stats().bands).toEqual([0, 1, 0]);
    field.add([{ id: 'oak', x: 3, y: 0, z: -10 }]);
    field.update(cam);
    expect(field.stats().updates).toBe(3);
    expect(field.stats().trees).toBe(2);
  });

  it('keeps near trees out of the view for their shadows only when asked', () => {
    const build = (keep: number): TreeField => {
      const f = new TreeField({ shadowKeep: keep });
      f.addSpecies(fakeSpecies('oak'));
      f.add([{ id: 'oak', x: 0, y: 0, z: 20 }]); // 20 m behind
      f.update(camera(0, 1.7, 0));
      return f;
    };
    expect(build(0).stats().culled).toBe(1);
    expect(build(75).stats().culled).toBe(0);
    expect(build(75).stats().bands).toEqual([1, 0, 0]);
  });

  it('draws the ring impostor on the frame facing the camera', () => {
    const field = new TreeField({ impostor: 'ring' });
    field.addSpecies(fakeSpecies('oak', true));
    field.add([
      { id: 'oak', x: 0, y: 0, z: -100 }, // camera at +Z of it: frame 0
      { id: 'oak', x: 100, y: 0, z: 0, rotY: 0 }, // camera at -X of it: azimuth 270, frame 9
    ]);
    field.update(camera(0, 1.7, 0, 0));
    const s = field.stats();
    expect(s.bands[2]).toBe(1); // only the first is in view (camera looks down -z)
    expect(field.ringFrames('oak')).toEqual([0]);
    field.update(camera(0, 1.7, 0, -90)); // looking along +x
    expect(field.ringFrames('oak')).toEqual([9]);
    // a turned tree shows the frame of the turned side: yaw 90 makes the camera's +Z side frame 9
    const turned = new TreeField({ impostor: 'ring' });
    turned.addSpecies(fakeSpecies('oak', true));
    turned.add([{ id: 'oak', x: 0, y: 0, z: -100, rotY: Math.PI / 2 }]);
    turned.update(camera(0, 1.7, 0, 0));
    expect(turned.ringFrames('oak')).toEqual([9]);
  });

  it('switches impostor modes and hides the far band with off', () => {
    const field = new TreeField({ impostor: 'ring' });
    field.addSpecies(fakeSpecies('oak', true));
    field.add([{ id: 'oak', x: 0, y: 0, z: -100 }]);
    const cam = camera(0, 1.7, 0);
    field.update(cam);
    expect(field.stats().draws).toBe(1);
    field.setImpostorMode('cross');
    field.update(cam);
    expect(field.stats().draws).toBe(1);
    field.setImpostorMode('off');
    field.update(cam);
    expect(field.stats().draws).toBe(0);
    expect(field.impostorMode).toBe('off');
  });

  it('grows its buffers when more trees arrive', () => {
    const field = new TreeField();
    field.addSpecies(fakeSpecies('oak'));
    const many = Array.from({ length: 40 }, (_, i) => ({ id: 'oak', x: i - 20, y: 0, z: -15 }));
    field.add(many.slice(0, 10));
    field.update(camera(0, 1.7, 0));
    expect(field.stats().bands[0]).toBe(10);
    field.add(many.slice(10));
    field.update(camera(0, 1.7, 0));
    expect(field.stats().bands[0]).toBe(40);
    field.dispose();
  });
});

function kitJson(): unknown {
  return {
    assets: {
      tree_oak_a: {
        glb: 'env/tree_oak_a/tree_oak_a.glb',
        class: 'tree',
        lods: [
          { node: 'tree_oak_a_LOD0', tris: 4390, draws: 2 },
          { node: 'tree_oak_a_LOD1', tris: 648, draws: 2 },
        ],
        bbox: { min: [-8, 0, -9], max: [10, 16, 9] },
        impostor: {
          glb: 'env/tree_oak_a/tree_oak_a.impostor.glb',
          tris: 4,
          ring: { frames: 12, cols: 4, rows: 3, azimuthStepDeg: 30, frameWorld: [21.9, 17.2] },
        },
      },
      lm_tavern: {
        glb: 'env/lm_tavern/lm_tavern.glb',
        class: 'tavern',
        lods: [{ node: 'lm_tavern_LOD0', tris: 2400, draws: 6 }],
        bbox: { min: [-6, 0, -5], max: [6, 10, 5] },
      },
      broken: { glb: 5 },
    },
  };
}

describe('kit tables', () => {
  it('parses assets, impostors and skips malformed entries', () => {
    const { assets, skipped } = parseKit(kitJson(), 'env/env2.kit.json');
    expect(assets.map((a) => a.id)).toEqual(['tree_oak_a', 'lm_tavern']);
    expect(skipped).toEqual(['env/env2.kit.json: broken']);
    const oak = assets[0]!;
    expect(oak.cls).toBe('tree');
    expect(oak.lods).toHaveLength(2);
    expect(oak.impostor?.ring.frameWorld).toEqual([21.9, 17.2]);
    expect(assets[1]!.impostor).toBeNull();
    expect(parseKit({}, 'x').skipped).toHaveLength(1);
  });

  it('reads LOD indices from node names', () => {
    expect(lodIndex('tree_oak_a_LOD1')).toBe(1);
    expect(lodIndex('lm_old_north_church_LOD2')).toBe(2);
    expect(lodIndex('bark')).toBeNull();
  });

  it('loads the kits through the pack loader, keeps going when one is missing', async () => {
    const pack = (id: string, paths: string[]): ReturnType<typeof summarizePack> =>
      summarizePack({
        format: PACK_FORMAT,
        id,
        hash: id === 'dev' ? 'ddd' : 'aaa111',
        files: paths.map((path) => ({ path, bytes: 100 })),
      });
    const index: PackIndex = {
      format: PACK_FORMAT,
      blobOrigin: null,
      packs: [
        pack('set-05-lexington', ['env/env.kit.json', 'env/env2.kit.json']),
        // no pack holds env-boston.kit.json
      ],
    };
    const seen: string[] = [];
    const loader = new PackLoader({
      index,
      fetch: async (url: string) => {
        seen.push(url);
        const body = url.endsWith('env2.kit.json')
          ? kitJson()
          : {
              assets: {
                fence_a: {
                  glb: 'env/fence_a/fence_a.glb',
                  class: 'fence',
                  bbox: { min: [0, 0, 0], max: [1, 1, 1] },
                },
              },
            };
        return { ok: true, status: 200, json: async () => body } as unknown as Response;
      },
    });
    const kits = await loadKits(loader);
    expect(kits.loaded).toEqual(['env/env.kit.json', 'env/env2.kit.json']);
    expect(kits.missing).toEqual([
      'env-boston/env-boston.kit.json',
      'env-frontier/env-frontier.kit.json',
      'env-saratoga/env-saratoga.kit.json',
      'env-props/env-props.kit.json',
      'env-delaware/env-delaware.kit.json',
      'env-carolinas/env-carolinas.kit.json',
      'env-newyork/env-newyork.kit.json',
      'env-yorktown/env-yorktown.kit.json',
    ]);
    expect(kits.get('tree_oak_a')?.impostor).not.toBeNull();
    expect(kits.byClass('tree')).toHaveLength(1);
    expect(kits.view().assets).toBe(3);
    expect(seen.every((u) => u.startsWith('/packs/set-05-lexington/aaa111/env/'))).toBe(true);
    expect(KIT_FILES).toHaveLength(10);
  });

  it('first kit wins an id', () => {
    const c = new KitCatalog();
    const a = parseKit(kitJson(), 'one').assets;
    const b = parseKit(kitJson(), 'two').assets;
    c.add(a, 'one');
    c.add(b, 'two');
    expect(c.get('tree_oak_a')!.kit).toBe('one');
  });
});

const OUT = new URL('../../assets-src/out/env/env2.kit.json', import.meta.url);

describe.skipIf(!existsSync(OUT))('the staged env2 kit', () => {
  it('lists the trees with LOD0, LOD1 and a 12-frame ring impostor', () => {
    const { assets, skipped } = parseKit(JSON.parse(readFileSync(OUT, 'utf8')), 'env2');
    expect(skipped).toEqual([]);
    const trees = assets.filter((a) => a.cls === 'tree');
    expect(trees.length).toBeGreaterThanOrEqual(8);
    for (const t of trees) {
      expect(t.lods.map((l) => l.node)).toEqual([`${t.id}_LOD0`, `${t.id}_LOD1`]);
      expect(t.impostor?.ring.frames).toBe(12);
      expect(t.impostor?.ring.azimuthStepDeg).toBe(30);
    }
  });
});
