/**
 * Boat test corridor for `?scene=test&boat=1` (E-14, lazy chunk). The corridor follows the
 * test map's stream valley (the lowest ground per 25 m column, 400 m long), the water plane
 * sits 1 m above the corridor's highest bed, and two watchers stand by it:
 * - `ship-deck`, a fixed point 110 m off the corridor's middle: steady pace (70 m audible)
 *   passes unheard, hard pace (150 m) is heard, as at M10's 122 m from the *Somerset*;
 * - `watch-boat`, a boat rowing a 25 m circle 45 m off the corridor at 60 % of its length.
 *
 * `&boat=1` boards at once; `&boat=2` places the boat without seating the player.
 * `&weather=rain` (or fog...) sets the boat's weather.
 */
import { BoxGeometry, Mesh, MeshStandardNodeMaterial, type Object3D } from 'three/webgpu';
import type { Engine } from '../../core/engine';
import type { Heightmap } from '../../core/terrain/heightmap';
import type { Weather } from '../../missions/schema';
import type { TestScene } from '../../render/test-scene';
import type { Player } from '../player/player';
import { boatProfile, DEFAULT_BOAT_PROFILE } from './boat-profiles';
import type { BoatPose } from './boat-sim';
import { BoatSystem } from './boat-system';
import { BoatVisual, lerpPose, waterPlane, watchBoatMesh } from './boat-view';
import { CorridorSpline, headingOf, type XZ } from './spline';
import type { BoatWatcher } from './boat-detection';

export interface BoatTestCorridor {
  points: XZ[];
  waterY: number;
}

/** The stream-valley corridor of the test map: lowest bed per 25 m column, lightly smoothed. */
export function testCorridor(map: Heightmap): BoatTestCorridor {
  const raw: Array<XZ & { y: number }> = [];
  for (let x = -150; x <= 250; x += 25) {
    let best = Infinity;
    let bz = -90;
    for (let z = -200; z <= 0; z += 2) {
      const y = map.sampleSurface(x, z);
      if (y < best) {
        best = y;
        bz = z;
      }
    }
    raw.push({ x, z: bz, y: best });
  }
  const points = raw.map((p, i) => {
    const a = raw[Math.max(0, i - 1)]!;
    const b = raw[Math.min(raw.length - 1, i + 1)]!;
    return { x: p.x, z: (a.z + 2 * p.z + b.z) / 4 };
  });
  let bed = -Infinity;
  for (const p of points) bed = Math.max(bed, map.sampleSurface(p.x, p.z));
  return { points, waterY: bed + 1 };
}

const WEATHERS: readonly Weather[] = ['clear', 'overcast', 'rain', 'storm', 'fog', 'snow'];

export function attachBoatTest(
  engine: Engine,
  scene: TestScene,
  player: Player,
  params: URLSearchParams,
): BoatSystem {
  const { points, waterY } = testCorridor(scene.map);
  const spline = new CorridorSpline(points);
  const mid = spline.at(spline.length * 0.5, 110);
  const loopC = spline.at(spline.length * 0.6, 45);
  const watch = { id: 'watch-boat', x: loopC.x + 25, z: loopC.z, angle: 0 };
  const w = params.get('weather');
  const weather: Weather = WEATHERS.includes(w as Weather) ? (w as Weather) : 'clear';
  const watchers: BoatWatcher[] = [
    { id: 'ship-deck', x: mid.x, z: mid.z },
    { id: 'watch-boat', x: watch.x, z: watch.z },
  ];
  const boat = new BoatSystem(engine, {
    player,
    waterY,
    weather,
    celsius: 8,
    watchers: () => watchers,
  });
  // The watch boat rows its circle at 1.2 m/s (before the boat's own step).
  engine.addStepSystem('boat-test-watch', (_w, dt) => {
    watch.angle += (1.2 / 25) * dt;
    watch.x = loopC.x + Math.cos(watch.angle) * 25;
    watch.z = loopC.z + Math.sin(watch.angle) * 25;
    const wb = watchers[1]!;
    wb.x = watch.x;
    wb.z = watch.z;
  });
  boat.attach();
  engine.addCommand('boat.testRoute', () => ({ points, waterY, length: spline.length }));

  // Visuals: water, the ship's hull (a dark block), the watch boat, the player's boat.
  const r = scene.render;
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const p of points) {
    minX = Math.min(minX, p.x);
    maxX = Math.max(maxX, p.x);
    minZ = Math.min(minZ, p.z);
    maxZ = Math.max(maxZ, p.z);
  }
  const water = waterPlane(
    maxX - minX + 300,
    maxZ - minZ + 300,
    waterY,
    (minX + maxX) / 2,
    (minZ + maxZ) / 2,
  );
  r.scene.add(water);
  const ship = new Mesh(
    new BoxGeometry(10, 9, 44),
    new MeshStandardNodeMaterial({ color: 0x241c16, roughness: 0.9 }),
  );
  ship.position.set(mid.x, waterY + 2.5, mid.z);
  ship.rotation.y = -headingOf(mid.tx, mid.tz);
  ship.name = 'test-ship';
  r.scene.add(ship);
  const watchMesh: Object3D = watchBoatMesh(boatProfile('skiff-m10', { length: 6, beam: 1.8 }));
  r.scene.add(watchMesh);

  let visual: BoatVisual | null = null;
  const lerped: BoatPose = { x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0 };
  boat.onChange((sys) => {
    visual?.dispose();
    visual = null;
    const prof = sys.profile;
    if (prof) {
      visual = new BoatVisual(prof);
      r.scene.add(visual.root);
    }
  });
  engine.addFrameSystem('boat-view', () => {
    const a = engine.flags.test ? 1 : Math.min(1, Math.max(0, engine.loop.alpha));
    watchMesh.position.set(watch.x, waterY, watch.z);
    // Rowing the circle counter-clockwise (map view): heading along the tangent.
    watchMesh.rotation.y = -headingOf(-Math.sin(watch.angle), Math.cos(watch.angle));
    if (visual && boat.sim) {
      visual.update(lerpPose(boat.prevPose, boat.pose, a, lerped), boat.sim.state);
    }
  });
  r.addStats('boat', () => {
    const v = boat.view();
    return { aboard: v.aboard, gear: v.effective, speed: v.speed, stepUs: v.stepUs };
  });

  const mode = params.get('boat');
  if (mode === '1' || mode === '2') {
    boat.board({
      route: points,
      profile: params.get('boatprofile') ?? DEFAULT_BOAT_PROFILE,
      seatPlayer: mode === '1',
    });
  }
  return boat;
}
