/**
 * Every man a mission puts on the field can be dressed: his look resolves in his own character's
 * pool, against the built packs. A miss is a grey capsule in the game.
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { LookBook, poolManifestPaths, type LookAgent } from '../../src/gameplay/npc/looks';
import { memberCharacter } from '../../src/gameplay/npc/member-character';
import { NpcWorld } from '../../src/gameplay/npc/npc-world';
import type { PoolManifest } from '../../src/gameplay/npc/pool-source';
import * as data from '../../src/missions/data';
import type { MissionDef } from '../../src/missions/schema';

const MISSIONS = (Object.values(data) as unknown[]).filter(
  (v): v is MissionDef =>
    !!v && typeof v === 'object' && 'groups' in v && 'actors' in v && 'outcomes' in v,
);

/** Pack path to file, over every built pack (what `PackLoader.has` answers from). */
function packFiles(): Map<string, string> {
  const out = new Map<string, string>();
  const root = 'public/packs';
  for (const id of readdirSync(root)) {
    for (const hash of readdirSync(join(root, id))) {
      const dir = join(root, id, hash);
      const manifest = join(dir, 'manifest.json');
      if (!existsSync(manifest)) continue;
      const { files } = JSON.parse(readFileSync(manifest, 'utf8')) as {
        files: Array<{ path: string }>;
      };
      for (const f of files) out.set(f.path, join(dir, f.path));
    }
  }
  return out;
}

const FILES = packFiles();
const CACHE = new Map<string, PoolManifest>();

function manifestsOf(def: MissionDef): Map<string, PoolManifest> {
  const out = new Map<string, PoolManifest>();
  for (const [id, path] of poolManifestPaths(def, (p) => FILES.has(p))) {
    let m = CACHE.get(path);
    if (!m) CACHE.set(path, (m = JSON.parse(readFileSync(FILES.get(path)!, 'utf8'))));
    out.set(id, m!);
  }
  return out;
}

/** Why this man would stay a capsule, or null. */
function problem(
  book: LookBook,
  manifests: Map<string, PoolManifest>,
  a: LookAgent,
): string | null {
  const entry = book.forAgent(a);
  if (!entry) return `no look (character ${a.character})`;
  const m = manifests.get(a.character)!;
  const head = m.heads[entry.head];
  const outfit = m.outfits[entry.outfit];
  if (!head || !outfit) return `${entry.id} is not in the pool of ${a.character}`;
  for (const glb of [head.glb, outfit.glb]) if (!FILES.has(glb)) return `${glb} is in no pack`;
  return null;
}

describe('every mission member can be dressed', () => {
  it('covers the 24 missions', () => {
    expect(MISSIONS.length).toBe(24);
  });

  it.each(MISSIONS.map((m) => [m.id, m] as const))('%s', (_id, def) => {
    const manifests = manifestsOf(def);
    const book = new LookBook(def, manifests);
    const bad: string[] = [];
    for (const g of def.groups)
      for (let i = 0; i < g.count; i++) {
        const a = { id: `${g.id}#${i}`, actor: null, group: g.id, member: i };
        const why = problem(book, manifests, { ...a, character: memberCharacter(g, i) });
        if (why) bad.push(`${a.id}: ${why}`);
      }
    for (const x of def.actors) {
      const a = { id: x.id, actor: x.id, group: null, member: 0, character: x.character };
      const why = problem(book, manifests, a);
      if (why) bad.push(`${x.id}: ${why}`);
    }
    expect(bad).toEqual([]);
    // What is preloaded covers what is worn.
    const loaded = new Set(book.allEntries().map((e) => e.id));
    for (const g of def.groups)
      for (const e of book.membersOf(g.id)) expect(loaded.has(e!.id)).toBe(true);
  });

  it('the spawned men carry the same characters the looks are picked for', () => {
    const def = MISSIONS.find((m) => m.id === 'a1-below-deck')!;
    const g = def.groups.find((x) => x.id === 'g-passengers')!;
    const world = new NpcWorld(def);
    world.spawnGroup(g.id);
    const spawned = world.agents.filter((a) => a.group === g.id);
    expect(spawned.map((a) => a.character)).toEqual(
      Array.from({ length: g.count }, (_, i) => memberCharacter(g, i)),
    );
    expect(new Set(spawned.map((a) => a.character)).size).toBeGreaterThan(1);
  });
});
