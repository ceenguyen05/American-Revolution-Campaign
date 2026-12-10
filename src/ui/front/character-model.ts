/**
 * Character select (new game): the text and the element tree of the screen, and the rules for
 * when it is due. Pure: no DOM, no storage. The player picks a man or a woman once; the pick is
 * stored for every mission whose role is `sex: 'choice'` (`SaveData.sexPick`, read by
 * `resolvePlayerLook` and `playerSexFor` in the level chunk). Missions about a named person keep
 * that person's sex whatever was picked.
 */
import type { ViewNode } from '../history/history-tree';

export type Sex = 'male' | 'female';

/** The name shown wherever the game names the player. */
export const PLAYER_NAME = 'Casey Nguyen';

export const CHARACTER_TITLE = 'Choose your character';
export const CHARACTER_SUBTITLE = `Playing as ${PLAYER_NAME}`;
export const CHARACTER_INTRO =
  'In some missions you are not a named figure but one of the many ordinary people who were there: a water carrier, a scout, a militiaman. Choose who stands in those places. Missions about real people keep their own history.';
export const CHARACTER_NOTE =
  'This changes how you look and how others address you in those missions. The story, the choices and the grading stay the same.';

export interface CharacterOption {
  sex: Sex;
  label: string;
  text: string;
}

export const CHARACTER_OPTIONS: readonly CharacterOption[] = [
  {
    sex: 'male',
    label: 'A man',
    text: 'You serve as a man of the militia, the camp or the line.',
  },
  {
    sex: 'female',
    label: 'A woman',
    text: 'You serve as a woman did in the war: carrying water, tending the wounded, serving at the guns.',
  },
];

/** The element tree of the body. `selected` is checked; none is checked when null. */
export function characterTree(selected: Sex | null): ViewNode[] {
  const options: ViewNode[] = CHARACTER_OPTIONS.map((o) => ({
    tag: 'label',
    class: 'arc-front__pick',
    attrs: { 'data-testid': `character-${o.sex}` },
    children: [
      {
        tag: 'input',
        class: 'arc-front__pick-input',
        attrs: {
          type: 'radio',
          name: 'arc-character',
          value: o.sex,
          'data-action': `pick-${o.sex}`,
          ...(selected === o.sex ? { checked: '' } : {}),
        },
      },
      { tag: 'span', class: 'arc-front__pick-label', text: o.label },
      { tag: 'span', class: 'arc-front__pick-text', text: o.text },
    ],
  }));
  return [
    { tag: 'p', class: 'arc-front__text', text: CHARACTER_INTRO },
    {
      tag: 'div',
      class: 'arc-front__picks',
      attrs: { role: 'radiogroup', 'aria-label': 'Character' },
      children: options,
    },
    { tag: 'p', class: 'arc-front__text arc-front__note', text: CHARACTER_NOTE },
  ];
}

/** The sex an action id stands for (`pick-male`), or null. */
export function sexFromAction(action: string): Sex | null {
  if (action === 'pick-male') return 'male';
  if (action === 'pick-female') return 'female';
  return null;
}

interface RoleLike {
  id: string;
  role: { sex: 'male' | 'female' | 'choice' };
}

/** Ids of the missions where the player's body is theirs to pick. */
export function choiceMissionIds(defs: Iterable<RoleLike>): string[] {
  const ids: string[] = [];
  for (const d of defs) if (d.role.sex === 'choice') ids.push(d.id);
  return ids;
}

/** Choice missions that have no pick on record yet. */
export function unpickedIds(
  choiceIds: readonly string[],
  sexPick: Readonly<Record<string, Sex>>,
): string[] {
  return choiceIds.filter((id) => sexPick[id] === undefined);
}

/** What Settings shows for the current pick: "A man", "A woman" or "Not chosen yet". */
export function pickLabel(
  choiceIds: readonly string[],
  sexPick: Readonly<Record<string, Sex>>,
): string {
  const sex = choiceIds.map((id) => sexPick[id]).find((v) => v !== undefined);
  return CHARACTER_OPTIONS.find((o) => o.sex === sex)?.label ?? 'Not chosen yet';
}
