import {
  AmbientLight, DirectionalLight, HemisphereLight, Scene, OrthographicCamera, Group, Object3D, Color,
  type SkinnedMesh,
} from 'three/webgpu';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import { createRenderer } from './src/render/renderer';
import { getPackLoader } from './src/core/assets/pack-loader';
import { loadPackGltf } from './src/render/pack-gltf';
import { composeMember, ColorwayMaterials, hairPathOf } from './src/gameplay/npc/pool-dress';
import * as old from './src/gameplay/npc/zz-pool-dress-old';
import { validatePoolManifest } from './src/gameplay/npc/pool-source';

const q = new URLSearchParams(location.search);
const tier = (q.get('tier') ?? '512') as '512';
const canvas = document.getElementById('c') as HTMLCanvasElement;
const packs = getPackLoader();
const { renderer } = await createRenderer({ canvas, backend: 'webgl2' } as never);
const scene = new Scene();
scene.background = new Color(0x6a7080);
scene.add(new HemisphereLight(0xffffff, 0x555566, 1.6));
const sun = new DirectionalLight(0xffffff, 2.2);
sun.position.set(2, 4, 5);
scene.add(sun);
const files = new Map<string, Promise<{ scene: Object3D }>>();
const file = (p: string) => {
  let f = files.get(p);
  if (!f) { f = loadPackGltf(renderer as never, packs, p, tier).then((r) => ({ scene: r.gltf.scene })); files.set(p, f); }
  return f;
};
const manifests = new Map<string, any>();
async function manifest(pool: string) {
  let m = manifests.get(pool);
  if (m) return m;
  const path = `pools/${pool}/${pool}.pool.json`;
  const pack = packs.packFor(path);
  if (!pack) throw new Error('no pack ' + path);
  m = await packs.json<any>(pack, path);
  const pr = validatePoolManifest(m); if (pr.length) console.warn(pool, pr[0]);
  manifests.set(pool, m);
  return m;
}
const mats = new Map<string, any>();
const matsOld = new Map<string, any>();
const dummy = new Group();
async function compose(pool: string, e: any, which: 'new' | 'old') {
  const m = await manifest(pool);
  const head = m.heads[e.head], outfit = m.outfits[e.outfit];
  const h = await file(head.glb), o = await file(outfit.glb);
  const hp = hairPathOf(e, head);
  const hair = hp ? await file(hp) : null;
  const lib = which === 'new' ? { compose: composeMember, C: ColorwayMaterials, store: mats } : { compose: old.composeMember, C: old.ColorwayMaterials, store: matsOld };
  let cm = lib.store.get(pool); if (!cm) { cm = new lib.C(m); lib.store.set(pool, cm); }
  const r = lib.compose({ head: h.scene, outfit: o.scene, base: dummy, hair: hair?.scene ?? null } as never, e, m, cm);
  return r.template as Group;
}
function pick(m: any, n: number, filter?: string) {
  const seen = new Set<string>(); const out: any[] = [];
  for (const e of m.entries) {
    if (filter && !e.colorway.includes(filter) && !e.outfit.includes(filter)) continue;
    const k = e.outfit + '|' + e.colorway; if (seen.has(k)) continue; seen.add(k); out.push(e);
    if (out.length >= n) break;
  }
  return out;
}
(window as any).show = async (spec: { pools: string[]; n: number; lod: number; which: 'new' | 'old'; filter?: string; zoom?: number; yaw?: number; crop?: string }) => {
  const row = new Group(); scene.add(row);
  const labels: string[] = [];
  let x = 0;
  for (const pool of spec.pools) {
    const m = await manifest(pool);
    for (const e of pick(m, spec.n, spec.filter)) {
      const t = cloneSkinned(await compose(pool, e, spec.which)) as Group;
      t.traverse((o) => {
        const mesh = o as SkinnedMesh; if (!mesh.isMesh) return;
        const lod = Number(/_LOD(\d)_/.exec(mesh.name)?.[1] ?? 0);
        mesh.visible = lod === spec.lod;
        mesh.frustumCulled = false;
      });
      t.position.x = x; x += 1; t.rotation.y = spec.yaw ?? 0.4;
      row.add(t); labels.push(e.id);
    }
  }
  const W = x;
  const aspect = canvas.width / canvas.height;
  const hgt = Math.max(2.1, (W + 0.5) / aspect) * (spec.zoom ? 1 / spec.zoom : 1);
  const cx = W / 2 - 0.5;
  const cy = spec.zoom ? 1.4 : 0.95;
  const cam = new OrthographicCamera(-hgt * aspect / 2, hgt * aspect / 2, hgt / 2, -hgt / 2, 0.1, 50);
  cam.position.set(cx, cy, 10); cam.lookAt(cx, cy, 0);
  await renderer.renderAsync(scene, cam);
  await renderer.renderAsync(scene, cam);
  scene.remove(row);
  return labels;
};
(window as any).ready = true;
