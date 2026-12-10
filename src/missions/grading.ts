import type { Grade, GradeMetric, GradingDef } from './schema';

/** Raw numbers the mission runtime collects during a run. */
export interface MissionStats {
  primaryTotal: number;
  primaryDone: number;
  optionalTotal: number;
  optionalDone: number;
  elapsedSeconds: number;
  shotsFired: number;
  shotsHit: number;
  detections: number;
  losses: number;
  /** gradeWeight of every choice resolved this run (hesitations included), each -1…+1. */
  choiceWeights: number[];
}

const GRADE_ORDER: readonly Grade[] = ['S', 'A', 'B', 'C', 'D'];

const clamp01 = (v: number): number => (Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : 0);
const ratio = (done: number, total: number): number => (total <= 0 ? 1 : clamp01(done / total));

/** Normalised 0–1 value of one metric. */
export function metricValue(m: GradeMetric, s: MissionStats): number {
  switch (m.metric) {
    case 'objectives':
      return ratio(s.primaryDone, s.primaryTotal);
    case 'optional':
      return ratio(s.optionalDone, s.optionalTotal);
    case 'choices': {
      if (s.choiceWeights.length === 0) return 0.5;
      const mean = s.choiceWeights.reduce((a, w) => a + w, 0) / s.choiceWeights.length;
      return clamp01((mean + 1) / 2);
    }
    case 'time': {
      if (s.elapsedSeconds <= m.parSeconds) return 1;
      const span = m.maxSeconds - m.parSeconds;
      return span <= 0 ? 0 : clamp01(1 - (s.elapsedSeconds - m.parSeconds) / span);
    }
    case 'accuracy':
      // Not firing is never penalised.
      return s.shotsFired <= 0 ? 1 : clamp01(s.shotsHit / s.shotsFired);
    case 'stealth':
      return m.maxDetections <= 0
        ? s.detections === 0
          ? 1
          : 0
        : clamp01(1 - s.detections / m.maxDetections);
    case 'casualties':
      return m.maxLosses <= 0 ? (s.losses === 0 ? 1 : 0) : clamp01(1 - s.losses / m.maxLosses);
  }
}

/** Weighted score, 0–100. */
export function computeScore(def: GradingDef, s: MissionStats): number {
  let total = 0;
  let weights = 0;
  for (const m of def.metrics) {
    if (m.weight <= 0) continue;
    total += m.weight * metricValue(m, s);
    weights += m.weight;
  }
  return weights <= 0 ? 0 : Math.round((total / weights) * 1000) / 10;
}

export function scoreToGrade(score: number, t: GradingDef['thresholds'], cap?: Grade): Grade {
  let grade: Grade = 'D';
  if (score >= t.S) grade = 'S';
  else if (score >= t.A) grade = 'A';
  else if (score >= t.B) grade = 'B';
  else if (score >= t.C) grade = 'C';
  if (cap && GRADE_ORDER.indexOf(grade) < GRADE_ORDER.indexOf(cap)) grade = cap;
  return grade;
}

export function gradeMission(
  def: GradingDef,
  s: MissionStats,
  cap?: Grade,
): { score: number; grade: Grade } {
  const score = computeScore(def, s);
  return { score, grade: scoreToGrade(score, def.thresholds, cap) };
}

/** True if `a` is a better grade than `b` (for best-grade tracking). */
export function isBetterGrade(a: Grade, b: Grade | undefined): boolean {
  return b === undefined || GRADE_ORDER.indexOf(a) < GRADE_ORDER.indexOf(b);
}
