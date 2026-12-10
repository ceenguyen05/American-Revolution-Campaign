import { beforeAll, describe, expect, it } from 'vitest';
import { blockGroups, type Block } from '../../src/level/layout';
import { MONMOUTH_M19 } from '../../src/level/layouts/monmouth-m19';
import {
  CollisionGroups,
  Group,
  groupsInteract,
  interactionGroups,
} from '../../src/physics/groups';
import { loadRapier, type Rapier } from '../../src/physics/rapier';
import { PhysicsWorld } from '../../src/physics/world';

let rapier: Rapier;
beforeAll(async () => {
  rapier = await loadRapier();
});

describe('player-only level blocks (E-29)', () => {
  it('uses the default groups unless playerOnly is set', () => {
    const b: Block = { points: [] };
    expect(blockGroups(b)).toBeUndefined();
    expect(blockGroups({ ...b, playerOnly: true })).toBe(CollisionGroups.playerBlock);
  });

  it('is met by the player and a ridden horse, not by NPCs, balls or ground probes', () => {
    const wall = CollisionGroups.playerBlock;
    expect(groupsInteract(CollisionGroups.player, wall)).toBe(true);
    expect(
      groupsInteract(interactionGroups(Group.HORSE, Group.STATIC | Group.PLAYER_BLOCK), wall),
    ).toBe(false);
    expect(groupsInteract(interactionGroups(Group.NPC_BODY, Group.STATIC), wall)).toBe(false);
    expect(groupsInteract(CollisionGroups.projectileQuery, wall)).toBe(false);
    expect(groupsInteract(CollisionGroups.groundQuery, wall)).toBe(false);
    // The default static wall still stops NPC bodies that ask for statics.
    expect(
      groupsInteract(interactionGroups(Group.NPC_BODY, Group.STATIC), CollisionGroups.static),
    ).toBe(true);
  });

  it('stops a player-filtered ray in the real world and lets an NPC-filtered one through', () => {
    const p = new PhysicsWorld(rapier);
    p.addBox({
      x: 0,
      y: 3,
      z: 0,
      hx: 1,
      hy: 3,
      hz: 8,
      groups: CollisionGroups.playerBlock,
    });
    p.refreshQueries();
    const cast = (groups: number): number | null => {
      const hit = p.world.castRay(
        new rapier.Ray({ x: -10, y: 1, z: 0 }, { x: 1, y: 0, z: 0 }),
        30,
        true,
        undefined,
        groups,
      );
      return hit ? hit.timeOfImpact : null;
    };
    expect(cast(CollisionGroups.player)).toBeCloseTo(9, 3);
    expect(cast(interactionGroups(Group.NPC_BODY, Group.STATIC | Group.TERRAIN))).toBeNull();
    expect(cast(CollisionGroups.projectileQuery)).toBeNull();
  });

  it('M19 closes the retreat gap for the player only', () => {
    const blocks = MONMOUTH_M19.blocks ?? [];
    const only = blocks.filter((b) => b.playerOnly);
    expect(only).toHaveLength(1);
    const zs = only[0]!.points.map((q) => q.z);
    expect(Math.min(...zs)).toBe(-18);
    expect(Math.max(...zs)).toBe(-2);
    expect(blocks.filter((b) => !b.playerOnly)).toHaveLength(2);
  });
});
