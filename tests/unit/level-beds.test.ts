import { describe, expect, it } from 'vitest';
import * as released from '../../src/missions/data';
import { UNRELEASED_MISSIONS } from '../../src/missions/data/unreleased';
import type { MissionDef } from '../../src/missions/schema';
import { getRecipe } from '../../src/audio/sounds';
import { stagePlans } from '../../src/level/staged';

describe('level ambient beds (L-24, L-25)', () => {
  const all = [
    ...Object.values(released).filter((v): v is MissionDef => 'outcomes' in (v as object)),
    ...UNRELEASED_MISSIONS,
  ];
  const plans = all.flatMap((m) => stagePlans(m).map((p) => ({ id: m.id, ...p })));
  const rows = plans.flatMap((p) => (p.layout.beds ?? []).map((b) => ({ ...p, b })));

  it('are declared where the setting wants them', () => {
    const ids = new Set(rows.map((r) => r.id));
    for (const id of [
      'a1-the-walk',
      'a1-below-deck',
      'a1-road-south',
      'a2-great-meadows',
      'a2-monongahela',
      'a2-edge-hill',
      'a3-distributor',
      'a3-king-street',
      'a3-teapot',
      'a4-midnight-ride',
      'a4-lexington-green',
      'a4-north-bridge',
      'a4-breeds-hill',
      'a5-oriskany',
      'a6-camden',
      'a5-trenton',
      'a5-bemis-heights',
      'a5-valley-forge',
      'a5-monmouth',
      'a6-kings-mountain',
      'a6-cowpens',
      'a6-redoubts',
      'a6-evacuation',
    ])
      expect(ids.has(id), id).toBe(true);
  });

  it('name sounds the synth has and places the map has', () => {
    expect(rows.length).toBeGreaterThan(30);
    for (const r of rows) {
      expect(getRecipe(r.b.sound), `${r.id} ${r.b.sound}`).toBeDefined();
      expect(getRecipe(r.b.sound)!.bus, `${r.b.sound} is a bed`).toBe('ambient');
      if (r.b.at !== undefined) {
        const here =
          r.map.markers.some((m) => m.id === r.b.at) || r.map.zones.some((z) => z.id === r.b.at);
        expect(here, `${r.id}/${r.stage}: ${r.b.at}`).toBe(true);
      }
    }
  });

  it('keep to three loops a map (the voice cap is 24)', () => {
    for (const p of plans)
      expect((p.layout.beds ?? []).length, `${p.id}/${p.stage}`).toBeLessThanOrEqual(3);
  });

  it('use no daytime chorus, fire or crowd on maps that start in the dark', () => {
    // L-48: dark maps were silent by rule; they now take a quiet night-safe bed (J-4 request).
    const quiet = new Set([
      'snd-night-pines',
      'snd-night-hill',
      'snd-woods-evening',
      'snd-wind-harbour',
    ]);
    const dark = plans.filter((p) => p.hour >= 20 || p.hour < 5.5);
    expect(dark.length).toBeGreaterThan(5);
    for (const p of dark)
      for (const b of p.layout.beds ?? [])
        expect(quiet.has(b.sound), `${p.id}/${p.stage} at ${p.hour}: ${b.sound}`).toBe(true);
  });

  it('never light a fire in the dark hill of M6', () => {
    const m6 = rows.filter((r) => r.id === 'a2-edge-hill');
    expect(m6.every((r) => !/fire|camp/.test(r.b.sound))).toBe(true);
  });
});
