/**
 * Blood and Gore flag (E-17): one value per engine that every system drawing blood reads
 * (the horse's blood pool, NPC wounds, later decals and cannon effects). Default on, as the
 * BRIEF locks it; the app feeds the player's Settings value through the `gore` command.
 *
 * The service is made the first time a system asks for it (`goreFlags(engine)`, from the
 * horse and NPC systems' `attach`), so core imports no gameplay and the main chunk carries
 * none of it. From then on it lives as long as the engine: a mission that ends does not
 * reset the player's choice. Making it registers:
 *   - the command `gore`: `engine.command('gore', 'blood', on)` sets the value (no value
 *     toggles) and returns it; `engine.command('gore', 'state')` returns `{ blood }`;
 *   - the state section `gore` (`state().sections.gore`);
 *   - the "Gore" debug panel (one toggle).
 *
 * Listeners hear every change; a system that only reads the value each frame needs none.
 */
import type { DebugControls, DebugRegistry } from './debug/registry';

/** Command and state section name. */
export const GORE_COMMAND = 'gore';

/** BRIEF Violence row: Blood & Gore defaults on. */
export const GORE_DEFAULT = true;

export interface GoreView {
  /** Blood and gore visuals are drawn. */
  blood: boolean;
}

/** What the flag needs of the engine (structural, so tests can pass a bare engine). */
export interface GoreHost {
  addCommand(name: string, run: (...args: unknown[]) => unknown): () => void;
  addStateSection(name: string, read: () => unknown): () => void;
  readonly debug: DebugRegistry;
}

export class GoreFlags {
  private on = GORE_DEFAULT;
  private readonly listeners = new Set<(blood: boolean) => void>();

  /** Blood and gore visuals are drawn. */
  get blood(): boolean {
    return this.on;
  }

  /** Sets the value; listeners hear it only when it changes. Returns the value. */
  setBlood(on: boolean): boolean {
    if (on === this.on) return on;
    this.on = on;
    for (const fn of [...this.listeners]) fn(on);
    return on;
  }

  /** Calls `fn` on every change (and once now with `now`). Returns the remover. */
  onChange(fn: (blood: boolean) => void, now = false): () => void {
    this.listeners.add(fn);
    if (now) fn(this.on);
    return () => this.listeners.delete(fn);
  }

  view(): GoreView {
    return { blood: this.on };
  }

  /** `engine.command('gore', op, ...args)` (see the file header). */
  command(op: string, args: readonly unknown[]): unknown {
    switch (op) {
      case 'blood':
        return this.setBlood(args[0] === undefined ? !this.on : args[0] !== false);
      case 'state':
        return this.view();
      default:
        throw new Error(`gore: unknown op ${op}`);
    }
  }

  buildPanel(ui: DebugControls): void {
    ui.toggle(
      'blood and gore',
      () => this.on,
      (v) => this.setBlood(v),
    );
  }
}

const services = new WeakMap<object, GoreFlags>();

/**
 * The engine's flag, made (and its command, state section and panel registered) on first
 * use. The same object every call.
 */
export function goreFlags(engine: GoreHost): GoreFlags {
  let g = services.get(engine);
  if (!g) {
    const flags = new GoreFlags();
    g = flags;
    services.set(engine, flags);
    engine.addCommand(GORE_COMMAND, (op, ...args) => flags.command(String(op), args));
    engine.addStateSection(GORE_COMMAND, () => flags.view());
    engine.debug.register('Gore', (ui) => flags.buildPanel(ui));
  }
  return g;
}
