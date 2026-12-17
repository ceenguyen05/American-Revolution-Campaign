/**
 * The game's event map. Core declares the engine-level events here; other folders add
 * their own through module augmentation, so core never imports them:
 *
 *   declare module '../core/game-events' {
 *     interface GameEvents { 'weapon.fired': { shooter: number; weapon: string } }
 *   }
 */
export interface GameEvents {
  /** The engine finished booting and the first frame ran. */
  'engine.ready': { seed: string; test: boolean };
  /** Choice bullet-time started or ended (sim slows, UI stays real-time). */
  'time.choiceFreeze': { active: boolean };
  'time.paused': { paused: boolean };
  /** A hold on the sim was set or released (a loading screen, the mission clock). */
  'time.hold': { reason: string; held: boolean };
  /** The clamp dropped sim time this frame (a long hitch). */
  'loop.dropped': { seconds: number };
  /** Capability detection finished; `preset` is what the next scene will use. */
  'graphics.ready': { preset: string; backend: string; presetSource: string };
  /** The player changed the preset or backend (applies when the next scene builds its renderer). */
  'graphics.changed': {
    preset: string;
    backend: string;
    reloadNeeded: boolean;
    /** The frame cap now in force (fps), null for the display's rate. */
    frameCap?: number | null;
    /** The player's resolution scale, null for the preset's. */
    resolutionScale?: number | null;
  };
  /** A newer build is installed and waiting; the title screen offers a reload. */
  'app.updateAvailable': { version: string };
}
