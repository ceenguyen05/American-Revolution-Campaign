/**
 * E-08c: pairs as mission data (ADR 0020 decisions 11 to 13). The `pair` and `unpair`
 * actions in the schema and validator, the runtime forwarding them, the NPC world running
 * them (explicit pair over the S-20 rule, the player's cap, the carried body, saves), the
 * stopped pair settling to the first frame of its loop, and M12's Davis carry.
 */
import { describe, expect, it } from 'vitest';
import { NpcSystem, type NpcPlayer } from '../../src/gameplay/npc/npc-system';
import { CARRIED_BODY_LIFT, PAIR_WITH_PLAYER } from '../../src/gameplay/npc/npc-tuning';
import { NpcWorld, pairAnchor, pairOffset, type NpcPair } from '../../src/gameplay/npc/npc-world';
import type { PlayerCues } from '../../src/gameplay/npc/perception';
import { M12 } from '../../src/missions/data';
import { MissionRuntime } from '../../src/missions/runtime';
import type { MissionUi, MissionWorld } from '../../src/missions/runtime-api';
import type { ActorDef, MissionDef, PairOrder } from '../../src/missions/schema';
import { validateMission } from '../../src/missions/validate';
import { PAIR_STOP_SPEED, settlePhase } from '../../src/render/anim/pair';
import { sampleMission } from './fixtures/sample-mission';

const DT = 1 / 60;

const actor = (id: string, x: number, z: number, behavior = 'idle'): ActorDef => ({
  id,
  name: id,
  character: 'militia-1775',
  side: 'patriot',
  spawn: { position: { x, y: 0, z }, headingDeg: 0 },
  behavior,
});

function mission(pairs: Array<Record<string, unknown>> = []): MissionDef {
  const m = sampleMission();
  m.actors = [
    ...m.actors,
    actor('wounded', 3, 2, 'follow:player'),
    actor('helper', -5, 0),
    actor('body', 2, -3),
    actor('bearer', 6, 6),
  ];
  m.triggers = [
    ...m.triggers,
    ...pairs.map((a, i) => ({
      id: `tr-pair-${i}`,
      when: { kind: 'interact' as const, target: `pair-${i}` },
      do: [a as never],
    })),
  ];
  return m;
}

const errorsAt = (m: MissionDef): string[] =>
  validateMission(m).errors.map((e) => `${e.path}: ${e.message}`);

const cues = (over: Partial<PlayerCues> = {}): PlayerCues => ({
  x: 0,
  y: 0,
  z: 0,
  speed: 0,
  crouched: false,
  seat: null,
  active: true,
  heading: 0,
  ...over,
});

function run(w: NpcWorld, seconds: number, p: PlayerCues): void {
  for (let i = 0; i < Math.round(seconds / DT); i++) w.step(DT, p);
}

describe('pair actions: schema and validator', () => {
  it('accepts an assist with one helper and a carry with two bearers, the player among them', () => {
    const m = mission([
      { do: 'pair', kind: 'assist', actor: 'wounded', with: ['player'] },
      { do: 'pair', kind: 'assist', actor: 'wounded', with: ['helper'] },
      { do: 'pair', kind: 'carry', actor: 'body', with: ['player', 'bearer'] },
      { do: 'pair', kind: 'carry', actor: 'body', with: ['helper', 'bearer'] },
      { do: 'unpair', actor: 'body' },
      { do: 'unpair', actor: 'player' },
    ]);
    expect(errorsAt(m)).toEqual([]);
    expect(validateMission(m).warnings.filter((w) => /unpair/.test(w.message))).toEqual([]);
  });

  it('rejects unknown ids, the wrong count, a repeated member and an unknown kind', () => {
    const m = mission([
      { do: 'pair', kind: 'assist', actor: 'nobody', with: ['player'] },
      { do: 'pair', kind: 'assist', actor: 'wounded', with: ['player', 'helper'] },
      { do: 'pair', kind: 'carry', actor: 'body', with: ['player'] },
      { do: 'pair', kind: 'carry', actor: 'body', with: ['bearer', 'ghost'] },
      { do: 'pair', kind: 'carry', actor: 'body', with: ['bearer', 'bearer'] },
      { do: 'pair', kind: 'carry', actor: 'player', with: ['bearer', 'helper'] },
      { do: 'pair', kind: 'drag', actor: 'body', with: ['bearer'] },
      { do: 'pair', kind: 'assist', actor: 'wounded', with: ['g-patrol'] },
      { do: 'unpair', actor: 'ghost' },
    ]);
    const errs = errorsAt(m);
    const base = sampleMission().triggers.length;
    const at = (i: number): string[] => errs.filter((e) => e.startsWith(`triggers[${i + base}]`));
    expect(at(0).join()).toMatch(/unknown actor "nobody"/);
    expect(at(1).join()).toMatch(/assist takes one helper, got 2/);
    expect(at(2).join()).toMatch(/carry takes two bearers, got 1/);
    expect(at(3).join()).toMatch(/unknown actor "ghost"/);
    expect(at(4).join()).toMatch(/"bearer" is in the pair twice/);
    expect(at(5).join()).toMatch(/the player cannot be the actor/);
    expect(at(6).join()).toMatch(/unknown pair kind "drag"/);
    expect(at(7).join()).toMatch(/unknown actor "g-patrol"/); // a group is not an actor
    expect(at(8).join()).toMatch(/unknown actor "ghost"/);
  });

  it('rejects a pair across stages and warns on an unpair no pair names', () => {
    const m = mission([
      { do: 'pair', kind: 'assist', actor: 'wounded', with: ['helper'] },
      { do: 'unpair', actor: 'bearer' },
    ]);
    m.actors.find((a) => a.id === 'helper')!.stage = 'st-later';
    m.stages = [
      {
        id: 'st-later',
        map: { ...m.map, id: 'later' },
      },
    ] as never;
    m.triggers.push({
      id: 'tr-stage',
      when: { kind: 'interact', target: 'stage' },
      do: [{ do: 'enterStage', stage: 'st-later' }],
    });
    expect(errorsAt(m).join()).toMatch(/different stages/);
    const w = validateMission(m).warnings.map((x) => x.message);
    expect(w).toContain('unpair: no pair action names "bearer"');
  });
});

describe('pair actions: runtime', () => {
  const done = { then: (f?: () => void) => (f?.(), done) } as unknown as PromiseLike<void>;
  const ui: MissionUi = {
    setObjective() {},
    presentChoice: () => new Promise(() => {}),
    closeChoice() {},
    notifyCheckpoint() {},
    showCard: () => Promise.resolve(),
    showOutcome() {},
  };
  function world(log: string[], withPairs = true): MissionWorld {
    const w: MissionWorld = {
      spawnGroup() {},
      despawnGroup() {},
      setBehavior() {},
      setAlertness() {},
      showMarker() {},
      hideMarker() {},
      playDialogue: () => done,
      playCutscene: () => done,
      setChoiceFreeze() {},
      setEnvironment() {},
      loadStage: () => done,
      switchRole: () => done,
      playSound() {},
      casualty() {},
      setPlayerRounds() {},
      captureWorld: () => ({
        player: { position: { x: 0, y: 0, z: 0 }, health: 1, mounted: false },
        systems: {},
      }),
      restoreWorld() {},
    };
    if (withPairs) {
      w.pair = (o: PairOrder) => log.push(`pair ${o.kind} ${o.actor} ${o.with.join('+')}`);
      w.unpair = (id: string) => log.push(`unpair ${id}`);
    }
    return w;
  }

  it('sends pair and unpair to the world in order', () => {
    const log: string[] = [];
    const m = mission([
      { do: 'pair', kind: 'carry', actor: 'body', with: ['player', 'bearer'] },
      { do: 'unpair', actor: 'body' },
    ]);
    const rt = new MissionRuntime(m, { world: world(log), ui });
    rt.start({ skipIntro: true });
    rt.push({ type: 'interact', target: 'pair-0' });
    rt.tick(DT);
    rt.push({ type: 'interact', target: 'pair-1' });
    rt.tick(DT);
    expect(log).toEqual(['pair carry body player+bearer', 'unpair body']);
    expect(rt.recentLog().some((e) => e.text === 'pair carry body with player, bearer')).toBe(true);
  });

  it('a world without pairs logs a warning and goes on', () => {
    const m = mission([{ do: 'pair', kind: 'assist', actor: 'wounded', with: ['player'] }]);
    const rt = new MissionRuntime(m, { world: world([], false), ui });
    rt.start({ skipIntro: true });
    rt.push({ type: 'interact', target: 'pair-0' });
    rt.tick(DT);
    expect(rt.recentLog().some((e) => /this world has no pairs/.test(e.text))).toBe(true);
  });
});

describe('pairs in the NPC world', () => {
  it('anchors and offsets: the player leads, else the helper or the man at the shoulders', () => {
    const carry: NpcPair = { kind: 'carry', actor: 'b', with: ['x', 'player'] };
    expect(pairAnchor(carry)).toBe('player');
    // The player at the feet: the shoulders are 1.7 m behind, the body half-way.
    expect(pairOffset(carry, 'x')).toEqual({ right: 0, forward: -1.7 });
    expect(pairOffset(carry, 'b')).toEqual({ right: 0, forward: -0.85 });
    expect(pairOffset(carry, 'player')).toBeNull();
    const npcCarry: NpcPair = { kind: 'carry', actor: 'b', with: ['x', 'y'] };
    expect(pairAnchor(npcCarry)).toBe('x');
    expect(pairOffset(npcCarry, 'y')).toEqual({ right: 0, forward: 1.7 });
    const assist: NpcPair = { kind: 'assist', actor: 'w', with: ['h'] };
    expect(pairAnchor(assist)).toBe('h');
    expect(pairOffset(assist, 'w')).toEqual({ right: 0.45, forward: 0 });
    expect(pairOffset(assist, 'other')).toBeNull();
  });

  it('an explicit assist with an NPC helper wins over the S-20 rule', () => {
    const w = new NpcWorld(mission());
    const wounded = w.agent('wounded')!;
    w.casualty('wounded', 'wounded');
    run(w, 4, cues());
    expect(w.playerPair()).toMatchObject({ id: 'wounded', kind: 'assist', data: false });
    w.pair({ kind: 'assist', actor: 'wounded', with: ['helper'] });
    expect(w.pairOf(wounded)).toBeNull(); // the S-20 rule stands aside
    run(w, 6, cues());
    expect(w.playerPair()).toBeNull();
    const helper = w.agent('helper')!;
    // Beside the helper on his right (facing north: east).
    expect(wounded.st.x).toBeCloseTo(helper.st.x + 0.45, 5);
    expect(wounded.st.z).toBeCloseTo(helper.st.z, 5);
    expect(w.pairFormed(w.pairs[0]!)).toBe(true);
    // Unpaired, the S-20 rule takes him back to the player.
    w.unpair('wounded');
    run(w, 10, cues());
    expect(w.playerPair()).toMatchObject({ id: 'wounded', kind: 'assist', data: false });
  });

  it('an NPC-led pair moves no faster than its cap', () => {
    const w = new NpcWorld(mission());
    w.setBehavior('helper', 'follow:player');
    w.pair({ kind: 'assist', actor: 'wounded', with: ['helper'] });
    const helper = w.agent('helper')!;
    run(w, 1, cues({ x: 60 })); // far off: he would run to catch up
    const x0 = helper.st.x;
    run(w, 1, cues({ x: 60 }));
    expect(helper.st.x - x0).toBeLessThanOrEqual(PAIR_WITH_PLAYER.assist.cap + 1e-6);
    expect(helper.st.x - x0).toBeGreaterThan(PAIR_WITH_PLAYER.assist.cap * 0.9);
  });

  it('a carry with the player: the cap from the action on, the body lifted once formed, set down after', () => {
    const controller = {
      state: { feet: { x: 0, y: 0, z: 0 }, speed: 0, crouched: false },
      speedLimit: Number.POSITIVE_INFINITY,
    };
    const player = { controller, seat: null, heading: 0 } as unknown as NpcPlayer;
    const sys = new NpcSystem(mission(), { player });
    const w = sys.world;
    w.casualty('body', 'dead');
    w.pair({ kind: 'carry', actor: 'body', with: ['player', 'bearer'] });
    sys.step(DT);
    expect(controller.speedLimit).toBe(PAIR_WITH_PLAYER.carry.cap);
    expect(w.playerPair()).toMatchObject({ id: 'body', kind: 'carry', data: true, formed: false });
    for (let i = 0; i < 600; i++) sys.step(DT);
    expect(w.playerPair()?.formed).toBe(true);
    const bearer = w.agent('bearer')!;
    const body = w.agent('body')!;
    expect(bearer.st.x).toBeCloseTo(0, 5);
    expect(bearer.st.z).toBeCloseTo(-1.7, 5); // feet ahead (north)
    expect(body.st.z).toBeCloseTo(-0.85, 5);
    expect(body.st.y).toBeCloseTo(CARRIED_BODY_LIFT, 5);
    expect(body.st.dead).toBe(true);
    expect(sys.agentView(bearer)).toMatchObject({
      pair: 'carry',
      pairData: true,
      pairLocked: true,
    });
    expect(sys.pairViews()).toEqual([
      { kind: 'carry', actor: 'body', with: ['player', 'bearer'], anchor: 'player', formed: true },
    ]);
    // Saved and restored with the NPCs.
    const save = w.capture();
    expect(save.pairs).toEqual([{ kind: 'carry', actor: 'body', with: ['player', 'bearer'] }]);
    w.unpair('player');
    sys.step(DT);
    expect(controller.speedLimit).toBe(Number.POSITIVE_INFINITY);
    expect(body.st.y).toBeCloseTo(0, 5); // set down
    w.restore(save);
    sys.step(DT);
    expect(w.pairs).toHaveLength(1);
    expect(controller.speedLimit).toBe(PAIR_WITH_PLAYER.carry.cap);
    // An older save (before E-08c) restores with no pairs.
    const old = { ...save };
    delete old.pairs;
    w.restore(old);
    expect(w.pairs).toHaveLength(0);
  });

  it('a new pair that names a member ends the older one; a fallen bearer ends the carry', () => {
    const w = new NpcWorld(mission());
    w.pair({ kind: 'carry', actor: 'body', with: ['player', 'bearer'] });
    w.pair({ kind: 'assist', actor: 'wounded', with: ['bearer'] });
    expect(w.pairs.map((p) => p.kind)).toEqual(['assist']);
    w.pair({ kind: 'carry', actor: 'body', with: ['helper', 'bearer'] });
    expect(w.pairs.map((p) => p.actor)).toEqual(['body']);
    w.hitAgent(w.agent('bearer')!, 'test', true);
    w.step(DT, cues());
    expect(w.pairs).toHaveLength(0);
    // A down wounded man is helped up for an assist.
    const wounded = w.agent('wounded')!;
    w.hitAgent(wounded, 'test', false);
    expect(wounded.st.down).toBe(true);
    w.pair({ kind: 'assist', actor: 'wounded', with: ['player'] });
    expect(wounded.st.down).toBe(false);
    expect(wounded.st.wounded).toBe(true);
  });
});

describe('a stopped pair settles to the first frame (ADR 0020 D13)', () => {
  it('eases the short way to phase 0, no faster than the walk, and stays there', () => {
    let p = 0.3;
    let prev = p;
    for (let i = 0; i < 120; i++) {
      p = settlePhase(p, DT, 1.2);
      expect(prev - p).toBeLessThanOrEqual(DT / 1.2 + 1e-9);
      expect(p).toBeLessThanOrEqual(prev);
      prev = p;
    }
    expect(p).toBe(0);
    // Past half way it goes forward to the loop's end.
    let q = 0.8;
    q = settlePhase(q, DT, 1.2);
    expect(q).toBeGreaterThan(0.8);
    for (let i = 0; i < 120; i++) q = settlePhase(q, DT, 1.2);
    expect(q).toBe(0);
    expect(settlePhase(0, DT, 1.2)).toBe(0);
    expect(PAIR_STOP_SPEED).toBeGreaterThan(0);
  });
});

describe('M12: carrying Captain Davis is an explicit carry pair', () => {
  it('the lift pairs Davis with the player and an Acton man, and the rally sets him down', () => {
    const lift = M12.triggers.find((t) => t.id === 'tr-davis')!;
    expect(lift.do).toContainEqual({
      do: 'pair',
      kind: 'carry',
      actor: 'davis',
      with: ['player', 'acton-1'],
    });
    const o = M12.objectives.find((x) => x.id === 'o-davis')!;
    expect(o.kind).toBe('optional');
    expect(o.onComplete).toContainEqual({ do: 'unpair', actor: 'davis' });
    expect(validateMission(M12).errors).toEqual([]);
  });

  it('in the NPC world the Acton man takes the feet and Davis rides between', () => {
    const w = new NpcWorld(M12);
    w.casualty('davis', 'dead');
    const p = cues({ x: 82, z: 55, heading: Math.PI / 2 });
    w.pair({ kind: 'carry', actor: 'davis', with: ['player', 'acton-1'] });
    run(w, 90, p);
    expect(w.playerPair()).toMatchObject({ id: 'davis', kind: 'carry', formed: true });
    const acton = w.agent('acton-1')!;
    expect(acton.st.x).toBeCloseTo(82 + 1.7, 4); // facing east, the feet are east
    expect(acton.st.z).toBeCloseTo(55, 4);
    expect(w.agent('davis')!.st.x).toBeCloseTo(82 + 0.85, 4);
    w.unpair('davis');
    expect(w.playerPair()).toBeNull();
  });
});
