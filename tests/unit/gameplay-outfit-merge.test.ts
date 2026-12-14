/**
 * Every outfit glb in the staged packs: the parts that share a material in one LOD must join
 * (`mergeCommon`) without three logging a merge error, whatever mix of attribute storage the
 * pipeline left (Int16 and Float32 uv, a tangent on some parts only, 8 and 16 bit skin indices).
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BufferAttribute, BufferGeometry } from 'three/webgpu';
import { mergeCommon } from '../../src/gameplay/npc/pool-dress';

interface Accessor {
  componentType: number;
  normalized?: boolean;
  type: string;
  count: number;
}
interface Gltf {
  nodes: Array<{ name?: string; mesh?: number }>;
  meshes: Array<{
    primitives: Array<{ attributes: Record<string, number>; material: number; indices: number }>;
  }>;
  accessors: Accessor[];
}

const ARRAYS: Record<number, new (n: number) => ArrayLike<number>> = {
  5120: Int8Array,
  5121: Uint8Array,
  5122: Int16Array,
  5123: Uint16Array,
  5125: Uint32Array,
  5126: Float32Array,
};
const SIZE: Record<string, number> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const NAME: Record<string, string> = {
  POSITION: 'position',
  NORMAL: 'normal',
  TANGENT: 'tangent',
  TEXCOORD_0: 'uv',
  JOINTS_0: 'skinIndex',
  WEIGHTS_0: 'skinWeight',
};

function walk(dir: string, out: string[] = []): string[] {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (p.endsWith('.glb') && p.replaceAll('\\', '/').includes('/outfits/')) out.push(p);
  }
  return out;
}

function json(file: string): Gltf {
  const b = readFileSync(file);
  return JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString()) as Gltf;
}

/** A three-vertex geometry with the storage a glTF primitive declares. */
function synthetic(g: Gltf, p: Gltf['meshes'][number]['primitives'][number]): BufferGeometry {
  const geo = new BufferGeometry();
  for (const [k, acc] of Object.entries(p.attributes)) {
    const a = g.accessors[acc]!;
    const size = SIZE[a.type]!;
    const Ctor = ARRAYS[a.componentType]!;
    geo.setAttribute(
      NAME[k] ?? k.toLowerCase(),
      new BufferAttribute(new Ctor(3 * size) as never, size, a.normalized === true),
    );
  }
  const Idx = ARRAYS[g.accessors[p.indices]!.componentType]!;
  geo.setIndex(new BufferAttribute(new Idx(3) as never, 1));
  return geo;
}

const ROOT = join(__dirname, '..', '..', 'public', 'packs');
const files = existsSync(ROOT) ? walk(ROOT) : [];

describe("merging the dressed men's outfit parts", () => {
  afterEach(() => vi.restoreAllMocks());

  it('joins every material group of every staged outfit with no merge error', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    let groups = 0;
    for (const file of files) {
      const g = json(file);
      const by = new Map<string, BufferGeometry[]>();
      for (const n of g.nodes) {
        if (n.mesh === undefined) continue;
        const lod = /_LOD(\d)_/.exec(n.name ?? '')?.[1];
        if (lod === undefined || Number(lod) < 1) continue;
        for (const p of g.meshes[n.mesh]!.primitives) {
          const key = `${lod}|${p.material}`;
          const list = by.get(key) ?? [];
          list.push(synthetic(g, p));
          by.set(key, list);
        }
      }
      for (const [key, list] of by) {
        if (list.length < 2) continue;
        groups++;
        const merged = mergeCommon(list);
        expect(merged, `${file} ${key}`).not.toBeNull();
        expect(merged!.getAttribute('position').count).toBe(3 * list.length);
        // One storage per attribute in the result.
        const uv = merged!.getAttribute('uv');
        if (uv) expect(uv.array).toBeInstanceOf(Float32Array);
      }
    }
    expect(errors).not.toHaveBeenCalled();
    if (files.length > 0) expect(groups).toBeGreaterThan(0);
  });

  it('widens a mixed storage of every attribute, not only the uv', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const make = (position: ArrayLike<number>, normalized: boolean, skin: ArrayLike<number>) => {
      const geo = new BufferGeometry();
      geo.setAttribute('position', new BufferAttribute(position as never, 3, normalized));
      geo.setAttribute('skinIndex', new BufferAttribute(skin as never, 4));
      geo.setIndex(new BufferAttribute(new Uint16Array(3), 1));
      return geo;
    };
    const merged = mergeCommon([
      make(new Int16Array(9), true, new Uint8Array(12)),
      make(new Float32Array(9), false, new Uint16Array(12)),
    ]);
    expect(merged).not.toBeNull();
    expect(merged!.getAttribute('position').count).toBe(6);
    expect(errors).not.toHaveBeenCalled();
  });
});
