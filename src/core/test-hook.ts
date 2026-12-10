/**
 * Test hook on `window.__game`, installed only with `?test=1` (a lazy chunk). The sim
 * runs in manual-step mode, so automated playthroughs advance exact step counts and get
 * identical results on any machine. Harmless in a single-player offline game.
 */
import type { Engine, EngineState } from './engine';
import type { InputFrame } from './input-script';
import { APP_VERSION } from './version';
import type {
  CheckpointData,
  MissionEvent,
  MissionResult,
  MissionRuntimeState,
} from '../missions/runtime-api';

/** Ten minutes of sim per call is plenty; larger values are almost certainly a typo. */
export const MAX_STEPS_PER_CALL = 36_000;

export interface GameTestHook {
  readonly version: string;
  /** Resolves once the engine and everything it waits on are ready. */
  ready(): Promise<void>;
  /** Advances exactly n fixed steps (1/60 s each) and returns the new state. */
  step(n: number): EngineState;
  state(): EngineState;
  /**
   * Queues scripted input, consumed one fixed step at a time (replaces keyboard and mouse
   * while queued). Call `step(n)` to play it. Returns the steps now pending.
   */
  input(frames: InputFrame[]): number;
  /** Drops any queued scripted input. */
  clearInput(): void;
  /** Moves the player's feet to [x, y, z] (y omitted = on the ground). */
  teleport(x: number, z: number, y?: number): void;
  /** Runs a command a system registered with `engine.addCommand`. */
  command(name: string, ...args: unknown[]): unknown;
  /** Mission host (E-06); its commands are registered by src/gameplay/mission/commands.ts. */
  readonly mission: MissionTestHook;
  /** Player musket (E-07, `?scene=test`); commands from src/gameplay/weapons/player-musket.ts. */
  readonly musket: MusketTestHook;
}

/** `__game.musket`: presses apply on the next step; call `step(n)` to play them. */
export interface MusketTestHook {
  /** Pull the trigger (at half cock it makes ready first, 0.9 s). */
  fire(): void;
  /** Start or resume a reload, or run a misfire remedy. */
  reload(): void;
  /** Pick the vent and change a worn flint. */
  tend(): void;
  /** Hold the piece raised (true), lowered (false) or back to the devices (null). */
  aim(on: boolean | null): void;
  /** Test setup: rounds, loaded, weather, windy, coveredLock, difficulty, fouling... */
  set(patch: Record<string, unknown>): void;
  /** `state().sections.musket`. */
  state(): unknown;
}

/** `__game.mission`: drives the mission runtime with the stub world and UI. */
export interface MissionTestHook {
  /** Validates and starts a `MissionDef` (replacing any running one); returns its summary. */
  load(
    def: unknown,
    options?: { skipIntro?: boolean; choiceTimerSeconds?: number | null; autoHesitate?: boolean },
  ): unknown;
  unload(): void;
  /** Full serializable runtime state, or null when no mission is loaded. */
  state(): MissionRuntimeState | null;
  /** Phase, stage, role, clock, holds, open choice, flags, objectives, timers. */
  summary(): unknown;
  /** Queues a world event; it applies on the next step. */
  inject(event: MissionEvent): void;
  /** Answers the open choice card (null = hesitate); applies on the next step. */
  choose(option: string | null): void;
  /** The open choice card, or null. */
  choice(): unknown;
  /** Calls the runtime made into the stub world and UI, prefixed with the step number. */
  calls(): string[];
  /** The runtime's own log (events, actions, triggers, choices). */
  log(): unknown[];
  result(): MissionResult | null;
  lastCheckpoint(): CheckpointData | null;
  restore(checkpoint: CheckpointData): void;
}

declare global {
  interface Window {
    __game?: GameTestHook;
  }
}

export function createTestHook(engine: Engine): GameTestHook {
  return {
    version: APP_VERSION,
    ready: () => engine.ready(),
    step(n: number) {
      if (!Number.isInteger(n) || n < 0 || n > MAX_STEPS_PER_CALL) {
        throw new RangeError(`step(n) needs an integer from 0 to ${MAX_STEPS_PER_CALL}`);
      }
      engine.step(n);
      return engine.state();
    },
    state: () => engine.state(),
    input(frames: InputFrame[]) {
      engine.scriptedInput.push(frames);
      return engine.scriptedInput.pendingSteps;
    },
    clearInput: () => engine.scriptedInput.clear(),
    teleport(x: number, z: number, y?: number) {
      engine.command('teleport', x, z, y);
    },
    command: (name: string, ...args: unknown[]) => engine.command(name, ...args),
    mission: {
      load: (def, options) => engine.command('mission.load', def, options),
      unload: () => void engine.command('mission.unload'),
      state: () => engine.command('mission.state') as MissionRuntimeState | null,
      summary: () => engine.command('mission.summary'),
      inject: (event) => void engine.command('mission.inject', event),
      choose: (option) => void engine.command('mission.choose', option),
      choice: () => engine.command('mission.choice'),
      calls: () => engine.command('mission.calls') as string[],
      log: () => engine.command('mission.log') as unknown[],
      result: () => engine.command('mission.result') as MissionResult | null,
      lastCheckpoint: () => engine.command('mission.lastCheckpoint') as CheckpointData | null,
      restore: (checkpoint) => void engine.command('mission.restore', checkpoint),
    },
    musket: {
      fire: () => void engine.command('musket.press', 'fire'),
      reload: () => void engine.command('musket.press', 'reload'),
      tend: () => void engine.command('musket.press', 'tend'),
      aim: (on) => void engine.command('musket.hold', 'aim', on),
      set: (patch) => void engine.command('musket.set', patch),
      state: () => engine.command('musket.state'),
    },
  };
}

export function installTestHook(
  engine: Engine,
  target: { __game?: GameTestHook } = window,
): GameTestHook {
  const hook = createTestHook(engine);
  target.__game = hook;
  return hook;
}
