import { describe, expect, it } from 'vitest';
import * as missions from '../../src/missions/data';
import type { MissionDef } from '../../src/missions/schema';
import { visibleText } from '../../src/missions/validate';
import { sampleMission } from './fixtures/sample-mission';

// Kept out of src/missions/validate.ts so these names never reach the shipped bundle.
const TOOL_NAMES = /\b(claude|anthropic|opengame)\b/i;
const AI_WORD = /\bAI\b/;

function toolNameHits(m: MissionDef): string[] {
  return visibleText(m)
    .filter(([text]) => TOOL_NAMES.test(text) || AI_WORD.test(text))
    .map(([, path]) => path);
}

const shipped = Object.values(missions).filter(
  (v): v is MissionDef => typeof v === 'object' && v !== null && 'historyNotes' in v,
);

describe('no tool or AI names in mission text', () => {
  it('finds them in a sample mission', () => {
    const m = sampleMission();
    m.outcomes[0]!.summary = 'Written by AI.';
    m.historyNotes.dramatized = ['Made with Claude.'];
    expect(toolNameHits(m).sort()).toEqual(['historyNotes.dramatized[0]', 'outcomes[0].summary']);
  });

  it('every shipped mission is clean', () => {
    expect(shipped.length).toBeGreaterThanOrEqual(3);
    for (const m of shipped) expect(toolNameHits(m), m.id).toEqual([]);
  });
});
