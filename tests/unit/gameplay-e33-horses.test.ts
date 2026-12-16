/**
 * E-33: what 8 art horses cost on the Low preset (the riderless pool's cap, MAX_ART_HORSES).
 * Counts what the renderer would draw from the real glb at each LOD (visible meshes = draw
 * calls, triangles, shadow casters) and times the CPU side (rig update, 8 horses at a gallop).
 * Skipped in a tree without the built common pack.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { Mesh } from 'three/webgpu';
import { Texture } from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { parseHorseKit } from '../../src/gameplay/horse/horse-kit';
import { HorseRig } from '../../src/gameplay/horse/horse-rig';
import { LOW_ART_HORSES, MAX_ART_HORSES } from '../../src/gameplay/npc/npc-horse-view';

// The glb's coat map is KTX2; node has no transcoder, so an empty texture stands in.
// GLTFLoader reads `self.URL` for embedded images.
(globalThis as { self?: unknown }).self ??= globalThis;
const ktx2Stub = {
  load: (_url: string, onLoad: (t: Texture) => void) => onLoad(new Texture()),
} as unknown as Parameters<GLTFLoader['setKTX2Loader']>[0];

const base = join(process.cwd(), 'public', 'packs', 'common');
const hash = existsSync(base)
  ? readdirSync(base).find((h) => existsSync(join(base, h, 'horse', 'horse.glb')))
  : undefined;
const dir = hash ? join(base, hash, 'horse') : null;

/** Draw and triangle budget for the Low preset's horses, all at LOD0 (the worst case). */
const LOW_HORSE_DRAWS = 50;
const LOW_HORSE_TRIS = 40_000;

describe.runIf(dir !== null)('art horses on the Low preset', () => {
  async function rigs(n: number): Promise<HorseRig[]> {
    const bytes = readFileSync(join(dir!, 'horse.glb'));
    const buf = bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength);
    const raw = JSON.parse(readFileSync(join(dir!, 'horse.kit.json'), 'utf8'));
    const out: HorseRig[] = [];
    for (let i = 0; i < n; i++) {
      const gltf = await new GLTFLoader()
        .setMeshoptDecoder(MeshoptDecoder)
        .setKTX2Loader(ktx2Stub)
        .parseAsync(buf as ArrayBuffer, '');
      out.push(new HorseRig({ scene: gltf.scene, data: parseHorseKit(raw)! }, 0x4a2f1e, false));
    }
    return out;
  }

  function drawn(rig: HorseRig): { draws: number; tris: number; casters: number } {
    let draws = 0;
    let tris = 0;
    let casters = 0;
    rig.root.updateMatrixWorld(true);
    rig.root.traverse((o) => {
      const m = o as Mesh;
      if (!m.isMesh) return;
      let vis = true;
      for (let p: typeof o | null = o; p && vis; p = p.parent) vis = p.visible;
      if (!vis) return;
      draws++;
      const g = m.geometry;
      tris += (g.index ? g.index.count : g.getAttribute('position').count) / 3;
      if (m.castShadow) casters++;
    });
    return { draws, tris, casters };
  }

  it('draw calls and triangles per LOD, and the cap is within the Low budget', async () => {
    const [rig] = await rigs(1);
    const per: Array<{ lod: number; draws: number; tris: number; casters: number }> = [];
    for (let lod = 0; lod < 3; lod++) {
      rig!.setLod(lod);
      per.push({ lod, ...drawn(rig!) });
    }
    // Farther is cheaper, never dearer.
    expect(per[1]!.tris).toBeLessThan(per[0]!.tris);
    expect(per[2]!.tris).toBeLessThan(per[1]!.tris);
    expect(per[2]!.draws).toBeLessThanOrEqual(per[0]!.draws);
    // The pool's horses cast no shadow (NpcHorsePool: castShadow false).
    expect(per[0]!.casters).toBe(0);
    // Worst case: the Low cap, all at LOD0; the full cap of 8 is 88 draws, so Low draws fewer.
    expect(per[0]!.draws * LOW_ART_HORSES).toBeLessThanOrEqual(LOW_HORSE_DRAWS);
    expect(per[0]!.tris * LOW_ART_HORSES).toBeLessThanOrEqual(LOW_HORSE_TRIS);
    expect(per[0]!.draws * MAX_ART_HORSES).toBeGreaterThan(LOW_HORSE_DRAWS);
    console.log('horse per-LOD', JSON.stringify(per));
  });

  it('the rig update for 8 horses at a gallop is a small share of a 16.7 ms frame', async () => {
    const all = await rigs(MAX_ART_HORSES);
    for (const r of all) for (let i = 0; i < 30; i++) r.update('gallop', 0.016, 1);
    const frames = 600;
    const t0 = performance.now();
    for (let f = 0; f < frames; f++) for (const r of all) r.update('gallop', 0.016, 1 + f * 0.01);
    const msPerFrame = (performance.now() - t0) / frames;
    console.log(`8 rigs update: ${msPerFrame.toFixed(4)} ms per frame`);
    expect(msPerFrame).toBeLessThan(1);
  });
});
