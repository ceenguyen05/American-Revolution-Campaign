import { describe, expect, it, vi } from 'vitest';
import { EventBus } from '../../src/core/events';

interface TestEvents {
  a: { n: number };
  b: { s: string };
  c: Record<string, never>;
}

describe('EventBus', () => {
  it('queues emits until flush', () => {
    const bus = new EventBus<TestEvents>();
    const seen: number[] = [];
    bus.on('a', (p) => seen.push(p.n));
    bus.emit('a', { n: 1 });
    expect(seen).toEqual([]);
    expect(bus.pending).toBe(1);
    expect(bus.flush()).toBe(1);
    expect(seen).toEqual([1]);
    expect(bus.pending).toBe(0);
  });

  it('delivers in emission order across types, handlers in subscription order', () => {
    const bus = new EventBus<TestEvents>();
    const log: string[] = [];
    bus.on('a', (p) => log.push(`a1:${p.n}`));
    bus.on('b', (p) => log.push(`b1:${p.s}`));
    bus.on('a', (p) => log.push(`a2:${p.n}`));
    bus.emit('a', { n: 1 });
    bus.emit('b', { s: 'x' });
    bus.emit('a', { n: 2 });
    bus.flush();
    expect(log).toEqual(['a1:1', 'a2:1', 'b1:x', 'a1:2', 'a2:2']);
  });

  it('defers events emitted during a flush to the next flush', () => {
    const bus = new EventBus<TestEvents>();
    const log: string[] = [];
    bus.on('a', (p) => {
      log.push(`a:${p.n}`);
      if (p.n < 3) bus.emit('a', { n: p.n + 1 });
    });
    bus.emit('a', { n: 1 });
    bus.flush();
    expect(log).toEqual(['a:1']);
    bus.flush();
    bus.flush();
    expect(log).toEqual(['a:1', 'a:2', 'a:3']);
    expect(bus.flush()).toBe(0);
  });

  it('emitNow delivers synchronously', () => {
    const bus = new EventBus<TestEvents>();
    const fn = vi.fn();
    bus.on('c', fn);
    bus.emitNow('c', {});
    expect(fn).toHaveBeenCalledTimes(1);
  });

  it('unsubscribes, including from inside a flush, without disturbing that flush', () => {
    const bus = new EventBus<TestEvents>();
    const log: string[] = [];
    let offTarget = (): void => {};
    // Registered first, so it runs before the handler it removes.
    bus.on('a', () => offTarget());
    offTarget = bus.on('a', () => log.push('target'));
    bus.on('a', () => log.push('last'));
    bus.emit('a', { n: 1 });
    bus.flush();
    // Removal takes effect from the next flush; this flush still sees the old list.
    expect(log).toEqual(['target', 'last']);
    bus.emit('a', { n: 2 });
    bus.flush();
    expect(log).toEqual(['target', 'last', 'last']);
  });

  it('does not give an event to a handler that subscribed during its delivery', () => {
    const bus = new EventBus<{ a: { n: number } }>();
    const late = vi.fn();
    bus.once('a', () => bus.on('a', late));
    bus.emit('a', { n: 1 });
    bus.flush();
    expect(late).not.toHaveBeenCalled();
    bus.emit('a', { n: 2 });
    bus.flush();
    expect(late).toHaveBeenCalledTimes(1);
  });

  it('once fires a single time', () => {
    const bus = new EventBus<TestEvents>();
    const fn = vi.fn();
    bus.once('a', fn);
    bus.emit('a', { n: 1 });
    bus.emit('a', { n: 2 });
    bus.flush();
    expect(fn).toHaveBeenCalledTimes(1);
    expect(fn).toHaveBeenCalledWith({ n: 1 });
  });

  it('keeps delivering when a handler throws and reports the error', () => {
    const onError = vi.fn();
    const bus = new EventBus<TestEvents>({ onError });
    const after = vi.fn();
    bus.on('a', () => {
      throw new Error('boom');
    });
    bus.on('a', after);
    bus.emit('a', { n: 1 });
    bus.flush();
    expect(after).toHaveBeenCalledTimes(1);
    expect(onError).toHaveBeenCalledWith(expect.any(Error), 'a');
  });

  it('keeps a bounded history of delivered events', () => {
    const bus = new EventBus<TestEvents>({ historySize: 3 });
    for (let n = 0; n < 5; n++) bus.emit('a', { n });
    bus.flush();
    expect(bus.recent().map((e) => (e.payload as { n: number }).n)).toEqual([2, 3, 4]);
    expect(bus.deliveredCount).toBe(5);
  });

  it('rejects wrong payloads at compile time', () => {
    const bus = new EventBus<TestEvents>();
    // @ts-expect-error payload type mismatch
    bus.emit('a', { s: 'nope' });
    // @ts-expect-error unknown event name
    bus.emit('zzz', {});
    expect(bus.pending).toBe(2);
  });
});
