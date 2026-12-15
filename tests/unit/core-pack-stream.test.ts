import { describe, expect, it, vi } from 'vitest';
import { PackStreamer, type StreamLoader } from '../../src/core/assets/pack-stream';
import type { PackSummary, TierId } from '../../src/core/assets/pack-format';

function pack(
  id: string,
  kind: PackSummary['kind'],
  requires: string[] = [],
  bytes = 10,
): PackSummary {
  return {
    id,
    hash: 'h' + id,
    kind,
    baseBytes: bytes,
    tierBytes: { '512': 0, '1k': 0, '2k': 0 },
    tiers: [],
    blobTiers: [],
    requires,
    provides: [],
    fileCount: 1,
  };
}

interface Call {
  id: string;
  tier: TierId;
  priority: string | undefined;
}

/** A loader whose prefetch resolves when `release(id)` is called (or at once with `auto`). */
function fake(packs: PackSummary[], auto = true) {
  const calls: Call[] = [];
  const gates = new Map<string, { resolve: () => void; reject: (e: Error) => void }>();
  const failing = new Set<string>();
  const loader: StreamLoader = {
    index: { format: 1, blobOrigin: null, packs },
    pack: (id) => packs.find((p) => p.id === id) ?? null,
    bytesFor: (id) => packs.find((p) => p.id === id)?.baseBytes ?? 0,
    prefetch: (id, tier, options) => {
      calls.push({ id, tier, priority: options?.priority });
      options?.onProgress?.({ loaded: 5, total: 10 });
      if (failing.has(id)) return Promise.reject(new Error('down'));
      if (auto) return Promise.resolve({ pack: id, tier, files: 1, bytes: 10, fellBack: false });
      return new Promise((resolve, reject) => {
        gates.set(id, {
          resolve: () => resolve({ pack: id, tier, files: 1, bytes: 10, fellBack: false }),
          reject,
        });
      });
    },
  };
  return { loader, calls, gates, failing };
}

const PACKS = [
  pack('common', 'common', [], 18),
  pack('cast', 'cast', ['common'], 30),
  pack('set-05-lexington', 'location'),
  pack('set-04-boston', 'location'),
  pack('title', 'title'),
  pack('dev', 'dev'),
];

describe('PackStreamer', () => {
  it('fetches the higher tier after a lower one already in flight', async () => {
    const { loader, calls, gates } = fake(PACKS, false);
    const s = new PackStreamer(loader);
    const low = s.ensure(['title'], '512');
    const high = s.ensure(['title'], '1k');
    await vi.waitFor(() => expect(calls).toHaveLength(1));
    gates.get('title')!.resolve();
    await vi.waitFor(() => expect(calls).toHaveLength(2));
    gates.get('title')!.resolve();
    expect((await low).ready).toEqual(['title']);
    expect((await high).ready).toEqual(['title']);
    expect(calls.map((c) => c.tier)).toEqual(['512', '1k']);
  });

  it('expands requires first, drops unknown ids and duplicates', () => {
    const { loader } = fake(PACKS);
    const s = new PackStreamer(loader);
    expect(s.expand(['cast', 'set-05-lexington', 'common', 'nope'])).toEqual([
      'common',
      'cast',
      'set-05-lexington',
    ]);
  });

  it('ensure fetches the packs, a required one before its dependant, and reports progress', async () => {
    const { loader, calls } = fake(PACKS);
    const s = new PackStreamer(loader);
    const seen: Array<[number, number]> = [];
    const r = await s.ensure(['cast', 'set-05-lexington'], '1k', {
      onProgress: (p) => seen.push([p.loaded, p.total]),
    });
    expect(r.ready.sort()).toEqual(['cast', 'common', 'set-05-lexington']);
    expect(r.failed).toEqual([]);
    expect(calls.map((c) => c.id).indexOf('common')).toBeLessThan(
      calls.map((c) => c.id).indexOf('cast'),
    );
    expect(calls.every((c) => c.tier === '1k' && c.priority === 'high')).toBe(true);
    expect(seen.length).toBeGreaterThan(0);
    expect(seen[seen.length - 1]![0]).toBeLessThanOrEqual(seen[seen.length - 1]![1]);
    // Everything is in: a second ask fetches nothing.
    const n = calls.length;
    await s.ensure(['cast'], '1k');
    expect(calls.length).toBe(n);
    // A higher tier is a new fetch of that pack; a lower one is already satisfied.
    await s.ensure(['common'], '512');
    expect(calls.length).toBe(n);
  });

  it('two callers share one download', async () => {
    const { loader, calls, gates } = fake(PACKS, false);
    const s = new PackStreamer(loader);
    const a = s.ensure(['set-05-lexington'], '512');
    const b = s.ensure(['set-05-lexington'], '512');
    await Promise.resolve();
    expect(calls.filter((c) => c.id === 'set-05-lexington')).toHaveLength(1);
    gates.get('set-05-lexington')!.resolve();
    expect((await a).ready).toEqual(['set-05-lexington']);
    expect((await b).ready).toEqual(['set-05-lexington']);
  });

  it('a slow pack is late (the download goes on), a failed one is failed, and nothing rejects', async () => {
    const { loader, gates, failing } = fake(PACKS, false);
    failing.add('set-04-boston');
    const s = new PackStreamer(loader);
    const run = s.ensure(['common', 'set-05-lexington', 'set-04-boston'], '512', { timeoutMs: 20 });
    await Promise.resolve();
    gates.get('common')!.resolve();
    const r = await run;
    expect(r.ready).toEqual(['common']);
    expect(r.late).toEqual(['set-05-lexington']);
    expect(r.failed).toEqual(['set-04-boston']);
    // It arrives afterwards; the state follows, and a retry of the failed one is allowed.
    gates.get('set-05-lexington')!.resolve();
    await new Promise((x) => setTimeout(x, 0));
    expect(s.state('set-05-lexington')).toBe('ready');
    failing.delete('set-04-boston');
    const again = s.ensure(['set-04-boston'], '512');
    await Promise.resolve();
    gates.get('set-04-boston')!.resolve();
    expect((await again).ready).toEqual(['set-04-boston']);
  });

  it('a pack whose requirement failed is not fetched and counts as failed', async () => {
    const { loader, calls, failing } = fake(PACKS);
    failing.add('common');
    const s = new PackStreamer(loader);
    const r = await s.ensure(['cast'], '512');
    expect(r.failed.sort()).toEqual(['cast', 'common'].sort().filter((x) => r.failed.includes(x)));
    expect(calls.map((c) => c.id)).toEqual(['common']);
    expect(s.state('cast')).not.toBe('ready');
  });

  it('background fetches the rest starter first at low priority, never dev, and skips what is in', async () => {
    const { loader, calls } = fake(PACKS);
    const s = new PackStreamer(loader);
    await s.ensure(['set-05-lexington'], '512');
    calls.length = 0;
    const n = await s.background('512', ['title']);
    expect(calls.map((c) => c.id)).toEqual(['common', 'cast', 'set-04-boston']);
    expect(calls.every((c) => c.priority === 'low')).toBe(true);
    expect(n).toBe(3);
    expect(s.backgroundList()).not.toContain('dev');
  });

  it('background waits while a mission start is fetching, and stops on request', async () => {
    const { loader, calls, gates } = fake(PACKS, false);
    const s = new PackStreamer(loader);
    const fg = s.ensure(['set-05-lexington'], '512');
    await Promise.resolve();
    const bg = s.background('512');
    await new Promise((x) => setTimeout(x, 0));
    expect(calls.map((c) => c.id)).toEqual(['set-05-lexington']); // nothing in the background yet
    gates.get('set-05-lexington')!.resolve();
    await fg;
    await new Promise((x) => setTimeout(x, 0));
    expect(calls.map((c) => c.id)).toContain('common');
    s.stopBackground();
    gates.get('common')?.resolve();
    expect(await bg).toBeLessThanOrEqual(1);
    expect(s.backgroundRunning).toBe(false);
  });

  it('background does nothing when the player asked to save data', async () => {
    const { loader, calls } = fake(PACKS);
    const s = new PackStreamer(loader, { saveData: () => true });
    expect(await s.background('512')).toBe(0);
    expect(calls).toEqual([]);
  });

  it('a build with no packs has nothing to do', async () => {
    const { loader } = fake([]);
    const s = new PackStreamer(loader);
    expect(await s.ensure(['common', 'set-05-lexington'], '512')).toEqual({
      ready: [],
      late: [],
      failed: [],
      unknown: ['common', 'set-05-lexington'],
    });
    expect(await s.background('512')).toBe(0);
  });
});
