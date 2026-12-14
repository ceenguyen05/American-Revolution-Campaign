/**
 * Character pools (ART-06): the pool manifest schema, its validator and the seeded member pick.
 *
 * Pure and import-free (erasable TypeScript only), so the pipeline loads it straight from Node with
 * type stripping (78_pool_manifest.mjs validates every manifest it writes with `validatePoolManifest`)
 * and the engine can import it or copy it. Typecheck: `npx tsc -p assets-src/pipelines/runtime`.
 *
 * A manifest lives in a pack at `pools/<poolId>/<poolId>.pool.json`. Pool ids are the character
 * archetype ids of the mission data (`GroupDef.character`, `ActorDef.character`, SLICE_CHARACTERS), so
 * a group's pool is `pools/<group.character>/<group.character>.pool.json`.
 *
 * The pick is deterministic: the same manifest, mission id and group id always give the same members
 * in the same order (a group's look is fixed between runs, ADR 0012 S-58). Rules in the manifest,
 * not the seed, guarantee required members (the two Black militiamen of `g-concord`).
 */

export const POOL_FORMAT = 'arc-character-pool';
export const POOL_VERSION = 1;

/** One LOD of a dressed pool member: the meshes to show and the glbs they come from. */
export interface PoolLod {
  /** Pack paths of the glbs this LOD needs (base character, head, outfit). */
  files: string[];
  /** Node names to show at this LOD, across those glbs. */
  nodes: string[];
}

export interface PoolHead {
  /** Pack path of the head glb (head and face parts at LOD0 and LOD1, morph contract on LOD0/1). */
  glb: string;
  /** Material on the head that every visible body of this member uses (hands, neck). */
  skinMaterial: string;
  /** Head and face-part nodes per LOD (LOD2/3 use the base character's parts). */
  lods: Record<string, string[]>;
  /** Descriptive data for rules and reviews; never shown to the player. */
  ancestry: string;
  /** 1 (lightest) to 6 (darkest), the skin colour map's tone. */
  skinTone: number;
  ageYears: number;
  /** ART-25: uniform scale of the whole member (a child head on the adult rig: 0.74); absent means 1. */
  scale?: number;
  /**
   * ART-26: the hair is its own glb (hair-only meshes skinned to the head's skeleton, one per LOD named
   * `<head>_LOD<n>_hair`, material `<head>_hair`). The entry's file list names the variant it wears; this
   * is the head's default.
   */
  hair?: { glb: string; nodes: Record<string, string>; bytes: number };
  label: string;
  /** Download bytes per tier this head adds (its glb and its own textures). */
  bytes: Record<string, number>;
}

export interface PoolColorPart {
  /** R-08 palette colour, sRGB hex (what the eye sees, before the fabric texture). */
  tint: string;
  /** Linear RGB for `material.color` (tint divided by the fabric's mean albedo, as 72 does). */
  baseColorFactor: [number, number, number];
  /** Linear RGB for `material.sheenColor` on wool parts; absent on linen. */
  sheenColorFactor?: [number, number, number];
}

export interface PoolColorway {
  label: string;
  /** Garment part (`shirt`, `waistcoat`, ...) to colour. Parts not listed keep the glb colour. */
  parts: Record<string, PoolColorPart>;
  /**
   * Outfit parts this colourway does not wear (ART-24: a plain hat on one man in four, so the rest are bare
   * headed). The entries' LOD node lists already leave these parts out; a loader that composes every outfit
   * mesh must skip the meshes named `<outfit>_LOD<n>_<part>` for each part listed here.
   */
  hide?: string[];
  /** ART-27: linear RGB factor the loader multiplies into a clone of the head skin material for this colourway (soot, red ochre); absent means none. */
  skinTint?: [number, number, number];
}

export interface PoolOutfit {
  glb: string;
  /** Garment part to material name in the outfit glb. */
  materials: Record<string, string>;
  /** Body and garment nodes per LOD in the outfit glb. */
  lods: Record<string, string[]>;
}

export interface PoolEntry {
  /** `<poolId>/<head>/<colorway>[+accessory...]`, stable once shipped. */
  id: string;
  head: string;
  skinTone: number;
  outfit: string;
  colorway: string;
  /** Accessory ids (hat, coat, ...) worn by this entry; empty in version 1 data. */
  accessories: string[];
  /** Relative chance in a draw (> 0). The pick works on the sum per head, then per colourway. */
  weight: number;
  /** LOD0..LOD3 meshes for this entry. */
  lods: PoolLod[];
}

/** Where a rule applies: a mission id and a group id. */
export interface PoolScope {
  mission: string;
  group: string;
}

/** Head attributes a rule matches (any listed value). */
export interface PoolMatch {
  ancestry?: string[];
  heads?: string[];
}

/** At least `min` members of the scoped groups come from heads that match, each a different head. */
export interface PoolGuarantee {
  id: string;
  scopes: PoolScope[];
  min: number;
  match: PoolMatch;
  /** Why (ADR, research section). */
  source: string;
}

/** A named actor without a unique head wears this head (and colourway) in the listed missions. */
export interface PoolPin {
  actor: string;
  missions: string[];
  head: string;
  colorway?: string;
  /** Keep this head out of every group draw in those missions (no twin beside the actor). Default true. */
  reserve?: boolean;
  note?: string;
}

export interface PoolManifest {
  format: string;
  version: number;
  id: string;
  label: string;
  /** Base character: skeleton, rest pose and LOD2/3 face parts for every entry. */
  base: { character: string; glb: string };
  heads: Record<string, PoolHead>;
  outfits: Record<string, PoolOutfit>;
  colorways: Record<string, PoolColorway>;
  /** Accessory library (empty in version 1 data). */
  accessories: Record<string, { glb: string; lods: Record<string, string[]> }>;
  entries: PoolEntry[];
  guarantees: PoolGuarantee[];
  pins: PoolPin[];
}

// ---------- validation ----------

/** Problems with a parsed pool manifest (empty when valid). */
export function validatePoolManifest(value: unknown): string[] {
  const out: string[] = [];
  if (!value || typeof value !== 'object') return ['manifest is not an object'];
  const m = value as Partial<PoolManifest>;
  if (m.format !== POOL_FORMAT) out.push(`format ${String(m.format)} (expected ${POOL_FORMAT})`);
  if (m.version !== POOL_VERSION) out.push(`version ${String(m.version)} (expected ${POOL_VERSION})`);
  if (typeof m.id !== 'string' || !/^[a-z0-9-]+$/.test(m.id)) out.push(`bad id ${String(m.id)}`);
  const heads = m.heads ?? {};
  const colorways = m.colorways ?? {};
  const outfits = m.outfits ?? {};
  const accessories = m.accessories ?? {};
  if (!m.base || typeof m.base.glb !== 'string') out.push('base.glb missing');
  if (!Array.isArray(m.entries) || m.entries.length === 0) {
    out.push('no entries');
    return out;
  }
  const ids = new Set<string>();
  for (const e of m.entries) {
    const tag = e?.id ?? '?';
    if (ids.has(tag)) out.push(`${tag}: listed twice`);
    ids.add(tag);
    if (!heads[e.head]) out.push(`${tag}: unknown head ${e.head}`);
    else if (heads[e.head]!.skinTone !== e.skinTone) out.push(`${tag}: skinTone differs from its head`);
    if (!colorways[e.colorway]) out.push(`${tag}: unknown colorway ${e.colorway}`);
    if (!outfits[e.outfit]) out.push(`${tag}: unknown outfit ${e.outfit}`);
    for (const a of e.accessories ?? []) if (!accessories[a]) out.push(`${tag}: unknown accessory ${a}`);
    if (!(typeof e.weight === 'number' && e.weight > 0 && Number.isFinite(e.weight))) out.push(`${tag}: weight must be > 0`);
    if (!Array.isArray(e.lods) || e.lods.length !== 4) out.push(`${tag}: needs 4 LODs`);
    else
      e.lods.forEach((l, i) => {
        if (!l.files?.length || !l.nodes?.length) out.push(`${tag}: LOD${i} has no files or nodes`);
      });
  }
  for (const [id, h] of Object.entries(heads)) {
    if (!(h.skinTone >= 1 && h.skinTone <= 6)) out.push(`head ${id}: skinTone ${h.skinTone} outside 1..6`);
    if (!m.entries.some((e) => e.head === id)) out.push(`head ${id}: no entry uses it`);
  }
  for (const g of m.guarantees ?? []) {
    const matching = Object.keys(heads).filter((h) => headMatches(m as PoolManifest, h, g.match));
    if (!(g.min >= 1)) out.push(`guarantee ${g.id}: min must be >= 1`);
    if (matching.length < g.min) out.push(`guarantee ${g.id}: ${matching.length} matching heads < min ${g.min}`);
    if (!g.scopes?.length) out.push(`guarantee ${g.id}: no scopes`);
  }
  for (const p of m.pins ?? []) {
    if (!heads[p.head]) out.push(`pin ${p.actor}: unknown head ${p.head}`);
    if (p.colorway && !m.entries.some((e) => e.head === p.head && e.colorway === p.colorway))
      out.push(`pin ${p.actor}: no entry ${p.head}/${p.colorway}`);
  }
  return out;
}

// ---------- seeded pick ----------

/** FNV-1a 32-bit hash of a string. */
export function hashString(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

/** mulberry32: small, fast, good enough for picking faces. Returns values in [0, 1). */
export function rng32(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The seed of a group: pool id, mission id and group id (salt for a forced re-roll, default none). */
export function groupSeed(poolId: string, missionId: string, groupId: string, salt = ''): number {
  return hashString(`${poolId}|${missionId}|${groupId}${salt ? `|${salt}` : ''}`);
}

function headMatches(m: PoolManifest, head: string, match: PoolMatch): boolean {
  const h = m.heads[head];
  if (!h) return false;
  if (match.heads && !match.heads.includes(head)) return false;
  if (match.ancestry && !match.ancestry.includes(h.ancestry)) return false;
  return true;
}

/** Heads pinned to actors (reserve true) in this mission: kept out of group draws. */
export function reservedHeads(m: PoolManifest, missionId: string): Set<string> {
  return new Set(m.pins.filter((p) => p.missions.includes(missionId) && p.reserve !== false).map((p) => p.head));
}

/** Weighted pick of k distinct keys (without replacement). */
function drawDistinct(keys: string[], weight: (k: string) => number, k: number, rnd: () => number): string[] {
  const left = keys.filter((x) => weight(x) > 0);
  const out: string[] = [];
  while (out.length < k && left.length) {
    const total = left.reduce((s, x) => s + weight(x), 0);
    let r = rnd() * total;
    let i = 0;
    for (; i < left.length - 1; i++) {
      r -= weight(left[i]!);
      if (r < 0) break;
    }
    out.push(left.splice(i, 1)[0]!);
  }
  return out;
}

export interface GroupPick {
  seed: number;
  /** One entry per member, in member order (member 0 is the group's first formation slot). */
  members: PoolEntry[];
  /** Member indices placed by a guarantee rule, per rule id. */
  guaranteed: Record<string, number[]>;
}

/**
 * Members of a group: `count` entries, deterministic for (manifest, missionId, groupId, salt).
 *
 * 1. Heads pinned to actors in this mission are left out (no twin beside a named man).
 * 2. Guarantee rules scoped to this mission and group take their seats first: `min` different
 *    matching heads, weighted by head weight, at seats spread through the group (not all at the back).
 * 3. The other seats are shared out in proportion to head weight (sum of the head's entry weights):
 *    every head gets floor(k * w / W) seats, the leftover seats go by systematic sampling over the
 *    fractions, so faces repeat as little as the pool allows and rare heads stay rare.
 * 4. Each seat's colourway is a weighted draw among that head's entries, avoiding a head + colourway
 *    pair already in the group while another is left.
 * 5. Unguaranteed seats are shuffled, then swapped so no head sits within two seats of itself
 *    where the group allows it (no twins side by side, in a rank or a column of twos).
 */
export function pickGroup(m: PoolManifest, missionId: string, groupId: string, count: number, salt = ''): GroupPick {
  const seed = groupSeed(m.id, missionId, groupId, salt);
  const rnd = rng32(seed);
  const reserved = reservedHeads(m, missionId);
  const headWeight = new Map<string, number>();
  for (const e of m.entries) {
    if (reserved.has(e.head)) continue;
    headWeight.set(e.head, (headWeight.get(e.head) ?? 0) + e.weight);
  }
  const heads = [...headWeight.keys()].sort();
  const seatsHead: (string | null)[] = new Array<string | null>(count).fill(null);
  const guaranteed: Record<string, number[]> = {};

  // 2. Guarantees.
  const rules = m.guarantees.filter((g) => g.scopes.some((s) => s.mission === missionId && s.group === groupId));
  let taken = 0;
  for (const g of rules) {
    const pool = heads.filter((h) => headMatches(m, h, g.match));
    const n = Math.min(g.min, pool.length, count - taken);
    const chosen = drawDistinct(pool, (h) => headWeight.get(h) ?? 0, n, rnd);
    guaranteed[g.id] = [];
    chosen.forEach((h, i) => {
      // Spread: seat round((i + 1) * count / (n + 1)) - 1, moved to the next free seat if taken.
      let seat = Math.min(count - 1, Math.max(0, Math.round(((i + 1) * count) / (n + 1)) - 1));
      while (seatsHead[seat] !== null) seat = (seat + 1) % count;
      seatsHead[seat] = h;
      guaranteed[g.id]!.push(seat);
      taken++;
    });
  }

  // 3. Proportional shares for the free seats.
  const free = count - taken;
  const total = heads.reduce((s, h) => s + headWeight.get(h)!, 0);
  const share: string[] = [];
  if (free > 0 && total > 0) {
    const exact = heads.map((h) => (free * headWeight.get(h)!) / total);
    const floors = exact.map((x) => Math.floor(x));
    heads.forEach((h, i) => {
      for (let k = 0; k < floors[i]!; k++) share.push(h);
    });
    const left = free - share.length;
    if (left > 0) {
      const frac = exact.map((x, i) => x - floors[i]!);
      const fsum = frac.reduce((s, x) => s + x, 0);
      const step = fsum / left;
      let point = rnd() * step;
      let acc = 0;
      for (let i = 0; i < heads.length && share.length < free; i++) {
        acc += frac[i]!;
        while (point < acc && share.length < free) {
          share.push(heads[i]!);
          point += step;
        }
      }
      while (share.length < free) share.push(heads[share.length % heads.length]!);
    }
  }
  // 5. Shuffle the free seats' heads (Fisher-Yates), then fill the empty seats in order.
  for (let i = share.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [share[i], share[j]] = [share[j]!, share[i]!];
  }
  let s = 0;
  const freeSeats: number[] = [];
  for (let i = 0; i < count; i++)
    if (seatsHead[i] === null) {
      seatsHead[i] = share[s++] ?? heads[0] ?? null;
      freeSeats.push(i);
    }
  // No twins side by side: a free seat whose head equals the seat 1 or 2 before it (a rank neighbour or
  // the man in front in a column of twos) swaps with a later free seat where neither clash. Deterministic.
  const clash = (i: number, h: string | null): boolean =>
    (i >= 1 && seatsHead[i - 1] === h) || (i >= 2 && seatsHead[i - 2] === h) ||
    (i + 1 < count && seatsHead[i + 1] === h) || (i + 2 < count && seatsHead[i + 2] === h);
  // ART-07: a few passes, not one (a 6-man gun crew from five faces left a twin pair after the first pass).
  for (let pass = 0; pass < 6; pass++) {
    let clashes = 0;
    for (const i of freeSeats) {
      if (!clash(i, seatsHead[i]!)) continue;
      clashes++;
      for (const j of freeSeats) {
        if (j === i) continue;
        const hi = seatsHead[i]!, hj = seatsHead[j]!;
        if (hi === hj) continue;
        seatsHead[i] = hj;
        seatsHead[j] = hi;
        if (!clash(i, hj) && !clash(j, hi)) break;
        seatsHead[i] = hi;
        seatsHead[j] = hj;
      }
    }
    if (!clashes) break;
  }

  // 4. Colourways.
  const used = new Set<string>();
  const members = seatsHead.map((h) => {
    const options = m.entries.filter((e) => e.head === h);
    const fresh = options.filter((e) => !used.has(e.id));
    const pick = drawDistinct((fresh.length ? fresh : options).map((e) => e.id), (id) => options.find((e) => e.id === id)!.weight, 1, rnd)[0]!;
    used.add(pick);
    return m.entries.find((e) => e.id === pick)!;
  });
  return { seed, members, guaranteed };
}

/** A named actor's look: the pin for this mission, else a seeded weighted draw (pinned heads left out). */
export function pickActor(m: PoolManifest, missionId: string, actorId: string, salt = ''): PoolEntry {
  const pin = m.pins.find((p) => p.actor === actorId && p.missions.includes(missionId));
  if (pin) {
    const options = m.entries.filter((e) => e.head === pin.head && (!pin.colorway || e.colorway === pin.colorway));
    if (options.length) return options[0]!;
  }
  const rnd = rng32(groupSeed(m.id, missionId, `actor:${actorId}`, salt));
  const reserved = reservedHeads(m, missionId);
  const options = m.entries.filter((e) => !reserved.has(e.head));
  const list = options.length ? options : m.entries;
  const id = drawDistinct(list.map((e) => e.id), (x) => list.find((e) => e.id === x)!.weight, 1, rnd)[0]!;
  return list.find((e) => e.id === id)!;
}
