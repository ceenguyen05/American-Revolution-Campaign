/**
 * Art horse coat (Art request, 2026-12-15): coat maps and variants through the real KTX2 reader, a grey coat by
 * tint, and the vertex-colour fallback. Fake scene, no GPU.
 */
import { describe, expect, it, vi } from 'vitest';
import { BoxGeometry, Color, Group, Mesh, MeshStandardMaterial, Texture } from 'three';
import type { PackLoader } from '../../src/core/assets/pack-loader';
import {
  parseHorseKit,
  requestHorseKit,
  resetHorseKit,
  type HorseKit,
} from '../../src/gameplay/horse/horse-kit';
import { horseProfile } from '../../src/gameplay/horse/horse-profiles';
import { HorseRig, coatTint } from '../../src/gameplay/horse/horse-rig';
import { packRenderer, setPackRenderer } from '../../src/render/pack-gltf';

function kitWith(map: Texture | null): HorseKit {
  const scene = new Group();
  const mat = new MeshStandardMaterial({ color: 0xffffff });
  if (map) mat.map = map;
  const tack = new MeshStandardMaterial({ color: 0xffffff });
  for (let l = 0; l < 3; l++) {
    const body = new Mesh(new BoxGeometry(1, 1, 1), mat);
    body.name = `horse_body_LOD${l}`;
    const t = new Mesh(new BoxGeometry(1, 1, 1), tack);
    t.name = `horse_tack_LOD${l}`;
    scene.add(body, t);
  }
  for (const id of ['FL', 'FR', 'HL', 'HR']) {
    const hip = new Group();
    hip.name = `leg_${id}`;
    const joint = new Group();
    joint.name = `${id[0] === 'F' ? 'knee' : 'hock'}_${id}`;
    scene.add(hip, joint);
  }
  const gaits = Object.fromEntries(
    ['walk', 'trot', 'canter', 'gallop'].map((g) => [
      g,
      { speed: 1, stride: 1, phase: { FL: 0, FR: 0.5, HL: 0.25, HR: 0.75 } },
    ]),
  );
  return { scene, data: parseHorseKit({ gaits })! };
}

const bodyMat = (r: HorseRig): MeshStandardMaterial =>
  (r.root.getObjectByName('horse_body_LOD0') as Mesh).material as MeshStandardMaterial;

describe('horse coat', () => {
  it('reads an optional coatMaps list from the kit json', () => {
    const gaits = kitWith(null).data.gaits;
    const parsed = parseHorseKit({
      gaits,
      coatMaps: { grey: 'horse/tex/horse_coat_grey.ktx2', bad: 3 },
    })!;
    expect(parsed.coatMaps).toEqual({ grey: 'horse/tex/horse_coat_grey.ktx2' });
    expect(parseHorseKit({ gaits })!.coatMaps).toEqual({});
  });

  it('a vertex-colour coat is turned to the profile coat and can reach a light grey', () => {
    const rig = new HorseRig(kitWith(null), 0x9a9a9a, false);
    const c = bodyMat(rig).color;
    const want = coatTint(0x9a9a9a);
    expect(c.r).toBeCloseTo(want.r, 5);
    // Before: capped at 2.5 times the bay, so a grey could not be reached; now up to 8 times.
    expect(want.r).toBeGreaterThan(2.5);
    rig.dispose();
  });

  it('a textured coat keeps its own colour: variant map in, tint applied, tack untouched', () => {
    const base = new Texture();
    const grey = new Texture();
    const rig = new HorseRig(kitWith(base), 0x4a2f1e, false, { map: grey, tint: 0x808080 });
    const m = bodyMat(rig);
    expect(m.map).toBe(grey);
    expect(m.color.equals(new Color().setHex(0x808080))).toBe(true);
    const tack = (rig.root.getObjectByName('horse_tack_LOD0') as Mesh)
      .material as MeshStandardMaterial;
    expect(tack.color.r).toBe(1);
    rig.dispose();
  });

  it('with no variant the glb map stays and the tint is white', () => {
    const base = new Texture();
    const rig = new HorseRig(kitWith(base), 0x4a2f1e, false);
    expect(bodyMat(rig).map).toBe(base);
    expect(bodyMat(rig).color.getHex()).toBe(0xffffff);
    rig.dispose();
  });
});

describe('pack renderer registration', () => {
  it('is empty until the render system registers one and clears again', () => {
    expect(packRenderer()).toBeNull();
    setPackRenderer({} as never, '1k');
    expect(packRenderer()?.tier).toBe('1k');
    setPackRenderer(null);
    expect(packRenderer()).toBeNull();
  });
});

describe('a horse asked for before the renderer is up', () => {
  it('waits for it in a page, so the coat is not lost', async () => {
    const json = vi.fn(() => Promise.resolve({}));
    const packs = { has: () => true, packFor: () => null, json } as unknown as PackLoader;
    vi.stubGlobal('document', {});
    resetHorseKit();
    try {
      const asked = requestHorseKit(packs);
      await new Promise((r) => setTimeout(r, 0));
      expect(json).not.toHaveBeenCalled();
      setPackRenderer({} as never, '512');
      await asked;
      expect(json).toHaveBeenCalledTimes(1);
    } finally {
      vi.unstubAllGlobals();
      setPackRenderer(null);
      resetHorseKit();
    }
  });
});

describe('profile coats', () => {
  it('give the three mounts different coats from the list the kit ships', () => {
    const coats = ['horse-bay', 'horse-saddle', 'horse-officer'].map(
      (id) => horseProfile(id).coatMap,
    );
    expect(coats).toEqual(['bay', 'chestnut', 'black']);
    for (const c of coats) expect(['bay', 'chestnut', 'black', 'grey', 'dun']).toContain(c);
  });
});
