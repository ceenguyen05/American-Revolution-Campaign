/**
 * Player control locks (ADR 0012 S-41). Systems that take control away from the player
 * (the mission host during cutscenes, cards, stage loads, role switches and choice cards;
 * later menus) set a named lock; the player, its weapon and interact read the combined
 * result. Locks from different sources nest: the combined lock is the OR of every source,
 * so clearing one never frees what another still holds. With no lock set, everything is
 * free, so scenes without a mission play normally.
 */

export interface ControlLock {
  /** Walking, running, jumping, crouch changes, mantles. */
  move: boolean;
  /** Firing, aiming, reloading and tending the weapon. */
  fire: boolean;
  /** The interact key. */
  interact: boolean;
  /** Mouse look (cards leave it free; a cutscene owns the camera). */
  look: boolean;
  /**
   * The cursor must stay free (a choice card wants clicks): clicks on the game do not
   * take pointer lock while this is on. The source that sets it releases the pointer
   * itself; once it is off, the next click locks the pointer again (browsers refuse a
   * lock without a user gesture).
   */
  pointer: boolean;
}

const FREE: Readonly<ControlLock> = {
  move: false,
  fire: false,
  interact: false,
  look: false,
  pointer: false,
};

export class ControlLocks {
  private readonly locks = new Map<string, ControlLock>();
  private combined: ControlLock = { ...FREE };

  /** Sets (or replaces) the lock owned by `source`; null removes it. */
  set(source: string, lock: Partial<ControlLock> | null): void {
    if (lock === null) this.locks.delete(source);
    else this.locks.set(source, { ...FREE, ...lock });
    const c: ControlLock = { ...FREE };
    for (const l of this.locks.values())
      for (const k of Object.keys(c) as Array<keyof ControlLock>) c[k] ||= l[k];
    this.combined = c;
  }

  get moveLocked(): boolean {
    return this.combined.move;
  }

  get fireLocked(): boolean {
    return this.combined.fire;
  }

  get interactLocked(): boolean {
    return this.combined.interact;
  }

  get lookLocked(): boolean {
    return this.combined.look;
  }

  /** Sources currently holding a lock (debug and state). */
  sources(): string[] {
    return [...this.locks.keys()];
  }

  /** Plain view for `state()`; `view().pointer` = the cursor must stay free. */
  view(): ControlLock & { sources: string[] } {
    return { ...this.combined, sources: this.sources() };
  }
}
