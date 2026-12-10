/**
 * Smoke test for the thin single-mission build (`npm run build:mission`, tools/build-mission.mjs).
 * Builds `fixture:sample` into its own temp dir, serves it on a free port with a tiny static server
 * (no Vite preview, no fixed port), and checks the mission reaches `play` and a choice can be
 * answered. Also checks that the normal `dist/` build carries nothing from the thin build.
 *
 * The real slice mission (default `a4-midnight-ride`, override with `MISSION_BUILD_ID=<mission-id>`) is also
 * built from src/missions/data and must reach `play`; skipped while src/missions/data/index.ts is absent.
 *
 * UI-01: the thin build runs the real mission UI (src/ui/mission). The fixture tests drive its
 * captions (two dialogues stacked, newer below), a scripted card, choice cards (key, click, timer,
 * close) and the outcome screen. The real mission is played through with injected world events:
 * captions, the checkpoint toast, objectives, a choice answered by key, segment and scripted cards,
 * and the outcome screen. Headless like every other spec (PW_GPU=1 parks the window off-screen).
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { expect, test, type Page } from '@playwright/test';
import { M10 } from '../../src/missions/data';
// Type-only: brings in the `window.__game` declaration.
import type {} from '../../src/core/test-hook';

const ROOT = resolve(import.meta.dirname, '..', '..');
const MIME: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.wasm': 'application/wasm',
  '.svg': 'image/svg+xml',
};

/**
 * Every build goes to its own temp directory (UI-07), never the shared dist-mission/, so parallel
 * Playwright workers and other tasks cannot empty each other's output. Removed in `afterAll`.
 */
const madeDirs: string[] = [];

function buildMission(id: string): string {
  const out = mkdtempSync(join(tmpdir(), `arc-mission-build-${id.replace(/\W+/g, '-')}-`));
  madeDirs.push(out);
  execFileSync(process.execPath, ['tools/build-mission.mjs', id, '--no-typecheck', '--out', out], {
    cwd: ROOT,
    stdio: 'pipe',
  });
  return out;
}

test.afterAll(() => {
  for (const dir of madeDirs.splice(0)) rmSync(dir, { recursive: true, force: true });
});

/** Serves a directory on an ephemeral port. */
async function serve(dir: string): Promise<{ server: Server; url: string }> {
  const server = createServer((req, res) => {
    const path = decodeURIComponent((req.url ?? '/').split('?')[0] ?? '/');
    const file = normalize(join(dir, path === '/' ? 'index.html' : path));
    if (!file.startsWith(dir + sep) || !existsSync(file) || !statSync(file).isFile()) {
      res.writeHead(404).end();
      return;
    }
    res.writeHead(200, { 'Content-Type': MIME[extname(file)] ?? 'application/octet-stream' });
    res.end(readFileSync(file));
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  return { server, url: `http://127.0.0.1:${(server.address() as AddressInfo).port}` };
}

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    // Failed fetches are judged by URL below (the console text has none).
    if (m.type() === 'error' && !m.text().startsWith('Failed to load resource')) {
      errors.push(m.text());
    }
  });
  page.on('response', (r) => {
    if (r.status() >= 400) {
      errors.push(`${r.status()} ${r.url()}`);
    }
  });
  page.on('pageerror', (e) => errors.push(e.message));
  return errors;
}

/** What `window.__mission` offers (tools/mission-build/entry.ts), as far as these tests use it. */
interface UiProbe {
  captions(lines: unknown[]): Promise<void>;
  showCard(card: unknown, kind: string, options?: unknown): Promise<void>;
  presentChoice(node: unknown, timer: number | null): Promise<string | null>;
  closeChoice(): void;
}
interface AudioProbeView {
  state: string;
  cuesFired: Array<{ cutscene: string; sound: string; at: number; elapsed: number }>;
  pendingCues: string[];
  requests: Array<{ sound: string; source: string; positional: boolean; result: string }>;
  music: {
    current: string | null;
    requests: Array<{ cue: string; source: string; result: string }>;
  };
}
interface MissionWin {
  __mission: { ui: UiProbe; choice(): unknown; result(): unknown; audio(): AudioProbeView | null };
  __capsSeen: string[];
}

const CARD = {
  date: { start: '1775-04-18', label: 'April 18, 1775' },
  place: { name: 'Charlestown Common', region: 'Massachusetts Bay' },
};

/** Records every caption text that shows up, so fast captions cannot slip past a poll. */
async function recordCaptions(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const seen: string[] = [];
    (window as unknown as MissionWin).__capsSeen = seen;
    const scan = (): void => {
      for (const n of document.querySelectorAll('[data-testid="caption"] .arc-cap__text')) {
        const t = n.textContent ?? '';
        if (t && !seen.includes(t)) seen.push(t);
      }
    };
    new MutationObserver(scan).observe(document, { subtree: true, childList: true });
  });
}

/** Steps the sim in small chunks until `done` holds; real time passes between chunks for the UI. */
async function stepUntil(
  page: Page,
  what: string,
  done: () => Promise<boolean>,
  timeoutMs = 40_000,
): Promise<void> {
  const t0 = Date.now();
  for (;;) {
    await page.evaluate(() => window.__game!.step(15));
    if (await done()) return;
    if (Date.now() - t0 > timeoutMs) throw new Error(`timed out waiting for: ${what}`);
    await page.waitForTimeout(50);
  }
}

/** `__game.state().sections` as far as the lock tests read them. */
interface LockView {
  locks: { move: boolean; fire: boolean; interact: boolean; look: boolean; pointer: boolean };
  musketLocked: boolean;
  musketPhase: string;
  musketShots: number;
  pointerLocked: boolean;
  hudShown: Record<string, boolean>;
}
const lockView = (page: Page): Promise<LockView> =>
  page.evaluate(() => {
    const sec = window.__game!.state().sections as Record<string, any>; // eslint-disable-line
    return {
      locks: sec['player'].locks,
      musketLocked: sec['musket'].locked,
      musketPhase: sec['musket'].phase,
      musketShots: sec['musket'].shots,
      pointerLocked: sec['player'].pointerLocked,
      hudShown: sec['hud']?.shown ?? {},
    };
  });
const musicProbe = (page: Page) =>
  page.evaluate(() => (window as unknown as MissionWin).__mission.audio()!.music);

const visible = (page: Page, testId: string) => async (): Promise<boolean> =>
  page.locator(`[data-testid="${testId}"]`).first().isVisible();

const inject = (page: Page, event: object): Promise<void> =>
  page.evaluate((e) => window.__game!.mission.inject(e as never), event);

async function openMission(page: Page, base: string, query: string): Promise<void> {
  await page.goto(`${base}/?${query}`);
  await page.waitForFunction(() => window.__game !== undefined);
  await page.evaluate(() => window.__game!.ready());
  await page.evaluate(() => window.__game!.step(2));
}

test.describe('thin single-mission build', () => {
  let server: Server | null = null;
  let url = '';

  test.beforeAll(async () => {
    test.setTimeout(180_000);
    const dir = buildMission('fixture:sample');
    ({ server, url } = await serve(dir));
  });
  test.afterAll(async () => {
    await new Promise<void>((done) => (server ? server.close(() => done()) : done()));
  });

  test('boots into the mission with no menus and answers a choice through __game.mission', async ({
    page,
  }) => {
    const errors = watchErrors(page);
    await page.goto(`${url}/?test=1&seed=7&skipIntro=1`);
    await page.waitForFunction(() => window.__game !== undefined);
    await page.evaluate(() => window.__game!.ready());

    // No title screen, no menus, no version footer.
    expect(await page.locator('.boot, .version-footer, [data-testid="version"]').count()).toBe(0);
    expect(await page.locator('canvas').count()).toBeGreaterThan(0);

    await page.evaluate(() => window.__game!.step(1));
    const s = await page.evaluate(() => window.__game!.mission.summary());
    expect((s as { phase: string }).phase).toBe('play');
    expect(await page.evaluate(() => window.__game!.mission.log().length)).toBeGreaterThan(0);

    // The real UI is on: the one active objective shows, and the choice is a card answered by key.
    await expect(page.locator('[data-testid="objective"]')).toHaveCount(1);
    await page.evaluate(() => {
      window.__game!.mission.inject({ type: 'enterZone', zone: 'z-road', who: 'player' });
      window.__game!.step(1);
    });
    await expect(page.locator('[data-testid="choice"]')).toBeVisible();
    expect(
      await page.evaluate(() => (window as unknown as MissionWin).__mission.choice()),
    ).toMatchObject({
      node: 'ch-patrol',
      options: ['ride', 'wait', 'inform'],
    });
    expect(await page.locator('[data-testid="choice-option"]').count()).toBe(3);
    await expect(page.locator('[data-testid="choice-timer"]')).toBeVisible();
    await page.keyboard.press('2'); // wait
    await page.evaluate(() => window.__game!.step(1));
    await expect(page.locator('[data-option="b"]')).toBeVisible();
    await page.locator('[data-option="b"]').click(); // pick with the mouse
    await page.evaluate(() => window.__game!.step(1));
    await expect(page.locator('[data-testid="choice"]')).toBeHidden();
    const result = await page.evaluate(() => window.__game!.mission.result());
    expect(result).toMatchObject({ outcome: 'pass' });
    const outcome = page.locator('[data-testid="outcome"]');
    await expect(outcome).toBeVisible();
    await expect(outcome).toContainText('The alarm spreads');
    await expect(page.locator('[data-testid="outcome-grade"]')).toBeVisible();
    await expect(page.locator('[data-testid="outcome-choice"]')).toHaveCount(2);
    await expect(outcome).toContainText('You lost time.');
    await expect(outcome).toContainText('The tavern woke the town.');
    expect(errors).toEqual([]);
  });

  test('real-time boot (no test hook) reaches play and exposes window.__mission', async ({
    page,
  }) => {
    const errors = watchErrors(page);
    await page.goto(`${url}/?skipIntro=1`);
    await page.waitForFunction(
      () => {
        const probe = (window as unknown as Record<string, unknown>)['__mission'] as
          { summary(): { phase?: string } } | undefined;
        return probe?.summary().phase === 'play';
      },
      undefined,
      { timeout: 30_000 },
    );
    expect(await page.evaluate(() => window.__game === undefined)).toBe(true);
    const id = await page.evaluate(
      () => (window as unknown as { __mission: { id: string } }).__mission.id,
    );
    expect(id).toBe('a4-sample-ride');
    await page.waitForTimeout(500);
    expect(errors).toEqual([]);
  });

  test('captions: two dialogues stack with the newer below, each resolves on its own', async ({
    page,
  }) => {
    const errors = watchErrors(page);
    await page.goto(`${url}/?skipIntro=1`);
    await page.waitForFunction(() => (window as unknown as MissionWin).__mission !== undefined);
    const resolved = await page.evaluate(() => {
      const ui = (window as unknown as MissionWin).__mission.ui;
      const log: string[] = [];
      const a = ui.captions([
        {
          speaker: 'friend',
          text: 'The signal is lit.',
          tone: 'determined',
          delivery: 'whisper',
          durationMs: 16000,
        },
      ]);
      void a.then(() => log.push('first'));
      const b = ui.captions([
        {
          speaker: 'player',
          text: 'Stand and answer!',
          tone: 'angry',
          delivery: 'shout',
          durationMs: 6000,
        },
        { speaker: 'narrator', text: 'A dog barked.', durationMs: 6000 },
      ]);
      void b.then(() => log.push('second'));
      (window as unknown as { __log: string[] }).__log = log;
      return Promise.resolve(true);
    });
    expect(resolved).toBe(true);
    const caps = page.locator('[data-testid="caption"]');
    await expect(caps).toHaveCount(2);
    // Older above, newer below.
    const boxes = await caps.evaluateAll((els) => els.map((e) => e.getBoundingClientRect().top));
    expect((boxes[0] ?? 0) < (boxes[1] ?? 0)).toBe(true);
    await expect(caps.nth(0)).toHaveAttribute('data-delivery', 'whisper');
    await expect(caps.nth(0)).toContainText('The signal is lit.');
    await expect(caps.nth(0)).toContainText('A friend');
    await expect(caps.nth(0)).toContainText('whispering, firmly');
    await expect(caps.nth(1)).toHaveAttribute('data-delivery', 'shout');
    await expect(caps.nth(1)).toContainText('You');
    // Caption text is large: at least 20 px at 1280x720 and up.
    const px = await caps.nth(0).evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
    expect(px).toBeGreaterThanOrEqual(20);
    // The second dialogue moves to its second line, then the second ends first.
    // (Lines are long enough that a loaded machine reads them before they expire: 6 s + 6 s < 16 s.)
    await expect(
      page.locator('[data-testid="caption"] .arc-cap__text', { hasText: 'A dog barked.' }),
    ).toBeVisible({ timeout: 15_000 }); // the first line holds 6 s, longer than the default 5 s
    await page.waitForFunction(
      () => (window as unknown as { __log: string[] }).__log.join() === 'second,first',
      undefined,
      { timeout: 30_000 },
    );
    await expect(caps).toHaveCount(0);
    expect(errors).toEqual([]);
  });

  test('scripted card shows date, place and text for its length, then resolves', async ({
    page,
  }) => {
    const errors = watchErrors(page);
    await page.goto(`${url}/?skipIntro=1`);
    await page.waitForFunction(() => (window as unknown as MissionWin).__mission !== undefined);
    await page.evaluate((card) => {
      const w = window as unknown as MissionWin & { __cardDone: boolean };
      w.__cardDone = false;
      void w.__mission.ui
        .showCard(card, 'scripted', { text: 'A horse waits, and so does a patrol.', seconds: 8 })
        .then(() => (w.__cardDone = true));
    }, CARD);
    const card = page.locator('[data-testid="card"]');
    await expect(card).toBeVisible();
    await expect(card).toHaveAttribute('data-kind', 'scripted');
    await expect(card).toContainText('April 18, 1775');
    await expect(card).toContainText('Charlestown Common');
    await expect(card).toContainText('Massachusetts Bay');
    await expect(card).toContainText('A horse waits, and so does a patrol.');
    expect(
      await page.evaluate(() => (window as unknown as { __cardDone: boolean }).__cardDone),
    ).toBe(false);
    await page.waitForFunction(
      () => (window as unknown as { __cardDone: boolean }).__cardDone,
      undefined,
      {
        timeout: 20_000,
      },
    );
    await expect(card).toBeHidden();
    expect(errors).toEqual([]);
  });

  test('choice card: key picks, click picks, timer hesitates, close dismisses without a result', async ({
    page,
  }) => {
    const errors = watchErrors(page);
    await page.goto(`${url}/?skipIntro=1`);
    await page.waitForFunction(() => (window as unknown as MissionWin).__mission !== undefined);
    const node = {
      id: 'ch-x',
      prompt: 'Which way?',
      options: [
        { id: 'a', label: 'North', tone: 'heroic', gradeWeight: 1, summary: 'n', do: [] },
        { id: 'b', label: 'South', tone: 'neutral', gradeWeight: 0, summary: 's', do: [] },
        { id: 'c', label: 'Stay', tone: 'dark', gradeWeight: -1, summary: 'x', do: [] },
      ],
      hesitate: { summary: 'h', gradeWeight: 0, do: [] },
    };
    const present = (timer: number | null) =>
      page.evaluate(
        ([n, t]) => {
          const w = window as unknown as { __r: unknown; __done: boolean } & MissionWin;
          w.__done = false;
          void w.__mission.ui.presentChoice(n, t as number | null).then((r) => {
            w.__r = r;
            w.__done = true;
          });
        },
        [node, timer] as const,
      );
    const answer = () =>
      page.waitForFunction(() => (window as unknown as { __done: boolean }).__done, undefined, {
        timeout: 10_000,
      });
    const got = () => page.evaluate(() => (window as unknown as { __r: unknown }).__r);
    const card = page.locator('[data-testid="choice"]');

    await present(null);
    await expect(card).toBeVisible();
    await expect(page.locator('[data-testid="choice-timer"]')).toHaveCount(0);
    await page.keyboard.press('3');
    await answer();
    expect(await got()).toBe('c');
    await expect(card).toBeHidden();

    await present(null);
    await page.locator('[data-option="a"]').click();
    await answer();
    expect(await got()).toBe('a');

    await present(1); // a 1 s timer runs out in real time: hesitate
    await expect(page.locator('[data-testid="choice-timer"]')).toBeVisible();
    await answer();
    expect(await got()).toBeNull();
    await expect(card).toBeHidden();

    await present(null); // closeChoice hides it and nothing resolves
    await expect(card).toBeVisible();
    await page.evaluate(() => (window as unknown as MissionWin).__mission.ui.closeChoice());
    await expect(card).toBeHidden();
    await page.waitForTimeout(300);
    expect(await page.evaluate(() => (window as unknown as { __done: boolean }).__done)).toBe(
      false,
    );
    expect(errors).toEqual([]);
  });

  test('music (INT-01): the choice cue plays with the card, the outcome cue with the end', async ({
    page,
  }) => {
    const errors = watchErrors(page);
    await openMission(page, url, 'test=1&seed=7&skipIntro=1');
    const before = await musicProbe(page);
    expect(before.current).toBeNull();
    expect(before.requests).toEqual([]);

    await inject(page, { type: 'enterZone', zone: 'z-road', who: 'player' });
    await page.evaluate(() => window.__game!.step(1));
    await expect(page.locator('[data-testid="choice"]')).toBeVisible();
    await page.evaluate(() => window.__game!.step(2)); // bus events are delivered on the step
    const open = await musicProbe(page);
    expect(open.current).toBe('choice');
    expect(open.requests.at(-1)).toMatchObject({ cue: 'choice', source: 'moment:choiceShown' });

    // Option 1 leads to a second card: a card on screen always has the cue.
    await page.keyboard.press('1');
    await page.evaluate(() => window.__game!.step(4));
    await expect(page.locator('[data-testid="choice"]')).toBeVisible();
    expect((await musicProbe(page)).current).toBe('choice');
    await page.keyboard.press('2');
    await page.evaluate(() => window.__game!.step(2));
    await expect(page.locator('[data-testid="outcome"]')).toBeVisible();

    const result = (await page.evaluate(() => window.__game!.mission.result())) as {
      kind: string;
      grade: string | null;
    };
    const cue = result.kind === 'pass' && result.grade !== 'D' ? 'outcome-good' : 'outcome-grim';
    const end = await musicProbe(page);
    expect(end.current).toBe(cue);
    expect(end.requests.at(-1)).toMatchObject({ cue, source: 'moment:outcome' });
    expect(errors).toEqual([]);
  });

  test('choice lock (INT-01): pointer freed and move and fire locked while a card is open; after the end the end lock holds and a click does nothing', async ({
    page,
  }) => {
    const errors = watchErrors(page);
    await openMission(page, url, 'test=1&seed=7&skipIntro=1');
    const free = await lockView(page);
    expect(free.locks).toMatchObject({ move: false, fire: false, pointer: false });
    expect(free.musketLocked).toBe(false);
    const phase0 = free.musketPhase;

    await inject(page, { type: 'enterZone', zone: 'z-road', who: 'player' });
    await page.evaluate(() => window.__game!.step(1));
    await expect(page.locator('[data-testid="choice"]')).toBeVisible();
    await page.waitForTimeout(150); // a few rendered frames for the HUD
    const open = await lockView(page);
    expect(open.locks).toMatchObject({
      move: true,
      fire: true,
      interact: true,
      look: true,
      pointer: true,
    });
    expect(open.musketLocked).toBe(true);
    // The HUD stays hidden for the whole card (no flicker through the lock changes).
    expect(Object.values(open.hudShown).some(Boolean)).toBe(false);

    // A click on the card picks and must not reach the musket.
    await page.locator('[data-option="ride"]').click();
    await page.evaluate(() => window.__game!.step(3));
    // Second card (the house) closes with the key.
    await expect(page.locator('[data-testid="choice"]')).toBeVisible();
    await page.keyboard.press('2');
    await page.evaluate(() => window.__game!.step(3));
    await page.waitForTimeout(150);
    const after = await lockView(page);
    // The second card ends the mission: the end lock (E-16) keeps move, fire, interact and look
    // locked and the cursor free for the outcome screen, which owns it.
    expect(after.locks).toMatchObject({
      move: true,
      fire: true,
      interact: true,
      look: true,
      pointer: true,
    });
    expect(after.musketLocked).toBe(true);
    expect(after.musketShots).toBe(0);
    expect(after.musketPhase).toBe(phase0);
    expect(Object.values(after.hudShown).some(Boolean)).toBe(false); // the outcome screen is up
    await expect(page.locator('[data-testid="outcome"]')).toBeVisible();

    // A click on the outcome screen neither takes the pointer nor reaches the musket.
    await page.mouse.click(200, 200);
    await page.evaluate(() => window.__game!.step(60));
    const click = await lockView(page);
    expect(click.pointerLocked).toBe(false);
    expect(click.locks).toMatchObject({ move: true, fire: true, pointer: true });
    expect(click.musketShots).toBe(0);
    expect(click.musketPhase).toBe(phase0);
    expect(errors).toEqual([]);
  });

  test('readable at 1366x768 and 1920x1080 (captions, choice card and outcome fit the screen)', async ({
    page,
  }) => {
    await page.goto(`${url}/?skipIntro=1`);
    await page.waitForFunction(() => (window as unknown as MissionWin).__mission !== undefined);
    for (const [w, h] of [
      [1366, 768],
      [1920, 1080],
    ] as const) {
      await page.setViewportSize({ width: w, height: h });
      await page.evaluate(() => {
        const ui = (window as unknown as MissionWin).__mission.ui;
        void ui.captions([{ speaker: 'friend', text: 'Ride now.', durationMs: 60_000 }]);
        void ui.captions([{ speaker: 'player', text: 'I am going.', durationMs: 60_000 }]);
        void ui.presentChoice(
          {
            id: 'ch-fit',
            prompt: 'A long prompt that wraps across the card so the layout is exercised properly.',
            speaker: 'friend',
            options: [1, 2, 3, 4].map((i) => ({
              id: `o${i}`,
              label: `Option ${i} with a label long enough to wrap onto a second line`,
              detail: 'Some detail text.',
              tone: 'neutral',
              gradeWeight: 0,
              summary: 's',
              do: [],
            })),
            hesitate: { summary: 'h', gradeWeight: 0, do: [] },
          },
          15,
        );
      });
      const fits = await page.evaluate(() =>
        [
          ...document.querySelectorAll('[data-testid="choice-option"], [data-testid="caption"]'),
        ].every((e) => {
          const r = e.getBoundingClientRect();
          return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight;
        }),
      );
      expect(fits, `${w}x${h}`).toBe(true);
      const px = await page
        .locator('[data-testid="caption"]')
        .first()
        .evaluate((e) => parseFloat(getComputedStyle(e).fontSize));
      expect(px, `${w}x${h}`).toBeGreaterThanOrEqual(h === 768 ? 20 : 28);
      await page.evaluate(() => (window as unknown as MissionWin).__mission.ui.closeChoice());
    }
  });

  test('without skipIntro the intro cutscene holds the mission before play', async ({ page }) => {
    await page.goto(`${url}/?test=1&seed=7`);
    await page.waitForFunction(() => window.__game !== undefined);
    await page.evaluate(() => window.__game!.ready());
    await page.evaluate(() => window.__game!.step(60));
    const s = await page.evaluate(() => window.__game!.mission.state());
    expect(s?.elapsedSeconds).toBe(0);
    await page.evaluate(() => window.__game!.step(1200));
    const after = await page.evaluate(() => window.__game!.mission.state());
    expect(after?.elapsedSeconds ?? 0).toBeGreaterThan(0);
  });

  const realId = process.env['MISSION_BUILD_ID'] ?? 'a4-midnight-ride';
  const hasData = existsSync(join(ROOT, 'src', 'missions', 'data', 'index.ts'));
  const isM10 = realId === 'a4-midnight-ride';

  test.describe('the real slice mission', () => {
    let real: { server: Server; url: string } | null = null;
    test.beforeAll(async () => {
      if (!hasData) return;
      test.setTimeout(180_000);
      real = await serve(buildMission(realId));
    });
    test.afterAll(async () => {
      const r = real;
      if (r) await new Promise<void>((done) => r.server.close(() => done()));
    });

    test('boots to play', async ({ page }) => {
      test.skip(!hasData, 'src/missions/data/index.ts does not exist yet');
      const errors = watchErrors(page);
      await page.goto(`${real!.url}/?test=1&seed=7&skipIntro=1`);
      await page.waitForFunction(() => window.__game !== undefined);
      await page.evaluate(() => window.__game!.ready());
      await page.evaluate(() => window.__game!.step(2));
      const s = await page.evaluate(() => window.__game!.mission.summary());
      expect((s as { phase: string }).phase).toBe('play');
      expect(errors).toEqual([]);
    });

    test('plays to the outcome screen: captions, toast, objectives, a choice by key', async ({
      page,
    }) => {
      test.skip(!hasData || !isM10, 'scripted against a4-midnight-ride');
      test.setTimeout(120_000);
      const errors = watchErrors(page);
      await recordCaptions(page);
      await openMission(page, real!.url, 'test=1&seed=7&skipIntro=1&captionSpeed=6');

      // Start: the first objective is up and the start checkpoint toast shows.
      await expect(
        page.locator('[data-testid="objective"][data-optional="false"]').first(),
      ).toContainText('Reach the boat');
      await stepUntil(page, 'checkpoint toast', visible(page, 'checkpoint-toast'));

      // A friend at the door, then the boat: captions play and the objectives move on.
      await inject(page, { type: 'interact', target: 'friend' });
      await stepUntil(page, 'first caption', async () =>
        (await page.evaluate(() => (window as unknown as MissionWin).__capsSeen)).includes(
          M10.dialogue['a-signal']![0]!.text,
        ),
      );
      await inject(page, { type: 'interact', target: 'm-revere-door' });
      await inject(page, { type: 'enterZone', zone: 'z-boat', who: 'player' });
      await stepUntil(page, 'crossing objective', async () =>
        (await page.locator('[data-testid="objective"]').allTextContents()).some((t) =>
          t.includes('Cross the Charles'),
        ),
      );
      await expect(
        page.locator('[data-testid="objective"][data-state="complete"]').first(),
      ).toContainText('Reach the boat');

      // The first choice: the card shows the node's prompt and options, key 4 answers it.
      await inject(page, { type: 'enterZone', zone: 'z-n1-trigger', who: 'player' });
      await stepUntil(page, 'choice card', visible(page, 'choice'));
      const n1 = M10.choices.find((c) => c.id === 'n1-somerset')!;
      await expect(page.locator('[data-testid="choice"]')).toContainText(n1.prompt);
      await expect(page.locator('[data-testid="choice-option"]')).toHaveCount(n1.options.length);
      await expect(page.locator('[data-testid="choice-timer"]')).toBeVisible();
      expect((await musicProbe(page)).current).toBe('choice');
      expect((await lockView(page)).locks).toMatchObject({ move: true, fire: true, pointer: true });
      await page.keyboard.press('4'); // ask for a pass: the ride ends
      await stepUntil(page, 'outcome screen', visible(page, 'outcome'));
      // A different history: the grim outcome cue.
      expect((await musicProbe(page)).current).toBe('outcome-grim');
      expect((await musicProbe(page)).requests.at(-1)).toMatchObject({
        cue: 'outcome-grim',
        source: 'moment:outcome',
      });
      const outcome = page.locator('[data-testid="outcome"]');
      await expect(outcome).toHaveAttribute('data-kind', 'whatif');
      await expect(outcome).toContainText('Revere in Irons');
      await expect(outcome).toContainText('You asked the ship for a pass. Revere never did.');
      await expect(outcome).toContainText(n1.options[3]!.summary);
      expect(await page.locator('[data-testid="outcome-grade"]').count()).toBe(0);
      const seen = await page.evaluate(() => (window as unknown as MissionWin).__capsSeen);
      expect(seen.length).toBeGreaterThan(3);
      expect(errors).toEqual([]);
    });

    test('music (INT-01): the choice cue gives way when an option is picked and the mission goes on', async ({
      page,
    }) => {
      test.skip(!hasData || !isM10, 'scripted against a4-midnight-ride');
      test.setTimeout(120_000);
      const errors = watchErrors(page);
      await openMission(page, real!.url, 'test=1&seed=7&skipIntro=1&captionSpeed=6');
      await inject(page, { type: 'interact', target: 'friend' });
      await inject(page, { type: 'interact', target: 'm-revere-door' });
      await inject(page, { type: 'enterZone', zone: 'z-boat', who: 'player' });
      await stepUntil(page, 'crossing objective', async () =>
        (await page.locator('[data-testid="objective"]').allTextContents()).some((t) =>
          t.includes('Cross the Charles'),
        ),
      );
      expect((await musicProbe(page)).current).not.toBe('choice');
      await inject(page, { type: 'enterZone', zone: 'z-n1-trigger', who: 'player' });
      await stepUntil(page, 'choice card', visible(page, 'choice'));
      const open = await musicProbe(page);
      expect(open.current).toBe('choice');
      expect(open.requests.at(-1)).toMatchObject({ cue: 'choice', source: 'moment:choiceShown' });
      expect((await lockView(page)).locks.pointer).toBe(true);

      await page.keyboard.press('1'); // east, slow and even: the mission goes on
      await stepUntil(
        page,
        'card closed',
        async () => !(await page.locator('[data-testid="choice"]').isVisible()),
      );
      expect((await musicProbe(page)).current).toBeNull(); // the cue is fading out
      const locks = (await lockView(page)).locks;
      expect(locks.pointer).toBe(false);
      expect(errors).toEqual([]);
    });

    test('audio (AU-01): the intro bell cue is scheduled 6 s into the cutscene, without real sound', async ({
      page,
    }) => {
      test.skip(!hasData || !isM10, 'scripted against a4-midnight-ride');
      const errors = watchErrors(page);
      await openMission(page, real!.url, 'test=1&seed=7');
      const audio = (): Promise<AudioProbeView> =>
        page.evaluate(() => (window as unknown as MissionWin).__mission.audio()!);
      const before = await audio();
      expect(before.cuesFired).toEqual([]);
      expect(before.pendingCues).toContain('c-intro:snd-bell-distant@6');
      // The hook reported the intro from inside mission.load: cues are queued before the first step.
      expect(before.pendingCues.length).toBeGreaterThan(0);
      // No gesture yet: nothing may sound, and the context does not exist.
      expect(before.state).toBe('idle');

      await page.evaluate(() => window.__game!.step(5 * 60));
      expect((await audio()).cuesFired).toEqual([]);
      await page.evaluate(() => window.__game!.step(1 * 60 + 10));
      const after = await audio();
      expect(after.cuesFired).toHaveLength(1);
      expect(after.cuesFired[0]).toMatchObject({
        cutscene: 'c-intro',
        sound: 'snd-bell-distant',
        at: 6,
      });
      expect(after.cuesFired[0]!.elapsed).toBeGreaterThanOrEqual(6 - 1e-6);
      expect(after.cuesFired[0]!.elapsed).toBeLessThan(6.1);
      expect(after.requests.at(-1)).toMatchObject({
        sound: 'snd-bell-distant',
        source: 'cue',
        positional: false,
      });

      // A click is the user gesture that creates the context (headless Chrome may or may not run it).
      await page.mouse.click(200, 200);
      await page.evaluate(() => window.__game!.step(2));
      expect((await audio()).state).not.toBe('idle');
      expect(errors).toEqual([]);
    });

    test('audio (AU-01): skipping the intro schedules no cues; ?audio=0 turns the system off', async ({
      page,
    }) => {
      test.slow(); // heavy: a busy machine (parallel runs) needs the longer timeout
      test.skip(!hasData || !isM10, 'scripted against a4-midnight-ride');
      await openMission(page, real!.url, 'test=1&seed=7&skipIntro=1');
      const a = await page.evaluate(() => (window as unknown as MissionWin).__mission.audio()!);
      expect(a.pendingCues).toEqual([]);
      await page.goto(`${real!.url}/?test=1&seed=7&audio=0&skipIntro=1`);
      await page.waitForFunction(() => window.__game !== undefined);
      await page.evaluate(() => window.__game!.ready());
      expect(
        await page.evaluate(() => (window as unknown as MissionWin).__mission.audio()),
      ).toBeNull();
    });

    test('Blood and Gore (UI-07b): the gore flag and the horse get the setting, on by default, off when saved off', async ({
      page,
    }) => {
      test.slow();
      test.skip(!hasData || !isM10, 'scripted against a4-midnight-ride');
      const errors = watchErrors(page);
      // The engine-wide flag (E-17) and the horse's view of it, read together: null until the
      // lazily loaded horse system (which makes the flag) exists.
      const horseBlood = (): Promise<boolean | null> =>
        page.evaluate(() => {
          try {
            const horse = (window.__game!.command('horse', 'state') as { blood: boolean }).blood;
            const gore = (window.__game!.command('gore', 'state') as { blood: boolean }).blood;
            return horse === gore ? gore : null;
          } catch {
            return null; // no horse or gore command yet ("no command named ...")
          }
        });
      const settled = async (): Promise<boolean | null> => {
        // The horse chunk loads lazily: step until the command exists.
        const t0 = Date.now();
        for (;;) {
          await page.evaluate(() => window.__game!.step(5));
          const v = await horseBlood();
          if (v !== null || Date.now() - t0 > 30_000) return v;
          await page.waitForTimeout(100);
        }
      };

      await openMission(page, real!.url, 'test=1&seed=7&skipIntro=1');
      expect(await settled()).toBe(true); // default on

      // A saved Off reaches the horse system when the mission starts.
      await page.addInitScript(
        ([key]) => localStorage.setItem(key!, JSON.stringify({ bloodGore: false })),
        ['american-revolution-campaign:settings'],
      );
      await openMission(page, real!.url, 'test=1&seed=7&skipIntro=1');
      expect(await settled()).toBe(false);
      expect(errors).toEqual([]);
    });

    test('shows the segment card and the scripted Mark card', async ({ page }) => {
      test.skip(!hasData || !isM10, 'scripted against a4-midnight-ride');
      test.setTimeout(150_000);
      const errors = watchErrors(page);
      await openMission(page, real!.url, 'test=1&seed=7&skipIntro=1&captionSpeed=6');
      const hereIs = (zone: string) => inject(page, { type: 'enterZone', zone, who: 'player' });

      await inject(page, { type: 'interact', target: 'friend' });
      await inject(page, { type: 'interact', target: 'm-revere-door' });
      await hereIs('z-boat');
      await stepUntil(page, 'boat done', async () =>
        (await page.locator('[data-testid="objective"]').allTextContents()).some((t) =>
          t.includes('Cross the Charles'),
        ),
      );
      await hereIs('z-n1-trigger');
      await stepUntil(page, 'first choice', visible(page, 'choice'));
      await page.keyboard.press('1'); // east, slow and even (historical)
      await hereIs('z-charlestown-landing');
      await stepUntil(page, 'landing done', async () =>
        (await page.locator('[data-testid="objective"]').allTextContents()).some((t) =>
          t.includes('horse'),
        ),
      );
      await hereIs('z-larkin');
      await inject(page, { type: 'playerMounted', mounted: true });
      await hereIs('z-charlestown-road');

      // Stage handoff, then the segment card for the Neck.
      const card = page.locator('[data-testid="card"]');
      await stepUntil(
        page,
        'segment card',
        async () =>
          (await card.isVisible()) &&
          ((await card.textContent()) ?? '').includes('Charlestown Neck'),
      );
      await expect(card).toHaveAttribute('data-kind', 'segment');
      await expect(card).toContainText('April 18, 1775, about eleven at night');

      // R1: the Neck choice, then the exit while mounted shows the scripted Mark card.
      await stepUntil(page, 'segment card gone', async () => card.isHidden(), 30_000);
      await hereIs('z-neck-trigger');
      await stepUntil(page, 'neck choice', visible(page, 'choice'));
      await page.keyboard.press('1'); // wheel and ride hard
      await hereIs('z-r1-exit');
      await stepUntil(
        page,
        'scripted card',
        async () =>
          (await card.isVisible()) && (await card.getAttribute('data-kind')) === 'scripted',
        30_000,
      );
      await expect(card).toContainText('April 18, 1775');
      await expect(card).toContainText('Charlestown Common');
      expect(errors).toEqual([]);
    });
  });
});

test('the normal build carries nothing from the thin build', () => {
  const dist = join(ROOT, 'dist');
  test.skip(!existsSync(dist), 'dist/ missing; run npm run build first');
  const files = (function walk(d: string): string[] {
    return readdirSync(d).flatMap((n) => {
      const p = join(d, n);
      return statSync(p).isDirectory() ? walk(p) : [p];
    });
  })(dist);
  expect(files.some((f) => f.endsWith('mission-build.json'))).toBe(false);
  for (const f of files.filter((f) => f.endsWith('.js') || f.endsWith('.html'))) {
    const text = readFileSync(f, 'utf8');
    expect(text, f).not.toContain('virtual:mission-def');
    expect(text, f).not.toContain('a4-sample-ride');
  }
});

// D-31 (ADR 0015): the main build is a player build. The mission probe exists there only with
// `?test=1`; the thin build (a test build) keeps it always.
test.describe('mission probe in the main build', () => {
  const MAIN = 'preset=low&renderer=webgl2&skipIntro=1&mission=a4-midnight-ride';
  const probeId = (page: Page): Promise<string | null> =>
    page.evaluate(
      () => (window as unknown as { __mission?: { id: string } }).__mission?.id ?? null,
    );

  test('no window.__mission without ?test=1', async ({ page }) => {
    const errors = watchErrors(page);
    await page.goto(`/?${MAIN}`);
    // The mission is up once its HUD is mounted (the probe would follow within the same boot).
    await page.getByTestId('hud').waitFor({ state: 'attached', timeout: 60_000 });
    await page.waitForTimeout(2000);
    expect(await probeId(page)).toBeNull();
    expect(await page.evaluate(() => (window as unknown as { __game?: unknown }).__game)).toBe(
      undefined,
    );
    expect(errors.filter((e) => !e.includes('/dev-assets/') && !e.includes('/packs/'))).toEqual([]);
  });

  test('window.__mission is present with ?test=1', async ({ page }) => {
    await page.goto(`/?${MAIN}&test=1&autostep=1`);
    await page.waitForFunction(
      () => (window as unknown as { __mission?: unknown }).__mission !== undefined,
      null,
      { timeout: 60_000 },
    );
    expect(await probeId(page)).toBe('a4-midnight-ride');
  });
});
