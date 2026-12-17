import { describe, expect, it } from 'vitest';
import {
  GraphicsService,
  effectivePreset,
  resolveGraphicsChoice,
  startGraphics,
} from '../../src/core/capabilities/graphics';
import { pickGraphics } from '../../src/core/capabilities/picker';
import type { CapabilityReport } from '../../src/core/capabilities/report';
import { Engine } from '../../src/core/engine';
import { parseFlags } from '../../src/core/flags';
import {
  GRAPHICS_SETTINGS_KEY,
  LocalGraphicsSettingsStore,
  MemoryGraphicsSettingsStore,
  defaultGraphicsSettings,
  NO_PLAYER_GRAPHICS,
  sanitizeGraphicsSettings,
} from '../../src/core/settings/graphics-settings';

const UHD620 =
  'ANGLE (Intel, Intel(R) UHD Graphics 620 (0x00005917) Direct3D11 vs_5_0 ps_5_0, D3D11)';
const RTX3060 =
  'ANGLE (NVIDIA, NVIDIA GeForce RTX 3060 (0x00002503) Direct3D11 vs_5_0 ps_5_0, D3D11)';

function report(renderer = UHD620, major = 158): CapabilityReport {
  return {
    webgpu: {
      vendor: 'intel',
      architecture: 'gen-9',
      device: '',
      description: '',
      isFallbackAdapter: false,
      maxTextureDimension2D: 16384,
      features: [],
    },
    webgl2: {
      renderer,
      vendor: '',
      unmasked: true,
      maxTextureSize: 16384,
      floatRenderTargets: true,
    },
    wasmSimd: true,
    cpuCores: 8,
    deviceMemoryGB: 8,
    screen: { width: 1920, height: 1080, dpr: 1 },
    browser: { name: 'chrome', major },
    pointerLock: true,
    coarsePointerOnly: false,
    indexedDB: true,
    probeMs: 5,
  };
}

const noFlags = { preset: null, renderer: 'auto' } as const;
const fixedNow = (): Date => new Date('2026-12-02T12:00:00Z');

function service(
  store = new MemoryGraphicsSettingsStore(),
  flags: {
    preset: null | 'low' | 'medium' | 'high' | 'ultra';
    renderer: 'auto' | 'webgl2' | 'webgpu';
  } = noFlags,
  probe: () => Promise<CapabilityReport> = async () => report(),
): { g: GraphicsService; events: Array<[string, unknown]>; store: MemoryGraphicsSettingsStore } {
  const events: Array<[string, unknown]> = [];
  const g = new GraphicsService({
    flags,
    store,
    probe,
    now: fixedNow,
    emit: (type, payload) => events.push([type, payload]),
  });
  return { g, events, store };
}

describe('resolveGraphicsChoice', () => {
  const rec = pickGraphics(report());

  it('uses detection when nothing overrides it', () => {
    expect(resolveGraphicsChoice(noFlags, defaultGraphicsSettings(), rec)).toMatchObject({
      preset: 'low',
      presetSource: 'detected',
      backend: 'webgl2',
      backendSource: 'detected',
    });
  });

  it('URL beats the player, the player beats detection', () => {
    const player = { preset: 'medium' as const, backend: 'webgpu' as const };
    expect(resolveGraphicsChoice(noFlags, player, rec)).toMatchObject({
      preset: 'medium',
      presetSource: 'player',
      backend: 'webgpu',
      backendSource: 'player',
    });
    expect(
      resolveGraphicsChoice({ preset: 'high', renderer: 'webgl2' }, player, rec),
    ).toMatchObject({
      preset: 'high',
      presetSource: 'url',
      backend: 'webgl2',
      backendSource: 'url',
    });
  });

  it('Ultra pulls the backend to WebGPU unless something explicit says otherwise', () => {
    expect(
      resolveGraphicsChoice({ preset: 'ultra', renderer: 'auto' }, defaultGraphicsSettings(), rec),
    ).toMatchObject({ backend: 'webgpu', backendSource: 'preset' });
  });

  it('falls back to Low / auto with no detection', () => {
    expect(resolveGraphicsChoice(noFlags, defaultGraphicsSettings(), null)).toMatchObject({
      preset: 'low',
      presetSource: 'fallback',
      backend: 'auto',
    });
  });

  it('software scale applies only to the detected preset', () => {
    const soft = { ...rec, forceScale: 0.5 };
    const detected = resolveGraphicsChoice(noFlags, defaultGraphicsSettings(), soft);
    expect(detected.forceScale).toBe(0.5);
    expect(effectivePreset(detected).resolutionScale).toBe(0.5);
    const url = resolveGraphicsChoice(
      { preset: 'low', renderer: 'auto' },
      defaultGraphicsSettings(),
      soft,
    );
    expect(effectivePreset(url).resolutionScale).toBe(0.75);
  });
});

describe('GraphicsService', () => {
  it('detects, stores the result and announces it', async () => {
    const { g, events, store } = service();
    const choice = await g.detect();
    expect(choice).toMatchObject({ preset: 'low', backend: 'webgl2', presetSource: 'detected' });
    expect(g.status).toBe('ready');
    expect(g.reusedDetection).toBe(false);
    expect(store.load().detected).toMatchObject({
      preset: 'low',
      backend: 'webgl2',
      gpuClass: 'igpu-legacy',
      gpuName: 'Intel UHD Graphics 620',
      extrapolated: false,
      dateIso: '2026-12-02T12:00:00.000Z',
    });
    expect(events).toEqual([
      ['graphics.ready', { preset: 'low', backend: 'webgl2', presetSource: 'detected' }],
    ]);
    expect(g.state()).toMatchObject({
      status: 'ready',
      preset: 'low',
      gpu: { class: 'igpu-legacy', name: 'Intel UHD Graphics 620' },
      requirements: [],
    });
  });

  it('reuses the stored detection on the same machine and re-picks after a browser update', async () => {
    const store = new MemoryGraphicsSettingsStore();
    await service(store).g.detect();
    // Pretend a benchmark had stored a different pick: reuse must keep it.
    const s = store.load();
    store.save({ ...s, detected: { ...s.detected!, preset: 'medium', scoreMs: 3 } });

    const same = service(store).g;
    await same.detect();
    expect(same.reusedDetection).toBe(true);
    expect(same.choice.preset).toBe('medium');

    // Settings > Re-detect ignores the stored pick.
    const forced = service(store).g;
    await forced.redetect();
    expect(forced.reusedDetection).toBe(false);
    expect(forced.choice.preset).toBe('low');

    store.save({ ...store.load(), detected: { ...store.load().detected!, preset: 'medium' } });
    const updated = service(store, noFlags, async () => report(UHD620, 159)).g;
    await updated.detect();
    expect(updated.reusedDetection).toBe(false);
    expect(updated.choice.preset).toBe('low');
  });

  it('saves the player override and reports when a reload is needed', async () => {
    const { g, events, store } = service();
    await g.detect();
    expect(g.setPreset('high')).toMatchObject({ preset: 'high', presetSource: 'player' });
    expect(store.load().preset).toBe('high');
    g.setBackend('webgpu');
    expect(events.slice(-2)).toEqual([
      [
        'graphics.changed',
        {
          preset: 'high',
          backend: 'webgl2',
          reloadNeeded: false,
          frameCap: null,
          resolutionScale: null,
        },
      ],
      [
        'graphics.changed',
        {
          preset: 'high',
          backend: 'webgpu',
          reloadNeeded: true,
          frameCap: null,
          resolutionScale: null,
        },
      ],
    ]);
    // A new page with the same store starts from the saved choice.
    const next = service(store).g;
    expect(next.choice).toMatchObject({ preset: 'high', backend: 'webgpu' });
    expect(next.setPreset(null).preset).toBe('low'); // back to Auto (the detected preset)
  });

  it('URL ?preset= overrides the saved choice without overwriting it', async () => {
    const store = new MemoryGraphicsSettingsStore({ ...defaultGraphicsSettings(), preset: 'high' });
    const { g } = service(store, { preset: 'low', renderer: 'auto' });
    await g.detect();
    expect(g.choice).toMatchObject({ preset: 'low', presetSource: 'url' });
    expect(store.load().preset).toBe('high');
  });

  it('a failed probe falls back to Low and never rejects', async () => {
    const { g, events } = service(undefined, noFlags, () => Promise.reject(new Error('boom')));
    const choice = await g.detect();
    expect(choice).toMatchObject({ preset: 'low', presetSource: 'fallback', backend: 'auto' });
    expect(g.status).toBe('failed');
    expect(events[0]?.[0]).toBe('graphics.ready');
  });

  it('a mid discrete GPU lands High on WebGPU', async () => {
    const { g } = service(undefined, noFlags, async () => report(RTX3060));
    expect(await g.detect()).toMatchObject({ preset: 'high', backend: 'webgpu' });
  });
});

describe('graphics settings stores', () => {
  function fakeStorage(): Storage & { data: Map<string, string> } {
    const data = new Map<string, string>();
    return {
      data,
      length: 0,
      clear: () => data.clear(),
      key: () => null,
      getItem: (k) => data.get(k) ?? null,
      setItem: (k, v) => void data.set(k, v),
      removeItem: (k) => void data.delete(k),
    };
  }

  it('round-trips through localStorage under one neutral key', () => {
    const storage = fakeStorage();
    const store = new LocalGraphicsSettingsStore(storage);
    expect(store.load()).toEqual(defaultGraphicsSettings());
    store.save({ ...defaultGraphicsSettings(), preset: 'medium', backend: 'webgl2' });
    expect([...storage.data.keys()]).toEqual([GRAPHICS_SETTINGS_KEY]);
    expect(store.load()).toMatchObject({ preset: 'medium', backend: 'webgl2' });
    store.clear();
    expect(store.load()).toEqual(defaultGraphicsSettings());
  });

  it('survives corrupt data and throwing storage', () => {
    const storage = fakeStorage();
    storage.data.set(GRAPHICS_SETTINGS_KEY, '{not json');
    expect(new LocalGraphicsSettingsStore(storage).load()).toEqual(defaultGraphicsSettings());
    const throwing = {
      getItem: () => {
        throw new Error('denied');
      },
      setItem: () => {
        throw new Error('quota');
      },
      removeItem: () => {
        throw new Error('denied');
      },
    };
    const store = new LocalGraphicsSettingsStore(throwing);
    expect(store.load()).toEqual(defaultGraphicsSettings());
    expect(() => store.save(defaultGraphicsSettings())).not.toThrow();
    expect(() => store.clear()).not.toThrow();
    expect(new LocalGraphicsSettingsStore(null).load()).toEqual(defaultGraphicsSettings());
  });

  it('sanitizes hand-edited values', () => {
    expect(
      sanitizeGraphicsSettings({
        preset: 'insane',
        backend: 'vulkan',
        detected: { fingerprint: 'x', preset: 'high', backend: 'webgpu', reasons: ['a', 3] },
      }),
    ).toEqual({
      ...NO_PLAYER_GRAPHICS,
      version: 1,
      preset: null,
      backend: 'auto',
      detected: {
        fingerprint: 'x',
        preset: 'high',
        backend: 'webgpu',
        gpuClass: 'unknown',
        gpuName: '',
        scoreMs: null,
        extrapolated: false,
        reasons: ['a'],
        dateIso: '',
      },
    });
    expect(sanitizeGraphicsSettings({ detected: { preset: 'high' } }).detected).toBeNull();
  });
});

describe('startGraphics', () => {
  it('adds a graphics state section, a debug panel and a ready gate', async () => {
    const engine = new Engine({ flags: parseFlags('?test=1&preset=medium'), scheduler: null });
    const g = startGraphics(engine, new MemoryGraphicsSettingsStore());
    expect(engine.debug.entries().map(([name]) => name)).toContain('Graphics');
    engine.frame(0);
    await engine.ready();
    expect(g.status).toBe('ready');
    const s = engine.state().sections.graphics as { preset: string; presetSource: string };
    expect(s).toMatchObject({ preset: 'medium', presetSource: 'url' });
  });
});
