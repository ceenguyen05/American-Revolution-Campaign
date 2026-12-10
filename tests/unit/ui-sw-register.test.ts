import { describe, expect, it, vi } from 'vitest';
import {
  createSwService,
  type ContainerLike,
  type RegistrationLike,
  type WorkerLike,
} from '../../src/ui/sw/register';

class FakeWorker extends EventTarget implements WorkerLike {
  messages: unknown[] = [];
  constructor(public state: string) {
    super();
  }
  postMessage(message: unknown): void {
    this.messages.push(message);
  }
  setState(state: string): void {
    this.state = state;
    this.dispatchEvent(new Event('statechange'));
  }
}

class FakeRegistration extends EventTarget implements RegistrationLike {
  installing: FakeWorker | null = null;
  waiting: FakeWorker | null = null;
  active: FakeWorker | null = null;
  update = vi.fn(() => Promise.resolve());
}

class FakeContainer extends EventTarget implements ContainerLike {
  controller: unknown = null;
  constructor(public registration: FakeRegistration) {
    super();
  }
  register = vi.fn(() => Promise.resolve(this.registration));
}

describe('service worker registration', () => {
  it('stays disabled and registers nothing when not enabled', async () => {
    const container = new FakeContainer(new FakeRegistration());
    const sw = createSwService({ container, enabled: false, reload: () => {} });
    await sw.settled;
    expect(sw.status()).toBe('disabled');
    expect(container.register).not.toHaveBeenCalled();
  });

  it('reports unsupported browsers', async () => {
    const sw = createSwService({ container: null, enabled: true, reload: () => {} });
    await sw.settled;
    expect(sw.status()).toBe('unsupported');
  });

  it('goes registering -> active on first install', async () => {
    const reg = new FakeRegistration();
    reg.installing = new FakeWorker('installing');
    const container = new FakeContainer(reg);
    const sw = createSwService({ container, enabled: true, reload: () => {} });
    expect(sw.status()).toBe('registering');
    await Promise.resolve();
    await Promise.resolve();
    reg.installing.setState('activated');
    await sw.settled;
    expect(container.register).toHaveBeenCalledWith('/sw.js');
    expect(sw.status()).toBe('active');
  });

  it('reports a failed registration', async () => {
    const container = new FakeContainer(new FakeRegistration());
    container.register.mockRejectedValueOnce(new Error('nope'));
    const sw = createSwService({ container, enabled: true, reload: () => {} });
    await sw.settled;
    expect(sw.status()).toBe('failed');
  });

  it('flags an installed update, notifies once, and applies it with a reload', async () => {
    const reg = new FakeRegistration();
    reg.active = new FakeWorker('activated');
    const container = new FakeContainer(reg);
    container.controller = {};
    const reload = vi.fn();
    const announce = vi.fn();
    const sw = createSwService({ container, enabled: true, reload, announce });
    const seen = vi.fn();
    sw.onUpdateAvailable(seen);
    await sw.settled;
    expect(sw.status()).toBe('active');

    const incoming = new FakeWorker('installing');
    reg.installing = incoming;
    reg.dispatchEvent(new Event('updatefound'));
    incoming.setState('installed');
    reg.waiting = incoming;
    expect(sw.status()).toBe('updated');
    expect(seen).toHaveBeenCalledTimes(1);
    expect(announce).toHaveBeenCalledTimes(1);

    sw.applyUpdate();
    expect(incoming.messages).toEqual([{ type: 'skip-waiting' }]);
    container.dispatchEvent(new Event('controllerchange'));
    container.dispatchEvent(new Event('controllerchange'));
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('applyUpdate does nothing before an update is ready', async () => {
    const reg = new FakeRegistration();
    reg.active = new FakeWorker('activated');
    const sw = createSwService({
      container: new FakeContainer(reg),
      enabled: true,
      reload: vi.fn(),
    });
    await sw.settled;
    expect(() => sw.applyUpdate()).not.toThrow();
  });
});
