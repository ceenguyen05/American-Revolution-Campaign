import { describe, expect, it } from 'vitest';
import { classifyGpu, gpuNameFromRenderer } from '../../src/core/capabilities/gpu-classes';
import {
  CLASS_PRIORS,
  detectionFingerprint,
  pickGraphics,
  scoreToPreset,
} from '../../src/core/capabilities/picker';
import { probeCapabilities, wasmSimdSupported } from '../../src/core/capabilities/probe';
import {
  checkRequirements,
  parseBrowser,
  type CapabilityReport,
  type WebGpuCaps,
} from '../../src/core/capabilities/report';

// Strings measured on the baseline laptop (ADR 0005 §Context).
const UHD620 =
  'ANGLE (Intel, Intel(R) UHD Graphics 620 (0x00005917) Direct3D11 vs_5_0 ps_5_0, D3D11)';
const angle = (vendor: string, name: string): string =>
  `ANGLE (${vendor}, ${name} (0x00002560) Direct3D11 vs_5_0 ps_5_0, D3D11)`;

function adapter(
  vendor: string,
  architecture: string,
  extra: Partial<WebGpuCaps> = {},
): WebGpuCaps {
  return {
    vendor,
    architecture,
    device: '',
    description: '',
    isFallbackAdapter: false,
    maxTextureDimension2D: 16384,
    features: ['timestamp-query'],
    ...extra,
  };
}

/** The baseline machine: UHD 620, i7-8650U (8 threads), 16 GB, Chrome 158, 1080p. */
function report(over: Partial<CapabilityReport> = {}): CapabilityReport {
  return {
    webgpu: adapter('intel', 'gen-9'),
    webgl2: {
      renderer: UHD620,
      vendor: 'Google Inc. (Intel)',
      unmasked: true,
      maxTextureSize: 16384,
      floatRenderTargets: true,
    },
    wasmSimd: true,
    cpuCores: 8,
    deviceMemoryGB: 8,
    screen: { width: 1920, height: 1080, dpr: 1 },
    browser: { name: 'chrome', major: 158 },
    pointerLock: true,
    coarsePointerOnly: false,
    indexedDB: true,
    probeMs: 12,
    ...over,
  };
}

const gl = (renderer: string, over: Partial<NonNullable<CapabilityReport['webgl2']>> = {}) => ({
  webgl2: {
    renderer,
    vendor: '',
    unmasked: true,
    maxTextureSize: 16384,
    floatRenderTargets: true,
    ...over,
  },
});

describe('gpuNameFromRenderer', () => {
  it.each([
    [UHD620, 'Intel UHD Graphics 620'],
    [angle('NVIDIA', 'NVIDIA GeForce RTX 3060 Laptop GPU'), 'NVIDIA GeForce RTX 3060 Laptop GPU'],
    ['ANGLE (Apple, ANGLE Metal Renderer: Apple M1 Pro, Unspecified Version)', 'Apple M1 Pro'],
    ['Mesa Intel(R) UHD Graphics 620 (KBL GT2)', 'Intel UHD Graphics 620 (KBL GT2)'],
    ['NVIDIA GeForce GTX 980/PCIe/SSE2', 'NVIDIA GeForce GTX 980'],
    ['Apple GPU', 'Apple GPU'],
  ])('%s -> %s', (input, name) => {
    expect(gpuNameFromRenderer(input)).toBe(name);
  });
});

describe('classifyGpu', () => {
  it.each([
    [UHD620, 'igpu-legacy'],
    ['Intel(R) HD Graphics 520', 'igpu-legacy'],
    ['Intel(R) Iris(R) Plus Graphics', 'igpu-legacy'],
    [angle('Intel', 'Intel(R) Iris(R) Xe Graphics'), 'igpu-modern'],
    [angle('Intel', 'Intel(R) Arc(TM) Graphics'), 'igpu-modern'],
    [angle('Intel', 'Intel(R) Arc(TM) A380 Graphics'), 'dgpu-entry'],
    [angle('Intel', 'Intel(R) Arc(TM) A770 Graphics'), 'dgpu-mid'],
    [angle('AMD', 'AMD Radeon(TM) Graphics'), 'igpu-modern'],
    [angle('AMD', 'AMD Radeon 780M Graphics'), 'igpu-modern'],
    [angle('AMD', 'AMD Radeon(TM) Vega 8 Graphics'), 'igpu-modern'],
    [angle('AMD', 'AMD Radeon R5 Graphics'), 'igpu-legacy'],
    [angle('AMD', 'Radeon RX 580 Series'), 'dgpu-entry'],
    [angle('AMD', 'AMD Radeon RX 6500 XT'), 'dgpu-entry'],
    [angle('AMD', 'AMD Radeon RX 6600'), 'dgpu-mid'],
    [angle('AMD', 'AMD Radeon RX 6700 XT'), 'dgpu-high'],
    [angle('AMD', 'AMD Radeon RX 5500 XT'), 'dgpu-entry'],
    [angle('AMD', 'AMD Radeon RX 7600'), 'dgpu-mid'],
    [angle('AMD', 'AMD Radeon RX 9060 XT'), 'dgpu-mid'],
    [angle('NVIDIA', 'NVIDIA GeForce GTX 1650'), 'dgpu-entry'],
    [angle('NVIDIA', 'NVIDIA GeForce GTX 1080 Ti'), 'dgpu-mid'],
    [angle('AMD', 'AMD Radeon RX 9070 XT'), 'dgpu-high'],
    [angle('NVIDIA', 'NVIDIA GeForce MX250'), 'dgpu-entry'],
    [angle('NVIDIA', 'NVIDIA GeForce GTX 1050 Ti'), 'dgpu-entry'],
    [angle('NVIDIA', 'NVIDIA GeForce GTX 1060 6GB'), 'dgpu-entry'],
    [angle('NVIDIA', 'NVIDIA GeForce GTX 1070'), 'dgpu-mid'],
    [angle('NVIDIA', 'NVIDIA GeForce GTX 1660 SUPER'), 'dgpu-mid'],
    [angle('NVIDIA', 'NVIDIA GeForce RTX 3050 Laptop GPU'), 'dgpu-entry'],
    [angle('NVIDIA', 'NVIDIA GeForce RTX 3060'), 'dgpu-mid'],
    [angle('NVIDIA', 'NVIDIA GeForce RTX 3060 Laptop GPU'), 'dgpu-mid'],
    [angle('NVIDIA', 'NVIDIA GeForce RTX 4070 Laptop GPU'), 'dgpu-mid'],
    [angle('NVIDIA', 'NVIDIA GeForce RTX 3070'), 'dgpu-high'],
    [angle('NVIDIA', 'NVIDIA GeForce RTX 4090'), 'dgpu-high'],
    ['NVIDIA GeForce GTX 980, or similar', 'dgpu-entry'],
    ['ANGLE (Apple, ANGLE Metal Renderer: Apple M1, Unspecified Version)', 'apple'],
    ['ANGLE (Apple, ANGLE Metal Renderer: Apple M3 Max, Unspecified Version)', 'apple-pro'],
    ['ANGLE (NVIDIA Corporation, NVIDIA Tegra Xavier (nvgpu)/integrated, OpenGL ES 3.2)', 'tegra'],
    ['Apple GPU', 'apple'],
    [
      'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)',
      'software',
    ],
    ['llvmpipe (LLVM 15.0.7, 256 bits)', 'software'],
    ['Microsoft Basic Render Driver', 'software'],
    ['Some Future GPU 9000', 'unknown'],
  ])('%s -> %s', (renderer, cls) => {
    expect(classifyGpu({ webglRenderer: renderer }).gpuClass).toBe(cls);
  });

  it('classifies from WebGPU adapter info when the WebGL string is masked', () => {
    const c = classifyGpu({ webglRenderer: '', adapter: adapter('intel', 'gen-9') });
    expect(c).toMatchObject({
      gpuClass: 'igpu-legacy',
      source: 'webgpu',
      rule: 'adapter-intel-gen',
    });
    expect(classifyGpu({ adapter: adapter('intel', 'gen-12lp') }).gpuClass).toBe('igpu-modern');
    expect(classifyGpu({ adapter: adapter('nvidia', 'ampere') }).gpuClass).toBe('dgpu-mid');
    expect(classifyGpu({ adapter: adapter('nvidia', 'pascal') }).gpuClass).toBe('dgpu-entry');
    expect(classifyGpu({ adapter: adapter('amd', 'rdna-3') }).gpuClass).toBe('igpu-modern');
    expect(classifyGpu({ adapter: adapter('apple', 'common-3') }).gpuClass).toBe('apple');
    expect(classifyGpu({}).gpuClass).toBe('unknown');
  });

  it('prefers a WebGPU description over the vendor guess', () => {
    const c = classifyGpu({
      adapter: adapter('nvidia', 'ada', { description: 'NVIDIA GeForce RTX 4080' }),
    });
    expect(c.gpuClass).toBe('dgpu-high');
  });

  it('treats a WebGPU fallback adapter as software', () => {
    expect(
      classifyGpu({ adapter: adapter('google', '', { isFallbackAdapter: true }) }).gpuClass,
    ).toBe('software');
  });
});

describe('pickGraphics', () => {
  it('keeps a Jetson on Medium with WebGL2, whatever the benchmark says above it', () => {
    const jetson = gl(
      'ANGLE (NVIDIA Corporation, NVIDIA Tegra Xavier (nvgpu)/integrated, OpenGL ES 3.2)',
    );
    const r = report({ webgpu: null, ...jetson });
    expect(pickGraphics(r)).toMatchObject({ preset: 'medium', backend: 'webgl2' });
    expect(pickGraphics(r).gpu.gpuClass).toBe('tegra');
    expect(pickGraphics(r, { scoreMs: 0.5 }).preset).toBe('medium');
  });

  it('lands the baseline UHD 620 on Low with WebGL2 (measured, not extrapolated)', () => {
    const r = pickGraphics(report());
    expect(r).toMatchObject({
      preset: 'low',
      backend: 'webgl2',
      forceScale: null,
      hdrTargets: true,
      crowdStep: 0,
      extrapolated: false,
    });
    expect(r.gpu).toMatchObject({ gpuClass: 'igpu-legacy', name: 'Intel UHD Graphics 620' });
  });

  it.each<[string, Partial<CapabilityReport>, string, string]>([
    ['UHD 620, masked WebGL string', gl('WebKit WebGL', { unmasked: false }), 'low', 'webgl2'],
    ['Iris Xe', gl(angle('Intel', 'Intel(R) Iris(R) Xe Graphics')), 'medium', 'webgl2'],
    ['Radeon 780M', gl(angle('AMD', 'AMD Radeon 780M Graphics')), 'medium', 'webgl2'],
    ['GTX 1050 Ti', gl(angle('NVIDIA', 'NVIDIA GeForce GTX 1050 Ti')), 'medium', 'webgpu'],
    [
      'RTX 3060 (BRIEF: High at 1080p)',
      gl(angle('NVIDIA', 'NVIDIA GeForce RTX 3060')),
      'high',
      'webgpu',
    ],
    [
      'RTX 4070 Laptop',
      gl(angle('NVIDIA', 'NVIDIA GeForce RTX 4070 Laptop GPU')),
      'high',
      'webgpu',
    ],
    ['RX 6600', gl(angle('AMD', 'AMD Radeon RX 6600')), 'high', 'webgpu'],
    ['RTX 4080', gl(angle('NVIDIA', 'NVIDIA GeForce RTX 4080')), 'ultra', 'webgpu'],
    ['RX 7900 XTX', gl(angle('AMD', 'AMD Radeon RX 7900 XTX')), 'ultra', 'webgpu'],
    [
      'Apple M1 (BRIEF: High)',
      gl('ANGLE (Apple, ANGLE Metal Renderer: Apple M1, Unspecified Version)'),
      'high',
      'webgpu',
    ],
    ['unknown GPU', gl('Some Future GPU 9000'), 'low', 'webgl2'],
  ])('%s -> %s on %s', (_name, over, preset, backend) => {
    const r = pickGraphics(report({ webgpu: adapter('x', ''), ...over }));
    expect(r.preset).toBe(preset);
    expect(r.backend).toBe(backend);
    expect(r.extrapolated).toBe(true);
  });

  it('WebGPU-only adapter info (Chrome privacy mode) still picks by architecture', () => {
    const r = pickGraphics(
      report({ webgpu: adapter('nvidia', 'ampere'), ...gl('WebKit WebGL', { unmasked: false }) }),
    );
    expect(r).toMatchObject({ preset: 'high', backend: 'webgpu' });
  });

  it('software rendering: Low at 0.5 scale, WebGL2', () => {
    const r = pickGraphics(
      report({
        webgpu: null,
        ...gl(
          'ANGLE (Google, Vulkan 1.3.0 (SwiftShader Device (Subzero) (0x0000C0DE)), SwiftShader driver)',
        ),
      }),
    );
    expect(r).toMatchObject({ preset: 'low', backend: 'webgl2', forceScale: 0.5 });
    expect(r.gpu.gpuClass).toBe('software');
  });

  it('Ultra needs a WebGPU adapter: RTX 4080 without WebGPU gets High on WebGL2', () => {
    const r = pickGraphics(
      report({ webgpu: null, ...gl(angle('NVIDIA', 'NVIDIA GeForce RTX 4080')) }),
    );
    expect(r).toMatchObject({ preset: 'high', backend: 'webgl2' });
    expect(r.reasons).toContain('Ultra needs WebGPU');
  });

  it('caps by device memory, CPU threads and texture size', () => {
    const rtx = gl(angle('NVIDIA', 'NVIDIA GeForce RTX 3060'));
    expect(pickGraphics(report({ ...rtx, deviceMemoryGB: 4 })).preset).toBe('medium');
    expect(pickGraphics(report({ ...rtx, deviceMemoryGB: 2 })).preset).toBe('low');
    expect(pickGraphics(report({ ...rtx, cpuCores: 2 })).preset).toBe('low');
    const smallTex = pickGraphics(
      report({
        ...gl(angle('NVIDIA', 'NVIDIA GeForce RTX 3060'), { maxTextureSize: 2048 }),
        webgpu: null,
      }),
    );
    expect(smallTex.preset).toBe('medium');
  });

  it('4 CPU threads keep the preset but lighten ambient crowds', () => {
    const r = pickGraphics(report({ cpuCores: 4 }));
    expect(r).toMatchObject({ preset: 'low', crowdStep: -1 });
  });

  it('no float render targets on WebGL2: Low with 8-bit targets', () => {
    const r = pickGraphics(
      report({
        webgpu: null,
        ...gl(angle('Intel', 'Intel(R) Iris(R) Xe Graphics'), { floatRenderTargets: false }),
      }),
    );
    expect(r).toMatchObject({ preset: 'low', hdrTargets: false, backend: 'webgl2' });
  });

  it('falls back to the API that exists', () => {
    expect(pickGraphics(report({ webgl2: null })).backend).toBe('webgpu');
    const apple = pickGraphics(report({ webgpu: null, ...gl('Apple GPU') }));
    expect(apple).toMatchObject({ preset: 'high', backend: 'webgl2' });
  });

  describe('with a benchmark score', () => {
    it.each<[string, number, string]>([
      ['baseline heavy scene ~12 ms', 12, 'low'],
      ['6.5 ms', 6.5, 'low'],
      ['3 ms', 3, 'medium'],
      ['1 ms, but igpu-legacy caps at Medium', 1, 'medium'],
    ])('UHD 620 %s -> %s', (_n, score, preset) => {
      expect(pickGraphics(report(), { scoreMs: score }).preset).toBe(preset);
    });

    it('a fast discrete GPU reaches Ultra only with WebGPU', () => {
      const rtx = gl(angle('NVIDIA', 'NVIDIA GeForce RTX 3060'));
      expect(pickGraphics(report(rtx), { scoreMs: 0.5 }).preset).toBe('ultra');
      expect(pickGraphics(report({ ...rtx, webgpu: null }), { scoreMs: 0.5 }).preset).toBe('high');
    });

    it('scoreToPreset thresholds', () => {
      expect(scoreToPreset(Number.NaN, true)).toBe('low');
      expect(scoreToPreset(6.01, true)).toBe('low');
      expect(scoreToPreset(6, true)).toBe('medium');
      expect(scoreToPreset(2.5, true)).toBe('high');
      expect(scoreToPreset(0.8, true)).toBe('ultra');
      expect(scoreToPreset(0.5, false)).toBe('high');
    });
  });

  it('every class has a prior no higher than its ceiling', () => {
    const order = ['low', 'medium', 'high', 'ultra'];
    for (const p of Object.values(CLASS_PRIORS)) {
      expect(order.indexOf(p.prior)).toBeLessThanOrEqual(order.indexOf(p.ceiling));
    }
  });

  it('fingerprint changes with GPU or browser major, not with screen', () => {
    const base = report();
    const fp = detectionFingerprint(base, pickGraphics(base));
    expect(fp).toBe('v2|Intel UHD Graphics 620|chrome158|gpu|gl2');
    const moved = report({ screen: { width: 2560, height: 1440, dpr: 1 } });
    expect(detectionFingerprint(moved, pickGraphics(moved))).toBe(fp);
    const updated = report({ browser: { name: 'chrome', major: 159 } });
    expect(detectionFingerprint(updated, pickGraphics(updated))).not.toBe(fp);
  });
});

describe('checkRequirements', () => {
  it('baseline passes', () => {
    expect(checkRequirements(report())).toEqual([]);
  });

  it('reports fatal and warning issues with player-facing text', () => {
    const issues = checkRequirements(
      report({
        webgpu: null,
        webgl2: null,
        wasmSimd: false,
        indexedDB: false,
        coarsePointerOnly: true,
      }),
    );
    expect(issues.map((i) => `${i.severity}:${i.id}`)).toEqual([
      'fatal:no-gpu-api',
      'fatal:no-wasm-simd',
      'warn:desktop-only',
      'warn:no-indexeddb',
    ]);
    for (const i of issues) expect(i.message.length).toBeGreaterThan(20);
  });

  it('warns about software rendering and missing float targets', () => {
    const soft = checkRequirements(
      report({ webgpu: null, ...gl('llvmpipe (LLVM 15)', { floatRenderTargets: false }) }),
    );
    expect(soft.map((i) => i.id)).toEqual(['software-renderer', 'no-float-targets']);
  });
});

describe('parseBrowser', () => {
  it.each([
    [
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36',
      'chrome',
      158,
    ],
    [
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) HeadlessChrome/158.0.0.0 Safari/537.36',
      'chrome',
      158,
    ],
    [
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/158.0.0.0 Safari/537.36 Edg/158.0.4370.45',
      'edge',
      158,
    ],
    [
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:140.0) Gecko/20100101 Firefox/140.0',
      'firefox',
      140,
    ],
    [
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.2 Safari/605.1.15',
      'safari',
      18,
    ],
    ['curl/8', 'other', null],
  ])('%s', (ua, name, major) => {
    expect(parseBrowser(ua)).toEqual({ name, major });
  });
});

describe('probe', () => {
  it('detects WASM SIMD (Node has it)', () => {
    expect(wasmSimdSupported()).toBe(true);
  });

  it('runs without a browser and reports nothing available', async () => {
    const r = await probeCapabilities();
    expect(r.webgl2).toBeNull();
    expect(r.wasmSimd).toBe(true);
    expect(checkRequirements(r).map((i) => i.id)).toContain('no-gpu-api');
  });
});
