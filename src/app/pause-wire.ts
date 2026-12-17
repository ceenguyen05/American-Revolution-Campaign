/**
 * Pause menu wiring (UI-02b): joins the pause menu (src/ui/pause) to the engine. It lives in
 * src/app because it touches engine time and the control locks (ADR 0005 s7).
 *
 * Opening (Esc, or losing pointer lock during play):
 *   - `engine.setPaused(true)` stops the sim at once (real time, UI and audio keep running);
 *   - the `pause` control lock holds move, fire, interact and look and keeps the cursor free,
 *     the same pattern as the choice card lock;
 *   - the pointer is released;
 *   - the mission UI holds captions, cards and the choice timer (its `isPaused` reads the
 *     engine). Music keeps playing at the level the player set.
 * Resume undoes it and asks for the pointer again (the click on Resume is the gesture; a
 * browser may still refuse right after Esc, and then the next click on the game locks it).
 *
 * A choice card can be paused too (L-51): its timer holds, its number keys are ignored while
 * the menu is up, and Resume leaves the pointer free for the card.
 *
 * Not opened: before the mission runs and after the mission ended (the outcome screen is up).
 */
import type { Engine } from '../core/engine';
import { createPauseMenu, type ObjectiveLike, type PauseMenuHandle } from '../ui/pause';
import type { PauseMenuOptions } from '../ui/pause/pause-view';
import type {
  ControlsControl,
  DifficultyControl,
  GraphicsControl,
  SettingsController,
} from '../ui/settings';
import type { FrontContext } from '../ui/front';
import type { BindingTable } from '../ui/front/text-utils';

/** Control lock source name for the pause menu. */
export const PAUSE_LOCK = 'pause';

/** Esc pressed within this long after opening is the same press (a browser may deliver both). */
const OPEN_GRACE_MS = 250;

export interface PauseWireOptions {
  engine: Engine;
  root: HTMLElement;
  settings: SettingsController;
  graphics?: GraphicsControl | null;
  difficulty?: DifficultyControl | null;
  clearDownloaded?: () => Promise<number>;
  /** Key rebinding for Settings > Controls (UI-09). */
  controls?: ControlsControl | null;
  /** The key bindings in force, for How to Play (the player's input device). */
  bindings?: () => BindingTable | null;
  /** Opens How to Play and the notice over the pause menu (main build only). */
  openFront?: (
    id: 'how-to-play' | 'notice',
    parent: HTMLElement,
    ctx: FrontContext,
  ) => Promise<unknown>;
  /** The "Character" row in Settings (main build only). */
  character?: PauseMenuOptions['character'];
  /** Mission title, shown under "Paused". */
  subtitle?: string;
  /** Current objectives (the mission UI's tracker, else the summary). */
  objectives(): readonly ObjectiveLike[];
  /** True while a choice card is open. */
  choiceOpen(): boolean;
  /** Quit to title confirmed. */
  onQuit(): void;
  /** Restart Mission confirmed: a full restart. Without it the menu has no such entry. */
  onRestart?: () => void;
  /** True when a checkpoint is saved, so quitting keeps it (the quit note says so). */
  hasCheckpoint?: () => boolean;
}

export interface PauseWire {
  readonly menu: PauseMenuHandle;
  open(): boolean;
  close(): void;
  isOpen(): boolean;
  dispose(): void;
}

export function attachPause(options: PauseWireOptions): PauseWire {
  const { engine, root } = options;
  const doc = root.ownerDocument;
  const win = doc.defaultView;
  let openedAt = 0;

  const phase = (): string => {
    const s = engine.command('mission.summary') as { phase?: string } | null | undefined;
    return s?.phase ?? 'idle';
  };

  const menu = createPauseMenu(root, {
    doc,
    settings: options.settings,
    graphics: options.graphics ?? null,
    difficulty: options.difficulty ?? null,
    controls: options.controls ?? null,
    ...(options.clearDownloaded ? { clearDownloaded: options.clearDownloaded } : {}),
    ...(options.subtitle ? { subtitle: options.subtitle } : {}),
    ...(options.bindings ? { front: { bindings: options.bindings } } : {}),
    ...(options.openFront ? { openFront: options.openFront } : {}),
    ...(options.character ? { character: options.character } : {}),
    objectives: options.objectives,
    onOpen: () => {
      openedAt = Date.now();
      engine.setPaused(true);
      engine.controls.set(PAUSE_LOCK, {
        move: true,
        fire: true,
        interact: true,
        look: true,
        pointer: true,
      });
      if (doc.pointerLockElement) doc.exitPointerLock();
    },
    onClose: () => {
      engine.controls.set(PAUSE_LOCK, null);
      engine.setPaused(false);
      // A card still waiting for its answer keeps the cursor.
      if (choiceWaiting()) return;
      const canvas = root.querySelector('canvas');
      if (canvas && 'requestPointerLock' in canvas) {
        try {
          const req = canvas.requestPointerLock() as unknown;
          if (req instanceof Promise) req.catch(() => undefined);
        } catch {
          // The next click on the game takes the pointer.
        }
      }
    },
    onQuit: options.onQuit,
    ...(options.onRestart ? { onRestart: options.onRestart } : {}),
    ...(options.hasCheckpoint ? { hasCheckpoint: options.hasCheckpoint } : {}),
  });

  const canOpen = (): boolean => !menu.isOpen() && phase() === 'play';

  function choiceWaiting(): boolean {
    const s = engine.command('mission.summary') as { choice?: string | null } | null | undefined;
    return options.choiceOpen() || !!s?.choice;
  }

  const open = (): boolean => {
    if (!canOpen()) return false;
    menu.open();
    return true;
  };

  let wasLocked = !!doc.pointerLockElement;
  const onLockChange = (): void => {
    const locked = !!doc.pointerLockElement;
    const lost = wasLocked && !locked;
    wasLocked = locked;
    // A card or the outcome screen frees the pointer on purpose; anything else is the player.
    if (lost && !engine.controls.view().pointer) open();
  };
  doc.addEventListener('pointerlockchange', onLockChange);

  const onKeyDown = (e: KeyboardEvent): void => {
    if (e.key !== 'Escape' || e.repeat) return;
    if (menu.isOpen()) {
      if (Date.now() - openedAt < OPEN_GRACE_MS) return;
      e.preventDefault();
      menu.escape();
    } else if (open()) e.preventDefault();
  };
  win?.addEventListener('keydown', onKeyDown);

  return {
    menu,
    open,
    close: () => menu.close(),
    isOpen: () => menu.isOpen(),
    dispose() {
      doc.removeEventListener('pointerlockchange', onLockChange);
      win?.removeEventListener('keydown', onKeyDown);
      menu.dispose();
      engine.controls.set(PAUSE_LOCK, null);
    },
  };
}
