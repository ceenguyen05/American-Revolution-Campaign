/**
 * Settings screen (UI-02b), one panel used by the title menu and the pause menu. Every control
 * writes through the settings controller (saved at once, applied live by the consumers that
 * subscribe to it); graphics goes to the graphics service through a small structural view, so
 * this module imports no engine, gameplay or renderer (ADR 0005 s7). Strings go in through
 * textContent only.
 */
import { CAPTION_BACKDROPS, type CaptionBackdrop } from './a11y-model';
import {
  CAPTION_SIZES,
  CAPTION_SPEEDS,
  CHOICE_TIMER_MODES,
  CROUCH_MODES,
  percentLabel,
  type CaptionSize,
  type CaptionSpeedMode,
  type ChoiceTimerMode,
  type CrouchMode,
  type PlayerSettings,
} from './settings-model';
import type { SettingsController } from './settings-controller';
import type { HudElements } from '../hud/visibility-model';
import {
  createControlsPanel,
  type ControlsAction,
  type ControlsControl,
  type ControlsPanelHandle,
} from './controls-view';
import './settings.css';

export type { ControlsAction, ControlsControl };

export type GraphicsPresetId = 'low' | 'medium' | 'high' | 'ultra';
const PRESET_IDS: readonly GraphicsPresetId[] = ['low', 'medium', 'high', 'ultra'];

/** What the Settings screen needs from the graphics service. */
export interface GraphicsControl {
  /** The player's preset; null means Auto. */
  preset(): GraphicsPresetId | null;
  /** The preset Auto would pick on this machine, if detection has finished. */
  recommended(): GraphicsPresetId | null;
  setPreset(preset: GraphicsPresetId | null): void;
}

export interface SettingsViewOptions {
  doc?: Document;
  settings: SettingsController;
  /** Without it the graphics section is left out. */
  graphics?: GraphicsControl | null;
  /** Deletes the downloaded mission packs and resolves how many were removed. Without it the row is left out. */
  clearDownloaded?: () => Promise<number>;
  /** Adds a "Content notice" button to Gameplay that reopens the first-launch notice (UI-06). */
  contentNotice?: () => void;
  /**
   * Adds a "Character" row to Gameplay: `label` is the current pick, `change` opens the picker,
   * `hint` replaces the row's line of help, `available` (default true) leaves the row out when
   * no mission in the build asks for a pick.
   */
  character?: {
    label(): string;
    change(done: () => void): void;
    hint?: string;
    available?(): boolean;
  };
  /** Adds the Controls tab (key rebinding). Without it Settings has one page, as before. */
  controls?: ControlsControl | null;
  /** Back button (and Escape when this view handles it). */
  onBack(): void;
  /** Text of the Back button; default "Back". */
  backLabel?: string;
}

export interface SettingsViewHandle {
  readonly element: HTMLElement;
  /** Redraws every control from the current settings. */
  refresh(): void;
  focusFirst(): void;
  /** True while the clear-downloaded confirm step is showing (Escape closes that first). */
  confirming(): boolean;
  cancelConfirm(): void;
  /** The tab showing. */
  tab(): 'general' | 'controls';
  showTab(tab: 'general' | 'controls'): void;
  /** True while a binding waits for a key (Escape belongs to that, not to the menu). */
  capturing(): boolean;
  dispose(): void;
}

const CHOICE_TIMER_LABELS: Record<ChoiceTimerMode, string> = {
  on: 'On',
  off: 'Off',
  longer: 'Longer',
};
const SIZE_LABELS: Record<CaptionSize, string> = {
  small: 'Small',
  medium: 'Medium',
  large: 'Large',
  xlarge: 'Extra large',
};
const BACKDROP_LABELS: Record<CaptionBackdrop, string> = {
  light: 'Light',
  normal: 'Normal',
  solid: 'Solid',
};
const SPEED_LABELS: Record<CaptionSpeedMode, string> = {
  slow: 'Slower',
  normal: 'Normal',
  fast: 'Faster',
};
const CROUCH_LABELS: Record<CrouchMode, string> = { hold: 'Hold', toggle: 'Toggle' };
const PRESET_LABELS: Record<GraphicsPresetId, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
  ultra: 'Ultra',
};
const HUD_LABELS: ReadonlyArray<[keyof HudElements, string]> = [
  ['compass', 'Compass'],
  ['objective', 'Objective line'],
  ['ammo', 'Rounds and musket state'],
  ['crosshair', 'Crosshair'],
];

export function createSettingsView(options: SettingsViewOptions): SettingsViewHandle {
  const doc = options.doc ?? document;
  const { settings, graphics } = options;
  const redraws: Array<() => void> = [];
  const disposers: Array<() => void> = [];

  const make = <K extends keyof HTMLElementTagNameMap>(
    tag: K,
    className?: string,
    text?: string,
  ): HTMLElementTagNameMap[K] => {
    const el = doc.createElement(tag);
    if (className) el.className = className;
    if (text !== undefined) el.textContent = text;
    return el;
  };

  const element = make('section', 'arc-set');
  element.dataset['testid'] = 'settings';
  element.setAttribute('aria-label', 'Settings');
  element.append(make('h2', 'arc-set__title', 'Settings'));
  const tabBar = make('div', 'arc-set__tabs');
  tabBar.setAttribute('role', 'tablist');
  tabBar.hidden = !options.controls;
  element.append(tabBar);
  const body = make('div', 'arc-set__body');
  body.dataset['testid'] = 'settings-general';
  element.append(body);

  const section = (title: string): HTMLElement => {
    const s = make('div', 'arc-set__section');
    s.append(make('h3', 'arc-set__heading', title));
    body.append(s);
    return s;
  };

  const row = (parent: HTMLElement, label: string, note?: string): HTMLElement => {
    const r = make('div', 'arc-set__row');
    const l = make('div', 'arc-set__label');
    l.append(make('span', 'arc-set__name', label));
    if (note) l.append(make('span', 'arc-set__note', note));
    const c = make('div', 'arc-set__control');
    r.append(l, c);
    parent.append(r);
    return c;
  };

  /** A set of mutually exclusive buttons (radio buttons for the keyboard and screen readers). */
  function segmented<T extends string>(
    parent: HTMLElement,
    key: string,
    label: string,
    values: ReadonlyArray<{ value: T; label: string }>,
    get: () => T | null,
    set: (v: T) => void,
    note?: string,
  ): void {
    const c = row(parent, label, note);
    const group = make('div', 'arc-set__seg');
    group.setAttribute('role', 'radiogroup');
    group.setAttribute('aria-label', label);
    const buttons = new Map<T, HTMLButtonElement>();
    for (const v of values) {
      const b = make('button', 'arc-set__opt', v.label);
      b.type = 'button';
      b.setAttribute('role', 'radio');
      b.dataset['testid'] = `settings-${key}-${v.value}`;
      b.addEventListener('click', () => set(v.value));
      buttons.set(v.value, b);
      group.append(b);
    }
    c.append(group);
    const draw = (): void => {
      const now = get();
      for (const [v, b] of buttons) {
        const on = v === now;
        b.setAttribute('aria-checked', String(on));
        b.dataset['on'] = String(on);
      }
    };
    redraws.push(draw);
  }

  function slider(
    parent: HTMLElement,
    key: string,
    label: string,
    get: () => number,
    set: (v: number) => void,
  ): void {
    const c = row(parent, label);
    const input = make('input', 'arc-set__range');
    input.type = 'range';
    input.min = '0';
    input.max = '100';
    input.step = '1';
    input.dataset['testid'] = `settings-${key}`;
    input.setAttribute('aria-label', label);
    const out = make('span', 'arc-set__value');
    out.dataset['testid'] = `settings-${key}-value`;
    input.addEventListener('input', () => {
      const v = Number(input.value) / 100;
      out.textContent = percentLabel(v);
      set(v);
    });
    c.append(input, out);
    redraws.push(() => {
      const v = get();
      input.value = String(Math.round(v * 100));
      out.textContent = percentLabel(v);
    });
  }

  function toggle(
    parent: HTMLElement,
    key: string,
    label: string,
    get: () => boolean,
    set: (v: boolean) => void,
    note?: string,
  ): void {
    const c = row(parent, label, note);
    const input = make('input', 'arc-set__check');
    input.type = 'checkbox';
    input.dataset['testid'] = `settings-${key}`;
    input.setAttribute('aria-label', label);
    input.addEventListener('change', () => set(input.checked));
    c.append(input);
    redraws.push(() => {
      input.checked = get();
    });
  }

  const get = (): PlayerSettings => settings.get();

  // ---- graphics ----
  if (graphics) {
    const g = section('Graphics');
    const autoLabel = (): string => {
      const rec = graphics.recommended();
      return rec ? `Auto (${PRESET_LABELS[rec]})` : 'Auto';
    };
    const values: Array<{ value: GraphicsPresetId | 'auto'; label: string }> = [
      { value: 'auto', label: 'Auto' },
      ...PRESET_IDS.map((id) => ({ value: id, label: PRESET_LABELS[id] })),
    ];
    segmented<GraphicsPresetId | 'auto'>(
      g,
      'preset',
      'Quality',
      values,
      () => graphics.preset() ?? 'auto',
      (v) => {
        graphics.setPreset(v === 'auto' ? null : v);
        redrawAll();
      },
      'Applies when the next mission starts.',
    );
    redraws.push(() => {
      const auto = element.querySelector<HTMLElement>('[data-testid="settings-preset-auto"]');
      if (auto) auto.textContent = autoLabel();
    });
  }

  // ---- audio ----
  const audio = section('Audio');
  slider(
    audio,
    'music',
    'Music',
    () => get().music,
    (v) => settings.set({ music: v }),
  );
  slider(
    audio,
    'effects',
    'Effects',
    () => get().effects,
    (v) => settings.set({ effects: v }),
  );

  // ---- gameplay ----
  const play = section('Gameplay');
  segmented<ChoiceTimerMode>(
    play,
    'choicetimer',
    'Choice timer',
    CHOICE_TIMER_MODES.map((v) => ({ value: v, label: CHOICE_TIMER_LABELS[v] })),
    () => get().choiceTimer,
    (v) => settings.set({ choiceTimer: v }),
    'Off leaves a choice open until you answer. Longer doubles the time.',
  );
  segmented<CrouchMode>(
    play,
    'crouch',
    'Crouch',
    CROUCH_MODES.map((v) => ({ value: v, label: CROUCH_LABELS[v] })),
    () => get().crouch,
    (v) => settings.set({ crouch: v }),
  );
  toggle(
    play,
    'gore',
    'Blood and Gore',
    () => get().bloodGore,
    (v) => settings.set({ bloodGore: v }),
  );

  if (options.contentNotice) {
    const open = options.contentNotice;
    const c = row(play, 'Content notice', 'What the game shows, and how to soften it.');
    const b = make('button', 'arc-btn arc-btn--quiet', 'Read the notice');
    b.type = 'button';
    b.dataset['testid'] = 'settings-notice';
    b.addEventListener('click', open);
    c.append(b);
  }

  if (options.character && (options.character.available?.() ?? true)) {
    const ch = options.character;
    const c = row(play, 'Character', ch.hint ?? 'Who you are in missions about ordinary people.');
    const now = make('span', 'arc-set__note');
    now.dataset['testid'] = 'settings-character-now';
    const b = make('button', 'arc-btn arc-btn--quiet', 'Change');
    b.type = 'button';
    b.dataset['testid'] = 'settings-character';
    b.addEventListener('click', () => ch.change(redrawAll));
    c.append(now, b);
    redraws.push(() => {
      now.textContent = ch.label();
    });
  }

  // ---- captions ----
  const caps = section('Captions');
  segmented<CaptionSize>(
    caps,
    'captionsize',
    'Size',
    CAPTION_SIZES.map((v) => ({ value: v, label: SIZE_LABELS[v] })),
    () => get().captionSize,
    (v) => settings.set({ captionSize: v }),
  );
  segmented<CaptionBackdrop>(
    caps,
    'captionbg',
    'Background',
    CAPTION_BACKDROPS.map((v) => ({ value: v, label: BACKDROP_LABELS[v] })),
    () => get().captionBackdrop,
    (v) => settings.set({ captionBackdrop: v }),
    'The dark panel behind each line. Solid is easiest to read.',
  );
  segmented<CaptionSpeedMode>(
    caps,
    'captionspeed',
    'Speed',
    CAPTION_SPEEDS.map((v) => ({ value: v, label: SPEED_LABELS[v] })),
    () => get().captionSpeed,
    (v) => settings.set({ captionSpeed: v }),
    'Spoken lines only. Cutscene captions keep their timing.',
  );

  // ---- display ----
  const display = section('Display');
  toggle(
    display,
    'colorsafe',
    'Colour-safe palette',
    () => get().colorSafe,
    (v) => settings.set({ colorSafe: v }),
    'Blue and orange in place of red and green. Labels say the same thing.',
  );
  toggle(
    display,
    'reducemotion',
    'Reduce motion',
    () => get().reduceMotion,
    (v) => settings.set({ reduceMotion: v }),
    'No head bob, no fades or pulses. Follows your system setting too.',
  );

  // ---- on-screen display ----
  const hud = section('On-screen display');
  for (const [k, label] of HUD_LABELS) {
    toggle(
      hud,
      `hud-${k}`,
      label,
      () => get().hud[k],
      (v) => settings.set({ hud: { [k]: v } }),
    );
  }

  // ---- downloads ----
  let confirmBox: HTMLElement | null = null;
  let status: HTMLElement | null = null;
  let clearButton: HTMLButtonElement | null = null;
  const hideConfirm = (): void => {
    if (confirmBox) confirmBox.hidden = true;
    if (clearButton) clearButton.hidden = false;
  };
  if (options.clearDownloaded) {
    const clearFn = options.clearDownloaded;
    const d = section('Downloads');
    const c = row(
      d,
      'Downloaded missions',
      'Missions are kept on this machine so they work offline.',
    );
    clearButton = make(
      'button',
      'arc-btn arc-btn--quiet arc-set__clear',
      'Clear downloaded missions',
    );
    clearButton.type = 'button';
    clearButton.dataset['testid'] = 'settings-clear';
    confirmBox = make('div', 'arc-set__confirm');
    confirmBox.dataset['testid'] = 'settings-clear-confirm-box';
    confirmBox.hidden = true;
    const ask = make(
      'span',
      'arc-set__confirm-text',
      'Delete every downloaded mission from this machine? They download again the next time you play.',
    );
    const yes = make('button', 'arc-btn arc-set__clear', 'Delete them');
    yes.type = 'button';
    yes.dataset['testid'] = 'settings-clear-confirm';
    const no = make('button', 'arc-btn arc-btn--quiet', 'Keep them');
    no.type = 'button';
    no.dataset['testid'] = 'settings-clear-cancel';
    confirmBox.append(ask, yes, no);
    status = make('p', 'arc-set__status');
    status.dataset['testid'] = 'settings-clear-status';
    status.setAttribute('role', 'status');
    status.hidden = true;
    c.append(clearButton, confirmBox);
    d.append(status);

    clearButton.addEventListener('click', () => {
      if (status) status.hidden = true;
      clearButton!.hidden = true;
      confirmBox!.hidden = false;
      yes.focus();
    });
    no.addEventListener('click', () => {
      hideConfirm();
      clearButton?.focus();
    });
    yes.addEventListener('click', () => {
      yes.disabled = true;
      clearFn().then(
        (n) => {
          yes.disabled = false;
          hideConfirm();
          if (status) {
            status.hidden = false;
            status.textContent =
              n > 0 ? 'Downloaded missions cleared.' : 'There was nothing downloaded to clear.';
          }
          clearButton?.focus();
        },
        () => {
          yes.disabled = false;
          hideConfirm();
          if (status) {
            status.hidden = false;
            status.textContent = 'The downloaded missions could not be cleared.';
          }
        },
      );
    });
  }

  // ---- tabs ----
  let controlsPanel: ControlsPanelHandle | null = null;
  let controlsBody: HTMLElement | null = null;
  let tabNow: 'general' | 'controls' = 'general';
  const tabButtons = new Map<'general' | 'controls', HTMLButtonElement>();
  function showTab(tab: 'general' | 'controls'): void {
    if (tab === 'controls' && !controlsBody) return;
    if (tab !== 'controls') controlsPanel?.cancelCapture();
    tabNow = tab;
    body.hidden = tab !== 'general';
    if (controlsBody) controlsBody.hidden = tab !== 'controls';
    for (const [id, b] of tabButtons) {
      b.setAttribute('aria-selected', String(id === tab));
      b.tabIndex = id === tab ? 0 : -1;
      b.dataset['on'] = String(id === tab);
    }
  }
  if (options.controls) {
    const controls = options.controls;
    const tabs: ReadonlyArray<['general' | 'controls', string]> = [
      ['general', 'General'],
      ['controls', 'Controls'],
    ];
    for (const [id, label] of tabs) {
      const b = make('button', 'arc-set__tab', label);
      b.type = 'button';
      b.setAttribute('role', 'tab');
      b.dataset['testid'] = `settings-tab-${id}`;
      b.addEventListener('click', () => showTab(id));
      b.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
        const next = id === 'general' ? 'controls' : 'general';
        showTab(next);
        tabButtons.get(next)?.focus();
        e.preventDefault();
      });
      tabButtons.set(id, b);
      tabBar.append(b);
    }
    controlsBody = make('div', 'arc-set__body');
    controlsBody.dataset['testid'] = 'settings-controls-body';
    controlsPanel = createControlsPanel({
      doc,
      controls,
      onChange: (listener) => settings.subscribe(listener),
    });
    controlsBody.append(controlsPanel.element);
    body.after(controlsBody);
    disposers.push(() => controlsPanel?.dispose());
    showTab('general');
  }

  const foot = make('div', 'arc-set__foot');
  const back = make('button', 'arc-btn arc-btn--quiet', options.backLabel ?? 'Back');
  back.type = 'button';
  back.dataset['testid'] = 'settings-back';
  back.addEventListener('click', () => options.onBack());
  foot.append(back);
  element.append(foot);

  function redrawAll(): void {
    for (const r of redraws) r();
  }
  redrawAll();
  disposers.push(settings.subscribe(redrawAll));

  return {
    element,
    refresh: () => {
      redrawAll();
      controlsPanel?.refresh();
    },
    focusFirst: () => back.closest('section')?.querySelector<HTMLElement>('button, input')?.focus(),
    confirming: () => confirmBox !== null && !confirmBox.hidden,
    cancelConfirm: hideConfirm,
    tab: () => tabNow,
    showTab,
    capturing: () => controlsPanel?.capturing() ?? false,
    dispose() {
      for (const d of disposers.splice(0)) d();
      element.remove();
    },
  };
}
