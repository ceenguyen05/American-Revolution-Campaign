/**
 * Level layout data (L-01): what stands on a mission's map, as data. One `LevelLayout` per terrain
 * id (`set-05-lexington-m2`, ...), keyed the way `MapDef.terrain` names the crop. Positions are
 * map-local metres, origin at the crop centre, +x east, -z north, the same frame as the mission
 * data's zones, markers and spawns. Every figure is a blockout value until the lidar crop and
 * the survey layout are in (the scripts say so), tagged G in the script's landmark table.
 *
 * Pure: no three.js, no DOM. The assembler (assemble.ts) places what this describes; the unit
 * tests check it against the mission data and the kit tables.
 */
import { CollisionGroups } from '../physics/groups';
import type { NpcBoatDef } from '../gameplay/boat/npc-boats';
import type { SmokeEmitter } from './ambient-smoke';
import type { PackhorseString } from './packhorses';
import type { ShipPlacement } from './ship';

export interface Point {
  x: number;
  z: number;
}

export interface Circle extends Point {
  r: number;
}

/** A building, landmark or single wall or fence piece from the kits. */
export interface LandmarkPlacement extends Point {
  /** Kit asset id (`lm_buckman_tavern`, `bldg_barn`, ...). */
  id: string;
  /** Turn about +Y, radians; the model's front faces +Z at 0. */
  rotY?: number;
  /** Warm window light (cloned `env_window`, emissive). */
  lit?: boolean;
  /** Flat pad under the footprint, metres of radius (default from the kit box). */
  pad?: number;
  /** Player and NPCs are blocked by the footprint (default true). */
  collide?: boolean;
  /**
   * Absolute height of the model's origin, metres. Bridges and wharf piers stand at the bank,
   * not at the river bed under them. Default: the ground under the point, less a small sink.
   */
  y?: number;
  /**
   * A bridge: the origin stands at the higher of the ground under the model's two ends (along its
   * own X axis), so the deck meets both banks and the river bed under it is not the base.
   */
  bank?: boolean;
  /**
   * Walkable collider boxes from the kit table (model space, as the kit's `colliders` list them).
   * They replace the footprint box, so a deck can be walked on and the water under it stays open.
   */
  walk?: readonly WalkBox[];
}

/** One kit collider box: centre and half extents in model space. */
export interface WalkBox {
  c: readonly [number, number, number];
  h: readonly [number, number, number];
}

/** A line of wall or fence pieces laid end to end along a polyline. */
export interface Run {
  /** Kit ids cycled through, one per piece. */
  ids: readonly string[];
  points: readonly Point[];
  /** Pieces stand off the line by this many metres (positive: to the left of travel). */
  offset?: number;
  /** Metres left open at each end of every segment (a gap to walk through). */
  gap?: number;
}

/**
 * A level-side limit: an invisible tall collider laid along a polyline (a swamp edge, the line in
 * front of the guns). The player and the NPCs are stopped by it; nothing is drawn, so a layout
 * pairs it with something to see (water, a fence run, trees).
 */
export interface Block {
  points: readonly Point[];
  /** Half thickness, metres (default 1). */
  half?: number;
  /** Height above the ground, metres (default 6). */
  height?: number;
  /**
   * Stops the player (and a horse he rides) only: NPCs, musket balls and ground probes pass
   * through (E-29). Use it to close a gap that NPCs keep as their route.
   */
  playerOnly?: boolean;
}

/** Seeded tree scatter inside an ellipse, with places it keeps clear of. */
export interface TreeScatter {
  /** Stream name: the same layout always gives the same trees. */
  seed: string;
  species: readonly string[];
  count: number;
  /** Ellipse centre and radii, metres. */
  cx: number;
  cz: number;
  rx: number;
  rz: number;
  /** Nothing nearer than this to the map's keep-clear set, metres (added to each feature's own). */
  clearance?: number;
  /** Scale range. */
  scale?: readonly [number, number];
  /** Skip points inside this ellipse (an open field in a wood), same centre. */
  hole?: { rx: number; rz: number };
  /**
   * A single placed tree: it ignores the keep-clear set (the Liberty Tree stands in the middle of
   * its own crowd zone, which would otherwise clear it away).
   */
  placed?: boolean;
  /** Trunk collider radius when the tree stands within `collideWithin` of a landmark or the spawn. */
  trunk?: number;
}

export type PropKind =
  | 'bench'
  | 'trough'
  | 'brazier'
  | 'rail'
  | 'roll'
  | 'musket'
  | 'barrel'
  | 'bundle'
  | 'trunk'
  | 'cart'
  /** A light field gun on its carriage, muzzle toward -Z (a 3-pounder to a 6-pounder in size). */
  | 'gun'
  | 'lantern'
  /** A tall bare staff with a yard (Fort George, M24). */
  | 'flagstaff'
  /** A plain wooden ladder leaning toward +Z. */
  | 'ladder'
  /** A brick wall segment `len` m long (default 4), plaster on its +Z face, 3.2 m high, 0.4 m thick. */
  | 'wall'
  /** A `wall` with window panes along it. */
  | 'wall_window'
  /** A partition `len` m long, plaster on both faces, 0.3 m thick. */
  | 'wall_inner'
  /** A flat board slab `len` (x) by `wid` (z) m, 0.12 m thick: a floor or a ceiling at `y`. */
  | 'slab'
  /** A gable roof `len` (ridge, x) by `wid` (z) m with a chimney; the eaves sit at `y`. */
  | 'roof'
  /** A writing desk against its -Z side, with a chair and a sheet of paper on it. */
  | 'desk'
  /** A plain table with two stools. */
  | 'table'
  /** A stuffed figure hung from a bough, with a boot beside it (M7, August 1765). */
  | 'effigy'
  /** A spinning wheel with its stool (M8's bee). */
  | 'wheel'
  /**
   * A placeholder merchantman hull `len` (x, bow at +x) by `wid` (z) m: the origin is the deck top,
   * bulwarks 1.1 m, three masts. `gap` opens the +z bulwark (a gangway) at that x offset.
   */
  | 'hull'
  /** A timber quay `len` by `wid` m: the origin is the top surface; piles and a skirt go down 3.5 m. */
  | 'quay'
  /** A narrow plank walk `len` (x) by `wid` (z) m, the origin on its top surface (a gangway). */
  | 'plank'
  /** A stack of flour sacks 1.6 m by 0.8 m, three high (M6's breastwork and its wounded). */
  | 'flour'
  /** A litter: two poles and a canvas bed 2 m long, laid on the ground. */
  | 'litter'
  /** A loaded packhorse standing, head toward -z, with two flour sacks slung. */
  | 'packhorse'
  /** A cut stump 0.5 m across and 0.6 m high. */
  | 'stump'
  /** A canvas ridge tent 3 m long, 2.4 m wide, ridge along x. */
  | 'tent'
  /** A farm wagon with a canvas cover, 5 m long, bed toward -x at the tailboard (a Conestoga type). */
  | 'wagon'
  /** A tarred timber wall `len` (x) by `wid` (height) m, 0.3 m thick, with strakes (ship sides, M2). */
  | 'timber'
  /** A mast: `len` is its height, one yard at three quarters. */
  | 'mast'
  /** A two-tier berth `len` (x) by `wid` (z) m with straw ticks. */
  | 'bunk'
  /** A ship's pump: a post, a brake handle and a spout. */
  | 'pump'
  /** A cooking fire: a ring of stones, crossed logs, embers and a low flame (no smoke source yet). */
  | 'fire'
  /** A felled log 2.2 m long to sit on, lying along x. */
  | 'log'
  /** A stack of tea chests (six in a pyramid), the origin on the deck. */
  | 'chests'
  /** Nothing to see: a door or a person's place that only carries the interact prompt. */
  | 'spot';

/** A small made prop (placeholders until the mission-unique pack carries real ones). */
export interface PropPlacement extends Point {
  kind: PropKind;
  rotY?: number;
  /** A shown marker of this id makes the prop visible; hidden again when the marker is hidden. */
  marker?: string;
  /** Label of the pick-up prompt. */
  prompt?: string;
  /** Height above the ground, metres (default 0): a ceiling slab or a roof. */
  y?: number;
  /** Length along the piece's x axis, metres (`wall`, `slab`, `roof`). */
  len?: number;
  /** Width along the piece's z axis, metres (`slab`, `roof`). */
  wid?: number;
  /** `y` is an absolute height (a deck over the water), not an offset from the ground. */
  abs?: boolean;
  /** Offset along the piece's x axis of an opening in its rail (`hull`). */
  gap?: number;
  /** Wall height, metres (`wall`, `wall_window`, `wall_inner`; default 3.2). */
  hgt?: number;
}

/**
 * An absolute collider box: walkable when its top is within a step of the ground it joins (a
 * quay, a deck, a gangway), a wall when it is tall (a ship's rail). Heights are absolute metres.
 * Visuals come from props.
 */
export interface SolidBox extends Point {
  /** Half extents along x and z before the turn. */
  hx: number;
  hz: number;
  rotY?: number;
  /** Underside and top, absolute metres. */
  y0: number;
  y1: number;
  /**
   * Whether NPC feet follow its top (a deck, a quay, a gangway). Default: yes when the footprint is
   * at least 1 m2 (a rail or post is not). The player stands on any box through physics.
   */
  walk?: boolean;
}

/** A terrain pad: ground levelled to the height at its centre, blended out over `blend`. */
export interface Pad extends Circle {
  blend: number;
}

/**
 * A body of water: a closed ring on the map whose inside is carved below the water level. The
 * bed falls from the shore to `depth` over `shelf` metres; outside the ring the land rises from
 * the shore height to its natural height over `bank` metres.
 */
export interface Basin {
  polygon: readonly Point[];
  /** Bed depth below the water level, metres. */
  depth: number;
  shelf: number;
  bank: number;
}

/**
 * E-30: a second, local body of water at its own level (a creek in a ravine, a mill pond above the
 * harbour). Its basins are carved against `level`, not the layout's `water.level`, and its surface
 * is a plane limited to the basins' box (plus their shelf and bank), so it never floods the rest of
 * the map. Unlike `water` it does not lift the land: pick a level just under the ground it cuts.
 */
export interface WaterBody {
  /** Name a `setWater` action can target (default: moved with the others when there is no main plane). */
  id?: string;
  /** Surface height, metres. */
  level: number;
  basins: readonly Basin[];
}

/** A round rise: a cosine hill of `height` metres out to radius `r`. */
export interface Knoll extends Circle {
  height: number;
}

export interface RoadStrip {
  /** Path id on the map (`p-bay-road-east`) or an explicit polyline. */
  path?: string;
  points?: readonly Point[];
  width: number;
}

/** An ambient bed the level plays while it stands (`at` is a marker or zone id of the stage's map). */
export interface LevelBed {
  sound: string;
  at?: string;
}

export interface LevelLayout {
  /** The terrain crop id this layout dresses. */
  terrain: string;
  /**
   * The packs this layout draws on: its location set first, then the shared kits it places from
   * (`set-11-props`: the bare winter trees, field and ridge rocks, the corduroy road). Documentation
   * for the budget and deploy checks; the pack loader finds each kit file by key.
   */
  packs?: readonly string[];
  /** Terrain relief, 0 to 1 of the procedural test map's height (the crop is gentle farmland). */
  relief: number;
  /** Samples seeded for the terrain stream. */
  seed: string;
  landmarks: readonly LandmarkPlacement[];
  walls: readonly Run[];
  fences: readonly Run[];
  trees: readonly TreeScatter[];
  props: readonly PropPlacement[];
  pads: readonly Pad[];
  roads: readonly RoadStrip[];
  /** Extra keep-clear circles for trees (the Green, the muster ground). */
  clear: readonly Circle[];
  /** The Green and other open ground: trees stay off it. */
  greens: ReadonlyArray<readonly Point[]>;
  /**
   * Winter ground: `dormant` turns the green to dead tan grass, `snow` lays snow on the flat
   * ground (both 0 to 1; omitted = the summer look). Drives `Terrain.setWinter`.
   */
  ground?: { dormant: number; snow: number };
  /** Water: the surface height. With it, ground is held above the surface outside the basins. */
  water?: { level: number };
  /** Rivers, harbour and coves carved into the ground (they need `water` to read as water). */
  basins?: readonly Basin[];
  /** E-30: extra water at other levels, each with its own basins (M16's creek in its ravine). */
  waterBodies?: readonly WaterBody[];
  /**
   * E-34: other boats on routes with crews (M14, M15 ferry traffic, M24 British boats). Needs
   * `water`; a boat sets off after its delay or when its mission flag is set. See
   * gameplay/boat/npc-boats.ts.
   */
  npcBoats?: readonly NpcBoatDef[];
  /** Hills added to the relief (Copp's Hill, the ridge above the Concord causeway). */
  knolls?: readonly Knoll[];
  /** Ships at anchor (the HMS Somerset in the ferry way); each sits at the water level. */
  ships?: readonly ShipPlacement[];
  /** Invisible limits (M19 `z-front-of-guns`, the M20 swamps). */
  blocks?: readonly Block[];
  /**
   * Looping ambient beds (fire, river, woods, crowd) for this layout: started when the level is up
   * and stopped when another stage replaces it. Positional when `at` names a marker or zone.
   */
  beds?: readonly LevelBed[];
  /** Colliders at absolute heights: quays, ship decks, gangways and rails (M9's wharf). */
  boxes?: readonly SolidBox[];
  /** Slow smoke plumes (cooking fires, chimneys); see ambient-smoke.ts. */
  smokes?: readonly SmokeEmitter[];
  /** Strings of loaded packhorses (M6); see packhorses.ts. */
  packhorses?: readonly PackhorseString[];
}

/** The plane of a local water body: its basins' box plus their shelf and bank, kept inside the map. */
export function waterBodyBounds(
  body: WaterBody,
  map: { originX: number; originZ: number; sizeX: number; sizeZ: number },
): { minX: number; maxX: number; minZ: number; maxZ: number } | null {
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const b of body.basins) {
    const reach = Math.max(b.shelf, b.bank);
    for (const p of b.polygon) {
      minX = Math.min(minX, p.x - reach);
      maxX = Math.max(maxX, p.x + reach);
      minZ = Math.min(minZ, p.z - reach);
      maxZ = Math.max(maxZ, p.z + reach);
    }
  }
  const out = {
    minX: Math.max(minX, map.originX),
    maxX: Math.min(maxX, map.originX + map.sizeX),
    minZ: Math.max(minZ, map.originZ),
    maxZ: Math.min(maxZ, map.originZ + map.sizeZ),
  };
  return out.maxX > out.minX && out.maxZ > out.minZ ? out : null;
}

/** Collision groups for a block's colliders: the player-only filter, or undefined for the default. */
export function blockGroups(b: Block): number | undefined {
  return b.playerOnly ? CollisionGroups.playerBlock : undefined;
}

/** Collider boxes for a block: one per segment, centre, half extents along and across, heading. */
export function blockBoxes(
  b: Block,
): Array<{ x: number; z: number; hx: number; hz: number; rotY: number; height: number }> {
  const out: Array<{ x: number; z: number; hx: number; hz: number; rotY: number; height: number }> =
    [];
  for (let i = 0; i + 1 < b.points.length; i++) {
    const a = b.points[i]!;
    const c = b.points[i + 1]!;
    const len = Math.hypot(c.x - a.x, c.z - a.z);
    if (len < 0.5) continue;
    out.push({
      x: (a.x + c.x) / 2,
      z: (a.z + c.z) / 2,
      hx: len / 2,
      hz: b.half ?? 1,
      rotY: -Math.atan2(c.z - a.z, c.x - a.x),
      height: b.height ?? 6,
    });
  }
  return out;
}

/** Pads laid along a polyline, so a road or causeway is levelled with the ground it crosses. */
export function padsAlong(
  points: readonly Point[],
  r: number,
  blend: number,
  step = r * 1.5,
): Pad[] {
  const out: Pad[] = [];
  for (let i = 0; i + 1 < points.length; i++) {
    const a = points[i]!;
    const b = points[i + 1]!;
    const n = Math.max(1, Math.ceil(distance(a, b) / step));
    for (let k = 0; k < n; k++) {
      out.push({ x: a.x + ((b.x - a.x) * k) / n, z: a.z + ((b.z - a.z) * k) / n, r, blend });
    }
  }
  const last = points[points.length - 1];
  if (last) out.push({ x: last.x, z: last.z, r, blend });
  return out;
}

// ---------------------------------------------------------------------------
// Geometry
// ---------------------------------------------------------------------------

/** Heading r so a model's front (+Z at rotY 0) points along (dx, dz) on the map. */
export function headingToward(dx: number, dz: number): number {
  return Math.atan2(dx, dz);
}

export function distance(a: Point, b: Point): number {
  return Math.hypot(a.x - b.x, a.z - b.z);
}

/** Distance from p to the segment ab. */
export function distanceToSegment(p: Point, a: Point, b: Point): number {
  const dx = b.x - a.x;
  const dz = b.z - a.z;
  const len2 = dx * dx + dz * dz;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.z - a.z) * dz) / len2));
  return Math.hypot(p.x - (a.x + dx * t), p.z - (a.z + dz * t));
}

export function distanceToPolyline(p: Point, line: readonly Point[]): number {
  let best = Infinity;
  for (let i = 0; i + 1 < line.length; i++) {
    best = Math.min(best, distanceToSegment(p, line[i]!, line[i + 1]!));
  }
  return best;
}

export function insidePolygon(p: Point, poly: readonly Point[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i]!;
    const b = poly[j]!;
    if (a.z > p.z !== b.z > p.z && p.x < ((b.x - a.x) * (p.z - a.z)) / (b.z - a.z) + a.x) {
      inside = !inside;
    }
  }
  return inside;
}

/** A piece laid on a run: its start point, heading and length. */
export interface RunPiece {
  id: string;
  x: number;
  z: number;
  /** Turn about +Y so the model's +X runs along the segment. */
  rotY: number;
  length: number;
}

/**
 * Pieces for a run. `lengthOf(id)` is the model's length along +X (the kit box). The last piece of
 * a segment is dropped when it would overshoot the segment's end by more than a quarter of its length, so a
 * run never pokes past its corner. `gap` metres at each segment end stay open.
 */
export function layRun(run: Run, lengthOf: (id: string) => number): RunPiece[] {
  const out: RunPiece[] = [];
  let n = 0;
  for (let s = 0; s + 1 < run.points.length; s++) {
    const a = run.points[s]!;
    const b = run.points[s + 1]!;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const total = Math.hypot(dx, dz);
    if (total < 0.5) continue;
    const ux = dx / total;
    const uz = dz / total;
    const rotY = -Math.atan2(dz, dx);
    // Left of travel on the map (x east, z south) is (uz, -ux) rotated: (-uz... ) keep one rule.
    const ox = (run.offset ?? 0) * uz;
    const oz = (run.offset ?? 0) * -ux;
    let at = run.gap ?? 0;
    const end = total - (run.gap ?? 0);
    while (at < end - 0.25) {
      const id = run.ids[n % run.ids.length]!;
      const len = lengthOf(id);
      if (len <= 0) break;
      if (at + len > end + len / 4) break;
      out.push({ id, x: a.x + ux * at + ox, z: a.z + uz * at + oz, rotY, length: len });
      at += len;
      n++;
    }
  }
  return out;
}

/** What trees keep clear of. */
export interface KeepClear {
  circles: readonly Circle[];
  polygons: ReadonlyArray<readonly Point[]>;
  lines: ReadonlyArray<{ points: readonly Point[]; half: number }>;
}

export function blocked(p: Point, clear: KeepClear, margin: number): boolean {
  for (const c of clear.circles) if (distance(p, c) < c.r + margin) return true;
  for (const poly of clear.polygons) if (insidePolygon(p, poly)) return true;
  for (const l of clear.lines) if (distanceToPolyline(p, l.points) < l.half + margin) return true;
  return false;
}

export interface ScatterTree {
  id: string;
  x: number;
  z: number;
  rotY: number;
  scale: number;
  /** Trunk radius for a collider, 0 for none. */
  trunk: number;
}

/**
 * Tree positions for one scatter: rejection sampling inside the ellipse with the scatter's own
 * seeded stream. `next` is a uniform [0, 1) source.
 */
export function scatterTrees(
  s: TreeScatter,
  clear: KeepClear,
  next: () => number,
  cap = s.count * 40,
): ScatterTree[] {
  const out: ScatterTree[] = [];
  const [lo, hi] = s.scale ?? [0.85, 1.2];
  const margin = s.clearance ?? 0;
  for (let tries = 0; out.length < s.count && tries < cap; tries++) {
    // Uniform in the ellipse.
    const r = Math.sqrt(next());
    const a = next() * Math.PI * 2;
    const dx = Math.cos(a) * r * s.rx;
    const dz = Math.sin(a) * r * s.rz;
    if (s.hole && (dx / s.hole.rx) ** 2 + (dz / s.hole.rz) ** 2 < 1) continue;
    const p = { x: s.cx + dx, z: s.cz + dz };
    if (!s.placed && blocked(p, clear, margin)) continue;
    // Keep trees from piling on each other: no two within 3 m inside one scatter.
    if (out.some((t) => Math.hypot(t.x - p.x, t.z - p.z) < 3)) continue;
    out.push({
      id: s.species[Math.floor(next() * s.species.length)]!,
      x: p.x,
      z: p.z,
      rotY: next() * Math.PI * 2,
      scale: lo + next() * (hi - lo),
      trunk: s.trunk ?? 0,
    });
  }
  return out;
}

// ---------------------------------------------------------------------------
// Layout builders (pure; the layout files call them at module load)
// ---------------------------------------------------------------------------

/** A closed ring around a centre line: the water of a river or brook `half` metres either side. */
export function ribbonRing(line: readonly Point[], half: number): Point[] {
  const left: Point[] = [];
  const right: Point[] = [];
  for (let i = 0; i < line.length; i++) {
    const a = line[Math.max(0, i - 1)]!;
    const b = line[Math.min(line.length - 1, i + 1)]!;
    const len = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    const nx = -(b.z - a.z) / len;
    const nz = (b.x - a.x) / len;
    const p = line[i]!;
    left.push({ x: p.x + nx * half, z: p.z + nz * half });
    right.push({ x: p.x - nx * half, z: p.z - nz * half });
  }
  return [...left, ...right.reverse()];
}

/** Houses standing along a street: ids cycled, a front door toward the street. */
export interface HouseRow {
  ids: readonly string[];
  /** The street's centre line. */
  points: readonly Point[];
  /** Metres between house centres along the street. */
  every: number;
  /** Metres from the street's centre line to the house centre. */
  offset: number;
  /** Sides of the street to build on: +1 left of travel, -1 right. */
  sides: ReadonlyArray<1 | -1>;
  /** Metres to leave open at the start of the line. */
  from?: number;
  pad?: number;
  /** Every n-th house has lit windows (0: none). */
  litEvery?: number;
  /** Salt for the small seeded wobble in spacing and heading. */
  salt?: string;
}

/** A cheap stable hash in [0, 1) for layout wobble (no RNG stream: the layout stays a constant). */
function wobble(salt: string, n: number): number {
  let h = 2166136261;
  const t = `${salt}:${n}`;
  for (let i = 0; i < t.length; i++) h = Math.imul(h ^ t.charCodeAt(i), 16777619);
  return ((h >>> 0) % 10000) / 10000;
}

export function houseRow(row: HouseRow): LandmarkPlacement[] {
  const out: LandmarkPlacement[] = [];
  const salt = row.salt ?? 'row';
  let n = 0;
  for (const side of row.sides) {
    let at = row.from ?? row.every / 2;
    for (let s = 0; s + 1 < row.points.length; s++) {
      const a = row.points[s]!;
      const b = row.points[s + 1]!;
      const total = distance(a, b);
      if (total < 1) continue;
      const ux = (b.x - a.x) / total;
      const uz = (b.z - a.z) / total;
      // Left of travel on the map (z down the page): (uz, -ux).
      const nx = uz * side;
      const nz = -ux * side;
      while (at < total - row.every / 4) {
        const w = wobble(salt, n);
        const along = at + (w - 0.5) * row.every * 0.25;
        const off = row.offset + (wobble(salt, n + 997) - 0.5) * 2;
        const id = row.ids[Math.floor(wobble(salt, n + 31) * row.ids.length)]!;
        const x = a.x + ux * along + nx * off;
        const z = a.z + uz * along + nz * off;
        const lit = row.litEvery ? n % row.litEvery === 0 : false;
        out.push({
          id,
          x: Math.round(x * 10) / 10,
          z: Math.round(z * 10) / 10,
          // The front faces the street, with a few degrees of settling.
          rotY: Math.round((headingToward(-nx, -nz) + (w - 0.5) * 0.12) * 100) / 100,
          ...(lit ? { lit: true } : {}),
          pad: row.pad ?? 7,
        });
        at += row.every;
        n++;
      }
      at -= total;
    }
  }
  return out;
}

/** Placements that clear every line by `clearance` and every circle, and each other by `gap`. */
export function keepClearOf(
  placements: readonly LandmarkPlacement[],
  avoid: {
    lines?: ReadonlyArray<readonly Point[]>;
    circles?: readonly Circle[];
    existing?: readonly Point[];
  },
  clearance: number,
  gap = 11,
): LandmarkPlacement[] {
  const kept: LandmarkPlacement[] = [];
  for (const p of placements) {
    if ((avoid.lines ?? []).some((l) => distanceToPolyline(p, l) < clearance)) continue;
    if ((avoid.circles ?? []).some((c) => distance(p, c) < c.r + 4)) continue;
    if ((avoid.existing ?? []).some((q) => distance(p, q) < gap)) continue;
    if (kept.some((q) => distance(p, q) < gap)) continue;
    kept.push(p);
  }
  return kept;
}
