import { expect, test, type Page } from '@playwright/test';
// Type-only: brings in the `window.__game` declaration.
import type {} from '../../src/core/test-hook';
import type { MissionDef } from '../../src/missions/schema';
import { sampleMission } from '../unit/fixtures/sample-mission';

interface HorseView {
  present: boolean;
  mounted: boolean;
  pos: [number, number, number];
  speed: number;
  gait: string;
  moving: string;
  stamina: number;
  stumbles: number;
  falls: number;
  lastFall: string | null;
  down: boolean;
  heave: number;
  reach: number | null;
  stepUs: number;
}
interface RenderState {
  framesRendered: number;
  drawCalls: number;
  triangles: number;
  backend: string;
}
interface Course {
  start: { x: number; z: number; heading: number };
  mud: { x: number; z: number; radius: number };
  wall: { x: number; z: number };
}

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

async function open(page: Page, query = ''): Promise<void> {
  await page.goto(`/?scene=test&test=1&seed=7&preset=low${query}`);
  await page.waitForFunction(() => window.__game !== undefined);
  await page.evaluate(() => window.__game!.ready());
  await page.waitForFunction(
    () => ((window.__game!.state().sections.render as RenderState)?.framesRendered ?? 0) > 5,
    null,
    { timeout: 45_000 },
  );
}

const horse = (page: Page): Promise<HorseView> =>
  page.evaluate(() => window.__game!.state().sections.horse as HorseView);
const seat = (page: Page): Promise<string | null> =>
  page.evaluate(() => (window.__game!.state().sections.player as { seat: string | null }).seat);

test('the horse rides the test course: gaits, gallop stamina, dismount and remount, mud, a wall', async ({
  page,
}, info) => {
  const errors = watchErrors(page);
  await open(page, '&renderer=webgl2&horse=1');
  let v = await horse(page);
  expect(v.present).toBe(true);
  expect(v.mounted).toBe(true);
  expect(await seat(page)).toBe('horse');
  const course = (await page.evaluate(() => window.__game!.command('horse.testCourse'))) as Course;

  // W twice: walk, then trot; 4 s at the trot.
  await page.evaluate(() => {
    const g = window.__game!;
    g.input([
      { steps: 2, move: [0, 1] },
      { steps: 2, move: [0, 0] },
      { steps: 2, move: [0, 1] },
      { steps: 240, move: [0, 0] },
    ]);
    g.step(246);
  });
  v = await horse(page);
  expect(v.gait).toBe('trot');
  expect(v.speed).toBeCloseTo(3.8, 2);
  expect(Math.abs(v.heave)).toBeGreaterThan(0);

  // Turn east (clear of the mud and the wall) and gallop on Shift for 7 s.
  await page.evaluate(() => {
    const g = window.__game!;
    g.command('horse.set', { heading: Math.PI / 2 });
    g.input([{ steps: 420, hold: ['run'] }]);
    g.step(420);
  });
  v = await horse(page);
  expect(v.moving).toBe('gallop');
  expect(v.speed).toBeGreaterThan(10);
  expect(v.stamina).toBeLessThan(1);
  await page.screenshot({ path: info.outputPath('horse-gallop.png') });

  // E at the gallop does nothing; pull up (C), then E: on foot beside the horse.
  await page.evaluate(() => {
    const g = window.__game!;
    g.input([
      { steps: 2, hold: ['run', 'interact'] },
      { steps: 240, hold: ['crouch'] },
      { steps: 2, hold: ['interact'] },
      { steps: 4 },
    ]);
    g.step(248);
  });
  v = await horse(page);
  expect(v.mounted).toBe(false);
  expect(v.speed).toBe(0);
  expect(await seat(page)).toBeNull();
  expect(v.reach).toBeLessThan(2.4);
  // E again: back in the saddle.
  await page.evaluate(() => {
    const g = window.__game!;
    g.input([{ steps: 2, hold: ['interact'] }, { steps: 4 }]);
    g.step(6);
  });
  expect((await horse(page)).mounted).toBe(true);

  // Spurred through the mud: stumbles, falls or both (deterministic for this seed).
  await page.evaluate((c) => {
    const g = window.__game!;
    g.command('horse.set', { x: c.mud.x, z: c.mud.z - 25, heading: Math.PI, stamina: 1 });
    g.input([{ steps: 600, hold: ['run'] }]);
    g.step(600);
  }, course);
  v = await horse(page);
  expect(v.stumbles + v.falls).toBeGreaterThan(0);
  const fallsBefore = v.falls;

  // At the gallop into the wall: a fall.
  await page.evaluate((c) => {
    const g = window.__game!;
    g.command('horse.set', {
      x: c.wall.x,
      z: c.wall.z - 30,
      heading: Math.PI,
      stamina: 1,
      speed: 11,
      gait: 'gallop',
    });
    g.input([{ steps: 240, hold: ['run'] }]);
    g.step(240);
  }, course);
  v = await horse(page);
  expect(v.falls).toBe(fallsBefore + 1);
  expect(v.lastFall).toBe('collision');
  expect(v.pos[2]).toBeLessThan(course.wall.z);
  expect(errors).toEqual([]);
});

test('a mission with a mounted segment loads the horse lazily, feeds playerMounted and counts falls as losses', async ({
  page,
}) => {
  const errors = watchErrors(page);
  const horseChunks: string[] = [];
  page.on('request', (r) => {
    const name = r.url().split('/').pop() ?? '';
    if (/horse|test-course/.test(name)) horseChunks.push(name);
  });
  await open(page, '&renderer=webgl2');
  expect(horseChunks).toEqual([]);

  const m: MissionDef = sampleMission();
  delete m.role.mount;
  m.segments = [
    {
      id: 'seg-ride',
      role: { ...m.role, mount: 'horse-bay' },
      card: {
        date: { start: '1775-04-18', label: 'April 18, 1775' },
        place: { name: 'The road', region: 'Massachusetts Bay' },
      },
      spawn: { position: { x: 20, y: 0, z: 30 }, headingDeg: 90 },
    },
  ];
  m.triggers.push({
    id: 'tr-ride',
    when: { kind: 'interact', target: 'friend' },
    do: [{ do: 'switchRole', segment: 'seg-ride' }],
  });
  await page.evaluate((d) => {
    const g = window.__game!;
    g.mission.load(d, { skipIntro: true, autoHesitate: false });
  }, m);
  await page.waitForFunction(() => window.__game!.state().sections.horse !== undefined);
  expect(horseChunks.length).toBeGreaterThan(0);
  await page.evaluate(() => {
    const g = window.__game!;
    g.mission.inject({ type: 'interact', target: 'friend' });
    g.step(60);
  });
  let v = await horse(page);
  expect(v.mounted).toBe(true);
  expect(v.pos[0]).toBeCloseTo(20, 2);
  const facts = (): Promise<{ mounted: boolean; losses: number }> =>
    page.evaluate(() => {
      const s = window.__game!.mission.state()!;
      return { mounted: s.facts.mounted, losses: s.stats.losses };
    });
  expect((await facts()).mounted).toBe(true);

  // Deep mud everywhere and the spur held until the horse goes down: one loss.
  await page.evaluate(() => {
    const g = window.__game!;
    g.command('horse.ground', [{ id: 'bog', x: 20, z: 30, radius: 400, badness: 1 }]);
    g.input([{ steps: 3600, hold: ['run'] }]);
    for (let i = 0; i < 60; i++) {
      g.step(60);
      if ((g.state().sections.horse as HorseView).falls > 0) break;
    }
    g.clearInput();
    g.step(2);
  });
  v = await horse(page);
  expect(v.falls).toBe(1);
  expect(await facts()).toEqual({ mounted: true, losses: 1 });
  expect(errors).toEqual([]);
});

test('a mission on foot places a horse at a marker, E mounts it, footing from data, a stat condition fires on the fall (ADR 0018)', async ({
  page,
}) => {
  const errors = watchErrors(page);
  const horseChunks: string[] = [];
  page.on('request', (r) => {
    const name = r.url().split('/').pop() ?? '';
    if (/horse|test-course/.test(name)) horseChunks.push(name);
  });
  await open(page, '&renderer=webgl2');

  // On foot (no role mount): only the script brings a horse.
  const m: MissionDef = sampleMission();
  delete m.role.mount;
  m.map.markers.push({ id: 'm-stable', label: 'The horse', at: { x: 1.5, y: 0, z: 0 } });
  m.map.zones.push({
    id: 'z-clay',
    shape: 'circle',
    center: { x: 0, y: 0, z: 0 },
    radius: 400,
    footing: 1,
  });
  m.triggers.push(
    {
      id: 'tr-horse',
      when: { kind: 'interact', target: 'friend' },
      do: [{ do: 'horse', mount: 'horse-saddle', at: 'm-stable' }],
    },
    {
      id: 'tr-thrown',
      when: { kind: 'stat', stat: 'losses', atLeast: 1 },
      do: [
        { do: 'setFlag', flag: 'thrown', value: true },
        { do: 'horse', dismount: true },
      ],
    },
  );
  expect(horseChunks).toEqual([]);
  await page.evaluate((d) => {
    window.__game!.mission.load(d, { skipIntro: true, autoHesitate: false });
  }, m);
  await page.waitForFunction(() => window.__game!.state().sections.horse !== undefined);
  expect(horseChunks.length).toBeGreaterThan(0);

  await page.evaluate(() => {
    const g = window.__game!;
    g.mission.inject({ type: 'interact', target: 'friend' });
    g.step(10);
  });
  let v = await horse(page);
  expect(v.present).toBe(true);
  expect(v.mounted).toBe(false);
  expect(v.pos[0]).toBeCloseTo(1.5, 2);
  expect(v.pos[2]).toBeCloseTo(0, 2);
  expect(
    (await page.evaluate(() => window.__game!.state().sections.horse)) as unknown,
  ).toMatchObject({ footing: ['z-clay'] });

  // E within reach: in the saddle.
  await page.evaluate(() => {
    const g = window.__game!;
    g.input([{ steps: 2, hold: ['interact'] }, { steps: 4 }]);
    g.step(6);
  });
  expect((await horse(page)).mounted).toBe(true);
  expect(await seat(page)).toBe('horse');

  // Spurred east across the clay (clear of the course to the north) until the horse goes
  // down: the stat trigger sets the flag and steps the rider down.
  await page.evaluate(() => {
    const g = window.__game!;
    g.command('horse.set', { heading: Math.PI / 2 });
    g.input([{ steps: 3600, hold: ['run'] }]);
    for (let i = 0; i < 60; i++) {
      g.step(60);
      if (g.mission.state()!.flags.thrown === true) break;
    }
    g.clearInput();
    g.step(4);
  });
  v = await horse(page);
  expect(v.falls, JSON.stringify(v)).toBeGreaterThanOrEqual(1);
  const s = await page.evaluate(() => {
    const st = window.__game!.mission.state()!;
    return { thrown: st.flags.thrown, losses: st.stats.losses, mounted: st.facts.mounted };
  });
  expect(s).toEqual({ thrown: true, losses: v.falls, mounted: false });
  expect(v.mounted).toBe(false);
  expect(await seat(page)).toBeNull();
  expect(errors).toEqual([]);
});

// Real-GPU cost of riding: PW_GPU=1 only (off-screen headed window).
test.describe('Horse on Low (PW_GPU=1)', () => {
  test.skip(process.env.PW_GPU !== '1', 'needs the hardware GPU (PW_GPU=1)');
  for (const requested of ['webgl2', 'webgpu'] as const) {
    test(`Low fps galloping on ${requested}`, async ({ page }, info) => {
      const errors = watchErrors(page);
      await open(page, `&renderer=${requested}&horse=1&autostep=1`);
      // A wide circle (about 24 m) at a held canter on open ground south-east of the start.
      await page.evaluate(() => {
        const g = window.__game!;
        g.command('horse.set', { x: 100, z: 80, heading: Math.PI / 2, gait: 'canter' });
        g.input([{ steps: 60 * 60, move: [0.35, 0] }]);
      });
      await page.waitForTimeout(3000);
      const sample = (): Promise<Record<string, unknown>> =>
        page.evaluate(async () => {
          const read = (): RenderState => window.__game!.state().sections.render as RenderState;
          const f0 = read().framesRendered;
          const t0 = performance.now();
          await new Promise((res) => setTimeout(res, 5000));
          const r = read();
          const h = window.__game!.state().sections.horse as HorseView;
          const bench = window.__game!.command('horse.bench', 1200) as { usPerStep: number };
          return {
            fps:
              Math.round(((r.framesRendered - f0) / ((performance.now() - t0) / 1000)) * 10) / 10,
            drawCalls: r.drawCalls,
            triangles: r.triangles,
            backend: r.backend,
            horseStepUs: h.stepUs,
            simUsPerStep: bench.usPerStep,
            speed: h.speed,
            gait: h.moving,
          };
        });
      const riding = await sample();
      info.annotations.push({ type: 'perf', description: JSON.stringify(riding) });
      console.log(`HORSE ${requested}: ${JSON.stringify(riding)}`);
      await page.screenshot({ path: info.outputPath(`horse-${requested}.png`) });
      expect(riding.fps as number).toBeGreaterThanOrEqual(30);
      expect(errors).toEqual([]);
    });
  }
});
