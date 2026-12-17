import { expect, test, type Page } from '@playwright/test';
// Type-only: brings in the `window.__game` declaration.
import type {} from '../../src/core/test-hook';
import type { GroupDef, MissionDef } from '../../src/missions/schema';
import { sampleMission } from '../unit/fixtures/sample-mission';

/**
 * E-11d: the dressed crowd attach hitch. Loads the S-24 layout (24 militia within 25 m, 55
 * farmers beyond) into a running test scene and logs every animation frame from the mission
 * load until the men are dressed (79 in the mission; Low dresses at most 48), plus a settle, so
 * the frames over 50 ms can be counted.
 * Headless: the attach reaches the cap with no console errors and the capsules cover the wait.
 * PW_GPU=1: the hitch numbers on both backends (Low). `ATTACH_PROFILE=1` adds a CDP CPU profile
 * of the attach window (top self-time functions).
 */

interface CrowdView {
  dressed: number;
  made: number;
  queued: number;
  ready: boolean;
  files: { requested: number; loaded: number; failed: number; pending: number };
}

function crowdGroup(
  over: Partial<GroupDef> & Pick<GroupDef, 'id' | 'character' | 'count'>,
): GroupDef {
  return {
    unit: 'Attach crowd',
    side: 'patriot',
    formation: 'crowd',
    spawn: { position: { x: 0, y: 0, z: -18 }, headingDeg: 180 },
    behavior: 'idle',
    loadout: [],
    ...over,
  };
}

/** The S-24 layout: 24 men within 25 m, 55 beyond. */
function s24Mission(): MissionDef {
  const m = sampleMission();
  delete m.role.mount;
  m.environment.startHour = 12;
  m.groups.push(
    crowdGroup({
      id: 'g-militia-line',
      character: 'militia-man',
      count: 24,
      spawn: { position: { x: 0, y: 0, z: -15 }, headingDeg: 180 },
    }),
    crowdGroup({
      id: 'g-roused',
      character: 'civilian-farmer',
      count: 55,
      spawn: { position: { x: 0, y: 0, z: -48 }, headingDeg: 180 },
    }),
  );
  return m;
}

/** Low dresses at most 48 men at once (`crowdCapFor`); the other 31 stay capsules. */
const DRESSED = 48;

async function open(page: Page, query: string): Promise<void> {
  await page.goto(`/?scene=test&test=1&seed=7&preset=low${query}`);
  await page.waitForFunction(() => window.__game !== undefined);
  await page.evaluate(() => window.__game!.ready());
  await page.waitForFunction(
    () =>
      ((window.__game!.state().sections.render as { framesRendered?: number })?.framesRendered ??
        0) > 5,
    null,
    { timeout: 60_000 },
  );
}

interface FrameStats {
  frames: number;
  over50Count: number;
  over50SumMs: number;
  over100Count: number;
  maxMs: number;
  /** The worst frames, ms, descending. */
  worst: number[];
}

interface AttachRun {
  backend: string;
  mode: 'play' | 'loading' | 'legacy';
  /** ms from the mission load to the first dressed man / to the full cap / to `whenReady()`. */
  firstDressedMs: number | null;
  allDressedMs: number | null;
  readyMs: number | null;
  /** Frames from the load to the reveal (the loading screen; the whole run in 'play'). */
  loading: FrameStats;
  /** Frames from the reveal on (what the player sees; empty in 'play'). */
  visible: FrameStats;
  /** Frames over 50 ms: time since the load, frame ms, men dressed, crowd sync ms and totals. */
  slow: Array<Record<string, number>>;
  timeline: string[];
  crowd: CrowdView;
}

/**
 * Loads the S-24 mission and logs every frame. 'play': nothing waits, men attach as they can.
 * 'loading': a loading screen awaits `npc.whenReady()` first; the frames after it are the
 * ones the player sees. Runs `settleMs` past the last man (play) or past the reveal.
 */
async function runAttach(
  page: Page,
  mode: 'play' | 'loading' | 'legacy',
  settleMs: number,
): Promise<AttachRun> {
  const out = await page.evaluate(
    async ([def, how, settle, want]) => {
      const g = window.__game!;
      const times: Array<[number, number]> = [];
      const slow: Array<Record<string, number>> = [];
      let t0 = 0;
      let last = performance.now();
      let running = true;
      const tick = (now: number): void => {
        const dt = now - last;
        times.push([now, dt]);
        last = now;
        if (dt > 50 && t0 > 0) {
          const sec = g.state().sections;
          const c = (sec.crowd ?? {}) as Record<string, number>;
          slow.push({
            at: Math.round(now - t0),
            abs: now,
            dt: Math.round(dt),
            dressed: c.dressed ?? -1,
            queued: c.queued ?? -1,
            sync: Math.round((c.syncMs ?? 0) * 10) / 10,
          });
        }
        if (running) requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
      // Idle for 3 s first so the load starts from a warm, steady scene.
      await new Promise((r) => setTimeout(r, 3000));
      t0 = performance.now();
      g.mission.load(def, { skipIntro: true, autoHesitate: false });
      let first: number | null = null;
      let all: number | null = null;
      let readyAt: number | null = null;
      let revealAt: number | null = null;
      let doneAt = 0;
      let waiting: Promise<unknown> | null = null;
      let legacy = false;
      const timeline: string[] = [];
      let lastLine = 0;
      await new Promise<void>((resolve) => {
        const poll = (): void => {
          try {
            const c = g.command('crowd') as { dressed: number };
            if (performance.now() - lastLine > 500) {
              lastLine = performance.now();
              const v = c as unknown as Record<string, unknown>;
              const ac = (g.state().sections.render as { asyncCompile?: Record<string, number> })
                .asyncCompile;
              timeline.push(
                `${Math.round(lastLine - t0)}: dressed ${c.dressed} queued ${v.queued} priming ${v.priming} batches ${v.primeBatches} primed ${v.primed} ready ${v.ready} pend ${(v.files as { pending: number }).pending} started ${ac?.started} pending ${ac?.pending} warm ${JSON.stringify((g.state().sections.render as { warm?: unknown }).warm)}`,
              );
            }
            if (first === null && c.dressed > 0) first = performance.now() - t0;
            if (all === null && c.dressed >= want) {
              all = performance.now() - t0;
              doneAt = performance.now();
            }
          } catch {
            // the crowd command is registered once the NPC chunk has attached
          }
          if (how === 'legacy' && !legacy) {
            try {
              // The E-11c behaviour: six men a frame as soon as their files are in, no stand-ins.
              g.command('crowd', 'attach', {
                prime: false,
                budgetMs: 1e9,
                hitchMs: 1e9,
                maxPerFrame: 6,
              });
              legacy = true;
            } catch {
              // not attached yet
            }
          }
          if (how === 'loading' && waiting === null) {
            try {
              waiting = Promise.resolve(g.command('npc', 'ready', 30_000)).then(() => {
                readyAt = performance.now() - t0;
                revealAt = performance.now();
                doneAt = performance.now();
              });
            } catch {
              // the NPC system is not attached yet
            }
          }
          const finished = how === 'loading' ? readyAt !== null : all !== null;
          if (finished && performance.now() - doneAt > settle) resolve();
          else if (performance.now() - t0 > 120_000) resolve();
          else setTimeout(poll, 50);
        };
        poll();
      });
      running = false;
      const stats = (rows: Array<[number, number]>): Record<string, unknown> => {
        const dts = rows.map((r) => r[1]);
        const sorted = [...dts].sort((a, b) => b - a);
        const over = dts.filter((t) => t > 50);
        return {
          frames: dts.length,
          over50Count: over.length,
          over50SumMs: Math.round(over.reduce((a, b) => a + b, 0)),
          over100Count: dts.filter((t) => t > 100).length,
          maxMs: Math.round(sorted[0] ?? 0),
          worst: sorted.slice(0, 10).map((t) => Math.round(t)),
        };
      };
      const frames = times.filter((r) => r[0] >= t0).slice(1);
      const reveal = revealAt as number | null;
      const before = reveal === null ? frames : frames.filter((r) => r[0] <= reveal);
      const after = reveal === null ? [] : frames.filter((r) => r[0] > reveal);
      return {
        backend: (g.state().sections.render as { backend: string }).backend,
        mode: how,
        firstDressedMs: first === null ? null : Math.round(first),
        allDressedMs: all === null ? null : Math.round(all),
        readyMs: readyAt === null ? null : Math.round(readyAt),
        loading: stats(before),
        visible: stats(after),
        slow,
        timeline,
        crowd: g.command('crowd') as unknown,
      };
    },
    [s24Mission(), mode, settleMs, DRESSED] as const,
  );
  return out as unknown as AttachRun;
}

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

test('a loading screen awaiting npc.whenReady() sees the Low crowd cap dressed (headless)', async ({
  page,
}) => {
  test.setTimeout(150_000);
  const errors = watchErrors(page);
  await open(page, '&renderer=webgl2&autostep=1');
  const r = await runAttach(page, 'loading', 1000);
  console.log(`attach-headless ${JSON.stringify(r)}`);
  expect(r.readyMs).not.toBeNull();
  // Ready means dressed: nobody is still waiting at the reveal.
  expect(r.crowd.dressed).toBe(DRESSED);
  expect(r.crowd.files.failed).toBe(0);
  expect(r.crowd.queued).toBe(0);
  expect(r.crowd.ready).toBe(true);
  expect(errors).toEqual([]);
});

test('without a loading screen the men attach on their own, capsules until dressed (headless)', async ({
  page,
}) => {
  test.setTimeout(150_000);
  const errors = watchErrors(page);
  await open(page, '&renderer=webgl2&autostep=1');
  const r = await runAttach(page, 'play', 1000);
  console.log(`attach-headless-play ${JSON.stringify(r)}`);
  expect(r.allDressedMs).not.toBeNull();
  expect(r.crowd.dressed).toBe(DRESSED);
  expect(r.crowd.files.failed).toBe(0);
  expect(errors).toEqual([]);
});

test.describe('Crowd attach hitch on Low (PW_GPU=1)', () => {
  test.skip(process.env.PW_GPU !== '1', 'needs the hardware GPU (PW_GPU=1)');
  for (const requested of ['webgl2', 'webgpu'] as const) {
    for (const mode of ['legacy', 'play', 'loading'] as const) {
      test(`79 men attach on ${requested} (${mode})`, async ({ page }, info) => {
        test.setTimeout(240_000);
        const errors = watchErrors(page);
        await open(page, `&renderer=${requested}&autostep=1&gputime=1`);
        const r = await runAttach(page, mode, 3000);
        info.annotations.push({ type: 'attach', description: JSON.stringify(r) });
        console.log(`attach-${requested}-${mode} ${JSON.stringify(r)}`);
        expect(r.crowd.dressed).toBe(DRESSED);
        expect(r.crowd.files.failed).toBe(0);
        expect(errors).toEqual([]);
        // The goal of E-11d: behind a loading screen, nothing the player sees is over about 50 ms
        // (one frame of slack for a GC or a background tab tick).
        if (mode === 'loading') {
          expect(r.visible.frames).toBeGreaterThan(30);
          expect(r.visible.maxMs).toBeLessThan(100);
        }
      });
    }
  }
});
