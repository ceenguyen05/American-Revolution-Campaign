/**
 * Pack format, tier rules and budget checks (ADR 0005 §8, ADR 0007, ADR 0010). Pure and
 * import-free, so build scripts can load it straight from Node (type stripping):
 * `import { checkPackBudgets } from '../../src/core/assets/pack-format.ts'`.
 *
 * Layout of one pack: `packs/<packId>/<hash>/manifest.json` plus its files, for example
 * `characters/hero_m/hero_m.glb` and `characters/hero_m/tex/<tier>/*.ktx2`. Texture tiers are
 * folders named `tex/512/`, `tex/1k/`, `tex/2k/` (no 4K, ADR 0007). Geometry and data files
 * (outside a tier folder) are shared by every tier and are always served from the static
 * deploy; a pack may put whole tiers on the storage origin (`blobTiers`, ADR 0010 §2).
 *
 * Hash: the first 12 hex digits of SHA-256 over `packHashInput(files)`, where each file
 * carries the SHA-256 of its bytes. The same content always gives the same folder name.
 */

export type TierId = '512' | '1k' | '2k';
/** Lowest first. */
export const TIER_IDS: readonly TierId[] = ['512', '1k', '2k'];

/** `cast` (ART-26): the second half of the shared characters, fetched after the starter (`common`) and per mission. */
export type PackKind = 'common' | 'cast' | 'title' | 'location' | 'mission' | 'dev';
export type PackOrigin = 'static' | 'blob';

export const PACK_FORMAT = 1;
/** Root of every pack URL, on the static deploy and on the storage origin alike. */
export const PACKS_ROOT = '/packs/';
export const PACK_MANIFEST = 'manifest.json';
/** Cache-name prefix of the service worker's pack cache (`arc-sw-packs-v1`, ADR 0010 §5). */
export const PACK_CACHE_PREFIX = 'arc-sw-packs-';
/** The pipeline-output pack the dev and preview servers serve (never deployed). */
export const DEV_PACK_ID = 'dev';

export interface PackFile {
  /** Path inside the pack, `/`-separated, no leading slash. */
  path: string;
  bytes: number;
}

/** `packs/<id>/<hash>/manifest.json`. */
export interface PackManifest {
  format: number;
  id: string;
  hash: string;
  files: PackFile[];
  /** Tiers whose texture files live on the storage origin only. Default: none. */
  blobTiers?: TierId[];
  /**
   * Pack ids this pack's files point into (ART-26): a glb here may reference a file that another pack holds, resolved by asset key
   * like every cross-pack lookup. The loader must have those packs before it composes anything from this one. Default: none.
   */
  requires?: string[];
}

/** One pack as the build-time index lists it (no file list: that stays in the manifest). */
export interface PackSummary {
  id: string;
  hash: string;
  kind: PackKind;
  /** Bytes outside the tier folders, the manifest included. */
  baseBytes: number;
  /** Bytes per tier folder (0 when the pack has no files in that tier). */
  tierBytes: Record<TierId, number>;
  /** Tiers with at least one file. */
  tiers: TierId[];
  blobTiers: TierId[];
  /** Pack ids this pack needs loaded first (manifest `requires`, ART-26). */
  requires: string[];
  /** Asset keys the pack holds (`assetKey()` of every file), sorted. */
  provides: string[];
  fileCount: number;
}

/** What the build bakes into the app (`__ARC_PACKS__`). */
export interface PackIndex {
  format: number;
  /** Storage origin for `blobTiers`, e.g. `https://<store>.public.blob.vercel-storage.com`. */
  blobOrigin: string | null;
  packs: PackSummary[];
}

export function isTierId(value: unknown): value is TierId {
  return value === '512' || value === '1k' || value === '2k';
}

export function tierRank(tier: TierId): number {
  return TIER_IDS.indexOf(tier);
}

/** Preset texture size (presets.ts `textureTier`) to tier folder. */
export function tierForSize(size: number): TierId {
  if (size >= 2048) return '2k';
  if (size >= 1024) return '1k';
  return '512';
}

const TIER_SEGMENT = /(^|\/)tex\/(512|1k|2k)\//;

/** Tier folder of a pack path or URL, or null for shared files. */
export function tierOfPath(path: string): TierId | null {
  const m = TIER_SEGMENT.exec(path);
  return m && isTierId(m[2]) ? m[2] : null;
}

/** Replaces the tier folder in a path or URL (unchanged when it has none). */
export function withTier(path: string, tier: TierId): string {
  return path.replace(TIER_SEGMENT, `$1tex/${tier}/`);
}

/**
 * Asset key: the first two path segments of a file inside a pack (`characters/hero_m`,
 * `anim/loco_base`), or the first one for a file one level deep. Loaders find the pack that
 * holds a file by its key, so one asset never spans two packs.
 */
export function assetKey(path: string): string {
  const parts = path.split('/');
  // ART-26: each first-person arms set is its own asset (`fp/arms/<outfit>`), so the starter pack can hold the few the first mission needs
  if (parts.length >= 3 && parts[0] === 'fp' && parts[1] === 'arms')
    return `fp/arms/${(parts[2] ?? '').replace(/\.glb$/, '')}`;
  if (parts.length >= 3) return `${parts[0]}/${parts[1]}`;
  return parts[0] ?? path;
}

export function packKind(id: string): PackKind {
  if (id === 'common') return 'common';
  if (id === 'cast' || id.startsWith('cast-')) return 'cast'; // ART-34: cast-m10 is the first mission's slice of the cast
  if (id === 'title') return 'title';
  if (id === DEV_PACK_ID) return 'dev';
  if (id.startsWith('set-')) return 'location';
  return 'mission';
}

const ID = /^[A-Za-z0-9._-]+$/;
const PACK_PATH = /^\/packs\/([A-Za-z0-9._-]+)\/([A-Za-z0-9._-]+)\/(.+)$/;

export interface PackPath {
  packId: string;
  hash: string;
  /** Path inside the pack. */
  file: string;
}

/** Parses `/packs/<packId>/<hash>/<file>`; null for any other path. */
export function parsePackPath(pathname: string): PackPath | null {
  const m = PACK_PATH.exec(pathname);
  if (!m || m[1] === undefined || m[2] === undefined || m[3] === undefined) return null;
  return { packId: m[1], hash: m[2], file: m[3] };
}

/** `/packs/<id>/<hash>/` (root-relative; prefix an origin for the storage host). */
export function packBase(id: string, hash: string): string {
  return `${PACKS_ROOT}${id}/${hash}/`;
}

/** The string whose SHA-256 names the pack folder (files sorted by path). */
export function packHashInput(files: ReadonlyArray<{ path: string; sha256: string }>): string {
  return [...files]
    .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0))
    .map((f) => `${f.path}\0${f.sha256}\n`)
    .join('');
}

/** Problems with a parsed manifest (empty when valid). */
export function validateManifest(value: unknown): string[] {
  const out: string[] = [];
  if (!value || typeof value !== 'object') return ['manifest is not an object'];
  const m = value as Partial<PackManifest>;
  if (m.format !== PACK_FORMAT) out.push(`format ${String(m.format)} (expected ${PACK_FORMAT})`);
  if (typeof m.id !== 'string' || !ID.test(m.id)) out.push(`bad id ${String(m.id)}`);
  if (typeof m.hash !== 'string' || !ID.test(m.hash)) out.push(`bad hash ${String(m.hash)}`);
  if (!Array.isArray(m.files)) out.push('files is not a list');
  else {
    const seen = new Set<string>();
    for (const f of m.files) {
      const p = (f as Partial<PackFile> | null)?.path;
      const b = (f as Partial<PackFile> | null)?.bytes;
      if (typeof p !== 'string' || p === '' || p.startsWith('/') || p.includes('..')) {
        out.push(`bad file path ${String(p)}`);
        continue;
      }
      if (typeof b !== 'number' || !(b >= 0)) out.push(`${p}: bad size`);
      if (seen.has(p)) out.push(`${p}: listed twice`);
      seen.add(p);
    }
  }
  if (m.blobTiers !== undefined) {
    if (!Array.isArray(m.blobTiers) || !m.blobTiers.every(isTierId)) out.push('bad blobTiers');
  }
  if (m.requires !== undefined) {
    if (!Array.isArray(m.requires) || !m.requires.every((r) => typeof r === 'string' && ID.test(r)))
      out.push('bad requires');
  }
  return out;
}

/** Index entry for a manifest. `manifestBytes` is the size of manifest.json itself. */
export function summarizePack(m: PackManifest, manifestBytes = 0): PackSummary {
  const tierBytes: Record<TierId, number> = { '512': 0, '1k': 0, '2k': 0 };
  let baseBytes = manifestBytes;
  const provides = new Set<string>();
  for (const f of m.files) {
    const tier = tierOfPath(f.path);
    if (tier) tierBytes[tier] += f.bytes;
    else baseBytes += f.bytes;
    if (f.path !== PACK_MANIFEST) provides.add(assetKey(f.path));
  }
  return {
    id: m.id,
    hash: m.hash,
    kind: packKind(m.id),
    baseBytes,
    tierBytes,
    tiers: TIER_IDS.filter((t) => tierBytes[t] > 0),
    blobTiers: [...(m.blobTiers ?? [])].sort((a, b) => tierRank(a) - tierRank(b)),
    requires: [...(m.requires ?? [])].sort(),
    provides: [...provides].sort(),
    fileCount: m.files.length,
  };
}

/**
 * Tier a preset gets from a pack: the wanted tier if the pack has it, else the nearest lower
 * one, else the lowest it has. `allowed` filters tiers (e.g. static only when the storage
 * origin is down). Null when the pack has no textures (or none allowed).
 */
export function pickTier(
  pack: Pick<PackSummary, 'tiers'>,
  wanted: TierId,
  allowed: (tier: TierId) => boolean = () => true,
): TierId | null {
  const usable = pack.tiers.filter(allowed);
  if (usable.length === 0) return null;
  const want = tierRank(wanted);
  let best: TierId | null = null;
  for (const t of usable) if (tierRank(t) <= want) best = t;
  return best ?? usable[0]!;
}

/** Bytes a player at `tier` downloads for the pack (shared files plus that tier). */
export function downloadBytes(pack: PackSummary, tier: TierId): number {
  const t = pickTier(pack, tier);
  return pack.baseBytes + (t ? pack.tierBytes[t] : 0);
}

/** Bytes stored on the hosts for the pack (every tier). */
export function storedBytes(pack: PackSummary): number {
  return pack.baseBytes + pack.tierBytes['512'] + pack.tierBytes['1k'] + pack.tierBytes['2k'];
}

const MB = 1_000_000;

/**
 * Budgets (decimal MB, so they never read looser than the ADRs). Per-pack numbers are
 * ceilings; the campaign totals bind (ADR 0010 §1). The title scene pack follows ADR 0005 §8
 * (≤ 12 MB at Low); its High ceiling matches a location set. `maxStaticFileBytes` keeps every
 * file in git far under GitHub's 50 MiB warning (DEPLOY.md §3 rule 1: split before 40 MB).
 */
export const PACK_BUDGETS = {
  ceilings: {
    // ART-17 (lead decision): common Low 30 -> 42 MB for the later cast and the women's body (ADR 0010 amendment)
    // ART-26: `common` is the starter (the slice cast M10 to M12, hero, locomotion, first-person arms): the first mission must download 25 MB or less
    // with its location sets, so common Low is 18 MB; `cast` holds the other characters and is fetched after the first mission starts.
    common: { low: 15 * MB, high: 30 * MB },
    cast: { low: 40 * MB, high: 90 * MB },
    title: { low: 12 * MB, high: 30 * MB },
    location: { low: 10 * MB, high: 30 * MB },
    mission: { low: 5 * MB, high: 15 * MB },
    dev: { low: 30 * MB, high: 80 * MB },
  } satisfies Record<PackKind, { low: number; high: number }>,
  totalStored: 600 * MB,
  lowPlaythrough: 150 * MB,
  highPlaythrough: 400 * MB,
  maxStaticFileBytes: 40 * MB,
  counts: { location: 11, mission: 24 },
} as const;

export interface BudgetReport {
  problems: string[];
  totals: { stored: number; low: number; high: number };
}

function mb(bytes: number): string {
  return `${(bytes / MB).toFixed(2)} MB`;
}

/**
 * Checks every pack against its ceiling and the campaign totals (ADR 0010 §1). `largestStatic`
 * optionally gives the largest statically served file per pack id. Pack builds fail when
 * `problems` is not empty.
 */
export function checkPackBudgets(
  packs: readonly PackSummary[],
  largestStatic: Readonly<Record<string, { path: string; bytes: number }>> = {},
): BudgetReport {
  const problems: string[] = [];
  let stored = 0;
  let low = 0;
  let high = 0;
  const counts: Partial<Record<PackKind, number>> = {};
  for (const p of packs) {
    const cap = PACK_BUDGETS.ceilings[p.kind];
    const l = downloadBytes(p, '512');
    const h = downloadBytes(p, '2k');
    if (l > cap.low)
      problems.push(`${p.id}: Low ${mb(l)} over the ${p.kind} ceiling ${mb(cap.low)}`);
    if (h > cap.high)
      problems.push(`${p.id}: High ${mb(h)} over the ${p.kind} ceiling ${mb(cap.high)}`);
    const big = largestStatic[p.id];
    if (big && big.bytes > PACK_BUDGETS.maxStaticFileBytes)
      problems.push(`${p.id}: ${big.path} is ${mb(big.bytes)}; split files over 40 MB`);
    if (p.kind === 'dev') continue; // never deployed: not part of the campaign totals
    counts[p.kind] = (counts[p.kind] ?? 0) + 1;
    stored += storedBytes(p);
    low += l;
    high += h;
  }
  if (stored > PACK_BUDGETS.totalStored)
    problems.push(`campaign stores ${mb(stored)}, over ${mb(PACK_BUDGETS.totalStored)}`);
  if (low > PACK_BUDGETS.lowPlaythrough)
    problems.push(
      `a Low playthrough downloads ${mb(low)}, over ${mb(PACK_BUDGETS.lowPlaythrough)}`,
    );
  if (high > PACK_BUDGETS.highPlaythrough)
    problems.push(
      `a High playthrough downloads ${mb(high)}, over ${mb(PACK_BUDGETS.highPlaythrough)}`,
    );
  for (const kind of ['location', 'mission'] as const) {
    const n = counts[kind] ?? 0;
    if (n > PACK_BUDGETS.counts[kind])
      problems.push(`${n} ${kind} packs, over the planned ${PACK_BUDGETS.counts[kind]}`);
  }
  return { problems, totals: { stored, low, high } };
}
