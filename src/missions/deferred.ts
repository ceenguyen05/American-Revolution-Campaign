/**
 * A thenable that settles synchronously: `then` callbacks run inside `resolve()` (or at
 * once if already settled). Engine stubs and test fakes return these from `MissionWorld`
 * and `MissionUi` hooks so a completion lands inside the fixed step that caused it, never
 * in a later microtask. `await deferred` also works in async code.
 */
type Fulfil<T, R> = ((value: T) => R | PromiseLike<R>) | null | undefined;
type Reject<R> = ((reason: unknown) => R | PromiseLike<R>) | null | undefined;

export class Deferred<T = void> implements PromiseLike<T> {
  private state: 'pending' | 'fulfilled' | 'rejected' = 'pending';
  private value: T | undefined;
  private reason: unknown;
  private callbacks: Array<() => void> = [];

  get settled(): boolean {
    return this.state !== 'pending';
  }

  resolve(value: T): void {
    if (this.state !== 'pending') return;
    this.state = 'fulfilled';
    this.value = value;
    this.flush();
  }

  reject(reason: unknown): void {
    if (this.state !== 'pending') return;
    this.state = 'rejected';
    this.reason = reason;
    this.flush();
  }

  then<R1 = T, R2 = never>(
    onFulfilled?: Fulfil<T, R1>,
    onRejected?: Reject<R2>,
  ): Deferred<R1 | R2> {
    const next = new Deferred<R1 | R2>();
    const run = (): void => {
      try {
        if (this.state === 'fulfilled') {
          if (onFulfilled) adopt(next, onFulfilled(this.value as T));
          else next.resolve(this.value as unknown as R1);
        } else if (onRejected) adopt(next, onRejected(this.reason));
        else next.reject(this.reason);
      } catch (error) {
        next.reject(error);
      }
    };
    if (this.state === 'pending') this.callbacks.push(run);
    else run();
    return next;
  }

  private flush(): void {
    const list = this.callbacks;
    this.callbacks = [];
    for (const cb of list) cb();
  }
}

function isThenable<R>(v: unknown): v is PromiseLike<R> {
  return (
    typeof v === 'object' && v !== null && typeof (v as { then?: unknown }).then === 'function'
  );
}

function adopt<R>(target: Deferred<R>, value: R | PromiseLike<R>): void {
  if (isThenable<R>(value)) {
    value.then(
      (v) => target.resolve(v),
      (e: unknown) => target.reject(e),
    );
  } else target.resolve(value);
}

/** An already-completed thenable (instant world hooks in tests and stubs). */
export function done(): Deferred<void> {
  const d = new Deferred<void>();
  d.resolve();
  return d;
}
