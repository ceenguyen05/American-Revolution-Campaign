/**
 * Soft personal space between the player and the men around him. NPCs have no physics bodies
 * (they steer in the NPC world), so walking into one would otherwise read 0.01 m. After the
 * controller's step the player is pushed straight out of any body closer than `MIN_DISTANCE`.
 *
 * Soft, not sticky: only the part of the move that goes into the body is undone (the push is
 * along the line between the two), so a player running at a man slides round him, and the push
 * is capped at a speed a bit above a run, so a body that steps into the player moves him over
 * without a jolt. Pure maths; the controller applies the result against walls (`nudge`).
 */

/** Closest the player's centre may come to another man's, m (capsule radii 0.3 and 0.35). */
export const MIN_DISTANCE = 0.65;
/** Fastest the player is pushed out, m/s (above the 4.4 m/s run, so a run is still stopped). */
export const MAX_PUSH_SPEED = 6;

/** A source of body centres on the ground plane. */
export interface PlayerBodies {
  /** Calls `visit` for each body the player must not stand inside, near (px, pz). */
  near(px: number, pz: number, reach: number, visit: (x: number, z: number) => void): void;
}

export interface Push {
  x: number;
  z: number;
}

/**
 * Sum of the pushes from every body inside `minDistance` of (px, pz), each along the line
 * from that body to the player, capped in length at `maxStep`. Writes into `out`.
 */
export function personalSpacePush(
  px: number,
  pz: number,
  bodies: PlayerBodies,
  maxStep: number,
  out: Push,
  minDistance: number = MIN_DISTANCE,
): Push {
  let ox = 0;
  let oz = 0;
  bodies.near(px, pz, minDistance, (x, z) => {
    const dx = px - x;
    const dz = pz - z;
    const d2 = dx * dx + dz * dz;
    if (d2 >= minDistance * minDistance) return;
    if (d2 < 1e-8) {
      // Exactly on top of him: leave by +x, the same way every step.
      ox += minDistance;
      return;
    }
    const d = Math.sqrt(d2);
    const pen = minDistance - d;
    ox += (dx / d) * pen;
    oz += (dz / d) * pen;
  });
  const len = Math.hypot(ox, oz);
  if (len > maxStep && len > 0) {
    ox = (ox / len) * maxStep;
    oz = (oz / len) * maxStep;
  }
  out.x = ox;
  out.z = oz;
  return out;
}
