/**
 * Who notices the boat (E-14). Each watcher (a ship's deck, a watch boat, a sentry on a
 * wharf) hears the boat while it is inside the boat's audible radius for as long as the
 * sound takes to arrive (distance / speed of sound, naval-war.md §1 row 18), and sees it
 * inside the sight radius (weather, halved holding low). Rising edges are reported once;
 * a watcher that loses the boat can notice it again later.
 *
 * Pure: the boat system passes positions and radii; tests call `update` directly.
 */

export interface BoatWatcher {
  /** Actor, group or marker id, as the mission names it. */
  id: string;
  x: number;
  z: number;
  /** Multiplies the boat's sight radius for this watcher (a lantern, a ship's shadow). Default 1. */
  sight?: number;
  /** Multiplies the boat's audible radius for this watcher. Default 1. */
  hearing?: number;
}

export interface WatcherStatus {
  id: string;
  distance: number;
  heard: boolean;
  seen: boolean;
  /** Seconds the boat has been inside the audible radius (sound travel counts down from this). */
  inEarshot: number;
}

export interface Noticed {
  by: string;
  how: 'heard' | 'seen';
  distance: number;
}

export class BoatDetection {
  readonly status = new Map<string, WatcherStatus>();
  /** Every notice so far, in order (stats and debug). */
  heardCount = 0;
  seenCount = 0;

  /**
   * One step. Returns the notices that began this step (empty array reused when none).
   * Watchers no longer listed are forgotten.
   */
  update(
    boatX: number,
    boatZ: number,
    audible: number,
    sight: number,
    soundSpeed: number,
    watchers: Iterable<BoatWatcher>,
    dt: number,
  ): Noticed[] {
    const out: Noticed[] = [];
    const seenIds = new Set<string>();
    for (const w of watchers) {
      seenIds.add(w.id);
      let s = this.status.get(w.id);
      if (!s) {
        s = { id: w.id, distance: Infinity, heard: false, seen: false, inEarshot: 0 };
        this.status.set(w.id, s);
      }
      const d = Math.hypot(w.x - boatX, w.z - boatZ);
      s.distance = d;
      const r = audible * (w.hearing ?? 1);
      if (d <= r) {
        s.inEarshot += dt;
        const heard = s.inEarshot >= d / soundSpeed;
        if (heard && !s.heard) {
          out.push({ by: w.id, how: 'heard', distance: d });
          this.heardCount++;
        }
        s.heard = heard;
      } else {
        s.inEarshot = 0;
        s.heard = false;
      }
      const seen = d <= sight * (w.sight ?? 1);
      if (seen && !s.seen) {
        out.push({ by: w.id, how: 'seen', distance: d });
        this.seenCount++;
      }
      s.seen = seen;
    }
    for (const id of [...this.status.keys()]) if (!seenIds.has(id)) this.status.delete(id);
    return out;
  }

  reset(): void {
    this.status.clear();
    this.heardCount = 0;
    this.seenCount = 0;
  }
}
