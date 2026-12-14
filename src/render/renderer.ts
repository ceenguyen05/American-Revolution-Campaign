/**
 * Renderer creation (ADR 0005 §2). One WebGPURenderer class for both backends: `webgl2`
 * passes forceWebGL; `webgpu` and `auto` ask for WebGPU and let three fall back to WebGL2
 * if it can't start. Which backend actually runs is read back after init().
 */
import { HalfFloatType, UnsignedByteType, WebGPURenderer, setConsoleFunction } from 'three/webgpu';
import type { BackendChoice } from '../core/flags';
import { log } from '../core/log';
import { powerPreferenceFor } from '../core/capabilities/probe';

export type ActiveBackend = 'webgpu' | 'webgl2';

export interface RendererOptions {
  canvas: HTMLCanvasElement;
  backend: BackendChoice;
  hdrTargets: boolean;
  /** GPU timestamp queries (debug panel only; they cost a little). */
  trackTimestamp?: boolean;
}

export interface CreatedRenderer {
  renderer: WebGPURenderer;
  backend: ActiveBackend;
}

let consoleRouted = false;

/** Sends three's own console output to the game log (stored, not printed). Idempotent. */
export function routeLibraryConsole(): void {
  if (consoleRouted) return;
  consoleRouted = true;
  setConsoleFunction((type: string, message: unknown, ...params: unknown[]) => {
    const text = [message, ...params]
      .map((p) => (p instanceof Error ? p.message : typeof p === 'string' ? p : safeString(p)))
      .join(' ');
    log.capture('renderer', type === 'error' ? 'error' : type === 'warn' ? 'warn' : 'info', text);
  });
}

function safeString(value: unknown): string {
  try {
    return typeof value === 'object' ? JSON.stringify(value) : String(value);
  } catch {
    return String(value);
  }
}

export function activeBackendOf(renderer: WebGPURenderer): ActiveBackend {
  return (renderer.backend as { isWebGPUBackend?: boolean }).isWebGPUBackend === true
    ? 'webgpu'
    : 'webgl2';
}

/** Creates and initialises a renderer. Rejects only if neither WebGPU nor WebGL2 starts. */
export async function createRenderer(options: RendererOptions): Promise<CreatedRenderer> {
  routeLibraryConsole();
  const renderer = new WebGPURenderer({
    canvas: options.canvas,
    forceWebGL: options.backend === 'webgl2',
    antialias: false,
    ...powerPreferenceFor(typeof navigator === 'undefined' ? undefined : navigator),
    outputBufferType: options.hdrTargets ? HalfFloatType : UnsignedByteType,
    trackTimestamp: options.trackTimestamp === true,
  });
  await renderer.init();
  return { renderer, backend: activeBackendOf(renderer) };
}
