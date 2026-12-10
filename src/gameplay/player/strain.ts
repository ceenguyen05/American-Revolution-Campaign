/**
 * What a mission meter does to the player (E-33). The sheets name Thirst and Heat as stamina
 * states ("stamina and aim drain slowly"; M18, M19) and give no numbers, so these are defaults
 * (G), tuned in the Musket panel:
 *
 * - Strain is 0 until a meter passes `from` (half full), then climbs to 1 at a full meter.
 *   With several meters the worst one counts.
 * - A strained player runs slower (down to `1 - runCut` of the run speed at full strain;
 *   walking is untouched, so a thirsty man can still walk to the spring) and his aim cone
 *   widens (`1 + cone` times at full strain, in the musket).
 * - Nothing touches health or the fail conditions: data decides those (`meter` conditions).
 *
 * Pure: the bus feed (`mission.meter` events, which the runtime sends on every change and after
 * a restore) and the reset on `mission.ended` are wired in PlayerMusket.attach.
 */
export const STRAIN = {
  from: 0.5,
  runCut: 0.3,
  cone: 0.6,
} as const;

/** Strain 0..1 for a meter value 0..1. */
export function strainOf(value: number, from: number = STRAIN.from): number {
  if (!(value > from)) return 0;
  return Math.min(1, (value - from) / Math.max(1e-6, 1 - from));
}

export class PlayerStrain {
  /** Meter values by id. */
  private readonly values = new Map<string, number>();
  /** Worst strain over the meters. */
  level = 0;

  set(id: string, value: number): void {
    this.values.set(id, value);
    let worst = 0;
    for (const v of this.values.values()) worst = Math.max(worst, strainOf(v));
    this.level = worst;
  }

  /** Debug and tests: holds the strain at `level` (0..1) through a meter named `debug`. */
  setLevel(level: number): void {
    this.set('debug', STRAIN.from + Math.min(1, Math.max(0, level)) * (1 - STRAIN.from));
  }

  reset(): void {
    this.values.clear();
    this.level = 0;
  }

  /** Run-speed multiplier at the current strain. */
  get runScale(): number {
    return 1 - STRAIN.runCut * this.level;
  }

  /** Aim cone multiplier at the current strain. */
  get coneScale(): number {
    return 1 + STRAIN.cone * this.level;
  }
}
