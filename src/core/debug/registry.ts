/**
 * Debug panel registry. Each system registers a panel builder in its own file; nothing is
 * built unless the panel is open (`?debug`). Builders talk to this small interface, not to
 * the widget library, so the library stays inside the lazy panel chunk.
 */

export interface NumberOptions {
  min?: number;
  max?: number;
  step?: number;
}

export interface DebugControls {
  /** A number; read-only when `set` is omitted. Refreshed while the panel is open. */
  number(
    label: string,
    get: () => number,
    set?: (value: number) => void,
    options?: NumberOptions,
  ): void;
  toggle(label: string, get: () => boolean, set: (value: boolean) => void): void;
  button(label: string, action: () => void): void;
  /** Read-only text, refreshed while the panel is open. */
  text(label: string, get: () => string): void;
  folder(title: string): DebugControls;
}

/** Builds a panel; may return a cleanup function. */
export type DebugPanelBuilder = (ui: DebugControls) => void | (() => void);

export class DebugRegistry {
  private readonly panels = new Map<string, DebugPanelBuilder>();
  private readonly listeners = new Set<() => void>();

  /** Registers (or replaces) a panel. Returns the unregister function. */
  register(name: string, build: DebugPanelBuilder): () => void {
    this.panels.set(name, build);
    this.notify();
    return () => {
      if (this.panels.get(name) === build) {
        this.panels.delete(name);
        this.notify();
      }
    };
  }

  entries(): Array<[string, DebugPanelBuilder]> {
    return [...this.panels.entries()];
  }

  get size(): number {
    return this.panels.size;
  }

  /** Called when panels are added or removed (the open panel rebuilds). */
  onChange(listener: () => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(): void {
    for (const l of this.listeners) l();
  }
}
