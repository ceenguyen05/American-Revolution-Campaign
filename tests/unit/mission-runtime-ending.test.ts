import { describe, expect, it } from 'vitest';
import { MissionRuntime } from '../../src/missions/runtime';
import type { MissionDef } from '../../src/missions/schema';
import { FakeHost } from './fixtures/fake-mission-host';
import { sampleMission } from './fixtures/sample-mission';

/**
 * L-48: a choice card asked for while the mission is about to end stays closed (M10 `n3-doors`
 * could flash over an early ending and be recorded as hesitated).
 */
const DT = 1 / 60;

/** The sample with a last line at the town that ends it, directly or through a fail flag. */
function withLastLine(how: 'end' | 'flag' | 'none'): MissionDef {
  const def = sampleMission();
  def.dialogue['d-last'] = [{ speaker: 'friend', text: 'Stop where you are.', tone: 'angry' }];
  def.triggers.push({
    id: 'tr-last',
    when: { kind: 'inZone', zone: 'z-town' },
    do: [{ do: 'playDialogue', dialogue: 'd-last' }],
  });
  if (how !== 'none')
    def.triggers.push({
      id: 'tr-over',
      when: { kind: 'dialogueDone', dialogue: 'd-last' },
      do:
        how === 'end'
          ? [{ do: 'endMission', outcome: 'whatif-traitor' }]
          : [{ do: 'setFlag', flag: 'taken', value: true }],
    });
  if (how === 'flag')
    def.failConditions.push({
      id: 'f-taken',
      when: { kind: 'any', of: [{ kind: 'flag', flag: 'taken' }] },
      outcome: 'fail-gave-up',
      message: 'They took you.',
    });
  return def;
}

function play(how: 'end' | 'flag' | 'none') {
  const host = new FakeHost({ auto: false });
  const rt = new MissionRuntime(withLastLine(how), { world: host.world, ui: host.ui });
  const step = (): void => {
    for (let i = 0; i < 3; i++) rt.tick(DT);
  };
  rt.start();
  host.complete('cutscene');
  step();
  rt.push({ type: 'enterZone', zone: 'z-town', who: 'player' });
  step();
  // Reaching the road asks for the patrol card.
  rt.push({ type: 'enterZone', zone: 'z-road', who: 'player' });
  step();
  const asked = (): number => host.calls.filter((c) => c.startsWith('presentChoice')).length;
  return { host, rt, step, asked };
}

describe('choice cards and a mission that is ending', () => {
  it('opens the card at once when the line that is playing ends nothing', () => {
    const { asked } = play('none');
    expect(asked()).toBe(1);
  });

  for (const how of ['end', 'flag'] as const) {
    it(`never opens it when the line playing ends the mission (${how})`, () => {
      const { host, rt, step, asked } = play(how);
      expect(asked()).toBe(0);
      host.complete('dialogue');
      step();
      expect(rt.phase).toBe('ended');
      expect(asked()).toBe(0);
      expect(host.outcome?.choicesDiscovered).toEqual([]);
    });
  }
});
