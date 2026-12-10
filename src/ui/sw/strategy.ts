/**
 * Pure routing rules for the offline service worker. No service worker globals here, so the
 * decisions are unit-tested in plain Node. The worker (worker.ts) executes them.
 *
 * - Page navigations: network first, cached index.html when the network fails (offline boot).
 * - Same-origin `/assets/*` (hashed build output): cache first, immutable.
 * - `/packs/<packId>/<hash>/*` (same origin or a storage origin): cache first, immutable.
 * - Everything else: not handled (plain network).
 */
import {
  PACK_CACHE_PREFIX,
  parsePackPath as parsePackUrlPath,
} from '../../core/assets/pack-format';

export type Strategy = 'navigation' | 'asset' | 'pack' | 'network';

export interface RouteInput {
  /** Absolute request URL. */
  url: string;
  method: string;
  /** Request `mode` ('navigate' for page loads). */
  mode: string;
  /** The service worker's own origin. */
  origin: string;
  /** True when the request carries a Range header (partial responses are never cached). */
  hasRange?: boolean;
}

const ASSET_PATH = /^\/assets\/.+/;

export interface PackIdentity {
  packId: string;
  hash: string;
}

/** Parses `/packs/<packId>/<hash>/<file>`; null for any other path (rule shared with the pack loader). */
export function parsePackPath(pathname: string): PackIdentity | null {
  const p = parsePackUrlPath(pathname);
  return p ? { packId: p.packId, hash: p.hash } : null;
}

/**
 * Shell files an installing worker may copy from an older build's shell cache instead of
 * downloading again: hashed `/assets/*` files never change under one name. This keeps an
 * update to the changed chunks only (the 527 kB Basis transcoder is fetched once per
 * transcoder version, not once per deploy). `/index.html` is always fetched.
 */
export function reusableShellUrl(url: string): boolean {
  return ASSET_PATH.test(url);
}

export function chooseStrategy(input: RouteInput): Strategy {
  if (input.method.toUpperCase() !== 'GET') return 'network';
  if (input.hasRange) return 'network';
  let url: URL;
  try {
    url = new URL(input.url);
  } catch {
    return 'network';
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return 'network';
  const sameOrigin = url.origin === input.origin;

  if (parsePackPath(url.pathname)) return 'pack';
  if (!sameOrigin) return 'network';
  if (input.mode === 'navigate') return 'navigation';
  if (ASSET_PATH.test(url.pathname)) return 'asset';
  return 'network';
}

export interface ResponseLike {
  status: number;
  /** Fetch `Response.type`: 'basic' | 'cors' | 'opaque' | 'opaqueredirect' | 'error' | 'default'. */
  type: string;
}

/** Only complete (200) same-origin or CORS responses are stored. Opaque ones never are. */
export function isCacheableResponse(response: ResponseLike): boolean {
  return response.status === 200 && (response.type === 'basic' || response.type === 'cors');
}

/** Cache names. Shell caches are versioned per build; the pack cache only on a format change. */
export const SHELL_CACHE_PREFIX = 'arc-shell-';
export { PACK_CACHE_PREFIX };
export const PACK_CACHE_VERSION = 'v1';

export function shellCacheName(version: string): string {
  return `${SHELL_CACHE_PREFIX}${version}`;
}

export function packCacheName(version: string = PACK_CACHE_VERSION): string {
  return `${PACK_CACHE_PREFIX}${version}`;
}

/**
 * Which existing caches an activating worker should delete: every shell cache that isn't the
 * current build's, and every pack cache of another format version. Caches with other
 * prefixes are never touched. Stale pack hashes inside the current pack cache are pruned
 * by the game's pack loader (ADR 0010 §5), which knows the current pack index.
 */
export function staleCaches(
  names: readonly string[],
  currentShell: string,
  currentPacks: string,
): string[] {
  return names.filter(
    (n) =>
      (n.startsWith(SHELL_CACHE_PREFIX) && n !== currentShell) ||
      (n.startsWith(PACK_CACHE_PREFIX) && n !== currentPacks),
  );
}

/** Messages the page can send to the worker. */
export type WorkerMessage = { type: 'skip-waiting' };

/** Build identity: `<package version>-<hash of the shell file list>`. */
export function buildVersion(appVersion: string, hash: string): string {
  return `${appVersion}-${hash}`;
}
