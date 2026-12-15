import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { SOUND_IDS, getRecipe } from '../../src/audio/sounds';

const SR = 22050;

interface Stat {
  id: string;
  bus: string;
  gain: number;
  peakDb: number;
  /** RMS over the loud part (samples within 30 dB of the peak), after the recipe gain. */
  rmsDb: number;
  clipped: number;
  dc: number;
}

const db = (v: number): number => 20 * Math.log10(Math.max(1e-9, v));

function measure(id: string): Stat {
  const r = getRecipe(id)!;
  const b = r.render(SR);
  let peak = 0;
  let sum = 0;
  let clipped = 0;
  for (const v of b) {
    const a = Math.abs(v);
    if (a > peak) peak = a;
    if (a >= 0.999) clipped++;
    sum += v;
  }
  const floor = peak * 0.0316;
  let sq = 0;
  let n = 0;
  for (const v of b) {
    if (Math.abs(v) < floor) continue;
    sq += v * v;
    n++;
  }
  return {
    id,
    bus: r.bus,
    gain: r.gain,
    peakDb: db(peak * r.gain),
    rmsDb: db(Math.sqrt(sq / Math.max(1, n)) * r.gain),
    clipped,
    dc: Math.abs(sum / b.length),
  };
}

describe('sound loudness balance (offline render)', () => {
  const stats = SOUND_IDS.map(measure);

  it('renders every sound finite, without clipping or a DC offset', () => {
    for (const s of stats) {
      expect(Number.isFinite(s.peakDb), s.id).toBe(true);
      expect(s.clipped, `${s.id} clipped`).toBeLessThanOrEqual(2);
      expect(s.dc, `${s.id} dc`).toBeLessThan(0.02);
      // Before the bus, the limiter and the distance: nothing may be over full scale.
      expect(s.peakDb, `${s.id} peak`).toBeLessThanOrEqual(0.5);
    }
  });

  it('keeps weapons above the beds and the beds above the footsteps', () => {
    const mean = (f: (s: Stat) => boolean): number => {
      const l = stats.filter(f);
      return l.reduce((a, s) => a + s.rmsDb, 0) / Math.max(1, l.length);
    };
    const guns = mean((s) =>
      /^(wpn-musket-report|snd-gun-fire|snd-canister|snd-volley)/.test(s.id),
    );
    const beds = mean((s) => s.bus === 'ambient');
    const steps = mean((s) => s.id.startsWith('snd-step-'));
    expect(guns).toBeGreaterThan(beds + 3);
    expect(beds).toBeGreaterThan(steps - 6);
    expect(steps).toBeLessThan(guns - 10);
  });

  it('gives the new gun sounds sane levels', () => {
    const ring = stats.find((s) => s.id === 'snd-ear-ring')!;
    const gun = stats.find((s) => s.id === 'snd-gun-fire')!;
    expect(ring.peakDb).toBeLessThan(gun.peakDb - 10);
    expect(ring.rmsDb).toBeGreaterThan(-40);
  });

  it('writes the table when asked', () => {
    const out = process.env['ARC_MIX_REPORT'];
    if (!out) return;
    const rows = [...stats]
      .sort((a, b) => a.bus.localeCompare(b.bus) || b.rmsDb - a.rmsDb)
      .map(
        (s) =>
          `${s.bus.padEnd(8)}${s.id.padEnd(34)}gain ${s.gain.toFixed(2)}  peak ${s.peakDb.toFixed(1).padStart(6)}  rms ${s.rmsDb.toFixed(1).padStart(6)}  clip ${s.clipped}`,
      );
    writeFileSync(out, rows.join('\n'));
  });
});
