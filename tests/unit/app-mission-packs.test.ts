import { describe, expect, it } from 'vitest';
import {
  FIRST_DRESS_WAIT_MS,
  missionNeeds,
  missionPackIds,
  planPacks,
  prepareMissionPacks,
} from '../../src/app/mission-packs';
import { poolsUsed } from '../../src/gameplay/npc/looks';
import { M10 } from '../../src/missions/data/m10-midnight-ride';
import { M11 } from '../../src/missions/data/m11-the-green';
import type { PackSummary } from '../../src/core/assets/pack-format';

/** A loader over a table: pack id to the pool manifests it holds. */
function loaderOf(table: Record<string, string[]>) {
  const packs = Object.keys(table).map((id): PackSummary => ({
    id,
    hash: 'h',
    kind: id === 'common' ? 'common' : id.startsWith('cast') ? 'cast' : 'location',
    baseBytes: 1,
    tierBytes: { '512': 0, '1k': 0, '2k': 0 },
    tiers: [],
    blobTiers: [],
    requires: [],
    provides: table[id]!.map((p) => `pools/${p}/${p}.pool.json`),
    fileCount: 1,
  }));
  const packFor = (path: string): PackSummary | null =>
    packs.find((p) => p.provides.includes(path)) ?? null;
  return {
    pack: (id: string) => packs.find((p) => p.id === id) ?? null,
    packFor,
    has: (...paths: string[]) => paths.every((p) => packFor(p) !== null),
  };
}

/** M10's pools that are not in the starter (the cast-m10 slice). */
const M10_ONLY = poolsUsed(M10).filter((p) => !['civilian-farmer', 'militia-man'].includes(p));

const SLICE = [
  'civilian-artisan',
  'civilian-gentleman',
  'civilian-farmer',
  'civilian-boy',
  'civilian-woman-working',
  'civilian-woman-middling',
  'militia-man',
  'redcoat-line-infantry',
  'redcoat-light-infantry',
  'redcoat-officer',
  'redcoat-sergeant',
  'redcoat-grenadier',
  'redcoat-drummer',
  'sailor',
  'naval-watch',
  'civilian-surtout',
  'militia-minuteman',
];

describe('missionPackIds', () => {
  it('the first mission needs the starter and its two location sets, not the second cast', () => {
    const l = loaderOf({
      common: SLICE,
      cast: ['highland-soldier', 'continental-line'],
      'set-04-boston': [],
      'set-05-lexington': [],
      'set-11-props': [],
    });
    const ids = missionPackIds(M10, l);
    expect(ids).toContain('common');
    expect(ids).toContain('set-04-boston');
    expect(ids).toContain('set-05-lexington');
    expect(ids).not.toContain('cast');
  });

  it('a mission whose men are in the second pack pulls it in', () => {
    const l = loaderOf({
      common: [],
      cast: SLICE,
      'set-05-lexington': [],
    });
    expect(missionPackIds(M11, l)).toContain('cast');
  });

  it('leaves out ids a thin build does not ship', () => {
    const l = loaderOf({});
    expect(missionPackIds(M10, l)).toEqual([]);
  });
});

describe('missionNeeds', () => {
  it('M10 (all its men in the starter) needs nothing beyond it', () => {
    const l = loaderOf({
      common: SLICE,
      cast: ['highland-soldier'],
      'set-04-boston': [],
      'set-05-lexington': [],
    });
    const n = missionNeeds(M10, l);
    expect(n.packs).toContain('common');
    expect(n.beyondStarter).toEqual([]);
  });

  it('a mission whose men are in the cast pack lists it as required', () => {
    const l = loaderOf({ common: [], cast: SLICE, 'set-05-lexington': [] });
    const n = missionNeeds(M11, l);
    expect(n.beyondStarter).toEqual(['cast']);
    expect(n.packs).toContain('set-05-lexington');
  });
});

describe('prepareMissionPacks waits for the cast it cannot start without', () => {
  it('a thin build (no packs) resolves at once with nothing to do', async () => {
    const graphics = {
      preset: 'low',
      backend: 'webgl2',
      hdrTargets: false,
      forceScale: null,
    } as never;
    const r = await prepareMissionPacks(M11, { graphics, timeoutMs: 5 });
    expect(r.ready).toEqual([]);
  });
});

describe('prepareMissionPacks holds the deferred cast while it streams in', () => {
  const table = {
    common: ['civilian-farmer', 'militia-man'],
    cast: SLICE,
    'set-04-boston': [],
    'set-05-lexington': [],
    'set-11-props': [],
  };
  const graphics = {
    preset: 'low',
    backend: 'webgl2',
    hdrTargets: false,
    forceScale: null,
  } as never;

  function rig() {
    const held = new Set<string>();
    const events: string[] = [];
    const base = loaderOf(table);
    const loader = {
      ...base,
      bytesFor: () => 1_000_000,
      hold: (id: string) => {
        held.add(id);
        events.push(`hold ${id}`);
      },
      release: (id: string) => {
        held.delete(id);
        events.push(`release ${id}`);
      },
    };
    let finishCast!: () => void;
    const castDone = new Promise<void>((r) => (finishCast = r));
    const streamer = {
      state: () => 'ready' as const,
      ensure: async (ids: readonly string[]) => {
        events.push(`ensure ${ids.join(',')}`);
        if (ids.includes('cast')) await castDone;
        return { ready: [...ids], late: [], failed: [], unknown: [] };
      },
    };
    return { held, events, loader, streamer, finishCast };
  }

  it('a first start holds cast before fetching, starts it at once and releases it when it is in', async () => {
    const r = rig();
    const result = await prepareMissionPacks(M11, {
      graphics,
      loader: r.loader as never,
      streamer: r.streamer as never,
      castSeen: false,
    });
    // The start did not wait for the cast: it returned while the cast ensure is still open.
    expect(result.ready).not.toContain('cast');
    expect(r.held.has('cast')).toBe(true);
    expect(r.events.indexOf('hold cast')).toBeLessThan(
      r.events.findIndex((e) => e.startsWith('ensure common')),
    );
    expect(r.events).toContain('ensure cast');
    expect(r.events).not.toContain('release cast');
    r.finishCast();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(r.held.has('cast')).toBe(false);
    expect(r.events).toContain('release cast');
  });

  it('once the cast has been downloaded nothing is held and the start waits for it', async () => {
    const r = rig();
    r.finishCast();
    await prepareMissionPacks(M10, {
      graphics,
      loader: r.loader as never,
      streamer: r.streamer as never,
      castSeen: true,
    });
    expect(r.events.some((e) => e.startsWith('hold'))).toBe(false);
    expect(r.events.find((e) => e.startsWith('ensure'))).toContain('cast');
  });
});

describe('M10 shows dressed men from the first frame (E-16, E-17: cast-m10 only)', () => {
  const table = {
    common: ['civilian-farmer', 'militia-man'],
    // ART-34: M10's own nine pools are a slice of the cast; the other mission's pools are the rest.
    'cast-m10': M10_ONLY,
    cast: SLICE.filter((p) => !M10_ONLY.includes(p)),
    'set-04-boston': [],
    'set-05-lexington': [],
    'set-11-props': [],
  };
  const graphics = {
    preset: 'low',
    backend: 'webgl2',
    hdrTargets: false,
    forceScale: null,
  } as never;
  const mk = (cast: 'ready' | 'late' | 'failed') => {
    const events: string[] = [];
    const held = new Set<string>();
    const status: string[] = [];
    let release!: () => void;
    const lateDone = new Promise<void>((r) => (release = r));
    const loader = {
      ...loaderOf(table),
      bytesFor: (id: string) => (id === 'cast-m10' ? 11_000_000 : 5_000_000),
      hold: (id: string) => {
        held.add(id);
        events.push(`hold ${id}`);
      },
      release: (id: string) => {
        held.delete(id);
        events.push(`release ${id}`);
      },
    };
    const streamer = {
      state: () => 'ready' as const,
      ensure: async (ids: readonly string[], _t: unknown, o: { timeoutMs?: number } = {}) => {
        events.push(`ensure ${ids.join(',')} ${o.timeoutMs ?? ''}`);
        const isCast = ids.includes('cast-m10');
        if (isCast && events.filter((e) => e.startsWith('ensure')).length > 1) await lateDone;
        const bad = isCast && events.filter((e) => e.startsWith('ensure')).length === 1;
        return {
          ready: bad && cast !== 'ready' ? ids.filter((i) => i !== 'cast-m10') : [...ids],
          late: bad && cast === 'late' ? ['cast-m10'] : [],
          failed: bad && cast === 'failed' ? ['cast-m10'] : [],
          unknown: [],
        };
      },
    };
    return { events, held, status, loader, streamer, release };
  };

  it('plans the M10 slice of the cast into the blocking set on a first run, not the whole cast', () => {
    const plan = planPacks(M10, false, loaderOf(table));
    expect(plan.blocking).toContain('cast-m10');
    // The rest of the cast streams in behind the reveal (`startBackgroundPacks`), not before the start.
    expect(plan.blocking).not.toContain('cast');
    expect(plan.deferred).not.toContain('cast');
    expect(plan.blocking).toContain('common');
    expect(plan.deferred).toEqual([]);
  });

  it('waits for the cast with the progress line counting it, and holds nothing', async () => {
    const r = mk('ready');
    const lines: string[] = [];
    const result = await prepareMissionPacks(M10, {
      graphics,
      loader: r.loader as never,
      streamer: r.streamer as never,
      castSeen: false,
      setStatus: (s) => lines.push(s),
    });
    expect(result.ready).toContain('cast-m10');
    expect(r.events.some((e) => e.startsWith('hold'))).toBe(false);
    expect(r.events[0]).toMatch(/^ensure .*cast-m10/);
    expect(r.events[0]).not.toMatch(/cast,|cast /);
    // Capped at the first-run wait, not the long wait of a later mission.
    expect(r.events[0]).toContain(String(FIRST_DRESS_WAIT_MS));
    // The first line names the whole download, cast included (11 MB of it).
    expect(Number(/(\d+) MB/.exec(lines[0]!)?.[1])).toBeGreaterThanOrEqual(11);
  });

  it('past the cap it starts with capsules: the late cast is held, finished in the background and released', async () => {
    const r = mk('late');
    const result = await prepareMissionPacks(M10, {
      graphics,
      loader: r.loader as never,
      streamer: r.streamer as never,
      castSeen: false,
    });
    expect(result.late).toEqual(['cast-m10']);
    expect(r.held.has('cast-m10')).toBe(true);
    expect(r.events.filter((e) => e.startsWith('ensure')).length).toBe(2);
    r.release();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(r.held.has('cast-m10')).toBe(false);
  });

  it('a failed cast is not a failed start on a first run (capsules), but is one on a later run', async () => {
    const soft = mk('failed');
    await expect(
      prepareMissionPacks(M10, {
        graphics,
        loader: soft.loader as never,
        streamer: soft.streamer as never,
        castSeen: false,
      }),
    ).resolves.toBeTruthy();
    const hard = mk('failed');
    await expect(
      prepareMissionPacks(M10, {
        graphics,
        loader: hard.loader as never,
        streamer: hard.streamer as never,
        castSeen: true,
      }),
    ).rejects.toMatchObject({ fatal: true });
  });
});

describe('planPacks: the first mission does not wait for the cast', () => {
  const table = {
    common: ['civilian-farmer', 'militia-man'],
    cast: SLICE,
    'set-04-boston': [],
    'set-05-lexington': [],
    'set-11-props': [],
  };

  it('first start of an ordinary mission: starter and places block, the cast is deferred and begins at once', () => {
    const plan = planPacks(M11, false, loaderOf(table));
    expect(plan.blocking).toContain('common');
    expect(plan.blocking).toContain('set-05-lexington');
    expect(plan.blocking).not.toContain('cast');
    expect(plan.deferred).toEqual(['cast']);
  });

  it('once the cast has been downloaded here, a later mission waits for it (a cache read)', () => {
    const plan = planPacks(M11, true, loaderOf(table));
    expect(plan.blocking).toContain('cast');
    expect(plan.deferred).toEqual([]);
  });

  it('a mission whose men are all in the starter defers nothing', () => {
    const plan = planPacks(M10, false, loaderOf({ ...table, common: SLICE, cast: [] }));
    expect(plan.deferred).toEqual([]);
  });
});
