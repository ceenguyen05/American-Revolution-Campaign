/**
 * L-46: every row of CREDITS.md reaches the in-game Credits, and nothing that may not ship does.
 * The screen is generated from the file (`parse-credits.ts`), which also drops any row with
 * wording that is off limits; this test makes a dropped row loud, so a missing credit is a failing
 * test and not a silent gap.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { creditsTree } from '../../src/ui/front/front-model';
import { parseCredits } from '../../src/ui/front/parse-credits';
import { parseFrontMatter } from '../../src/ui/front/parse-front-matter';
import { cleanInline, isOffLimits } from '../../src/ui/front/text-utils';
import type { ViewNode } from '../../src/ui/history/history-tree';

const MD = readFileSync('CREDITS.md', 'utf8');
const credits = parseCredits(MD);
const fm = parseFrontMatter(readFileSync('docs/missions/front-matter.md', 'utf8'));
const tree = creditsTree(fm, credits, { licensesButton: true });

function flat(nodes: readonly ViewNode[], out: string[] = []): string[] {
  for (const n of nodes) {
    if (n.text) out.push(n.text);
    flat(n.children ?? [], out);
  }
  return out;
}
const screenText = flat(tree).join('\n');

/** The table rows under a `##` heading, as raw cell lists (header and separator left out). */
function rawRows(heading: RegExp): string[][] {
  const lines = MD.replace(/<!--[\s\S]*?-->/g, '').split(/\r?\n/);
  const start = lines.findIndex((l) => /^##\s/.test(l) && heading.test(l.replace(/^##\s+/, '')));
  if (start < 0) throw new Error(`CREDITS.md has no section ${heading}`);
  const rows: string[][] = [];
  for (const l of lines.slice(start + 1)) {
    if (/^##\s/.test(l)) break;
    if (!l.trim().startsWith('|')) continue;
    rows.push(
      l
        .trim()
        .replace(/^\||\|$/g, '')
        .split('|')
        .map((c) => c.trim()),
    );
  }
  return rows.slice(1).filter((r) => !r.every((c) => /^:?-{2,}:?$/.test(c)));
}

const SECTIONS: Array<[string, RegExp, { rows: string[][] }]> = [
  ['Libraries', /^Libraries$/i, credits.libraries],
  ['Assets', /^Assets$/i, credits.assets],
  ['Native history sources', /native/i, credits.native],
  ['Music', /^Music$/i, credits.music],
  ['Sound effects', /^Sound effects$/i, credits.soundEffects],
];

describe('CREDITS.md and the in-game Credits', () => {
  for (const [name, heading, parsed] of SECTIONS) {
    it(`${name}: every row of the file is a row of the screen`, () => {
      const raw = rawRows(heading).filter((r) => r.some((c) => c !== ''));
      const kept = new Set(parsed.rows.map((r) => r[0]));
      const dropped = raw.filter((r) => !kept.has(cleanInline(r[0] ?? ''))).map((r) => r[0]);
      expect(dropped).toEqual([]);
      expect(parsed.rows).toHaveLength(raw.length);
    });

    it(`${name}: the first cell of each row is printed on the screen`, () => {
      for (const row of parsed.rows) {
        const first = row[0] ?? '';
        // An address inside the cell is a link node of its own; the words before it are the text.
        const words = first.split(/https?:\/\//)[0]!.trim();
        expect(screenText, `${name}: ${first}`).toContain(words);
      }
    });
  }

  it('has a section on screen for each table, and the creator first', () => {
    const ids = tree.map((n) => n.attrs?.['id'] ?? n.attrs?.['data-testid'] ?? '');
    expect(ids[0]).toBe('credits-creator');
    for (const id of [
      'credits-music',
      'credits-assets',
      'credits-sound',
      'credits-native-sources',
      'credits-libraries',
    ]) {
      expect(ids, id).toContain(id);
    }
    expect(screenText).toContain(`Created by ${credits.creator}`);
  });

  it('prints no word that may not ship', () => {
    expect(isOffLimits(screenText)).toBe(false);
    expect(screenText).not.toMatch(/\b(claude|anthropic|opengame|openai|gpt|chatgpt|copilot)\b/i);
    expect(screenText).not.toMatch(/\b(AI|A\.I\.|generative|machine[- ]learning|LLM)\b/);
  });

  it('keeps no off-limits wording in the rows of the file itself', () => {
    for (const [name, heading] of SECTIONS) {
      for (const row of rawRows(heading)) {
        expect(isOffLimits(row.join(' ')), `${name}: ${row[0]}`).toBe(false);
      }
    }
  });
});
