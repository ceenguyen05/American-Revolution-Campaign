/**
 * Who looks like whom (E-11c, ADR 0012 S-58). A mission's actors and group members take
 * their faces and clothes from the character pools (`pools/<character>/<character>.pool.json`,
 * ART-06a): a group's members come from `pickGroup` seeded by mission id and group id, so the
 * look is fixed between runs and between saves (a rule in the manifest, not the seed, seats
 * the two Black militiamen of `g-concord`); a named actor with a pin (Estabrook, Barrett,
 * Brown) takes the pinned head and is kept out of the group draws (`pickActor`). Pure: no
 * three.js, no loading, so it is unit tested against the real manifests.
 *
 * Members are drawn by seat, in member order (`<group>#<n>` is seat n), so a group that is
 * later thinned by casualties never changes who stands where.
 */
import { SEX_OUTFIT_VARIANTS } from '../mission/player-look';
import type { ActorDef, GroupDef, MissionDef } from '../../missions/schema';
import {
  pickActor,
  pickGroup,
  type GroupPick,
  type PoolEntry,
  type PoolManifest,
} from './pool-source';

/** Pack path of a pool's manifest. */
export function poolManifestPath(pool: string): string {
  return `pools/${pool}/${pool}.pool.json`;
}

/**
 * A character that has no pool of its own wears the nearest one until its own is built, so no
 * man on the field is a grey capsule. A real pool always wins over this table (`poolSourceFor`
 * asks for the character's own first). L-27: the art pass built a real pool for every character
 * that used to be listed here except the two Hessian ranks below, so only those remain; add a
 * line again only for a character a mission names before its pool exists, and drop it when the
 * pool lands.
 */
export const STAND_IN_POOLS: Readonly<Record<string, string>> = {
  'hessian-officer': 'hessian-musketeer',
  'hessian-gunner': 'hessian-musketeer',
};

/** The pool a character is drawn from: its own when the packs hold it, else its stand-in. */
export function poolSourceFor(character: string, has: (pool: string) => boolean): string | null {
  if (has(character)) return character;
  const alt = STAND_IN_POOLS[character];
  return alt && has(alt) ? alt : null;
}

/** What `forAgent` needs of an agent. */
export interface LookAgent {
  readonly id: string;
  readonly actor: string | null;
  readonly group: string | null;
  readonly member: number;
  readonly character: string;
}

/** Pool ids (character archetypes) the mission's actors and groups use, sorted. */
export function poolsUsed(def: MissionDef, has: (pool: string) => boolean = () => true): string[] {
  const out = new Set<string>();
  for (const a of def.actors) if (has(a.character)) out.add(a.character);
  for (const g of def.groups) if (has(g.character)) out.add(g.character);
  // E-30: a role's outfit and its per-sex cuts are pool ids too (the player's own look, e.g.
  // `camp-water-carrier-f`); they load when the packs hold a manifest of that name.
  for (const role of [def.role, ...(def.segments ?? []).map((s) => s.role)])
    for (const id of [role.outfit, ...Object.values(SEX_OUTFIT_VARIANTS[role.outfit] ?? {})])
      if (id && has(id)) out.add(id);
  return [...out].sort();
}

/**
 * The manifest path each pool of the mission is read from, by pool id: its own, or its stand-in's
 * (`poolSourceFor`). `has` says whether the packs hold a manifest path. One answer for the pack
 * planner (which packs to fetch) and the dresser (which manifests to read).
 */
export function poolManifestPaths(
  def: MissionDef,
  has: (manifestPath: string) => boolean,
): Map<string, string> {
  const hasPool = (pool: string): boolean => has(poolManifestPath(pool));
  const out = new Map<string, string>();
  for (const pool of poolsUsed(def, (id) => poolSourceFor(id, hasPool) !== null)) {
    const source = poolSourceFor(pool, hasPool);
    if (source) out.set(pool, poolManifestPath(source));
  }
  return out;
}

export class LookBook {
  private readonly groups = new Map<string, GroupPick>();
  private readonly actors = new Map<string, PoolEntry>();
  private readonly groupDefs = new Map<string, GroupDef>();
  private readonly actorDefs = new Map<string, ActorDef>();

  constructor(
    readonly def: MissionDef,
    private readonly manifests: ReadonlyMap<string, PoolManifest>,
  ) {
    for (const g of def.groups) this.groupDefs.set(g.id, g);
    for (const a of def.actors) this.actorDefs.set(a.id, a);
  }

  /** True when the character has a pool manifest in this book. */
  hasPool(character: string): boolean {
    return this.manifests.has(character);
  }

  /** The entry an agent wears, or null when its character has no pool (it stays a placeholder). */
  forAgent(a: LookAgent): PoolEntry | null {
    const m = this.manifests.get(a.character);
    if (!m) return null;
    if (a.actor !== null) {
      const hit = this.actors.get(a.actor);
      if (hit) return hit;
      const entry = pickActor(m, this.def.id, a.actor);
      this.actors.set(a.actor, entry);
      return entry;
    }
    if (a.group === null) return null;
    const pick = this.pickOf(a.group);
    if (!pick) return null;
    return pick.members[a.member % pick.members.length] ?? null;
  }

  /** The pick of a group (null when the group is unknown or its pool has no manifest). */
  pickOf(group: string): GroupPick | null {
    const cached = this.groups.get(group);
    if (cached) return cached;
    const g = this.groupDefs.get(group);
    const m = g ? this.manifests.get(g.character) : undefined;
    if (!g || !m || g.count < 1) return null;
    const pick = pickGroup(m, this.def.id, g.id, g.count);
    this.groups.set(group, pick);
    return pick;
  }

  /** Every entry of every group and actor in the mission (what to preload), distinct by id. */
  allEntries(): PoolEntry[] {
    const out = new Map<string, PoolEntry>();
    for (const g of this.def.groups)
      for (const e of this.pickOf(g.id)?.members ?? []) out.set(e.id, e);
    for (const a of this.def.actors) {
      const m = this.manifests.get(a.character);
      if (m) {
        const e = this.forAgent({
          id: a.id,
          actor: a.id,
          group: null,
          member: 0,
          character: a.character,
        });
        if (e) out.set(e.id, e);
      }
    }
    return [...out.values()];
  }

  /** Debug and tests: one line per group and actor. */
  describe(): Record<string, string[]> {
    const out: Record<string, string[]> = {};
    for (const g of this.def.groups) {
      const p = this.pickOf(g.id);
      if (p) out[g.id] = p.members.map((e, i) => `${i}: ${e.head} ${e.colorway}`);
    }
    for (const a of this.def.actors) {
      const e = this.forAgent({
        id: a.id,
        actor: a.id,
        group: null,
        member: 0,
        character: a.character,
      });
      if (e) out[a.id] = [`${e.head} ${e.colorway}`];
    }
    return out;
  }
}
