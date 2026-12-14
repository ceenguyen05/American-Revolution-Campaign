/**
 * ART-14: the pack step (assets-src/pipelines/80_pack.mjs, library common/pack.mjs). Scratch trees prove the
 * rules (hash, idempotence, tiers, budget failure, wording, closure); the packs actually in public/packs are
 * re-checked against the same rules and against E-13's own validators.
 */
import { createHash } from 'node:crypto';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  budgetFor,
  buildEntries,
  checkEntries,
  describeBuilt,
  isCurrent,
  makeManifest,
  planPack,
  readPublicPacks,
  readSpec,
  verifyPackOnDisk,
  writePack,
  DEFAULT_ROOTS,
  type PackRoots,
  type PackSpec,
} from '../../assets-src/pipelines/common/pack.mjs';
import {
  packHashInput,
  tierOfPath,
  validateManifest,
  type PackSummary,
} from '../../src/core/assets/pack-format';

function glb(json: object, pad = 0): Buffer {
  const text = JSON.stringify(json) + ' '.repeat(pad);
  const body = Buffer.from(text + ' '.repeat((4 - (text.length % 4)) % 4), 'utf8');
  const head = Buffer.alloc(20);
  head.writeUInt32LE(0x46546c67, 0);
  head.writeUInt32LE(2, 4);
  head.writeUInt32LE(20 + body.length, 8);
  head.writeUInt32LE(body.length, 12);
  head.writeUInt32LE(0x4e4f534a, 16);
  return Buffer.concat([head, body]);
}

let root: string;
let roots: PackRoots;

function put(rel: string, data: Buffer | string): void {
  const file = path.join(roots.out, ...rel.split('/'));
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, data);
}

function spec(over: Partial<PackSpec> = {}): PackSpec {
  return {
    id: 'common',
    enabled: true,
    label: '',
    pools: [],
    assets: ['characters/man'],
    files: [],
    blobTiers: ['1k', '2k'],
    ...over,
  };
}

/** A character with one glb that points at one texture, present at all three tiers. */
function seedCharacter(tiers: string[] = ['512', '1k', '2k']): void {
  put(
    'characters/man/man.glb',
    glb({
      asset: { version: '2.0' },
      extensionsUsed: ['KHR_texture_basisu'],
      images: [{ uri: 'tex/1k/man_basecolor.ktx2' }],
    }),
  );
  for (const t of tiers)
    put(`characters/man/tex/${t}/man_basecolor.ktx2`, Buffer.alloc(100 * (1 + tiers.indexOf(t))));
  put('characters/man/man.budget.json', '{"report":true}'); // pipeline report: must stay out
  put('characters/man/preview/turntable.png', Buffer.alloc(10)); // raw preview: must stay out
}

beforeEach(() => {
  root = mkdtempSync(path.join(tmpdir(), 'arc-pack-'));
  roots = {
    out: path.join(root, 'out'),
    publicPacks: path.join(root, 'public', 'packs'),
    blobPacks: path.join(root, 'blob'),
    work: path.join(root, 'work'),
  };
  mkdirSync(roots.out, { recursive: true });
});

afterEach(() => rmSync(root, { recursive: true, force: true }));

function build(s: PackSpec) {
  const entries = buildEntries(planPack(s, roots));
  const problems = checkEntries(s, entries);
  const built = makeManifest(s, entries);
  return { entries, problems, built };
}

describe('pack assembly on a scratch tree', () => {
  it('takes runtime files only and the texture twins of every tier', () => {
    seedCharacter();
    const { entries, problems } = build(spec());
    expect(problems).toEqual([]);
    expect(entries.map((e) => e.path)).toEqual([
      'characters/man/man.glb',
      'characters/man/tex/1k/man_basecolor.ktx2',
      'characters/man/tex/2k/man_basecolor.ktx2',
      'characters/man/tex/512/man_basecolor.ktx2',
    ]);
  });

  it('hashes content in E-13 format and keeps blob tiers out of public/', () => {
    seedCharacter();
    const s = spec();
    const { entries, built } = build(s);
    expect(validateManifest(built.manifest)).toEqual([]);
    expect(built.manifest.blobTiers).toEqual(['1k', '2k']);
    const files = [
      ...entries.map((e) => ({ path: e.path, sha256: e.sha256 })),
      { path: '#blobTiers', sha256: hashOf('1k,2k') },
    ];
    expect(built.hash).toBe(hashOf(packHashInput(files)).slice(0, 12));
    writePack(s, built, entries, roots);
    const dir = path.join(roots.publicPacks, 'common', built.hash);
    expect(existsSync(path.join(dir, 'manifest.json'))).toBe(true);
    expect(existsSync(path.join(dir, 'characters/man/tex/512/man_basecolor.ktx2'))).toBe(true);
    expect(existsSync(path.join(dir, 'characters/man/tex/1k/man_basecolor.ktx2'))).toBe(false);
    expect(
      existsSync(
        path.join(
          roots.blobPacks,
          'common',
          built.hash,
          'characters/man/tex/2k/man_basecolor.ktx2',
        ),
      ),
    ).toBe(true);
    const disk = readPublicPacks(roots.publicPacks);
    expect(disk.problems).toEqual([]);
    expect(disk.summaries[0]!.blobTiers).toEqual(['1k', '2k']);
    expect(verifyPackOnDisk(disk.packs[0]!, roots)).toEqual([]);
  });

  it('is idempotent, and a changed source gives a new folder and removes the old one', () => {
    seedCharacter();
    const s = spec();
    let { entries, built } = build(s);
    writePack(s, built, entries, roots);
    expect(isCurrent(s, built, roots)).toBe(true);
    const again = build(s);
    expect(again.built.hash).toBe(built.hash);
    expect(isCurrent(s, again.built, roots)).toBe(true);
    const first = built.hash;
    put('characters/man/tex/512/man_basecolor.ktx2', Buffer.alloc(77));
    ({ entries, built } = build(s));
    expect(built.hash).not.toBe(first);
    expect(isCurrent(s, built, roots)).toBe(false);
    writePack(s, built, entries, roots);
    expect(readdirSync(path.join(roots.publicPacks, 'common'))).toEqual([built.hash]);
    expect(readdirSync(path.join(roots.blobPacks, 'common'))).toEqual([built.hash]);
  });

  it('moving a tier between git and Blob changes the folder name', () => {
    seedCharacter();
    const a = build(spec({ blobTiers: ['1k', '2k'] })).built.hash;
    const b = build(spec({ blobTiers: ['2k'] })).built.hash;
    const c = build(spec({ blobTiers: [] })).built.hash;
    expect(new Set([a, b, c]).size).toBe(3);
  });

  it('stops when a texture is missing at a tier, so the 512 fallback and its twins always exist', () => {
    seedCharacter(['512', '1k']);
    expect(() => planPack(spec({ blobTiers: [] }), roots)).toThrow(/source missing.*tex\/2k/);
  });

  it('stops when a glb points outside the pack', () => {
    put('characters/man/man.glb', glb({ images: [{ uri: '../../../elsewhere/x.ktx2' }] }));
    expect(() => planPack(spec({ blobTiers: [] }), roots)).toThrow(/leaves the pack/);
  });

  it('refuses unsupported glTF extensions and wording in a file that is in the pack', () => {
    put(
      'characters/man/man.glb',
      glb({
        asset: { generator: 'The Anthropic exporter' },
        extensionsUsed: ['KHR_draco_mesh_compression'],
      }),
    );
    put('characters/man/tex/512/a.ktx2', Buffer.alloc(4));
    const s = spec({ blobTiers: [] });
    const { problems } = build(s);
    expect(problems.some((p) => p.includes('Anthropic'))).toBe(true);
    expect(problems.some((p) => p.includes('KHR_draco_mesh_compression'))).toBe(true);
    expect(problems.some((p) => p.includes('missing at tier'))).toBe(true);
  });

  it('fails the budget when a pack is over its ceiling (a mission pack holds 5 MB at Low)', () => {
    put('missions/big/data.json', JSON.stringify({ filler: 'x'.repeat(6_000_000) }));
    const s = spec({ id: 'm99-test', assets: ['missions/big'], blobTiers: [] });
    const { entries, built } = build(s);
    const { summary, largest } = describeBuilt(s, built);
    const budget = budgetFor({ roots, replace: [{ summary, largest }] });
    expect(budget.problems.join('\n')).toMatch(
      /m99-test: Low 6\.\d+ MB over the mission ceiling 5\.00 MB/,
    );
    expect(entries.length).toBe(1);
  });

  it('fails the campaign total, and an asset key held by two packs', () => {
    const fake = (
      id: string,
      kind: PackSummary['kind'],
      base: number,
      provides: string[],
    ): PackSummary => ({
      id,
      hash: 'a'.repeat(12),
      kind,
      requires: [],
      baseBytes: base,
      tierBytes: { '512': 0, '1k': 0, '2k': 0 },
      tiers: [],
      blobTiers: [],
      provides,
      fileCount: 1,
    });
    const over = budgetFor({
      roots,
      replace: [
        {
          summary: fake('common', 'common', 29_000_000, ['characters/a']),
          largest: { path: 'a', bytes: 1 },
        },
        {
          summary: fake('set-01-a', 'location', 9_000_000, ['characters/a']),
          largest: { path: 'b', bytes: 1 },
        },
      ],
    });
    expect(over.problems.join('\n')).toMatch(
      /asset key characters\/a is in packs common and set-01-a/,
    );
  });
});

function hashOf(text: string): string {
  return createHash('sha256').update(text).digest('hex');
}

// ---------- the packs that are really in public/packs ----------

const onDisk = readPublicPacks();
const wantsPacks = existsSync(DEFAULT_ROOTS.publicPacks) && onDisk.packs.length > 0;

describe.skipIf(!wantsPacks)('public/packs as built', () => {
  it('reads cleanly, every manifest is valid and every static file is the size it claims', () => {
    expect(onDisk.problems).toEqual([]);
    for (const p of onDisk.packs) expect(validateManifest(p.manifest)).toEqual([]);
  });

  it('stays inside the ADR 0010 ceilings and totals', () => {
    expect(budgetFor().problems).toEqual([]);
  });

  it('holds runtime types only: no raw art, previews or reports', () => {
    for (const p of onDisk.packs) {
      for (const f of p.manifest.files) {
        expect(f.path).toMatch(/\.(glb|ktx2|json)$/);
        expect(f.path).not.toMatch(/(^|\/)(preview|three)\//);
        expect(f.path).not.toMatch(/\.budget\.json$/);
      }
    }
  });

  it('keeps every Blob-bound tier out of public/ and gives every texture its 512 fallback', () => {
    for (const p of onDisk.packs) {
      const blob = new Set(p.manifest.blobTiers ?? []);
      expect(blob.has('512' as never)).toBe(false);
      const files = new Set(p.manifest.files.map((f) => f.path));
      for (const f of p.manifest.files) {
        const t = tierOfPath(f.path);
        if (!t) continue;
        expect(files.has(f.path.replace(`/tex/${t}/`, '/tex/512/'))).toBe(true);
        const onPublic = existsSync(path.join(p.dir, ...f.path.split('/')));
        expect(onPublic).toBe(!blob.has(t));
      }
    }
  });

  it('carries no AI wording in any manifest or glb header', () => {
    for (const p of onDisk.packs) {
      const entries = p.manifest.files
        .filter((f) => !blobTier(p.manifest.blobTiers ?? [], f.path))
        .filter((f) => /\.(json|glb)$/.test(f.path));
      for (const f of entries) {
        const data = readFileSync(path.join(p.dir, ...f.path.split('/')));
        const text = f.path.endsWith('.glb')
          ? data.subarray(20, 20 + data.readUInt32LE(12)).toString('utf8')
          : data.toString('utf8');
        expect(text, f.path).not.toMatch(/claude|anthropic|open\s?game|\bAI\b/i);
      }
    }
  });

  it('re-hashes to its folder name when the Blob staging folder is present', () => {
    for (const p of onDisk.packs) {
      const staged = path.join(DEFAULT_ROOTS.blobPacks, p.id, p.hash);
      if ((p.manifest.blobTiers ?? []).length > 0 && !existsSync(staged)) continue; // CI has no assets-src
      expect(verifyPackOnDisk(p)).toEqual([]);
    }
  });

  it('every pool manifest names only glbs the pack or the packs it requires hold', () => {
    for (const p of onDisk.packs) {
      // ART-26: the cast pack points into the starter it requires
      const own = p.manifest.files.map((f) => f.path);
      const files = new Set(own);
      for (const r of p.manifest.requires ?? [])
        for (const q of onDisk.packs.filter((x) => x.id === r))
          for (const f of q.manifest.files) files.add(f.path);
      for (const f of own) {
        if (!f.endsWith('.pool.json')) continue;
        const pool = JSON.parse(readFileSync(path.join(p.dir, f), 'utf8')) as Record<
          string,
          unknown
        >;
        const text = JSON.stringify(pool);
        for (const m of text.matchAll(/"([A-Za-z0-9_\-./]+\.glb)"/g))
          expect(files.has(m[1]!), m[1]).toBe(true);
      }
    }
  });
});

function blobTier(blob: readonly string[], p: string): boolean {
  const t = tierOfPath(p);
  return t !== null && blob.includes(t);
}

describe('the pack spec', () => {
  it('splits the pools between the starter and the cast pack, keeps 512 out of blobTiers and enables the slice sets', () => {
    const s = readSpec();
    // ART-26: the starter (common) holds the first mission's pools; the cast pack requires it and holds every other pool
    expect(s.packs.common!.pools).toEqual([
      'civilian-farmer',
      'militia-man',
      'civilian-artisan',
      'sailor',
      'naval-watch',
    ]);
    // ART-34: the cast is split: cast-m10 (the nine pools M10 shows beyond the starter) requires the starter; cast holds the rest and requires both
    expect(s.packs['cast-m10']!.requires).toEqual(['common']);
    expect(s.packs['cast-m10']!.pools).toHaveLength(9);
    expect(s.packs.cast!.requires).toEqual(['common', 'cast-m10']);
    const all = [...s.packs.common!.pools, ...s.packs['cast-m10']!.pools, ...s.packs.cast!.pools];
    expect(new Set(all).size).toBe(all.length);
    const specPools = readdirSync(
      new URL('../../assets-src/pipelines/specs/pools/', import.meta.url),
    )
      .filter((f) => f.endsWith('.json'))
      .map((f) => f.slice(0, -5));
    expect([...all].sort()).toEqual(specPools.sort());
    expect(s.packs.common!.blobTiers).not.toContain('512');
    expect(s.packs['set-05-lexington']!.enabled).toBe(true);
    expect(s.packs['set-04-boston']!.enabled).toBe(true);
    expect(s.packs['set-02-philadelphia']!.enabled).toBe(true);
  });
});
