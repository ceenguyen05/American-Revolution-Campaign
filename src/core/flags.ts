import { isPresetId, type PresetId } from './presets';
import { randomSeed } from './rng';

/** Which graphics backend to ask for. `auto` lets the renderer pick (WebGPU, else WebGL2). */
export type BackendChoice = 'auto' | 'webgpu' | 'webgl2';

/** URL switches. All are allowed in production builds (ADR 0006 ruling 6). */
export interface EngineFlags {
  /** `?debug`: loads the debug panel (lazy chunk). */
  readonly debug: boolean;
  /** `?test=1`: installs the test hook and puts the sim in manual-step mode. */
  readonly test: boolean;
  /** `?test=1&autostep=1`: in test mode, advance exactly one fixed step per frame. */
  readonly autostep: boolean;
  /** `?seed=…`: root seed for every random stream. Test mode defaults to "1". */
  readonly seed: string;
  /** `?renderer=webgl2|webgpu`: backend override; `auto` uses Settings, then detection. */
  readonly renderer: BackendChoice;
  /** `?preset=low|medium|high|ultra`: preset override. */
  readonly preset: PresetId | null;
  /** `?scene=test`: open a named engine scene instead of the title (development routes). */
  readonly scene: string | null;
  /** `?perf`: show the performance overlay (Settings will also toggle it). */
  readonly perf: boolean;
}

const isOn = (params: URLSearchParams, name: string): boolean => {
  if (!params.has(name)) return false;
  const v = (params.get(name) ?? '').toLowerCase();
  return v !== '0' && v !== 'false' && v !== 'off';
};

function parseBackend(value: string | null): BackendChoice {
  const v = (value ?? '').toLowerCase();
  if (v === 'webgl2' || v === 'webgl') return 'webgl2';
  if (v === 'webgpu') return 'webgpu';
  return 'auto';
}

export function parseFlags(search: string, makeSeed: () => string = randomSeed): EngineFlags {
  const params = new URLSearchParams(search);
  const test = isOn(params, 'test');
  const seedParam = params.get('seed');
  const seed =
    seedParam !== null && seedParam.trim() !== ''
      ? seedParam.trim().slice(0, 64)
      : test
        ? '1'
        : makeSeed();
  const presetParam = (params.get('preset') ?? '').toLowerCase();
  const sceneParam = (params.get('scene') ?? '').trim();
  return {
    debug: isOn(params, 'debug'),
    test,
    autostep: test && isOn(params, 'autostep'),
    seed,
    renderer: parseBackend(params.get('renderer')),
    preset: isPresetId(presetParam) ? presetParam : null,
    scene: /^[a-z0-9-]{1,32}$/.test(sceneParam) ? sceneParam : null,
    perf: isOn(params, 'perf'),
  };
}
