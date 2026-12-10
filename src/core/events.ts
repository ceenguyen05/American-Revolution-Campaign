/**
 * Typed event bus. `emit` queues an event; `flush` (once per frame, after the sim steps)
 * delivers the queue in emission order, and each event goes to its handlers in
 * subscription order. Events emitted while a flush is running wait for the next flush,
 * so a handler can never start an endless chain inside one frame. Payloads are plain
 * data (ids, numbers, strings), never engine objects.
 */

export type EventMapBase = object;
export type Handler<P> = (payload: P) => void;

export interface DeliveredEvent {
  readonly type: string;
  readonly payload: unknown;
  /** Flush counter at delivery time (one per frame). */
  readonly flush: number;
}

export interface EventBusOptions {
  /** How many delivered events to keep for the debug panel and test hook. */
  historySize?: number;
  /** Called when a handler throws. Delivery continues with the next handler. */
  onError?: (error: unknown, type: string) => void;
}

export class EventBus<M extends EventMapBase> {
  private readonly handlers = new Map<keyof M, Handler<never>[]>();
  private queue: Array<{ type: keyof M; payload: unknown }> = [];
  private readonly historySize: number;
  private readonly history: DeliveredEvent[] = [];
  private readonly onError: (error: unknown, type: string) => void;
  private flushes = 0;
  private delivered = 0;

  constructor(options: EventBusOptions = {}) {
    this.historySize = Math.max(0, options.historySize ?? 200);
    this.onError = options.onError ?? (() => {});
  }

  /** Subscribes; returns the unsubscribe function. */
  on<K extends keyof M>(type: K, handler: Handler<M[K]>): () => void {
    const list = this.handlers.get(type) ?? [];
    list.push(handler as Handler<never>);
    this.handlers.set(type, list);
    return () => {
      const current = this.handlers.get(type);
      if (!current) return;
      const i = current.indexOf(handler as Handler<never>);
      // Copy on write so a flush that is iterating the old list is unaffected.
      if (i >= 0) this.handlers.set(type, [...current.slice(0, i), ...current.slice(i + 1)]);
    };
  }

  once<K extends keyof M>(type: K, handler: Handler<M[K]>): () => void {
    const off = this.on(type, (payload) => {
      off();
      handler(payload);
    });
    return off;
  }

  /** Queues an event for the next flush. */
  emit<K extends keyof M>(type: K, payload: M[K]): void {
    this.queue.push({ type, payload });
  }

  /** Delivers immediately. For the rare synchronous case (settings changed, pointer lock lost). */
  emitNow<K extends keyof M>(type: K, payload: M[K]): void {
    this.deliver(type, payload);
  }

  /** Delivers everything queued before this call. Returns the number of events delivered. */
  flush(): number {
    this.flushes++;
    if (this.queue.length === 0) return 0;
    const batch = this.queue;
    this.queue = [];
    for (const e of batch) this.deliver(e.type, e.payload);
    return batch.length;
  }

  get pending(): number {
    return this.queue.length;
  }

  get deliveredCount(): number {
    return this.delivered;
  }

  /** Most recent delivered events, oldest first. */
  recent(): readonly DeliveredEvent[] {
    return this.history;
  }

  private deliver(type: keyof M, payload: unknown): void {
    this.delivered++;
    if (this.historySize > 0) {
      this.history.push({ type: String(type), payload, flush: this.flushes });
      if (this.history.length > this.historySize) this.history.shift();
    }
    const list = this.handlers.get(type);
    if (!list) return;
    for (const handler of list) {
      try {
        (handler as Handler<unknown>)(payload);
      } catch (error) {
        this.onError(error, String(type));
      }
    }
  }
}
