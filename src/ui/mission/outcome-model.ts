/** Text for the outcome screen, DOM free (UI-01). */
import type { MissionStats } from '../../missions/grading';
import type { MissionResult } from '../../missions/runtime-api';
import type { ChoiceNodeDef, OutcomeKind } from '../../missions/schema';

/** `m:ss` from seconds; hours roll into minutes (a mission runs 8 to 15 minutes). */
export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.round(Number.isFinite(seconds) ? seconds : 0));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

export function outcomeHeading(kind: OutcomeKind): string {
  switch (kind) {
    case 'pass':
      return 'Mission complete';
    case 'fail':
      return 'Mission failed';
    case 'whatif':
      return 'A different history';
  }
}

/** Hit rate as a whole percent, or null when nothing was fired. */
export function accuracyPercent(
  stats: Pick<MissionStats, 'shotsFired' | 'shotsHit'>,
): number | null {
  if (stats.shotsFired <= 0) return null;
  return Math.round((Math.min(stats.shotsHit, stats.shotsFired) / stats.shotsFired) * 100);
}

export interface StatRow {
  label: string;
  value: string;
}

/** Rows for the stats block. Rows with nothing to report are left out. */
export function outcomeStatRows(result: MissionResult): StatRow[] {
  const s = result.stats;
  const rows: StatRow[] = [{ label: 'Time', value: formatClock(result.elapsedSeconds) }];
  if (s.primaryTotal > 0) {
    rows.push({ label: 'Objectives', value: `${s.primaryDone} of ${s.primaryTotal}` });
  }
  if (s.optionalTotal > 0) {
    rows.push({ label: 'Optional', value: `${s.optionalDone} of ${s.optionalTotal}` });
  }
  const acc = accuracyPercent(s);
  if (acc !== null) {
    rows.push({ label: 'Shots', value: `${s.shotsFired} fired, ${s.shotsHit} hit (${acc}%)` });
  }
  rows.push({ label: 'Times spotted', value: String(s.detections) });
  rows.push({ label: 'Losses', value: String(s.losses) });
  if (result.score !== undefined)
    rows.push({ label: 'Score', value: String(Math.round(result.score)) });
  return rows;
}

export interface ChoiceRow {
  /** The question the player faced, when the card was shown in this session. */
  prompt: string | null;
  /** What the player picked ("Hesitated" for a timeout). */
  pick: string;
  summary: string;
}

/**
 * Pairs each resolved choice with the prompt and option label recorded when its card was
 * shown. A choice restored from a save has no record; it shows the summary alone.
 */
export function outcomeChoiceRows(
  result: MissionResult,
  seen: ReadonlyMap<string, ChoiceNodeDef>,
): ChoiceRow[] {
  return result.choices.map((c) => {
    const node = seen.get(c.node);
    const label =
      c.option === null ? 'Hesitated' : node?.options.find((o) => o.id === c.option)?.label;
    return { prompt: node?.prompt ?? null, pick: label ?? 'Chosen', summary: c.summary };
  });
}
