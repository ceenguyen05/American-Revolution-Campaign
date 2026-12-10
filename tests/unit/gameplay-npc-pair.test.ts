/**
 * E-08b: NPC followers paired with the player (ADR 0012 S-20 assisted walk, S-33 carry):
 * the slot beside or ahead of the player, the lock, and the player's pace cap.
 */
import { describe, expect, it } from 'vitest';
import type { MissionDef } from '../../src/missions/schema';
import { NpcSystem, type NpcPlayer } from '../../src/gameplay/npc/npc-system';
import { PAIR_WITH_PLAYER } from '../../src/gameplay/npc/npc-tuning';
import { NpcWorld } from '../../src/gameplay/npc/npc-world';
import type { PlayerCues } from '../../src/gameplay/npc/perception';
import { sampleMission } from './fixtures/sample-mission';

const DT = 1 / 60;

function mission(): MissionDef {
  const m = sampleMission();
  m.actors = [
    {
      id: 'neighbour',
      name: 'A neighbour',
      character: 'militia-1775',
      side: 'patriot',
      spawn: { position: { x: 3, y: 0, z: 2 }, headingDeg: 0 },
      behavior: 'follow:player',
    },
  ];
  m.groups = [];
  return m;
}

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

describe('NPC pairs with the player', () => {
  it('a wounded follower walks to the helper slot and locks beside the player', () => {
    const w = new NpcWorld(mission());
    const a = w.agent('neighbour')!;
    run(w, 2, cues());
    expect(w.pairOf(a)).toBeNull(); // unhurt: an ordinary follower keeps his gap
    expect(Math.hypot(a.st.x, a.st.z)).toBeGreaterThan(2);
    w.casualty('neighbour', 'wounded');
    expect(w.pairOf(a)).toBe('assist');
    run(w, 6, cues());
    expect(w.playerPair()).toMatchObject({ id: 'neighbour', kind: 'assist', data: false });
    // Facing north, the wounded man is on the player's right (east).
    expect(a.st.x).toBeCloseTo(PAIR_WITH_PLAYER.assist.right, 6);
    expect(a.st.z).toBeCloseTo(0, 6);
    // The pair turns with the player: facing east, he is to the south.
    const east = cues({ heading: Math.PI / 2, x: 0.2 });
    run(w, 1, east); // foot turn rate 3 rad/s
    expect(a.st.x).toBeCloseTo(0.2, 6);
    expect(a.st.z).toBeCloseTo(0.45, 6);
    expect(a.st.heading).toBeCloseTo(Math.PI / 2, 2);
    // A teleport breaks the lock; he walks back and locks again.
    run(w, 1 / 60, cues({ x: 20 }));
    expect(w.playerPair()).toBeNull();
    run(w, 30, cues({ x: 20 }));
    expect(w.playerPair()?.kind).toBe('assist');
  });

  it('the command sets the carry (ahead of the player) or turns pairing off', () => {
    const w = new NpcWorld(mission());
    const a = w.agent('neighbour')!;
    w.pairOverrides.set('neighbour', 'carry');
    run(w, 6, cues());
    expect(w.playerPair()).toMatchObject({ id: 'neighbour', kind: 'carry', data: false });
    expect(a.st.x).toBeCloseTo(0, 6);
    expect(a.st.z).toBeCloseTo(-PAIR_WITH_PLAYER.carry.forward, 6);
    w.pairOverrides.set('neighbour', null);
    w.casualty('neighbour', 'wounded');
    run(w, 1, cues());
    expect(w.pairOf(a)).toBeNull();
    expect(w.playerPair()).toBeNull();
    // A man who is down, dead or told to do something else is never paired.
    w.pairOverrides.delete('neighbour');
    expect(w.pairOf(a)).toBe('assist');
    w.setBehavior('neighbour', 'guard:z-road');
    expect(w.pairOf(a)).toBeNull();
  });

  it('the NPC system caps the player pace while a pair is locked, and lifts it after', () => {
    const controller = {
      state: { feet: { x: 0, y: 0, z: 0 }, speed: 0, crouched: false },
      speedLimit: Number.POSITIVE_INFINITY,
    };
    const player = { controller, seat: null, heading: 0 } as unknown as NpcPlayer;
    const sys = new NpcSystem(mission(), { player });
    sys.world.casualty('neighbour', 'wounded');
    for (let i = 0; i < 360; i++) sys.step(DT);
    expect(controller.speedLimit).toBe(PAIR_WITH_PLAYER.assist.cap);
    expect(sys.agentView(sys.world.agent('neighbour')!).pair).toBe('assist');
    sys.world.setBehavior('neighbour', 'guard:z-road');
    sys.step(DT);
    expect(controller.speedLimit).toBe(Number.POSITIVE_INFINITY);
  });
});
