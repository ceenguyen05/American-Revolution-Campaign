import { expect, test, type Page } from '@playwright/test';
// Type-only: brings in the `window.__game` declaration.
import type {} from '../../src/core/test-hook';
import { M12 } from '../../src/missions/data/m12-bridge-and-road';
import type { GroupDef, MissionDef } from '../../src/missions/schema';
import { sampleMission } from '../unit/fixtures/sample-mission';

/**
 * E-11c: crowds and pools in the player test scene on the dev pack. Pool members (heads from
 * ART-06a, the male-civilian-farmer outfit) replace the capsules of militia-man and
 * civilian-farmer groups; the crowd governor caps the full-rig count by the preset's budget.
 * With PW_GPU=1, the Low frame cost of the ~79-NPC scene (ADR 0012 S-24) on both backends.
 */

interface RenderState {
  framesRendered: number;
  drawCalls: number;
  backend: string;
  triangles?: number;
}
interface CrowdView {
  enabled: boolean;
  dressed: number;
  lods: number[];
  draws: number;
  tiers: { full: number; mid: number; far: number };
  budget: { fullRig: number; midLod: number };
  governor: boolean;
  made: number;
  files: { requested: number; loaded: number; failed: number; pending: number };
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
    { timeout: 60_000 },
  );
}

async function load(page: Page, def: MissionDef): Promise<void> {
  await page.evaluate((d) => {
    window.__game!.mission.load(d, { skipIntro: true, autoHesitate: false });
  }, def);
  await page.waitForFunction(
    () => {
      const g = window.__game!;
      g.step(1);
      try {
        g.command('npc', 'state');
        return true;
      } catch {
        return false;
      }
    },
    null,
    { timeout: 30_000, polling: 50 },
  );
}

const crowdView = (page: Page): Promise<CrowdView> =>
  page.evaluate(() => window.__game!.command('crowd') as CrowdView);

/** Waits until `n` men are dressed (files load in the background). */
async function dressed(page: Page, n: number): Promise<CrowdView> {
  await page.waitForFunction(
    (want) => {
      const g = window.__game!;
      g.step(1);
      try {
        return (g.command('crowd') as { dressed: number }).dressed >= want;
      } catch {
        return false;
      }
    },
    n,
    { timeout: 90_000, polling: 100 },
  );
  return crowdView(page);
}

function crowdGroup(
  over: Partial<GroupDef> & Pick<GroupDef, 'id' | 'character' | 'count'>,
): GroupDef {
  return {
    unit: 'Test crowd',
    side: 'patriot',
    formation: 'crowd',
    spawn: { position: { x: 0, y: 0, z: -18 }, headingDeg: 180 },
    behavior: 'idle',
    loadout: [],
    ...over,
  };
}

/**
 * The slice's two pools in one scene: militia and farmers. Default: the militia 9 to 21 m north of
 * the player, the farmers 20 m behind them. `tight`: everyone within about 20 m, past what ADR 0012
 * S-24 allows (no more than 24 within 25 m), a stress case for the budget.
 */
function crowdMission(militia: number, farmers: number, tight = false): MissionDef {
  const m = sampleMission();
  delete m.role.mount;
  m.environment.startHour = 12;
  m.groups.push(
    crowdGroup({
      id: 'g-militia-line',
      character: 'militia-man',
      count: militia,
      spawn: { position: { x: 0, y: 0, z: tight ? -11 : -15 }, headingDeg: 180 },
    }),
    crowdGroup({
      id: 'g-roused',
      character: 'civilian-farmer',
      count: farmers,
      spawn: { position: tight ? { x: 4, y: 0, z: -9 } : { x: 0, y: 0, z: -48 }, headingDeg: 180 },
    }),
  );
  return m;
}

test('militia and farmers are drawn as pool members, with varied faces and the budget applied', async ({
  page,
}) => {
  test.setTimeout(150_000);
  const errors = watchErrors(page);
  await open(page, '&renderer=webgl2&autostep=1');
  await load(page, crowdMission(20, 10));
  const v = await dressed(page, 30);
  expect(v.dressed).toBe(30);
  expect(v.files.failed).toBe(0);
  expect(v.budget).toEqual({ fullRig: 24, midLod: 60, shadows: 8, crowd: 48, dressRange: 90 });
  // Never LOD0 for a crowd man; at most `fullRig` unrestricted; the rest floored.
  expect(v.lods[0]).toBe(0);
  expect(v.tiers.full).toBe(24);
  expect(v.tiers.mid).toBe(6);
  // Seeded faces: the 20-man militia line draws several different heads.
  const looks = (await page.evaluate(() => window.__game!.command('crowd', 'looks'))) as Record<
    string,
    string[]
  >;
  const heads = new Set(looks['g-militia-line']!.map((s) => s.split(' ')[1]));
  expect(heads.size).toBeGreaterThanOrEqual(4);
  // The same mission again gives the same faces (a group's look is fixed between runs).
  await page.reload();
  await page.waitForFunction(() => window.__game !== undefined);
  await page.evaluate(() => window.__game!.ready());
  await load(page, crowdMission(20, 10));
  await dressed(page, 30);
  const again = (await page.evaluate(() => window.__game!.command('crowd', 'looks'))) as Record<
    string,
    string[]
  >;
  expect(again).toEqual(looks);
  // Dressing off: everyone back to a capsule; on again: dressed again.
  await page.evaluate(() => window.__game!.command('crowd', 'enabled', false));
  await page.evaluate(() => window.__game!.step(2));
  expect((await crowdView(page)).dressed).toBe(0);
  await page.evaluate(() => window.__game!.command('crowd', 'enabled', true));
  const back = await dressed(page, 30);
  expect(back.dressed).toBe(30);
  expect(errors).toEqual([]);
});

test('M12: g-concord seats 4 and 8 are the two Black militiamen, in the scene as in the data', async ({
  page,
}) => {
  test.setTimeout(150_000);
  const errors = watchErrors(page);
  await open(page, '&renderer=webgl2&autostep=1&body=1');
  await load(page, M12);
  await page.waitForFunction(
    () => {
      try {
        window.__game!.step(1);
        return window.__game!.command('crowd', 'looks') !== undefined;
      } catch {
        return false;
      }
    },
    null,
    { timeout: 60_000, polling: 100 },
  );
  const looks = (await page.evaluate(() => window.__game!.command('crowd', 'looks'))) as Record<
    string,
    string[]
  >;
  const concord = looks['g-concord']!;
  // pool_m06, pool_m07 and pool_m08 are the three heads of African descent (ART-06a).
  const african = new Set(['pool_m06', 'pool_m07', 'pool_m08']);
  const head = (i: number): string => concord[i]!.split(' ')[1]!;
  expect(african.has(head(4))).toBe(true);
  expect(african.has(head(8))).toBe(true);
  expect(head(4)).not.toBe(head(8));
  // Prince Estabrook is not in M12; Barrett and Brown take their pinned heads.
  expect(looks['barrett']![0]).toContain('pool_m03');
  expect(looks['brown']![0]).toContain('pool_m02');
  expect(errors).toEqual([]);
});

/** The most dressed men Low allows (src/gameplay/npc/crowd-tiers.ts `crowdCapFor`). */
const LOW_DRESSED_CAP = 48;

// Real-GPU Low numbers with the ~79-NPC scene: PW_GPU=1 only (off-screen headed window).
test.describe('The 79-NPC crowd on Low (PW_GPU=1)', () => {
  test.skip(process.env.PW_GPU !== '1', 'needs the hardware GPU (PW_GPU=1)');
  for (const [requested, tight] of [
    ['webgl2', false],
    ['webgl2', true],
    ['webgpu', false],
    ['webgpu', true],
  ] as const) {
    test(`Low fps with 79 men, 48 dressed ${tight ? 'within 20 m (stress)' : 'by the S-24 layout'} on ${requested}`, async ({
      page,
    }, info) => {
      test.setTimeout(240_000);
      const errors = watchErrors(page);
      await open(page, `&renderer=${requested}&autostep=1&gputime=1`);
      const sample = (): Promise<{
        fps: number;
        drawCalls: number;
        triangles: number | null;
        gpuMs: number | null;
        npcStepUs: number;
        animMs: number;
        animUpdated: number;
      }> =>
        page.evaluate(async () => {
          const g = window.__game!;
          const read = (): RenderState => g.state().sections.render as RenderState;
          const f0 = read().framesRendered;
          const t0 = performance.now();
          await new Promise((res) => setTimeout(res, 6000));
          const r = read() as RenderState & { gpuMs?: number | null };
          const n = g.command('npc', 'state') as { stepUs: number };
          const a = g.state().sections.anim as { avgMs: number; updatedLastFrame: number };
          return {
            fps:
              Math.round(((r.framesRendered - f0) / ((performance.now() - t0) / 1000)) * 10) / 10,
            drawCalls: r.drawCalls,
            triangles: r.triangles ?? null,
            gpuMs: r.gpuMs ?? null,
            npcStepUs: n.stepUs,
            animMs: a.avgMs,
            animUpdated: a.updatedLastFrame,
          };
        });
      await load(page, tight ? crowdMission(60, 19, true) : crowdMission(24, 55));
      // Low dresses at most 48 of the 79 men (crowdCapFor, BT-L33-02); the rest stay capsules.
      const v = await dressed(page, LOW_DRESSED_CAP);
      expect(v.dressed).toBe(LOW_DRESSED_CAP);
      await page.waitForTimeout(2000);
      const out: Record<string, unknown> = {
        backend: requested,
        tight,
        view: await crowdView(page),
      };
      out.dressedGoverned = await sample();
      await page.evaluate(() => window.__game!.command('anim', 'npcShadows', false));
      out.governedNoShadows = await sample();
      await page.evaluate(() => window.__game!.command('anim', 'npcShadows', true));
      await page.evaluate(() => window.__game!.command('crowd', 'governor', false));
      out.dressedUngoverned = await sample();
      await page.evaluate(() => window.__game!.command('crowd', 'governor', true));
      await page.evaluate(() => window.__game!.command('crowd', 'enabled', false));
      await page.evaluate(() => window.__game!.step(2));
      out.capsules = await sample();
      info.annotations.push({ type: 'crowd-perf', description: JSON.stringify(out) });
      console.log(`crowd-perf ${JSON.stringify(out)}`);
      // The S-24 layout must hold the Low floor; the stress layout only reports.
      if (!tight) expect((out.dressedGoverned as { fps: number }).fps).toBeGreaterThan(30);
      expect(errors).toEqual([]);
    });
  }
});
