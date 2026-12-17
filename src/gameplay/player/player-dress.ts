/**
 * Dresses the first-person body in the role's outfit (`mission.look`). The body is the bare base
 * character; the outfit glbs the crowd wears are bound to the same bones, so the dresser composes
 * one member and its meshes move onto the player's rig. From the moment a role is known the bare
 * body is drawn by the shadow camera only, so looking down never shows it, dressed or not.
 */
import {
  BufferAttribute,
  BufferGeometry,
  Matrix3,
  Matrix4,
  MeshStandardMaterial,
  Skeleton,
  SkinnedMesh,
  Vector3,
  type Material,
  type Object3D,
  type WebGPURenderer,
} from 'three/webgpu';
import { clone as cloneSkinned } from 'three/addons/utils/SkeletonUtils.js';
import type { Engine } from '../../core/engine';
import type { TierId } from '../../core/assets/pack-format';
import { getPackLoader, type PackLoader } from '../../core/assets/pack-loader';
import { log } from '../../core/log';
import type { QualityPreset } from '../../core/presets';
import { FP_HIDDEN_LAYER, type AnimatedCharacter } from '../../render/anim';
import { poolManifestPath, poolSourceFor } from '../npc/looks';
import { loadPoolFile, type PoolFile } from '../npc/pool-files';
import { ColorwayMaterials, composeMember } from '../npc/pool-dress';
import { validatePoolManifest, type PoolManifest } from '../npc/pool-source';

export interface PlayerDressOptions {
  character: AnimatedCharacter;
  /** The base character's id (`hero_m`, `hero_f`). */
  rigId: string;
  renderer: WebGPURenderer | null;
  tier: TierId;
  preset: Pick<QualityPreset, 'id'>;
  packs?: PackLoader;
  /** Test seam: replaces the pack glTF load. */
  load?: (path: string) => Promise<PoolFile>;
  /** Builds the shaders of what was just added (`RenderSystem.compile`). */
  compile?: () => Promise<void>;
}

/** Role outfits whose crowd pool goes by another name. */
export const ROLE_OUTFIT_POOLS: Readonly<Record<string, string>> = {
  'british-light-infantry': 'redcoat-light-infantry',
  'continental-worn': 'continental-private',
  'hunting-shirt': 'rifleman',
};

/**
 * The colourway a role wears, where the pool's first is not it: the coat matches the role's
 * first-person sleeves, and the 23rd wore blue facings. A role not listed takes the pool's first.
 */
export const ROLE_COLORWAYS: Readonly<Record<string, string>> = {
  'british-light-infantry': 'cw-23rd',
  'brunswick-grenadier': 'cw-blue-yellow',
  'civilian-surtout': 'cw-dark',
  'civilian-woman-working': 'cw-brown-gown',
  'continental-light-infantry': 'cw-blue-white',
  'continental-worn': 'cw-faded-blue',
  'hessian-musketeer': 'cw-blue-red',
  'hunting-shirt': 'cw-leaf',
  'militia-minuteman': 'cw-brown',
  'militia-winter': 'cw-brown',
};

/** Role outfits with no woman's cut in the mission data: what a woman wears in their place. */
export const WOMAN_CUTS: Readonly<Record<string, string>> = {
  // A woman at a trade in the street: the working woman's gown and apron, not the best black gown.
  'civilian-artisan': 'civilian-woman-working',
};

/** Parts that sit at or above the camera: it would look out through them. */
export const HEAD_GEAR: readonly string[] = ['hat', 'plate', 'crest', 'collar', 'stock'];

const partOf = (name: string): string => name.replace(/^.*_LOD\d_/, '');
const lodOf = (name: string): number => Number(/_LOD(\d)_/.exec(name)?.[1] ?? 0);

function skinned(root: Object3D): SkinnedMesh[] {
  const out: SkinnedMesh[] = [];
  root.traverse((o) => {
    if ((o as SkinnedMesh).isSkinnedMesh) out.push(o as SkinnedMesh);
  });
  return out;
}

/**
 * Which meshes of a composed member the first-person body wears. Low and Medium take LOD1 (the
 * cloth already joined into one mesh), High and Ultra the LOD0 garments.
 */
export function bodyMeshNames(names: readonly string[], lod: number): string[] {
  return names.filter(
    (n) => lodOf(n) === lod && !HEAD_GEAR.includes(partOf(n)) && partOf(n) !== 'head',
  );
}

/** Bones of what sits where the camera is, and of the trunk that the shirt covers. */
const UP = /(Neck|Head|Jaw|Eye|Orbicularis\w*)$/;
const TRUNK = /(Spine\d?|Breast|Shoulder)$/;

/** For each triangle, how many of its corners hang mostly on the matching bones. */
function corners(geometry: BufferGeometry, boneNames: readonly string[], bones: RegExp) {
  const joints = geometry.getAttribute('skinIndex');
  const weights = geometry.getAttribute('skinWeight');
  return (triangle: readonly number[]): number =>
    triangle.filter((v) => {
      let share = 0;
      for (let k = 0; k < 4; k++)
        if (bones.test(boneNames[joints!.getComponent(v, k)] ?? ''))
          share += weights!.getComponent(v, k);
      return share > 0.5;
    }).length;
}

/** The triangles of an indexed geometry. */
function triangles(geometry: BufferGeometry): number[][] {
  const index = geometry.getIndex()!;
  const out: number[][] = [];
  for (let i = 0; i < index.count; i += 3)
    out.push([index.getX(i), index.getX(i + 1), index.getX(i + 2)]);
  return out;
}

const skinnable = (g: BufferGeometry): boolean =>
  Boolean(g.getIndex() && g.getAttribute('skinIndex') && g.getAttribute('skinWeight'));

/**
 * The player's skin as seen from their own eyes: the limbs. The neck and head would have the camera
 * looking down into the throat, and the trunk is left to the shirt under the clothes. Vertex data is
 * shared, the index is new.
 */
export function firstPersonSkin(
  geometry: BufferGeometry,
  boneNames: readonly string[],
): BufferGeometry {
  if (!skinnable(geometry)) return geometry;
  const up = corners(geometry, boneNames, UP);
  const trunk = corners(geometry, boneNames, TRUNK);
  const keep = triangles(geometry).filter((t) => up(t) === 0 && trunk(t) < 2);
  const out = new BufferGeometry();
  for (const [name, attribute] of Object.entries(geometry.attributes))
    out.setAttribute(name, attribute);
  out.setIndex(keep.flat());
  out.addGroup(0, keep.length * 3, 0);
  return out;
}

/** How far inside the skin the shirt lies, metres. */
const SHIRT_DEPTH = 0.006;
/** The height over the neck joint at which the neck is closed, metres. */
const LID = 0.03;

/** Vertices on an open edge above `height`; seams that split a vertex do not count as open. */
function openRim(faces: number[][], at: Vector3[], height: number): Set<number> {
  const id = (v: number): string => at[v]!.toArray().map((c) => c.toFixed(4)).join();
  const edges = new Map<string, number[]>();
  const uses = new Map<string, number>();
  for (const face of faces)
    for (let i = 0; i < 3; i++) {
      const pair = [face[i]!, face[(i + 1) % 3]!];
      const key = pair.map(id).sort().join(' ');
      edges.set(key, pair);
      uses.set(key, (uses.get(key) ?? 0) + 1);
    }
  const rim = new Set<string>();
  for (const [key, pair] of edges)
    if (uses.get(key) === 1 && pair.every((v) => at[v]!.y > height))
      for (const v of pair) rim.add(id(v));
  return new Set(at.map((_, v) => v).filter((v) => rim.has(id(v))));
}

/**
 * The shirt under the clothes: the bare body's trunk, set just inside the skin, with the neck closed
 * into a lid at the collar. Clothes are hollow (the skin under them was cut away), so
 * without it a look down a neckline ends inside the coat or gown.
 */
export function underShirt(mesh: SkinnedMesh): BufferGeometry | null {
  const geometry = mesh.geometry;
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  if (!skinnable(geometry) || !position || !normal) return null;
  const names = mesh.skeleton.bones.map((b) => b.name);
  const trunk = corners(geometry, names, TRUNK);
  const up = corners(geometry, names, UP);
  const keep = triangles(geometry).filter((t) => trunk(t) + up(t) >= 2);
  const neckIndex = names.findIndex((n) => /Neck$/.test(n));
  const inverse = mesh.skeleton.boneInverses[neckIndex];
  if (keep.length === 0 || !inverse) return null;
  // Packed meshes are quantised: the bone inverses carry the scale, so a metre is `unit` in here.
  const joint = new Matrix4().copy(inverse).invert();
  const neck = new Vector3().setFromMatrixPosition(joint);
  const unit = new Vector3().setFromMatrixScale(joint).x;
  const lid = neck.y + LID * unit;
  const corner = new Vector3();
  const at = Array.from({ length: position.count }, (_, v) =>
    corner.fromBufferAttribute(position, v).applyMatrix4(mesh.bindMatrix).clone(),
  );
  // Where the body stops at the top of the neck: that rim is drawn together into the lid.
  const rim = openRim(keep, at, neck.y);
  const inward = new Vector3();
  const normalMatrix = new Matrix3().getNormalMatrix(mesh.bindMatrix);
  // Not `mesh.bindMatrixInverse`: three keeps that one at the inverse of the mesh's world matrix.
  const unbind = new Matrix4().copy(mesh.bindMatrix).invert();
  const moved = new Float32Array(position.count * 3);
  for (let v = 0; v < position.count; v++) {
    if (rim.has(v)) corner.set(neck.x, lid, neck.z);
    else {
      inward.fromBufferAttribute(normal, v).applyMatrix3(normalMatrix).normalize();
      corner.copy(at[v]!).addScaledVector(inward, -SHIRT_DEPTH * unit);
      corner.y = Math.min(corner.y, lid);
    }
    corner.applyMatrix4(unbind).toArray(moved, v * 3);
  }
  const out = new BufferGeometry();
  out.setAttribute('position', new BufferAttribute(moved, 3));
  for (const name of ['normal', 'skinIndex', 'skinWeight'])
    out.setAttribute(name, geometry.getAttribute(name)!);
  out.setIndex(keep.flat());
  return out;
}

export function attachPlayerDress(engine: Engine, opts: PlayerDressOptions): () => void {
  const { character } = opts;
  const model = character.model;
  const bare = skinned(model).filter((m) => partOf(m.name) === 'body' || /_body$/.test(m.name));
  const lod = opts.preset.id === 'low' || opts.preset.id === 'medium' ? 1 : 0;
  let worn: SkinnedMesh[] = [];
  let materials: ColorwayMaterials | null = null;
  // Unbleached linen, for the shirt under an open coat.
  const linen = new MeshStandardMaterial({ color: '#cfc6b3', roughness: 0.95 });
  // The index of a skin seen from the eyes, per body geometry. It shares that geometry's vertex
  // data, which the crowd may be drawing, so it is freed only with the player.
  const skins = new Map<BufferGeometry, BufferGeometry>();
  let wanted = '';
  // Only the newest request may dress: with A, B, A the first load of A comes too late.
  let request = 0;
  let disposed = false;

  const strip = (): void => {
    for (const m of worn) {
      m.removeFromParent();
      m.skeleton.dispose();
    }
    shirt?.removeFromParent();
    worn = [];
    materials?.dispose();
    materials = null;
  };

  const skinFor = (geometry: BufferGeometry, bones: readonly string[]): BufferGeometry => {
    let made = skins.get(geometry);
    if (!made) skins.set(geometry, (made = firstPersonSkin(geometry, bones)));
    return made;
  };

  /**
   * The skin is whatever the bare body wears at the time of drawing, so a preset change that
   * rebuilds the skin material reaches the dressed body too.
   */
  const bareSkin = (fallback: Material): Material[] => {
    const list: Material[] = [fallback];
    const own = bare[0];
    if (own)
      Object.defineProperty(list, 0, { get: () => own.material as Material, enumerable: true });
    return list;
  };

  // Built once, from the player's own body at this detail level.
  let shirt: SkinnedMesh | null = null;
  const shirtMesh = (): SkinnedMesh | null => {
    const source = bare.find((m) => lodOf(m.name) === lod) ?? bare[0];
    if (!shirt && source) {
      const geometry = underShirt(source);
      if (!geometry) return null;
      shirt = new SkinnedMesh(geometry, linen);
      shirt.name = 'shirt@player';
      shirt.frustumCulled = source.frustumCulled;
      shirt.castShadow = false;
      shirt.receiveShadow = source.receiveShadow;
      shirt.bind(source.skeleton, source.bindMatrix);
    }
    return shirt;
  };

  const dress = async (role: string): Promise<void> => {
    const outfit = opts.rigId === 'hero_f' ? (WOMAN_CUTS[role] ?? role) : role;
    if (outfit === wanted || disposed) return;
    wanted = outfit;
    const mine = ++request;
    strip();
    // No frame of the bare body from here on: the shadow camera alone still sees it.
    for (const m of bare) m.layers.set(FP_HIDDEN_LAYER);
    const packs = opts.packs ?? getPackLoader();
    const has = (id: string): boolean => packs.has(poolManifestPath(id));
    const pool =
      poolSourceFor(outfit, has) ?? poolSourceFor(ROLE_OUTFIT_POOLS[outfit] ?? outfit, has);
    const pack = pool ? packs.packFor(poolManifestPath(pool)) : null;
    if (!pool || !pack) throw new Error(`no pool for the role outfit ${outfit}`);
    const manifest = await packs.json<PoolManifest>(pack, poolManifestPath(pool));
    const problems = validatePoolManifest(manifest);
    if (problems.length > 0) throw new Error(problems.slice(0, 3).join('; '));
    // A segment in the other sex's shoes keeps the player's rig: the clothes follow its bones.
    const entry =
      manifest.entries.find((e) => e.colorway === ROLE_COLORWAYS[outfit]) ?? manifest.entries[0];
    const head = entry ? manifest.heads[entry.head] : undefined;
    const cloth = entry ? manifest.outfits[entry.outfit] : undefined;
    if (!entry || !head || !cloth) throw new Error(`pool ${pool} has no usable entry`);
    const load =
      opts.load ?? ((path: string) => loadPoolFile(opts.renderer, packs, path, opts.tier));
    const [headFile, outfitFile] = await Promise.all([load(head.glb), load(cloth.glb)]);
    if (disposed || mine !== request) return;
    // The colourway as the crowd wears it, without what would sit around the camera.
    const way = manifest.colorways[entry.colorway];
    const shown: PoolManifest = way
      ? {
          ...manifest,
          colorways: {
            ...manifest.colorways,
            [entry.colorway]: { ...way, hide: [...(way.hide ?? []), ...HEAD_GEAR] },
          },
        }
      : manifest;
    materials = new ColorwayMaterials(shown);
    // The head file only supplies the skeleton: its own far-LOD face and eyes are not wanted here.
    const headOnly = cloneSkinned(headFile.scene);
    for (const m of skinned(headOnly)) if (lodOf(m.name) >= 1) m.removeFromParent();
    const member = composeMember(
      { head: headOnly, outfit: outfitFile.scene, base: model },
      entry,
      shown,
      materials,
    );
    const meshes = skinned(member.template);
    const names = new Set(
      bodyMeshNames(
        meshes.map((m) => m.name),
        lod,
      ),
    );
    const sample = bare[0];
    const parent = sample?.parent ?? model;
    for (const source of meshes) {
      if (!names.has(source.name)) continue;
      const bones = source.skeleton.bones.map((b) => model.getObjectByName(b.name));
      if (bones.some((b) => !b)) continue;
      let geometry = source.geometry;
      let material = source.material as Material | Material[];
      if (partOf(source.name) === 'body') {
        // The player's own skin (hands and legs) rather than the pool head's tone.
        geometry = skinFor(
          geometry,
          source.skeleton.bones.map((b) => b.name),
        );
        material = bareSkin(source.material as Material);
      }
      const mesh = new SkinnedMesh(geometry, material);
      mesh.name = `${source.name}@player`;
      mesh.frustumCulled = sample?.frustumCulled ?? false;
      mesh.castShadow = sample?.castShadow ?? true;
      mesh.receiveShadow = sample?.receiveShadow ?? true;
      parent.add(mesh);
      mesh.bind(
        new Skeleton(bones as SkinnedMesh['skeleton']['bones'], source.skeleton.boneInverses),
        source.bindMatrix,
      );
      worn.push(mesh);
    }
    if (worn.length === 0) throw new Error(`outfit ${outfit}: nothing to wear at LOD${lod}`);
    const under = shirtMesh();
    if (under) parent.add(under);
    // Dressed: the bare body is under the clothes and no longer needed, even for its shadow.
    for (const m of bare) m.layers.disableAll();
    await opts.compile?.();
  };

  const wear = (role: string): Promise<void> => {
    const done = dress(role);
    const mine = request;
    return done.catch((error: unknown) => {
      // The next announcement of this look tries again.
      if (mine === request) wanted = '';
      log.warn(`player body: ${role} not worn`, error);
    });
  };
  const onLook = (look: { outfit: string }): void => void wear(look.outfit);
  const off = engine.bus.on('mission.look', onLook);
  if (engine.hasCommand('mission.look')) {
    try {
      const look = engine.command('mission.look') as { outfit: string } | null;
      if (look) onLook(look);
    } catch {
      // No mission yet: the event brings the look.
    }
  }

  // For tests and debugging: put on a role outfit by name.
  const removeCommand = engine.addCommand('player.wear', (name) => wear(String(name)));

  const removeState = engine.addStateSection('playerDress', () => ({
    outfit: wanted || null,
    meshes: worn.map((m) => m.name),
  }));

  return () => {
    disposed = true;
    off();
    removeState();
    removeCommand();
    strip();
    linen.dispose();
    shirt?.geometry.dispose();
    for (const g of skins.values()) g.dispose();
    skins.clear();
  };
}
