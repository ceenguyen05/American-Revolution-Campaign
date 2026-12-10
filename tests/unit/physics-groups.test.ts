import { describe, expect, it } from 'vitest';
import {
  ALL_GROUPS,
  CollisionGroups,
  Group,
  PROJECTILE_HITS,
  filterOf,
  groupsInteract,
  interactionGroups,
  membershipOf,
} from '../../src/physics/groups';

describe('collision groups', () => {
  it('gives every group its own bit within 16 bits', () => {
    const bits = Object.values(Group);
    expect(bits).toHaveLength(12);
    for (const b of bits) {
      expect(b & (b - 1)).toBe(0); // one bit set
      expect(b).toBeLessThanOrEqual(0x8000);
    }
    expect(new Set(bits).size).toBe(bits.length);
    expect(ALL_GROUPS).toBe(0xfff);
  });

  it('packs membership in the high half and filter in the low half', () => {
    const g = interactionGroups(Group.TERRAIN, Group.PLAYER | Group.HORSE);
    expect(g).toBe(0x0002_0024);
    expect(membershipOf(g)).toBe(Group.TERRAIN);
    expect(filterOf(g)).toBe(Group.PLAYER | Group.HORSE);
    // Top bit stays unsigned.
    expect(interactionGroups(0x8000, 0xffff)).toBe(0x8000_ffff);
    expect(() => interactionGroups(0x10000, 1)).toThrow(RangeError);
  });

  it('follows Rapier`s two-way rule', () => {
    expect(groupsInteract(CollisionGroups.player, CollisionGroups.terrain)).toBe(true);
    expect(groupsInteract(CollisionGroups.groundQuery, CollisionGroups.terrain)).toBe(true);
    // One-sided interest is not enough.
    const a = interactionGroups(Group.PLAYER, Group.STATIC);
    const b = interactionGroups(Group.STATIC, Group.NPC_BODY);
    expect(groupsInteract(a, b)).toBe(false);
  });

  it('lets projectiles hit exactly the ADR 0005 §6 set', () => {
    expect(PROJECTILE_HITS).toBe(
      Group.STATIC |
        Group.TERRAIN |
        Group.NPC_HITZONE |
        Group.HORSE |
        Group.PROP_DYNAMIC |
        Group.PLAYER,
    );
    const hits = (g: number): boolean =>
      groupsInteract(CollisionGroups.projectileQuery, interactionGroups(g, ALL_GROUPS));
    for (const [name, bit] of Object.entries(Group)) {
      expect(hits(bit), name).toBe((PROJECTILE_HITS & bit) !== 0);
    }
  });

  it('keeps triggers and water out of the ground', () => {
    const trigger = interactionGroups(Group.TRIGGER, ALL_GROUPS);
    const water = interactionGroups(Group.WATER, ALL_GROUPS);
    expect(groupsInteract(CollisionGroups.terrain, trigger)).toBe(false);
    expect(groupsInteract(CollisionGroups.terrain, water)).toBe(false);
    expect(groupsInteract(CollisionGroups.player, trigger)).toBe(true);
  });
});
