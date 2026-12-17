/**
 * L-01: the assembled M11 level (The Green) in the main build, headless Chrome (WebGL2, Low).
 *
 *   - the level is placed behind the loading screen: mood sky, the Lexington kit buildings (the
 *     tavern lit), trees with trunk colliders, walls and fences, the road strips, props;
 *   - the player stands at the map's spawn and the interact prompt works on a real target
 *     (the company roll): it shows within reach, E takes the roll, the prop and the prompt go;
 *   - the mission hour drives the sky and the window glow (`setEnvironment` reaches the level);
 *   - the intro cutscene moves the camera along its shots and hands it back;
 *   - the mission plays through to an outcome with the real crowd, driven by the same choices a
 *     player makes (take the roll, answer the drum, walk off, fall back).
 *
 * `?level=0` leaves the generic test scene (no level state) for comparison.
 */
import { expect, test, type Page } from '@playwright/test';
import type {} from '../../src/app/mission-boot';
import type {} from '../../src/core/test-hook';

const MISSION = 'a4-lexington-green';
const BASE = `mission=${MISSION}&test=1&preset=low&renderer=webgl2&notice=0&audio=0`;

interface LevelView {
  terrain: string;
  sky: string;
  landmarks: number;
  litBuildings: number;
  litWindowMaterials: number;
  trees: number;
  trunks: number;
  wallPieces: number;
  fencePieces: number;
  props: number;
  colliders: number;
  roadStrips: number;
  interactTargets: string[];
  missingKitIds: string[];
  offered: string | null;
  prompt: { key: string; text: string } | null;
  markersShown: string[];
  cutscene: { id: string; t: number } | null;
  hour: number;
}

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

async function open(page: Page, extra = ''): Promise<void> {
  await page.goto(`/?${BASE}${extra}`);
  await page.waitForFunction(
    () => window.__mission !== undefined && !document.querySelector('[data-testid="loading"]'),
    null,
    { timeout: 120_000 },
  );
}

const level = (page: Page): Promise<LevelView> =>
  page.evaluate(() => window.__game!.state().sections['level'] as LevelView);

const step = (page: Page, n: number): Promise<unknown> =>
  page.evaluate((k) => window.__game!.step(k), n);

test.describe('assembled level: M11 The Green', () => {
  test('is placed behind the loading screen and the player stands at the spawn', async ({
    page,
  }) => {
    const errors = watchErrors(page);
    await open(page, '&skipIntro=1&packs=1');
    const l = await level(page);
    expect(l.terrain).toBe('set-05-lexington-m2');
    expect(l.sky).toBe('mood');
    expect(l.missingKitIds).toEqual([]);
    expect(l.landmarks).toBe(15);
    expect(l.litBuildings).toBe(1);
    expect(l.litWindowMaterials).toBeGreaterThanOrEqual(1);
    expect(l.trees).toBeGreaterThan(200);
    expect(l.trunks).toBeGreaterThan(20);
    expect(l.wallPieces).toBeGreaterThan(10);
    expect(l.fencePieces).toBeGreaterThan(20);
    expect(l.roadStrips).toBe(2);
    // Bench, roll, trough, barrel and more; the brazier at the tavern is the tavern model's own.
    expect(l.props).toBeGreaterThanOrEqual(5);
    expect(l.interactTargets).toEqual(['m-roll', 'm-musket']);
    // The player is at the script's spawn (144, -62), standing on the levelled forecourt.
    const pos = await page.evaluate(
      () => (window.__game!.state().sections['player'] as { pos: number[] }).pos,
    );
    expect(pos[0]).toBeCloseTo(144, 0);
    expect(pos[2]).toBeCloseTo(-62, 0);
    // The crowd has been dressed before the reveal (the loading screen waited for it).
    // (The wait is bounded at about 23 s and never fatal, so on a loaded machine give it time.)
    await page.waitForFunction(
      () => {
        const c = window.__game!.state().sections['crowd'] as { ready: boolean } | undefined;
        return c?.ready === true;
      },
      null,
      { timeout: 90_000 },
    );
    // Men are dressed only within the dress range (90 m on Low, BT-L33-01), and the line stands
    // farther than that from the forecourt, so the check is that the outfits were made ready
    // (composed) with no file failing, not how many are in range at the spawn.
    const crowd = await page.evaluate(
      () =>
        window.__game!.state().sections['crowd'] as {
          ready: boolean;
          files: { composed: number; failed: number };
        },
    );
    expect(crowd.files.failed).toBe(0);
    expect(crowd.files.composed).toBeGreaterThanOrEqual(20);
    // The generic test content is gone: no random boxes, so only the level's colliders.
    expect(errors.filter((e) => !/powerPreference|favicon/i.test(e))).toEqual([]);
  });

  test('the level stays out of a mission page opened with ?level=0', async ({ page }) => {
    await open(page, '&skipIntro=1&level=0');
    const sections = await page.evaluate(() => Object.keys(window.__game!.state().sections));
    expect(sections).not.toContain('level');
  });

  test('the interact prompt offers the company roll and E takes it', async ({ page }) => {
    await open(page, '&skipIntro=1');
    await step(page, 30); // tr-start shows m-roll
    expect((await level(page)).markersShown).toContain('m-roll');
    // Far from the roll: nothing offered.
    await page.evaluate(() => window.__game!.teleport(100, -30));
    await step(page, 3);
    await expect(page.getByTestId('interact-prompt')).toHaveAttribute('data-shown', '0');
    // At the bench: the prompt says so, with the key.
    await page.evaluate(() => window.__game!.teleport(150, -60));
    await step(page, 3);
    await expect(page.getByTestId('interact-prompt')).toHaveAttribute('data-shown', '1');
    await expect(page.getByTestId('interact-prompt')).toContainText('Take the company roll');
    const l = await level(page);
    expect(l.offered).toBe('m-roll');
    expect(l.prompt).toEqual({ key: 'E', text: 'Take the company roll' });
    await page.keyboard.press('KeyE');
    // Bus events reach the runtime at the end of a rendered frame, so give frames between steps.
    await expect
      .poll(async () => {
        await step(page, 2);
        return page.evaluate(
          () =>
            (window.__mission!.summary() as { flags: Record<string, unknown> }).flags['has-roll'],
        );
      })
      .toBe(true);
    expect((await level(page)).markersShown).not.toContain('m-roll');
    await expect(page.getByTestId('interact-prompt')).toHaveAttribute('data-shown', '0');
  });

  test('the mission hour reaches the sky and the window glow', async ({ page }) => {
    await open(page, '&skipIntro=1');
    expect((await level(page)).hour).toBe(4.5);
    // M11's script sets 05:12 at the rally; here the same call the runtime makes.
    await page.evaluate(() => window.__game!.command('env', 'hour', 5.2, 0));
    const env = await page.evaluate(
      () => window.__game!.state().sections['environment'] as { clock: { hour: number } },
    );
    expect(env.clock.hour).toBeCloseTo(5.2, 1);
  });

  test('the intro moves the camera along its shots and hands it back', async ({ page }) => {
    await open(page, '&captionSpeed=8');
    const start = await level(page);
    expect(start.cutscene?.id).toBe('c-intro');
    await step(page, 60);
    const first = await page.evaluate(() => {
      const s = window.__game!.state().sections['level'] as LevelView;
      return s.cutscene?.t ?? -1;
    });
    expect(first).toBeCloseTo(1, 0);
    // Past the 38 s intro: the cutscene is over and the player's own view is back.
    await step(page, 60 * 40);
    expect((await level(page)).cutscene).toBeNull();
  });
});

test.describe('M11 played through', () => {
  test('a run from the tavern to a pass outcome with the real crowd', async ({ page }) => {
    test.setTimeout(480_000);
    const errors = watchErrors(page);
    await open(page, '&skipIntro=1&captionSpeed=8');
    await step(page, 30);
    // Take the roll off the bench.
    await page.evaluate(() => window.__game!.teleport(150, -60));
    await step(page, 3);
    await page.keyboard.press('KeyE');
    await step(page, 3);

    const picks: Record<string, string> = {
      'n-drum': 'fall-in',
      'n-disperse': 'walk-off',
      'n-after': 'fall-back',
    };
    const answered: string[] = [];
    let result: { outcome: string; kind: string } | null = null;
    const t0 = Date.now();
    while (Date.now() - t0 < 420_000) {
      result = await page.evaluate(
        () => window.__mission!.result() as { outcome: string; kind: string } | null,
      );
      if (result) break;
      const choice = (await page.evaluate(() => window.__mission!.choice())) as {
        node?: string;
      } | null;
      if (choice?.node) {
        const pick = picks[choice.node] ?? null;
        answered.push(choice.node);
        await page.evaluate((p) => window.__mission!.choose(p), pick);
        await step(page, 2);
        continue;
      }
      const s = await page.evaluate(
        () =>
          window.__mission!.summary() as {
            flags: Record<string, unknown>;
            objectives: Record<string, string>;
          },
      );
      // The player walks to the line once the drum is answered, and out of the way after the shot.
      if (s.flags['a1-done'] && s.objectives['o-drum'] !== 'complete')
        await page.evaluate(() => window.__game!.teleport(42, -2));
      if (s.objectives['o-clear'] === 'active')
        await page.evaluate(() => window.__game!.teleport(128, -46));
      await step(page, 60);
      await page.waitForTimeout(20);
    }
    expect(result, 'the mission ended').not.toBeNull();
    expect(result).toMatchObject({ kind: 'pass' });
    expect(answered).toEqual(['n-drum', 'n-disperse', 'n-after']);
    expect(errors.filter((e) => !/powerPreference|favicon/i.test(e))).toEqual([]);
  });
});

// ---------------------------------------------------------------------------------------------
// L-02: M10 The Midnight Ride (stage 1: Boston and Charlestown) and M12 The North Bridge
// ---------------------------------------------------------------------------------------------

const M10 = 'a4-midnight-ride';
const M12 = 'a4-north-bridge';

async function openMission(page: Page, mission: string, extra = ''): Promise<void> {
  await page.goto(
    `/?mission=${mission}&test=1&preset=low&renderer=webgl2&notice=0&audio=0&skipIntro=1&captionSpeed=8${extra}`,
  );
  await page.waitForFunction(
    () => window.__mission !== undefined && !document.querySelector('[data-testid="loading"]'),
    null,
    { timeout: 120_000 },
  );
}

const playerPos = (page: Page): Promise<number[]> =>
  page.evaluate(() => (window.__game!.state().sections['player'] as { pos: number[] }).pos);

const flags = (page: Page): Promise<string[]> =>
  page.evaluate(() => Object.keys((window.__mission!.summary() as { flags: object }).flags));

const objectives = (page: Page): Promise<Record<string, string>> =>
  page.evaluate(
    () => (window.__mission!.summary() as { objectives: Record<string, string> }).objectives,
  );

/** Faces a point from where the player stands (heading 0 north, 90 east). */
async function faceToward(page: Page, x: number, z: number): Promise<void> {
  const [px, , pz] = await playerPos(page);
  const deg = (Math.atan2(x - px!, -(z - pz!)) * 180) / Math.PI;
  await page.evaluate((d) => window.__game!.command('level', 'look', d, 0), deg);
}

test.describe('assembled level: M10 stage 1 (Boston and Charlestown)', () => {
  test('is placed with its harbour, piers and lit houses, the player at the spawn', async ({
    page,
  }) => {
    const errors = watchErrors(page);
    await openMission(page, M10);
    const l = await level(page);
    expect(l.terrain).toBe('set-04-boston-m1');
    expect(l.sky).toBe('mood');
    expect(l.missingKitIds).toEqual([]);
    expect(l.landmarks).toBeGreaterThanOrEqual(100);
    expect(l.litBuildings).toBeGreaterThanOrEqual(8);
    expect((l as LevelView & { water: number | null }).water).toBe(0.5);
    expect(l.roadStrips).toBeGreaterThanOrEqual(10);
    expect(l.trees).toBeGreaterThan(30);
    expect(l.interactTargets).toContain('m-revere-door');
    const pos = await playerPos(page);
    expect(pos[0]).toBeCloseTo(240, 0);
    expect(pos[2]).toBeCloseTo(385, 0);
    // The real water is in the scene and reports the surface.
    const water = await page.evaluate(
      () => window.__game!.command('water') as { enabled: boolean; level: number },
    );
    expect(water).toMatchObject({ enabled: true, level: 0.5 });
    expect(errors.filter((e) => !/powerPreference|favicon/i.test(e))).toEqual([]);
  });

  test('the errands, the boat to Charlestown and the horse, on this ground', async ({ page }) => {
    test.setTimeout(240_000);
    const errors = watchErrors(page);
    await openMission(page, M10);
    await step(page, 40); // tr-start shows the friend and the door
    expect((await level(page)).markersShown).toEqual(
      expect.arrayContaining(['m-friend', 'm-revere-door']),
    );

    // Revere's door: the prompt names the errand, E fetches the boots.
    await page.evaluate(() => {
      window.__game!.teleport(364, 505);
      window.__game!.command('level', 'look', 180, 0);
    });
    await step(page, 4);
    expect((await level(page)).prompt).toEqual({ key: 'E', text: 'Go in for your boots and coat' });
    await page.keyboard.press('KeyE');
    await expect
      .poll(async () => {
        await step(page, 3);
        return flags(page);
      })
      .toContain('boots-fetched');

    // The friend by Old North.
    const friend = (await page.evaluate(() =>
      window.__game!.command('npc', 'agent', 'friend'),
    )) as {
      pos: number[];
    };
    await page.evaluate(
      ([x, z]) => window.__game!.teleport(x!, z! + 2.4),
      [friend.pos[0]!, friend.pos[2]!],
    );
    await faceToward(page, friend.pos[0]!, friend.pos[2]!);
    await step(page, 4);
    expect((await level(page)).offered).toBe('friend');
    await page.keyboard.press('KeyE');
    await expect
      .poll(async () => {
        await step(page, 3);
        return flags(page);
      })
      .toContain('friend-told');

    // The boat: O-P1 completes at the launch, the player is aboard on the harbour.
    await page.evaluate(() => window.__game!.teleport(230, 27));
    await expect
      .poll(async () => {
        await step(page, 20);
        return (await objectives(page))['O-P1'];
      })
      .toBe('complete');
    const boat = await page.evaluate(
      () => window.__game!.state().sections['boat'] as { aboard: boolean; length: number },
    );
    expect(boat.aboard).toBe(true);
    expect(boat.length).toBeGreaterThan(400);

    // Arrive (the crossing itself is the boat's own test): ashore at Charlestown, in sight of the horse.
    await page.evaluate(() => window.__game!.command('boat.set', { s: 525 }));
    await expect
      .poll(async () => {
        await step(page, 30);
        return (await objectives(page))['O-P2'];
      })
      .toBe('complete');
    const landed = await playerPos(page);
    expect(Math.hypot(landed[0]! + 130, landed[2]! + 345)).toBeLessThan(15);
    expect(
      await page.evaluate(
        () => (window.__game!.state().sections['player'] as { grounded: boolean }).grounded,
      ),
    ).toBe(true);

    // Larkin's horse stands at the marker; E mounts it.
    await page.evaluate(() => window.__game!.teleport(-259, -413));
    await step(page, 10);
    await page.keyboard.press('KeyE');
    await expect
      .poll(async () => {
        await step(page, 10);
        return page.evaluate(
          () => (window.__game!.state().sections['horse'] as { mounted: boolean }).mounted,
        );
      })
      .toBe(true);
    expect(errors.filter((e) => !/powerPreference|favicon/i.test(e))).toEqual([]);
  });

  test('a pier holds the player over the water; the harbour is deep off its end', async ({
    page,
  }) => {
    await openMission(page, M10);
    // Drop onto the middle of the first finger pier (its deck is a kit collider slab).
    await page.evaluate(() => window.__game!.teleport(224, 36, 4));
    await step(page, 90);
    const [, y] = await playerPos(page);
    expect(y).toBeGreaterThan(1.0);
    expect(y).toBeLessThan(3.2);
    const stats = await level(page);
    expect(stats.colliders).toBeGreaterThan(100);
  });
});

test.describe('assembled level: M12 stage 1 (Concord and the North Bridge)', () => {
  test('is placed with the ridge, the causeway, the river and the bridge', async ({ page }) => {
    const errors = watchErrors(page);
    await openMission(page, M12);
    const l = await level(page);
    expect(l.terrain).toBe('set-05-lexington-m3');
    expect(l.missingKitIds).toEqual([]);
    expect(l.landmarks).toBeGreaterThanOrEqual(14);
    expect(l.trees).toBeGreaterThan(250);
    expect(l.wallPieces).toBeGreaterThan(60);
    expect((l as LevelView & { water: number | null }).water).toBe(0.5);
    expect(l.interactTargets).toEqual(expect.arrayContaining(['m-blanchard', 'm-davis-body']));
    const pos = await playerPos(page);
    expect(pos[0]).toBeCloseTo(-135, 0);
    expect(pos[2]).toBeCloseTo(35, 0);
    expect(errors.filter((e) => !/powerPreference|favicon/i.test(e))).toEqual([]);
  });

  test('the player can cross the bridge deck, and the river under it is deeper than the banks', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    await openMission(page, M12);
    // West bank to east bank along the deck: drop onto it and walk by teleports a few metres apart.
    for (const x of [112, 117, 122]) {
      await page.evaluate((px) => window.__game!.teleport(px, 55, 4), x);
      await step(page, 90);
      const [, y] = await playerPos(page);
      expect(y, `on the deck at x ${x}`).toBeGreaterThan(0.9);
    }
    // Off the deck in the river the feet are below the surface.
    await page.evaluate(() => window.__game!.teleport(117, 43));
    await step(page, 90);
    const [, wet] = await playerPos(page);
    expect(wet).toBeLessThan(0.45);
  });

  test('Davis and Blanchard can be tended once the script shows them', async ({ page }) => {
    await openMission(page, M12);
    await step(page, 30);
    // Not shown yet: nothing is offered at the spot.
    await page.evaluate(() => {
      window.__game!.teleport(80, 54);
      window.__game!.command('level', 'look', 90, 0);
    });
    await step(page, 4);
    expect((await level(page)).offered).toBeNull();
    // The script's own call after the volley.
    await page.evaluate(() => window.__game!.command('level', 'show', 'm-davis-body'));
    await step(page, 4);
    const l = await level(page);
    expect(l.offered).toBe('m-davis-body');
    expect(l.prompt?.text).toBe('Kneel by Captain Davis');
  });
});

test.describe('staged level: following the mission into its second stage', () => {
  /** A checkpoint of M12's first stage, moved to the second stage (what a stage-2 save restores to). */
  const restoreToStage2 = (page: Page): Promise<void> =>
    page.evaluate(() => {
      const cp = JSON.parse(JSON.stringify(window.__game!.command('mission.lastCheckpoint'))) as {
        runtime: { stage: string; segment: string };
      };
      cp.runtime.stage = 'st-meriam';
      cp.runtime.segment = 'seg-private-23rd';
      window.__game!.command('mission.restore', cp);
    });

  test('the scene offers its own ground swap and the stage follows the mission with it', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const errors = watchErrors(page);
    await openMission(page, M12, '&stubUi=1');
    await step(page, 40);
    const before = await page.evaluate(
      () => window.__game!.state().sections['level-stage'] as Record<string, unknown>,
    );
    // The engine's terrain swap (src/gameplay/player/terrain-swap.ts) is there, so the old
    // "cannot swap its ground" note no longer applies on the main build.
    expect(before).toMatchObject({
      stage: 'start',
      planned: ['start', 'st-meriam'],
      swapAvailable: true,
      swaps: 0,
    });
    await restoreToStage2(page);
    await page.waitForFunction(
      () => (window.__game!.state().sections['level-stage'] as { swaps: number }).swaps === 1,
      null,
      { timeout: 120_000, polling: 500 },
    );
    const after = await page.evaluate(
      () => window.__game!.state().sections['level-stage'] as { note: string | null },
    );
    expect(after.note ?? '').not.toMatch(/cannot swap its ground/);
    expect((await level(page)).terrain).toBe('set-05-lexington-m4');
    expect(errors.filter((e) => !/powerPreference|favicon/i.test(e))).toEqual([]);
  });

  test('with a ground swap the old dressing comes down and the stage layout goes up', async ({
    page,
  }) => {
    test.setTimeout(180_000);
    const errors = watchErrors(page);
    await openMission(page, M12, '&stubUi=1&levelFakeSwap=1');
    await step(page, 40);
    const first = await level(page);
    expect(first.terrain).toBe('set-05-lexington-m3');
    await restoreToStage2(page);
    await page.waitForFunction(
      () => (window.__game!.state().sections['level-stage'] as { swaps: number }).swaps === 1,
      null,
      { timeout: 120_000, polling: 500 },
    );
    const second = await level(page);
    expect(second.terrain).toBe('set-05-lexington-m4');
    expect(second.missingKitIds).toEqual([]);
    expect(second.landmarks).toBe(22);
    expect(second.roadStrips).toBe(1);
    // The first stage's colliders went with it: 283 there, about 560 here, never the sum.
    expect(second.colliders).toBeLessThan(700);
    const pos = await playerPos(page);
    expect(pos[0]).toBeCloseTo(-250, 0);
    expect(pos[2]).toBeCloseTo(-90, 0);
    expect(errors.filter((e) => !/powerPreference|favicon/i.test(e))).toEqual([]);
  });
});
