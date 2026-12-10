/**
 * E-34: boat polish and NPC boats. Crew at thwart height and leaning with the stroke, the beach
 * fit of route ends (pure, then on the real M14 and M15 ground), rower benches, and the moving
 * NPC boats (kinematics, flags, draws).
 */
import {
  Group,
  InstancedMesh,
  Matrix4,
  Mesh,
  PerspectiveCamera,
  Scene,
  Vector3,
} from 'three/webgpu';
import { beforeAll, describe, expect, it } from 'vitest';
import { createTestHook } from '../../src/core/test-hook';
import { HorseSystem, type HorseSave } from '../../src/gameplay/horse/horse-system';
import {
  SabreViewModel,
  sabreGeometry,
  sabrePose,
  type SabrePose,
} from '../../src/gameplay/horse/sabre-view';
import { Player } from '../../src/gameplay/player/player';
import { CollisionGroups } from '../../src/physics/groups';
import { loadRapier, type Rapier } from '../../src/physics/rapier';
import { PhysicsWorld } from '../../src/physics/world';
import { Engine } from '../../src/core/engine';
import { parseFlags } from '../../src/core/flags';
import {
  CREW_SWAY,
  crewSeats,
  crewSway,
  passengerSeats,
  seatWorld,
} from '../../src/gameplay/boat/aboard';
import { BOAT_PROFILES } from '../../src/gameplay/boat/boat-profiles';
import { fitRouteToShore, shoreStep, waterReach } from '../../src/gameplay/boat/boat-shore';
import { BoatVisual } from '../../src/gameplay/boat/boat-view';
import {
  CrewFigures,
  MAX_NPC_BOATS,
  NpcBoatSim,
  NpcBoats,
  attachNpcBoats,
  gearForSpeed,
  type NpcBoatDef,
} from '../../src/gameplay/boat/npc-boats';
import { routeWaterY } from '../../src/gameplay/boat/mission-boat';
import { DELAWARE_M2 } from '../../src/level/layouts/delaware';
import { NEW_YORK_M1 } from '../../src/level/layouts/new-york-m1';
import { levelHeightmap } from '../../src/level/terrain';
import { M14 } from '../../src/missions/data/m14-night-crossing';
import { M15 } from '../../src/missions/data/m15-crossing-the-ice';

const troop = BOAT_PROFILES['troop-boat-m14']!;
const durham = BOAT_PROFILES['durham-m15']!;
const skiff = BOAT_PROFILES['skiff-m10']!;
const DT = 1 / 60;

/** A beach: water west of x = 0, land east of it (ground rises 0.2 m a metre from -3). */
const beach = (x: number): number => (x < 0 ? -3 : Math.min(2, -3 + x * 0.5));
const ground = (x: number): number => beach(x);

describe('crew at thwart height and leaning with the stroke', () => {
  it('rowers sit on the thwart tops, passengers on the floor', () => {
    for (const p of [skiff, troop, durham]) {
      for (const s of crewSeats(p)) expect(s.y).toBe(p.thwartY);
      for (const s of passengerSeats(p)) expect(s.y).toBeLessThan(0);
    }
    expect(durham.thwartY).toBeCloseTo(0.32, 5);
    expect(durham.seat.y).toBeCloseTo(durham.thwartY, 5);
    // The player's seat is on the thwart too (M14 was 0.12 m above it).
    expect(troop.seat.y).toBeCloseTo(troop.thwartY, 5);
  });

  it('a boat with no player seats a man at every oar', () => {
    expect(crewSeats(durham, true)).toHaveLength(6);
    expect(crewSeats(durham)).toHaveLength(5);
    expect(crewSeats(troop, true)).toHaveLength(8);
  });

  it('the sway reaches aft at the catch and leans back at the finish, and is still at rest', () => {
    expect(crewSway(0, true)).toBeCloseTo(-CREW_SWAY, 6);
    expect(crewSway(0.5, true)).toBeCloseTo(CREW_SWAY, 6);
    expect(crewSway(0.25, true)).toBeCloseTo(0, 6);
    expect(crewSway(0.7, false)).toBe(0);
    const out = { x: 0, y: 0, z: 0, heading: 0, rowing: false };
    const seat = crewSeats(durham, true)[0]!;
    const pose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 };
    seatWorld(pose, seat, out, 0);
    const base = out.z;
    seatWorld(pose, seat, out, 0.2);
    // Yaw 0 faces -z: a lean toward the bow (+dz) moves the man toward -z.
    expect(out.z).toBeCloseTo(base - 0.2, 6);
  });
});

describe('route ends meet the shore', () => {
  const water = 0.5;
  const g = (x: number, z: number): number => ground(x) + z * 0;

  it('finds the water edge ahead of a floating point and behind a stranded one', () => {
    expect(waterReach(-10, 0, 1, 0, g, water)).toBeGreaterThan(9);
    expect(waterReach(-10, 0, 1, 0, g, water)).toBeLessThan(18);
    expect(waterReach(10, 0, 1, 0, g, water)).toBeLessThan(0);
    expect(waterReach(-10, 0, -1, 0, g, water)).toBeNull();
  });

  it('extends a short end until the bow touches the beach, never trims it', () => {
    const route = [
      { x: -60, z: 0 },
      { x: -30, z: 0 },
    ];
    const fit = fitRouteToShore(route, durham, g, water);
    expect(fit.endSlide).toBeGreaterThan(1);
    const end = fit.points[fit.points.length - 1]!;
    const bowX = end.x + durham.length / 2;
    // The bow tip is within a metre of the edge of the water, and not beyond it.
    const edge = -30 + waterReach(-30, 0, 1, 0, g, water)!;
    expect(bowX).toBeGreaterThan(edge - 0.1);
    expect(bowX).toBeLessThan(edge + 0.6);
    // An end that already ends up the bank stays where it was written.
    const long = fitRouteToShore(
      [
        { x: -60, z: 0 },
        { x: 4, z: 0 },
      ],
      durham,
      g,
      water,
    );
    expect(long.endSlide).toBe(0);
    expect(long.points[1]).toEqual({ x: 4, z: 0 });
    // The NPC boats may trim.
    expect(
      fitRouteToShore(
        [
          { x: -60, z: 0 },
          { x: 4, z: 0 },
        ],
        durham,
        g,
        water,
        true,
      ).endSlide,
    ).toBeLessThan(-1);
  });

  it('slides the start so the stern rests on the beach', () => {
    const route = [
      { x: 20, z: 0 },
      { x: -40, z: 0 },
    ];
    // Heading west from the east bank: stern east. The start is 20 m up the land.
    const fit = fitRouteToShore(route, troop, g, water);
    expect(fit.startSlide).toBeLessThan(-1);
    const start = fit.points[0]!;
    expect(start.x).toBeLessThan(20);
    expect(start.x - troop.length / 2).toBeLessThan(waterReach(-10, 0, 1, 0, g, water)! - 10 + 1.5);
  });

  it('leaves a route alone when no shore is near, and steps ashore past a beached bow', () => {
    const open = [
      { x: -300, z: 0 },
      { x: -200, z: 0 },
    ];
    const fit = fitRouteToShore(open, durham, g, water);
    expect(fit.endSlide).toBe(0);
    expect(shoreStep(skiff)).toBe(1.5);
    expect(shoreStep(durham)).toBeCloseTo(durham.length / 2 + 1.2, 6);
    expect(durham.beachEnds && troop.beachEnds && !skiff.beachEnds).toBe(true);
  });

  it('on the real M15 and M14 ground: stern at the start bank, nothing ends up out of the water', () => {
    for (const [layout, size, mission, id, profile] of [
      [NEW_YORK_M1, [1000, 600], M14, 'p-crossing', troop],
      [DELAWARE_M2, [700, 500], M15, 'p-cross', durham],
    ] as const) {
      const map = levelHeightmap(layout, size as unknown as [number, number]);
      const gr = (x: number, z: number): number => map.sampleSurface(x, z);
      const path = [mission.map, ...(mission.stages ?? []).map((s) => s.map)]
        .flatMap((m) => m.paths)
        .find((p) => p.id === id)!;
      const pts = path.points.map((p) => ({ x: p.x, z: p.z }));
      const fit = fitRouteToShore(pts, profile, gr, layout.water!.level);
      const a = fit.points[0]!;
      const b = fit.points[1]!;
      const l = Math.hypot(b.x - a.x, b.z - a.z);
      // The stern tip (half a hull behind the start) is within a metre of the beach.
      const sx = a.x - ((b.x - a.x) / l) * (profile.length / 2);
      const sz = a.z - ((b.z - a.z) / l) * (profile.length / 2);
      const stern = gr(sx, sz);
      expect(stern).toBeGreaterThan(layout.water!.level - 0.25 - 0.6);
      expect(stern).toBeLessThan(layout.water!.level + 1.2);
      // Every point of the route that is left floats.
      for (const p of fit.points.slice(1, -1))
        expect(gr(p.x, p.z)).toBeLessThan(layout.water!.level);
      // The end only ever grows, so the arrival zones written around it still hold.
      expect(fit.endSlide).toBeGreaterThanOrEqual(0);
    }
  });

  it('the real water level of the levels is 0.5, the number boats float at', () => {
    expect(NEW_YORK_M1.water!.level).toBe(0.5);
    expect(DELAWARE_M2.water!.level).toBe(0.5);
    // The old stand-in rode 0.2 to 0.4 m above it.
    const map = levelHeightmap(DELAWARE_M2, [700, 500]);
    const p = M15.map.paths.find((q) => q.id === 'p-cross')!;
    expect(routeWaterY(p, (x, z) => map.sampleSurface(x, z))).toBeGreaterThan(0.6);
  });
});

describe('rower benches', () => {
  it('a kit hull gets one instanced bench draw where its thwarts miss a seat', () => {
    const v = new BoatVisual(durham);
    const hull = new Group();
    const pivots = [new Vector3(1, 0.66, -1.86), new Vector3(-1, 0.66, -1.86)];
    // The Durham kit's thwarts are 1.825 m apart: only the seat at z -1.8 is under one.
    v.useKit({ hull, makeOar: () => new Group(), pivots, thwartsZ: [-1.825, 0, 1.825] });
    const benches = v.root.children.find((c) => c.name === 'boat-benches') as InstancedMesh;
    expect(benches).toBeDefined();
    // Five crew seats plus the player's, minus the pair at -1.8.
    expect(benches.count).toBe(4);
    const draws = (o: Group): number => {
      let n = 0;
      o.traverse((c) => {
        if ((c as Mesh).isMesh && c.visible) n++;
      });
      return n;
    };
    expect(draws(v.root)).toBeGreaterThan(0);
    v.dispose();
  });

  it('instanced oars take the kit pivots', () => {
    const v = new BoatVisual(durham);
    const pivots = [new Vector3(1.17, 0.66, -1.86), new Vector3(-1.17, 0.66, -1.86)];
    v.useKit(
      { hull: new Group(), makeOar: () => new Group(), pivots, thwartsZ: [] },
      {
        oars: 'instanced',
        everySeat: true,
      },
    );
    const oars = v.root.children.find((c) => c.name === 'boat-oars') as InstancedMesh;
    expect(oars.visible).toBe(true);
    expect(oars.count).toBe(2);
    v.update({ x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 }, null);
    const m = new Matrix4();
    oars.getMatrixAt(0, m);
    expect(m.elements[12]).toBeCloseTo(1.17, 5);
    expect(m.elements[14]).toBeCloseTo(-1.86, 5);
    v.dispose();
  });
});

describe('NPC boats', () => {
  const route = [
    { x: -100, z: 0 },
    { x: 0, z: 0 },
    { x: 100, z: 0 },
  ];
  const def: NpcBoatDef = {
    id: 'b1',
    profile: 'durham-m15',
    route,
    crew: 6,
    passengers: 10,
    side: 'british',
  };

  it('gear follows the speed', () => {
    expect(gearForSpeed(durham, 0)).toBe('rest');
    expect(gearForSpeed(durham, durham.slow)).toBe('slow');
    expect(gearForSpeed(durham, durham.steady)).toBe('steady');
    expect(gearForSpeed(durham, durham.hard)).toBe('hard');
  });

  it('accelerates to its pace, rows with the stroke, and stops at the end of the route', () => {
    const sim = new NpcBoatSim(def, durham, 0.5, 16);
    sim.step(DT);
    expect(sim.speed).toBe(0);
    expect(sim.oars.effective).toBe('rest');
    sim.go();
    for (let i = 0; i < 60 * 10; i++) sim.step(DT);
    expect(sim.speed).toBeCloseTo(durham.steady, 1);
    expect(sim.oars.effective).toBe('steady');
    expect(sim.stroke).toBeGreaterThan(1);
    // Loaded, it rides lower than the waterline of an empty hull.
    expect(sim.pose.y).toBeLessThan(0.5);
    let guard = 0;
    while (!sim.arrived && guard++ < 60 * 400) sim.step(DT);
    expect(sim.arrived).toBe(true);
    expect(sim.s).toBeCloseTo(sim.spline.length, 3);
    expect(sim.speed).toBe(0);
    expect(sim.oars.effective).toBe('rest');
    expect(sim.pose.x).toBeCloseTo(100, 0);
  });

  it('turns with the route and keeps its lateral offset', () => {
    const sim = new NpcBoatSim({ ...def, offset: 20, at: 0.5 }, durham, 0.5, 0);
    // Heading east: right of travel is +z.
    expect(sim.pose.z).toBeCloseTo(20, 3);
    expect(sim.pose.x).toBeCloseTo(0, 0);
    expect(sim.pose.yaw).toBeCloseTo(Math.PI / 2, 2);
  });

  it('the crew is one instanced draw: rowers lean, passengers sit still', () => {
    const crew = new CrewFigures(durham, def);
    expect(crew.count).toBe(16);
    expect(crew.mesh.count).toBe(16);
    const read = (i: number): number[] => {
      const m = new Matrix4();
      crew.mesh.getMatrixAt(i, m);
      return Array.from(m.elements);
    };
    crew.pose(0, true, true);
    const a = read(0);
    const b0 = read(15);
    crew.pose(0.5, true);
    const a2 = read(0);
    expect(Math.abs(a2[14]! - a[14]!)).toBeCloseTo(2 * CREW_SWAY, 4);
    expect(read(15)).toEqual(b0);
    // A rower's seat y is the thwart top.
    expect(a[13]).toBeCloseTo(durham.thwartY, 5);
    crew.dispose();
  });

  function make(
    defs: NpcBoatDef[],
    flags: Record<string, unknown> = {},
    preset: 'low' | 'high' = 'low',
  ): { engine: Engine; boats: NpcBoats; parent: Group; stop: () => void } {
    const engine = new Engine({ flags: parseFlags('?test=1', () => 'fixed'), scheduler: null });
    const parent = new Group();
    const h = attachNpcBoats(engine, {
      parent,
      defs,
      waterY: 0.5,
      preset,
      viewer: () => ({ x: 0, z: 0 }),
      flags: () => flags,
    });
    return { engine, boats: h.boats, parent, stop: h.dispose };
  }

  it('a boat waits for its flag, sets off after its delay, and goes when its remove flag is set', () => {
    const flags: Record<string, unknown> = {};
    const { boats, stop } = make(
      [
        { ...def, id: 'wait', goFlag: 'go', delay: 2, removeFlag: 'gone' },
        { ...def, id: 'free', delay: 1 },
      ],
      flags,
    );
    const state = (id: string): string => boats.view().find((b) => b.id === id)!.state;
    for (let i = 0; i < 60 * 2; i++) boats.step(DT);
    expect(state('free')).toBe('moving');
    expect(state('wait')).toBe('waiting');
    flags.go = true;
    for (let i = 0; i < 60 * 1; i++) boats.step(DT);
    expect(state('wait')).toBe('waiting');
    for (let i = 0; i < 60 * 2; i++) boats.step(DT);
    expect(state('wait')).toBe('moving');
    flags.gone = true;
    for (let i = 0; i < 60; i++) boats.step(DT);
    expect(state('wait')).toBe('removed');
    expect(boats.remove('nobody')).toBe(false);
    stop();
  });

  it('draws: Low is hull + oars + crew (3 per boat), capped at four boats, far boats hidden', () => {
    const defs = Array.from({ length: 6 }, (_, i) => ({ ...def, id: `n${i}` }));
    const { boats, parent, stop } = make(defs);
    expect(boats.view()).toHaveLength(MAX_NPC_BOATS.low);
    const draws = (): number => {
      let n = 0;
      parent.traverseVisible((o) => {
        const m = o as Mesh;
        if (m.isMesh && m !== undefined) n++;
      });
      return n;
    };
    // Lantern halves are hidden; hull, oars and crew are what draws.
    expect(draws()).toBe(3 * 4);
    expect(boats.view().every((b) => b.hull === 'procedural')).toBe(true);
    stop();
    expect(parent.children).toHaveLength(0);
  });

  it('a far boat is not drawn', () => {
    const far: NpcBoatDef = {
      ...def,
      id: 'far',
      route: [
        { x: 5000, z: 0 },
        { x: 5100, z: 0 },
      ],
    };
    const { boats, stop } = make([far]);
    boats.step(DT);
    boats.frame(1);
    expect(boats.view()[0]!.drawn).toBe(false);
    stop();
  });

  it('the layouts of M14 and M15 list boats that exist, on routes that touch the river', () => {
    for (const layout of [DELAWARE_M2, NEW_YORK_M1]) {
      const defs = layout.npcBoats!;
      expect(defs.length).toBeGreaterThanOrEqual(3);
      expect(defs.length).toBeLessThanOrEqual(MAX_NPC_BOATS.ultra);
      expect(new Set(defs.map((d) => d.id)).size).toBe(defs.length);
      for (const d of defs) {
        expect(BOAT_PROFILES[d.profile]).toBeDefined();
        expect(d.route.length).toBeGreaterThanOrEqual(2);
        expect(d.goFlag).toBeDefined();
      }
    }
    // The flags are ones the missions set.
    const m15 = JSON.stringify(M15);
    for (const d of DELAWARE_M2.npcBoats!) expect(m15).toContain(`"${d.goFlag}"`);
    const m14 = JSON.stringify(M14);
    for (const d of NEW_YORK_M1.npcBoats!) {
      expect(m14).toContain(`"${d.goFlag}"`);
      expect(m14).toContain(`"${d.removeFlag}"`);
    }
  });
});

// --- the first-person sabre -------------------------------------------------------------------------

describe('the first-person sabre', () => {
  const strikeAt = 0.28 / 0.78;
  const pose = (p: number): SabrePose =>
    sabrePose(p, strikeAt, { x: 0, y: 0, z: 0, pitch: 0, yaw: 0, roll: 0 });

  it('rests low at the right, rises on the wind-up, cuts across to the left, and comes back', () => {
    const rest = pose(0);
    const raised = pose(strikeAt * 0.7);
    const cut = pose(strikeAt);
    const end = pose(1);
    expect(rest.x).toBeGreaterThan(0.2);
    // Wind-up: the hand rises and the point goes back to the right.
    expect(raised.y).toBeGreaterThan(rest.y + 0.2);
    expect(raised.yaw).toBeLessThan(rest.yaw - 0.5);
    // The cut: the point is swung well to the left of where it started and lower than at the top.
    expect(cut.yaw).toBeGreaterThan(raised.yaw + 1.2);
    expect(cut.pitch).toBeLessThan(raised.pitch - 0.8);
    // Recovered: back where it rests.
    expect(end.x).toBeCloseTo(rest.x, 6);
    expect(end.yaw).toBeCloseTo(rest.yaw, 6);
    // Continuous: no jump from one frame to the next across the whole swing.
    let prev = pose(0);
    for (let i = 1; i <= 200; i++) {
      const p = pose(i / 200);
      expect(Math.abs(p.yaw - prev.yaw)).toBeLessThan(0.2);
      expect(Math.abs(p.y - prev.y)).toBeLessThan(0.05);
      prev = { ...p };
    }
  });

  it('is one draw of a few hundred triangles, hidden afoot, shown in the saddle', () => {
    const g = sabreGeometry();
    const tris = (g.index ? g.index.count : g.getAttribute('position').count) / 3;
    expect(tris).toBeLessThan(400);
    const cam = new PerspectiveCamera();
    const scene = new Scene();
    const view = new SabreViewModel(cam, scene);
    expect(cam.parent).toBe(scene);
    view.update(false, 0, strikeAt, 1 / 60, 0);
    expect(view.visible).toBe(false);
    view.update(true, 0, strikeAt, 1 / 60, 6);
    expect(view.visible).toBe(true);
    const meshes: Mesh[] = [];
    view.root.traverse((o) => {
      if ((o as Mesh).isMesh) meshes.push(o as Mesh);
    });
    expect(meshes).toHaveLength(1);
    // Mid-cut the grip is across the view, left of centre.
    view.update(true, strikeAt, strikeAt, 1 / 60, 6);
    expect(meshes[0]!.rotation.y).toBeGreaterThan(0.8);
    view.dispose();
    expect(cam.children).toHaveLength(0);
  });
});

describe('the sabre swing in a horse save', () => {
  let rapier: Rapier;
  beforeAll(async () => {
    rapier = await loadRapier();
  });

  function setup() {
    const e = new Engine({ flags: parseFlags('?test=1', () => 'fixed'), scheduler: null });
    const p = new PhysicsWorld(rapier);
    p.addBox({ x: 0, y: -0.5, z: 0, hx: 300, hy: 0.5, hz: 300, groups: CollisionGroups.terrain });
    p.attach(e);
    const player = new Player(e, p, { spawn: { x: 0, y: 0.05, z: 0 }, groundAt: () => 0 });
    player.attach();
    const horse = new HorseSystem(e, { player, groundAt: () => 0 });
    horse.attach();
    return { e, horse, hook: createTestHook(e) };
  }

  it('a swing in progress and the counts come back; an idle saddle saves nothing extra', () => {
    const a = setup();
    a.hook.step(10);
    a.horse.place({ x: 0, z: 0, seatPlayer: true });
    a.hook.step(5);
    expect(a.horse.capture()!.sabre).toBeUndefined();
    a.hook.input([{ steps: 2, hold: ['melee'] }]);
    a.hook.step(4);
    expect(a.horse.sabre.view().phase).toBe('windup');
    const save: HorseSave = JSON.parse(JSON.stringify(a.horse.capture()));
    expect(save.sabre?.phase).toBe('windup');

    const b = setup();
    b.hook.step(10);
    b.horse.restore(save);
    b.hook.step(1);
    expect(b.horse.mounted).toBe(true);
    // Restored mid-wind-up: it carries on and cuts, where a fresh saddle is idle.
    expect(['windup', 'recover']).toContain(b.horse.sabre.view().phase);
    b.hook.step(60);
    expect(b.horse.sabre.view().swings).toBe(1);
    // A checkpoint with no swing in it leaves the new saddle idle.
    const idle = a.horse.capture()!;
    delete idle.sabre;
    b.horse.restore(idle);
    b.hook.step(1);
    expect(b.horse.sabre.view().phase).toBe('idle');
  });
});
