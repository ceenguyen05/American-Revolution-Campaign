/**
 * UI-06: front-matter screens. Parsers run over the real docs/missions/front-matter.md and
 * CREDITS.md; the trees are checked as data (no DOM needed): ready-only filtering, key token swap,
 * live bindings in the controls table, credits order and hidden sections, licence texts, no
 * innerHTML, https-only links, the notice shown once, and the fixed-order loading facts.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ViewNode } from '../../src/ui/history/history-tree';
import {
  aboutTree,
  controlInput,
  creditsTree,
  DEFAULT_FEATURES,
  howToPlayTree,
  licensesTree,
  noticeDue,
  noticeTree,
  visiblePages,
} from '../../src/ui/front/front-model';
import type { CreditsData, FrontMatter } from '../../src/ui/front/front-types';
import {
  createFactCursor,
  createFactWalk,
  factAt,
  factOrder,
  FACT_CURSOR_KEY,
} from '../../src/ui/front/facts-model';
import {
  buildLicenseEntries,
  LICENSE_SOURCES,
  licenseFor,
  licensesPlainText,
} from '../../src/ui/front/licenses-model';
import { parseCredits } from '../../src/ui/front/parse-credits';
import { ACTION_IDS, parseFrontMatter } from '../../src/ui/front/parse-front-matter';
import {
  ACTIONS,
  DEFAULT_KEYBINDS,
  rebind,
  sanitizeKeybinds,
} from '../../src/gameplay/player/keybinds';
import {
  bindingText,
  cleanInline,
  isOffLimits,
  linkify,
  parseTextBlocks,
  safeHttps,
  swapKeyTokens,
  tokenResolver,
} from '../../src/ui/front/text-utils';
import { createSettingsController } from '../../src/ui/settings/settings-controller';
import { DEFAULT_SETTINGS, sanitizeSettings } from '../../src/ui/settings/settings-model';
import { MemorySettingsStore } from '../../src/ui/settings/settings-store';

const read = (rel: string): string =>
  readFileSync(new URL(`../../${rel}`, import.meta.url), 'utf8');
const FRONT_MD = read('docs/missions/front-matter.md');
const CREDITS_MD = read('CREDITS.md');
const fm: FrontMatter = parseFrontMatter(FRONT_MD);
const credits: CreditsData = parseCredits(CREDITS_MD);

function walk(nodes: readonly ViewNode[], out: ViewNode[] = []): ViewNode[] {
  for (const n of nodes) {
    out.push(n);
    walk(n.children ?? [], out);
  }
  return out;
}
const textOf = (nodes: readonly ViewNode[]): string =>
  walk(nodes)
    .map((n) => n.text ?? '')
    .join('\n');
const idsOf = (nodes: readonly ViewNode[]): string[] =>
  nodes.map((n) => n.attrs?.['id'] ?? '').filter(Boolean);

describe('front-matter parser', () => {
  it('reads the How to Play pages in the doc order, controls last', () => {
    expect(fm.howToPlay.map((p) => p.id)).toEqual([
      'htp-movement',
      'htp-horses',
      'htp-boat',
      'htp-musket-ready',
      'htp-musket-drill',
      'htp-musket-misfire',
      'htp-choices',
      'htp-objectives',
      'htp-grades',
      'htp-difficulty',
    ]);
    expect(fm.controls.rows.length).toBeGreaterThanOrEqual(15);
    expect(fm.controls.rows[0]).toMatchObject({ action: 'Move forward', actionId: 'forward' });
    const ids = fm.controls.rows.map((r) => r.actionId).filter(Boolean);
    for (const a of ACTION_IDS) expect(ids, a).toContain(a);
  });

  it('keeps the status and splits text into paragraphs and bullet lists', () => {
    const byId = new Map(fm.howToPlay.map((p) => [p.id, p]));
    expect(byId.get('htp-horses')?.status).toBe('pending');
    expect(byId.get('htp-boat')?.status).toBe('pending');
    expect(byId.get('htp-movement')?.status).toBe('ready');
    const drill = byId.get('htp-musket-drill')!;
    const list = drill.text.find((b) => b.kind === 'ul');
    expect(list && list.kind === 'ul' && list.items).toHaveLength(9);
    expect(drill.title).toBe('Loading');
  });

  it('reads About, the sources, the notice, the credits lines and 20 facts', () => {
    expect(fm.about.map((p) => p.id)).toEqual([
      'about-what',
      'about-approach',
      'about-invented',
      'about-respect',
      'about-nations',
      'about-build',
    ]);
    expect(fm.sources.items).toHaveLength(12);
    for (const s of fm.sources.items) {
      expect(s.title.length, s.title).toBeGreaterThan(10);
      expect(s.urls.length, s.title).toBeGreaterThan(0);
      expect(s.usedFor.length, s.title).toBeGreaterThan(3);
      for (const u of s.urls) expect(u.startsWith('https://')).toBe(true);
    }
    expect(fm.sources.items[0]!.urls).toHaveLength(2);
    expect(fm.notice.title).toBe('Before you play');
    expect(fm.notice.buttons).toEqual(['Continue', 'Open Settings']);
    expect(fm.notice.text).toHaveLength(3);
    expect(fm.credits.title).toBe('American Revolution: Campaign');
    expect(fm.credits.musicClosing).toContain('public domain');
    expect(fm.credits.history).toContain('listed under About');
    expect(fm.facts).toHaveLength(20);
    expect(fm.facts[0]!.id).toBe('fact-01');
    expect(fm.facts[19]!.id).toBe('fact-20');
  });

  it('never carries developer fields, comments or notes into the data', () => {
    const json = JSON.stringify(fm);
    for (const leak of [
      '<!--',
      'NOTE',
      'src:',
      'art:',
      'text-pending',
      'text-final-draft',
      'Dev note',
    ]) {
      expect(json, leak).not.toContain(leak);
    }
    // A fact's Source and Check columns stay out: only its text is kept.
    expect(fm.facts.every((f) => !f.text.includes('opened'))).toBe(true);
  });

  it('has no wording that may not ship', () => {
    const json = JSON.stringify(fm);
    expect(isOffLimits(json)).toBe(false);
    for (const word of ['claude', 'anthropic', 'opengame'])
      expect(json.toLowerCase()).not.toContain(word);
  });
});

describe('ready-only pages', () => {
  it('drops pending pages and pages that wait on a missing feature', () => {
    const ids = visiblePages(fm.howToPlay).map((p) => p.id);
    expect(ids).not.toContain('htp-horses');
    expect(ids).not.toContain('htp-boat');
    expect(ids).not.toContain('htp-difficulty');
    expect(ids).toContain('htp-musket-drill');
    expect(
      visiblePages(fm.howToPlay, { ...DEFAULT_FEATURES, difficultySetting: true }).map((p) => p.id),
    ).toContain('htp-difficulty');
  });

  it('the How to Play tree shows ready pages only and none of the pending text', () => {
    const tree = howToPlayTree(fm);
    expect(idsOf(tree)).toEqual([
      'htp-movement',
      'htp-musket-ready',
      'htp-musket-drill',
      'htp-musket-misfire',
      'htp-choices',
      'htp-objectives',
      'htp-grades',
      'htp-controls',
    ]);
    const text = textOf(tree);
    expect(text).not.toContain('being finished');
    expect(text).not.toContain('Walk up to a horse');
    expect(text).not.toContain('Part of The Midnight Ride is a boat crossing');
    // The pause menu exists now, so the objectives page keeps its pause-menu paragraph.
    expect(text).toContain('Open the pause menu with Esc');
  });

  it('a ready page with a status other than ready is dropped by status alone', () => {
    const pages = [
      { id: 'a', title: 'A', status: 'ready', text: [] },
      { id: 'b', title: 'B', status: 'pending', text: [] },
      { id: 'c', title: 'C', status: 'draft', text: [] },
    ];
    expect(visiblePages(pages).map((p) => p.id)).toEqual(['a']);
  });
});

describe('key tokens and live bindings', () => {
  const binds = {
    forward: ['KeyW', 'ArrowUp'],
    reload: ['KeyT'],
    fire: ['Mouse0'],
    aim: [],
    run: ['ShiftLeft', 'ShiftRight'],
  };

  it('swaps {key:action} for the live binding, joined with "or"', () => {
    const resolve = tokenResolver(binds);
    expect(swapKeyTokens('Press {key:reload} to load.', resolve)).toBe('Press T to load.');
    expect(swapKeyTokens('Move: {key:forward}.', resolve)).toBe('Move: W or Up arrow.');
    expect(swapKeyTokens('{key:fire} fires, {key:run} runs', resolve)).toBe(
      'Left mouse button fires, Left Shift or Right Shift runs',
    );
  });

  it('says "unbound" for an empty binding and keeps an unknown token visible', () => {
    const resolve = tokenResolver(binds);
    expect(swapKeyTokens('Aim with {key:aim}', resolve)).toBe('Aim with unbound');
    expect(swapKeyTokens('Do {key:levitate}', resolve)).toBe('Do levitate');
    expect(swapKeyTokens('Do {key:levitate}', tokenResolver(null))).toBe('Do levitate');
    expect(bindingText(undefined)).toBeNull();
  });

  it('swaps tokens inside page text, bullets included', () => {
    const doc: FrontMatter = {
      ...fm,
      howToPlay: [
        {
          id: 'htp-x',
          title: 'X',
          status: 'ready',
          text: [
            { kind: 'p', text: 'Press {key:reload} to load.' },
            { kind: 'ul', items: ['{key:fire} to fire'] },
          ],
        },
      ],
      controls: { rows: [], footer: [] },
    };
    const text = textOf(howToPlayTree(doc, { bindings: { reload: ['KeyT'], fire: ['Mouse0'] } }));
    expect(text).toContain('Press T to load.');
    expect(text).toContain('Left mouse button to fire');
    expect(text).not.toContain('{key:');
  });

  it('the controls table shows the live binding and keeps "(hold)"', () => {
    const run = fm.controls.rows.find((r) => r.actionId === 'run')!;
    expect(run.input).toContain('(hold)');
    expect(controlInput(run, { run: ['ControlLeft'] })).toBe('Left Ctrl (hold)');
    // No table, or an action it does not hold: the written default stands.
    expect(controlInput(run, null)).toBe(run.input);
    expect(controlInput(run, { jump: ['Space'] })).toBe(run.input);
    const free = fm.controls.rows.find((r) => r.actionId === null)!;
    expect(controlInput(free, { run: ['KeyQ'] })).toBe(free.input);
  });

  it('with the default bindings the live table reads like the written one', () => {
    const defaults = {
      forward: ['KeyW', 'ArrowUp'],
      back: ['KeyS', 'ArrowDown'],
      left: ['KeyA', 'ArrowLeft'],
      right: ['KeyD', 'ArrowRight'],
      run: ['ShiftLeft', 'ShiftRight'],
      jump: ['Space'],
      crouch: ['KeyC'],
      interact: ['KeyE'],
      fire: ['Mouse0'],
      aim: ['Mouse2'],
      reload: ['KeyR'],
      tend: ['KeyV'],
      melee: ['KeyF'],
    };
    for (const r of fm.controls.rows) {
      if (r.actionId) expect(controlInput(r, defaults), r.action).toBe(r.input);
    }
  });

  it('UI-08: the butt stroke is a rebindable action with its own controls row (F)', () => {
    // Drift guard: the UI list of action ids is the engine list, so a new action cannot go unshown.
    expect([...ACTION_IDS]).toEqual([...ACTIONS]);
    expect(DEFAULT_KEYBINDS.melee).toEqual(['KeyF']);
    // F is free: no other default action holds it.
    for (const a of ACTIONS) {
      if (a !== 'melee') expect(DEFAULT_KEYBINDS[a], a).not.toContain('KeyF');
    }
    const row = fm.controls.rows.find((r) => r.actionId === 'melee')!;
    expect(row.action).toBe(
      'Butt stroke. Swing the musket butt at close range. Works with an empty musket.',
    );
    expect(controlInput(row, DEFAULT_KEYBINDS)).toBe('F');
    // The live table follows a remap, and a key taken from another action leaves that action
    // unbound (the conflict check in `rebind`), which the table reads as "Not bound".
    const moved = rebind(DEFAULT_KEYBINDS, 'melee', 'KeyG');
    expect(controlInput(row, moved)).toBe('G');
    const taken = rebind(DEFAULT_KEYBINDS, 'melee', 'KeyR');
    const reload = fm.controls.rows.find((r) => r.actionId === 'reload')!;
    expect(controlInput(row, taken)).toBe('R');
    expect(controlInput(reload, taken)).toBe('Not bound');
    expect(sanitizeKeybinds(JSON.parse(JSON.stringify(moved))).melee).toEqual(['KeyG']);
  });

  it('the controls footer points at the Settings Controls tab, which exists by default', () => {
    const shown = textOf(howToPlayTree(fm));
    expect(shown).toContain('Controls can be changed in Settings, under Controls.');
    expect(shown).toContain('Gamepad support is not in this version');
    // A build without the tab can still switch the sentence off.
    const without = textOf(howToPlayTree(fm, { features: { controlsRebinding: false } }));
    expect(without).not.toContain('under Controls');
    expect(without).toContain('Gamepad support is not in this version');
  });
});

describe('text helpers', () => {
  it('parseTextBlocks splits paragraphs and bullets', () => {
    expect(parseTextBlocks('One\ncontinued\n\n- a\n- b\n\nTwo')).toEqual([
      { kind: 'p', text: 'One continued' },
      { kind: 'ul', items: ['a', 'b'] },
      { kind: 'p', text: 'Two' },
    ]);
  });

  it('safeHttps accepts https only', () => {
    expect(safeHttps('https://www.nps.gov/mima/x.htm')).toBe('https://www.nps.gov/mima/x.htm');
    for (const bad of [
      'http://a.org',
      'javascript:alert(1)',
      'data:text/html,x',
      '//a.org',
      'https://',
      'https://a b',
    ]) {
      expect(safeHttps(bad), bad).toBeNull();
    }
  });

  it('linkify links https addresses and leaves everything else as text', () => {
    const parts = linkify('See (https://archive.org/details/x), or http://old.example/y.');
    expect(parts.filter((p) => p.href).map((p) => p.href)).toEqual([
      'https://archive.org/details/x',
    ]);
    expect(parts.map((p) => p.text).join('')).toBe(
      'See (https://archive.org/details/x), or http://old.example/y.',
    );
  });

  it('cleanInline removes the markdown of a CREDITS.md cell', () => {
    expect(cleanInline('`@dimforge/x` and *A Selection of Airs*')).toBe(
      '@dimforge/x and A Selection of Airs',
    );
  });

  it('isOffLimits catches the words that may not ship', () => {
    for (const bad of ['Made with Claude', 'by Anthropic', 'OpenGame preview', 'AI art']) {
      expect(isOffLimits(bad), bad).toBe(true);
    }
    expect(isOffLimits('Mohawk, Oneida, Wampanoag and Said the sailor')).toBe(false);
  });
});

describe('credits', () => {
  it('parses CREDITS.md: Casey Nguyen first, libraries, music, the animation asset rows, Native rows', () => {
    expect(credits.creator).toBe('Casey Nguyen');
    expect(credits.libraries.headers).toEqual(['Name', 'Use', 'License', 'Source']);
    expect(credits.libraries.rows.map((r) => r[0]!.split(' ')[0])).toEqual([
      'three.js',
      'Rapier',
      'bitECS',
      'lil-gui',
      'Vite',
      'Basis',
      'meshoptimizer',
      'ktx-parse',
      'zstddec',
    ]);
    expect(credits.libraries.rows.map((r) => r[2])).toEqual([
      'MIT',
      'Apache-2.0',
      'MPL-2.0',
      'MIT',
      'MIT',
      'Apache-2.0',
      'MIT',
      'MIT',
      'MIT',
    ]);
    expect(credits.music.rows).toHaveLength(2);
    expect(credits.music.rows[0]![0]).toBe('Yankee Doodle');
    // ART-04b: the two animation sources (Quaternius UAL1, CMU mocap); ART-06: MakeHuman and Poly Haven; ART-11: environment textures; ART-09: first-person arms, clips and guns; ART-13: HMS Somerset (own work).
    expect(credits.assets.rows.length).toBeGreaterThanOrEqual(7);
    expect(credits.native.rows.length).toBeGreaterThanOrEqual(90);
    // Section intros are kept as plain paragraphs; only Native history sources has one.
    expect(credits.native.intro).toHaveLength(1);
    expect(credits.native.intro![0]).toContain('No nation has reviewed or approved the game.');
    expect(credits.libraries.intro).toBeUndefined();
    expect(credits.music.intro).toBeUndefined();
    // The light markdown is gone from the cells.
    expect(JSON.stringify(credits)).not.toMatch(/[`*]/);
  });

  it('prints the sections in the front-matter order and hides the empty ones', () => {
    const tree = creditsTree(fm, credits, { licensesButton: true });
    expect(tree[0]!.attrs?.['data-testid']).toBe('credits-creator');
    expect(textOf([tree[0]!])).toContain('American Revolution: Campaign');
    expect(textOf([tree[0]!])).toContain('Created by Casey Nguyen');
    expect(idsOf(tree)).toEqual([
      'credits-music',
      'credits-assets',
      'credits-sound',
      'credits-native-sources',
      'credits-libraries',
      'credits-history',
    ]);
    const text = textOf(tree);
    expect(text).toContain('Both tunes are traditional and in the public domain');
    expect(text).toContain('Build tool');
    expect(text).not.toContain('not shipped');
    // The Native section opens with its intro, before the table.
    const native = tree.find((n) => n.attrs?.['id'] === 'credits-native-sources')!;
    expect(textOf([native])).toContain('built from published sources only');
    expect(textOf([native])).toContain('No nation has reviewed or approved the game.');
    expect(textOf([native]).indexOf('No nation')).toBeLessThan(
      textOf([native]).indexOf('Wampanoag'),
    );
    expect(textOf(tree)).not.toMatch(/[`*]/);
    expect(walk(tree).some((n) => n.attrs?.['data-action'] === 'licenses')).toBe(true);
  });

  it('shows Art and sound and Native sources once they have rows, in order, and nothing else new', () => {
    const more: CreditsData = {
      ...credits,
      assets: {
        headers: ['Asset', 'Author', 'License', 'Source', 'Used in'],
        rows: [['Bell', 'Someone', 'CC0', 'https://example.org/bell', 'M10']],
      },
      native: {
        headers: ['Mission', 'Nations', 'Source'],
        rows: [
          ['The Example', 'Oneida', 'Oneida Indian Nation, https://www.oneidaindiannation.com/'],
        ],
      },
    };
    const tree = creditsTree(fm, more);
    expect(idsOf(tree)).toEqual([
      'credits-music',
      'credits-assets',
      'credits-sound',
      'credits-native-sources',
      'credits-libraries',
      'credits-history',
    ]);
    const native = tree.find((n) => n.attrs?.['id'] === 'credits-native-sources')!;
    expect(textOf([native])).toContain('Sources for Native history');
    const lower = textOf(tree).toLowerCase();
    for (const claim of ['reviewed by', 'endorsed by', 'in consultation with']) {
      expect(lower).not.toContain(claim);
    }
  });

  it('keeps an intro paragraph out of the screen when its table is empty, and drops off-limits intros', () => {
    const md = [
      '# Credits',
      '## Creator',
      'Casey Nguyen',
      '## Native history sources',
      'Intro with **no** table rows.',
      '| A | B |',
      '|---|---|',
      '## Assets',
      'Made with an AI tool.',
      '',
      'Plain *note*.',
      '| Asset | Author |',
      '|---|---|',
      '| Bell | Someone |',
    ].join('\n');
    const parsed = parseCredits(md);
    expect(parsed.native.rows).toHaveLength(0);
    expect(parsed.native.intro).toEqual(['Intro with no table rows.']);
    expect(parsed.assets.intro).toEqual(['Plain note.']);
    const tree = creditsTree(fm, parsed);
    expect(idsOf(tree)).not.toContain('credits-native-sources');
    expect(textOf(tree)).not.toContain('Intro with');
    expect(textOf(tree)).toContain('Plain note.');
  });

  it('drops a CREDITS.md row that names a tool that does not ship', () => {
    const md = `${CREDITS_MD}\n| OpenGame | Preview tooling | MIT | https://example.org |\n| Some AI tool | x | MIT | y |\n`;
    // The extra rows land in the last table of the file (Music), which has a different shape.
    const parsed = parseCredits(md);
    expect(isOffLimits(JSON.stringify(parsed))).toBe(false);
    expect(parsed.music.rows).toHaveLength(2);
  });

  it('the real credits tree holds nothing that may not ship', () => {
    const text = textOf(creditsTree(fm, credits, { licensesButton: true }));
    expect(isOffLimits(text)).toBe(false);
  });
});

describe('licence texts', () => {
  const readNodeModules = (p: string): string =>
    readFileSync(join(process.cwd(), 'node_modules', p), 'utf8');
  const entries = buildLicenseEntries(readNodeModules);

  it('carries the full MIT, Apache-2.0 and MPL-2.0 texts', () => {
    const bySpdx = (spdx: string) => entries.filter((e) => e.spdx === spdx);
    expect(bySpdx('MIT').length).toBeGreaterThanOrEqual(3);
    for (const e of bySpdx('MIT')) expect(e.text, e.id).toContain('Permission is hereby granted');
    expect(bySpdx('Apache-2.0')[0]!.text).toContain('Apache License');
    expect(bySpdx('Apache-2.0')[0]!.text).toContain('Version 2.0, January 2004');
    expect(bySpdx('MPL-2.0')[0]!.text).toContain('Mozilla Public License Version 2.0');
    expect(bySpdx('MPL-2.0')[0]!.text.length).toBeGreaterThan(10_000);
  });

  it('keeps lil-gui under its own copyright line and Vite to its own licence only', () => {
    const lil = entries.find((e) => e.id === 'lil-gui')!;
    expect(lil.text).toContain('George Michael Brower');
    expect(lil.text).not.toContain('three.js authors');
    const vite = entries.find((e) => e.id === 'vite')!;
    expect(vite.text).toContain('VoidZero');
    expect(vite.text.length).toBeLessThan(3000);
    expect(vite.text).not.toContain('Licenses of bundled dependencies');
  });

  it('carries the decoders that ship in the build, each under its own notice', () => {
    const basis = entries.find((e) => e.id === 'basis')!;
    expect(basis.text).toContain('Copyright Binomial LLC');
    expect(basis.text).not.toContain('Dimforge');
    expect(entries.find((e) => e.id === 'meshopt')!.text).toContain('Arseny Kapoulkine');
    expect(entries.find((e) => e.id === 'ktx-parse')!.text).toContain('Don McCurdy');
    expect(entries.find((e) => e.id === 'zstddec')!.text).not.toContain('three.js authors');
  });

  it('has an entry, with the same licence, for every row of the Libraries table', () => {
    for (const row of credits.libraries.rows) {
      const entry = licenseFor(entries, row[0]!);
      expect(entry, row[0]).toBeDefined();
      expect(entry!.spdx, row[0]).toBe(row[2]);
    }
    expect(entries).toHaveLength(LICENSE_SOURCES.length);
  });

  it('prints a licence tree and a plain-text file, with nothing that may not ship', () => {
    const tree = licensesTree(entries);
    expect(walk(tree).filter((n) => n.tag === 'details')).toHaveLength(entries.length);
    expect(isOffLimits(textOf(tree))).toBe(false);
    const txt = licensesPlainText(entries);
    expect(txt).toContain('three.js (MIT)');
    expect(txt).toContain('bitECS (MPL-2.0)');
    expect(isOffLimits(txt)).toBe(false);
  });

  it('refuses a missing or empty licence file', () => {
    expect(() => buildLicenseEntries(() => '')).toThrow(/too short/);
    expect(() =>
      buildLicenseEntries(() => {
        throw new Error('ENOENT');
      }),
    ).toThrow('ENOENT');
  });
});

describe('text only, links https only', () => {
  const hostile: FrontMatter = {
    ...fm,
    howToPlay: [
      {
        id: 'htp-evil',
        title: '<img src=x onerror=alert(1)>',
        status: 'ready',
        text: [{ kind: 'p', text: '<script>alert(1)</script> and {key:fire}' }],
      },
    ],
    about: [],
    sources: {
      title: 'Sources',
      intro: '',
      items: [{ title: 'Bad <b>link</b>', urls: ['https://ok.example/a'], usedFor: 'x' }],
    },
  };

  it('keeps markup as text: the trees never create an element from a doc string', () => {
    const tree = [...howToPlayTree(hostile), ...aboutTree(hostile)];
    const tags = new Set(walk(tree).map((n) => n.tag));
    for (const bad of ['img', 'script', 'b', 'iframe', 'style'])
      expect(tags.has(bad), bad).toBe(false);
    expect(textOf(tree)).toContain('<script>alert(1)</script>');
  });

  it('every link in every screen is https with rel noopener noreferrer', () => {
    const screens = [
      howToPlayTree(fm),
      aboutTree(fm, { noticeButton: true }),
      noticeTree(fm),
      creditsTree(fm, credits, { licensesButton: true }),
    ];
    let links = 0;
    for (const s of screens) {
      for (const n of walk(s).filter((x) => x.tag === 'a')) {
        links++;
        expect(n.attrs?.['href']?.startsWith('https://'), n.attrs?.['href']).toBe(true);
        expect(n.attrs?.['rel']).toBe('noopener noreferrer');
        expect(n.attrs?.['target']).toBe('_blank');
      }
    }
    // The 12 key sources plus the editions in the music details.
    expect(links).toBeGreaterThan(15);
    // Attributes that carry data are only these (no event handlers, no style, no src).
    const allowed = new Set([
      'id',
      'data-testid',
      'data-action',
      'href',
      'target',
      'rel',
      'type',
      'scope',
      'aria-label',
    ]);
    for (const s of screens) {
      for (const n of walk(s))
        for (const k of Object.keys(n.attrs ?? {})) expect(allowed.has(k), k).toBe(true);
    }
  });

  it('the front sources never use innerHTML and friends', () => {
    const dir = new URL('../../src/ui/front/', import.meta.url);
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.ts'))) {
      const src = readFileSync(new URL(file, dir), 'utf8');
      const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
      expect(code, file).not.toMatch(/innerHTML|outerHTML|insertAdjacentHTML|document\.write/);
    }
  });
});

describe('first-launch notice', () => {
  it('is due until it has been seen, and `?notice=0` switches it off', () => {
    expect(noticeDue(false, null)).toBe(true);
    expect(noticeDue(false, '1')).toBe(true);
    expect(noticeDue(true, null)).toBe(false);
    expect(noticeDue(false, '0')).toBe(false);
  });

  it('is remembered in the settings store, and survives a reload of the store', () => {
    expect(DEFAULT_SETTINGS.contentNoticeSeen).toBe(false);
    const store = new MemorySettingsStore();
    const settings = createSettingsController(store);
    expect(noticeDue(settings.get().contentNoticeSeen, null)).toBe(true);
    settings.set({ contentNoticeSeen: true });
    expect(store.load().contentNoticeSeen).toBe(true);
    const again = createSettingsController(store);
    expect(noticeDue(again.get().contentNoticeSeen, null)).toBe(false);
    // Garbage in storage means "not seen", never an exception.
    expect(sanitizeSettings({ contentNoticeSeen: 'yes' }).contentNoticeSeen).toBe(false);
  });

  it('the text is the doc text, in three paragraphs', () => {
    const text = textOf(noticeTree(fm));
    expect(text).toContain('This game shows war realistically');
    expect(text).toContain('Blood and Gore is on by default');
    expect(text).toContain('It does not change the history');
  });
});

describe('loading facts', () => {
  it('has 20 facts in a fixed order that holds every fact once', () => {
    const a = factOrder(fm.facts);
    const b = factOrder(fm.facts);
    expect(a.map((f) => f.id)).toEqual(b.map((f) => f.id));
    expect([...a.map((f) => f.id)].sort()).toEqual(fm.facts.map((f) => f.id).sort());
    // It is a real shuffle, not the doc order.
    expect(a.map((f) => f.id)).not.toEqual(fm.facts.map((f) => f.id));
    // Never touches its input.
    expect(fm.facts[0]!.id).toBe('fact-01');
  });

  it('shows every fact once before any repeats, and starts at the same fact on a fresh profile', () => {
    const data = new Map<string, string>();
    const storage = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
    };
    const walkA = createFactWalk(fm.facts, createFactCursor(storage));
    const seen = [walkA.current()!.id];
    for (let i = 1; i < fm.facts.length; i++) seen.push(walkA.advance()!.id);
    expect(new Set(seen).size).toBe(fm.facts.length);
    expect(walkA.advance()!.id).toBe(seen[0]);

    const fresh = createFactWalk(
      fm.facts,
      createFactCursor({ getItem: () => null, setItem: () => undefined }),
    );
    expect(fresh.current()!.id).toBe(factOrder(fm.facts)[0]!.id);
  });

  it('the next loading screen starts with the fact after the last one shown', () => {
    const data = new Map<string, string>();
    const storage = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
    };
    const order = factOrder(fm.facts);
    const first = createFactWalk(fm.facts, createFactCursor(storage));
    expect(first.current()!.id).toBe(order[0]!.id);
    expect(data.get(FACT_CURSOR_KEY)).toBe('1');
    first.advance();
    first.advance();
    const second = createFactWalk(fm.facts, createFactCursor(storage));
    expect(second.current()!.id).toBe(order[3]!.id);
  });

  it('survives storage that throws, and an empty list', () => {
    const broken = {
      getItem: () => {
        throw new Error('blocked');
      },
      setItem: () => {
        throw new Error('blocked');
      },
    };
    const walkB = createFactWalk(fm.facts, createFactCursor(broken));
    expect(walkB.current()).not.toBeNull();
    expect(walkB.advance()).not.toBeNull();
    expect(createFactWalk([], createFactCursor(broken)).current()).toBeNull();
    expect(factAt([], 3)).toBeNull();
    expect(factAt(fm.facts, -1)!.id).toBe('fact-20');
  });

  it('no fact uses Math.random: the source files hold no random call', () => {
    for (const file of ['facts-model.ts', 'loading.ts']) {
      const code = read(`src/ui/front/${file}`)
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/\/\/.*$/gm, '');
      expect(code, file).not.toContain('Math.random');
    }
  });
});
