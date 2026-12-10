/**
 * Collision groups (ADR 0005 §6). Rapier packs a collider's filter into one 32-bit number:
 * the upper 16 bits say which groups it belongs to (membership), the lower 16 which groups
 * it interacts with (filter). Two colliders interact only when each one's membership meets
 * the other's filter. Every collider and query in the game takes its groups from here.
 */

export const Group = {
  STATIC: 1 << 0,
  TERRAIN: 1 << 1,
  PLAYER: 1 << 2,
  NPC_BODY: 1 << 3,
  NPC_HITZONE: 1 << 4,
  HORSE: 1 << 5,
  PROP_DYNAMIC: 1 << 6,
  RAGDOLL: 1 << 7,
  TRIGGER: 1 << 8,
  WATER: 1 << 9,
  INTERACTABLE: 1 << 10,
  /** Level-side limits that stop the player (and a ridden horse) but not NPCs, balls or probes. */
  PLAYER_BLOCK: 1 << 11,
} as const;

export type GroupName = keyof typeof Group;

/** Every defined group. */
export const ALL_GROUPS: number = Object.values(Group).reduce((a, b) => a | b, 0);

/** Packs membership and filter into Rapier's InteractionGroups number (unsigned). */
export function interactionGroups(membership: number, filter: number): number {
  if (membership < 0 || membership > 0xffff || filter < 0 || filter > 0xffff) {
    throw new RangeError('collision group masks are 16-bit');
  }
  return ((membership << 16) | filter) >>> 0;
}

export function membershipOf(groups: number): number {
  return groups >>> 16;
}

export function filterOf(groups: number): number {
  return groups & 0xffff;
}

/** Rapier's rule: each side's membership must meet the other side's filter. */
export function groupsInteract(a: number, b: number): boolean {
  return (membershipOf(a) & filterOf(b)) !== 0 && (membershipOf(b) & filterOf(a)) !== 0;
}

/** What a projectile ray hits (ADR 0005 §6); the shooter is excluded per query. */
export const PROJECTILE_HITS =
  Group.STATIC |
  Group.TERRAIN |
  Group.NPC_HITZONE |
  Group.HORSE |
  Group.PROP_DYNAMIC |
  Group.PLAYER;

/** Ready-made InteractionGroups for the colliders the engine creates. */
export const CollisionGroups = {
  /** Ground: everything solid and every query collides with it; triggers do not. */
  terrain: interactionGroups(Group.TERRAIN, ALL_GROUPS & ~Group.TRIGGER & ~Group.WATER),
  /** Buildings, walls, fences. */
  static: interactionGroups(Group.STATIC, ALL_GROUPS & ~Group.TRIGGER & ~Group.WATER),
  /** The player capsule: walks on ground and statics, pushes props, enters triggers. */
  player: interactionGroups(
    Group.PLAYER,
    Group.STATIC |
      Group.TERRAIN |
      Group.NPC_BODY |
      Group.HORSE |
      Group.PROP_DYNAMIC |
      Group.TRIGGER |
      Group.WATER |
      Group.INTERACTABLE |
      Group.PLAYER_BLOCK,
  ),
  /** An invisible wall only the player meets: NPCs, bullets and ground probes pass through it. */
  playerBlock: interactionGroups(Group.PLAYER_BLOCK, Group.PLAYER),
  /** Downward ground probes (feet, spawns, the terrain test). */
  groundQuery: interactionGroups(ALL_GROUPS, Group.TERRAIN | Group.STATIC),
  /** Musket balls and other bullets. */
  projectileQuery: interactionGroups(ALL_GROUPS, PROJECTILE_HITS),
} as const;
