import { expect, test, type Page } from '@playwright/test';
// Type-only: brings in the `window.__game` declaration.
import type {} from '../../src/core/test-hook';
import type { GroupDef, MissionDef } from '../../src/missions/schema';
import { sampleMission } from '../unit/fixtures/sample-mission';

/**
 * E-10b (ADR 0016 D-33): the player's horse can be shot down. In the player test scene a
 * guard line fires on the mounted player until the horse goes down: the rider is thrown and
 * knocked down, `losses` goes up by one, the horse lies dead and cannot be remounted, and a
 * checkpoint round trip keeps it down. With PW_GPU=1, Low fps with the line firing on a
 * rider (both backends).
 */

interface HorseView {
  present: boolean;
  mounted: boolean;
  pos: [number, number, number];
  dead: boolean;
  down: boolean;
  falls: number;
  hits: number;
  wounds: number;
  lastHit: string | null;
  thrown: number;
  zones: boolean;
  blood: boolean;
}
interface RenderState {
  framesRendered: number;
  drawCalls: number;
  backend: string;
}
interface PlayerView {
  seat: string | null;
  pos: [number, number, number];
  locks: { move: boolean; look: boolean; sources: string[] };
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
const player = (page: Page): Promise<PlayerView> =>
  page.evaluate(() => window.__game!.state().sections.player as PlayerView);
const facts = (page: Page): Promise<{ mounted: boolean; losses: number }> =>
  page.evaluate(() => {
    const s = window.__game!.mission.state()!;
    return { mounted: s.facts.mounted, losses: s.stats.losses };
  });

/** The sample mission (its main role rides horse-bay) by day, a guard line, a loss checkpoint. */
function shotMission(): MissionDef {
  const m = sampleMission();
  m.environment.startHour = 12;
  const guard: GroupDef = {
    id: 'g-guard',
    side: 'british',
    unit: 'Test guard',
    character: 'redcoat-light-infantry',
    loadout: ['brown-bess-short'],
    count: 12,
    formation: 'line',
    spawn: { position: { x: 30, y: 0, z: 62 }, headingDeg: 0 },
    behavior: 'volley-by-subdivision',
  };
  m.groups.push(guard);
  m.checkpoints.push({ id: 'cp-down', label: 'On foot' });
  m.triggers.push({
    id: 'tr-down',
    when: { kind: 'stat', stat: 'losses', atLeast: 1 },
    do: [{ do: 'checkpoint', checkpoint: 'cp-down' }],
  });
  return m;
}

async function loadMounted(page: Page): Promise<void> {
  await page.evaluate((d) => {
    window.__game!.mission.load(d, { skipIntro: true, autoHesitate: false });
  }, shotMission());
  await page.waitForFunction(
    () => {
      const g = window.__game!;
      g.step(1);
      try {
        g.command('npc', 'state');
        return (g.state().sections.horse as HorseView | undefined)?.present === true;
      } catch {
        return false;
      }
    },
    null,
    { timeout: 20_000, polling: 50 },
  );
  // The waiting horse 34 m in front of the line, the player in the saddle.
  await page.evaluate(() => {
    const g = window.__game!;
    g.teleport(30, 28);
    g.command('horse.set', { x: 30, z: 28, heading: Math.PI / 2 });
    g.command('horse.mount', true);
    g.step(2);
  });
}

test('NPC fire drops the horse: thrown, on foot, one loss, no remount, a checkpoint keeps it down', async ({
  page,
}, info) => {
  test.setTimeout(120_000);
  const errors = watchErrors(page);
  await open(page, '&renderer=webgl2');
  await loadMounted(page);
  expect((await horse(page)).mounted).toBe(true);
  expect((await player(page)).seat).toBe('horse');
  expect(await facts(page)).toEqual({ mounted: true, losses: 0 });

  // Live fire on the rider (invulnerable, so only the horse can fall).
  await page.evaluate(() => {
    const g = window.__game!;
    g.command('npc', 'god', true);
    g.command('npc', 'alertness', 3);
    g.command('horse', 'zones', true);
    for (let i = 0; i < 90 && !(g.state().sections.horse as HorseView).dead; i++) g.step(60);
  });
  let v = await horse(page);
  expect(v.dead, JSON.stringify(v)).toBe(true);
  expect(v.hits).toBeGreaterThanOrEqual(1);
  expect(v.falls).toBe(0);
  await page.screenshot({ path: info.outputPath('horse-down.png') });

  // Thrown clear within half a second, knocked down (move and look locked) on foot.
  await page.evaluate(() => window.__game!.step(25));
  let p = await player(page);
  expect(p.seat).toBeNull();
  expect(p.locks.sources).toContain('horse-thrown');
  expect(p.locks.move).toBe(true);
  v = await horse(page);
  expect(v.mounted).toBe(false);
  expect(v.thrown).toBeGreaterThan(0);
  expect(Math.hypot(p.pos[0] - v.pos[0], p.pos[2] - v.pos[2])).toBeGreaterThan(1);
  // The knock-down ends after about 1.25 s.
  await page.evaluate(() => window.__game!.step(80));
  p = await player(page);
  expect(p.locks.sources).not.toContain('horse-thrown');
  expect(p.locks.move).toBe(false);
  expect(await facts(page)).toEqual({ mounted: false, losses: 1 });

  // E beside the dead horse does nothing.
  await page.evaluate(() => {
    const g = window.__game!;
    const h = g.state().sections.horse as HorseView;
    g.teleport(h.pos[0] + 1.5, h.pos[2]);
    g.input([{ steps: 2, hold: ['interact'] }, { steps: 4 }]);
    g.step(6);
  });
  expect((await horse(page)).mounted).toBe(false);

  // The loss checkpoint holds the dead horse; a round trip keeps it down and counts once.
  const saved = await page.evaluate(() => {
    const g = window.__game!;
    const cp = g.mission.lastCheckpoint()!;
    g.step(120);
    g.mission.restore(cp);
    g.step(90);
    return { id: cp.checkpointId, horse: cp.world.systems.horse as { state: { dead: boolean } } };
  });
  expect(saved.id).toBe('cp-down');
  expect(saved.horse.state.dead).toBe(true);
  v = await horse(page);
  expect(v.present).toBe(true);
  expect(v.dead).toBe(true);
  expect(v.mounted).toBe(false);
  expect((await player(page)).seat).toBeNull();
  expect(await facts(page)).toEqual({ mounted: false, losses: 1 });
  expect(errors).toEqual([]);
});

test('debug ops: hit zones, kill, blood is on by default and follows the gore flag', async ({
  page,
}) => {
  const errors = watchErrors(page);
  await open(page, '&renderer=webgl2');
  await loadMounted(page);
  const r = await page.evaluate(() => {
    const g = window.__game!;
    const hit = g.command('horse', 'hit', 'legs', 0.4) as { zone: string; killed: boolean };
    const blood0 = (g.state().sections.horse as HorseView).blood;
    g.command('horse', 'blood', true);
    g.command('horse', 'kill');
    g.step(60);
    return { hit, blood0, view: g.state().sections.horse as HorseView };
  });
  expect(r.hit.zone).toBe('legs');
  expect(r.hit.killed).toBe(false);
  expect(r.blood0).toBe(true);
  expect(r.view.dead).toBe(true);
  expect(r.view.blood).toBe(true);
  expect(r.view.mounted).toBe(false);
  expect(await facts(page)).toEqual({ mounted: false, losses: 1 });
  expect(errors).toEqual([]);
});

// Real-GPU Low numbers: PW_GPU=1 only (off-screen headed window).
test.describe('Horse hit on Low (PW_GPU=1)', () => {
  test.skip(process.env.PW_GPU !== '1', 'needs the hardware GPU (PW_GPU=1)');
  for (const requested of ['webgl2', 'webgpu'] as const) {
    test(`Low fps with a line firing on a rider on ${requested}`, async ({ page }, info) => {
      test.setTimeout(120_000);
      const errors = watchErrors(page);
      await open(page, `&renderer=${requested}&autostep=1&body=0`);
      await loadMounted(page);
      const sample = (): Promise<{ fps: number; drawCalls: number; balls: number }> =>
        page.evaluate(async () => {
          const g = window.__game!;
          const read = (): RenderState => g.state().sections.render as RenderState;
          const f0 = read().framesRendered;
          const t0 = performance.now();
          await new Promise((res) => setTimeout(res, 6000));
          const r = read();
          const n = g.command('npc', 'state') as { combat: { shots: number } };
          return {
            fps:
              Math.round(((r.framesRendered - f0) / ((performance.now() - t0) / 1000)) * 10) / 10,
            drawCalls: r.drawCalls,
            balls: n.combat.shots,
          };
        });
      await page.waitForTimeout(2000);
      const base = await sample();
      await page.evaluate(() => {
        const g = window.__game!;
        g.command('npc', 'god', true);
        g.command('npc', 'alertness', 3);
        g.command('horse', 'tuning', {
          zones: {
            head: { fatal: 0, wound: 0 },
            neck: { fatal: 0, wound: 0 },
            body: { fatal: 0, wound: 0 },
            legs: { fatal: 0, wound: 0 },
          },
        });
      });
      const firing = await sample();
      const result = { requested, base, firing };
      info.annotations.push({ type: 'perf', description: JSON.stringify(result) });
      console.log(`Horse hit ${requested}: ${JSON.stringify(result)}`);
      expect(firing.fps).toBeGreaterThanOrEqual(30);
      expect(errors).toEqual([]);
    });
  }
});
