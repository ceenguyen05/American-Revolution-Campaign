import { describe, expect, it } from 'vitest';
import { splitCaption } from '../../src/missions/data/split-captions';
import type { CaptionLine } from '../../src/missions/schema';

const line = (text: string): CaptionLine => ({
  speaker: 'narrator',
  text,
  tone: 'neutral',
  attested: { title: 'A page', url: 'https://example.org/a' },
});
const rejoin = (parts: CaptionLine[]): string => parts.map((p) => p.text).join(' ');

describe('splitCaption', () => {
  it('leaves a line under the limit alone', () => {
    const l = line('A short line.');
    expect(splitCaption(l)).toEqual([l]);
  });

  it('breaks at sentence ends first and keeps every field on each part', () => {
    const text =
      'The column halts at the second ford while the bank is cut for the guns and wagons that follow the troops across the river. The men rest on their arms and wait for the word to go forward at last, as the officers ride the line.';
    const parts = splitCaption(line(text));
    expect(parts).toHaveLength(2);
    for (const p of parts) {
      expect(p.speaker).toBe('narrator');
      expect(p.tone).toBe('neutral');
      expect(p.attested?.url).toBe('https://example.org/a');
    }
    expect(rejoin(parts)).toBe(text);
  });

  it('breaks a long single sentence at a semicolon', () => {
    const text =
      'The sentences follow the Penn side minutes of the council as Francis Jennings prints them in his book; no Lenape account of the mood of the council survives in any source used here at all.';
    const parts = splitCaption(line(text));
    expect(parts).toHaveLength(2);
    expect(parts[0]!.text.endsWith(';')).toBe(true);
    expect(rejoin(parts)).toBe(text);
  });

  it('breaks at a comma only before a clause opener, never inside a quotation, number or date', () => {
    const text =
      'On 19 October at about two in the afternoon the army marched out of the town to the field, and Washington wrote that "the same Honors, as were granted to the garrison at Charles Town, would be granted".';
    const parts = splitCaption(line(text));
    expect(rejoin(parts)).toBe(text);
    for (const p of parts) {
      const quotes = (p.text.match(/"/g) ?? []).length;
      expect(quotes % 2, p.text).toBe(0);
    }
    const dated = line(
      'On 25 November 1783 the last British troops left New York after seven long years of occupation, 1,200 ships and boats later, with the harbour full of sail and the quays crowded with people leaving town.',
    );
    for (const p of splitCaption(dated)) expect(p.text).not.toMatch(/^\d/);
  });

  it('does not cut a pair of quotation marks, even when a sentence ends inside it', () => {
    const text =
      'The Park Service writes that a provision of the treaty "secured the Oneida and Tuscarora their traditional lands," but "the new government never enforced this part of the treaty." New York left the Oneida a small reservation near the modern city of Sherrill.';
    const parts = splitCaption(line(text));
    expect(parts.length).toBeGreaterThan(1);
    for (const p of parts) expect((p.text.match(/"/g) ?? []).length % 2, p.text).toBe(0);
    expect(rejoin(parts)).toBe(text);
  });

  it('cuts a very long list of names at a comma near its middle', () => {
    const text =
      'Today the Haudenosaunee include the Oneida Indian Nation, the Oneida Nation of Wisconsin, the Seneca Nation, the Cayuga Nation, the Onondaga Nation, the Saint Regis Mohawk Tribe, the Mohawk Council of Kahnawake, the Six Nations of the Grand River and the Tuscarora Nation.';
    const parts = splitCaption(line(text), 210);
    expect(parts).toHaveLength(2);
    for (const p of parts) expect(p.text.length).toBeLessThan(170);
    expect(rejoin(parts)).toBe(text);
  });

  it('keeps a line whole when no safe break exists', () => {
    const text =
      'Colonel Smith, a captain of the old line, a man of sixty, a friend of the family, a neighbour, a guest, and a rider of the road to the north country and back again in the spring of the year.';
    expect(splitCaption(line(text), 150)).toHaveLength(1);
  });
});
