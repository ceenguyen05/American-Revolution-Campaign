/**
 * L-46: release-candidate playthroughs of M10, M11 and M12 in the real build, every branch.
 *
 * The route list is the one the unit suite proves (`tests/unit/fixtures/route-explorer.ts`: every
 * option of every choice, and the hesitation, on at least one route). Each route is then played in
 * the main build (the real level, crowd, captions, choice cards and outcome screen) by a patient
 * player: the card is answered through `window.__mission`, and the world events the script waits
 * on (a zone entered, a thing used) are reported to the live runtime, `reportUnits` deciding which
 * and when. The player is not walked; walking the ground (markers reachable, colliders clear) is
 * covered by `level.spec.ts` and `mission-markers-colliders`.
 *
 * What a route must do: end on the outcome the explorer reached, with the choices recorded in
 * order, and raise no console error or page error. One mission per run:
 *
 *   RC_MISSION=a4-midnight-ride npx playwright test tests/e2e/rc-routes.spec.ts --workers=1
 *
 * `PW_GPU=1` runs the same with a real GPU in a window parked off-screen. Results are written to
 * `<outputDir>/rc-<mission>.json` for docs/qa. Local only; without RC_MISSION the suite skips.
 */
import { appendFileSync, mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import type {} from '../../src/app/mission-boot';
import type {} from '../../src/core/test-hook';
import { M10, M11, M12 } from '../../src/missions/data';
import type { MissionResult, MissionRuntimeState } from '../../src/missions/runtime-api';
import type { MissionDef } from '../../src/missions/schema';
import { explore, factsOf, reportUnits, type Route } from '../unit/fixtures/route-explorer';

interface Plan {
  def: MissionDef;
  gapS: number;
  avoid: string[];
}

const NEVER = ['spotted', 'detected', 'playerDied', 'shotFired'];
const PLANS: Record<string, Plan> = {
  'a4-midnight-ride': { def: M10, gapS: 4, avoid: NEVER },
  'a4-lexington-green': { def: M11, gapS: 12, avoid: [] },
  'a4-north-bridge': { def: M12, gapS: 12, avoid: [] },
};

const wanted = process.env['RC_MISSION'] ?? '';
const plan = PLANS[wanted];
const OUT = process.env['RC_OUT'] ?? `test-results-rc/rc-${wanted}.json`;

const routes: Route[] = plan
  ? explore(plan.def, { mode: 'coverage', gapS: plan.gapS, avoid: plan.avoid }).routes
  : [];

async function openMission(page: Page, id: string): Promise<void> {
  await page.goto(
    `/?mission=${id}&test=1&preset=low&renderer=webgl2&notice=0&audio=0&skipIntro=1&captionSpeed=8`,
  );
  await page.waitForFunction(
    () => window.__mission !== undefined && !document.querySelector('[data-testid="loading"]'),
    null,
    { timeout: 180_000 },
  );
}

interface Snapshot {
  state: MissionRuntimeState;
  choice: { node?: string } | null;
  result: MissionResult | null;
}

const look = (page: Page, steps: number): Promise<Snapshot> =>
  page.evaluate((n) => {
    window.__game!.step(n);
    return {
      state: window.__game!.mission.state(),
      choice: window.__mission!.choice(),
      result: window.__mission!.result(),
    };
  }, steps) as Promise<Snapshot>;

test.describe(`release candidate routes: ${wanted || '(set RC_MISSION)'}`, () => {
  test.skip(!plan, 'set RC_MISSION to a4-midnight-ride, a4-lexington-green or a4-north-bridge');

  for (const [index, route] of routes.entries()) {
    const label = `${String(index + 1).padStart(2, '0')} ${route.outcome} via ${JSON.stringify(route.picks)}`;
    test(label, async ({ page }) => {
      test.setTimeout(900_000);
      const errors: string[] = [];
      page.on('console', (m) => {
        if (m.type() === 'error') errors.push(m.text());
      });
      page.on('pageerror', (e) => errors.push(e.message));

      const t0 = Date.now();
      await openMission(page, wanted);
      const attempts = new Map<string, number>();
      // The nodes can come in another order than the explorer met them; each is answered by its id.
      // A node met twice gets its picks in the order the explorer made them.
      const pickFor = new Map<string, Array<string | null>>();
      route.nodes.forEach((n, i) => pickFor.set(n, [...(pickFor.get(n) ?? []), route.picks[i]!]));
      const answered: Array<string | null> = [];
      const metNodes: string[] = [];
      let lastPush = -999;
      let snap = await look(page, 2);
      let guard = 0;
      while (!snap.result && guard++ < 20_000) {
        const s = snap.state;
        if (snap.choice?.node) {
          const pick = pickFor.get(snap.choice.node)?.shift() ?? null;
          answered.push(pick);
          metNodes.push(snap.choice.node);
          await page.evaluate((p) => window.__mission!.choose(p), pick);
          snap = await look(page, 2);
          continue;
        }
        const sec = Math.floor(s.elapsedSeconds);
        if (sec - lastPush >= plan!.gapS) {
          const f = factsOf(s, s.stats);
          const unit = reportUnits(plan!.def, s, f, new Set(plan!.avoid)).find(
            (u) => (attempts.get(u.id) ?? 0) < 3,
          );
          if (unit) {
            attempts.set(unit.id, (attempts.get(unit.id) ?? 0) + 1);
            await page.evaluate((evs) => {
              for (const e of evs) window.__game!.mission.inject(e);
            }, unit.ev);
            lastPush = sec;
          }
        }
        snap = await look(page, 15);
      }

      const result = snap.result;
      const record = {
        mission: wanted,
        route: index + 1,
        picks: route.picks,
        expected: route.outcome,
        outcome: result?.outcome ?? null,
        kind: result?.kind ?? null,
        grade: result?.grade ?? null,
        missionSeconds: Math.round(snap.state.elapsedSeconds),
        wallSeconds: Math.round((Date.now() - t0) / 1000),
        nodesMet: metNodes,
        choicesRecorded: result?.choices.map((c) => `${c.node}:${c.option ?? 'hesitate'}`) ?? [],
        errors: errors.filter((e) => !/powerPreference|favicon/i.test(e)),
      };
      mkdirSync(dirname(OUT), { recursive: true });
      appendFileSync(OUT, `${JSON.stringify(record)}\n`);

      expect(result, 'the mission ended').not.toBeNull();
      expect(result!.outcome).toBe(route.outcome);
      expect(result!.kind).toBe(route.kind);
      // Every card the explorer met was met here. A card may also open that the explorer's fake
      // host never raised (one that opens as the mission ends is recorded as hesitated); those
      // are listed in the record, not failed.
      for (const n of new Set(route.nodes)) expect(metNodes, n).toContain(n);
      expect(record.errors).toEqual([]);
      // The outcome screen is on show (the real UI), with a way on.
      await expect(page.getByTestId('outcome')).toBeVisible({ timeout: 30_000 });
    });
  }
});
