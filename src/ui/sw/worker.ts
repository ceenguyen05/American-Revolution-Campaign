/**
 * Offline service worker. Built by the `app-shell-worker` plugin in vite.config.ts into
 * `dist/sw.js` (site root, so its scope is the whole site). `__SW_VERSION__` and
 * `__SW_SHELL__` are injected at build time: the build identity and the list of files that
 * make up the app shell (index.html plus every hashed `/assets/*` file).
 *
 * The routing rules live in ./strategy (pure, unit tested). This file only runs them.
 */
import {
  chooseStrategy,
  isCacheableResponse,
  packCacheName,
  reusableShellUrl,
  SHELL_CACHE_PREFIX,
  shellCacheName,
  staleCaches,
  type WorkerMessage,
} from './strategy';

declare const __SW_VERSION__: string;
declare const __SW_SHELL__: readonly string[];

// The project compiles with the DOM lib, so the worker globals are typed by hand here.
interface ExtendableEventLike extends Event {
  waitUntil(promise: Promise<unknown>): void;
}
interface FetchEventLike extends ExtendableEventLike {
  readonly request: Request;
  respondWith(response: Promise<Response> | Response): void;
}
interface MessageEventLike extends Event {
  readonly data: unknown;
}
interface WorkerScope {
  readonly location: Location;
  readonly clients: { claim(): Promise<void> };
  skipWaiting(): Promise<void>;
  addEventListener(type: 'install' | 'activate', listener: (e: ExtendableEventLike) => void): void;
  addEventListener(type: 'fetch', listener: (e: FetchEventLike) => void): void;
  addEventListener(type: 'message', listener: (e: MessageEventLike) => void): void;
}

const scope = self as unknown as WorkerScope;
const SHELL_CACHE = shellCacheName(__SW_VERSION__);
const PACK_CACHE = packCacheName();
const INDEX_URL = '/index.html';
/** A slow network falls back to the cached shell after this long. */
const NAVIGATION_TIMEOUT_MS = 4000;

scope.addEventListener('install', (event) => {
  // Fails the install (and keeps the previous worker) if any shell file can't be fetched.
  event.waitUntil(precacheShell());
});

/**
 * Fills this build's shell cache. Hashed files an older build already stored are copied
 * from its cache; only new ones (and index.html) are downloaded.
 */
async function precacheShell(): Promise<void> {
  const cache = await caches.open(SHELL_CACHE);
  const older = (await caches.keys()).filter(
    (n) => n.startsWith(SHELL_CACHE_PREFIX) && n !== SHELL_CACHE,
  );
  const download: string[] = [];
  for (const url of __SW_SHELL__) {
    let hit: Response | undefined;
    if (reusableShellUrl(url)) {
      for (const name of older) {
        hit = await caches.match(url, { cacheName: name });
        if (hit) break;
      }
    }
    if (hit) await cache.put(url, hit);
    else download.push(url);
  }
  await cache.addAll(download.map((url) => new Request(url, { cache: 'reload' })));
}

scope.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys();
      await Promise.all(
        staleCaches(names, SHELL_CACHE, PACK_CACHE).map((name) => caches.delete(name)),
      );
      await scope.clients.claim();
    })(),
  );
});

scope.addEventListener('message', (event) => {
  const data = event.data as Partial<WorkerMessage> | null;
  if (data && data.type === 'skip-waiting') void scope.skipWaiting();
});

scope.addEventListener('fetch', (event) => {
  const request = event.request;
  const strategy = chooseStrategy({
    url: request.url,
    method: request.method,
    mode: request.mode,
    origin: scope.location.origin,
    hasRange: request.headers.has('range'),
  });
  if (strategy === 'navigation') event.respondWith(navigation(request));
  else if (strategy === 'asset') event.respondWith(cacheFirst(event, SHELL_CACHE, true));
  else if (strategy === 'pack') event.respondWith(cacheFirst(event, PACK_CACHE, false));
  // 'network': no respondWith, the browser handles it.
});

async function navigation(request: Request): Promise<Response> {
  try {
    const response = await withTimeout(fetch(request), NAVIGATION_TIMEOUT_MS);
    if (response.status < 500) return response;
  } catch {
    // Offline or too slow: fall through to the cached shell.
  }
  const cached = await caches.match(INDEX_URL, { cacheName: SHELL_CACHE });
  if (cached) return cached;
  return fetch(request);
}

/**
 * Cache first. `shellOnly` looks only in the current shell cache (hashed build files);
 * otherwise any cache is searched (read only), so packs already stored by the game's own
 * pack loader are served too. A miss goes to the network and stores complete responses.
 */
async function cacheFirst(
  event: FetchEventLike,
  cacheName: string,
  shellOnly: boolean,
): Promise<Response> {
  const request = event.request;
  // Vary is ignored: hosts send `Vary: Origin`, and the stored copy was fetched without an
  // Origin header, so a strict match would miss on CORS-mode script requests. The URLs are
  // content-hashed, so there is only ever one representation.
  const hit = await caches.match(request, {
    ignoreVary: true,
    ...(shellOnly ? { cacheName } : {}),
  });
  if (hit) return hit;
  const response = await fetch(request);
  if (isCacheableResponse(response)) {
    const copy = response.clone();
    event.waitUntil(
      caches
        .open(cacheName)
        .then((cache) => cache.put(request, copy))
        .catch(() => undefined),
    );
  }
  return response;
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms);
    promise.then(
      (v) => {
        clearTimeout(timer);
        resolve(v);
      },
      (e: unknown) => {
        clearTimeout(timer);
        reject(e instanceof Error ? e : new Error(String(e)));
      },
    );
  });
}
