/**
 * The debug panel itself. Loaded only with `?debug` (a lazy chunk), so the widget library
 * never reaches the normal bundle. Backquote toggles visibility.
 */
import { GUI } from 'three/addons/libs/lil-gui.module.min.js';
import type { DebugControls, DebugRegistry } from './registry';

export interface MountedPanel {
  readonly element: HTMLElement;
  dispose(): void;
}

function adapt(gui: GUI): DebugControls {
  return {
    number(label, get, set, options = {}) {
      const proxy = {
        get value(): number {
          return get();
        },
        set value(v: number) {
          set?.(v);
        },
      };
      const c =
        options.min !== undefined && options.max !== undefined
          ? gui.add(proxy, 'value', options.min, options.max, options.step)
          : gui.add(proxy, 'value');
      c.name(label).listen();
      if (!set) c.disable();
    },
    toggle(label, get, set) {
      const proxy = {
        get value(): boolean {
          return get();
        },
        set value(v: boolean) {
          set(v);
        },
      };
      gui.add(proxy, 'value').name(label).listen();
    },
    button(label, action) {
      gui.add({ run: action }, 'run').name(label);
    },
    text(label, get) {
      const proxy = {
        get value(): string {
          return get();
        },
        set value(_v: string) {
          // read-only
        },
      };
      gui.add(proxy, 'value').name(label).listen().disable();
    },
    folder(title) {
      return adapt(gui.addFolder(title));
    },
  };
}

export function mountDebugPanel(registry: DebugRegistry, title = 'Debug'): MountedPanel {
  let gui = new GUI({ title });
  let cleanups: Array<() => void> = [];
  let rebuildQueued = false;

  const build = (): void => {
    for (const c of cleanups) c();
    cleanups = [];
    const wasHidden = gui._hidden;
    gui.destroy();
    gui = new GUI({ title });
    gui.domElement.dataset.testid = 'debug-panel';
    if (wasHidden) gui.hide();
    for (const [name, builder] of registry.entries()) {
      const folder = gui.addFolder(name);
      const cleanup = builder(adapt(folder));
      if (typeof cleanup === 'function') cleanups.push(cleanup);
    }
  };

  const offChange = registry.onChange(() => {
    if (rebuildQueued) return;
    rebuildQueued = true;
    queueMicrotask(() => {
      rebuildQueued = false;
      build();
    });
  });

  const onKey = (e: KeyboardEvent): void => {
    if (e.code === 'Backquote') gui.show(gui._hidden);
  };
  window.addEventListener('keydown', onKey);
  build();

  return {
    get element() {
      return gui.domElement;
    },
    dispose() {
      offChange();
      window.removeEventListener('keydown', onKey);
      for (const c of cleanups) c();
      gui.destroy();
    },
  };
}
