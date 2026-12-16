import { describe, expect, it } from 'vitest';
import { Group, Object3D } from 'three/webgpu';
import {
  BIND_RANGE,
  GunBattery,
  type GunPiece,
  type GunSite,
} from '../../src/gameplay/gun/gun-crew';
import { DrillProps, GunDrill } from '../../src/gameplay/gun/gun-drill';
import { GunKit, GunPieceView, findNodes, recoilPose } from '../../src/gameplay/gun/gun-view';
import {
  GUN_BEHAVIOR,
  RECOIL,
  STANDBY,
  STATIONS,
  STAGES,
  gunLean,
  isGunAction,
} from '../../src/gameplay/gun/gun-tuning';
import { MODE_OF } from '../../src/gameplay/npc/npc-tuning';
import { NpcWorld, type NpcEvent } from '../../src/gameplay/npc/npc-world';
import type { PlayerCues } from '../../src/gameplay/npc/perception';
import { BEHAVIORS_V1 } from '../../src/missions/registries';
import { M15 } from '../../src/missions/data/m15-crossing-the-ice';
import { M19 } from '../../src/missions/data/m19-the-hottest-day';
import { M12 } from '../../src/missions/data/m12-bridge-and-road';
import { M17 } from '../../src/missions/data/m17-bemis-heights';
import { M20 } from '../../src/missions/data/m20-camden';
import { M22 } from '../../src/missions/data/m22-cowpens';
import { BATTLE_ROAD_M4 } from '../../src/level/layouts/battle-road-m4';
import { BEMIS_HEIGHTS_M17 } from '../../src/level/layouts/bemis-heights-m17';
import { CAMDEN_M20 } from '../../src/level/layouts/camden-m20';
import { COWPENS_M22 } from '../../src/level/layouts/cowpens-m22';
import { DELAWARE_M1 } from '../../src/level/layouts/delaware';
import { MONMOUTH_M19 } from '../../src/level/layouts/monmouth-m19';
import type { LevelLayout } from '../../src/level/layout';
import type { MissionDef } from '../../src/missions/schema';
import { sampleMission } from './fixtures/sample-mission';

const DT = 1 / 60;

const site = (id: string, x: number, z: number): GunSite => ({ id, x, y: 0, z, rotY: 0 });

function run(drill: GunDrill, seconds: number, onFire?: (t: number) => void): void {
  for (let i = 1; i <= Math.round(seconds / DT); i++) if (drill.step(DT).fired) onFire?.(i * DT);
}

describe('the drill clock', () => {
  it('fires a ball round about every 25 s, inside the sourced two to three a minute', () => {
    const d = new GunDrill('standard');
    const shots: number[] = [];
    run(d, 100, (t) => shots.push(t));
    expect(d.roundSeconds).toBe(25);
    expect(shots).toHaveLength(4);
    for (let i = 1; i < shots.length; i++)
      expect((shots[i] as number) - (shots[i - 1] as number)).toBeCloseTo(25, 1);
  });

  it('skips the sponge for the German manner, and runs at a quarter rate under fire', () => {
    const d = new GunDrill('german');
    expect(d.stages).not.toContain('sponge');
    expect(d.roundSeconds).toBeLessThan(20);
    d.rate = 0.25;
    let shots = 0;
    run(d, d.roundSeconds * 2, () => shots++);
    expect(shots).toBeLessThanOrEqual(1);
  });

  it('rolls the piece back on the shot and runs it up again', () => {
    const d = new GunDrill('standard');
    d.jumpTo('fire');
    expect(d.recoil01).toBe(0);
    run(d, 0.3 + RECOIL.out + 0.05);
    expect(d.recoil01).toBeCloseTo(1, 2);
    expect(d.nod01).toBeGreaterThan(0);
    run(d, 5);
    expect(d.stage).toBe('sponge');
    expect(d.recoil01).toBe(0);
    expect(d.nod01).toBe(0);
  });

  it('puts a tool in the hands the stage asks for', () => {
    const d = new GunDrill('standard');
    const p = new DrillProps();
    d.jumpTo('sponge');
    run(d, 3);
    d.props(p);
    expect(p.staffDepth).toBeGreaterThan(1);
    expect(p.linstockOn).toBe(false);
    d.jumpTo('load');
    run(d, 0.5);
    expect(d.props(p).cartridgeOn).toBe(true);
    d.jumpTo('fire');
    run(d, 0.3);
    expect(d.props(p).linstockOn).toBe(true);
  });

  it('keeps every station clear of the wheels', () => {
    const wheel = (x: number, z: number): boolean =>
      Math.abs(x) > 0.72 && Math.abs(x) < 1.0 && Math.abs(z) < 0.7;
    const all = STAGES.flatMap((s) => Object.values(STATIONS[s])).concat(STANDBY);
    for (const s of all) expect(wheel(s.x, s.z), `${s.x},${s.z}`).toBe(false);
  });

  it('leans a man only for a gun action', () => {
    expect(isGunAction('gun-push')).toBe(true);
    expect(isGunAction('butt')).toBe(false);
    expect(gunLean('gun-push', 0)).toBeGreaterThan(0.2);
    expect(gunLean('ready', 0)).toBe(0);
  });
});

/** A crew of `count` standing 5 m behind the origin. */
function crewMission(count: number, side: 'patriot' | 'hessian' = 'patriot'): MissionDef {
  const m = sampleMission();
  m.actors = [];
  m.groups = [
    {
      id: 'g-guns',
      side,
      unit: 'A gun crew',
      character: 'continental-private',
      count,
      formation: 'crowd',
      spawn: { position: { x: 0, y: 0, z: 5 }, headingDeg: 0 },
      behavior: 'idle',
      npc: { troop: 'unarmed' },
    },
  ];
  return m;
}

const AWAY: PlayerCues = {
  x: 500,
  y: 0,
  z: 500,
  speed: 0,
  crouched: false,
  seat: null,
  active: true,
};

function serve(
  world: NpcWorld,
  battery: GunBattery,
  seconds: number,
  viewer = { x: 10, z: 10 },
): void {
  const events: NpcEvent[] = [];
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    events.push(...world.step(DT, AWAY));
    battery.step(DT, viewer.x, viewer.z);
  }
}

describe('gun crews', () => {
  it('is a behavior the data may name and the NPC step knows', () => {
    expect(BEHAVIORS_V1[GUN_BEHAVIOR]).toBe('none');
    expect(MODE_OF[GUN_BEHAVIOR]).toBe('idle');
  });

  it('takes the gun beside it, drills, fires, and lets go on another order', () => {
    const world = new NpcWorld(crewMission(6));
    let fired = 0;
    const battery = new GunBattery(world, [site('a', 0, 0)], {
      presetId: 'high',
      onFire: () => fired++,
    });
    const p = battery.pieces[0] as GunPiece;
    serve(world, battery, 1);
    expect(p.group).toBeNull();
    world.setBehavior('g-guns', GUN_BEHAVIOR);
    serve(world, battery, 12);
    expect(p.group).toBe('g-guns');
    expect(p.lod).toBe('full');
    expect(p.crewCount).toBe(3);
    expect(p.extras.filter(Boolean)).toHaveLength(3);
    // The first report comes soon after the order.
    expect(fired).toBeGreaterThanOrEqual(1);
    // The commander stands at the trail for the loading.
    p.drill.jumpTo('load');
    serve(world, battery, 4);
    const commander = p.men[0]!.st;
    const want = STATIONS.load.commander;
    expect(Math.hypot(commander.x - want.x, commander.z - want.z)).toBeLessThan(0.35);
    expect(p.men[1]!.st.drill).toBe('gun-ram');
    expect(isGunAction(p.men[1]!.st.drill)).toBe(true);
    world.setBehavior('g-guns', 'idle');
    serve(world, battery, 1);
    expect(p.group).toBeNull();
    expect(world.agents.some((a) => isGunAction(a.st.drill))).toBe(false);
  });

  it('takes up the rebuilt men at once after a checkpoint restore', () => {
    const world = new NpcWorld(crewMission(6));
    world.setBehavior('g-guns', GUN_BEHAVIOR);
    const battery = new GunBattery(world, [site('a', 0, 0)], { presetId: 'high' });
    const p = battery.pieces[0] as GunPiece;
    serve(world, battery, 6);
    const rounds = p.drill.rounds;
    const before = p.men[0];
    const save = world.capture();
    world.restore(save);
    expect(world.agents).not.toContain(before);
    battery.step(DT, 10, 10);
    expect(p.group).toBe('g-guns');
    expect(p.men.every((m) => m !== null && world.agents.includes(m))).toBe(true);
    expect(p.extras.every((m) => m === null || world.agents.includes(m))).toBe(true);
    // The clock is the gun's, not the men's: it runs on across the restore.
    expect(p.drill.rounds).toBeGreaterThanOrEqual(rounds);
  });

  it('shows three men on every preset, and serves a second gun with a second full crew', () => {
    const world = new NpcWorld(crewMission(6, 'hessian'));
    world.setBehavior('g-guns', GUN_BEHAVIOR);
    const sites = [site('a', -4, 0), site('b', 4, 0)];
    const battery = new GunBattery(world, sites, { presetId: 'high' });
    serve(world, battery, 2);
    expect(battery.pieces.map((p) => p.crewCount)).toEqual([3, 3]);
    expect(battery.pieces.map((p) => p.drill.variant)).toEqual(['german', 'german']);
    battery.release();
    const low = new GunBattery(world, [site('a', 0, 0)], { presetId: 'low' });
    serve(world, low, 2);
    expect(low.pieces[0]!.crewCount).toBe(3);
  });

  it('loads canister while an enemy stands close, and goes back to ball when he is gone', () => {
    const m = crewMission(3);
    m.groups.push({
      id: 'g-foe',
      side: 'british',
      unit: 'Foe',
      character: 'redcoat-line-infantry',
      count: 3,
      formation: 'crowd',
      spawn: { position: { x: 0, y: 0, z: -120 }, headingDeg: 0 },
      behavior: 'idle',
      npc: { troop: 'unarmed' },
    });
    const world = new NpcWorld(m);
    const battery = new GunBattery(world, [site('a', 0, 0)], { presetId: 'high' });
    world.setBehavior('g-guns', GUN_BEHAVIOR);
    serve(world, battery, 2);
    const p = battery.pieces[0] as GunPiece;
    // 120 m off: inside the canister range from the next round on.
    serve(world, battery, 30);
    expect(p.drill.variant).toBe('canister');
    expect(p.drill.stages).not.toContain('sponge');
    for (const a of world.agents) if (a.group === 'g-foe') a.st.x += 400;
    serve(world, battery, 30);
    expect(p.drill.variant).toBe('standard');
  });

  it('keeps firing far off but moves nobody', () => {
    const world = new NpcWorld(crewMission(3));
    world.setBehavior('g-guns', GUN_BEHAVIOR);
    const before = world.agents.map((a) => [a.st.x, a.st.z]);
    const battery = new GunBattery(world, [site('a', 0, 0)], { presetId: 'low' });
    serve(world, battery, 30, { x: 300, z: 0 });
    expect(battery.pieces[0]!.lod).toBe('audio');
    expect(battery.fires).toBeGreaterThanOrEqual(1);
    expect(world.agents.map((a) => [a.st.x, a.st.z])).toEqual(before);
  });

  it('stands an idle crew at a middle-distance gun', () => {
    const world = new NpcWorld(crewMission(3));
    world.setBehavior('g-guns', GUN_BEHAVIOR);
    const battery = new GunBattery(world, [site('a', 0, 0)], { presetId: 'high' });
    serve(world, battery, 12, { x: 60, z: 0 });
    const p = battery.pieces[0]!;
    expect(p.lod).toBe('timer');
    const want = STATIONS.prime.muzzle;
    expect(Math.hypot(p.men[1]!.st.x - want.x, p.men[1]!.st.z - want.z)).toBeLessThan(0.35);
    expect(world.agents.some((a) => isGunAction(a.st.drill))).toBe(false);
  });

  it('goes back to the gun it was driven from', () => {
    const world = new NpcWorld(crewMission(3));
    world.setBehavior('g-guns', GUN_BEHAVIOR);
    const battery = new GunBattery(world, [site('a', 0, 0)], { presetId: 'high' });
    serve(world, battery, 2);
    const p = battery.pieces[0]!;
    world.setBehavior('g-guns', 'idle');
    serve(world, battery, 1);
    expect(p.group).toBeNull();
    // Farther than a first claim reaches.
    for (const a of world.agents) a.st.x += BIND_RANGE + 6;
    world.setBehavior('g-guns', GUN_BEHAVIOR);
    serve(world, battery, 1);
    expect(p.group).toBe('g-guns');
  });
});

describe('the piece on screen', () => {
  const prop = (): Group => {
    const root = new Group();
    for (const lod of [0, 1]) {
      const level = new Object3D();
      level.name = `pr_gun_6pdr_LOD${lod}`;
      for (const part of ['barrel', 'wheel_negx', 'wheel_posx']) {
        const node = new Object3D();
        node.name = `pr_gun_6pdr_LOD${lod}_${part}`;
        const mesh = new Object3D();
        mesh.name = `${node.name}_mesh`;
        node.add(mesh);
        level.add(node);
      }
      root.add(level);
    }
    return root;
  };

  it("finds the art kit's pivot nodes on every level that has them", () => {
    const nodes = findNodes(prop());
    expect(nodes.barrels).toHaveLength(2);
    expect(nodes.wheels).toHaveLength(4);
  });

  it('rolls back toward the trail, wheels turning', () => {
    const pose = recoilPose(0, 0, 0, 1, 0, { x: 0, z: 0, yaw: 0, wheel: 0 });
    expect(pose.z).toBeCloseTo(RECOIL.back);
    expect(pose.wheel).toBeLessThan(0);
  });

  it('moves the placed prop on the shot and puts it back', () => {
    const world = new NpcWorld(crewMission(3));
    const battery = new GunBattery(world, [{ ...site('a', 0, 0), rotY: Math.PI }], {
      presetId: 'high',
    });
    const piece = battery.pieces[0]!;
    const root = prop();
    root.rotation.y = 0;
    const kit = new GunKit();
    const view = new GunPieceView(piece, root, kit);
    piece.lod = 'full';
    piece.drill.jumpTo('fire');
    for (let i = 0; i < 40; i++) piece.drill.step(DT);
    view.update();
    view.update();
    // The prop's muzzle is +Z, so it rolls toward -Z.
    expect(root.position.z).toBeLessThan(-0.5);
    expect(findNodes(root).wheels[0]!.rotation.x).toBeLessThan(-0.5);
    view.dispose();
    expect(root.position.z).toBe(0);
    kit.dispose();
  });
});

describe('the missions that drill', () => {
  /** Groups a mission's script puts to the guns. */
  const drilled = (m: MissionDef): string[] => [
    ...new Set([
      ...m.triggers
        .flatMap((t) => t.do)
        .flatMap((a) => (a.do === 'setBehavior' && a.behavior === GUN_BEHAVIOR ? [a.target] : [])),
      ...m.groups.filter((g) => g.behavior === GUN_BEHAVIOR).map((g) => g.id),
    ]),
  ];

  const check = (m: MissionDef, layout: LevelLayout, ids: string[]): void => {
    expect(drilled(m).sort()).toEqual(ids.sort());
    const guns = layout.landmarks.filter((l) => l.id === 'pr_gun_6pdr');
    expect(layout.packs).toContain('set-11-props');
    for (const id of ids) {
      const g = m.groups.find((q) => q.id === id)!;
      const near = guns.filter(
        (s) => Math.hypot(s.x - g.spawn.position.x, s.z - g.spawn.position.z) < BIND_RANGE - 2,
      );
      expect(near.length, id).toBeGreaterThan(0);
      // A full crew (three men) for every piece it serves, and no more than a few spare.
      expect(g.count, id).toBeGreaterThanOrEqual(3 * near.length);
      expect(g.count, id).toBeLessThanOrEqual(3 * near.length + 3);
    }
  };

  it("M19: the three crews on Perrine's ridge", () => {
    check(M19, MONMOUTH_M19, ['g-crew1', 'g-crew2', 'g-crew3']);
  });

  it("M17: the British guns in the wheat and the Breymann redoubt's two", () => {
    check(M17, BEMIS_HEIGHTS_M17, ['g-brit-guns', 'g-bru-guns']);
  });

  it("M20: Singleton's battery", () => {
    check(M20, CAMDEN_M20, ['g-guns']);
  });

  it('M22: the two grasshopper guns', () => {
    check(M22, COWPENS_M22, ['g-bguns']);
  });

  it("M12: Percy's two guns", () => {
    check(M12, BATTLE_ROAD_M4, ['g-percy-guns']);
  });

  it('M15: the American batteries and the Hessian guns at Trenton', () => {
    check(M15, DELAWARE_M1, ['g-us-guns', 'g-us-guns-west', 'g-us-guns-east', 'g-hess-gun-crew']);
  });
});
