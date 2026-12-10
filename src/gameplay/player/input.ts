/**
 * Keyboard and mouse input for the player. Keys and buttons go through the keybind table;
 * mouse movement counts only while the pointer is locked (click the game to lock, Escape
 * releases; a choice card releases it too and clicks wait for the card to close). Look deltas accumulate per rendered frame (mouse look stays real-time, also
 * during the choice freeze); held actions are read per fixed step.
 *
 * DOM access is limited to the targets passed in, so tests can drive it with plain events.
 */
import { DEFAULT_KEYBINDS, reverseKeybinds, type Action, type Keybinds } from './keybinds';

/** The actions the device reports. */
export type DeviceAction = Action;

/** The bits of the DOM the device listens to. */
export interface InputTargets {
  /** Receives keydown / keyup / blur (normally `window`). */
  keys: EventTarget;
  /** Receives mousedown / mouseup / mousemove (normally `document`). */
  mouse: EventTarget;
  /** Element to lock the pointer to on click; null disables pointer lock (tests). */
  lockElement?: (() => Element | null) | null;
  /** The document, for `pointerLockElement` and `pointerlockchange`. */
  doc?: Document | null;
  /**
   * True while the cursor must stay free (a choice card is open, `engine.controls`
   * pointer lock): mouse presses neither take pointer lock nor count as game input.
   */
  pointerFree?: () => boolean;
}

interface KeyLike extends Event {
  code?: string;
  repeat?: boolean;
}
interface MouseLike extends Event {
  button?: number;
  movementX?: number;
  movementY?: number;
}

/** Keys the page should not act on while playing (scrolling, find-as-you-type). */
const PREVENT = new Set(['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']);

export class InputDevice {
  private binds: Keybinds;
  private lookup: Map<string, DeviceAction[]>;
  private readonly down = new Set<string>();
  private readonly pressedSince = new Set<DeviceAction>();
  private lookX = 0;
  private lookY = 0;
  private locked = false;
  private readonly off: Array<() => void> = [];

  constructor(
    private readonly targets: InputTargets,
    binds: Keybinds = DEFAULT_KEYBINDS,
  ) {
    this.binds = binds;
    this.lookup = reverseKeybinds(binds);
    const on = (t: EventTarget, type: string, fn: (e: Event) => void): void => {
      t.addEventListener(type, fn);
      this.off.push(() => t.removeEventListener(type, fn));
    };
    on(targets.keys, 'keydown', (e) => this.onKey(e as KeyLike, true));
    on(targets.keys, 'keyup', (e) => this.onKey(e as KeyLike, false));
    on(targets.keys, 'blur', () => this.releaseAll());
    on(targets.mouse, 'mousedown', (e) => this.onButton(e as MouseLike, true));
    on(targets.mouse, 'mouseup', (e) => this.onButton(e as MouseLike, false));
    on(targets.mouse, 'mousemove', (e) => this.onMove(e as MouseLike));
    const doc = targets.doc;
    if (doc) {
      on(doc, 'pointerlockchange', () => {
        this.locked = doc.pointerLockElement !== null;
        if (!this.locked) this.releaseAll();
      });
    }
  }

  get keybinds(): Keybinds {
    return this.binds;
  }

  /** Swaps the binding table (Settings > Controls). */
  setKeybinds(binds: Keybinds): void {
    this.binds = binds;
    this.lookup = reverseKeybinds(binds);
    this.releaseAll();
  }

  get pointerLocked(): boolean {
    return this.locked;
  }

  /** Treat mouse movement as look input even without pointer lock (tests). */
  forceLocked(locked: boolean): void {
    this.locked = locked;
  }

  /** True while any input bound to the action is held. */
  held(action: DeviceAction): boolean {
    for (const code of this.binds[action]) if (this.down.has(code)) return true;
    return false;
  }

  /** True if the action was pressed since the last call for it (edge, never lost between steps). */
  consumePressed(action: DeviceAction): boolean {
    const was = this.pressedSince.has(action);
    this.pressedSince.delete(action);
    return was;
  }

  /** Mouse movement in pixels since the last call. */
  consumeLook(): { dx: number; dy: number } {
    const out = { dx: this.lookX, dy: this.lookY };
    this.lookX = 0;
    this.lookY = 0;
    return out;
  }

  dispose(): void {
    for (const f of this.off.splice(0)) f();
    this.releaseAll();
  }

  private press(code: string, isDown: boolean): void {
    if (isDown) {
      if (this.down.has(code)) return;
      this.down.add(code);
      for (const a of this.lookup.get(code) ?? []) this.pressedSince.add(a);
    } else {
      this.down.delete(code);
    }
  }

  private onKey(e: KeyLike, isDown: boolean): void {
    const code = e.code;
    if (!code) return;
    if (isDown && e.repeat) {
      if (this.lookup.has(code) && PREVENT.has(code)) e.preventDefault();
      return;
    }
    if (this.lookup.has(code) && PREVENT.has(code)) e.preventDefault();
    this.press(code, isDown);
  }

  private onButton(e: MouseLike, isDown: boolean): void {
    if (typeof e.button !== 'number') return;
    // A choice card wants the click; the next click after it closes takes the pointer.
    if (isDown && this.targets.pointerFree?.()) return;
    if (isDown && !this.locked && this.targets.lockElement) {
      // First click only takes the pointer; it doesn't fire.
      const el = this.targets.lockElement();
      if (el && 'requestPointerLock' in el) {
        const req = (el as HTMLElement).requestPointerLock() as unknown;
        // Newer browsers return a promise that rejects if the user backs out.
        if (req instanceof Promise) req.catch(() => {});
      }
      return;
    }
    this.press(`Mouse${e.button}`, isDown);
  }

  private onMove(e: MouseLike): void {
    if (!this.locked) return;
    this.lookX += e.movementX ?? 0;
    this.lookY += e.movementY ?? 0;
  }

  private releaseAll(): void {
    this.down.clear();
    this.pressedSince.clear();
  }
}
