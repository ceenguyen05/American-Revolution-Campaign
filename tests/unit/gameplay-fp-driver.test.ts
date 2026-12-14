/**
 * E-23: the first-person drill driver and its contract with the ART-09 output.
 */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  FP_ACTION_CLIPS,
  FP_ARMS_OUTFITS,
  FP_BAYONET_VARIANTS,
  FP_CLIP_SECONDS,
  FP_CROSSFADE_S,
  FP_FIRE_EVENT_S,
  FP_ITEM_VARIANTS,
  FP_LOOP_CLIPS,
  FP_STAGE_CLIPS,
  FP_STAGE_DIP_DEG,
  FP_VARIANT_CLIPS,
  armsForOutfit,
  checkFpManifest,
  clipSecondsFrom,
  variantForItem,
} from '../../src/gameplay/weapons/fp/fp-contract';
import { FpDriver, type FpFrameInput } from '../../src/gameplay/weapons/fp/fp-driver';
import { FIREARMS, LOAD_STAGES } from '../../src/gameplay/weapons/musket-tuning';

const SPECS = resolve(import.meta.dirname, '../../assets-src/pipelines/specs/fp');
const MANIFEST = resolve(import.meta.dirname, '../../assets-src/out/fp/drill/fp.manifest.json');

function input(patch: Partial<FpFrameInput> = {}): FpFrameInput {
  return {
    phase: 'idle',
    stage: null,
    stageSeconds: 1,
    stageFraction: 0,
    aim: 0,
    makeReadySeconds: 0.9,
    raiseSeconds: 0.25,
    lockSeconds: 0.07,
    meleeProgress: 0,
    meleeSeconds: 0.8,
    stowed: false,
    ...patch,
  };
}

const DT = 1 / 60;

/** Steps the driver for `seconds` with the given input, returns the last playback copy. */
function run(d: FpDriver, inp: FpFrameInput, seconds: number): FpDriver['playback'] {
  const n = Math.max(1, Math.round(seconds / DT));
  for (let i = 0; i < n; i++) d.update(inp, DT);
  return { ...d.playback };
}

describe('fp contract tables', () => {
  const stagesFile = resolve(SPECS, 'stages.json');
  it.skipIf(!existsSync(stagesFile))('match specs/fp/stages.json', () => {
    const spec = JSON.parse(readFileSync(stagesFile, 'utf8')) as {
      stageClips: Record<string, string>;
      actionClips: Record<string, string>;
      drive: { crossfadeS: number; loops: string[]; fireEvent: string };
      outfitArms: Record<string, string>;
    };
    expect({ ...FP_STAGE_CLIPS }).toEqual(spec.stageClips);
    expect({ ...FP_ACTION_CLIPS }).toEqual(spec.actionClips);
    expect(FP_CROSSFADE_S).toBe(spec.drive.crossfadeS);
    expect([...FP_LOOP_CLIPS].sort()).toEqual([...spec.drive.loops].sort());
    expect(spec.drive.fireEvent).toContain(String(FP_FIRE_EVENT_S));
    // stages.json lists the sets the staged manifest carries; the table may hold more
    // (the ART-23 variants live in specs/fp/arms.json).
    for (const k of Object.keys(spec.outfitArms)) expect(FP_ARMS_OUTFITS, k).toContain(k);
  });

  const armsFile = resolve(SPECS, 'arms.json');
  it.skipIf(!existsSync(armsFile))(
    'arms table matches specs/fp/arms.json outfits and variants',
    () => {
      const spec = JSON.parse(readFileSync(armsFile, 'utf8')) as {
        outfits: string[];
        variants: Array<{ id: string }>;
      };
      const built = new Set([...spec.outfits, ...spec.variants.map((v) => v.id)]);
      for (const o of FP_ARMS_OUTFITS) expect(built.has(o), o).toBe(true);
      for (const v of spec.variants) expect(FP_ARMS_OUTFITS, v.id).toContain(v.id);
    },
  );

  it.skipIf(!existsSync(MANIFEST))('match the staged fp.manifest.json', () => {
    const m = JSON.parse(readFileSync(MANIFEST, 'utf8')) as {
      clips: Array<{ name: string; durationS: number; loop: boolean; variantClips: string[] }>;
      items: Record<string, string>;
      mount: { fovDeg: number };
      guns: Record<string, { bayonet: boolean }>;
    };
    expect(checkFpManifest(m)).toEqual([]);
    expect(m.mount.fovDeg).toBe(70);
    for (const c of m.clips) {
      expect(FP_CLIP_SECONDS[c.name], c.name).toBe(c.durationS);
      expect(FP_LOOP_CLIPS.has(c.name), `${c.name} loop`).toBe(c.loop);
      expect([...(FP_VARIANT_CLIPS[c.name] ?? [])], `${c.name} variants`).toEqual(c.variantClips);
    }
    expect(Object.keys(FP_CLIP_SECONDS).sort()).toEqual(m.clips.map((c) => c.name).sort());
    expect({ ...FP_ITEM_VARIANTS }).toEqual(m.items);
    for (const [variant, g] of Object.entries(m.guns))
      expect(FP_BAYONET_VARIANTS.has(variant), variant).toBe(g.bayonet);
  });

  it('cover every reload stage and a clip for each', () => {
    for (const s of LOAD_STAGES) expect(FP_STAGE_CLIPS[s.id], s.id).toBeTruthy();
    for (const clip of Object.values(FP_STAGE_CLIPS))
      expect(FP_CLIP_SECONDS[clip]).toBeGreaterThan(0);
  });

  it('stage clips are authored at the stage base seconds', () => {
    for (const s of LOAD_STAGES)
      expect(FP_CLIP_SECONDS[FP_STAGE_CLIPS[s.id]], s.id).toBeCloseTo(s.seconds, 5);
  });

  it('dip only for the four loading stages, 12 to 18 degrees', () => {
    for (const [stage, deg] of Object.entries(FP_STAGE_DIP_DEG)) {
      expect(deg, stage).toBeGreaterThanOrEqual(12);
      expect(deg, stage).toBeLessThanOrEqual(18);
    }
    for (const s of ['handle-cartridge', 'prime', 'charge', 'ram'] as const)
      expect(FP_STAGE_DIP_DEG[s]).toBeDefined();
    expect(FP_STAGE_DIP_DEG['half-cock']).toBeUndefined();
  });

  it('item ids: every firearm has a gun, the Continental musket is the charleville', () => {
    // The trade gun has no glb of its own yet: it draws as the militia piece (variantForItem falls back).
    const noGunYet = new Set(['trade-gun']);
    for (const id of Object.keys(FIREARMS))
      if (!noGunYet.has(id)) expect(FP_ITEM_VARIANTS[id], id).toBeDefined();
    expect(variantForItem('trade-gun')).toBe('militia-musket');
    expect(variantForItem('continental-musket')).toBe('charleville');
    expect(variantForItem('long-rifle')).toBe('long-rifle');
    expect(variantForItem('mystery')).toBe('militia-musket');
    expect(variantForItem(null)).toBe('militia-musket');
  });

  it('arms by outfit', () => {
    for (const o of FP_ARMS_OUTFITS) expect(armsForOutfit(o)).toBe(o);
    expect(armsForOutfit('british-grenadier')).toBe('british-line-infantry');
    expect(armsForOutfit('british-officer')).toBe('british-line-infantry');
    expect(armsForOutfit('continental-line')).toBe('continental-light-infantry');
    expect(armsForOutfit('civilian-boatman')).toBe('male-civilian-farmer');
    expect(armsForOutfit('hessian-musketeer')).toBe('hessian-musketeer');
    expect(armsForOutfit('civilian-gentleman')).toBe('male-civilian-farmer');
    expect(armsForOutfit(null)).toBe('male-civilian-farmer');
  });

  it('clipSecondsFrom lets a manifest override the table', () => {
    const t = clipSecondsFrom({
      clips: [{ name: 'fp_fire', durationS: 0.8, loop: false, variantClips: [] }],
    });
    expect(t['fp_fire']).toBe(0.8);
    expect(t['fp_idle']).toBe(4);
  });
});

describe('reload stages', () => {
  it('play the stage clip at timeScale = clip duration / stage seconds', () => {
    const d = new FpDriver({ variant: 'brown-bess-long' });
    for (const s of LOAD_STAGES) {
      const seconds = s.seconds * 1.7;
      d.update(
        input({ phase: 'reload', stage: s.id, stageSeconds: seconds, stageFraction: 0.25 }),
        DT,
      );
      const pb = d.playback;
      expect(pb.base, s.id).toBe(FP_STAGE_CLIPS[s.id]);
      expect(pb.timeScale, s.id).toBeCloseTo(FP_CLIP_SECONDS[pb.base]! / seconds, 6);
      expect(pb.time, s.id).toBeCloseTo(0.25 * FP_CLIP_SECONDS[pb.base]!, 6);
      expect(pb.loop).toBe(false);
    }
  });

  it('follow difficulty, fouling and the rifle drill scale through the stage seconds', () => {
    const d = new FpDriver({ variant: 'long-rifle' });
    const rifle = 3.17 * 1.4;
    d.update(input({ phase: 'reload', stage: 'charge', stageSeconds: rifle }), DT);
    expect(d.playback.timeScale).toBeCloseTo(1.4 / rifle, 6);
    d.update(input({ phase: 'reload', stage: 'ram', stageSeconds: 1.9 + 2.5 }), DT);
    expect(d.playback.timeScale).toBeCloseTo(1.9 / 4.4, 6);
  });

  it('use the variant clip for the rod stages where one exists', () => {
    const rifle = new FpDriver({ variant: 'long-rifle' });
    rifle.update(input({ phase: 'reload', stage: 'ram', stageSeconds: 1.9 }), DT);
    expect(rifle.playback.clip).toBe('fp_load_ram@long-rifle');
    expect(rifle.playback.base).toBe('fp_load_ram');
    rifle.update(input({ phase: 'reload', stage: 'prime', stageSeconds: 1 }), DT);
    expect(rifle.playback.clip).toBe('fp_load_prime');
    const militia = new FpDriver({ variant: 'militia-musket' });
    militia.update(input({ phase: 'reload', stage: 'ram', stageSeconds: 1.9 }), DT);
    expect(militia.playback.clip).toBe('fp_load_ram');
    // A glb without the variant clip falls back to the base.
    const bare = new FpDriver({ variant: 'charleville', names: new Set(['fp_load_ram']) });
    bare.update(input({ phase: 'reload', stage: 'ram', stageSeconds: 1.9 }), DT);
    expect(bare.playback.clip).toBe('fp_load_ram');
  });

  it('work stages repeat at 1x instead of stretching', () => {
    const d = new FpDriver({ variant: 'militia-musket' });
    for (const [stage, secs] of [
      ['pick-vent', 4],
      ['change-flint', 20],
      ['draw-charge', 15],
    ] as const) {
      d.update(input({ phase: 'reload', stage, stageSeconds: secs, stageFraction: 0.4 }), DT);
      expect(d.playback.loop, stage).toBe(true);
      expect(d.playback.timeScale, stage).toBe(1);
      expect(d.playback.time, stage).toBeNull();
    }
    expect(d.playback.base).toBe('fp_load_ram');
  });

  it('dip the view during cartridge, prime, charge and ram only', () => {
    const d = new FpDriver({ variant: 'militia-musket' });
    const dips: Record<string, number> = {};
    for (const s of LOAD_STAGES) {
      d.update(input({ phase: 'reload', stage: s.id, stageSeconds: s.seconds }), DT);
      dips[s.id] = d.viewDipDeg;
    }
    expect(Object.keys(dips).filter((k) => dips[k]! > 0)).toEqual([
      'handle-cartridge',
      'prime',
      'charge',
      'ram',
    ]);
    d.update(input({ phase: 'idle' }), DT);
    expect(d.viewDipDeg).toBe(0);
  });

  it('start a new run (serial) at each stage and keep one run within a stage', () => {
    const d = new FpDriver({ variant: 'militia-musket' });
    d.update(input({ phase: 'reload', stage: 'half-cock', stageSeconds: 1 }), DT);
    const a = d.playback.serial;
    d.update(
      input({ phase: 'reload', stage: 'half-cock', stageSeconds: 1, stageFraction: 0.5 }),
      DT,
    );
    expect(d.playback.serial).toBe(a);
    d.update(input({ phase: 'reload', stage: 'handle-cartridge', stageSeconds: 1.4 }), DT);
    expect(d.playback.serial).toBe(a + 1);
    expect(d.playback.fade).toBe(FP_CROSSFADE_S);
    // The vent pick and the flint change share a clip but are separate runs.
    d.update(input({ phase: 'reload', stage: 'pick-vent', stageSeconds: 4 }), DT);
    const v = d.playback.serial;
    d.update(input({ phase: 'reload', stage: 'change-flint', stageSeconds: 20 }), DT);
    expect(d.playback.serial).toBe(v + 1);
  });
});

describe('firing', () => {
  it('runs the clip to 0.03 s over the lock time, and the shot lands at exactly 0.03 s', () => {
    const d = new FpDriver({ variant: 'militia-musket' });
    d.onTrigger();
    const lock = input({ phase: 'lock', aim: 1 });
    d.update(lock, 0.035);
    expect(d.playback.base).toBe('fp_fire');
    expect(d.playback.scrub).toBe(true);
    expect(d.playback.time).toBeCloseTo(FP_FIRE_EVENT_S / 2, 6);
    d.update(lock, 0.035);
    expect(d.playback.time).toBeCloseTo(FP_FIRE_EVENT_S, 6);
    d.onShot();
    d.update(input({ phase: 'idle', aim: 1 }), 0);
    expect(d.fireClipTime).toBeCloseTo(FP_FIRE_EVENT_S, 6);
    expect(d.playback.time).toBeCloseTo(FP_FIRE_EVENT_S, 6);
    // From the shot the clip plays at 1x.
    d.update(input({ phase: 'idle', aim: 1 }), 0.1);
    expect(d.playback.time).toBeCloseTo(FP_FIRE_EVENT_S + 0.1, 6);
  });

  it('a hangfire holds the lock-fall pose until the ball leaves', () => {
    const d = new FpDriver({ variant: 'militia-musket' });
    d.onTrigger();
    for (let i = 0; i < 30; i++) d.update(input({ phase: 'hangfire', aim: 1 }), DT);
    expect(d.playback.time).toBeCloseTo(FP_FIRE_EVENT_S, 6);
    d.onShot();
    d.update(input({ phase: 'idle', aim: 1 }), DT);
    expect(d.playback.time).toBeGreaterThan(FP_FIRE_EVENT_S);
  });

  it('a pull that does not fire shows the lock falling and no recoil', () => {
    const d = new FpDriver({ variant: 'militia-musket' });
    d.onTrigger();
    d.update(input({ phase: 'idle', aim: 1 }), DT);
    expect(d.playback.mode).toBe('misfire');
    let peak = 0;
    for (let i = 0; i < 20; i++) {
      d.update(input({ phase: 'idle', aim: 1 }), DT);
      peak = Math.max(peak, d.playback.time ?? 0);
    }
    expect(peak).toBeLessThan(0.05);
    run(d, input({ phase: 'idle', aim: 1 }), 0.5);
    expect(d.fireClipTime).toBeNull();
    expect(d.playback.base).toBe('fp_aim');
  });

  it('a reload that starts after the recoil settles cuts the tail short, an earlier one waits', () => {
    const d = new FpDriver({ variant: 'militia-musket' });
    d.onTrigger();
    d.update(input({ phase: 'lock', aim: 1 }), DT);
    d.onShot();
    d.update(input({ phase: 'reload', stage: 'half-cock', stageSeconds: 1, aim: 0 }), 0.1);
    expect(d.playback.base).toBe('fp_fire');
    d.update(input({ phase: 'reload', stage: 'half-cock', stageSeconds: 1, aim: 0 }), 0.2);
    expect(d.playback.base).toBe('fp_load_half_cock');
    expect(d.fireClipTime).toBeNull();
  });

  it('plays out and returns to the aim loop', () => {
    const d = new FpDriver({ variant: 'militia-musket' });
    d.onTrigger();
    d.update(input({ phase: 'lock', aim: 1 }), DT);
    d.onShot();
    const end = run(d, input({ phase: 'idle', aim: 1 }), 0.9);
    expect(end.base).toBe('fp_aim');
    expect(end.loop).toBe(true);
  });
});

describe('make ready, aim and posture', () => {
  it('make ready follows the make-ready seconds', () => {
    const d = new FpDriver({ variant: 'militia-musket' });
    d.update(input({ phase: 'make-ready', aim: 0.3, makeReadySeconds: 0.9 * 0.85 }), 0);
    const first = d.playback.serial;
    expect(d.playback.base).toBe('fp_make_ready');
    expect(d.playback.timeScale).toBeCloseTo(0.9 / (0.9 * 0.85), 6);
    for (let i = 0; i < 20; i++)
      d.update(input({ phase: 'make-ready', aim: 1, makeReadySeconds: 0.9 }), DT);
    expect(d.playback.serial).toBe(first);
    expect(d.playback.time).toBeCloseTo(20 * DT, 5);
    d.update(input({ phase: 'idle', aim: 1 }), DT);
    d.update(input({ phase: 'idle', aim: 1 }), 0.1);
    expect(d.playback.base).toBe('fp_aim');
  });

  it('raises and lowers with the piece, scaled to the raise seconds', () => {
    const d = new FpDriver({ variant: 'militia-musket' });
    d.update(input({ aim: 0 }), DT);
    expect(d.playback.base).toBe('fp_idle');
    d.update(input({ aim: 0.2 }), DT);
    expect(d.playback.base).toBe('fp_raise');
    expect(d.playback.timeScale).toBeCloseTo(0.5 / 0.25, 6);
    expect(d.playback.loop).toBe(false);
    run(d, input({ aim: 1 }), 0.4);
    expect(d.playback.base).toBe('fp_aim');
    d.update(input({ aim: 0.8 }), DT);
    expect(d.playback.base).toBe('fp_lower');
    run(d, input({ aim: 0 }), 0.4);
    expect(d.playback.base).toBe('fp_idle');
  });

  it('a reload that finishes returns to the carry pose', () => {
    const d = new FpDriver({ variant: 'militia-musket' });
    d.update(input({ phase: 'reload', stage: 'return-rammer', stageSeconds: 0.9 }), DT);
    run(d, input({ phase: 'idle', aim: 0 }), 0.4);
    expect(d.playback.base).toBe('fp_idle');
    expect(d.posture).toBe('carry');
  });
});

describe('butt stroke', () => {
  it('scrubs the clip to the stroke progress', () => {
    const d = new FpDriver({ variant: 'brown-bess-long' });
    d.update(input({ meleeProgress: 0.25, meleeSeconds: 0.8 }), DT);
    expect(d.playback.base).toBe('fp_butt_strike');
    expect(d.playback.scrub).toBe(true);
    expect(d.playback.time).toBeCloseTo(0.2, 6);
    expect(d.playback.timeScale).toBeCloseTo(1, 6);
    d.update(input({ meleeProgress: 0.75, meleeSeconds: 0.8 }), DT);
    expect(d.playback.time).toBeCloseTo(0.6, 6);
    run(d, input({ meleeProgress: 0 }), 0.3);
    expect(d.playback.base).toBe('fp_idle');
  });

  it('breaks off a fire clip and a reload', () => {
    const d = new FpDriver({ variant: 'militia-musket' });
    d.onTrigger();
    d.update(input({ phase: 'lock', meleeProgress: 0.1 }), DT);
    expect(d.playback.base).toBe('fp_butt_strike');
    expect(d.fireClipTime).toBeNull();
  });
});

describe('piece swap', () => {
  it('stows, swaps the parts at the end of the stow, then draws', () => {
    const d = new FpDriver({ variant: 'brown-bess-long' });
    d.setVariant('charleville');
    d.update(input(), DT);
    expect(d.playback.base).toBe('fp_stow');
    expect(d.variant).toBe('brown-bess-long');
    const events: string[] = [];
    let t = 0;
    let drawAt = -1;
    while (t < 2) {
      d.update(input(), DT);
      t += DT;
      for (const e of d.events) events.push(`${e.type}:${e.variant}`);
      if (drawAt < 0 && d.playback.base === 'fp_draw') drawAt = t;
    }
    expect(events).toEqual(['swap:charleville']);
    expect(d.variant).toBe('charleville');
    expect(drawAt).toBeGreaterThan(0.45);
    expect(drawAt).toBeLessThan(0.6);
    expect(d.playback.base).toBe('fp_idle');
  });

  it('the draw plays the Continental musket (charleville) rod clips afterwards', () => {
    const d = new FpDriver({ variant: 'militia-musket' });
    d.setVariant(variantForItem('continental-musket'));
    run(d, input(), 1.4);
    expect(d.variant).toBe('charleville');
    d.update(input({ phase: 'reload', stage: 'ram', stageSeconds: 1.9 }), DT);
    expect(d.playback.clip).toBe('fp_load_ram@charleville');
  });

  it('keeps the last wanted piece when asked again mid-stow', () => {
    const d = new FpDriver({ variant: 'militia-musket' });
    d.setVariant('long-rifle');
    d.update(input(), 0.2);
    d.setVariant('charleville');
    run(d, input(), 0.5);
    expect(d.variant).toBe('charleville');
  });

  it('stays quiet while stowed in a boat', () => {
    const d = new FpDriver({ variant: 'militia-musket' });
    d.update(input({ stowed: true, phase: 'reload', stage: 'ram', stageSeconds: 1.9 }), DT);
    expect(d.playback.serial).toBe(0);
    expect(d.viewDipDeg).toBe(0);
  });
});

describe('bayonet', () => {
  it('refuses on a piece without one', () => {
    expect(new FpDriver({ variant: 'militia-musket' }).setBayonet(true)).toBe(false);
    expect(new FpDriver({ variant: 'long-rifle' }).setBayonet(true)).toBe(false);
    expect(new FpDriver({ variant: 'charleville' }).setBayonet(true)).toBe(true);
  });

  it('enters the guard, thrusts, and returns', () => {
    const d = new FpDriver({ variant: 'charleville' });
    d.update(input(), DT);
    d.setBayonet(true);
    d.update(input(), DT);
    expect(d.playback.base).toBe('fp_bayonet_enter');
    run(d, input(), 0.6);
    expect(d.playback.base).toBe('fp_bayonet_guard');
    expect(d.playback.loop).toBe(true);
    expect(d.thrust()).toBe(true);
    d.update(input(), DT);
    expect(d.playback.base).toBe('fp_bayonet_thrust');
    expect(d.thrust()).toBe(false);
    run(d, input(), 0.9);
    expect(d.playback.base).toBe('fp_bayonet_guard');
    d.setBayonet(false);
    run(d, input(), 0.6);
    expect(d.playback.base).toBe('fp_idle');
    expect(d.thrust()).toBe(false);
  });
});
