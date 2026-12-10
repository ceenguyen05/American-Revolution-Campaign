/**
 * Wires the page's pack loader into an engine: the `packs` state section (test hook), the
 * "Packs" debug panel, and one stale-hash prune of the service worker's pack cache after the
 * scene is up (ADR 0010 §5). Lazy: only scenes that load packs import this.
 *
 * Test mode only: `&packblob=<origin>` sets the storage origin and `&packblobtiers=1k,2k`
 * which tiers live there, so a playtest can point the High tiers at a dead host and check
 * the fallback to the static tiers.
 */
import type { Engine } from '../engine';
import { log } from '../log';
import { getPackLoader, parseTierList, type PackLoader } from './pack-loader';

const attached = new WeakSet<Engine>();

function kb(bytes: number): string {
  return `${Math.round(bytes / 1024)} kB`;
}

export function attachPacks(engine: Engine, params?: URLSearchParams): PackLoader {
  const packs = getPackLoader();
  if (attached.has(engine)) return packs;
  attached.add(engine);

  if (engine.flags.test && params?.has('packblob')) {
    const origin = params.get('packblob') || null;
    packs.overrideBlob(origin, parseTierList(params.get('packblobtiers') ?? '1k,2k'));
  }

  engine.addStateSection('packs', () => packs.view());
  engine.debug.register('Packs', (ui) => {
    ui.text('packs', () =>
      packs.available
        ? packs.index.packs.map((p) => `${p.id}@${p.hash} [${p.tiers.join(' ')}]`).join(', ')
        : 'none in this build',
    );
    ui.text('storage origin', () => {
      if (!packs.blobOrigin) return 'none (static only)';
      return packs.blobDown ? `off: ${packs.blobDown}` : packs.blobOrigin;
    });
    ui.text(
      'last loads',
      () =>
        packs
          .view()
          .loads.slice(-4)
          .map((l) => `${l.asset} ${l.tier ?? '-'} ${l.origin}${l.fellBack ? ' (fallback)' : ''}`)
          .join(' | ') || '-',
    );
    ui.number('failures', () => packs.view().failures);
    ui.number('fallbacks', () => packs.view().fallbacks);
    ui.text('prefetched', () => kb(packs.view().prefetchedBytes));
    ui.number('pruned entries', () => packs.view().pruned);
    ui.text('last error', () => packs.view().lastError ?? '-');
    ui.button('prune stale now', () => void packs.pruneStale());
    ui.button('storage origin off', () => packs.markBlobDown('switched off in the debug panel'));
  });

  if (packs.available) {
    const run = (): void => {
      packs
        .pruneStale()
        .then((n) => n > 0 && log.info(`pruned ${n} stale pack files`))
        .catch((error: unknown) => log.warn('pack prune failed', error));
    };
    // After the first frames, off the critical path.
    if (typeof requestIdleCallback === 'function') requestIdleCallback(run, { timeout: 5000 });
    else setTimeout(run, 2000);
  }
  return packs;
}
