/**
 * Seeded random numbers (sfc32). Every stream is identified by a key; a fork's key is
 * `<parent key>/<name>`, so a fork's numbers depend only on the root seed and its name,
 * never on how many numbers the parent or other forks have drawn. Adding a system with
 * its own fork therefore never shifts another system's sequence.
 *
 * Gameplay, physics, missions and animation draw only from these streams.
 */

export interface RngSnapshot {
  readonly key: string;
  readonly s: readonly [number, number, number, number];
  readonly forks: Readonly<Record<string, RngSnapshot>>;
}

/** FNV-1a over UTF-16 code units. */
function hash32(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Expands a 32-bit seed into four well-mixed words (splitmix32). */
function expandSeed(seed: number): [number, number, number, number] {
  let state = seed | 0;
  const out: number[] = [];
  for (let i = 0; i < 4; i++) {
    state = (state + 0x9e3779b9) | 0;
    let z = state;
    z = Math.imul(z ^ (z >>> 16), 0x85ebca6b);
    z = Math.imul(z ^ (z >>> 13), 0xc2b2ae35);
    z ^= z >>> 16;
    out.push(z >>> 0);
  }
  return [out[0] ?? 0, out[1] ?? 0, out[2] ?? 0, out[3] ?? 0];
}

export class Rng {
  readonly key: string;
  private a: number;
  private b: number;
  private c: number;
  private d: number;
  private readonly forks = new Map<string, Rng>();

  constructor(key: string) {
    this.key = key;
    [this.a, this.b, this.c, this.d] = expandSeed(hash32(key));
    // Discard the first outputs, as recommended for sfc32.
    for (let i = 0; i < 12; i++) this.nextUint32();
  }

  nextUint32(): number {
    const t = (((this.a + this.b) | 0) + this.d) | 0;
    this.d = (this.d + 1) | 0;
    this.a = this.b ^ (this.b >>> 9);
    this.b = (this.c + (this.c << 3)) | 0;
    this.c = (this.c << 21) | (this.c >>> 11);
    this.c = (this.c + t) | 0;
    return t >>> 0;
  }

  /** Uniform in [0, 1). */
  next(): number {
    return this.nextUint32() / 4294967296;
  }

  /** Uniform in [min, max). */
  range(min: number, max: number): number {
    return min + (max - min) * this.next();
  }

  /** Uniform integer in [min, max], both inclusive. */
  int(min: number, max: number): number {
    const lo = Math.ceil(Math.min(min, max));
    const hi = Math.floor(Math.max(min, max));
    return lo + Math.floor(this.next() * (hi - lo + 1));
  }

  /** True with probability p. */
  chance(p: number): boolean {
    return this.next() < p;
  }

  pick<T>(items: readonly T[]): T {
    if (items.length === 0) throw new RangeError('pick() needs a non-empty list');
    return items[Math.floor(this.next() * items.length)] as T;
  }

  /** Normally distributed (Box-Muller). */
  normal(mean = 0, sd = 1): number {
    const u = 1 - this.next(); // (0, 1], keeps log() finite
    const v = this.next();
    return mean + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
  }

  /** The named child stream. The same name always returns the same live stream. */
  fork(name: string): Rng {
    let child = this.forks.get(name);
    if (!child) {
      child = new Rng(`${this.key}/${name}`);
      this.forks.set(name, child);
    }
    return child;
  }

  /** Full state including forks, for checkpoints and test replays. */
  snapshot(): RngSnapshot {
    const forks: Record<string, RngSnapshot> = {};
    for (const [name, child] of this.forks) forks[name] = child.snapshot();
    return { key: this.key, s: [this.a, this.b, this.c, this.d], forks };
  }

  restore(snap: RngSnapshot): void {
    if (snap.key !== this.key) throw new Error(`rng key mismatch: ${snap.key} vs ${this.key}`);
    [this.a, this.b, this.c, this.d] = snap.s;
    for (const [name, childSnap] of Object.entries(snap.forks)) this.fork(name).restore(childSnap);
  }
}

export function createRng(seed: number | string): Rng {
  return new Rng(String(seed));
}

/** A fresh seed for normal play (tests pass ?seed= instead). */
export function randomSeed(): string {
  const buf = new Uint32Array(1);
  globalThis.crypto.getRandomValues(buf);
  return String(buf[0] ?? 0);
}
