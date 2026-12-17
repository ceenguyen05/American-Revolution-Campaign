/**
 * The live consumers of the player settings (UI-02b). The Settings screen only writes values
 * (src/ui/settings); this module, outside src/ui because it touches audio and gameplay objects
 * (ADR 0005 s7), applies them at once and again on every change:
 *
 *   master, music,      audio bus levels (`AudioBackend.setBusGain`)
 *   effects, ambience
 *   mouse sensitivity,  `Player.applySettings`
 *   invert, view angle
 *   hud                 `setHudElements` (and the HUD's own changes are saved back)
 *   captions size/speed `MissionUiHandle.setCaptionScale / setCaptionSpeed`
 *   crouch              `Player.applySettings({ crouchToggle })`
 *   reduce motion       head bob off in the player (`applySettings({ headBob })`), plus the page
 *                       attributes for the CSS (`wireDisplaySettings`)
 *   caption background, colour-safe palette: page attributes (`wireDisplaySettings`)
 *   choice timer        read by the mission UI when a card opens (see boot options)
 *   preset              the graphics service (its own store; applies when a mission starts)
 *   blood and gore      `engine.command('gore', 'blood', on)` once the engine's gore flag exists
 *                       (`wireBloodSetting`); the horse and NPC systems both read that flag
 */
import type { AudioHost } from '../audio';
import type { GraphicsService } from '../core/capabilities/graphics';
import { getPackLoader } from '../core/assets/pack-loader';
import {
  ACTIONS,
  inputLabel,
  rebind,
  sanitizeKeybinds,
  type Action,
  type Keybinds,
} from '../gameplay/player/keybinds';
import { onHudElementsChange, setHudCaptions, setHudElements } from '../ui/hud/api';
import {
  applyDisplayPreferences,
  CAPTION_SCALE,
  CAPTION_SPEED,
  HEAD_BOB_SCALE,
  effectiveReduceMotion,
  type PlayerSettings,
  type SettingsController,
} from '../ui/settings';
import type { ControlsControl, DifficultyControl, GraphicsControl } from '../ui/settings';
import { currentDifficulty, setDifficultyLevel } from '../core/difficulty';
import { effectivePreset } from '../core/capabilities/graphics';
import { NO_PLAYER_GRAPHICS } from '../core/settings/graphics-settings';

/** The graphics service seen as the Settings screen's preset control. */
export function graphicsControl(service: GraphicsService): GraphicsControl {
  return {
    preset: () => service.settings.preset,
    recommended: () => service.recommendation?.preset ?? null,
    setPreset: (preset) => void service.setPreset(preset),
    detail: () => ({ ...service.choice.player }),
    presetScale: () =>
      effectivePreset({ ...service.choice, player: NO_PLAYER_GRAPHICS }).resolutionScale,
    setFrameCap: (cap) => void service.setFrameCap(cap),
    setResolutionScale: (scale) => void service.setResolutionScale(scale),
    setShadows: (shadows) => void service.setShadows(shadows),
    setGrass: (grass) => void service.setGrass(grass),
    setPostFx: (postFx) => void service.setPostFx(postFx),
  };
}

/** The engine's `difficulty` command seen as the Settings screen's Difficulty row. */
export function difficultyControl(engine: {
  hasCommand(name: string): boolean;
  command(name: string, ...args: unknown[]): unknown;
}): DifficultyControl {
  return {
    level: () => currentDifficulty(),
    set(level) {
      // The command also reaches the running NPCs and musket; without it (a bare page) only the level is kept.
      if (engine.hasCommand('difficulty')) engine.command('difficulty', level);
      else setDifficultyLevel(level);
    },
  };
}

/** Names for the Controls tab, in the order the rows show. */
const ACTION_LABELS: Readonly<Record<Action, string>> = {
  forward: 'Move forward',
  back: 'Move back',
  left: 'Step left',
  right: 'Step right',
  run: 'Run',
  jump: 'Jump',
  crouch: 'Crouch',
  interact: 'Interact',
  fire: 'Fire',
  aim: 'Aim',
  reload: 'Reload',
  tend: 'Pick the vent, change the flint',
  melee: 'Butt stroke',
  bayonet: 'Fix or remove the bayonet',
};

/** The bindings in force: the defaults with the player's saved changes on top. */
export const keybindsFrom = (settings: SettingsController): Keybinds =>
  sanitizeKeybinds(settings.get().keybinds);

const isAction = (id: string): id is Action => (ACTIONS as readonly string[]).includes(id);

/**
 * The Controls tab's table (UI-09): reads and writes `keybinds` in the saved settings, so a
 * remap is kept at once and `wireKeybinds` hands it to the input device.
 */
export function controlsControl(settings: SettingsController): ControlsControl {
  const save = (table: Keybinds): void => {
    const record: Record<string, string[]> = {};
    for (const a of ACTIONS) record[a] = [...table[a]];
    settings.set({ keybinds: record });
  };
  return {
    actions: ACTIONS.map((id) => ({ id, label: ACTION_LABELS[id] })),
    bindings: () => keybindsFrom(settings),
    label: inputLabel,
    rebind(actionId, code, slot) {
      if (!isAction(actionId)) return [];
      const before = keybindsFrom(settings);
      const after = rebind(before, actionId, code, slot);
      save(after);
      return ACTIONS.filter((a) => before[a].includes(code) && !after[a].includes(code));
    },
    clear(actionId, slot) {
      if (!isAction(actionId)) return;
      const before = keybindsFrom(settings);
      save({ ...before, [actionId]: before[actionId].filter((_, i) => i !== slot) });
    },
    reset: () => void settings.set({ keybinds: {} }),
  };
}

/** What the keybind wiring needs of the player's input device. */
export interface KeybindTarget {
  setKeybinds(binds: Keybinds): void;
}

/**
 * Hands the saved bindings to the input device now and whenever they change (the device may
 * not exist, as in a mission with `?stubUi=1`; then nothing happens). Returns the remover.
 */
export function wireKeybinds(
  settings: SettingsController,
  input: () => KeybindTarget | null | undefined,
): () => void {
  let last = JSON.stringify(keybindsFrom(settings));
  input()?.setKeybinds(keybindsFrom(settings));
  return settings.subscribe(() => {
    const table = keybindsFrom(settings);
    const text = JSON.stringify(table);
    if (text === last) return;
    last = text;
    input()?.setKeybinds(table);
  });
}

/** "Clear downloaded missions": deletes the stored mission packs, resolves how many. */
export const clearDownloadedMissions = (): Promise<number> => getPackLoader().clearDownloaded();

/** Applies the four volume sliders and their mute boxes to the audio buses, now and on change. */
export function wireAudioSettings(settings: SettingsController, host: AudioHost): () => void {
  const apply = (s: PlayerSettings): void => {
    host.backend.setMuted('master', s.muted.master);
    host.backend.setMuted('music', s.muted.music);
    host.backend.setMuted('sfx', s.muted.effects);
    host.backend.setMuted('ambient', s.muted.ambient);
    host.backend.setBusGain('master', s.master);
    host.backend.setBusGain('music', s.music);
    host.backend.setBusGain('sfx', s.effects);
    host.backend.setBusGain('ambient', s.ambient);
  };
  apply(settings.get());
  return settings.subscribe(apply);
}

let hudWired = false;

/**
 * HUD element switches: the saved choices go to the HUD (which may not exist yet), and a
 * change made elsewhere (a test, the H key's siblings) is saved. Once per page.
 */
export function wireHudSettings(settings: SettingsController): void {
  if (hudWired) return;
  hudWired = true;
  setHudElements(settings.get().hud);
  settings.subscribe((s) => void setHudElements(s.hud));
  onHudElementsChange((elements) => {
    const now = settings.get().hud;
    if (JSON.stringify(now) !== JSON.stringify(elements)) settings.set({ hud: elements });
  });
}

let displayWired = false;

/**
 * Caption backing, colour-safe palette and reduced motion: sets the page attributes the CSS keys
 * off, now and on every change (also when the system asks for reduced motion). Once per page.
 */
export function wireDisplaySettings(settings: SettingsController): void {
  if (displayWired) return;
  displayWired = true;
  applyDisplayPreferences(settings);
}

export interface MissionSettingsTargets {
  /** The mission UI (null with `?stubUi=1`). */
  ui: {
    setCaptionScale(s: number): void;
    setCaptionSpeed(s: number): void;
    setSoundCues?(on: boolean): void;
  } | null;
  /** The player (crouch mode, head bob, mouse look and field of view). */
  player: {
    applySettings(patch: {
      crouchToggle?: boolean;
      headBob?: boolean;
      bobScale?: number;
      mouseSensitivity?: number;
      invertY?: boolean;
      fov?: number;
    }): void;
  } | null;
  /** True when the page's query fixed the caption speed (a playtest switch); settings leave it alone. */
  captionSpeedFixed: boolean;
}

/** `DEFAULT_PLAYER_SETTINGS.mouseSensitivity` (a unit test holds the two together). */
export const BASE_MOUSE_DEG_PER_PX = 0.08;

const systemPrefersReducedMotion = (): boolean =>
  typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Applies the caption, control and view settings to the running mission, now and on change. */
export function wireMissionSettings(
  settings: SettingsController,
  targets: MissionSettingsTargets,
): () => void {
  const apply = (s: PlayerSettings): void => {
    setHudCaptions({
      scale: CAPTION_SCALE[s.captionSize],
      speed: targets.captionSpeedFixed ? 1 : CAPTION_SPEED[s.captionSpeed],
    });
    targets.ui?.setCaptionScale(CAPTION_SCALE[s.captionSize]);
    if (!targets.captionSpeedFixed) targets.ui?.setCaptionSpeed(CAPTION_SPEED[s.captionSpeed]);
    targets.ui?.setSoundCues?.(s.soundCues);
    const bob = effectiveReduceMotion(s, systemPrefersReducedMotion()) ? 'off' : s.headBob;
    targets.player?.applySettings({
      crouchToggle: s.crouch === 'toggle',
      headBob: bob !== 'off',
      bobScale: HEAD_BOB_SCALE[bob],
      mouseSensitivity: BASE_MOUSE_DEG_PER_PX * s.lookSensitivity,
      invertY: s.invertY,
      fov: s.fov,
    });
  };
  apply(settings.get());
  return settings.subscribe(apply);
}

/** What the blood wiring needs of the engine (structural, so src/app takes no engine import). */
export interface BloodTarget {
  hasCommand(name: string): boolean;
  command(name: string, ...args: unknown[]): unknown;
  addStepSystem(name: string, run: () => void): () => void;
}

/**
 * The engine's Blood and Gore command (E-17): one flag per engine that the horse and NPC systems
 * both read. Its `blood` op takes the on/off value. The `horse blood` op is an alias of it.
 */
export const GORE_COMMAND = 'gore';

const bloodWired = new WeakMap<object, () => void>();

/**
 * Blood and Gore (default on): sends the setting as `engine.command('gore', 'blood', on)` once the
 * flag exists, at wiring and on every change. The flag is made when the first horse or NPC system
 * attaches (the horse's `attach` makes it too, so one send covers horse missions with no NPCs) and
 * then lives as long as the engine, but those systems load lazily, possibly after the mission has
 * started. A cheap step system therefore watches for the command and sends the current value the
 * moment it appears (and again if it ever goes away and comes back). Without it nothing is sent and
 * nothing throws. One wiring per engine: a second call replaces the first. Returns a remover.
 */
export function wireBloodSetting(settings: SettingsController, engine: BloodTarget): () => void {
  bloodWired.get(engine)?.();
  let present = false;
  const send = (): void => {
    present = engine.hasCommand(GORE_COMMAND);
    if (present) engine.command(GORE_COMMAND, 'blood', settings.get().bloodGore);
  };
  send();
  const off = settings.subscribe(send);
  const offStep = engine.addStepSystem('blood-wire', () => {
    const now = engine.hasCommand(GORE_COMMAND);
    if (now === present) return;
    if (now) send();
    else present = false;
  });
  const remove = (): void => {
    off();
    offStep();
    if (bloodWired.get(engine) === remove) bloodWired.delete(engine);
  };
  bloodWired.set(engine, remove);
  return remove;
}
