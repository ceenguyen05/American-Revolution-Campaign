import { describe, expect, it } from 'vitest';
import { createRng } from '../../src/core/rng';
import { Musket, type MusketInput, type MusketOptions } from '../../src/gameplay/weapons/musket';
import { LOAD_STAGES } from '../../src/gameplay/weapons/musket-tuning';
import {
  deriveAmmo,
  drillStep,
  DRILL_ORDER,
  noticeFor,
  NoticeTimer,
  sameAmmo,
  STAGE_LABEL,
  type MusketLike,
} from '../../src/ui/hud/ammo-model';

const DT = 1 / 60;
const NONE: MusketInput = { fire: false, aim: false, reload: false, tend: false, interrupt: false };

function make(options: Partial<MusketOptions> = {}): Musket {
  return new Musket(createRng('hud'), { rounds: 12, ...options });
}

/** A musket that always misfires with the given kind (kind shares picked through tuning). */
function misfiring(kind: 'flash-in-pan' | 'fail-to-spark' | 'hangfire'): Musket {
  const share =
    kind === 'flash-in-pan'
      ? { flashInPanShare: 1, failToSparkShare: 0 }
      : kind === 'fail-to-spark'
        ? { flashInPanShare: 0, failToSparkShare: 1 }
        : { flashInPanShare: 0, failToSparkShare: 0 };
  return make({
    tuning: {
      misfireBase: { story: 1, standard: 1, veteran: 1 },
      misfireCap: 1,
      ...share,
    },
  });
}

/** Steps for `seconds`; `input` applies on the first step only (an edge press). */
function run(m: Musket, input: Partial<MusketInput>, seconds: number): void {
  const n = Math.ceil(seconds / DT);
  for (let i = 0; i < n; i++) m.step({ ...NONE, ...(i === 0 ? input : {}) }, DT);
}

/** Pulls the trigger (making ready first) and lets the shot or the misfire play out. */
function fire(m: Musket): void {
  run(m, { fire: true }, 0.2);
  run(m, {}, 2);
}

describe('HUD ammo view: the musket in each state', () => {
  it('loaded at half cock reads ready', () => {
    const v = deriveAmmo(make());
    expect(v).toMatchObject({
      rounds: 12,
      status: 'Half cock',
      tone: 'ready',
      reloading: false,
      progress: 0,
      step: null,
      prompts: [],
      notice: null,
    });
  });

  it('full cock after raising the piece', () => {
    const m = make();
    for (let i = 0; i < 90; i++) m.step({ ...NONE, aim: true }, DT);
    expect(deriveAmmo(m).status).toBe('Full cock');
  });

  it('after a shot: not loaded, rounds kept, R to load', () => {
    const m = make({ tuning: { misfireBase: { story: 0, standard: 0, veteran: 0 } } });
    fire(m);
    expect(m.shots).toBe(1);
    const v = deriveAmmo(m);
    expect(v.status).toBe('Not loaded');
    expect(v.prompts).toEqual([{ title: 'Not loaded', key: 'R', action: 'to load' }]);
  });

  it('empty box and empty piece reads Empty with no R prompt', () => {
    const v = deriveAmmo(make({ rounds: 0, loaded: false }));
    expect(v.status).toBe('Empty');
    expect(v.tone).toBe('warn');
    expect(v.prompts).toEqual([]);
  });

  it('reload runs through the drill: labels, steps, progress never goes backward', () => {
    const m = make({ loaded: false });
    run(m, { reload: true }, DT);
    const seen: string[] = [];
    let last = -1;
    for (let i = 0; i < 1200 && m.phase === 'reload'; i++) {
      const v = deriveAmmo(m);
      expect(v.reloading).toBe(true);
      expect(v.progress).toBeGreaterThanOrEqual(last);
      last = v.progress;
      expect(v.prompts).toEqual([]);
      if (!seen.includes(v.status)) seen.push(v.status);
      m.step(NONE, DT);
    }
    expect(seen[0]).toBe(STAGE_LABEL['handle-cartridge']);
    expect(seen).toContain(STAGE_LABEL['ram']);
    expect(last).toBeGreaterThan(0.9);
    const done = deriveAmmo(m);
    expect(done.status).toBe('Half cock');
    expect(done.reloading).toBe(false);
    expect(done.progress).toBe(0);
    expect(done.rounds).toBe(11);
  });

  it('names every reload stage and numbers the drill 1 to 9', () => {
    for (const s of LOAD_STAGES) expect(STAGE_LABEL[s.id]).toBeTruthy();
    for (const id of ['check-flint', 'pick-vent', 'change-flint', 'draw-charge']) {
      expect(STAGE_LABEL[id]).toBeTruthy();
      expect(drillStep(id)).toBeNull();
    }
    expect(DRILL_ORDER).toHaveLength(LOAD_STAGES.length);
    expect(drillStep('half-cock')).toBe('1 of 9');
    expect(drillStep('return-rammer')).toBe('9 of 9');
    expect(drillStep(null)).toBeNull();
  });

  it('shows the step while reloading a drill stage', () => {
    const m = make({ loaded: false });
    run(m, { reload: true }, 0.1);
    expect(deriveAmmo(m).step).toBe('2 of 9');
  });
});

describe('HUD bayonet prompt (E-24, key B)', () => {
  const empty = (): Musket => make({ rounds: 0, loaded: false });
  const fitted = { available: true, phase: 'off' } as const;

  it('offers Fix bayonet (B) once nothing is left to fire, and only then', () => {
    expect(deriveAmmo(empty(), null, fitted).prompts).toEqual([
      { title: 'Fix bayonet', key: 'B', action: 'for close work' },
    ]);
    // Cartridges in hand, or a loaded piece: no prompt.
    expect(deriveAmmo(make(), null, fitted).prompts).toEqual([]);
    expect(
      deriveAmmo(make({ rounds: 5, loaded: false }), null, fitted).prompts.map((p) => p.key),
    ).toEqual(['R']);
  });

  it('says nothing without a bayonet in the kit, with one already fixed or mid-drill', () => {
    expect(deriveAmmo(empty()).prompts).toEqual([]);
    expect(deriveAmmo(empty(), null, null).prompts).toEqual([]);
    expect(deriveAmmo(empty(), null, { available: false, phase: 'off' }).prompts).toEqual([]);
    for (const phase of ['fixing', 'fixed', 'removing'] as const) {
      expect(deriveAmmo(empty(), null, { available: true, phase }).prompts).toEqual([]);
    }
  });
});

describe('HUD misfire prompts', () => {
  it('flash in the pan: R to clear; the remedy runs and the prompt goes', () => {
    const m = misfiring('flash-in-pan');
    fire(m);
    expect(m.lastMisfire).toBe('flash-in-pan');
    expect(deriveAmmo(m).prompts).toEqual([
      { title: 'Flash in the pan', key: 'R', action: 'to clear' },
    ]);
    run(m, { reload: true }, 1.5);
    expect(deriveAmmo(m).prompts).toEqual([]);
    expect(deriveAmmo(m).status).toBe(STAGE_LABEL['pick-vent']);
    run(m, {}, 12);
    expect(m.phase).toBe('idle');
    expect(deriveAmmo(m).prompts).toEqual([]);
  });

  it('failed to spark: R to clear', () => {
    const m = misfiring('fail-to-spark');
    fire(m);
    expect(deriveAmmo(m).prompts).toEqual([
      { title: 'Failed to spark', key: 'R', action: 'to clear' },
    ]);
  });

  it('hangfire: hold steady, no key', () => {
    const m = misfiring('hangfire');
    run(m, { fire: true }, 0.2);
    run(m, {}, 0.95);
    expect(m.phase).toBe('hangfire');
    const v = deriveAmmo(m);
    expect(v.status).toBe('Hangfire');
    expect(v.prompts).toEqual([{ title: 'Hangfire', key: null, action: 'Hold steady' }]);
  });

  it('three failures on one charge: R draws the charge', () => {
    const m = make();
    m.consecutiveMisfires = 3;
    m.lastMisfire = 'flash-in-pan';
    expect(deriveAmmo(m).prompts[0]).toEqual({
      title: 'Failed three times',
      key: 'R',
      action: 'to draw the charge',
    });
  });

  it('V to tend when the flint is worn or the vent is fouled, and not while reloading', () => {
    const m = make();
    expect(deriveAmmo(m).prompts).toEqual([]);
    m.flintShots = m.tuning.flintLifeShots;
    expect(deriveAmmo(m).prompts).toEqual([{ title: 'Flint worn', key: 'V', action: 'to tend' }]);
    m.flintShots = 0;
    m.shotsSinceClean = m.tuning.foulingFreeShots + 30;
    expect(deriveAmmo(m).prompts).toEqual([{ title: 'Vent fouled', key: 'V', action: 'to tend' }]);
    m.shotsSinceClean = m.tuning.foulingFreeShots + 2;
    expect(deriveAmmo(m).prompts).toEqual([]);
    m.flintShots = 99;
    run(m, { tend: true }, DT);
    expect(m.phase).toBe('reload');
    expect(deriveAmmo(m).prompts).toEqual([]);
  });

  it('a misfire prompt and a tend prompt can show together', () => {
    const m = misfiring('flash-in-pan');
    m.flintShots = 40;
    fire(m);
    expect(deriveAmmo(m).prompts.map((p) => p.key)).toEqual(['R', 'V']);
  });

  it('the real Musket fits the MusketLike shape', () => {
    const like: MusketLike = make();
    expect(like.rounds).toBe(12);
  });
});

describe('HUD view equality and notices', () => {
  it('equal state gives equal views (no redraw)', () => {
    const m = make();
    expect(sameAmmo(deriveAmmo(m), deriveAmmo(m))).toBe(true);
    const a = deriveAmmo(m);
    m.setRounds(5);
    expect(sameAmmo(a, deriveAmmo(m))).toBe(false);
    expect(sameAmmo(deriveAmmo(m, null), deriveAmmo(m, 'x'))).toBe(false);
  });

  it('notice text for the weapon events', () => {
    expect(noticeFor('weapon.interrupted', { spilled: true })).toBe('Priming spilled');
    expect(noticeFor('weapon.interrupted', { spilled: false })).toBe('Reload broken off');
    expect(noticeFor('weapon.noRounds')).toBe('No cartridges left');
  });

  it('a notice lapses on its own', () => {
    const n = new NoticeTimer();
    expect(n.text).toBeNull();
    n.show('Reload broken off', 1000);
    expect(n.busy).toBe(true);
    n.tick(600);
    expect(n.text).toBe('Reload broken off');
    n.tick(500);
    expect(n.text).toBeNull();
    n.show('again');
    n.clear();
    expect(n.busy).toBe(false);
  });
});
