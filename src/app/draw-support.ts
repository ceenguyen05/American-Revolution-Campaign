/**
 * Can this browser draw the 3D game at all? Some browsers block WebGL2 (a driver block list,
 * acceleration turned off); a mission boot there can only fail, and Retry with it. A lazy chunk,
 * asked before a mission starts. It does its own two questions instead of importing the
 * capability probe, which would split that probe out of the graphics chunk and grow the main one.
 */
import type { BackendChoice } from '../core/flags';

/** Longest wait for a WebGPU adapter, ms; a request that hangs counts as none. */
const ADAPTER_WAIT_MS = 4000;

export interface GpuNavigator {
  gpu?: { requestAdapter(): Promise<unknown> };
}

function hasWebGl2(doc: Document | undefined): boolean {
  try {
    const gl = doc?.createElement('canvas').getContext('webgl2');
    if (!gl) return false;
    // Free the context now; browsers cap live ones.
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return true;
  } catch {
    return false;
  }
}

async function hasWebGpu(nav: GpuNavigator | undefined): Promise<boolean> {
  try {
    const request = nav?.gpu?.requestAdapter();
    if (!request) return false;
    const late = new Promise<null>((resolve) => setTimeout(() => resolve(null), ADAPTER_WAIT_MS));
    return Boolean(await Promise.race([request, late]));
  } catch {
    return false;
  }
}

/** True with WebGL2, or with a WebGPU adapter when the chosen backend is allowed to use it. */
export async function canDraw(
  backend: BackendChoice,
  doc: Document | undefined = globalThis.document,
  nav: GpuNavigator | undefined = globalThis.navigator as GpuNavigator | undefined,
): Promise<boolean> {
  if (hasWebGl2(doc)) return true;
  return backend !== 'webgl2' && (await hasWebGpu(nav));
}
