/**
 * Character select (new game): the pick is written by the save service, survives a reload from
 * the same store, and the screen text and the due-rules are plain and complete. No browser.
 */
import { describe, expect, it } from 'vitest';
import {
  applyRun,
  createMemoryBackend,
  createSaveService,
  createSaveStore,
  newCampaignSave,
  parseCampaign,
  withSexPick,
} from '../../src/core/save';
import {
  CHARACTER_INTRO,
  CHARACTER_NOTE,
  CHARACTER_OPTIONS,
  PLAYER_NAME,
  characterTree,
  choiceMissionIds,
  sexFromAction,
  unpickedIds,
} from '../../src/ui/front/character-model';

const NOW = '2026-12-10T10:00:00.000Z';

describe('sexPick save writer', () => {
  it('stores the pick for each choice mission and keeps what was there', () => {
    const before = withSexPick(newCampaignSave(), ['a'], 'male');
    const after = withSexPick(before, ['b', 'c'], 'female');
    expect(after.sexPick).toEqual({ a: 'male', b: 'female', c: 'female' });
    expect(before.sexPick).toEqual({ a: 'male' });
  });

  it('round-trips through the store and a fresh service', async () => {
    const backend = createMemoryBackend();
    const first = createSaveService({ store: createSaveStore(backend), now: () => NOW });
    await first.load();
    let changes = 0;
    first.onChange(() => changes++);
    first.setSexPick(['m16-oriskany', 'm19-the-hottest-day'], 'female');
    expect(first.campaign().sexPick['m16-oriskany']).toBe('female');
    expect(changes).toBe(1);
    await first.flush();

    const second = createSaveService({ store: createSaveStore(backend), now: () => NOW });
    await second.load();
    expect(second.campaign().sexPick).toEqual({
      'm16-oriskany': 'female',
      'm19-the-hottest-day': 'female',
    });
    expect(parseCampaign(JSON.parse(JSON.stringify(second.campaign()))).sexPick).toEqual(
      second.campaign().sexPick,
    );
  });

  it('survives a finished run', () => {
    const picked = withSexPick(newCampaignSave(), ['m16-oriskany'], 'female');
    const after = applyRun(picked, { missionId: 'm01', outcome: 'p', kind: 'pass' }, NOW);
    expect(after.sexPick).toEqual({ 'm16-oriskany': 'female' });
  });
});

describe('character select model', () => {
  it('lists the choice roles and the ones with no pick yet', () => {
    const ids = choiceMissionIds([
      { id: 'a', role: { sex: 'male' } },
      { id: 'b', role: { sex: 'choice' } },
      { id: 'c', role: { sex: 'female' } },
      { id: 'd', role: { sex: 'choice' } },
    ]);
    expect(ids).toEqual(['b', 'd']);
    expect(unpickedIds(ids, { b: 'male' })).toEqual(['d']);
  });

  it('builds two radio choices, with the pick checked, and maps actions to a sex', () => {
    const tree = characterTree('female');
    const group = tree.find((n) => n.attrs?.['role'] === 'radiogroup');
    const inputs = (group?.children ?? []).map((l) => l.children?.[0]);
    expect(inputs.map((i) => i?.attrs?.['value'])).toEqual(['male', 'female']);
    expect(inputs.map((i) => i?.attrs?.['checked'] !== undefined)).toEqual([false, true]);
    expect(sexFromAction('pick-male')).toBe('male');
    expect(sexFromAction('pick-female')).toBe('female');
    expect(sexFromAction('other')).toBeNull();
  });

  it('uses plain prose: the player name, no emoji, no tool names', () => {
    expect(PLAYER_NAME).toBe('Casey Nguyen');
    const text = [
      CHARACTER_INTRO,
      CHARACTER_NOTE,
      ...CHARACTER_OPTIONS.map((o) => o.label + o.text),
    ].join(' ');
    expect(text).not.toMatch(/\p{Extended_Pictographic}/u);
    expect(text).not.toMatch(/\b(ai|claude|anthropic|opengame)\b/i);
  });
});

describe('pickLabel (Settings row)', () => {
  it('names the pick on record, or says none is chosen', async () => {
    const { pickLabel } = await import('../../src/ui/front/character-model');
    expect(pickLabel(['a', 'b'], {})).toBe('Not chosen yet');
    expect(pickLabel(['a', 'b'], { b: 'female' })).toBe('A woman');
    expect(pickLabel(['a'], { a: 'male' })).toBe('A man');
  });
});
