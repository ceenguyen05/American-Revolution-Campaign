/**
 * Keybinds as data, so the Settings screen can remap them and save the result. Each action
 * maps to a list of inputs: `KeyboardEvent.code` values ('KeyW', 'ShiftLeft') or mouse
 * buttons ('Mouse0' left, 'Mouse1' middle, 'Mouse2' right).
 */

export const ACTIONS = [
  'forward',
  'back',
  'left',
  'right',
  'run',
  'jump',
  'crouch',
  'interact',
  'fire',
  'aim',
  'reload',
  // E-07: pick the vent and change a worn flint.
  'tend',
  // E-19: the butt stroke (close blow with the musket butt).
  'melee',
  // E-24: fix or remove the bayonet. A `melee` press (F) then thrusts while one is fixed.
  'bayonet',
] as const;

export type Action = (typeof ACTIONS)[number];

export type Keybinds = Record<Action, readonly string[]>;

export const DEFAULT_KEYBINDS: Readonly<Keybinds> = {
  forward: ['KeyW', 'ArrowUp'],
  back: ['KeyS', 'ArrowDown'],
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  run: ['ShiftLeft', 'ShiftRight'],
  jump: ['Space'],
  // Not Ctrl: Ctrl+W closes the tab and the page cannot stop it.
  crouch: ['KeyC'],
  interact: ['KeyE'],
  fire: ['Mouse0'],
  aim: ['Mouse2'],
  reload: ['KeyR'],
  tend: ['KeyV'],
  melee: ['KeyF'],
  bayonet: ['KeyB'],
};

/** Human label for an input code, for the Settings screen. */
export function inputLabel(code: string): string {
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  const named: Record<string, string> = {
    Mouse0: 'Left mouse',
    Mouse1: 'Middle mouse',
    Mouse2: 'Right mouse',
    ShiftLeft: 'Left Shift',
    ShiftRight: 'Right Shift',
    ControlLeft: 'Left Ctrl',
    ControlRight: 'Right Ctrl',
    AltLeft: 'Left Alt',
    Space: 'Space',
    ArrowUp: 'Up',
    ArrowDown: 'Down',
    ArrowLeft: 'Left',
    ArrowRight: 'Right',
  };
  return named[code] ?? code;
}

const isAction = (v: string): v is Action => (ACTIONS as readonly string[]).includes(v);

/**
 * Cleans stored or edited keybinds: unknown actions dropped, missing ones defaulted,
 * codes kept only if they are short non-empty strings, at most 4 per action.
 */
export function sanitizeKeybinds(raw: unknown): Keybinds {
  const out = { ...DEFAULT_KEYBINDS } as Record<Action, readonly string[]>;
  if (!raw || typeof raw !== 'object') return out;
  for (const [action, codes] of Object.entries(raw as Record<string, unknown>)) {
    if (!isAction(action) || !Array.isArray(codes)) continue;
    const clean = codes
      .filter((c): c is string => typeof c === 'string' && c.length > 0 && c.length <= 32)
      .slice(0, 4);
    out[action] = clean;
  }
  return out;
}

/**
 * Binds `code` to `action` (replacing slot `slot`, or appending), and unbinds it from any
 * other action so one key never drives two actions. Returns a new table.
 */
export function rebind(binds: Keybinds, action: Action, code: string, slot = 0): Keybinds {
  const out = {} as Record<Action, readonly string[]>;
  for (const a of ACTIONS) out[a] = binds[a].filter((c) => c !== code);
  const list = [...out[action]];
  if (slot < list.length) list[slot] = code;
  else list.push(code);
  out[action] = list.slice(0, 4);
  return out;
}

/** code -> actions, for fast lookup in event handlers. */
export function reverseKeybinds(binds: Keybinds): Map<string, Action[]> {
  const map = new Map<string, Action[]>();
  for (const a of ACTIONS) {
    for (const code of binds[a]) {
      const list = map.get(code);
      if (list) list.push(a);
      else map.set(code, [a]);
    }
  }
  return map;
}
