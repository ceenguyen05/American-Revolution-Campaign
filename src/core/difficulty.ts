/**
 * The one difficulty switch (E-21c): Story, Standard or Veteran. It sets the NPC combat
 * difficulty and the musket's (reload time, misfire, aim cone) together, and is kept for the
 * next missions in localStorage (memory in a test run, so tests never depend on an earlier one).
 *
 *   engine.command('difficulty')             -> the level in force
 *   engine.command('difficulty', 'veteran')  -> sets it, applies it to the running systems
 *
 * The NPC system and the musket read `currentDifficulty()` when a mission builds them, so the
 * choice also holds from the first frame of the next mission.
 */
import type { Engine } from './engine';

export type DifficultyLevel = 'story' | 'standard' | 'veteran';
export const DIFFICULTY_LEVELS: readonly DifficultyLevel[] = ['story', 'standard', 'veteran'];
export const DIFFICULTY_KEY = 'american-revolution-campaign:difficulty';

export const isDifficulty = (v: unknown): v is DifficultyLevel =>
  typeof v === 'string' && (DIFFICULTY_LEVELS as readonly string[]).includes(v);

let level: DifficultyLevel | null = null;
let persist = true;

function stored(): DifficultyLevel {
  try {
    const v = typeof localStorage === 'undefined' ? null : localStorage.getItem(DIFFICULTY_KEY);
    return isDifficulty(v) ? v : 'standard';
  } catch {
    return 'standard';
  }
}

/** The level in force. Read once per page from storage, then held. */
export function currentDifficulty(): DifficultyLevel {
  level ??= persist ? stored() : 'standard';
  return level;
}

/** Sets the level for this page and, unless `remember` is false, for the next ones. */
export function setDifficultyLevel(next: DifficultyLevel, remember = true): void {
  level = next;
  if (!remember || !persist) return;
  try {
    if (typeof localStorage !== 'undefined') localStorage.setItem(DIFFICULTY_KEY, next);
  } catch {
    // Not remembered; this page keeps it.
  }
}

/** Test aid: forget the held level and choose whether storage is used. */
export function resetDifficulty(usePersistence = true): void {
  level = null;
  persist = usePersistence;
}

/** Registers the `difficulty` command. Returns a remover. */
export function registerDifficulty(engine: Engine): () => void {
  if (engine.flags.test) resetDifficulty(false);
  const offCommand = engine.addCommand('difficulty', (value) => {
    if (value === undefined) return currentDifficulty();
    if (!isDifficulty(value)) throw new RangeError('difficulty: story, standard or veteran');
    setDifficultyLevel(value);
    if (engine.hasCommand('npc')) engine.command('npc', 'difficulty', value);
    if (engine.hasCommand('musket.set')) engine.command('musket.set', { difficulty: value });
    return value;
  });
  const offSection = engine.addStateSection('difficulty', currentDifficulty);
  return () => {
    offCommand();
    offSection();
  };
}
