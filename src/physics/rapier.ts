/**
 * Rapier loader. The module is imported lazily so it lands in its own chunk and only
 * downloads when a scene needs physics (ADR 0005 §8). The compat build carries its WASM
 * inline, so `init()` needs no extra request; it runs once and every caller shares the
 * promise.
 */
export type Rapier = typeof import('@dimforge/rapier3d-simd-compat').default;

let ready: Promise<Rapier> | null = null;

export function loadRapier(): Promise<Rapier> {
  ready ??= import('./physics-runtime').then(async (m) => {
    const rapier = m.default;
    await rapier.init();
    return rapier;
  });
  return ready;
}
