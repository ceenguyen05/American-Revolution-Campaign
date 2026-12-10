import { expect, test, type Page } from '@playwright/test';
// Type-only: brings in the `window.__game` declaration.
import type {} from '../../src/core/test-hook';

interface FocusView {
  weights: Record<string, number>;
  rate: number;
  leader: string;
  phase: number;
  stance: string;
  speed: number;
  bodyYawDeg: number;
  turning: boolean;
  turns: number;
  footIk: boolean;
  foot: { errorCm: number; residualCm: number; pelvisCm: number } | null;
  lod: number;
  animTime: number;
  leftThigh: [number, number, number, number] | null;
  dir: Record<string, number> | null;
  warpDeg: number;
  override: string | null;
  seated: boolean;
}

interface PairView {
  kind: string;
  placeholder: boolean;
  phase: number;
  rate: number;
  speed: number;
  speedCap: number;
  phaseSpread: number;
  offsetErrorCm: number;
  members: Array<{ role: string; clip: string | null; time: number; weight: number }>;
}

interface AnimView {
  characters: number;
  updatedLastFrame: number;
  avgMs: number;
  perCharacterUs: number;
  lods: number[];
  mainDraws: number;
  seated: number;
  pairs: PairView[];
  focus: FocusView | null;
}

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('response', (r) => {
    if (r.status() >= 400) errors.push(`${r.status()} ${r.url()}`);
  });
  return errors;
}

const anim = (page: Page): Promise<AnimView | undefined> =>
  page.evaluate(() => window.__game!.state().sections.anim as AnimView | undefined);

/** Steps the sim, then waits until a rendered frame has posed the body for those steps. */
async function stepAndPose(page: Page, n: number): Promise<FocusView> {
  const before = (await anim(page))!.focus!.animTime;
  await page.evaluate((k) => window.__game!.step(k), n);
  await page.waitForFunction(
    (t) => {
      const f = (window.__game!.state().sections.anim as AnimView).focus!;
      return f.animTime >= t - 1e-3;
    },
    before + n / 60,
  );
  return (await anim(page))!.focus!;
}

const thighAngle = (a: number[], b: number[]): number => {
  const dot = Math.abs(a[0]! * b[0]! + a[1]! * b[1]! + a[2]! * b[2]! + a[3]! * b[3]!);
  return (2 * Math.acos(Math.min(1, dot)) * 180) / Math.PI;
};

test('the player body loads, idles, walks with the speed blend and turns in place', async ({
  page,
}) => {
  test.slow(); // heavy: a busy machine (parallel runs) needs the longer timeout
  const errors = watchErrors(page);
  await page.goto('/?scene=test&test=1&preset=low&renderer=webgl2');
  await page.waitForFunction(() => window.__game !== undefined);
  await page.evaluate(() => window.__game!.ready());
  await page.waitForFunction(
    () => (window.__game!.state().sections.anim as AnimView | undefined)?.focus != null,
    null,
    { timeout: 45_000 },
  );
  // Settle onto the ground, idle.
  let f = await stepAndPose(page, 30);
  expect(f.lod).toBe(0);
  expect(f.stance).toBe('stand');
  const idleName = f.leader;
  expect(f.weights[idleName]).toBeCloseTo(1, 2);
  expect(f.footIk).toBe(true);
  const idleThigh = f.leftThigh!;

  // Walk forward (2 m/s): the brisk walk (2.09 m/s) plays alone at a rate near 0.96.
  await page.evaluate(() => window.__game!.input([{ steps: 120, move: [0, 1] }]));
  f = await stepAndPose(page, 90);
  expect(f.speed).toBeGreaterThan(1.8);
  const moving = Object.keys(f.weights).filter((k) => k !== idleName);
  expect(moving.length).toBeGreaterThanOrEqual(1);
  expect(f.weights[idleName] ?? 0).toBeLessThan(0.01);
  expect(f.rate).toBeGreaterThan(0.75);
  expect(f.rate).toBeLessThan(1.6);
  const a = f.leftThigh!;
  const b = (await stepAndPose(page, 10)).leftThigh!;
  // The legs move between frames, and differ from the idle pose.
  expect(thighAngle(a, b)).toBeGreaterThan(1);
  expect(thighAngle(idleThigh, b)).toBeGreaterThan(1);
  // Foot IK keeps feet on the ground (flat test field: small corrections only).
  expect(f.foot!.residualCm).toBeLessThan(5);

  // Stop, then turn the view 90 degrees: the body stays, then turns in place once past 45.
  f = await stepAndPose(page, 120);
  const yaw0 = f.bodyYawDeg;
  const turns0 = f.turns;
  await page.evaluate(() => window.__game!.input([{ steps: 10, look: [3, 0] }]));
  f = await stepAndPose(page, 10); // 30 degrees: below the threshold
  expect(f.turns).toBe(turns0);
  expect(Math.abs(f.bodyYawDeg - yaw0)).toBeLessThan(1);
  await page.evaluate(() => window.__game!.input([{ steps: 20, look: [3, 0] }]));
  f = await stepAndPose(page, 20); // 90 degrees
  expect(f.turns).toBe(turns0 + 1);
  f = await stepAndPose(page, 60); // stop (read the pose after the wait, not the mid-turn one)
  expect(f.turning).toBe(false);
  const d = ((((f.bodyYawDeg - yaw0 - 90) % 360) + 540) % 360) - 180;
  expect(Math.abs(d)).toBeLessThan(4);

  // Crouch cross-fades to the crouch ladder.
  await page.evaluate(() => window.__game!.input([{ steps: 60, hold: ['crouch'] }]));
  f = await stepAndPose(page, 60);
  expect(f.stance).toBe('crouch');
  expect(f.leader).not.toBe(idleName);

  expect(errors).toEqual([]);
});

/** Loads the test scene with extra params and waits for the player body. */
async function openScene(page: Page, extra: string): Promise<void> {
  await page.goto(`/?scene=test&test=1&preset=low&renderer=webgl2${extra}`);
  await page.waitForFunction(() => window.__game !== undefined);
  await page.evaluate(() => window.__game!.ready());
  await page.waitForFunction(
    () => (window.__game!.state().sections.anim as AnimView | undefined)?.focus != null,
    null,
    { timeout: 45_000 },
  );
}

test('E-08b: strafes and backpedals pick the loco_dir loops by move direction', async ({
  page,
}) => {
  test.slow();
  const errors = watchErrors(page);
  await openScene(page, '');
  await stepAndPose(page, 30);
  // Strafe right: the right side-step plays, the body keeps facing the view.
  await page.evaluate(() => window.__game!.input([{ steps: 90, move: [1, 0] }]));
  let f = await stepAndPose(page, 80);
  expect(f.dir!.right).toBeGreaterThan(0.9);
  expect(f.weights.loco_walk_right ?? 0).toBeGreaterThan(0.5);
  expect(Math.abs(f.warpDeg)).toBeLessThan(10);
  await stepAndPose(page, 60); // stop
  // Backpedal.
  await page.evaluate(() => window.__game!.input([{ steps: 90, move: [0, -1] }]));
  f = await stepAndPose(page, 80);
  expect(f.dir!.bwd).toBeGreaterThan(0.9);
  expect(f.weights.loco_walk_bwd ?? 0).toBeGreaterThan(0.5);
  expect(errors).toEqual([]);
});

for (const kind of ['assist', 'carry'] as const) {
  test(`E-08b: the ${kind} pair stays in phase at its offset and caps the pace`, async ({
    page,
  }) => {
    test.slow();
    const errors = watchErrors(page);
    await openScene(page, `&pair=${kind}`);
    await page.waitForFunction(
      () => ((window.__game!.state().sections.anim as AnimView).pairs ?? []).length === 1,
    );
    await stepAndPose(page, 30);
    // Hold run and forward: the pace stays under the pair's cap.
    await page.evaluate(() => window.__game!.input([{ steps: 200, move: [0, 1], hold: ['run'] }]));
    const f = await stepAndPose(page, 150);
    const v = (await anim(page))!;
    const pair = v.pairs[0]!;
    expect(pair.kind).toBe(kind);
    expect(pair.placeholder).toBe(kind === 'carry');
    expect(f.override).toBe(`pair-${kind}`);
    expect(f.speed).toBeGreaterThan(0.3);
    // The cap is on the target velocity; the measured ground speed runs a few per cent over
    // it where the field slopes down (the controller's snap-down slides along the slope).
    // Uncapped, run would be 4.4 m/s.
    expect(f.speed).toBeLessThan(pair.speedCap * 1.15);
    expect(pair.rate).toBeGreaterThan(0.5);
    expect(pair.phaseSpread).toBeLessThan(0.002);
    expect(pair.offsetErrorCm).toBeLessThan(1);
    for (const m of pair.members) expect(m.weight).toBeCloseTo(1, 2);
    if (kind === 'assist') {
      expect(pair.members.map((m) => m.clip)).toEqual([
        'pair_assist_wounded',
        'pair_assist_helper',
      ]);
      expect(Math.abs(pair.members[0]!.time - pair.members[1]!.time)).toBeLessThan(0.002);
    }
    // Letting go lifts the cap and hands both back to locomotion.
    await page.evaluate(() => window.__game!.command('anim.pair', 'off'));
    const after = await stepAndPose(page, 10);
    expect(after.override).toBeNull();
    expect((await anim(page))!.pairs).toEqual([]);
    expect(errors).toEqual([]);
  });
}

test('E-08b: a mounted rider sits the horse seat and moves with it', async ({ page }) => {
  test.slow();
  const errors = watchErrors(page);
  await openScene(page, '&rider=1');
  await page.waitForFunction(
    () => (window.__game!.state().sections.anim as AnimView).seated === 1,
    null,
    {
      timeout: 30_000,
    },
  );
  type Rider = { seated: boolean; horse: { x: number; z: number } };
  const a = (await page.evaluate(() => window.__game!.command('anim.rider'))) as Rider;
  await stepAndPose(page, 60);
  const b = (await page.evaluate(() => window.__game!.command('anim.rider'))) as Rider;
  expect(a.seated && b.seated).toBe(true);
  expect(Math.hypot(b.horse.x - a.horse.x, b.horse.z - a.horse.z)).toBeGreaterThan(0.5);
  expect(errors).toEqual([]);
});

// E-08b real-GPU Low numbers: PW_GPU=1 only (off-screen headed window).
test.describe('E-08b paired and mounted animation on Low (PW_GPU=1)', () => {
  test.skip(process.env.PW_GPU !== '1', 'needs the hardware GPU (PW_GPU=1)');
  for (const backend of ['webgl2', 'webgpu'] as const) {
    test(`Low fps with the assisted walk and a rider on ${backend}`, async ({ page }, info) => {
      test.setTimeout(150_000);
      const sample = async (extra: string) => {
        await page.goto(`/?scene=test&test=1&autostep=1&preset=low&renderer=${backend}${extra}`);
        await page.waitForFunction(() => window.__game !== undefined);
        await page.evaluate(() => window.__game!.ready());
        await page.waitForFunction(
          () => (window.__game!.state().sections.anim as AnimView | undefined)?.focus != null,
          null,
          { timeout: 45_000 },
        );
        await page.waitForTimeout(2000);
        return page.evaluate(async () => {
          const g = window.__game!;
          type R = { framesRendered: number; drawCalls: number };
          const f0 = (g.state().sections.render as R).framesRendered;
          const t0 = performance.now();
          await new Promise((res) => setTimeout(res, 6000));
          const r = g.state().sections.render as R;
          const a = g.state().sections.anim as {
            characters: number;
            avgMs: number;
            seated: number;
            pairs: unknown[];
          };
          return {
            fps:
              Math.round(((r.framesRendered - f0) / ((performance.now() - t0) / 1000)) * 10) / 10,
            drawCalls: r.drawCalls,
            characters: a.characters,
            animMs: a.avgMs,
            seated: a.seated,
            pairs: a.pairs.length,
          };
        });
      };
      // Warm-up load: a fresh browser's first scene is still compiling pipelines (WebGPU).
      await sample('&pair=assist&rider=1');
      const base = await sample('');
      const paired = await sample('&pair=assist&rider=1');
      const result = { backend, base, paired };
      info.annotations.push({ type: 'perf', description: JSON.stringify(result) });
      console.log(`E-08b ${backend}: ${JSON.stringify(result)}`);
      expect(paired.pairs).toBe(1);
      expect(paired.seated).toBe(1);
      expect(paired.fps).toBeGreaterThanOrEqual(30);
    });
  }
});
