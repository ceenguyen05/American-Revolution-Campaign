/**
 * GPU classifier (ADR 0005 Â§3 step 1). Pure: maps the WebGL renderer string and/or the
 * WebGPU adapter info to a coarse class. The class is a prior and a ceiling for the preset
 * picker, not a benchmark. Tables are ordered; the first matching row wins.
 */

export type GpuVendor = 'intel' | 'amd' | 'nvidia' | 'apple' | 'qualcomm' | 'arm' | 'other';

export type GpuClass =
  /** CPU rasteriser (SwiftShader, llvmpipe, Basic Render Driver). */
  | 'software'
  /** Intel HD/UHD (gen 7 to 11), old AMD APUs, Mali. The baseline UHD 620 is here. */
  | 'igpu-legacy'
  /** Iris Xe, Intel Arc iGPU, Radeon 680M/780M/890M and Vega APUs, Adreno X. */
  | 'igpu-modern'
  /** Apple M-series base chips. */
  | 'apple'
  /** Apple M-series Pro / Max / Ultra. */
  | 'apple-pro'
  /** NVIDIA Jetson boards (Tegra, Xavier, Orin): integrated, shared memory, WebGL2 only. */
  | 'tegra'
  /** GTX 9xx/10xx/1650, MX, RX 4xx/5xx/6400/6500, Arc A3xx, xx50 laptop parts. */
  | 'dgpu-entry'
  /** GTX 1660, RTX xx50/xx60, RX 5600-5700/6600/7600/9060, Arc A5xx/A7xx/B5xx. */
  | 'dgpu-mid'
  /** RTX xx70 and up, RX 6700+/7700+/9070. */
  | 'dgpu-high'
  | 'unknown';

export interface GpuIdentity {
  /** WebGL `UNMASKED_RENDERER_WEBGL` (or plain `RENDERER` where the extension is hidden). */
  webglRenderer?: string | null;
  /** WebGPU `adapter.info`. Chrome often blanks `device`/`description` for privacy. */
  adapter?: {
    vendor?: string;
    architecture?: string;
    device?: string;
    description?: string;
    isFallbackAdapter?: boolean;
  } | null;
}

export interface GpuClassification {
  gpuClass: GpuClass;
  vendor: GpuVendor;
  /** Readable name for Settings ("Intel UHD Graphics 620"), or the best we have. */
  name: string;
  /** Which input decided the class. */
  source: 'webgl' | 'webgpu' | 'none';
  /** The table row that matched (debug panel and tests). */
  rule: string;
}

const SOFTWARE = /swiftshader|llvmpipe|softpipe|lavapipe|basic render driver|software/i;

export function vendorOf(text: string): GpuVendor {
  const s = text.toLowerCase();
  if (/nvidia|geforce|quadro|\brtx\b|\bgtx\b/.test(s)) return 'nvidia';
  if (/\bamd\b|radeon|\bati\b/.test(s)) return 'amd';
  if (/intel/.test(s)) return 'intel';
  if (/apple/.test(s)) return 'apple';
  if (/adreno|qualcomm/.test(s)) return 'qualcomm';
  if (/mali|\barm\b/.test(s)) return 'arm';
  return 'other';
}

/**
 * Pulls the model name out of an ANGLE / driver string:
 * `ANGLE (Intel, Intel(R) UHD Graphics 620 (0x00005917) Direct3D11 vs_5_0 ps_5_0, D3D11)`
 * becomes `Intel UHD Graphics 620`.
 */
export function gpuNameFromRenderer(renderer: string): string {
  let s = renderer.trim();
  const angle = /^ANGLE \((.*)\)$/.exec(s);
  if (angle?.[1]) {
    const parts = angle[1].split(',').map((p) => p.trim());
    s = parts[1] ?? parts[0] ?? s;
  }
  s = s
    .replace(/ANGLE Metal Renderer:\s*/i, '')
    .replace(/\(0x[0-9a-f]+\)/gi, '')
    .replace(/\b(Direct3D|D3D)\d+.*$/i, '')
    .replace(/\/PCIe\/SSE2/i, '')
    .replace(/\((R|TM)\)/gi, '')
    .replace(/^Mesa\s+/i, '')
    .replace(/,\s*or similar$/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  return s || renderer.trim();
}

/** NVIDIA puts the tier in the last two digits: 3060 -> 60, 1650 -> 50, 980 -> 80. */
const nvidiaTier = (model: number): number => model % 100;

/** AMD RX: second digit (6600 -> 60, 7900 -> 90); RX 9000 uses the last two (9070 -> 70). */
const amdTier = (model: number): number =>
  model >= 9000 ? model % 100 : Math.floor((model % 1000) / 100) * 10;

interface Rule {
  id: string;
  test: RegExp;
  classify: (m: RegExpExecArray, laptop: boolean) => GpuClass;
}

const always = (c: GpuClass) => (): GpuClass => c;

/** Ordered regex table over the lower-cased model name. */
const RULES: readonly Rule[] = [
  // Apple
  { id: 'apple-pro', test: /apple m\d+\s*(pro|max|ultra)/, classify: always('apple-pro') },
  { id: 'apple-m', test: /apple (m\d+|gpu)/, classify: always('apple') },
  // NVIDIA. Jetson boards first: "NVIDIA" alone would read as a discrete card.
  { id: 'nvidia-tegra', test: /tegra|nvgpu/, classify: always('tegra') },
  {
    id: 'nvidia-rtx',
    test: /rtx\s*(\d{4})/,
    classify: (m, laptop) => {
      const tier = nvidiaTier(Number(m[1]));
      if (tier >= 80) return 'dgpu-high';
      if (tier >= 70) return laptop ? 'dgpu-mid' : 'dgpu-high';
      if (tier >= 60) return 'dgpu-mid';
      return laptop ? 'dgpu-entry' : 'dgpu-mid';
    },
  },
  { id: 'nvidia-rtx-pro', test: /rtx\s*a\d{3,4}/, classify: always('dgpu-mid') },
  {
    id: 'nvidia-gtx',
    test: /gtx\s*(\d{3,4})/,
    classify: (m) => {
      const model = Number(m[1]);
      // GTX 1660 / 1070 / 1080 are about RTX 3050 level; everything older or smaller is entry.
      if (model >= 1600 && nvidiaTier(model) >= 60) return 'dgpu-mid';
      if (model >= 1000 && model < 1600 && nvidiaTier(model) >= 70) return 'dgpu-mid';
      return 'dgpu-entry';
    },
  },
  { id: 'nvidia-mx', test: /\bmx\s*\d{3}/, classify: always('dgpu-entry') },
  { id: 'nvidia-other', test: /geforce|quadro|nvidia/, classify: always('dgpu-entry') },
  // AMD discrete
  {
    id: 'amd-rx-4digit',
    test: /\brx\s*(\d{4})/,
    classify: (m, laptop) => {
      const model = Number(m[1]);
      const tier = amdTier(model);
      if (tier >= 70) return laptop ? 'dgpu-mid' : 'dgpu-high';
      if (tier >= 60) return 'dgpu-mid';
      return 'dgpu-entry';
    },
  },
  { id: 'amd-rx-vega', test: /\brx\s*vega|radeon vii/, classify: always('dgpu-mid') },
  { id: 'amd-rx-3digit', test: /\brx\s*\d{3}\b/, classify: always('dgpu-entry') },
  // AMD integrated
  {
    id: 'amd-igpu-rdna',
    test: /radeon\s*\d{3}m\b|radeon\s*80[0-9]0s/,
    classify: always('igpu-modern'),
  },
  {
    id: 'amd-igpu-vega',
    test: /vega\s*\d+|radeon(\(tm\))?\s*graphics/,
    classify: always('igpu-modern'),
  },
  { id: 'amd-apu-old', test: /radeon\s*r[2-7]\b|radeon\s*hd/, classify: always('igpu-legacy') },
  { id: 'amd-pro', test: /radeon\s*pro/, classify: always('dgpu-entry') },
  // Intel
  {
    id: 'intel-arc-dgpu',
    test: /arc\s*(a|b)(\d)\d{2}/,
    classify: (m) => (m[1] === 'a' && m[2] === '3' ? 'dgpu-entry' : 'dgpu-mid'),
  },
  { id: 'intel-arc-igpu', test: /\barc\b/, classify: always('igpu-modern') },
  { id: 'intel-xe', test: /iris\s*xe|\bxe graphics/, classify: always('igpu-modern') },
  { id: 'intel-legacy', test: /uhd|hd graphics|iris|intel/, classify: always('igpu-legacy') },
  // Others
  { id: 'qualcomm-x', test: /adreno.*x\d|snapdragon x/, classify: always('igpu-modern') },
  { id: 'arm-mali', test: /mali|adreno/, classify: always('igpu-legacy') },
];

/** WebGPU adapter.info vendor + architecture, used when no usable model string exists. */
function classifyAdapter(vendor: string, arch: string): { c: GpuClass; rule: string } | null {
  const v = vendor.toLowerCase();
  const a = arch.toLowerCase();
  if (v === 'intel') {
    if (/^gen-(7|8|9|9\.5|11)$/.test(a)) return { c: 'igpu-legacy', rule: 'adapter-intel-gen' };
    if (/lp/.test(a)) return { c: 'igpu-modern', rule: 'adapter-intel-xe-lp' };
    if (/hpg/.test(a)) return { c: 'dgpu-entry', rule: 'adapter-intel-xe-hpg' };
    return { c: 'igpu-legacy', rule: 'adapter-intel' };
  }
  if (v === 'nvidia') {
    if (/maxwell|pascal|kepler/.test(a)) return { c: 'dgpu-entry', rule: 'adapter-nvidia-old' };
    return { c: 'dgpu-mid', rule: 'adapter-nvidia' };
  }
  if (v === 'amd') {
    // RDNA covers both the 680M-class APUs and discrete cards; assume the weaker one.
    if (/rdna/.test(a)) return { c: 'igpu-modern', rule: 'adapter-amd-rdna' };
    return { c: 'dgpu-entry', rule: 'adapter-amd' };
  }
  if (v === 'apple') return { c: 'apple', rule: 'adapter-apple' };
  if (v === 'qualcomm') return { c: 'igpu-modern', rule: 'adapter-qualcomm' };
  if (v === 'arm') return { c: 'igpu-legacy', rule: 'adapter-arm' };
  return null;
}

function classifyName(name: string): { c: GpuClass; rule: string } | null {
  const s = name.toLowerCase();
  const laptop = /laptop|mobile|max-q/.test(s);
  for (const r of RULES) {
    const m = r.test.exec(s);
    if (m) return { c: r.classify(m, laptop), rule: r.id };
  }
  return null;
}

export function classifyGpu(id: GpuIdentity): GpuClassification {
  const renderer = (id.webglRenderer ?? '').trim();
  const adapter = id.adapter ?? null;
  const adapterText = adapter
    ? [adapter.description, adapter.device].filter((x) => x && x.trim() !== '').join(' ')
    : '';

  if (SOFTWARE.test(renderer) || adapter?.isFallbackAdapter === true) {
    return {
      gpuClass: 'software',
      vendor: 'other',
      name: renderer ? gpuNameFromRenderer(renderer) : 'Software renderer',
      source: renderer ? 'webgl' : 'webgpu',
      rule: 'software',
    };
  }

  if (renderer) {
    const name = gpuNameFromRenderer(renderer);
    const hit = classifyName(name) ?? classifyName(renderer);
    if (hit)
      return { gpuClass: hit.c, vendor: vendorOf(renderer), name, source: 'webgl', rule: hit.rule };
  }

  if (adapterText) {
    const hit = classifyName(adapterText);
    if (hit) {
      return {
        gpuClass: hit.c,
        vendor: vendorOf(`${adapter?.vendor ?? ''} ${adapterText}`),
        name: gpuNameFromRenderer(adapterText),
        source: 'webgpu',
        rule: hit.rule,
      };
    }
  }

  if (adapter?.vendor) {
    const hit = classifyAdapter(adapter.vendor, adapter.architecture ?? '');
    if (hit) {
      const arch = adapter.architecture ? ` ${adapter.architecture}` : '';
      return {
        gpuClass: hit.c,
        vendor: vendorOf(adapter.vendor),
        name: `${adapter.vendor}${arch}`,
        source: 'webgpu',
        rule: hit.rule,
      };
    }
  }

  return {
    gpuClass: 'unknown',
    vendor: renderer ? vendorOf(renderer) : 'other',
    name: renderer ? gpuNameFromRenderer(renderer) : 'Unknown GPU',
    source: renderer ? 'webgl' : 'none',
    rule: 'none',
  };
}
