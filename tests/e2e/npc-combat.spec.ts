import { expect, test, type Page } from '@playwright/test';
// Type-only: brings in the `window.__game` declaration.
import type {} from '../../src/core/test-hook';
import type { GroupDef, MissionDef } from '../../src/missions/schema';
import { sampleMission } from '../unit/fixtures/sample-mission';

/**
 * E-11b: NPC combat in the player test scene. A sub-division volleys at the player in
 * range; a bayonet charge breaks a militia line; the player's ball fells an NPC; and, with
 * PW_GPU=1, Low fps with an 80-man firefight on both backends. E-12a: the player faces the
 * firefight with a full smoke bank (48 puffs) a few metres ahead, so the smoke is on
 * screen, and WebGL2 must hold the Low floor with margin.
 */

interface RenderState {
  framesRendered: number;
  drawCalls: number;
  backend: string;
}
interface CombatView {
  alertness: number;
  health: number;
  playerDead: boolean;
  playerHits: number;
  shots: number;
  hits: number;
  balls: number;
}
interface UnitView {
  id: string;
  morale: string;
  stress: number;
  phase: string;
  anchor: [number, number];
}
interface AgentView {
  id: string;
  pos: [number, number, number];
  dead: boolean;
  down: boolean;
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

/**
 * The sample mission by day with the given groups on the open ground south of the spawn
 * (its own patrol spawns only on a choice, far away).
 */
function combatMission(groups: GroupDef[]): MissionDef {
  const m = sampleMission();
  delete m.role.mount;
  m.environment.startHour = 12;
  m.groups.push(...groups);
  m.map.markers.push({ id: 'm-mark', label: 'Mark', at: { x: 30, y: 0, z: 22 } });
  return m;
}

const npc = <T>(page: Page, op: string, ...args: unknown[]): Promise<T> =>
  page.evaluate(([o, a]) => window.__game!.command('npc', o as string, ...(a as unknown[])), [
    op,
    args,
  ] as const) as Promise<T>;

/** Turns the player to look at (x, y, z) from where he stands (yaw and pitch). */
async function face(page: Page, x: number, y: number, z: number): Promise<void> {
  await page.evaluate(
    ([tx, ty, tz]) => {
      const g = window.__game!;
      const p = g.state().sections.player as {
        heading: number;
        pitch: number;
        eyeHeight: number;
        pos: [number, number, number];
      };
      const dx = tx! - p.pos[0];
      const dz = tz! - p.pos[2];
      const want = (Math.atan2(dx, -dz) * 180) / Math.PI;
      const turn = ((((want - p.heading) % 360) + 540) % 360) - 180;
      const eye = p.pos[1] + p.eyeHeight;
      const pitch = (Math.atan2(ty! - eye, Math.hypot(dx, dz)) * 180) / Math.PI;
      g.input([{ steps: 30, look: [turn / 30, (pitch - p.pitch) / 30] }]);
    },
    [x, y, z],
  );
}

test('a sub-division volleys at the player in range; the balls strike him', async ({ page }) => {
  test.setTimeout(90_000);
  const errors = watchErrors(page);
  await open(page, '&renderer=webgl2');
  await loadWithNpcs(
    page,
    combatMission([
      {
        id: 'g-guard',
        side: 'british',
        unit: 'Test guard',
        character: 'redcoat-light-infantry',
        loadout: ['brown-bess-short'],
        count: 12,
        formation: 'line',
        spawn: { position: { x: 30, y: 0, z: 50 }, headingDeg: 0 },
        behavior: 'volley-by-subdivision',
      },
    ]),
  );
  await page.evaluate(() => window.__game!.teleport(30, 28));
  // Below combat alertness the order is a salute: one rolling round fired high, no balls.
  await page.evaluate(() => window.__game!.step(600));
  let c = await npc<CombatView>(page, 'combat');
  expect(c.shots).toBe(12);
  expect(c.playerHits).toBe(0);
  // Invulnerable, so the mission does not end on his death (wounds are unit-tested).
  await npc(page, 'god', true);
  // The HUD flashes the screen edge when he is struck; the flash is short, so watch for it.
  await page.evaluate(() => {
    const edge = document.querySelector<HTMLElement>('[data-testid="hud-hit"]')!;
    new MutationObserver(() => {
      if (edge.dataset['on'] === '1') edge.dataset['seen'] = '1';
    }).observe(edge, { attributeFilter: ['data-on'] });
  });
  await npc(page, 'alertness', 3);
  await page.evaluate(() => window.__game!.step(600));
  c = await npc<CombatView>(page, 'combat');
  expect(c.shots).toBeGreaterThanOrEqual(24);
  expect(c.playerHits).toBeGreaterThanOrEqual(1);
  const edge = page.getByTestId('hud-hit');
  await expect(edge).toHaveAttribute('data-seen', '1');
  await expect(edge).toHaveAttribute('data-on', '0');
  // The volleys puffed into the musket's smoke (the senses and the renderer see it).
  const puffs = await page.evaluate(
    () => (window.__game!.state().sections.musket as { smokePuffs: number }).smokePuffs,
  );
  expect(puffs).toBeGreaterThan(0);
  expect(errors).toEqual([]);
});

test('a bayonet charge breaks a militia line', async ({ page }) => {
  test.setTimeout(90_000);
  const errors = watchErrors(page);
  await open(page, '&renderer=webgl2');
  await loadWithNpcs(
    page,
    combatMission([
      {
        id: 'g-charge',
        side: 'british',
        unit: 'Test light infantry',
        character: 'redcoat-light-infantry',
        loadout: ['brown-bess-short', 'bayonet'],
        count: 12,
        formation: 'line',
        spawn: { position: { x: 30, y: 0, z: 85 }, headingDeg: 0 },
        behavior: 'charge-bayonet:m-mark',
      },
      {
        id: 'g-militia',
        side: 'patriot',
        unit: 'Test militia',
        character: 'militia-man',
        loadout: ['militia-musket'],
        count: 10,
        formation: 'line',
        spawn: { position: { x: 30, y: 0, z: 20 }, headingDeg: 180 },
        behavior: 'line-hold',
      },
    ]),
  );
  await page.evaluate(() => window.__game!.teleport(-20, 20));
  const before = await npc<UnitView>(page, 'unit', 'g-militia');
  expect(before.morale).toBe('steady');
  await page.evaluate(() => window.__game!.step(60 * 50));
  const after = await npc<UnitView>(page, 'unit', 'g-militia');
  expect(after.morale).toBe('broken');
  const charge = await npc<UnitView>(page, 'unit', 'g-charge');
  expect(['charge', 'arrived']).toContain(charge.phase);
  expect(errors).toEqual([]);
});

test("the player's ball fells an NPC", async ({ page }) => {
  test.setTimeout(90_000);
  const errors = watchErrors(page);
  await open(page, '&renderer=webgl2');
  await loadWithNpcs(
    page,
    combatMission([
      {
        id: 'g-target',
        side: 'british',
        unit: 'Test regular',
        character: 'redcoat-line-infantry',
        loadout: [],
        count: 1,
        formation: 'line',
        spawn: { position: { x: 30, y: 0, z: 20 }, headingDeg: 180 },
        behavior: 'idle',
      },
    ]),
  );
  await page.evaluate(() => window.__game!.teleport(30, 30));
  await page.evaluate(() => window.__game!.step(30));
  const t = await npc<AgentView>(page, 'agent', 'g-target#0');
  // At his chest (the ground falls toward him).
  await face(page, t.pos[0], t.pos[1] + 1.2, t.pos[2]);
  await page.evaluate(() => {
    const g = window.__game!;
    g.step(40);
    g.command('musket.hold', 'aim', true);
    g.step(60);
    g.command('musket.press', 'fire');
    g.step(60);
    g.command('musket.hold', 'aim', null);
  });
  const a = await npc<AgentView>(page, 'agent', 'g-target#0');
  const shot = await page.evaluate(
    () =>
      (window.__game!.state().sections.musket as { lastShot: { target: string | null } }).lastShot,
  );
  expect(a.dead || a.down).toBe(true);
  expect(shot.target).toBe('g-target');
  expect(errors).toEqual([]);
});

// E-19: the butt stroke on an empty piece, through the rebindable `melee` key (F).
test('the butt stroke strikes an NPC in reach with an empty piece', async ({ page }) => {
  test.setTimeout(90_000);
  const errors = watchErrors(page);
  await open(page, '&renderer=webgl2');
  await loadWithNpcs(
    page,
    combatMission([
      {
        id: 'g-target',
        side: 'british',
        unit: 'Test regular',
        character: 'redcoat-line-infantry',
        loadout: [],
        count: 1,
        formation: 'line',
        spawn: { position: { x: 30, y: 0, z: 20 }, headingDeg: 180 },
        behavior: 'idle',
      },
    ]),
  );
  await page.evaluate(() => window.__game!.teleport(30, 21.2));
  await page.evaluate(() => window.__game!.step(30));
  const t = await npc<AgentView>(page, 'agent', 'g-target#0');
  await face(page, t.pos[0], t.pos[1] + 1.2, t.pos[2]);
  const melee = await page.evaluate(() => {
    const g = window.__game!;
    g.step(40);
    g.command('musket.set', { loaded: false, rounds: 0 });
    g.input([{ steps: 2, hold: ['melee'] }]);
    g.step(60);
    return (g.state().sections.musket as { melee: { swings: number; hits: number } }).melee;
  });
  const a = await npc<AgentView & { drill: string }>(page, 'agent', 'g-target#0');
  const musket = await page.evaluate(
    () => window.__game!.state().sections.musket as { shots: number; rounds: number },
  );
  expect(melee.swings).toBe(1);
  expect(melee.hits).toBe(1);
  expect(a.dead || a.down || a.drill === 'stagger' || a.drill === 'none').toBe(true);
  expect(musket.shots).toBe(0);
  expect(musket.rounds).toBe(0);
  expect(errors).toEqual([]);
});

// Real-GPU Low numbers with a firefight: PW_GPU=1 only (off-screen headed window).
test.describe('NPC combat on Low (PW_GPU=1)', () => {
  test.skip(process.env.PW_GPU !== '1', 'needs the hardware GPU (PW_GPU=1)');
  for (const requested of ['webgl2', 'webgpu'] as const) {
    test(`Low fps with 80 men firing on ${requested}`, async ({ page }, info) => {
      test.setTimeout(150_000);
      const errors = watchErrors(page);
      await open(page, `&renderer=${requested}&autostep=1&body=0&gputime=1`);
      const sample = (): Promise<{
        fps: number;
        drawCalls: number;
        npcs: number;
        stepUs: number;
        shots: number;
        smoke: number;
        gpuMs: number | null;
        smokeInLayer: boolean;
      }> =>
        page.evaluate(async () => {
          const g = window.__game!;
          const read = (): RenderState => g.state().sections.render as RenderState;
          const f0 = read().framesRendered;
          const t0 = performance.now();
          await new Promise((res) => setTimeout(res, 6000));
          const r = read();
          const n = g.command('npc', 'state') as {
            agents: number;
            stepUs: number;
            combat: { shots: number };
          };
          return {
            fps:
              Math.round(((r.framesRendered - f0) / ((performance.now() - t0) / 1000)) * 10) / 10,
            drawCalls: r.drawCalls,
            npcs: n.agents,
            stepUs: n.stepUs,
            shots: n.combat.shots,
            smoke: (g.state().sections.musket as { smokePuffs: number }).smokePuffs,
            gpuMs: (r as RenderState & { gpuMs: number | null }).gpuMs,
            smokeInLayer: (g.command('musket.smokeLook') as { inLayer: boolean }).inLayer,
          };
        });
      await loadWithNpcs(page, combatMission([]));
      await page.evaluate(() => window.__game!.teleport(30, 0));
      // Face the firefight (it forms 25 m south of the player).
      const eye = await page.evaluate(() => {
        const p = window.__game!.state().sections.player as { pos: [number, number, number] };
        return p.pos[1] + 1.2;
      });
      await face(page, 30, eye - 1.5, 30);
      await page.waitForTimeout(2000);
      const base = await sample();
      // Two lines 50 m apart, 25 m in front of the player, firing at each other, and a full
      // bank of smoke 6 m ahead (the worst fill case: big puffs close to the camera).
      await npc(page, 'battle', 80, 50);
      await page.evaluate(() => window.__game!.command('musket.smokeBank', 48, 6));
      await page.waitForTimeout(3000);
      const loaded = await sample();
      const bench = await npc<{ usPerStep: number; usPerNpc: number }>(page, 'benchBattle', 80, 5);
      const result = { requested, base, loaded, bench };
      info.annotations.push({ type: 'perf', description: JSON.stringify(result) });
      console.log(`NPC combat ${requested}: ${JSON.stringify(result)}`);
      await page.screenshot({ path: info.outputPath(`npc-combat-${requested}.png`) });
      expect(loaded.shots).toBeGreaterThan(0);
      expect(loaded.smoke).toBeGreaterThanOrEqual(40);
      // Low draws its smoke into the half-resolution particle layer (E-12a).
      expect(loaded.smokeInLayer).toBe(true);
      expect(loaded.fps).toBeGreaterThanOrEqual(30);
      // E-12a: the WebGL2 fallback holds the Low floor with margin (30 + 50 %).
      if (requested === 'webgl2') expect(loaded.fps).toBeGreaterThanOrEqual(45);
      expect(errors).toEqual([]);
    });
  }
});
