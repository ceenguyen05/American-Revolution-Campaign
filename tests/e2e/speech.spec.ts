import { expect, test, type Page } from '@playwright/test';
// Type-only: brings in the `window.__game` declaration.
import type {} from '../../src/core/test-hook';

// E-09: caption-timed silent speech on a hero face in the test scene. A line plays on the
// `talker` (2.5 m north of the spawn, facing it); the mesh's own morph influences must move
// during the caption, keep Σ vis_* ≤ 1, and return to 0 after it. A skip drops the face to
// neutral at once. With PW_GPU=1, Low frame rate with a line playing vs idle.

interface FaceView {
  id: string;
  active: boolean;
  lod: number;
  speaking: string | null;
  gaze: string;
  gazeAt: string | null;
  eyes: number;
  eyeYawDeg: number;
  eyePitchDeg: number;
  aimErrorDeg: number;
  targetYawDeg: number;
  targetPitchDeg: number;
  skips: number;
}

interface SpeechState {
  faces: number;
  live: number;
  avgMs: number;
  perLiveFaceUs: number;
}

interface RenderState {
  backend: 'webgpu' | 'webgl2' | null;
  framesRendered: number;
  rendererErrors: number;
  drawCalls: number;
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

const render = (page: Page): Promise<RenderState> =>
  page.evaluate(() => window.__game!.state().sections.render as RenderState);
const speech = (page: Page, op: string, ...args: unknown[]): Promise<unknown> =>
  page.evaluate(([o, a]) => window.__game!.command('speech', o, ...(a as unknown[])), [
    op,
    args,
  ] as const);
const face = (page: Page): Promise<FaceView> => speech(page, 'face', 'talker') as Promise<FaceView>;
const weights = (page: Page): Promise<Record<string, number>> =>
  speech(page, 'weights', 'talker') as Promise<Record<string, number>>;

async function frames(page: Page, n: number): Promise<void> {
  const f0 = (await render(page)).framesRendered;
  await page.waitForFunction(
    (target) => (window.__game!.state().sections.render as RenderState).framesRendered >= target,
    f0 + n,
    { timeout: 30_000 },
  );
}

/** Advances `n` fixed steps, then waits for a frame so the speech pass has run on them. */
async function step(page: Page, n: number): Promise<void> {
  await page.evaluate((k) => window.__game!.step(k), n);
  await frames(page, 2);
}

/** Camera 0.8 m south of the talker, about level with its eyes, looking north at its face. */
const TALK_CAM = 'cam=0,1.4,-1.7,0,-3';
const LINE = 'You there. Stand where you are. What is your business?';

async function open(page: Page, query: string): Promise<void> {
  await page.goto(`/?scene=test&test=1&talker=1&${query}`);
  await page.waitForFunction(() => window.__game !== undefined);
  await page.evaluate(() => window.__game!.ready());
  await page.waitForFunction(
    () => ((window.__game!.state().sections.speech as SpeechState | undefined)?.faces ?? 0) >= 2,
    null,
    { timeout: 90_000 },
  );
  await step(page, 10);
}

const vis = (w: Record<string, number>): number =>
  Object.entries(w)
    .filter(([k]) => k.startsWith('vis_'))
    .reduce((s, [, v]) => s + v, 0);
const nonZero = (w: Record<string, number>): string[] =>
  Object.entries(w)
    .filter(([, v]) => v !== 0)
    .map(([k]) => k);

for (const requested of ['webgl2', 'webgpu'] as const) {
  test(`talker mouths a caption line and rests after it, ${requested}`, async ({ page }, info) => {
    test.slow();
    const errors = watchErrors(page);
    await open(page, `preset=low&renderer=${requested}&${TALK_CAM}`);
    info.annotations.push({ type: 'backend', description: String((await render(page)).backend) });
    // Blinks off so "back to 0" is exact; blinks are tested in the unit suite.
    await speech(page, 'blink', false);
    await step(page, 2);
    let f = await face(page);
    expect(f.active).toBe(true);
    expect(f.lod).toBe(1);
    expect(f.eyes).toBe(2);
    expect(nonZero(await weights(page))).toEqual([]);

    const { durationMs } = (await speech(page, 'play', 'talker', LINE, 'angry')) as {
      durationMs: number;
    };
    expect(durationMs).toBe(Math.max(1500, 600 + LINE.length * 60));
    let maxVis = 0;
    let maxBrow = 0;
    let moving = 0;
    const seen = new Set<string>();
    const stepsTotal = Math.ceil(durationMs / (1000 / 60));
    for (let s = 0; s < stepsTotal - 6; s += 6) {
      await step(page, 6);
      const w = await weights(page);
      const v = vis(w);
      expect(v).toBeLessThanOrEqual(1 + 1e-3);
      if (v > 0.05) moving++;
      maxVis = Math.max(maxVis, v);
      maxBrow = Math.max(maxBrow, w['emo_browDown_L'] ?? 0);
      for (const [k, x] of Object.entries(w)) if (k.startsWith('vis_') && x > 0.2) seen.add(k);
      if (s === 60) await page.screenshot({ path: info.outputPath(`talk-${requested}.png`) });
    }
    expect(moving).toBeGreaterThan(8);
    expect(maxVis).toBeGreaterThan(0.4);
    expect(seen.size).toBeGreaterThanOrEqual(4);
    expect(maxBrow).toBeGreaterThan(0.2);
    // Near the player with nobody else talking: the talker looks at the camera.
    f = await face(page);
    info.annotations.push({ type: 'gaze', description: JSON.stringify(f) });
    console.log('gaze', JSON.stringify(f));
    expect(f.gaze).toBe('player');
    // The eyes turn toward the camera as far as the limits allow (saccades add up to 3 deg).
    const lim = ((await speech(page, 'state')) as { eyeLimits: Record<string, number> })
      .eyeLimits as { yawDeg: number; upDeg: number; downDeg: number };
    const clampTo = (v: number, lo: number, hi: number): number => Math.min(hi, Math.max(lo, v));
    expect(Math.abs(f.eyeYawDeg - clampTo(f.targetYawDeg, -lim.yawDeg, lim.yawDeg))).toBeLessThan(
      3.5,
    );
    expect(
      Math.abs(f.eyePitchDeg - clampTo(f.targetPitchDeg, -lim.downDeg, lim.upDeg)),
    ).toBeLessThan(2);
    expect(Math.abs(f.eyeYawDeg)).toBeLessThanOrEqual(lim.yawDeg + 1e-3);
    expect(f.eyePitchDeg).toBeLessThanOrEqual(lim.upDeg + 1e-3);

    // Past the end of the caption, plus the expression's ease out.
    await step(page, 6 + 40);
    expect(nonZero(await weights(page))).toEqual([]);
    expect((await face(page)).speaking).toBeNull();

    // A skip drops the face to neutral at once.
    await speech(page, 'play', 'talker', LINE, 'contempt');
    await step(page, 50);
    expect(nonZero(await weights(page)).length).toBeGreaterThan(0);
    expect(await speech(page, 'skip', 'talker')).toBe(1);
    await step(page, 1);
    expect(nonZero(await weights(page))).toEqual([]);
    expect((await face(page)).skips).toBe(1);

    // Gaze off: eyes back to straight ahead.
    await speech(page, 'gaze', false);
    await step(page, 20);
    f = await face(page);
    expect(f.gaze).toBe('ahead');
    expect(Math.abs(f.eyeYawDeg)).toBeLessThan(1);

    expect((await render(page)).rendererErrors).toBe(0);
    expect(errors).toEqual([]);
  });
}

test('pause freezes the face with the captions', async ({ page }) => {
  test.slow();
  const errors = watchErrors(page);
  await open(page, `preset=low&renderer=webgl2&${TALK_CAM}`);
  await speech(page, 'blink', false);
  await speech(page, 'play', 'talker', LINE, 'determined');
  await step(page, 40);
  const before = await weights(page);
  expect(vis(before) + (before['emo_mouthPress'] ?? 0)).toBeGreaterThan(0);
  await speech(page, 'pause', true);
  await step(page, 60);
  expect(await weights(page)).toEqual(before);
  await speech(page, 'pause', false);
  expect(errors).toEqual([]);
});

test('Low frame rate with a line playing vs idle (PW_GPU=1)', async ({ page }, info) => {
  test.skip(process.env.PW_GPU !== '1', 'needs the real GPU (PW_GPU=1, off-screen window)');
  test.slow();
  const sample = async (): Promise<{ fps: number; draws: number }> => {
    const f0 = (await render(page)).framesRendered;
    const t0 = Date.now();
    await page.waitForTimeout(6000);
    const r = await render(page);
    return { fps: ((r.framesRendered - f0) * 1000) / (Date.now() - t0), draws: r.drawCalls };
  };
  for (const requested of ['webgl2', 'webgpu'] as const) {
    // One step per frame (autostep); 40 crowd faces are bound but out of range or on LODs
    // without morphs, so they cost one distance check each.
    await page.goto(
      `/?scene=test&test=1&autostep=1&talker=1&animnpcs=40&preset=low&renderer=${requested}&${TALK_CAM}`,
    );
    await page.waitForFunction(
      () => ((window.__game?.state().sections.speech as SpeechState | undefined)?.faces ?? 0) >= 42,
      null,
      { timeout: 120_000 },
    );
    await page.waitForTimeout(3000);
    // Baseline: no face in range (the speech pass does its distance checks only).
    await speech(page, 'distance', 0);
    const off = await sample();
    await speech(page, 'distance', 8);
    const idle = await sample();
    const long = `${LINE} ${LINE} ${LINE} ${LINE} ${LINE}`;
    await speech(page, 'play', 'talker', long, 'angry');
    const talking = await sample();
    const s = (await page.evaluate(() => window.__game!.state().sections.speech)) as SpeechState;
    const line = `${requested}: off ${off.fps.toFixed(1)} fps / ${off.draws} draws, idle ${idle.fps.toFixed(1)} fps / ${idle.draws} draws, talking ${talking.fps.toFixed(1)} fps / ${talking.draws} draws, speech ${s.avgMs.toFixed(3)} ms (${s.live} live of ${s.faces}, ${s.perLiveFaceUs} us per live face)`;
    info.annotations.push({ type: 'perf', description: line });
    console.log(line);
    expect(talking.fps).toBeGreaterThan(30);
  }
});
