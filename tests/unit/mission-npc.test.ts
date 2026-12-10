/**
 * E-11a: NPCs in missions. The `spotted` condition and event in the validator and runtime;
 * the mission host loading the NPC chunk only for missions with NPCs, feeding zone and spot
 * facts to the runtime, running script NPC calls, carrying the NPCs in checkpoints exactly;
 * and M10's street patrols, whose challenges need a sighting (ADR 0020).
 */
import { describe, expect, it } from 'vitest';
import { Engine } from '../../src/core/engine';
import { parseFlags } from '../../src/core/flags';
import { createTestHook } from '../../src/core/test-hook';
import { MissionHost, NPC_SYSTEM_KEY } from '../../src/gameplay/mission/mission-host';
import { missionUsesNpcs } from '../../src/gameplay/mission/npc-link';
import { benchNpcs, type NpcAgentView, type NpcStateView } from '../../src/gameplay/npc/npc-system';
import type { NpcSave } from '../../src/gameplay/npc/npc-world';
import type { PlayerCues } from '../../src/gameplay/npc/perception';
import { M10 } from '../../src/missions/data';
import { MissionRuntime } from '../../src/missions/runtime';
import type { CheckpointData } from '../../src/missions/runtime-api';
import { StubMissionBackend } from '../../src/gameplay/mission/stub-backend';
import type { MissionDef } from '../../src/missions/schema';
import { validateMission } from '../../src/missions/validate';
import { sampleMission } from './fixtures/sample-mission';

const errors = (m: MissionDef, reg = {}) =>
  validateMission(m, reg).errors.map((e) => `${e.path}: ${e.message}`);

/**
 * The sample mission at night with a British sentry guarding `z-yard` (facing north from the
 * origin) and a foot patrol group on a square loop. Being spotted by the sentry adds a
 * detection and sets `challenged` (a repeat trigger); the patrol in `z-yard` sets `patrol-in`.
 */
function npcMission(): MissionDef {
  const m = sampleMission();
  delete m.role.mount;
  m.environment.startHour = 22;
  m.map.zones.push({ id: 'z-yard', shape: 'circle', center: { x: 0, y: 0, z: -20 }, radius: 8 });
  m.map.zones.push({ id: 'z-square', shape: 'circle', center: { x: 105, y: 0, z: 5 }, radius: 9 });
  m.map.paths.push({
    id: 'p-square',
    points: [
      { x: 100, y: 0, z: 0 },
      { x: 110, y: 0, z: 0 },
      { x: 110, y: 0, z: 10 },
      { x: 100, y: 0, z: 10 },
    ],
    loop: true,
  });
  m.actors.push({
    id: 'sentry',
    name: 'A sentry',
    character: 'redcoat-sergeant',
    side: 'british',
    spawn: { position: { x: 0, y: 0, z: 0 }, headingDeg: 0 },
    behavior: 'guard:z-yard',
  });
  m.groups.push({
    id: 'g-file',
    side: 'british',
    unit: 'Foot patrol',
    character: 'redcoat-line-infantry',
    count: 3,
    formation: 'patrol',
    spawn: { position: { x: 100, y: 0, z: 0 }, headingDeg: 90 },
    behavior: 'patrol:p-square',
  });
  m.checkpoints.push({ id: 'cp-npc', label: 'NPCs' });
  m.triggers.push(
    {
      id: 'tr-spot',
      when: { kind: 'spotted', by: 'sentry' },
      repeat: true,
      do: [
        { do: 'addDetection' },
        { do: 'addFlag', flag: 'challenged', by: 1 },
        { do: 'playDialogue', dialogue: 'd-intro' },
      ],
    },
    {
      id: 'tr-patrol-in',
      when: { kind: 'inZone', zone: 'z-square', who: 'g-file' },
      do: [{ do: 'setFlag', flag: 'patrol-in', value: true }],
    },
    {
      id: 'tr-cp',
      when: { kind: 'interact', target: 'm-road' },
      do: [{ do: 'checkpoint', checkpoint: 'cp-npc' }],
    },
    {
      id: 'tr-move',
      when: { kind: 'interact', target: 'z-town' },
      do: [{ do: 'setBehavior', target: 'sentry', behavior: 'patrol:p-square' }],
    },
  );
  return m;
}

function setup() {
  const e = new Engine({ flags: parseFlags('?test=1', () => 'fixed'), scheduler: null });
  const hook = createTestHook(e);
  return { e, hook };
}
const npc = (e: Engine, op: string, ...args: unknown[]) => e.command('npc', op, ...args);
const player = (e: Engine, cues: Partial<PlayerCues> | null) => npc(e, 'set', 'player', cues);
const agent = (e: Engine, id: string) => npc(e, 'agent', id) as NpcAgentView;

describe('spotted in the schema and runtime', () => {
  it('validator: `by` must be an actor or group; NPC tuning ranges', () => {
    const m = npcMission();
    expect(errors(m)).toEqual([]);
    m.triggers.push({ id: 'tr-x', when: { kind: 'spotted', by: 'nobody' }, do: [] });
    m.actors[1]!.npc = { sight: 0, fovDeg: 200, pace: 'sprint' as never, pause: -1 };
    expect(errors(m)).toEqual([
      'triggers[5].when: unknown actor or group "nobody"',
      'actors[1].npc.sight: must be 1 to 200',
      'actors[1].npc.fovDeg: must be 5 to 180',
      'actors[1].npc.pause: must be 0 to 120',
      'actors[1].npc.pace: unknown pace "sprint"',
    ]);
  });

  it('runtime: spotted is live, by id or any, survives a checkpoint, and never counts by itself', () => {
    const m = npcMission();
    m.triggers = [
      {
        id: 'tr-any',
        when: { kind: 'spotted' },
        repeat: true,
        do: [{ do: 'addFlag', flag: 'any', by: 1 }],
      },
      {
        id: 'tr-cp',
        when: { kind: 'interact', target: 'm-road' },
        do: [{ do: 'checkpoint', checkpoint: 'cp-npc' }],
      },
    ];
    const stub = new StubMissionBackend(m);
    let cp: CheckpointData | null = null;
    const rt = new MissionRuntime(m, {
      world: stub.world,
      ui: stub.ui,
      onCheckpoint: (d) => (cp = structuredClone(d)),
    });
    rt.start({ skipIntro: true });
    rt.push({ type: 'spotted', by: 'g-file', on: true });
    rt.tick(1 / 60);
    expect(rt.state().flags.any).toBe(1);
    expect(rt.state().facts.spotted).toEqual(['g-file']);
    expect(rt.state().stats.detections).toBe(0);
    rt.push({ type: 'spotted', by: 'g-file', on: false });
    rt.tick(1 / 60);
    expect(rt.state().facts.spotted).toBeUndefined();
    rt.push({ type: 'spotted', by: 'sentry', on: true });
    rt.tick(1 / 60);
    expect(rt.state().flags.any).toBe(2);
    rt.push({ type: 'interact', target: 'm-road' });
    rt.tick(1 / 60);
    expect(cp).not.toBeNull();
    expect(cp!.runtime.facts.spotted).toEqual(['sentry']);
    rt.push({ type: 'spotted', by: 'sentry', on: false });
    rt.tick(1 / 60);
    rt.restore(cp!);
    expect(rt.state().facts.spotted).toEqual(['sentry']);
    expect(rt.recentLog().some((l) => l.text === 'spotted sentry on')).toBe(true);
  });
});

describe('the mission host and its NPCs', () => {
  it('loads the NPC chunk only for missions with NPCs', async () => {
    const { e } = setup();
    const bare = sampleMission();
    bare.actors = [];
    bare.groups = [];
    expect(missionUsesNpcs(bare)).toBe(false);
    const h1 = new MissionHost(e, bare, { skipIntro: true });
    expect(h1.npcReady).toBeNull();
    h1.dispose();
    const h2 = new MissionHost(e, npcMission(), { skipIntro: true });
    h2.start();
    expect(h2.npcReady).not.toBeNull();
    await h2.npcReady;
    expect(h2.npcLoaded).toBe(true);
    expect(e.hasCommand('npc')).toBe(true);
    h2.dispose();
    expect(e.hasCommand('npc')).toBe(false);
  });

  it('a walker in front of the sentry at night is spotted: a detection and the flag, from data', async () => {
    const { e, hook } = setup();
    const host = new MissionHost(e, npcMission(), { skipIntro: true });
    host.start();
    await host.npcReady;
    player(e, { x: 0, z: -9, speed: 1.8, crouched: false });
    hook.step(180);
    const s = host.runtime.state();
    expect(s.stats.detections).toBe(1);
    expect(s.flags.challenged).toBe(1);
    expect(s.facts.spotted).toEqual(['sentry']);
    expect(agent(e, 'sentry').alert).toBe('challenge');
    host.dispose();
  });

  it('crouched in the dark at the same place the player stays hidden', async () => {
    const { e, hook } = setup();
    const host = new MissionHost(e, npcMission(), { skipIntro: true });
    host.start();
    await host.npcReady;
    player(e, { x: 0, z: -9, speed: 0.8, crouched: true });
    hook.step(600);
    expect(host.runtime.state().stats.detections).toBe(0);
    expect(agent(e, 'sentry').meter).toBe(0);
    host.dispose();
  });

  it('feeds zone facts for the player and groups; script setBehavior reaches the NPC', async () => {
    const { e, hook } = setup();
    const host = new MissionHost(e, npcMission(), { skipIntro: true });
    host.start();
    await host.npcReady;
    player(e, { x: 100, z: -300, speed: 0 });
    hook.step(2);
    const s = host.runtime.state();
    expect(s.facts.zones['z-road']).toContain('player');
    expect(s.facts.zones['z-square']).toContain('g-file');
    expect(s.flags['patrol-in']).toBe(true);
    host.push({ type: 'interact', target: 'z-town' });
    hook.step(2);
    expect(agent(e, 'sentry').behavior).toBe('patrol:p-square');
    host.dispose();
  });

  it('checkpoints carry the NPCs and a restore brings them back exactly', async () => {
    const { e, hook } = setup();
    const checkpoints: CheckpointData[] = [];
    const host = new MissionHost(e, npcMission(), {
      skipIntro: true,
      onCheckpoint: (d) => checkpoints.push(structuredClone(d)),
    });
    host.start();
    await host.npcReady;
    player(e, { x: 103, z: -6, speed: 1.8 });
    hook.step(250);
    host.push({ type: 'interact', target: 'm-road' });
    hook.step(1);
    const cp = checkpoints.at(-1)!;
    expect(cp.checkpointId).toBe('cp-npc');
    const saved = cp.world.systems[NPC_SYSTEM_KEY] as NpcSave;
    expect(Object.keys(saved.agents)).toContain('g-file#2');
    // The capture is taken inside the runtime's tick, before the NPC step of that same
    // engine step; so 299 more steps here are 300 NPC steps from the capture, as below.
    hook.step(299);
    const ref = npc(e, 'capture') as NpcSave;
    const refRuntime = host.runtime.state();
    host.runtime.restore(cp);
    hook.step(300);
    expect(npc(e, 'capture')).toEqual(ref);
    expect(host.runtime.state().facts.zones).toEqual(refRuntime.facts.zones);
    expect(host.runtime.state().facts.spotted).toEqual(refRuntime.facts.spotted);
    host.dispose();
  });

  it('bench: the world alone costs a few microseconds per NPC', () => {
    // Fastest of three rounds: background load only slows a round down (E-12c).
    const rounds = [benchNpcs(40, 1), benchNpcs(40, 1), benchNpcs(40, 1)];
    expect(rounds[0]!.npcs).toBe(40);
    expect(Math.min(...rounds.map((r) => r.usPerNpc))).toBeLessThan(50);
  }, 120_000);
});

// ---------------------------------------------------------------------------
// M10
// ---------------------------------------------------------------------------

describe('M10 street patrols in the build (ADR 0020, MD-SLICE-10d)', () => {
  it('the street challenges need a sighting and the sergeant does not stand inside a private', async () => {
    const { e, hook } = setup();
    const host = new MissionHost(e, M10, { skipIntro: true });
    host.start();
    await host.npcReady;
    hook.step(2);
    const sgt = agent(e, 'sergeant');
    const lead = agent(e, 'g-patrol-1#0');
    expect(Math.hypot(sgt.pos[0] - lead.pos[0], sgt.pos[2] - lead.pos[2])).toBeGreaterThan(2.5);
    host.dispose();
  });

  it("a crouched player at the friend's corner shares the street but is not challenged", async () => {
    const { e, hook } = setup();
    const host = new MissionHost(e, M10, { skipIntro: true });
    host.start();
    await host.npcReady;
    hook.step(2);
    // The friend's corner, inside z-street-a, well out of the patrol's sight at night.
    player(e, { x: 280, z: 245, speed: 0, crouched: true });
    hook.step(600);
    const s = host.runtime.state();
    expect(s.facts.zones['z-street-a']).toEqual(expect.arrayContaining(['player', 'g-patrol-1']));
    expect(s.flags['ch-a']).toBeUndefined();
    expect(s.stats.detections).toBe(0);
    host.dispose();
  });

  it("a walker in the leader's path is challenged once, from data", async () => {
    const { e, hook } = setup();
    const host = new MissionHost(e, M10, { skipIntro: true });
    host.start();
    await host.npcReady;
    hook.step(2);
    // Stand up and walk into the leader's path, 6 m ahead of it.
    const lead = agent(e, 'g-patrol-1#0');
    const h = (lead.headingDeg * Math.PI) / 180;
    player(e, {
      x: lead.pos[0] + Math.sin(h) * 6,
      z: lead.pos[2] - Math.cos(h) * 6,
      speed: 1.8,
      crouched: false,
    });
    hook.step(240);
    const s = host.runtime.state();
    expect(s.facts.spotted).toEqual(expect.arrayContaining(['g-patrol-1']));
    expect(s.flags['ch-a']).toBe(true);
    expect(s.stats.detections).toBe(1);
    const st = npc(e, 'state') as NpcStateView;
    expect(st.spotted).toContain('g-patrol-1');
    host.dispose();
  });
});
