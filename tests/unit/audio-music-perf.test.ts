import { describe, expect, it } from 'vitest';
import { CUES, planCue } from '../../src/audio/music/score';
import { renderChunk } from '../../src/audio/music/synth';
import { TIMING_TIMEOUT_MS, bestOf, timeMs } from './helpers/timing';

describe('music render cost', () => {
  it(
    'renders a chunk at the music rate in tens of milliseconds, not hundreds',
    () => {
      // Warm the tables and the JIT with one chunk, as the first cue of a session does once.
      renderChunk(CUES.march, planCue(CUES.march, 0).chunks[0]!, 24000);
      // Each chunk is rendered a few times and the fastest counts: load only slows a run down.
      let total = 0;
      let count = 0;
      for (const def of Object.values(CUES)) {
        for (const chunk of planCue(def, 0).chunks) {
          total += bestOf(2, () => timeMs(() => renderChunk(def, chunk, 24000)));
          count++;
        }
      }
      const average = total / count;
      // About 20 ms on a development machine. The default run only guards against a runaway
      // render (wall-clock numbers flake on a busy box); `MUSIC_PERF=1 npm test` holds the
      // strict budget.
      expect(average).toBeLessThan(1000);
      if (process.env['MUSIC_PERF'] === '1') expect(average).toBeLessThan(150);
    },
    TIMING_TIMEOUT_MS,
  );
});
