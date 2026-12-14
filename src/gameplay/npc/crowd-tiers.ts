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
