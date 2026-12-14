/**
 * Walkable surfaces above the terrain: quays, ship decks, gangways (M9's wharf). The player
 * stands on these through physics (the level adds them as colliders). Everything else that asks
 * "how high is the floor here" (`groundAt`: NPC feet, carried bodies, spawns) only knew the
 * heightmap, so a man sent to a ship's deck would stand in the water beneath it. The scene
 * wraps its `groundAt` with `WalkSurfaces.height`, and the level registers each walkable box.
 *
 * Pure and allocation-free per query. A surface is an oriented box top; the highest top that
 * contains the point wins over the terrain. Boxes the player cannot stand on (rails, masts)
 * are never registered.
 */

export interface WalkBox {
  x: number;
  z: number;
  /** Half extents along x and z before the turn. */
  hx: number;
  hz: number;
  /** Turn about +Y, radians (same convention as the physics boxes). */
  rotY?: number;
  /** Top surface, absolute metres. */
  top: number;
}

interface Entry extends WalkBox {
  cos: number;
  sin: number;
}

export class WalkSurfaces {
  /** An array, not a Set: `height` runs for every man every step, and a Set iterator allocates. */
  private readonly entries: Entry[] = [];

  get count(): number {
    return this.entries.length;
  }

  /** Registers a top surface; returns the remover (the level's disposer). */
  add(box: WalkBox): () => void {
    const r = box.rotY ?? 0;
    const e: Entry = { ...box, cos: Math.cos(r), sin: Math.sin(r) };
    this.entries.push(e);
    return () => {
      const i = this.entries.indexOf(e);
      if (i >= 0) this.entries.splice(i, 1);
    };
  }

  /** Highest surface top over (x, z), or `null` when no registered box covers the point. */
  surfaceAt(x: number, z: number): number | null {
    let best: number | null = null;
    for (let i = 0; i < this.entries.length; i++) {
      const e = this.entries[i]!;
      const dx = x - e.x;
      const dz = z - e.z;
      // Into the box's own frame (a rotation of -rotY about +Y).
      const lx = dx * e.cos - dz * e.sin;
      const lz = dx * e.sin + dz * e.cos;
      if (Math.abs(lx) > e.hx || Math.abs(lz) > e.hz) continue;
      if (best === null || e.top > best) best = e.top;
    }
    return best;
  }

  /** The floor at (x, z): the highest registered top, never below the terrain `base`. */
  height(x: number, z: number, base: number): number {
    if (this.entries.length === 0) return base;
    const s = this.surfaceAt(x, z);
    return s !== null && s > base ? s : base;
  }

  clear(): void {
    this.entries.length = 0;
  }
}

/**
 * Whether a level box is something to stand on: not flagged off, and big enough to carry a man
 * (a rail or a post is not). `walk: false` always wins.
 */
export function isWalkable(b: { hx: number; hz: number; walk?: boolean }): boolean {
  if (b.walk === false) return false;
  return b.walk === true || b.hx * b.hz * 4 >= 1;
}
