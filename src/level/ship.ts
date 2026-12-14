/**
 * Ship kit (L-04). Loads the HMS Somerset's `ships/somerset/ship.kit.json` (LODs, anchors,
 * colliders, impostor) and places her on the water: M10's first stage (the ferry way, N1) and the
 * title scene both call `placeShip`.
 *
 * Kit conventions (ART-13): glTF space, Y up, bow +X, starboard +Z, waterline y 0, origin
 * midships on the centreline. The glb carries LOD0..LOD2 nodes; the far level is the crossed-quad
 * impostor glb. Lantern and gallery-window materials (`env_flat_lamp`, `env_flat_glow`) are
 * copied per placed ship and follow the hour like the lit windows of the buildings.
 *
 * Pure parts (`parseShipKit`, `shipPoint`, `shipColliders`) run in node tests.
 */
import { LOD, Object3D, type Material, type Mesh } from 'three/webgpu';
import type { PackLoader } from '../core/assets/pack-loader';
import { log } from '../core/log';
import { KitModels, buildingLod } from '../render/env/kits';
import { windowIntensity } from './windows';

export const SOMERSET_KIT = 'ships/somerset/ship.kit.json';
export const SOMERSET_ID = 'ship_hms_somerset';
/** The M24 merchant transport (set 6): a backdrop off the Hudson quay, about 34 m on the gundeck. */
export const TRANSPORT_KIT = 'ships/transport/ship.kit.json';
export const TRANSPORT_ID = 'ship_merchant_transport';
/** Switch distances in metres for LOD0, LOD1, LOD2 and the impostor (a ship is about 70 m long). */
export const SHIP_LOD_DISTANCES: readonly number[] = [0, 160, 420, 900];
/** The transport is smaller and has no impostor: three levels, then nothing beyond `hideBeyond`. */
export const TRANSPORT_LOD_DISTANCES: readonly number[] = [0, 100, 260];
export const TRANSPORT_HIDE_M = 600;

/** The kit file that holds a ship asset (the Somerset's unless the id is the transport's). */
export function shipKitFile(id: string = SOMERSET_ID): string {
  return id === TRANSPORT_ID ? TRANSPORT_KIT : SOMERSET_KIT;
}

/** LOD switch distances for a ship asset, and the distance beyond which a ship without an impostor is hidden. */
export function shipLodFor(id: string = SOMERSET_ID): {
  distances: readonly number[];
  hideBeyond: number | null;
} {
  return id === TRANSPORT_ID
    ? { distances: TRANSPORT_LOD_DISTANCES, hideBeyond: TRANSPORT_HIDE_M }
    : { distances: SHIP_LOD_DISTANCES, hideBeyond: null };
}

type V3 = readonly [number, number, number];

export interface ShipLight {
  id: string;
  kind: 'stern' | 'riding' | string;
  p: V3;
}

export interface ShipBox {
  c: V3;
  h: V3;
  rotY: number;
}

export interface ShipKit {
  id: string;
  glb: string;
  /** Impostor glb path, or null. */
  impostor: string | null;
  bbox: { min: V3; max: V3 };
  lights: readonly ShipLight[];
  /** Standing points for deck figures (the watch). */
  watch: ReadonlyArray<{ id: string; p: V3 }>;
  /** Where the cable leaves the ship: the pivot of a slow yaw at anchor. */
  berths: ReadonlyArray<{ id: string; p: V3 }>;
  colliders: readonly ShipBox[];
}

function triple(v: unknown): V3 | null {
  return Array.isArray(v) && v.length === 3 && v.every((n) => typeof n === 'number')
    ? (v as unknown as V3)
    : null;
}

function points(list: unknown): Array<{ id: string; p: V3; kind?: string }> {
  if (!Array.isArray(list)) return [];
  const out: Array<{ id: string; p: V3; kind?: string }> = [];
  for (const a of list as Array<Record<string, unknown>>) {
    const p = triple(a?.p);
    if (!p || typeof a.id !== 'string') continue;
    out.push({ id: a.id, p, ...(typeof a.kind === 'string' ? { kind: a.kind } : {}) });
  }
  return out;
}

/** Reads one ship asset of a kit file; null when it is missing or malformed. */
export function parseShipKit(raw: unknown, id: string = SOMERSET_ID): ShipKit | null {
  const a = (raw as { assets?: Record<string, Record<string, unknown>> } | null)?.assets?.[id];
  if (!a || typeof a.glb !== 'string') return null;
  const bbox = a.bbox as { min?: unknown; max?: unknown } | undefined;
  const min = triple(bbox?.min);
  const max = triple(bbox?.max);
  if (!min || !max) return null;
  const anchors = (a.anchors ?? {}) as Record<string, unknown>;
  const colliders: ShipBox[] = [];
  if (Array.isArray(a.colliders)) {
    for (const c of a.colliders as Array<Record<string, unknown>>) {
      const cc = triple(c.c);
      const h = triple(c.h);
      if (cc && h) colliders.push({ c: cc, h, rotY: typeof c.rotY === 'number' ? c.rotY : 0 });
    }
  }
  const imp = a.impostor as { glb?: unknown } | undefined;
  return {
    id,
    glb: a.glb,
    impostor: imp && typeof imp.glb === 'string' ? imp.glb : null,
    bbox: { min, max },
    lights: points(anchors['lights']).map((l) => ({ id: l.id, kind: l.kind ?? 'riding', p: l.p })),
    watch: points(anchors['watch']),
    berths: points(anchors['berths']),
    colliders,
  };
}

/** Reads the ship kit through the pack loader; null when no pack holds it (logged once). */
export async function loadShipKit(
  packs: PackLoader,
  id: string = SOMERSET_ID,
  file: string = SOMERSET_KIT,
): Promise<ShipKit | null> {
  const pack = packs.packFor(file);
  if (!pack) {
    log.warn(`ship kit ${file}: no pack holds it`);
    return null;
  }
  try {
    const kit = parseShipKit(await packs.json<unknown>(pack, file), id);
    if (!kit) log.warn(`ship kit ${file}: no usable asset ${id}`);
    return kit;
  } catch (error) {
    log.warn(`ship kit ${file} failed to load`, error);
    return null;
  }
}

/** A ship-space point (bow +X, starboard +Z) on the map for a ship at (x, z) turned by rotY. */
export function shipPoint(
  x: number,
  z: number,
  rotY: number,
  lx: number,
  lz: number,
): { x: number; z: number } {
  const c = Math.cos(rotY);
  const s = Math.sin(rotY);
  // Same turn as three.js rotation about +Y: x' = x cos r + z sin r, z' = -x sin r + z cos r.
  return { x: x + lx * c + lz * s, z: z - lx * s + lz * c };
}

export interface WorldBox {
  x: number;
  y: number;
  z: number;
  hx: number;
  hy: number;
  hz: number;
  rotY: number;
}

/** The kit's collider boxes on the map, for a ship floating with its waterline at `y`. */
export function shipColliders(
  kit: ShipKit,
  x: number,
  y: number,
  z: number,
  rotY: number,
): WorldBox[] {
  return kit.colliders.map((b) => {
    const c = shipPoint(x, z, rotY, b.c[0], b.c[2]);
    return {
      x: c.x,
      y: y + b.c[1],
      z: c.z,
      hx: b.h[0],
      hy: b.h[1],
      hz: b.h[2],
      rotY: rotY + b.rotY,
    };
  });
}

const LAMP_MATERIALS = new Set(['env_flat_lamp', 'env_flat_glow']);

interface Glowing extends Material {
  emissiveIntensity: number;
  clone(): this;
}

/** Ship lamps and gallery windows get their own material copies, so the hour drives only this ship. */
function lampMaterials(root: Object3D, intensity: number): Glowing[] {
  const copies = new Map<Material, Glowing>();
  const swap = (m: Material): Material => {
    if (!LAMP_MATERIALS.has(m.name) || !('emissiveIntensity' in m)) return m;
    let c = copies.get(m);
    if (!c) {
      c = (m as Glowing).clone();
      c.emissiveIntensity = intensity;
      copies.set(m, c);
    }
    return c;
  };
  root.traverse((o) => {
    const mesh = o as Mesh;
    if (!mesh.isMesh) return;
    mesh.material = Array.isArray(mesh.material) ? mesh.material.map(swap) : swap(mesh.material);
  });
  return [...copies.values()];
}

export interface ShipPlacement {
  /** Kit asset id (default the Somerset). */
  id?: string;
  x: number;
  z: number;
  /** Heading: rotation about +Y; bow points along +X at 0. */
  rotY: number;
  /** Waterline height; default 0. */
  y?: number;
}

export interface ShipHandle {
  readonly kit: ShipKit;
  readonly object: Object3D;
  /** Stern and riding lantern positions on the map. */
  readonly lights: ReadonlyArray<{ id: string; kind: string; x: number; y: number; z: number }>;
  /** Watch standing points on the map. */
  readonly watch: ReadonlyArray<{ id: string; x: number; y: number; z: number }>;
  /** Collider boxes on the map (the caller adds them to physics if the player can reach them). */
  readonly colliders: readonly WorldBox[];
  /** Lamps and gallery windows follow the hour (night full, day low). */
  setHour(hour: number): void;
  stats(): { lamps: number; lods: number; impostor: boolean };
  dispose(): void;
}

/**
 * Places a ship under `parent`: LOD0..2 from the kit glb, the crossed-quad impostor as the far
 * level, lamp materials copied per ship. Null when the kit or the glb is not available.
 */
export async function placeShip(o: {
  kit: ShipKit;
  models: KitModels;
  parent: Object3D;
  placement: ShipPlacement;
  hour: number;
  castShadow?: boolean;
}): Promise<ShipHandle | null> {
  const { kit, placement: pl } = o;
  const y = pl.y ?? 0;
  let source: Object3D;
  try {
    source = await o.models.scene(kit.glb);
  } catch (error) {
    log.warn(`ship ${kit.id} failed to load`, error);
    return null;
  }
  const { distances, hideBeyond } = shipLodFor(kit.id);
  const lod: LOD = buildingLod(source, distances, o.castShadow ?? false);
  lod.name = kit.id;
  const lamps = lampMaterials(lod, windowIntensity(o.hour));
  let hasImpostor = false;
  if (kit.impostor) {
    try {
      const far = (await o.models.scene(kit.impostor)).clone(true);
      far.name = `${kit.id}_IMP`;
      far.traverse((n) => {
        const m = n as Mesh;
        if (m.isMesh) {
          m.castShadow = false;
          m.receiveShadow = false;
        }
      });
      lod.add(far);
      lod.addLevel(far, distances[3] ?? 900, 20);
      hasImpostor = true;
    } catch (error) {
      log.warn(`ship ${kit.id} impostor failed to load`, error);
    }
  }
  if (!hasImpostor && hideBeyond !== null) {
    // No impostor: past this distance the ship is an empty level (nothing drawn).
    const gone = new Object3D();
    gone.name = `${kit.id}_HIDDEN`;
    lod.add(gone);
    lod.addLevel(gone, hideBeyond, 0.05);
  }
  lod.position.set(pl.x, y, pl.z);
  lod.rotation.y = pl.rotY;
  o.parent.add(lod);
  const onMap = (p: V3): { x: number; y: number; z: number } => {
    const m = shipPoint(pl.x, pl.z, pl.rotY, p[0], p[2]);
    return { x: m.x, y: y + p[1], z: m.z };
  };
  return {
    kit,
    object: lod,
    lights: kit.lights.map((l) => ({ id: l.id, kind: l.kind, ...onMap(l.p) })),
    watch: kit.watch.map((w) => ({ id: w.id, ...onMap(w.p) })),
    colliders: shipColliders(kit, pl.x, y, pl.z, pl.rotY),
    setHour(hour) {
      const k = windowIntensity(hour);
      for (const m of lamps) m.emissiveIntensity = k;
    },
    stats: () => ({ lamps: lamps.length, lods: lod.levels.length, impostor: hasImpostor }),
    dispose() {
      lod.removeFromParent();
      for (const m of lamps) m.dispose();
    },
  };
}
