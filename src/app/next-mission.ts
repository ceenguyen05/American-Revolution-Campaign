/** The mission that follows another in campaign order among those with data (the released ones). */
export interface NextCandidate {
  id: string;
  order: number;
  role: { sex: string };
}

export interface NextMission {
  id: string;
  /** The role still needs the player's pick, so the start goes through the campaign list. */
  needsPick: boolean;
}

/** The next released mission after `from`, or null when there is none. */
export function nextReleased(
  all: Iterable<NextCandidate>,
  from: { order: number },
  picks: Readonly<Record<string, unknown>>,
): NextMission | null {
  let best: NextCandidate | null = null;
  for (const m of all) if (m.order > from.order && (!best || m.order < best.order)) best = m;
  if (!best) return null;
  return { id: best.id, needsPick: best.role.sex === 'choice' && picks[best.id] === undefined };
}
