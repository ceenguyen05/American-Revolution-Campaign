import { expect, test, type Page } from '@playwright/test';
// Type-only: brings in the `window.__game` declaration.
import type {} from '../../src/core/test-hook';
import type { MissionDef } from '../../src/missions/schema';
import { M10, M12 } from '../../src/missions/data';
import { sampleMission } from '../unit/fixtures/sample-mission';

interface RenderState {
  framesRendered: number;
  drawCalls: number;
  triangles: number;
  backend: string;
}
interface NpcAgentView {
  id: string;
  alert: string;
  meter: number;
  pos: [number, number, number];
  headingDeg: number;
  seen: boolean;
}
interface NpcStateView {
  agents: number;
  spotted: string[];
  light: number;
  gait: string;
  stepUs: number;
  usPerNpc: number;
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

/** Loads a mission and steps until its NPC chunk is in (the `npc` command exists). */
async function loadWithNpcs(page: Page, def: MissionDef): Promise<void> {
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
    { timeout: 20_000, polling: 50 },
  );
}

const hasNpcCommand = (page: Page): Promise<boolean> =>
  page.evaluate(() => {
    try {
      window.__game!.command('npc', 'state');
      return true;
    } catch {
      return false;
    }
  });

/**
 * A night mission in the open ground south of the test scene's spawn: a British sentry at
 * (30, 30) guards `z-yard`, facing north (toward -z). Being spotted by it adds a detection
 * and counts `challenged` (data, not engine code).
 */
function sentryMission(): MissionDef {
  const m = sampleMission();
  delete m.role.mount;
  m.environment.startHour = 22;
  m.map.zones.push({ id: 'z-yard', shape: 'circle', center: { x: 30, y: 0, z: 22 }, radius: 8 });
  m.actors.push({
    id: 'sentry',
    name: 'A sentry',
    character: 'redcoat-sergeant',
    side: 'british',
    spawn: { position: { x: 30, y: 0, z: 30 }, headingDeg: 0 },
    behavior: 'guard:z-yard',
  });
  m.triggers.push({
    id: 'tr-spot',
    when: { kind: 'spotted', by: 'sentry' },
    repeat: true,
    do: [{ do: 'addDetection' }, { do: 'addFlag', flag: 'challenged', by: 1 }],
  });
  return m;
}

/** From 16 m north of the sentry, turn to face it and walk (or creep) toward it. */
async function approach(page: Page, crouch: boolean): Promise<void> {
  await page.evaluate((low) => {
    const g = window.__game!;
    g.teleport(30, 14);
    // Face south (heading 180) from wherever the last run left the view.
    const heading = (g.state().sections.player as { heading: number }).heading;
    const turn = ((((180 - heading) % 360) + 540) % 360) - 180;
    g.input([
      { steps: 60, look: [turn / 60, 0] },
      low ? { steps: 420, move: [0, 1], hold: ['crouch'] } : { steps: 240, move: [0, 1] },
      { steps: 300, move: [0, 0], hold: low ? ['crouch'] : [] },
    ]);
    g.step(low ? 780 : 600);
  }, crouch);
}

test('NPCs load only with a mission; walking into a sentry cone at night is spotted, creeping in the dark is not', async ({
  page,
}, info) => {
  const errors = watchErrors(page);
  await open(page, '&renderer=webgl2');
  expect(await hasNpcCommand(page)).toBe(false);

  await loadWithNpcs(page, sentryMission());
  await page.evaluate(() => window.__game!.command('npc', 'debug', true));
  await approach(page, false);
  const seen = await page.evaluate(() => {
    const g = window.__game!;
    const s = g.mission.state()!;
    return {
      detections: s.stats.detections,
      challenged: s.flags.challenged,
      sentry: g.command('npc', 'agent', 'sentry') as NpcAgentView,
      npc: g.state().sections.npc as NpcStateView,
      player: (g.state().sections.player as { pos: number[] }).pos,
    };
  });
  info.annotations.push({ type: 'walk', description: JSON.stringify(seen) });
  expect(seen.detections).toBeGreaterThanOrEqual(1);
  expect(seen.challenged).toBeGreaterThanOrEqual(1);
  expect(seen.npc.agents).toBe(2);
  expect(seen.npc.light).toBeLessThan(0.2);
  await page.screenshot({ path: info.outputPath('npc-cone.png') });

  // Fresh load: creep in crouched and stay low, about 8 m in front of it.
  await loadWithNpcs(page, sentryMission());
  await approach(page, true);
  const hidden = await page.evaluate(() => {
    const g = window.__game!;
    const s = g.mission.state()!;
    return {
      detections: s.stats.detections,
      sentry: g.command('npc', 'agent', 'sentry') as NpcAgentView,
      player: g.state().sections.player as { pos: number[]; crouched: boolean },
    };
  });
  info.annotations.push({ type: 'creep', description: JSON.stringify(hidden) });
  expect(hidden.player.crouched).toBe(true);
  expect(Math.hypot(hidden.player.pos[0]! - 30, hidden.player.pos[2]! - 30)).toBeLessThan(10);
  expect(hidden.detections).toBe(0);
  expect(hidden.sentry.alert).toBe('calm');
  expect(errors).toEqual([]);
});

test('M10 in the build: both street patrols walk their loops; the street challenge fires on a sighting, not on the zone (ADR 0020)', async ({
  page,
}, info) => {
  test.slow(); // heavy: a busy machine (parallel runs) needs the longer timeout
  const errors = watchErrors(page);
  await open(page, '&renderer=webgl2');
  await loadWithNpcs(page, M10);
  // The friend's corner near Old North, inside z-street-a, crouched and still. The body stands
  // there (so the position and ground height are real); the override only fixes its gait, as
  // the unit test does.
  const hidden = await page.evaluate(() => {
    const g = window.__game!;
    g.teleport(280, 245);
    g.command('npc', 'set', 'player', { speed: 0, crouched: true });
    const lead = () => g.command('npc', 'agent', 'g-patrol-1#0') as NpcAgentView;
    const before = lead();
    g.step(600);
    const after = lead();
    const s = g.mission.state()!;
    return {
      moved: Math.hypot(after.pos[0] - before.pos[0], after.pos[2] - before.pos[2]),
      zone: s.facts.zones['z-street-a'] ?? [],
      chA: s.flags['ch-a'],
      detections: s.stats.detections,
      npc: g.state().sections.npc as NpcStateView,
    };
  });
  info.annotations.push({ type: 'm10-hidden', description: JSON.stringify(hidden) });
  expect(hidden.moved).toBeGreaterThan(3);
  // Sharing the street with the patrol is not a challenge by itself.
  expect(hidden.zone).toEqual(expect.arrayContaining(['player', 'g-patrol-1']));
  expect(hidden.chA).toBeUndefined();
  expect(hidden.detections).toBe(0);
  expect(hidden.npc.agents).toBeGreaterThan(30);

  // Stand up and walk into the leader's path, 6 m ahead of it (at its ground height): a
  // sighting, so one challenge.
  const seen = await page.evaluate(() => {
    const g = window.__game!;
    const lead = g.command('npc', 'agent', 'g-patrol-1#0') as NpcAgentView;
    const h = (lead.headingDeg * Math.PI) / 180;
    g.command('npc', 'set', 'player', {
      x: lead.pos[0] + Math.sin(h) * 6,
      y: lead.pos[1],
      z: lead.pos[2] - Math.cos(h) * 6,
      speed: 1.8,
      crouched: false,
    });
    g.step(240);
    const s = g.mission.state()!;
    return {
      spotted: s.facts.spotted,
      chA: s.flags['ch-a'],
      detections: s.stats.detections,
      npc: g.state().sections.npc as NpcStateView,
    };
  });
  info.annotations.push({ type: 'm10-walker', description: JSON.stringify(seen) });
  expect(seen.spotted).toEqual(expect.arrayContaining(['g-patrol-1']));
  expect(seen.chA).toBe(true);
  expect(seen.detections).toBe(1);
  expect(seen.npc.spotted).toContain('g-patrol-1');
  expect(errors).toEqual([]);
});

// E-08c (ADR 0020 D11): M12's "carry Davis" is an explicit carry pair in the data.
test('M12 in the build: lifting Davis pairs the player and an Acton man, caps the pace, and the rally sets him down', async ({
  page,
}, info) => {
  test.slow();
  const errors = watchErrors(page);
  await open(page, '&renderer=webgl2');
  // The real script, plus one test trigger that opens o-davis as tr-guard-broken does (the
  // volley and the guard's break run on mission timers the test cannot inject).
  const def: MissionDef = {
    ...M12,
    triggers: [
      ...M12.triggers,
      {
        id: 'tr-test-davis-open',
        when: { kind: 'interact', target: 'test-open-davis' },
        do: [
          { do: 'setObjective', objective: 'o-davis', state: 'active' },
          { do: 'showMarker', marker: 'm-davis-body' },
        ],
      },
    ],
  };
  await loadWithNpcs(page, def);
  const lifted = await page.evaluate(() => {
    const g = window.__game!;
    g.teleport(82, 55);
    g.command('npc', 'casualty', 'davis', 'dead');
    // The Acton man close by, as he is after the fight at the bridge.
    g.command('npc', 'set', 'acton-1', { x: 85, z: 58 });
    g.mission.inject({ type: 'interact', target: 'test-open-davis' });
    g.step(2);
    g.mission.inject({ type: 'interact', target: 'm-davis-body' });
    g.step(2);
    const first = {
      pair: (g.state().sections.npc as { playerPair: unknown }).playerPair,
      limit: (g.state().sections.player as { speedLimit: number | null }).speedLimit,
      flag: g.mission.state()!.flags['davis-lifted'],
      objective: g.mission.state()!.objectives['o-davis'],
    };
    g.step(300);
    const npc = g.state().sections.npc as {
      playerPair: { formed: boolean } | null;
      pairs: Array<{ kind: string; actor: string; with: string[]; formed: boolean }>;
    };
    const davis = g.command('npc', 'agent', 'davis') as { pos: number[]; dead: boolean };
    const acton = g.command('npc', 'agent', 'acton-1') as { pair: string; pairLocked: boolean };
    const player = g.state().sections.player as { pos: number[] };
    return { first, npc, davis, acton, player };
  });
  info.annotations.push({ type: 'm12-carry', description: JSON.stringify(lifted) });
  expect(lifted.first.flag).toBe(true);
  expect(lifted.first.objective).toBe('active');
  expect(lifted.first.pair).toMatchObject({ id: 'davis', kind: 'carry', data: true });
  expect(lifted.first.limit).toBe(1);
  expect(lifted.npc.pairs).toEqual([
    { kind: 'carry', actor: 'davis', with: ['player', 'acton-1'], anchor: 'player', formed: true },
  ]);
  expect(lifted.acton).toMatchObject({ pair: 'carry', pairLocked: true });
  expect(lifted.davis.dead).toBe(true);
  // Davis rides between the bearers, about 0.85 m from the player and raised off the ground.
  const dx = lifted.davis.pos[0]! - lifted.player.pos[0]!;
  const dz = lifted.davis.pos[2]! - lifted.player.pos[2]!;
  expect(Math.hypot(dx, dz)).toBeCloseTo(0.85, 1);
  expect(lifted.davis.pos[1]! - lifted.player.pos[1]!).toBeGreaterThan(0.4);

  // At the Acton rally the optional objective completes and the pair ends.
  const rally = await page.evaluate(() => {
    const g = window.__game!;
    g.teleport(30, 38);
    g.step(30);
    return {
      objective: g.mission.state()!.objectives['o-davis'],
      pairs: (g.state().sections.npc as { pairs: unknown[] }).pairs,
      playerPair: (g.state().sections.npc as { playerPair: unknown }).playerPair,
      limit: (g.state().sections.player as { speedLimit: number | null }).speedLimit,
      log: (g.mission.log() as Array<{ text: string }>).map((e) => e.text),
    };
  });
  info.annotations.push({ type: 'm12-rally', description: JSON.stringify(rally) });
  expect(rally.objective).toBe('complete');
  expect(rally.pairs).toEqual([]);
  expect(rally.playerPair).toBeNull();
  expect(rally.limit).toBeNull();
  expect(rally.log).toContain('pair carry davis with player, acton-1');
  expect(rally.log).toContain('unpair davis');
  expect(errors).toEqual([]);
});

// Real-GPU cost per NPC: PW_GPU=1 only (off-screen headed window).
test.describe('NPCs on Low (PW_GPU=1)', () => {
  test.skip(process.env.PW_GPU !== '1', 'needs the hardware GPU (PW_GPU=1)');
  for (const requested of ['webgl2', 'webgpu'] as const) {
    test(`Low fps with M10's North End cast plus 40 sentries on ${requested}`, async ({
      page,
    }, info) => {
      test.setTimeout(120_000);
      const errors = watchErrors(page);
      await open(page, `&renderer=${requested}&autostep=1&body=0`);
      const sample = (): Promise<{
        fps: number;
        drawCalls: number;
        npcs: number;
        stepUs: number;
      }> =>
        page.evaluate(async () => {
          const read = (): RenderState => window.__game!.state().sections.render as RenderState;
          const f0 = read().framesRendered;
          const t0 = performance.now();
          await new Promise((res) => setTimeout(res, 6000));
          const r = read();
          let npcs = 0;
          let stepUs = 0;
          try {
            const n = window.__game!.command('npc', 'state') as NpcStateView;
            npcs = n.agents;
            stepUs = n.stepUs;
          } catch {
            // no mission yet
          }
          return {
            fps:
              Math.round(((r.framesRendered - f0) / ((performance.now() - t0) / 1000)) * 10) / 10,
            drawCalls: r.drawCalls,
            npcs,
            stepUs,
          };
        });
      // The North End, looking along the patrol streets, before and after the NPCs.
      await page.evaluate(() => window.__game!.teleport(300, 300));
      await page.waitForTimeout(2000);
      const base = await sample();
      await page.evaluate((d) => {
        window.__game!.mission.load(d, { skipIntro: true, autoHesitate: false });
      }, M10);
      await page.waitForFunction(() => {
        try {
          window.__game!.command('npc', 'state');
          return true;
        } catch {
          return false;
        }
      });
      await page.evaluate(() => window.__game!.command('npc', 'crowd', 40));
      await page.waitForTimeout(2000);
      const loaded = await sample();
      const bench = await page.evaluate(
        () =>
          window.__game!.command('npc', 'bench', 80, 5) as { usPerNpc: number; usPerStep: number },
      );
      const msPerNpc = loaded.npcs > 0 ? (1000 / loaded.fps - 1000 / base.fps) / loaded.npcs : 0;
      const result = {
        requested,
        base,
        loaded,
        bench,
        msPerNpc: Math.round(msPerNpc * 1000) / 1000,
      };
      info.annotations.push({ type: 'perf', description: JSON.stringify(result) });
      console.log(`NPC ${requested}: ${JSON.stringify(result)}`);
      await page.screenshot({ path: info.outputPath(`npc-${requested}.png`) });
      expect(loaded.fps).toBeGreaterThanOrEqual(30);
      expect(errors).toEqual([]);
    });
  }
});

test('the NPC world alone: microseconds per NPC (headless CPU)', async ({ page }, info) => {
  await open(page, '&renderer=webgl2');
  await loadWithNpcs(page, sentryMission());
  const bench = await page.evaluate(
    () => window.__game!.command('npc', 'bench', 80, 5) as { usPerNpc: number; usPerStep: number },
  );
  info.annotations.push({ type: 'bench', description: JSON.stringify(bench) });
  console.log(`NPC bench (headless): ${JSON.stringify(bench)}`);
  expect(bench.usPerNpc).toBeLessThan(40);
});
