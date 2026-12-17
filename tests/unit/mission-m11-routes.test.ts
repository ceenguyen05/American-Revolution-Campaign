import { describe, expect, it } from 'vitest';
import { M11 } from '../../src/missions/data';
import { MissionRuntime } from '../../src/missions/runtime';
import type { MissionEvent } from '../../src/missions/runtime-api';
import { FakeHost } from './fixtures/fake-mission-host';

/**
 * BT-L30-02: the M11 routes the first full run did not take (rouse, early fire, stunned, no
 * roll, from-wall, company). Driven through the real runtime and the mission data with a fake
 * world: every trigger on the route fires, the right ending is reached, nothing is left pending.
 */
const DT = 1 / 60;

function setup() {
  const host = new FakeHost({ auto: true });
  const rt = new MissionRuntime(M11, { world: host.world, ui: host.ui });
  rt.start();
  return { host, rt };
}

function run(rt: MissionRuntime, seconds: number): void {
  for (let i = 0; i < Math.ceil(seconds / DT); i++) rt.tick(DT);
}

function send(rt: MissionRuntime, ...events: MissionEvent[]): void {
  for (const e of events) rt.push(e);
  rt.tick(DT);
}

const enter = (zone: string, who = 'player'): MissionEvent => ({ type: 'enterZone', zone, who });
const fired = (rt: MissionRuntime): string[] => rt.state().firedTriggers;

/** Runs until a choice is open on `node` (the clock stops while one is open). */
function untilChoice(s: ReturnType<typeof setup>, node: string, limitS = 400): void {
  for (let t = 0; t < limitS && s.host.choiceOpen?.node !== node; t += 1) run(s.rt, 1);
  expect(s.host.choiceOpen?.node).toBe(node);
}

function pick(s: ReturnType<typeof setup>, option: string | null): void {
  s.host.choose(option);
  s.rt.tick(DT);
}

/** The drum choice, the line, and the column up to Parker's order. Returns once n-disperse is open. */
function toDisperse(s: ReturnType<typeof setup>, drum: string | null, roll: boolean): void {
  if (roll) send(s.rt, { type: 'interact', target: 'm-roll' });
  untilChoice(s, 'n-drum');
  pick(s, drum);
  if (drum === 'rouse') send(s.rt, enter('z-sleepers'));
  send(s.rt, enter('z-parker-line'));
  run(s.rt, 30); // t-column 25 s
  send(s.rt, enter('z-sight', 'g-light'));
  send(s.rt, enter('z-contact', 'g-light'));
  untilChoice(s, 'n-disperse', 40);
}

/** From the shot to n-after. */
function toAfter(s: ReturnType<typeof setup>): void {
  pick(s, 'walk-off');
  run(s.rt, 12); // t-shot 6 s, t-volley 3.3 s, t-after 6.7 s
  untilChoice(s, 'n-after', 30);
}

/** From n-after to the end card: the charge, Smith, the march and the rally. */
function toEnd(s: ReturnType<typeof setup>): void {
  run(s.rt, 12); // t-charge
  send(s.rt, enter('z-contact', 'smith'));
  run(s.rt, 30); // t-drum, t-huzza 12 s, t-march 8 s
  send(s.rt, enter('z-rally'));
  run(s.rt, 30);
  // Added beat: the back-lot errand, then back to the rally point.
  send(s.rt, enter('z-sleepers'));
  run(s.rt, 2);
  send(s.rt, enter('z-rally'));
  run(s.rt, 10);
}

describe('M11 routes (BT-L30-02)', () => {
  it('rouse: the sleepers wake in z-sleepers, join the line, and the route reaches an ending', () => {
    const s = setup();
    toDisperse(s, 'rouse', true);
    expect(fired(s.rt)).toContain('tr-sleepers');
    expect(s.host.calls).toContain('spawnGroup g-roused');
    expect(s.host.calls).toContain('setBehavior sleeper goto:m-line');
    expect(s.rt.flag('muster-mode')).toBe('roused');
    toAfter(s);
    pick(s, 'carry');
    toEnd(s);
    expect(s.rt.result?.outcome).toBe('pass-bearer');
  });

  it('the sleepers do not wake on the other drum answers', () => {
    const s = setup();
    toDisperse(s, 'fall-in', true);
    expect(fired(s.rt)).not.toContain('tr-sleepers');
    expect(s.host.calls).not.toContain('spawnGroup g-roused');
  });

  it('early fire: a shot before the report ends the mission in the first-shot what-if', () => {
    const s = setup();
    toDisperse(s, 'fall-in', true);
    pick(s, 'walk-off'); // t-shot is running, the report has not come
    expect(s.rt.flag('shot-heard')).toBeFalsy();
    send(s.rt, { type: 'shotFired' });
    expect(fired(s.rt)).toContain('tr-early-fire');
    expect(s.host.calls).toContain('playCutscene c-first-shot');
    run(s.rt, 1);
    expect(s.rt.result?.outcome).toBe('whatif-first-shot');
  });

  it('a shot after the report does not trip the what-if', () => {
    const s = setup();
    toDisperse(s, 'fall-in', true);
    pick(s, 'walk-off');
    run(s.rt, 7); // the report at 6 s
    expect(s.rt.flag('shot-heard')).toBeTruthy();
    send(s.rt, { type: 'shotFired' });
    expect(fired(s.rt)).not.toContain('tr-early-fire');
    expect(s.rt.result).toBeNull();
  });

  it('stunned and no roll: the neighbour falls as a loss, the rally line is the no-roll one, company ending', () => {
    const s = setup();
    toDisperse(s, 'fall-in', false);
    pick(s, 'walk-off');
    run(s.rt, 12);
    untilChoice(s, 'n-after', 30);
    pick(s, null); // hesitate
    expect(s.rt.flag('after')).toBe('stunned');
    run(s.rt, 9); // t-charge 8 s
    expect(fired(s.rt)).toContain('tr-stunned-loss');
    expect(s.host.calls).toContain('casualty neighbour dead 1');
    expect(s.rt.missionStats().losses).toBe(1);
    run(s.rt, 4);
    send(s.rt, enter('z-contact', 'smith'));
    run(s.rt, 30);
    send(s.rt, enter('z-rally'));
    run(s.rt, 30);
    // Added beat: the back-lot errand, then back to the rally point.
    send(s.rt, enter('z-sleepers'));
    run(s.rt, 2);
    send(s.rt, enter('z-rally'));
    run(s.rt, 10);
    expect(fired(s.rt)).toContain('tr-rally-b');
    expect(fired(s.rt)).not.toContain('tr-rally-a');
    expect(fired(s.rt)).toContain('tr-end-company');
    expect(s.rt.result?.outcome).toBe('pass-company');
  });

  it('from-wall: the ending is pass-wall and the company ending does not also fire', () => {
    const s = setup();
    toDisperse(s, 'fall-in', true);
    toAfter(s);
    pick(s, 'from-wall');
    toEnd(s);
    expect(fired(s.rt)).toContain('tr-end-wall');
    expect(fired(s.rt)).not.toContain('tr-end-company');
    expect(s.rt.result?.outcome).toBe('pass-wall');
  });

  it('company: falling back or taking cover ends in pass-company', () => {
    for (const option of ['fall-back', 'cover']) {
      const s = setup();
      toDisperse(s, 'fall-in', true);
      toAfter(s);
      pick(s, option);
      toEnd(s);
      expect(fired(s.rt)).toContain('tr-end-company');
      expect(fired(s.rt)).toContain('tr-rally-a');
      expect(s.rt.result?.outcome).toBe('pass-company');
    }
  });
});
