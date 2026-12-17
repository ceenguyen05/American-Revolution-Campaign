/**
 * Waiting for the dressed crowd behind the loading screen (UI-13).
 *
 * The men are attached a few at a time, and the first draw of each new kind of man builds shaders
 * that stall the frame for a second or more. Done behind the loading screen, the reveal is smooth.
 * The scene's NPC system offers `whenReady()` (reached through the `npc` command's `ready` op);
 * the loading screen awaits it after the mission has loaded and before the reveal. The frame loop
 * keeps running behind the overlay.
 *
 * The wait is bounded and is never a failure: a timeout, a rejection or a missing system is logged
 * and the mission is revealed anyway. Pure over injected functions, so a unit test can drive it
 * without a DOM or a renderer. It imports no UI, gameplay or audio (ADR 0005 s7).
 */
import type { Engine } from '../core/engine';

/** What the NPC system's `whenReady()` resolves to (the fields this wait reads). */
export interface MusterInfo {
  dressed?: number;
  waiting?: number;
  timedOut?: boolean;
}

/** The status line while the men are made ready. */
export const MUSTER_STATUS = 'Mustering the men';

/** The engine's own default for the wait; the outer guard adds a little on top of it. */
export const MUSTER_DEFAULT_MS = 20_000;
const GUARD_EXTRA_MS = 3_000;

/**
 * Missions whose first stage shows dressed men from the first frame (E-16): their start fetches the
 * cast before it begins and the loading screen waits for the men (a longer muster than the default).
 * A slow connection falls back to capsules after a bounded wait; the men are dressed in place later.
 */
export const DRESSED_FROM_START: ReadonlySet<string> = new Set(['a4-midnight-ride']);
/** The muster's wait for such a mission, ms (the default is 20 s). */
export const DRESSED_MUSTER_MS = 40_000;

export type MusterOutcome = 'skipped' | 'ready' | 'timed-out' | 'failed';

export interface MusterSteps {
  /** Starts the wait (null: there is no crowd to wait for). `timeoutMs` only when overridden. */
  ready: ((timeoutMs?: number) => Promise<MusterInfo | null | undefined>) | null;
  /** Shows a line on the loading screen. */
  setStatus(text: string): void;
  /** Written to the console, never shown. */
  log(message: string, detail?: unknown): void;
  /** Overrides the engine's default wait (ms). */
  timeoutMs?: number;
  /** Test seam: the timer. */
  setTimer?: (fn: () => void, ms: number) => unknown;
  clearTimer?: (handle: unknown) => void;
}

const GAVE_UP = Symbol('muster-gave-up');

/** Waits for the crowd, honestly and bounded; never rejects. */
export async function awaitMuster(steps: MusterSteps): Promise<MusterOutcome> {
  if (!steps.ready) return 'skipped';
  const budget = steps.timeoutMs ?? MUSTER_DEFAULT_MS;
  const setTimer = steps.setTimer ?? ((fn, ms) => setTimeout(fn, ms));
  const clearTimer = steps.clearTimer ?? ((h) => clearTimeout(h as ReturnType<typeof setTimeout>));
  let handle: unknown = null;
  try {
    steps.setStatus(MUSTER_STATUS);
    // The engine bounds its own wait; this guard is for a wait that never answers at all.
    const guard = new Promise<typeof GAVE_UP>((resolve) => {
      handle = setTimer(() => resolve(GAVE_UP), budget + GUARD_EXTRA_MS);
    });
    const started = Promise.resolve(
      steps.timeoutMs === undefined ? steps.ready() : steps.ready(steps.timeoutMs),
    );
    const result = await Promise.race([started, guard]);
    if (result === GAVE_UP) {
      // The abandoned wait may still settle (or reject) later; that must not surface.
      started.catch(() => undefined);
      steps.log('The men were not ready in time; the mission starts anyway.');
      return 'timed-out';
    }
    if (result?.timedOut) {
      steps.log('The men were not all ready in time; the mission starts anyway.', {
        dressed: result.dressed ?? 0,
        waiting: result.waiting ?? 0,
      });
      return 'timed-out';
    }
    return 'ready';
  } catch (error) {
    steps.log('The men could not be made ready; the mission starts anyway.', error);
    return 'failed';
  } finally {
    if (handle !== null) clearTimer(handle);
  }
}

declare global {
  interface Window {
    /**
     * Playtest seam, honoured only with `?test=1`: stands in for the crowd's wait so a headless
     * test can hold the loading screen and release it.
     */
    __musterStub?: (timeoutMs?: number) => Promise<MusterInfo | null | undefined>;
  }
}

/** The wait for this engine's crowd, or null when the scene has no NPC system. */
export function crowdReadiness(engine: Engine): MusterSteps['ready'] {
  if (engine.flags.test && typeof window !== 'undefined' && window.__musterStub) {
    return window.__musterStub;
  }
  // A loaded mission answers even before its NPC chunk has attached (mission/commands.ts).
  if (engine.hasCommand('mission.npcReady'))
    return (timeoutMs) =>
      Promise.resolve(engine.command('mission.npcReady', timeoutMs)) as Promise<
        MusterInfo | null | undefined
      >;
  if (!engine.hasCommand('npc')) return null;
  return (timeoutMs) =>
    Promise.resolve(
      timeoutMs === undefined
        ? engine.command('npc', 'ready')
        : engine.command('npc', 'ready', timeoutMs),
    ) as Promise<MusterInfo | null | undefined>;
}

/** `?musterTimeout=ms` (a playtest switch), clamped to 1..60000; undefined when absent or not a number. */
export function musterTimeoutFrom(search: string): number | undefined {
  const raw = new URLSearchParams(search).get('musterTimeout');
  if (raw === null) return undefined;
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? Math.min(60_000, Math.max(1, Math.round(n))) : undefined;
}
