/**
 * Title screen view (UI-02a). Three screens in one overlay: the gate ("Click to begin", the
 * gesture that lets audio start), the menu, and either the mission select or an info panel. The
 * live harbour canvas is added by the caller into `backdrop`; without it the CSS night
 * gradient shows. This module draws and reports; it imports no audio, gameplay or renderer
 * (ADR 0005 s7), so the caller wires the music and starts missions.
 */
import { buildSelectModel, catalogById, hasAnyProgress } from '../menu/select-model';
import type { CatalogInfo, SelectModel } from '../menu/select-model';
import { OUTLINE } from '../menu/outline';
import { createMissionSelect, type MissionSelectHandle } from '../menu/select-view';
import type { ProgressSource } from '../menu/progress';
import { continueTarget } from '../../core/save/save-model';
import {
  INFO_PANELS,
  isFrontEntry,
  isInfoPanel,
  titleEntries,
  type FrontEntryId,
  type InfoPanelId,
  type TitleEntryId,
} from './title-model';
import type { HistoryCardHandle } from '../history';
import type { FrontContext } from '../front';
import type { BindingTable } from '../front/text-utils';
import { CAPTION_SCALE } from '../settings/settings-model';
import {
  createSettingsView,
  type SettingsViewHandle,
  type SettingsViewOptions,
} from '../settings/settings-view';
import '../menu/menu.css';
import './title.css';

export type TitlePhase = 'gate' | 'menu' | 'select' | 'panel';

export interface TitleScreenOptions {
  doc?: Document;
  /** Game name shown as the heading. */
  title: string;
  /** Footer label, for example "v1.0.0". */
  version: string;
  progress: ProgressSource;
  /** Missions that have data. Resolves once the data chunk has loaded; empty on failure. */
  catalog: Promise<readonly CatalogInfo[]>;
  /** Settings screen wiring (UI-02b). Without it the Settings entry shows its short stub text. */
  settings?: Omit<SettingsViewOptions, 'doc' | 'onBack' | 'backLabel'>;
  /**
   * How to Play, About, Credits and the content notice (UI-06). `bindings` gives the key
   * bindings in force (the written defaults are shown without it); `noticeFlag` is the page's
   * `?notice=` value (`0` switches the first-launch notice off for playtests).
   */
  front?: {
    bindings?: () => BindingTable | null;
    noticeFlag?: string | null;
  };
  /**
   * The cause of the latest failed save, read each time progress changes: null while saving works.
   * A non-null value shows a one-line warning at the foot of the title, so a full or blocked
   * browser store is never a silent loss.
   */
  saveProblem?: () => 'quota' | 'failed' | null;
  /** The first press or click on the gate: start the title music here. */
  onBegin(): void;
  /**
   * The mission left partway, if the save has one (ADR 0016 D-32). With it, Continue shows even
   * before any mission is finished, and resumes that mission at its last checkpoint.
   */
  inProgress?: () => { missionId: string; checkpointId: string } | null;
  /**
   * Play or Replay on a mission row, or Continue. `resume` is true when Continue restores the
   * mission's last checkpoint instead of starting it over.
   */
  onPlay(missionId: string, options?: { resume: boolean }): void;
  /**
   * New game: asked when Campaign is chosen. Call `proceed` to open the mission select, or do not
   * to stay on the menu (the character select calls it once the player has picked). Without it
   * Campaign opens the select at once.
   */
  beforeCampaign?: (proceed: () => void, parent: HTMLElement) => void;
}

export interface TitleScreenHandle {
  readonly element: HTMLElement;
  /** Container for the live background canvas. */
  readonly backdrop: HTMLElement;
  phase(): TitlePhase;
  /** Goes to the menu (from the gate) or back to it (from a panel or the select). */
  openMenu(): void;
  openSelect(): void;
  /** The current select model (for probes). */
  model(): SelectModel;
  dispose(): void;
}

function make<K extends keyof HTMLElementTagNameMap>(
  doc: Document,
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const el = doc.createElement(tag);
  el.className = className;
  if (text !== undefined) el.textContent = text;
  return el;
}

const TAB_STOPS =
  'button:not([disabled]):not([tabindex="-1"]), input:not([disabled]), select:not([disabled]), a[href], [tabindex]:not([tabindex="-1"])';

export function createTitleScreen(
  root: HTMLElement,
  options: TitleScreenOptions,
): TitleScreenHandle {
  const doc = options.doc ?? document;
  const win = doc.defaultView ?? window;
  const element = make(doc, 'div', 'arc-title');
  element.dataset['testid'] = 'title';
  const backdrop = make(doc, 'div', 'arc-title__backdrop');
  const veil = make(doc, 'div', 'arc-title__veil');
  const selectHost = make(doc, 'div', 'arc-title__select');
  selectHost.hidden = true;

  const name = make(doc, 'h1', 'arc-title__name', options.title);
  name.dataset['testid'] = 'title-name';
  const tag = make(doc, 'p', 'arc-title__tag', '1737 to 1783');
  const begin = make(doc, 'button', 'arc-btn arc-title__begin', 'Click to begin');
  begin.type = 'button';
  begin.dataset['testid'] = 'title-begin';
  const menu = make(doc, 'nav', 'arc-title__menu');
  menu.dataset['testid'] = 'title-menu';
  menu.setAttribute('aria-label', 'Main menu');
  menu.hidden = true;
  const panelHost = make(doc, 'section', 'arc-title__panel');
  panelHost.dataset['testid'] = 'title-panel';
  panelHost.hidden = true;
  veil.append(name, tag, begin, menu, panelHost);

  const version = make(doc, 'footer', 'arc-title__version', options.version);
  version.dataset['testid'] = 'version';
  const saveWarn = make(doc, 'p', 'arc-title__savewarn');
  saveWarn.dataset['testid'] = 'title-save-problem';
  saveWarn.setAttribute('role', 'status');
  saveWarn.hidden = true;
  const drawSaveWarn = (): void => {
    const problem = options.saveProblem?.() ?? null;
    saveWarn.hidden = problem === null;
    saveWarn.textContent =
      problem === 'quota'
        ? 'Progress is not being saved: this browser has no storage space left. Free some space and play on.'
        : problem === 'failed'
          ? 'Progress could not be saved on this device. The game keeps it until you close the page.'
          : '';
  };
  drawSaveWarn();
  element.append(backdrop, veil, selectHost, saveWarn, version);
  root.replaceChildren(element);

  let phase: TitlePhase = 'gate';
  let disposed = false;
  let catalog: readonly CatalogInfo[] = [];
  let select: MissionSelectHandle | null = null;
  let historyCard: HistoryCardHandle | null = null;
  let historyOpening = false;
  let settingsView: SettingsViewHandle | null = null;
  const dropSettings = (): void => {
    settingsView?.dispose();
    settingsView = null;
  };

  const model = (): SelectModel =>
    buildSelectModel(OUTLINE, catalogById(catalog), options.progress.get());

  const goto = (next: TitlePhase): void => {
    phase = next;
    element.dataset['phase'] = next;
    begin.hidden = next !== 'gate';
    menu.hidden = next !== 'menu';
    panelHost.hidden = next !== 'panel';
    selectHost.hidden = next !== 'select';
    // The title and tag stay under the menu, and give way to the panel and the select.
    name.hidden = next === 'select';
    tag.hidden = next === 'select' || next === 'panel';
  };

  const drawMenu = (): void => {
    const entries = titleEntries({
      hasProgress:
        hasAnyProgress(options.progress.get()) || (options.inProgress?.() ?? null) !== null,
    });
    menu.replaceChildren(
      ...entries.map((e) => {
        const b = make(doc, 'button', 'arc-btn', e.label);
        b.type = 'button';
        b.dataset['testid'] = `menu-${e.id}`;
        b.addEventListener('click', () => choose(e.id));
        return b;
      }),
    );
  };

  /** The entry last chosen: Back and Esc return focus to it, not to the top of the menu. */
  let lastEntry: TitleEntryId | null = null;
  const focusMenu = (): void => {
    const own = lastEntry
      ? menu.querySelector<HTMLButtonElement>(`[data-testid="menu-${lastEntry}"]`)
      : null;
    (own ?? menu.querySelector<HTMLButtonElement>('button'))?.focus();
  };

  /** History Notes from the select (UI-05): a lazy chunk, no music change. */
  const openNotes = async (id: string): Promise<void> => {
    const info = catalog.find((c) => c.id === id);
    if (!info?.historyNotes || disposed || historyOpening || historyCard?.isOpen()) return;
    historyOpening = true;
    try {
      const { openHistoryCard } = await import('../history');
      if (disposed) return;
      historyCard =
        openHistoryCard(element, {
          doc,
          notes: info.historyNotes,
          title: info.title,
          dateLabel: info.dateLabel,
          scale: () => CAPTION_SCALE[options.settings?.settings.get().captionSize ?? 'medium'],
        }) ?? null;
    } finally {
      historyOpening = false;
    }
  };

  const openMenu = (): void => {
    if (disposed) return;
    historyCard?.close();
    historyCard = null;
    if (select) {
      select.dispose();
      select = null;
    }
    dropSettings();
    drawMenu();
    goto('menu');
    focusMenu();
  };

  const openSelect = (): void => {
    if (disposed) return;
    select?.dispose();
    select = createMissionSelect({
      doc,
      model,
      onPlay: (id) => options.onPlay(id),
      onNotes: (id) => void openNotes(id).catch(() => undefined),
      onBack: openMenu,
    });
    selectHost.replaceChildren(select.element);
    goto('select');
    select.focusNext();
  };

  /** The front-matter screens (How to Play, About, Credits, notice): a lazy chunk over the title. */
  const frontContext = (): FrontContext => {
    const settings = options.settings;
    return {
      doc,
      settings: settings?.settings ?? null,
      scale: () => CAPTION_SCALE[settings?.settings.get().captionSize ?? 'medium'],
      ...(options.front?.bindings ? { bindings: options.front.bindings } : {}),
      ...(settings ? { openSettings: () => openSettings(settings) } : {}),
    };
  };
  const openFront = async (id: FrontEntryId | 'notice', first = false): Promise<void> => {
    const front = await import('../front');
    if (disposed) return;
    if (first) {
      await front.showFirstLaunchNotice(element, frontContext(), options.front?.noticeFlag ?? null);
    } else {
      await front.openFrontScreen(id, element, frontContext());
    }
  };

  const openSettings = (settings: NonNullable<TitleScreenOptions['settings']>): void => {
    dropSettings();
    settingsView = createSettingsView({
      ...settings,
      doc,
      onBack: openMenu,
      contentNotice: () => void openFront('notice').catch(() => undefined),
    });
    panelHost.dataset['panel'] = 'settings';
    panelHost.replaceChildren(settingsView.element);
    goto('panel');
    settingsView.focusFirst();
  };

  const openPanel = (id: InfoPanelId): void => {
    if (id === 'settings' && options.settings) {
      openSettings(options.settings);
      return;
    }
    const info = INFO_PANELS[id];
    const h = make(doc, 'h2', 'arc-title__panel-title', info.title);
    const back = make(doc, 'button', 'arc-btn arc-btn--quiet', 'Back');
    back.type = 'button';
    back.dataset['testid'] = 'panel-back';
    back.addEventListener('click', openMenu);
    panelHost.dataset['panel'] = id;
    panelHost.replaceChildren(h, ...info.paragraphs.map((p) => make(doc, 'p', '', p)), back);
    goto('panel');
    back.focus();
  };

  function choose(id: TitleEntryId): void {
    lastEntry = id;
    if (id === 'campaign') {
      if (options.beforeCampaign) options.beforeCampaign(openSelect, element);
      else openSelect();
    } else if (id === 'continue') {
      const m = model();
      const saved = options.inProgress?.() ?? null;
      const target = continueTarget({
        inProgress: saved,
        // A checkpoint proves the player was in that mission, so it resumes even when the
        // unlock order no longer reaches it (a save made before the earlier missions had data).
        resumable: saved !== null && m.byId.get(saved.missionId)?.dataPresent === true,
        nextMissionId: m.next?.id ?? null,
      });
      if (target?.kind === 'resume') options.onPlay(target.missionId, { resume: true });
      else if (target) options.onPlay(target.missionId);
      else openSelect();
    } else if (isFrontEntry(id)) void openFront(id).catch(() => undefined);
    else if (isInfoPanel(id)) openPanel(id);
  }

  const startFromGate = (): void => {
    if (phase !== 'gate' || disposed) return;
    options.onBegin();
    openMenu();
    // First launch only: the content notice goes over the menu (UI-06).
    void openFront('notice', true).catch(() => undefined);
  };
  begin.addEventListener('click', startFromGate);

  /**
   * Tab stays inside the open Campaign or Settings/info panel: from the last stop it wraps to the
   * first, and back. Without this focus runs off the end onto the page and then to the menu
   * behind. An overlay on top (a front screen, a History card) keeps its own focus and its own
   * trap, so a press is left alone while focus is inside one.
   */
  const trapTab = (e: KeyboardEvent): void => {
    const host = phase === 'select' ? selectHost : panelHost;
    const stops = [...host.querySelectorAll<HTMLElement>(TAB_STOPS)].filter(
      (n) => n.getClientRects().length > 0,
    );
    const first = stops[0];
    const last = stops[stops.length - 1];
    if (!first || !last) return;
    const at = doc.activeElement;
    const inside = at !== null && host.contains(at);
    if (!inside && at !== null && at !== doc.body) return;
    if (e.shiftKey && (!inside || at === first)) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && (!inside || at === last)) {
      e.preventDefault();
      first.focus();
    }
  };

  const onKey = (e: KeyboardEvent): void => {
    if (disposed) return;
    if (e.key === 'Tab' && (phase === 'select' || phase === 'panel')) {
      trapTab(e);
      return;
    }
    if (phase === 'gate') {
      if (['Shift', 'Control', 'Alt', 'Meta', 'Tab'].includes(e.key)) return;
      e.preventDefault();
      startFromGate();
      return;
    }
    if (e.key === 'Escape' && (phase === 'select' || phase === 'panel')) {
      e.preventDefault();
      if (settingsView?.confirming()) settingsView.cancelConfirm();
      else openMenu();
      return;
    }
    if (phase === 'menu' && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      const buttons = [...menu.querySelectorAll<HTMLButtonElement>('button')];
      const at = buttons.indexOf(doc.activeElement as HTMLButtonElement);
      const step = e.key === 'ArrowDown' ? 1 : -1;
      buttons[(at + step + buttons.length) % buttons.length]?.focus();
      e.preventDefault();
    }
  };
  win.addEventListener('keydown', onKey);
  // A click anywhere on the gate also begins (the button is the visible target).
  veil.addEventListener('click', (e) => {
    if (phase === 'gate' && e.target === veil) startFromGate();
  });

  const unsubscribe = options.progress.onChange(() => {
    drawSaveWarn();
    if (phase === 'menu') drawMenu();
    select?.refresh();
  });
  void options.catalog.then(
    (entries) => {
      if (disposed) return;
      catalog = entries;
      select?.refresh();
    },
    () => undefined,
  );

  goto('gate');
  begin.focus();

  return {
    element,
    backdrop,
    phase: () => phase,
    openMenu,
    openSelect,
    model,
    dispose() {
      if (disposed) return;
      disposed = true;
      unsubscribe();
      win.removeEventListener('keydown', onKey);
      historyCard?.close();
      select?.dispose();
      dropSettings();
      element.remove();
    },
  };
}
