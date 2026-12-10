/**
 * Trees with level of detail (E-22). Each species is one set of `InstancedMesh`es: the parts of
 * its `_LOD0` node, the parts of `_LOD1`, and the impostor. Every frame the camera moves, each
 * tree is put in a band by distance (tree-lod.ts: LOD0 under 26 m, LOD1 to 75 m, then the
 * impostor) and written into that band's instance buffers, so a forest costs at most about
 * five draws a species however many trees there are. Trees outside the view frustum are skipped
 * (except those near enough to cast a shadow into view when shadows are on).
 *
 * Impostors. `cross` uses the baked glb (two crossed alpha-cut quads, 4 triangles; matrices do
 * not depend on the camera). `ring` draws one camera-facing quad per tree on the 12-frame
 * azimuth ring atlas: frame `round(azimuth / 30)`, frame 0 seen from +Z, 90 degrees from +X.
 * The ring is baked under soft overcast light, so it is tinted by the scene light (`setTint`).
 */
import {
  BufferGeometry,
  Color,
  DoubleSide,
  Frustum,
  Group,
  InstancedBufferAttribute,
  InstancedMesh,
  Matrix4,
  Mesh,
  MeshBasicNodeMaterial,
  PlaneGeometry,
  Quaternion,
  Sphere,
  Vector3,
  type Camera,
  type Material,
  type Node,
  type Object3D,
  type Texture,
} from 'three/webgpu';
import {
  clamp,
  float,
  floor,
  instancedBufferAttribute,
  mod,
  texture,
  uniform,
  uv,
  vec2,
  vec4,
} from 'three/tsl';
import { lodParts, type ImpostorRing, type KitAsset, type LodPart } from './kits';
import {
  TREE_LOD,
  cameraAzimuthDeg,
  ringFrame,
  treeBand,
  type TreeBand,
  type TreeLodConfig,
} from './tree-lod';

export type ImpostorMode = 'cross' | 'ring' | 'off';

export interface TreeSpecies {
  id: string;
  /** Mesh parts of LOD0 and LOD1 (LOD1 falls back to LOD0 when the glb has one level). */
  lod0: LodPart[];
  lod1: LodPart[];
  /** Parts of the crossed-quad impostor glb (empty when the asset has none). */
  cross: LodPart[];
  ring: ImpostorRing | null;
  /** The ring atlas (the impostor glb's base colour map). */
  atlas: Texture | null;
  /** Bounding sphere in the tree's own frame: centre height and radius. */
  centerY: number;
  radius: number;
}

/** Builds a species from the loaded glb and impostor glb scenes. */
export function makeSpecies(
  asset: KitAsset,
  scene: Object3D,
  impostorScene: Object3D | null,
): TreeSpecies | null {
  const levels = lodParts(scene);
  const lod0 = levels[0] ?? [];
  if (lod0.length === 0) return null;
  const cross: LodPart[] = [];
  let atlas: Texture | null = null;
  if (impostorScene) {
    impostorScene.updateMatrixWorld(true);
    impostorScene.traverse((o) => {
      if (o instanceof Mesh) {
        cross.push({ mesh: o, base: o.matrixWorld.clone() });
        const map = (o.material as { map?: Texture | null }).map;
        if (!atlas && map) atlas = map;
      }
    });
  }
  const { min, max } = asset.bbox;
  const half = Math.hypot(max[0] - min[0], max[1] - min[1], max[2] - min[2]) / 2;
  const off = Math.hypot((max[0] + min[0]) / 2, (max[2] + min[2]) / 2);
  return {
    id: asset.id,
    lod0,
    lod1: levels[1] ?? lod0,
    cross,
    ring: asset.impostor?.ring ?? null,
    atlas,
    centerY: (max[1] + min[1]) / 2,
    radius: half + off,
  };
}

export interface TreePlacement {
  id: string;
  x: number;
  y: number;
  z: number;
  /** Turn about +Y, radians. */
  rotY?: number;
  scale?: number;
}

export interface TreeFieldOptions {
  lod?: Partial<TreeLodConfig>;
  impostor?: ImpostorMode;
  /** Trees nearer than this are kept even outside the view (shadow casters); 0 for none. */
  shadowKeep?: number;
  castShadow?: boolean;
  /**
   * E-34: the crossed-quad impostors cast their (alpha-cut) shadows too, for presets whose shadow
   * range runs past the last mesh band. Ring impostors face the camera, so theirs would turn with
   * it: they never cast. Costs 4 triangles a tree in the shadow pass.
   */
  impostorShadows?: boolean;
}

export interface TreeFieldStats {
  trees: number;
  species: number;
  /** Trees in each band after the last update. */
  bands: [number, number, number];
  culled: number;
  draws: number;
  /** Triangles of the instanced draws (instance count times mesh triangles). */
  triangles: number;
  updateMs: number;
  updates: number;
}

interface Tree {
  matrix: Matrix4;
  x: number;
  y: number;
  z: number;
  rotDeg: number;
  scale: number;
  band: TreeBand | -1;
}

interface Batch {
  species: TreeSpecies;
  trees: Tree[];
  capacity: number;
  /** [band 0 parts, band 1 parts, cross parts]. */
  meshes: [InstancedMesh[], InstancedMesh[], InstancedMesh[]];
  ringMesh: InstancedMesh | null;
  frames: InstancedBufferAttribute | null;
}

const _m = new Matrix4();
const _pv = new Matrix4();
const _q = new Quaternion();
const _v = new Vector3();
const _s = new Vector3();
const _frustum = new Frustum();
const _sphere = new Sphere();
const _yAxis = new Vector3(0, 1, 0);

export class TreeField {
  readonly group = new Group();
  readonly config: TreeLodConfig;
  /** Tint of ring impostors (the scene light, `setTint`). */
  readonly tint = uniform(new Color(1, 1, 1));
  private readonly batches = new Map<string, Batch>();
  private mode: ImpostorMode;
  private shadowKeep: number;
  private readonly castShadow: boolean;
  private readonly impostorShadows: boolean;
  private dirty = true;
  private readonly lastView = new Float64Array(32);
  private stat: TreeFieldStats = {
    trees: 0,
    species: 0,
    bands: [0, 0, 0],
    culled: 0,
    draws: 0,
    triangles: 0,
    updateMs: 0,
    updates: 0,
  };
  private readonly extras: Array<{ dispose(): void }> = [];

  constructor(options: TreeFieldOptions = {}) {
    this.group.name = 'trees';
    this.config = { ...TREE_LOD, ...options.lod };
    this.mode = options.impostor ?? 'cross';
    this.shadowKeep = options.shadowKeep ?? 0;
    this.castShadow = options.castShadow ?? true;
    this.impostorShadows = (options.impostorShadows ?? false) && this.mode === 'cross';
  }

  /** Makes a species placeable (its glb parts are shared with the loaded scene). */
  addSpecies(species: TreeSpecies): void {
    if (this.batches.has(species.id)) return;
    this.batches.set(species.id, {
      species,
      trees: [],
      capacity: 0,
      meshes: [[], [], []],
      ringMesh: null,
      frames: null,
    });
  }

  has(id: string): boolean {
    return this.batches.has(id);
  }

  /** Re-evaluates bands on the next update (after changing `config`). */
  refresh(): void {
    this.dirty = true;
  }

  get impostorMode(): ImpostorMode {
    return this.mode;
  }

  setImpostorMode(mode: ImpostorMode): void {
    this.mode = mode;
    this.dirty = true;
  }

  setShadowKeep(metres: number): void {
    this.shadowKeep = metres;
    this.dirty = true;
  }

  /** Scene light colour for the ring impostors (linear working space). */
  setTint(r: number, g: number, b: number): void {
    this.tint.value.setRGB(r, g, b);
  }

  /** Adds trees; returns how many were placed (unknown species are skipped). */
  add(placements: readonly TreePlacement[]): number {
    let placed = 0;
    for (const p of placements) {
      const batch = this.batches.get(p.id);
      if (!batch) continue;
      const scale = p.scale ?? 1;
      const rot = p.rotY ?? 0;
      const matrix = new Matrix4().compose(
        _v.set(p.x, p.y, p.z),
        _q.setFromAxisAngle(_yAxis, rot),
        new Vector3(scale, scale, scale),
      );
      batch.trees.push({
        matrix,
        x: p.x,
        y: p.y,
        z: p.z,
        rotDeg: (rot * 180) / Math.PI,
        scale,
        band: -1,
      });
      placed++;
    }
    if (placed > 0) this.dirty = true;
    return placed;
  }

  get count(): number {
    let n = 0;
    for (const b of this.batches.values()) n += b.trees.length;
    return n;
  }

  /** Per-frame: bands, culling and instance buffers. Does nothing while camera and trees are still. */
  update(camera: Camera): void {
    camera.updateMatrixWorld();
    _pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    const view = this.lastView;
    let same = !this.dirty;
    if (same) {
      for (let i = 0; i < 16; i++) {
        if (view[i] !== _pv.elements[i] || view[16 + i] !== camera.matrixWorld.elements[i]) {
          same = false;
          break;
        }
      }
    }
    if (same) return;
    for (let i = 0; i < 16; i++) {
      view[i] = _pv.elements[i]!;
      view[16 + i] = camera.matrixWorld.elements[i]!;
    }
    this.dirty = false;

    const t0 = performance.now();
    _frustum.setFromProjectionMatrix(_pv);
    const cam = camera.matrixWorld.elements;
    const cx = cam[12]!;
    const cy = cam[13]!;
    const cz = cam[14]!;
    const bands: [number, number, number] = [0, 0, 0];
    let culled = 0;
    let draws = 0;
    let triangles = 0;
    let trees = 0;
    for (const batch of this.batches.values()) {
      if (batch.trees.length === 0) continue;
      trees += batch.trees.length;
      this.ensureCapacity(batch);
      const s = batch.species;
      const counts: [number, number, number] = [0, 0, 0];
      for (const t of batch.trees) {
        const dx = t.x - cx;
        const dy = t.y - cy;
        const dz = t.z - cz;
        const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
        if (dist > this.shadowKeep) {
          _sphere.center.set(t.x, t.y + s.centerY * t.scale, t.z);
          _sphere.radius = s.radius * t.scale;
          if (!_frustum.intersectsSphere(_sphere)) {
            t.band = -1;
            culled++;
            continue;
          }
        }
        const band = treeBand(dist, t.band, this.config);
        t.band = band;
        if (band < 2) {
          const parts = band === 0 ? s.lod0 : s.lod1;
          const meshes = batch.meshes[band];
          const n = counts[band]++;
          for (let p = 0; p < parts.length; p++) {
            _m.multiplyMatrices(t.matrix, parts[p]!.base);
            meshes[p]!.setMatrixAt(n, _m);
          }
        } else if (this.mode === 'cross') {
          const n = counts[2]++;
          for (let p = 0; p < s.cross.length; p++) {
            _m.multiplyMatrices(t.matrix, s.cross[p]!.base);
            batch.meshes[2][p]!.setMatrixAt(n, _m);
          }
        } else if (this.mode === 'ring' && batch.ringMesh && batch.frames && s.ring) {
          const n = counts[2]++;
          const az = cameraAzimuthDeg(-dx, -dz);
          batch.frames.setX(n, ringFrame(az, t.rotDeg, s.ring.frames));
          _m.compose(
            _v.set(t.x, t.y, t.z),
            _q.setFromAxisAngle(_yAxis, (az * Math.PI) / 180),
            _s.set(t.scale, t.scale, t.scale),
          );
          batch.ringMesh.setMatrixAt(n, _m);
        }
      }
      bands[0] += counts[0];
      bands[1] += counts[1];
      bands[2] += counts[2];
      for (let b = 0; b < 2; b++) {
        const parts = b === 0 ? s.lod0 : s.lod1;
        for (let p = 0; p < batch.meshes[b]!.length; p++) {
          const mesh = batch.meshes[b]![p]!;
          mesh.count = counts[b]!;
          mesh.visible = counts[b]! > 0;
          mesh.instanceMatrix.needsUpdate = true;
          if (mesh.visible) {
            draws++;
            triangles += counts[b]! * triCount(parts[p]!.mesh.geometry);
          }
        }
      }
      const crossOn = this.mode === 'cross';
      for (let p = 0; p < batch.meshes[2].length; p++) {
        const mesh = batch.meshes[2][p]!;
        mesh.count = crossOn ? counts[2] : 0;
        mesh.visible = crossOn && counts[2] > 0;
        mesh.instanceMatrix.needsUpdate = true;
        if (mesh.visible) {
          draws++;
          triangles += counts[2] * triCount(s.cross[p]!.mesh.geometry);
        }
      }
      if (batch.ringMesh) {
        const ringOn = this.mode === 'ring';
        batch.ringMesh.count = ringOn ? counts[2] : 0;
        batch.ringMesh.visible = ringOn && counts[2] > 0;
        batch.ringMesh.instanceMatrix.needsUpdate = true;
        if (batch.frames) batch.frames.needsUpdate = true;
        if (batch.ringMesh.visible) {
          draws++;
          triangles += counts[2] * 2;
        }
      }
    }
    const ms = performance.now() - t0;
    this.stat = {
      trees,
      species: this.batches.size,
      bands,
      culled,
      draws,
      triangles,
      updateMs: this.stat.updates === 0 ? ms : this.stat.updateMs * 0.9 + ms * 0.1,
      updates: this.stat.updates + 1,
    };
  }

  /** Ring frames of a species' impostor instances after the last update (tests, debug). */
  ringFrames(id: string): number[] {
    const batch = this.batches.get(id);
    const mesh = batch?.ringMesh;
    if (!batch?.frames || !mesh) return [];
    return Array.from(batch.frames.array.slice(0, mesh.count));
  }

  stats(): TreeFieldStats {
    return { ...this.stat, bands: [...this.stat.bands] };
  }

  /** (Re)creates a batch's instanced meshes when its tree count outgrew them. */
  private ensureCapacity(batch: Batch): void {
    if (batch.capacity >= batch.trees.length) return;
    const capacity = Math.max(16, nextPow2(batch.trees.length));
    for (const list of batch.meshes) {
      for (const m of list) {
        m.removeFromParent();
        m.dispose();
      }
      list.length = 0;
    }
    if (batch.ringMesh) {
      batch.ringMesh.removeFromParent();
      batch.ringMesh.dispose();
      batch.ringMesh = null;
    }
    const s = batch.species;
    const make = (part: LodPart, list: InstancedMesh[], shadow: boolean): void => {
      const mesh = new InstancedMesh(part.mesh.geometry, part.mesh.material as Material, capacity);
      mesh.frustumCulled = false;
      mesh.castShadow = shadow && this.castShadow;
      mesh.receiveShadow = true;
      mesh.count = 0;
      mesh.visible = false;
      mesh.name = `${s.id}`;
      this.group.add(mesh);
      list.push(mesh);
    };
    for (const part of s.lod0) make(part, batch.meshes[0], true);
    for (const part of s.lod1) make(part, batch.meshes[1], true);
    for (const part of s.cross) make(part, batch.meshes[2], this.impostorShadows);
    if (s.atlas && s.ring) this.makeRing(batch, capacity);
    batch.capacity = capacity;
  }

  private makeRing(batch: Batch, capacity: number): void {
    const s = batch.species;
    const ring = s.ring!;
    const [w, h] = ring.frameWorld;
    const geometry = new PlaneGeometry(w, h);
    geometry.translate(0, h / 2, 0); // base at y 0
    const frames = new InstancedBufferAttribute(new Float32Array(capacity), 1);
    const frameNode = instancedBufferAttribute(frames, 'float') as unknown as Node<'float'>;
    const col = mod(frameNode, float(ring.cols));
    const row = floor(frameNode.div(ring.cols));
    // A half-texel inset keeps a frame from bleeding into its neighbour.
    const pad = 0.004;
    const u = col.add(clamp(uv().x, pad, 1 - pad)).div(ring.cols);
    const v = row.add(float(1).sub(clamp(uv().y, pad, 1 - pad))).div(ring.rows);
    const sample = texture(s.atlas!, vec2(u, v));
    const material = new MeshBasicNodeMaterial({ side: DoubleSide, fog: true });
    material.colorNode = vec4(sample.rgb.mul(this.tint), sample.a);
    material.alphaTest = 0.42;
    const mesh = new InstancedMesh(geometry, material, capacity);
    mesh.frustumCulled = false;
    mesh.castShadow = false;
    mesh.count = 0;
    mesh.visible = false;
    mesh.name = `${s.id}-ring`;
    this.group.add(mesh);
    batch.ringMesh = mesh;
    batch.frames = frames;
    this.extras.push(geometry, material);
  }

  dispose(): void {
    for (const batch of this.batches.values()) {
      for (const list of batch.meshes) for (const m of list) m.dispose();
      batch.ringMesh?.dispose();
    }
    for (const e of this.extras.splice(0)) e.dispose();
    this.group.removeFromParent();
  }
}

function nextPow2(n: number): number {
  let p = 1;
  while (p < n) p <<= 1;
  return p;
}

function triCount(g: BufferGeometry): number {
  return g.index ? g.index.count / 3 : (g.getAttribute('position')?.count ?? 0) / 3;
}
