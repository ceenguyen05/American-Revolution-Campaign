/**
 * Registers the offline service worker (production builds only, never under `?test=1`) and
 * reports its status. The title screen can listen for `onUpdateAvailable` (or the window
 * event `arc:update-available`) and offer a reload; `applyUpdate()` swaps to the new worker
 * and reloads the page.
 */
import type { Engine } from '../../core/engine';
import type { WorkerMessage } from './strategy';

export type SwStatus =
  /** Dev server or `?test=1`: no worker is registered. */
  | 'disabled'
  | 'unsupported'
  | 'registering'
  | 'active'
  /** A newer build is installed and waiting. `applyUpdate()` activates it. */
  | 'updated'
  | 'failed';

export const UPDATE_EVENT = 'arc:update-available';
export const SW_URL = '/sw.js';
/** At most one update check per this interval when the tab regains focus. */
const UPDATE_CHECK_MS = 30 * 60 * 1000;

/** The slice of ServiceWorkerContainer / Registration we use (fakeable in tests). */
export interface WorkerLike extends EventTarget {
  state: string;
  postMessage(message: WorkerMessage): void;
}
export interface RegistrationLike extends EventTarget {
  installing: WorkerLike | null;
  waiting: WorkerLike | null;
  active: WorkerLike | null;
  update(): Promise<unknown>;
}
export interface ContainerLike extends EventTarget {
  controller: unknown;
  register(url: string): Promise<RegistrationLike>;
}

export interface SwDeps {
  container: ContainerLike | null;
  /** False in dev builds and under `?test=1`. */
  enabled: boolean;
  reload: () => void;
  now?: () => number;
  /** Registration waits for this first (the page `load` event). */
  defer?: Promise<void>;
  /** Called once per installed update. */
  announce?: () => void;
}

export interface SwService {
  status(): SwStatus;
  /** Subscribes to "a new version is ready". Returns an unsubscribe function. */
  onUpdateAvailable(callback: () => void): () => void;
  /** Activates the waiting worker, then reloads. No-op unless status is 'updated'. */
  applyUpdate(): void;
  /** Resolves when registration has settled (for tests). */
  readonly settled: Promise<void>;
}

export function createSwService(deps: SwDeps): SwService {
  const listeners = new Set<() => void>();
  let status: SwStatus = 'disabled';
  let registration: RegistrationLike | null = null;
  let reloading = false;

  const markUpdated = (): void => {
    if (status === 'updated') return;
    status = 'updated';
    for (const cb of [...listeners]) cb();
    deps.announce?.();
  };

  const watch = (reg: RegistrationLike): void => {
    const hasController = (): boolean => deps.container?.controller != null;
    if (reg.waiting && hasController()) markUpdated();
    reg.addEventListener('updatefound', () => {
      const incoming = reg.installing;
      if (!incoming) return;
      incoming.addEventListener('statechange', () => {
        if (incoming.state === 'installed' && hasController()) markUpdated();
      });
    });
  };

  const settled = (async () => {
    if (!deps.enabled) return;
    const container = deps.container;
    if (!container) {
      status = 'unsupported';
      return;
    }
    status = 'registering';
    try {
      await deps.defer;
      const reg = await container.register(SW_URL);
      registration = reg;
      watch(reg);
      if (status === 'registering') status = reg.active || container.controller ? 'active' : status;
      if (status === 'registering') {
        // First install: wait for the worker to take over.
        const worker = reg.installing ?? reg.waiting;
        if (worker) {
          await new Promise<void>((resolve) => {
            const check = (): void => {
              if (worker.state === 'activated' || worker.state === 'redundant') resolve();
            };
            worker.addEventListener('statechange', check);
            check();
          });
        }
        if (status === 'registering') status = 'active';
      }
      const now = deps.now ?? Date.now;
      let lastCheck = now();
      if (typeof document === 'undefined') return;
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState !== 'visible') return;
        if (now() - lastCheck < UPDATE_CHECK_MS) return;
        lastCheck = now();
        reg.update().catch(() => undefined);
      });
    } catch {
      status = 'failed';
    }
  })();

  return {
    status: () => status,
    settled,
    onUpdateAvailable(callback) {
      listeners.add(callback);
      return () => listeners.delete(callback);
    },
    applyUpdate() {
      const waiting = registration?.waiting;
      if (status !== 'updated' || !waiting || !deps.container) return;
      deps.container.addEventListener('controllerchange', () => {
        if (reloading) return;
        reloading = true;
        deps.reload();
      });
      waiting.postMessage({ type: 'skip-waiting' });
    },
  };
}

/**
 * Wires the service worker into the page. Registers after the window `load` event so it never
 * competes with the first paint, and adds an `sw` section to `engine.state()`.
 */
export function startServiceWorker(engine: Engine): SwService {
  if (current) return current;
  const enabled = import.meta.env.PROD && !engine.flags.test;
  const supported = typeof navigator !== 'undefined' && 'serviceWorker' in navigator;
  const service = createSwService({
    container: supported ? (navigator.serviceWorker as unknown as ContainerLike) : null,
    enabled,
    defer: new Promise<void>((resolve) => {
      if (document.readyState === 'complete') resolve();
      else window.addEventListener('load', () => resolve(), { once: true });
    }),
    reload: () => location.reload(),
    announce: () => window.dispatchEvent(new CustomEvent(UPDATE_EVENT)),
  });
  engine.addStateSection('sw', () => ({ status: service.status() }));
  current = service;
  return service;
}

let current: SwService | null = null;

/** The running service (null until `startServiceWorker` has been called). */
export function getServiceWorker(): SwService | null {
  return current;
}
