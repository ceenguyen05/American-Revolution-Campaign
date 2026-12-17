/**
 * L-47: the mission HUD, captions, objectives and choice cards in the colour-safe and
 * reduced-motion modes, at 1280x720 and 1920x1080, with the largest caption size and a solid
 * caption backing (the worst case for room).
 *
 * A real mission is loaded, one for each kind of HUD: M10 (horse, night), M11 (musket line, fever
 * meter), M12 (firefight), M2 (no weapon) and M14 (in the boat). `LAYOUT_MISSIONS=<id,id>` picks.
 * Into its real UI go the words of every one of the 24 missions: the two longest caption lines,
 * the objectives and the choice node with the longest text. The HUD gets a long notice and two
 * meters. For each mission's words, in each of the four modes (default, colour-safe, reduce motion,
 * both), two states are audited:
 *
 *   play      captions, objectives, notice, meters, ammo, compass, goal, toast: every block inside
 *             the viewport, no two blocks overlap, no text runs outside its block or is clipped;
 *   choosing  the choice card: inside the viewport, clear of the objectives panel, no clipped text,
 *             every option a visible target of at least 32 px.
 *
 * Reduce motion also means no running animation and no transition on any audited element.
 * Headless like every other spec (`audio=0`). Local only.
 */
import { expect, test, type Page } from '@playwright/test';
import type {} from '../../src/app/mission-boot';
import type {} from '../../src/core/test-hook';
import * as released from '../../src/missions/data/index';
import * as unreleased from '../../src/missions/data/unreleased';
import type { CaptionLine, ChoiceNodeDef, MissionDef } from '../../src/missions/schema';

const SIZES = [
  { width: 1280, height: 720 },
  { width: 1920, height: 1080 },
] as const;
const MODES = [
  { name: 'default', colorSafe: false, reduceMotion: false },
  { name: 'colour-safe', colorSafe: true, reduceMotion: false },
  { name: 'reduce-motion', colorSafe: false, reduceMotion: true },
  { name: 'colour-safe + reduce-motion', colorSafe: true, reduceMotion: true },
] as const;

const LOAD = (
  process.env['LAYOUT_MISSIONS'] ??
  'a4-midnight-ride,a4-lexington-green,a4-north-bridge,a1-below-deck,a4-night-crossing'
)
  .split(',')
  .filter(Boolean);

/** Missions whose HUD is checked from the boat: the route the player is put on. */
const BOAT_ROUTE: Record<string, string> = { 'a4-night-crossing': 'p-crossing' };

const ALL = new Map<string, MissionDef>();
for (const mod of [released, unreleased])
  for (const v of Object.values(mod))
    for (const d of Array.isArray(v) ? v : [v])
      if (d && typeof d === 'object' && 'outcomes' in d && 'id' in d)
        ALL.set((d as MissionDef).id, d as MissionDef);

/** The longest meter label any mission gives (Fever, Thirst). */
const METER_LABEL =
  [...ALL.values()]
    .flatMap((d) => d.meters ?? [])
    .map((m) => m.label)
    .sort((a, b) => b.length - a.length)[0] ?? 'Thirst';

interface Words {
  id: string;
  captions: CaptionLine[];
  objectives: Array<{ id: string; text: string; optional: boolean }>;
  choice: ChoiceNodeDef | null;
}

const weight = (c: ChoiceNodeDef): number =>
  c.prompt.length + c.options.reduce((a, o) => a + o.label.length, 0);

function wordsOf(def: MissionDef): Words {
  const lines = Object.values(def.dialogue)
    .flat()
    .sort((a, b) => b.text.length - a.text.length)
    .slice(0, 2)
    .map((l) => ({ speaker: l.speaker, text: l.text, durationMs: 600_000 }) as CaptionLine);
  const objectives = [...def.objectives]
    .sort((a, b) => b.text.length - a.text.length)
    .slice(0, 4)
    .map((o) => ({ id: `zz-${def.id}-${o.id}`, text: o.text, optional: o.kind === 'optional' }));
  const choice = [...def.choices].sort((a, b) => weight(b) - weight(a))[0] ?? null;
  return { id: def.id, captions: lines, objectives, choice };
}

/**
 * Which missions' texts are fed in. Default: the worst few for each block (longest caption line,
 * heaviest choice card, longest objective), so a run stays short. `LAYOUT_WORDS=all` feeds all 24;
 * `LAYOUT_WORDS=<id,id>` picks.
 */
function chosenTexts(): Set<string> {
  const env = process.env['LAYOUT_WORDS'] ?? '';
  if (env === 'all') return new Set(ALL.keys());
  if (env) return new Set(env.split(',').filter(Boolean));
  const defs = [...ALL.values()];
  const top = (score: (d: MissionDef) => number, n: number): string[] =>
    [...defs]
      .sort((a, b) => score(b) - score(a))
      .slice(0, n)
      .map((d) => d.id);
  const longest = (xs: string[]): number => xs.reduce((m, s) => Math.max(m, s.length), 0);
  return new Set([
    ...top(
      (d) =>
        longest(
          Object.values(d.dialogue)
            .flat()
            .map((l) => l.text),
        ),
      4,
    ),
    ...top((d) => Math.max(0, ...d.choices.map(weight)), 4),
    ...top((d) => longest(d.objectives.map((o) => o.text)), 3),
  ]);
}

interface Issue {
  where: string;
  what: string;
}

/** Runs in the page: audits the blocks on screen and returns what is wrong. */
const AUDIT = ({ state, reduce }: { state: 'play' | 'choosing'; reduce: boolean }): Issue[] => {
  const issues: Issue[] = [];
  const W = window.innerWidth;
  const H = window.innerHeight;
  const blocks: Array<[string, string]> =
    state === 'play'
      ? [
          ['objectives', '[data-testid="objectives"]'],
          ['captions', '[data-testid="captions"]'],
          ['toast', '[data-testid="checkpoint-toast"]'],
          ['hud-compass', '[data-testid="hud-compass"]'],
          ['hud-goal', '[data-testid="hud-goal"]'],
          ['hud-ammo', '[data-testid="hud-ammo"]'],
          ['hud-prompts', '[data-testid="hud-prompts"]'],
          ['hud-meters', '[data-testid="hud-meters"]'],
        ]
      : [
          ['objectives', '[data-testid="objectives"]'],
          ['choice', '.arc-choice__panel'],
        ];
  const seen: Array<{ name: string; el: HTMLElement; r: DOMRect }> = [];
  for (const [name, sel] of blocks) {
    const el = document.querySelector<HTMLElement>(sel);
    if (!el) continue;
    const cs = getComputedStyle(el);
    const r = el.getBoundingClientRect();
    if (cs.display === 'none' || cs.visibility === 'hidden' || r.width < 1 || r.height < 1)
      continue;
    // An empty container with no content is not a block (the prompts and captions hosts).
    if (!el.textContent?.trim() && el.querySelectorAll('svg, canvas, img').length === 0) continue;
    seen.push({ name, el, r });
  }
  const eps = 1.5;
  for (const { name, r } of seen) {
    if (r.left < -eps || r.top < -eps || r.right > W + eps || r.bottom > H + eps) {
      issues.push({
        where: name,
        what: `outside the viewport (${Math.round(r.left)},${Math.round(r.top)} to ${Math.round(r.right)},${Math.round(r.bottom)} of ${W}x${H})`,
      });
    }
  }
  for (let i = 0; i < seen.length; i++) {
    for (let j = i + 1; j < seen.length; j++) {
      const a = seen[i]!;
      const b = seen[j]!;
      // One block inside the other (the goal line sits in the compass column) is not an overlap.
      if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
      const ox = Math.min(a.r.right, b.r.right) - Math.max(a.r.left, b.r.left);
      const oy = Math.min(a.r.bottom, b.r.bottom) - Math.max(a.r.top, b.r.top);
      if (ox > 2 && oy > 2)
        issues.push({
          where: `${a.name} / ${b.name}`,
          what: `overlap ${Math.round(ox)}x${Math.round(oy)} px`,
        });
    }
  }
  for (const { name, el, r } of seen) {
    for (const child of el.querySelectorAll<HTMLElement>('*')) {
      // The compass strip scrolls its marks under a clipping window on purpose.
      if (child.closest('.arc-hud__window')) continue;
      const cs = getComputedStyle(child);
      if (cs.display === 'none') continue;
      const cr = child.getBoundingClientRect();
      if (cr.width < 1 || cr.height < 1) continue;
      const label = `${name} > ${child.className || child.tagName.toLowerCase()}`;
      if (
        cr.right > r.right + eps ||
        cr.bottom > r.bottom + eps ||
        cr.left < r.left - eps ||
        cr.top < r.top - eps
      ) {
        issues.push({ where: label, what: 'runs outside its block' });
      }
      const clips = cs.overflowX !== 'visible' || cs.overflowY !== 'visible';
      if (
        clips &&
        (child.scrollWidth > child.clientWidth + 1 ||
          child.scrollHeight > child.clientHeight + 1) &&
        cs.overflowY !== 'auto' &&
        cs.overflowY !== 'scroll'
      ) {
        issues.push({
          where: label,
          what: `clipped (${child.scrollWidth}x${child.scrollHeight} in ${child.clientWidth}x${child.clientHeight})`,
        });
      }
      if (reduce) {
        const dur = parseFloat(cs.transitionDuration) || 0;
        if (dur > 0.001 && cs.transitionProperty !== 'none')
          issues.push({
            where: label,
            what: `transition ${cs.transitionDuration} under reduced motion`,
          });
        if (cs.animationName !== 'none' && (parseFloat(cs.animationDuration) || 0) > 0.001)
          issues.push({ where: label, what: `animation ${cs.animationName} under reduced motion` });
      }
    }
  }
  if (state === 'choosing') {
    const options = [...document.querySelectorAll<HTMLElement>('[data-testid="choice-option"]')];
    if (options.length === 0) issues.push({ where: 'choice', what: 'no options on the card' });
    for (const o of options) {
      const r = o.getBoundingClientRect();
      if (r.height < 32 || r.width < 32)
        issues.push({
          where: 'choice-option',
          what: `target ${Math.round(r.width)}x${Math.round(r.height)} px`,
        });
    }
  }
  return issues;
};

async function openMission(page: Page, id: string): Promise<void> {
  await page.goto(`/?mission=${id}&test=1&preset=low&renderer=webgl2&skipIntro=1&notice=0&audio=0`);
  await page.waitForFunction(
    () => window.__mission !== undefined && !document.querySelector('[data-testid="loading"]'),
    null,
    { timeout: 180_000 },
  );
  const route = BOAT_ROUTE[id];
  if (route) {
    await page.evaluate((r) => void window.__game!.command('boat.board', { route: r }), route);
    await expect
      .poll(() =>
        page.evaluate(
          () => (window.__game!.command('boat.state') as { aboard?: boolean } | null)?.aboard,
        ),
      )
      .toBe(true);
  }
}

for (const size of SIZES) {
  for (const id of LOAD) {
    test(`${id} at ${size.width}x${size.height}: HUD, captions and choice cards in every mode`, async ({
      page,
    }) => {
      test.setTimeout(900_000);
      await page.setViewportSize(size);
      const errors: string[] = [];
      page.on('pageerror', (e) => errors.push(e.message));
      await openMission(page, id);
      // Worst case for room: the largest captions, a solid backing.
      const own = ALL.get(id)?.meters?.[0]?.id ?? 'zz-a';
      await page.evaluate(
        ({ label, meter }) => {
          const root = document.documentElement;
          root.setAttribute('data-arc-caption-bg', 'solid');
          window.__mission!.ui?.setCaptionScale(1.6);
          window.__mission!.hud?.hud.setCaptions({ scale: 1.6, speed: 1 });
          const hud = window.__mission!.hud?.hud;
          // A mission has one meter (its own id, so it is not doubled); the longest label any
          // mission gives it. The mission's own objectives are cleared for the fed ones.
          hud?.setMeter(meter, label, 0.9);
          const ui = window.__mission!.ui!;
          for (const o of ui.objectives()) ui.setObjective(o.id, o.text, 'hidden', o.optional);
          hud?.notice(
            'The musket will not fire with the pan wet; prime again before the line comes up.',
            600_000,
          );
        },
        { label: METER_LABEL, meter: own },
      );

      const failures: string[] = [];
      const only = chosenTexts();
      for (const [mid, def] of ALL) {
        if (!only.has(mid)) continue;
        const w = wordsOf(def);
        for (const mode of MODES) {
          await page.evaluate(
            (m) => {
              const root = document.documentElement;
              root.setAttribute('data-arc-color-safe', String(m.colorSafe));
              root.setAttribute('data-arc-reduce-motion', String(m.reduceMotion));
            },
            { colorSafe: mode.colorSafe, reduceMotion: mode.reduceMotion },
          );
          // play: captions + objectives
          await page.evaluate((words) => {
            const ui = window.__mission!.ui!;
            for (const o of words.objectives) ui.setObjective(o.id, o.text, 'active', o.optional);
            void ui.captions(words.captions);
          }, w);
          await page.waitForTimeout(mode.reduceMotion ? 60 : 450);
          if (process.env['LAYOUT_SHOTS']) {
            await page.screenshot({
              path: `${process.env['LAYOUT_SHOTS']}/${id}-${size.width}-${mid}-${mode.name.replace(/\W+/g, '-')}-play.jpg`,
              type: 'jpeg',
              quality: 70,
            });
          }
          const play = await page.evaluate(AUDIT, {
            state: 'play' as const,
            reduce: mode.reduceMotion,
          });
          for (const i of play) failures.push(`${mid} [${mode.name}] play: ${i.where}: ${i.what}`);
          // choosing: the longest card
          if (w.choice) {
            await page.evaluate((node) => {
              void window.__mission!.ui!.presentChoice(node as never, 600);
            }, w.choice);
            await page.waitForTimeout(mode.reduceMotion ? 60 : 500);
            if (process.env['LAYOUT_SHOTS']) {
              await page.screenshot({
                path: `${process.env['LAYOUT_SHOTS']}/${id}-${size.width}-${mid}-${mode.name.replace(/\W+/g, '-')}-choice.jpg`,
                type: 'jpeg',
                quality: 70,
              });
            }
            const choosing = await page.evaluate(AUDIT, {
              state: 'choosing' as const,
              reduce: mode.reduceMotion,
            });
            for (const i of choosing)
              failures.push(`${mid} [${mode.name}] choosing: ${i.where}: ${i.what}`);
            await page.evaluate(() => window.__mission!.ui!.choose(null));
            await page.waitForTimeout(mode.reduceMotion ? 30 : 420);
          }
          await page.evaluate((words) => {
            const ui = window.__mission!.ui!;
            for (const o of words.objectives) ui.setObjective(o.id, o.text, 'hidden', o.optional);
          }, w);
        }
      }
      // One line per distinct problem, with how many mission texts and modes it hit.
      const grouped = new Map<string, number>();
      for (const f of failures) {
        const key = f.replace(/^[a-z0-9-]+ \[[^\]]+\] /, '').replace(/\d+/g, 'N');
        grouped.set(key, (grouped.get(key) ?? 0) + 1);
      }
      if (failures.length > 0) {
        console.log(`LAYOUT ${id} ${size.width}x${size.height}: ${failures.length} issues`);
        for (const f of failures.slice(0, 40)) console.log(`  ${f}`);
        console.log(`LAYOUT kinds ${JSON.stringify([...grouped])}`);
      }
      expect(failures, 'layout issues').toEqual([]);
      expect(errors).toEqual([]);
    });
  }
}
