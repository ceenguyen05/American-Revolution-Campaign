/**
 * The main build's front door (UI-02a), a lazy chunk loaded from src/main.ts so the main chunk
 * does not grow. It joins the title screen, the mission select, the audio host and the shared
 * mission boot (src/app/mission-boot.ts); it lives outside src/ui because it touches gameplay
 * through the mission boot (ADR 0005 s7).
 *
 *   no query        title screen: "Click to begin" starts the title music, then the menu.
 *   ?mission=<id>   skips the title and starts that mission (any mission with data).
 *
 * Play on the mission select starts the mission in the same page: the title and its music fade
 * out and the shared boot takes over (the same audio host carries on). The outcome screen's
 * "Return to title" reloads the page.
 *
 * Saves (UI-03, ADR 0016 D-32): progress and the in-progress record live in the save service
 * (IndexedDB behind `SaveStore`, src/core/save). Every checkpoint is saved; the mission ending
 * records the run and clears the record. Continue on the title resumes the mission at its last
 * checkpoint, else opens the next unlocked mission. `?mission=<id>&resume=1` resumes from the
 * save; Retry after a fail and Restart Mission reload the page this way (Restart without
 * `resume`, after clearing the record).
 *
 * Character select (new game): the first time Campaign is opened on a fresh profile, a lazy screen
 * (src/ui/front/character-select.ts) asks man or woman for the missions whose role is
 * `sex: 'choice'` and the save writer stores it (`SaveData.sexPick`). A mission of that kind with
 * no pick on record (an older save) asks first when Play is pressed.
 *
 * Before the reveal (UI-13) the loading screen waits for the dressed crowd (`muster.ts`), with the
 * line "Mustering the men"; the wait is bounded and a failure never blocks the mission.
 *
 * A failed start (UI-10, src/app/mission-start.ts) is logged, the loading screen comes down, the
 * title menu returns and a notice with Retry and Back goes up; after a failed boot the next start
 * is a page load, since the half-built scene cannot be torn down.
 */
import type { AudioHost, AudioProbe } from '../audio';
import type { GraphicsChoice, GraphicsService } from '../core/capabilities/graphics';
import type { Engine } from '../core/engine';
import { leavePage } from '../core/leave-page';
import type { SaveService } from '../core/save';
import { GAME_TITLE, versionLabel } from '../core/version';
import type { MissionDef } from '../missions/schema';
import { choiceMissionIds, pickLabel, unpickedIds } from '../ui/front/character-model';
import type { BindingTable } from '../ui/front/text-utils';
import { CAPTION_SCALE } from '../ui/settings/settings-model';
import type { CatalogInfo, ProgressSource, SelectModel } from '../ui/menu';
import type { TitleScreenHandle } from '../ui/title';
import { bootMission } from './mission-boot';
import { startGuarded } from './mission-start';
import { nextReleased } from './next-mission';
import {
  DRESSED_FROM_START,
  DRESSED_MUSTER_MS,
  awaitMuster,
  crowdReadiness,
  musterTimeoutFrom,
} from './muster';
import { createSaveProgress, wireMissionSaves } from './save-wire';

/** What `window.__title` gives a playtest. */
export interface TitleProbe {
  phase(): string;
  model(): SelectModel;
  /** Music state (the title cue and where it came from); null with `?audio=0`. */
  music(): AudioProbe['music'] | null;
  /** Progress the select reads. */
  progress: ProgressSource;
  /** The save service behind progress and Continue (`flush()` waits for pending writes). */
  saves: SaveService;
  /** The harbour backdrop: frames drawn so far (0 if it could not start). */
  harbourFrames(): number;
}

declare global {
  interface Window {
    __title?: TitleProbe;
  }
}

/** Load-phase timeline for profiling: `performance.getEntriesByName('arc:...')`; costs nothing. */
const phase = (name: string): void => {
  try {
    performance.mark(`arc:${name}`);
  } catch {
    // No User Timing here.
  }
};

const isMissionDef = (v: unknown): v is MissionDef => {
  const m = v as Partial<MissionDef> | null;
  return (
    !!m &&
    typeof m === 'object' &&
    typeof m.id === 'string' &&
    typeof m.order === 'number' &&
    Array.isArray(m.outcomes) &&
    typeof m.date === 'object' &&
    typeof m.role === 'object'
  );
};

/** Every mission that has data, from src/missions/data (a lazy chunk), by id. */
async function loadMissions(): Promise<Map<string, MissionDef>> {
  try {
    const mod = (await import('../missions/data')) as Record<string, unknown>;
    const found = new Map<string, MissionDef>();
    for (const value of Object.values(mod)) if (isMissionDef(value)) found.set(value.id, value);
    return found;
  } catch {
    return new Map();
  }
}

const catalogOf = (defs: ReadonlyMap<string, MissionDef>): CatalogInfo[] =>
  [...defs.values()].map((m) => ({
    id: m.id,
    title: m.title,
    dateLabel: m.date.label,
    place: m.place.name,
    roleTitle: m.role.title,
    outcomeCount: m.outcomes.length,
    historyNotes: m.historyNotes,
  }));

export async function startMainApp(
  engine: Engine,
  root: HTMLElement | null,
  graphics: Promise<GraphicsChoice>,
  graphicsService?: Promise<GraphicsService>,
): Promise<void> {
  // The development route (`?scene=test`) has its own scene; the title stays out of it.
  if (!root || engine.flags.scene === 'test') return;
  const search = location.search;
  const params = new URLSearchParams(search);
  const audioModule = import('../audio');
  const missions = loadMissions();
  let choiceIds: string[] = [];
  void missions.then((m) => (choiceIds = choiceMissionIds(m.values())));
  // Saves: loaded before the title draws so Continue is right at once. The interim sessionStorage
  // progress of UI-02a is migrated on the first load.
  const saveModule = await import('../core/save');
  const saves = saveModule.createSaveService({
    store: saveModule.createDefaultSaveStore(),
    legacy: typeof sessionStorage === 'undefined' ? null : sessionStorage,
  });
  await saves.load();
  const progress = createSaveProgress(saves);
  const [{ getSettings }, wire, service] = await Promise.all([
    import('../ui/settings'),
    import('./settings-wire'),
    graphicsService ?? Promise.resolve(null),
  ]);
  const settings = getSettings();
  wire.wireHudSettings(settings);
  wire.wireDisplaySettings(settings);

  // One audio host for the page (none with `?audio=0`). It is created once the graphics gate
  // has chosen the preset, and is handed on to the mission.
  const hostReady: Promise<AudioHost | null> =
    params.get('audio') !== '0'
      ? Promise.all([audioModule, graphics]).then(([m, choice]) => {
          const created = m.createAudioHost({ enabled: true, lowQuality: choice.preset === 'low' });
          wire.wireAudioSettings(settings, created);
          return created;
        })
      : Promise.resolve(null);

  let title: TitleScreenHandle | null = null;
  let stopHarbour: (() => void) | null = null;
  let harbourFrames = (): number => 0;

  /** The page's own address for a mission: the same switches, `?mission=id`, `resume=1` if asked. */
  const missionUrl = (id: string, resume: boolean): string => {
    const next = new URLSearchParams(search);
    next.set('mission', id);
    next.delete('resume');
    next.delete('view');
    if (resume) next.set('resume', '1');
    return `${location.pathname}?${next.toString()}`;
  };
  /** The page's own address with the title opened straight onto the campaign list. */
  const campaignUrl = (): string => {
    const next = new URLSearchParams(search);
    for (const k of ['mission', 'resume']) next.delete(k);
    next.set('view', 'campaign');
    return `${location.pathname}?${next.toString()}`;
  };
  /** Leaves for another page once every save write has been tried. */
  const leaveTo = (url: string): void => {
    void saves.flush().finally(() => leavePage(url));
  };

  /** True once a mission boot has begun and failed: its scene is still in the page. */
  let dirty = false;

  const startMission = async (id: string, resume = false): Promise<void> => {
    // A failed boot leaves its scene behind, so the next start is a clean page load.
    if (dirty) {
      leaveTo(missionUrl(id, resume));
      return;
    }
    let booting = false;
    let current: MissionDef | null = null;
    let checkpoint: Parameters<typeof bootMission>[0]['resume'];
    let cannotDraw = false;
    await startGuarded<MissionDef>(id, resume, {
      prepare: async (missionId, wantResume) => {
        // A browser with no way to draw 3D stops here: the boot could only fail.
        const { canDraw } = await import('./draw-support');
        const { backend } = service ? service.choice : await graphics;
        if (!(await canDraw(backend))) {
          cannotDraw = true;
          throw new Error('this browser offers neither WebGL2 nor a WebGPU adapter');
        }
        const def = (await missions).get(missionId);
        if (!def) throw new Error(`no mission data for ${missionId}`);
        current = def;
        // Resume from the saved checkpoint, or start over (which drops that mission's record).
        const saved = saves.inProgress();
        checkpoint = wantResume && saved?.missionId === missionId ? saved.checkpoint : undefined;
        if (!checkpoint && saved?.missionId === missionId) saves.clearInProgress();
        return def;
      },
      showLoading: async (def) => {
        const host = await hostReady;
        host?.music.stop(900);
        // The loading screen (a fact from the research at a time) goes up before the title leaves,
        // and comes down once the mission is running. `?loadingHold=ms` keeps it up longer.
        const hold = Number(params.get('loadingHold') ?? 0);
        return import('../ui/front/loading').then((m) =>
          m.showLoadingScreen({
            mission: { title: def.title, dateLabel: def.date.label, place: def.place.name },
            holdMs: Number.isFinite(hold) ? Math.min(30_000, Math.max(0, hold)) : 0,
          }),
        );
      },
      // ART-26: the starter and this mission's packs, behind the loading screen (a lazy chunk).
      // Off under automation unless `?packs=1`: the tests serve the packs on demand.
      fetchPacks: async (def, loading) => {
        if (engine.flags.test && params.get('packs') !== '1') return;
        // The scene chunk loads alongside the downloads, so a chunk that cannot be had fails the
        // start at once instead of after the packs (the boot's own import then reports it).
        const scene = import('../gameplay/player/test-scene');
        const { prepareMissionPacks } = await import('./mission-packs');
        const packs = prepareMissionPacks(def, {
          graphics: service ? service.choice : await graphics,
          setStatus: (text) => loading.setStatus?.(text),
          log: (message, detail) => console.error(message, detail),
        });
        packs.catch(() => undefined);
        await Promise.all([scene, packs]);
        phase('packs-done');
      },
      boot: async (def) => {
        phase('boot-start');
        booting = true;
        const host = await hostReady;
        stopHarbour?.();
        title?.dispose();
        title = null;
        const missionSaves = wireMissionSaves(engine, saves, def);
        const next = nextReleased((await missions).values(), def, saves.campaign().sexPick);
        // The page's own search carries the playtest switches (skipIntro, audio, hud, ...).
        await bootMission({
          engine,
          root,
          mission: def,
          // The service's choice, not the one from boot: a preset picked in Settings counts now.
          graphics: service ? Promise.resolve(service.choice) : graphics,
          graphicsService: service,
          search,
          // E-24: the clock holds until the loading screen is down (see `reveal` below).
          holdUntilReveal: true,
          // D-31: players get the `window.__mission` probe only with `?test=1`.
          probe: engine.flags.test,
          // How to Play and the content notice on the pause menu (a lazy chunk).
          openFront: (frontId, parent, ctx) =>
            import('../ui/front').then((m) => m.openFrontScreen(frontId, parent, ctx)),
          // Settings > Character on the pause menu: a change counts from the next mission.
          character: {
            label: characterLabel,
            available: () => choiceIds.length > 0,
            hint: 'Counts from the next mission that asks. This one keeps its look.',
            change: (done, parent) => changeCharacter(parent, done),
          },
          ...(host ? { audioHost: host } : {}),
          ...(checkpoint
            ? { resume: checkpoint, onResumeFailed: () => saves.clearInProgress() }
            : {}),
          // Restart Mission: a full restart from the intro, with the record cleared.
          onRestart: () => {
            saves.clearInProgress();
            leaveTo(missionUrl(id, false));
          },
          onQuit: () => leaveTo(location.pathname),
          hasCheckpoint: () => saves.inProgress()?.missionId === id,
          outcomeActions: [
            {
              // After a fail: the last checkpoint if there is one, else the start.
              label: 'Retry',
              onlyFor: ['fail'],
              onSelect: () => {
                const cp = missionSaves.lastCheckpoint();
                if (cp) saves.saveCheckpoint(cp);
                leaveTo(missionUrl(id, cp !== null));
              },
            },
            ...(next
              ? [
                  {
                    // The next released mission, only once this one is passed.
                    label: 'Next mission',
                    onlyFor: ['pass'] as const,
                    onSelect: () =>
                      leaveTo(next.needsPick ? campaignUrl() : missionUrl(next.id, false)),
                  },
                ]
              : []),
            { label: 'Campaign', onSelect: () => leaveTo(campaignUrl()) },
            { label: 'Return to title', onSelect: () => leaveTo(location.pathname) },
          ],
        });
        phase('boot-done');
      },
      // UI-13: the loading screen stays up until the dressed crowd is ready (bounded, never fatal).
      muster: async (def, loading) => {
        const timeoutMs =
          musterTimeoutFrom(search) ??
          (DRESSED_FROM_START.has(def.id) ? DRESSED_MUSTER_MS : undefined);
        const outcome = await awaitMuster({
          ready: crowdReadiness(engine),
          setStatus: (text) => loading.setStatus?.(text),
          // A slow crowd is not a fault: the mission starts anyway, so this is a warning only.
          log: (message, detail) => console.warn(message, detail),
          ...(timeoutMs !== undefined ? { timeoutMs } : {}),
        });
        phase(`muster-${outcome}`);
      },
      // E-24: the intro clock waited behind the loading screen; start it now.
      reveal: () => {
        if (engine.hasCommand('render')) engine.command('render', 'throttle', 0);
        if (engine.hasCommand('mission.reveal')) engine.command('mission.reveal');
        // ART-26: the rest of the packs, one at a time, once the mission is on screen.
        const started = current;
        if (started && (!engine.flags.test || params.get('packs') === '1'))
          void Promise.all([import('./mission-packs'), service ? service.choice : graphics]).then(
            ([m, choice]) => m.startBackgroundPacks(choice, started),
          );
      },
      recover: async () => {
        if (booting) {
          // Drop what the boot built; its scene cannot be torn down, so the next start reloads.
          dirty = true;
          try {
            if (engine.hasCommand('mission.unload')) engine.command('mission.unload');
          } catch {
            // Nothing was loaded.
          }
          engine.stop();
          delete window.__mission;
        }
        // A title that never left (the failure came before the boot) only needs its menu back.
        if (title) title.openMenu();
        else await openTitle(true);
      },
      notify: async (retry) => {
        const parent = title?.element ?? root;
        const { showStartFailed, showCannotDraw } = await import('../ui/front/start-failed');
        if (cannotDraw) showCannotDraw(parent);
        else showStartFailed(parent, { onRetry: retry });
      },
      retry: (missionId, wantResume) => leaveTo(missionUrl(missionId, wantResume)),
      log: (message, error) => console.error(message, error),
    });
  };

  // The key bindings the title's How to Play shows: the defaults with the player's saved changes.
  const currentBinds = (): BindingTable => wire.keybindsFrom(settings);

  /** The ids of the missions whose role is the player's to pick, with no pick on record yet. */
  const unpicked = async (): Promise<string[]> =>
    unpickedIds(choiceMissionIds((await missions).values()), saves.campaign().sexPick);
  /** Shows the character select over `parent`; the pick is saved for `ids`, then `proceed` runs. */
  const askCharacter = async (
    parent: HTMLElement,
    ids: readonly string[],
    proceed: () => void,
  ): Promise<void> => {
    const { showCharacterSelect } = await import('../ui/front/character-select');
    showCharacterSelect(parent, {
      scale: () => CAPTION_SCALE[settings.get().captionSize],
      onConfirm: (sex) => {
        saves.setSexPick(ids, sex);
        proceed();
      },
    });
  };

  const characterLabel = (): string => pickLabel(choiceIds, saves.campaign().sexPick);
  /** Settings > Character: the picker over `parent`, with the current pick checked; Save stores it. */
  const changeCharacter = (parent: HTMLElement, done: () => void): void => {
    if (choiceIds.length === 0) return;
    const current = choiceIds.map((id) => saves.campaign().sexPick[id]).find(Boolean);
    void import('../ui/front/character-select').then(({ showCharacterSelect }) =>
      showCharacterSelect(parent, {
        scale: () => CAPTION_SCALE[settings.get().captionSize],
        current: current ?? null,
        confirmLabel: 'Save',
        onConfirm: (sex) => {
          saves.setSexPick(choiceIds, sex);
          done();
        },
      }),
    );
  };

  /**
   * The 3D HMS Somerset over the 2D harbour (a lazy chunk). Off for software rendering, under
   * automation unless `?titleship=1`, and with `?titleship=0`. Any failure leaves the drawn ship.
   */
  const startShipOverlay = async (
    backdrop: HTMLElement,
    harbour: { seconds(): number; setShip(visible: boolean): void },
  ): Promise<void> => {
    const flag = params.get('titleship');
    if (flag === '0' || (flag !== '1' && navigator.webdriver)) return;
    const choice = await graphics;
    if (choice.forceScale !== null && flag !== '1') return;
    const [{ startTitleShip }, { getPackLoader }, { BOSTON_HARBOUR, driftAt }] = await Promise.all([
      import('../level/title-ship'),
      import('../core/assets/pack-loader'),
      import('../ui/title'),
    ]);
    // The title this ship belongs to: if it has been closed (a mission started) or replaced
    // by the time the chunks arrive, there is nothing to draw on.
    const owner = title;
    if (!owner) return;
    const shipCanvas = document.createElement('canvas');
    shipCanvas.dataset['testid'] = 'title-ship';
    backdrop.append(shipCanvas);
    const ship = await startTitleShip({
      canvas: shipCanvas,
      packs: getPackLoader(),
      backend: choice.backend,
      pan: () => driftAt(BOSTON_HARBOUR, harbour.seconds()) * 2 * 1.08,
      // The page attribute covers both the Settings switch and the system setting.
      calm: () => document.documentElement.getAttribute('data-arc-reduce-motion') === 'true',
    });
    if (!ship || title !== owner) {
      ship?.dispose();
      shipCanvas.remove();
      return;
    }
    harbour.setShip(false);
    const stopFlat = stopHarbour;
    stopHarbour = () => {
      ship.dispose();
      stopFlat?.();
    };
  };

  /** Builds the title over the page. `recovered`: a mission start failed, so it opens on the menu. */
  const openTitle = async (recovered = false): Promise<void> => {
    // ART-26: the starter pack streams in behind the title (low priority), so Play is quick.
    if (!engine.flags.test || params.get('packs') === '1')
      void Promise.all([import('./mission-packs'), service ? service.choice : graphics])
        .then(([m, choice]) => m.warmStarter(choice))
        .catch(() => undefined);
    const [{ createTitleScreen, startHarbour }, host] = await Promise.all([
      import('../ui/title'),
      hostReady,
    ]);
    title = createTitleScreen(root, {
      title: GAME_TITLE,
      version: versionLabel(),
      progress,
      saveProblem: () => saves.health().problem,
      catalog: missions.then(catalogOf),
      settings: {
        settings,
        graphics: service ? wire.graphicsControl(service) : null,
        difficulty: wire.difficultyControl(engine),
        controls: wire.controlsControl(settings),
        clearDownloaded: wire.clearDownloadedMissions,
        character: {
          label: characterLabel,
          available: () => choiceIds.length > 0,
          change: (done) => {
            if (title) changeCharacter(title.element, done);
          },
        },
      },
      front: { bindings: currentBinds, noticeFlag: params.get('notice') },
      onBegin: () => {
        if (!host) return;
        // The click that began is the gesture: open the audio context now, then ask for the
        // title cue. It waits, however long, if the browser still holds audio back.
        host.backend.unlock();
        host.music.play('title', { source: 'title', pendingMs: Infinity });
      },
      inProgress: () => {
        const r = saves.inProgress();
        return r ? { missionId: r.missionId, checkpointId: r.checkpointId } : null;
      },
      beforeCampaign: (proceed, parent) => {
        // New game only: no run on record and a pick still due. Back returns to the menu.
        void (async () => {
          const due = await unpicked();
          if (due.length === 0 || saves.campaign().lastMissionId || saves.inProgress()) {
            proceed();
            return;
          }
          await askCharacter(parent, due, proceed);
        })().catch(() => proceed());
      },
      onPlay: (id, opts) => {
        const resume = opts?.resume === true;
        void (async () => {
          const def = (await missions).get(id);
          if (!resume && def?.role.sex === 'choice' && saves.campaign().sexPick[id] === undefined) {
            const due = await unpicked();
            if (due.length > 0 && title) {
              await askCharacter(title.element, due, () => void startMission(id, false));
              return;
            }
          }
          await startMission(id, resume);
        })().catch(() => void startMission(id, resume));
      },
    });
    document.title = GAME_TITLE;

    const canvas = document.createElement('canvas');
    canvas.dataset['testid'] = 'title-canvas';
    title.backdrop.append(canvas);
    const harbour = startHarbour({ canvas });
    if (harbour) {
      canvas.dataset['live'] = 'true';
      stopHarbour = () => harbour.dispose();
      harbourFrames = () => harbour.frames();
      void startShipOverlay(title.backdrop, harbour);
    } else canvas.remove();

    window.__title = {
      phase: () => title?.phase() ?? 'closed',
      model: () => {
        if (!title) throw new Error('the title screen is closed');
        return title.model();
      },
      music: () => (host ? host.music.probe() : null),
      progress,
      saves,
      harbourFrames: () => harbourFrames(),
    };
    if (params.get('view') === 'campaign' && !recovered) {
      // After the catalog lands, so the list knows what is playable and focuses Play.
      const shown = title;
      void missions.then(() => setTimeout(() => shown.openSelect(), 0));
    } else if (recovered) {
      title.openMenu();
      host?.music.play('title', { source: 'title', pendingMs: Infinity });
    }
  };

  const wanted = params.get('mission');
  if (wanted && /^[a-z0-9-]{1,64}$/.test(wanted)) {
    await startMission(wanted, params.get('resume') === '1');
    return;
  }

  await openTitle();
}
