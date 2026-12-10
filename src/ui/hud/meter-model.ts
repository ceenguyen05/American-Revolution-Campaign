/**
 * HUD meter model (UI-12), DOM free. A mission meter (heat, thirst, fatigue; M19) is a 0 to 1
 * gauge the mission clock moves; the host reports it through `MissionUi.setMeter(id, label,
 * value)` at most four times a second. This holds what the HUD last heard, rounds it to whole
 * percents (so a change of less than a percent never touches the DOM) and says how worried to
 * look: full means the worst (a mission fails on a meter condition, never on the gauge alone).
 */

/** How a reading looks: calm, rising, or near full. */
export type MeterLevel = 'steady' | 'rising' | 'severe';

/** Rising from here; text and pattern cues (not colour alone) show it. */
export const RISING_AT = 0.6;
/** Severe from here: the bar turns striped and says so in words. */
export const SEVERE_AT = 0.85;

export interface MeterView {
  id: string;
  /** Player-visible name from the mission data ("Thirst"). */
  label: string;
  /** Whole percent, 0 to 100. */
  percent: number;
  level: MeterLevel;
  /** Short word for the level ("Rising", "Severe"), empty when steady. */
  cue: string;
  /** The reading for assistive tech: "Thirst: 62 percent, rising". */
  text: string;
}

/** A value inside 0..1; anything that is not a number reads as 0. */
export function clampMeter(value: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

export function meterPercent(value: number): number {
  return Math.round(clampMeter(value) * 100);
}

export function meterLevel(percent: number): MeterLevel {
  if (percent >= SEVERE_AT * 100) return 'severe';
  if (percent >= RISING_AT * 100) return 'rising';
  return 'steady';
}

const CUES: Readonly<Record<MeterLevel, string>> = {
  steady: '',
  rising: 'Rising',
  severe: 'Severe',
};

export function meterCue(level: MeterLevel): string {
  return CUES[level];
}

export function meterView(id: string, label: string, value: number): MeterView {
  const percent = meterPercent(value);
  const level = meterLevel(percent);
  const cue = meterCue(level);
  const name = label.trim() === '' ? id : label.trim();
  return {
    id,
    label: name,
    percent,
    level,
    cue,
    text: `${name}: ${percent} percent${cue ? `, ${cue.toLowerCase()}` : ''}`,
  };
}

export function sameMeter(a: MeterView, b: MeterView): boolean {
  return a.id === b.id && a.label === b.label && a.percent === b.percent;
}

/** The meters the HUD knows about, in the order the mission first reported them. */
export class MeterBoard {
  private readonly map = new Map<string, MeterView>();
  private rev = 0;

  /** Bumps whenever anything a view shows has changed. */
  get version(): number {
    return this.rev;
  }

  get size(): number {
    return this.map.size;
  }

  /** Records a reading; true when it changed what is shown. */
  set(id: string, label: string, value: number): boolean {
    if (typeof id !== 'string' || id === '') return false;
    const next = meterView(id, typeof label === 'string' ? label : '', value);
    const prev = this.map.get(id);
    if (prev && sameMeter(prev, next)) return false;
    this.map.set(id, next);
    this.rev++;
    return true;
  }

  clear(): void {
    if (this.map.size === 0) return;
    this.map.clear();
    this.rev++;
  }

  entries(): MeterView[] {
    return [...this.map.values()];
  }
}
