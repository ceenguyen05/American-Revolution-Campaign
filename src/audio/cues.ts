/**
 * Cutscene cue timing (ADR 0012 S-52, S-56, S-57). Each cue plays `at` seconds after its
 * cutscene starts, on the sim clock that also times the cutscene, so cue times are fixed and
 * never scale with the caption speed setting. A cutscene that ends early, or a mission that
 * goes away, cancels what is still pending.
 */
import type { CutsceneCue } from '../missions/schema';

interface Run {
  readonly cutscene: string;
  /** Seconds since the cutscene started. */
  elapsed: number;
  /** Waiting out the step that started it. */
  fresh: boolean;
  /** Cues not yet played, earliest first. */
  pending: CutsceneCue[];
}

export class CueScheduler {
  private runs: Run[] = [];

  /**
   * `fire` plays one cue (with the cutscene id and the seconds since it started). With
   * `skipFirstAdvance` the step that starts a cutscene does not count, which lines the cues up
   * with a hold that begins part-way through a fixed step (the mission host's stub).
   */
  constructor(
    private readonly fire: (cue: CutsceneCue, cutscene: string, elapsed: number) => void,
    private readonly options: { skipFirstAdvance?: boolean } = {},
  ) {}

  /** Starts timing a cutscene's cues. Cues at 0 play immediately. */
  start(
    cutscene: string,
    cues: readonly CutsceneCue[] | undefined,
    skipFirstAdvance = this.options.skipFirstAdvance ?? false,
  ): void {
    if (!cues || cues.length === 0) return;
    const run: Run = {
      cutscene,
      elapsed: 0,
      fresh: skipFirstAdvance,
      pending: [...cues].sort((a, b) => a.at - b.at),
    };
    this.runs.push(run);
    this.flush(run);
    this.prune();
  }

  /** Advances every running cutscene by `dt` sim seconds. */
  advance(dt: number): void {
    if (this.runs.length === 0 || !(dt > 0)) return;
    for (const run of [...this.runs]) {
      if (run.fresh) {
        run.fresh = false;
        continue;
      }
      run.elapsed += dt;
      this.flush(run);
    }
    this.prune();
  }

  private flush(run: Run): void {
    while (run.pending.length > 0 && run.pending[0]!.at <= run.elapsed + 1e-9) {
      this.fire(run.pending.shift()!, run.cutscene, run.elapsed);
    }
  }

  private prune(): void {
    this.runs = this.runs.filter((r) => r.pending.length > 0);
  }

  /** Drops the pending cues of one cutscene (it ended early). */
  cancel(cutscene: string): number {
    let dropped = 0;
    this.runs = this.runs.filter((r) => {
      if (r.cutscene !== cutscene) return true;
      dropped += r.pending.length;
      return false;
    });
    return dropped;
  }

  /** Drops everything (mission disposed). */
  cancelAll(): number {
    const dropped = this.pendingCount;
    this.runs = [];
    return dropped;
  }

  /** Cues waiting to play. */
  get pendingCount(): number {
    return this.runs.reduce((n, r) => n + r.pending.length, 0);
  }

  /** Pending cues as `cutscene:sound@at`, for probes. */
  pending(): string[] {
    return this.runs.flatMap((r) => r.pending.map((c) => `${r.cutscene}:${c.sound}@${c.at}`));
  }
}
