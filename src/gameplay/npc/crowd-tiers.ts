/**
 * Crowd detail tiers (E-11c, ADR 0012 S-24). The animation system picks a LOD by distance;
 * this governor adds a budget on top: the nearest `fullRig` men may draw at the finest NPC
 * detail the distance allows, the next `midLod` at LOD2 or coarser, the rest at LOD3. So a
 * scene with more men near the player than the preset's budget (a 24 full-rig plus 60 mid
 * Low frame holds 30 fps on an Intel UHD 620) gets coarser far men instead of a slower frame.
 * Update rate tiers (half and quarter rate by distance, frozen off screen) live in the
 * animation system; this file only decides the floor.
 *
 * Pure and allocation-free after warm-up so it can run every frame for hundreds of men.
 */

export interface CrowdBudget {
  /** Men that may draw at the finest detail their distance allows. */
  fullRig: number;
  /** Further men that may draw at LOD2. */
  midLod: number;
  /** Nearest men that may cast a shadow (a dressed man is about ten draws in the shadow pass). */
  shadows: number;
  /** Most dressed men at once (the preset's `npcs.crowd`); the rest stay cheap capsules. Absent: no cap. */
  crowd?: number;
  /**
   * Farthest a man is dressed, m (a few pixels beyond it: he is a capsule). A dressed man drops out
   * at 1.15 times this (no flicker on the edge). Absent: no limit.
   */
  dressRange?: number;
}

/** The part of the budget that sets LOD floors. */
export type DetailBudget = Pick<CrowdBudget, 'fullRig' | 'midLod'>;

/** Shadow casters per preset id (Low: eight, the men a player can pick out at arm's length). */
export function shadowBudgetFor(preset: string): number {
  switch (preset) {
    case 'low':
      return 8;
    case 'medium':
      return 24;
    case 'high':
      return 64;
    default:
      return 160;
  }
}

/** Dress range per preset (m): past it a man is a capsule, about ten pixels tall on Low. */
export function dressRangeFor(preset: string): number {
  switch (preset) {
    case 'low':
      return 90;
    case 'medium':
      return 130;
    case 'high':
      return 190;
    default:
      return Number.POSITIVE_INFINITY;
  }
}

/**
 * Most dressed men per preset: the preset's `npcs.crowd`, held lower on Low, where a dressed man
 * costs 3 to 9 draws against a 400-draw budget (BT-L33-01, BT-L33-02).
 */
export function crowdCapFor(preset: string, presetCap: number): number {
  return preset === 'low' ? Math.min(presetCap, 48) : presetCap;
}

/**
 * Parts a dressed man drops with distance (a few pixels each, a draw each): trim from LOD2 on,
 * straps and sashes from LOD3. Body, garments, hat, hair and shoes stay, so the man reads the same.
 */
const TRIM_LOD2: ReadonlySet<string> = new Set([
  'buttons',
  'tape',
  'lace',
  'epaulette',
  'collar',
  'stock',
  'lining',
  'flapb',
  'flapf',
]);
const TRIM_LOD3: ReadonlySet<string> = new Set(['belt', 'belts', 'sash', 'kerchief']);

/** True when a dressed man's `part` still draws at `lod` (2 or 3; the face parts are dropped elsewhere). */
export function farTrimKeeps(part: string, lod: number): boolean {
  if (TRIM_LOD2.has(part)) return false;
  return lod < 3 || !TRIM_LOD3.has(part);
}

/** Floors by rank: nearest `fullRig` none, next `midLod` LOD2, the rest LOD3. */
export function lodFloorForRank(rank: number, budget: DetailBudget): number {
  if (rank < budget.fullRig) return 0;
  if (rank < budget.fullRig + budget.midLod) return 2;
  return 3;
}

/**
 * Writes each man's floor into `out` (same indexing as `distances`). Ties break by index, so
 * the result is deterministic; a man exactly at the budget edge does not flicker between
 * frames unless he really swaps places with a neighbour.
 */
export function assignLodFloors(
  distances: ArrayLike<number>,
  budget: DetailBudget,
  out: Int8Array | number[],
  scratch: number[] = [],
): void {
  const n = distances.length;
  scratch.length = n;
  for (let i = 0; i < n; i++) scratch[i] = i;
  // Only the order matters: sort indices by (distance, index).
  scratch.sort((a, b) => distances[a]! - distances[b]! || a - b);
  for (let rank = 0; rank < n; rank++) out[scratch[rank]!] = lodFloorForRank(rank, budget);
}

/** Counts of men at each floor, for the panel and `state()`. */
export function floorCounts(floors: ArrayLike<number>): { full: number; mid: number; far: number } {
  let full = 0;
  let mid = 0;
  let far = 0;
  for (let i = 0; i < floors.length; i++) {
    const f = floors[i]!;
    if (f === 0) full++;
    else if (f === 2) mid++;
    else far++;
  }
  return { full, mid, far };
}
