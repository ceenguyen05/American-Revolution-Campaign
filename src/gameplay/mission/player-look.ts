/**
 * E-27: what the player's body is, for a role whose `sex` is `choice` (M19's water-carrier,
 * M18's laundress segment and the other generic roles). The mission data names ONE outfit;
 * this maps it to a body (man or woman) and, where art has shipped one, to the outfit's cut
 * for that body. Pure: no engine, no DOM.
 *
 * - `male` and `female` roles keep their sex whatever was picked (a historical figure).
 * - `choice` takes the player's pick (`SaveData.sexPick[missionId]`), `male` when none.
 * - `SEX_OUTFIT_VARIANTS` maps an outfit id to its per-sex cut. An outfit without an entry is
 *   worn by both bodies (art's wardrobe table fills this in; nothing has to change in data).
 * - The first-person arms follow the resolved outfit (`armsForOutfit`).
 */
import type { RoleDef } from '../../missions/schema';
import { armsForOutfit } from '../weapons/fp/fp-contract';

export type PlayerSex = 'male' | 'female';

/** Outfit id to its cut for each body, when the two differ (art adds rows; the cut's id is also its pool id, see `poolsUsed`). */
export const SEX_OUTFIT_VARIANTS: Readonly<
  Record<string, Readonly<Partial<Record<PlayerSex, string>>>>
> = {
  'camp-water-carrier': { female: 'camp-water-carrier-f' },
  'haudenosaunee-trade-cloth': { female: 'haudenosaunee-trade-cloth-f' },
  'lenape-plain': { female: 'lenape-plain-f' },
  'ulster-emigrant': { female: 'ulster-emigrant-f' },
};

export interface PlayerLook {
  /** The body the player has (a `choice` role resolved). */
  sex: PlayerSex;
  /** The role asked the player to pick (`sex: 'choice'`). */
  chosen: boolean;
  /** Outfit id to dress the body in (the role's outfit or its cut for `sex`). */
  outfit: string;
  /** First-person arms glb id for the outfit. */
  arms: string;
}

/** The look for a role and the pick the player made (null or undefined: none yet). */
export function resolvePlayerLook(
  role: Pick<RoleDef, 'sex' | 'outfit'>,
  pick?: PlayerSex | null,
  variants: Readonly<
    Record<string, Readonly<Partial<Record<PlayerSex, string>>>>
  > = SEX_OUTFIT_VARIANTS,
): PlayerLook {
  const chosen = role.sex === 'choice';
  const sex: PlayerSex = role.sex === 'choice' ? (pick ?? 'male') : role.sex;
  const outfit = (chosen ? variants[role.outfit]?.[sex] : undefined) ?? role.outfit;
  return { sex, chosen, outfit, arms: armsForOutfit(outfit) };
}
