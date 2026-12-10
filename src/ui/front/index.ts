/**
 * Front-matter screens (UI-06): How to Play, About, Credits, the content notice and the licence
 * texts. This module is a lazy chunk; the text itself comes from four more lazy chunks made at
 * build time (`virtual:arc-front`, `virtual:arc-credits`, `virtual:arc-licenses`; the loading
 * facts have their own entry in ./loading.ts), so the licence texts are only fetched when the
 * player asks for them. The title screen and the pause menu call `openFrontScreen`.
 */
import type { SettingsController } from '../settings/settings-controller';
import {
  aboutTree,
  creditsTree,
  howToPlayTree,
  licensesTree,
  noticeDue,
  noticeTree,
  SCREEN_TITLES,
  type FrontFeatures,
  type FrontScreenId,
} from './front-model';
import type { CreditsData, FrontMatter, LicenseEntry } from './front-types';
import { openShell, type ShellAction, type ShellHandle } from './screen-view';
import type { BindingTable } from './text-utils';

export interface FrontContext {
  doc?: Document;
  /** The player's live bindings (action id to input codes). Null or absent: the written defaults. */
  bindings?: () => BindingTable | null;
  /** Text size multiplier (Settings caption size). */
  scale?: () => number;
  /** Where the "content notice seen" flag lives. Without it the first-launch notice never shows. */
  settings?: SettingsController | null;
  /** The Open Settings button of the first-launch notice. Without it the button is left out. */
  openSettings?: () => void;
  features?: Partial<FrontFeatures>;
}

export type { FrontScreenId } from './front-model';
export type { ShellHandle as FrontScreenHandle } from './screen-view';
export { isFrontOpen } from './screen-view';
export { noticeDue } from './front-model';

const loadFront = (): Promise<FrontMatter> => import('virtual:arc-front').then((m) => m.default);
const loadCredits = (): Promise<CreditsData> =>
  import('virtual:arc-credits').then((m) => m.default);
const loadLicenses = (): Promise<LicenseEntry[]> =>
  import('virtual:arc-licenses').then((m) => m.default);

/** Screens opening or open, so a double click does not stack two copies. */
const live = new Map<string, ShellHandle | 'opening'>();

export interface OpenOptions {
  /** Notice only: this is the first launch (marks it seen on close, offers Open Settings). */
  firstLaunch?: boolean;
}

/**
 * Opens a front screen inside `parent` (an element that covers the screen). Resolves to its
 * handle, or null when it is already open. Rejects if the text chunk cannot be loaded.
 */
export async function openFrontScreen(
  id: FrontScreenId,
  parent: HTMLElement,
  ctx: FrontContext = {},
  options: OpenOptions = {},
): Promise<ShellHandle | null> {
  const key = id;
  const existing = live.get(key);
  if (existing === 'opening' || (existing && existing.isOpen())) return null;
  live.set(key, 'opening');
  try {
    const doc = ctx.doc ?? parent.ownerDocument;
    const base = {
      doc,
      testid: `front-${id}`,
      ...(ctx.scale ? { scale: ctx.scale } : {}),
      onClose: () => live.delete(key),
    };
    let handle: ShellHandle;
    if (id === 'how-to-play') {
      const fm = await loadFront();
      handle = openShell(parent, {
        ...base,
        title: SCREEN_TITLES['how-to-play'],
        nodes: howToPlayTree(fm, {
          bindings: ctx.bindings?.() ?? null,
          ...(ctx.features ? { features: ctx.features } : {}),
        }),
      });
    } else if (id === 'about') {
      const fm = await loadFront();
      handle = openShell(parent, {
        ...base,
        title: SCREEN_TITLES.about,
        nodes: aboutTree(fm, { noticeButton: true }),
        onAction: (a) => {
          if (a === 'notice') void openFrontScreen('notice', parent, ctx).catch(() => undefined);
        },
      });
    } else if (id === 'credits') {
      const [fm, credits] = await Promise.all([loadFront(), loadCredits()]);
      handle = openShell(parent, {
        ...base,
        title: SCREEN_TITLES.credits,
        nodes: creditsTree(fm, credits, { licensesButton: true }),
        onAction: (a) => {
          if (a === 'licenses')
            void openFrontScreen('licenses', parent, ctx).catch(() => undefined);
        },
      });
    } else if (id === 'licenses') {
      const entries = await loadLicenses();
      handle = openShell(parent, {
        ...base,
        title: SCREEN_TITLES.licenses,
        nodes: licensesTree(entries),
      });
    } else {
      const fm = await loadFront();
      const first = options.firstLaunch === true;
      const actions: ShellAction[] = [];
      if (first) {
        const [cont, settings] = fm.notice.buttons;
        actions.push({ label: cont ?? 'Continue', testid: 'notice-continue' });
        if (ctx.openSettings) {
          actions.push({
            label: settings ?? 'Open Settings',
            testid: 'notice-settings',
            run: ctx.openSettings,
          });
        }
      } else {
        actions.push({ label: 'Close', testid: 'front-close' });
      }
      handle = openShell(parent, {
        ...base,
        title: fm.notice.title,
        nodes: noticeTree(fm),
        actions,
        // Any way of closing the first-launch notice counts as having read it.
        onClose: () => {
          live.delete(key);
          if (first) ctx.settings?.set({ contentNoticeSeen: true });
        },
      });
    }
    live.set(key, handle);
    return handle;
  } catch (error) {
    live.delete(key);
    throw error;
  }
}

/**
 * Shows the first-launch notice when it is due: not seen yet, and not switched off for a
 * playtest (`?notice=0`). Resolves to the handle, or null when nothing was shown.
 */
export function showFirstLaunchNotice(
  parent: HTMLElement,
  ctx: FrontContext,
  flag: string | null,
): Promise<ShellHandle | null> {
  if (!ctx.settings || !noticeDue(ctx.settings.get().contentNoticeSeen, flag)) {
    return Promise.resolve(null);
  }
  return openFrontScreen('notice', parent, ctx, { firstLaunch: true });
}
