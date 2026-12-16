/**
 * Puts the display and accessibility preferences on the page root (L-45): three attributes that
 * `a11y.css` keys off. DOM only; the model lives in `a11y-model.ts`.
 */
import { displayAttributes } from './a11y-model';
import type { SettingsController } from './settings-controller';
import './a11y.css';

const QUERY = '(prefers-reduced-motion: reduce)';

/**
 * Applies the preferences now and on every settings or system change. Returns the remover and
 * leaves the attributes in place. Safe without a document (tests).
 */
export function applyDisplayPreferences(
  settings: SettingsController,
  doc: Document | undefined = typeof document === 'undefined' ? undefined : document,
): () => void {
  const root = doc?.documentElement;
  if (!root) return () => undefined;
  const media = doc.defaultView?.matchMedia?.(QUERY);
  const apply = (): void => {
    const attrs = displayAttributes(settings.get(), media?.matches === true);
    for (const [k, v] of Object.entries(attrs)) root.setAttribute(k, v);
  };
  apply();
  const off = settings.subscribe(apply);
  media?.addEventListener?.('change', apply);
  return () => {
    off();
    media?.removeEventListener?.('change', apply);
  };
}
