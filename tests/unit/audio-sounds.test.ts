import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { SOUND_IDS, WEAPON_SOUND_IDS, getRecipe } from '../../src/audio/sounds';
import { MISFIRE_SOUNDS, STAGE_SOUNDS, weaponSoundIds } from '../../src/audio/weapon-sounds';
import { SLICE_SOUNDS } from '../../src/missions/data/registries';
import { A1_SOUNDS } from '../../src/missions/data/registries-a1';
import { A3_SOUNDS } from '../../src/missions/data/registries-a3';

describe('sound registry coverage', () => {
  it('has a recipe for every SLICE_REGISTRIES sound id', () => {
    const missing = SLICE_SOUNDS.filter((id) => !getRecipe(id));
    expect(missing).toEqual([]);
  });

  it('has a recipe for every sound id any mission registry names', () => {
    const dir = join(__dirname, '../../src/missions/data');
    const named = new Set<string>();
    for (const f of readdirSync(dir).filter((n) => /^registries.*.ts$/.test(n)))
      for (const m of readFileSync(join(dir, f), 'utf8').matchAll(/'(snd-[a-z0-9-]+)'/g))
        named.add(m[1]!);
    expect(named.size).toBeGreaterThan(100);
    expect([...named].filter((id) => !getRecipe(id))).toEqual([]);
    expect([...A1_SOUNDS, ...A3_SOUNDS].filter((id) => !getRecipe(id))).toEqual([]);
  });

  it('has a recipe for every musket event sound', () => {
    expect(weaponSoundIds().filter((id) => !getRecipe(id))).toEqual([]);
    expect(WEAPON_SOUND_IDS.length).toBeGreaterThanOrEqual(weaponSoundIds().length);
  });

  it('names every reload stage and misfire kind of the musket', () => {
    // The ids below are the ReloadStageId and MisfireKind unions in the weapons code.
    const stages = [
      'half-cock',
      'handle-cartridge',
      'prime',
      'shut-pan',
      'cast-about',
      'charge',
      'draw-rammer',
      'ram',
      'return-rammer',
      'check-flint',
      'pick-vent',
      'change-flint',
      'draw-charge',
    ];
    expect(stages.filter((s) => !STAGE_SOUNDS[s])).toEqual([]);
    expect(['flash-in-pan', 'fail-to-spark', 'hangfire'].filter((k) => !MISFIRE_SOUNDS[k])).toEqual(
      [],
    );
  });

  it('returns undefined for an id it does not know', () => {
    expect(getRecipe('snd-nope')).toBeUndefined();
  });

  it('keeps shipped-looking names clean', () => {
    for (const id of SOUND_IDS) expect(id).toMatch(/^(snd|wpn)-[a-z-]+$/);
  });
});

describe('placeholder synthesis', () => {
  const SR = 8000;
  for (const id of SOUND_IDS) {
    it(`${id} renders finite, audible, in range and as long as it says`, () => {
      const recipe = getRecipe(id)!;
      const samples = recipe.render(SR);
      expect(Math.abs(samples.length / SR - recipe.seconds)).toBeLessThan(0.02);
      let peak = 0;
      let energy = 0;
      let bad = 0;
      for (const v of samples) {
        if (!Number.isFinite(v)) bad++;
        peak = Math.max(peak, Math.abs(v));
        energy += v * v;
      }
      expect(bad).toBe(0);
      expect(peak).toBeGreaterThan(0.5);
      expect(peak).toBeLessThanOrEqual(1);
      expect(energy / samples.length).toBeGreaterThan(1e-5);
      expect(recipe.gain).toBeGreaterThan(0);
      expect(recipe.gain).toBeLessThanOrEqual(1);
    });
  }

  it('renders the same samples every time', () => {
    const a = getRecipe('snd-volley-regulars')!.render(SR);
    const b = getRecipe('snd-volley-regulars')!.render(SR);
    expect(Array.from(a.slice(0, 500))).toEqual(Array.from(b.slice(0, 500)));
  });
});
