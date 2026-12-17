/**
 * Which character each man of a group is (E-21b). The crowd's simulation and its looks both ask
 * here, so the man the mission spawns and the clothes picked for him are always the same
 * character. Pure.
 */
import type { GroupDef } from '../../missions/schema';

export function seedOf(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** A fixed draw in [0, 1) for place `n` of a seed. */
export function seeded(seed: number, n: number): number {
  let t = (seed + Math.imul(n + 1, 0x9e3779b9)) >>> 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

/**
 * The character of member `i`: the group's own, or, when the group has a `characters` list, one
 * drawn from it (the same every run).
 */
export function memberCharacter(g: GroupDef, i: number): string {
  const list = g.characters;
  if (!list || list.length === 0) return g.character;
  return list[Math.floor(seeded(seedOf(g.id), i + 211) * list.length)] as string;
}
