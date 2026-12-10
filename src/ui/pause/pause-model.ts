/**
 * Pause menu model, DOM free (UI-02b): the entries and how the objectives read in the list.
 */
export type PauseEntryId =
  'resume' | 'objectives' | 'how-to-play' | 'settings' | 'restart' | 'quit';

export interface PauseEntry {
  id: PauseEntryId;
  label: string;
}

/** Entries in display order. */
export const PAUSE_ENTRIES: readonly PauseEntry[] = [
  { id: 'resume', label: 'Resume' },
  { id: 'objectives', label: 'Objectives' },
  { id: 'how-to-play', label: 'How to Play' },
  { id: 'settings', label: 'Settings' },
  { id: 'restart', label: 'Restart Mission' },
  { id: 'quit', label: 'Quit to title' },
];

/** An objective as the mission UI tracks it (structural, so this module imports nothing). */
export interface ObjectiveLike {
  id: string;
  text: string;
  state: string;
  optional: boolean;
}

export interface ObjectiveLine {
  id: string;
  text: string;
  /** Short state label shown beside the text. */
  status: string;
  state: 'active' | 'complete' | 'failed';
  optional: boolean;
}

const STATUS: Record<ObjectiveLine['state'], string> = {
  active: 'In progress',
  complete: 'Done',
  failed: 'Failed',
};

/** Lines for the Objectives screen: primary objectives first, then optional, hidden ones left out. */
export function objectiveLines(entries: readonly ObjectiveLike[]): ObjectiveLine[] {
  const lines: ObjectiveLine[] = [];
  for (const e of entries) {
    if (e.state !== 'active' && e.state !== 'complete' && e.state !== 'failed') continue;
    const state = e.state;
    lines.push({ id: e.id, text: e.text, status: STATUS[state], state, optional: e.optional });
  }
  return lines.sort((a, b) => Number(a.optional) - Number(b.optional));
}
