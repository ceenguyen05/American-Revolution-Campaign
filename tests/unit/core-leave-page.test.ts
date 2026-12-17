import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import { leavePage } from '../../src/core/leave-page';

const sources = (dir: string): string[] =>
  readdirSync(dir, { withFileTypes: true }).flatMap((e) =>
    e.isDirectory()
      ? sources(join(dir, e.name))
      : e.name.endsWith('.ts')
        ? [join(dir, e.name)]
        : [],
  );

describe('leaving a page (E-21)', () => {
  it('replaces the history entry, so the page behind is not kept for Back', () => {
    const replace = vi.fn();
    leavePage('/?mission=a1-the-walk', { replace });
    expect(replace).toHaveBeenCalledExactlyOnceWith('/?mission=a1-the-walk');
  });

  it('nothing in the game adds a history entry for another page of itself', () => {
    const adds = sources('src').filter((f) =>
      /location\s*\.\s*assign\s*\(|location(\s*\.\s*href)?\s*=[^=]/.test(readFileSync(f, 'utf8')),
    );
    expect(adds).toEqual([]);
  });
});
