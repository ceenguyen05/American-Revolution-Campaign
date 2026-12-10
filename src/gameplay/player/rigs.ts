/**
 * E-30: which character rig and animation set a body uses. The woman's rig `hero_f` is
 * animated by its own retargeted set `loco_base_f` (leg length scaled, same clip names and
 * contract as `loco_base`), so the two never mix: a pool manifest names its base character
 * (`base.character`) and the engine takes the matching set from here. Pure.
 */
export type RigSex = 'male' | 'female';

export interface RigSpec {
  /** Character glb id (`characters/<id>/<id>.glb`). */
  readonly id: string;
  /** Animation set id (`anim/<set>/<set>.glb`). */
  readonly set: string;
}

export const RIGS: Readonly<Record<RigSex, RigSpec>> = {
  male: { id: 'hero_m', set: 'loco_base' },
  female: { id: 'hero_f', set: 'loco_base_f' },
};

export function rigForSex(sex: RigSex): RigSpec {
  return RIGS[sex];
}

/** The rig for a base character id (a pool manifest's `base.character`), or null when unknown. */
export function rigForCharacter(character: string): RigSpec | null {
  return Object.values(RIGS).find((r) => r.id === character) ?? null;
}
