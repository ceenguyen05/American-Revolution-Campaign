/**
 * Shared mission boot. One sequence for every build that starts a mission: the thin
 * single-mission build (tools/mission-build/entry.ts) and the main build (the title screen's
 * Play, `?mission=<id>`).
 *
 *   graphics choice -> test scene and player -> mission commands -> mission UI, audio host and
 *   mission audio, HUD -> `mission.load` (the intro starts inside it) -> `window.__mission`.
 *
 * It lives in src/app, outside src/ui, because it joins UI, audio and gameplay (ADR 0005 s7:
 * src/ui may not import gameplay). Everything heavy is a lazy chunk. Query switches read from
 * `options.search`: `skipIntro=1`, `stubUi=1`, `audio=0`, `hud=0`, `captionSpeed=N`.
 */
import type { Engine } from '../core/engine';
import { leavePage } from '../core/leave-page';
import type { GraphicsChoice, GraphicsService } from '../core/capabilities/graphics';
import type { CheckpointData } from '../missions/runtime-api';
import type { CaptionLine, MissionDef } from '../missions/schema';
import type { InputDevice } from '../gameplay/player/input';
import type { AudioHost, AudioProbe, MissionAudio } from '../audio';
import type { AttachedHud, HudScene } from '../ui/hud';
import type { FrontContext } from '../ui/front';
import type { PauseMenuOptions } from '../ui/pause/pause-view';
import type { MissionUiHandle, OutcomeAction } from '../ui/mission';
import { setCaptionFeed } from '../gameplay/speech/feed';

/** View of the running mission for playtests: the thin build always, the main build with `?test=1`. */
export interface MissionProbe {
  readonly id: string;
  /** Phase, stage, clock, open choice, flags, objectives (same object as `__game.mission.summary()`). */
  summary(): unknown;
  /** The open choice card (`{ node, options, timer }`), or null. */
  choice(): unknown;
  /** Answers the open choice (null = hesitate). */
  choose(option: string | null): void;
  /** Final result once the mission ended, else null. */
  result(): unknown;
  /** The real mission UI (null with `?stubUi=1`); lets a playtest drive captions and cards directly. */
  readonly ui: MissionUiHandle | null;
  /** What the audio system was asked to play (null with `?audio=0`); no real sound is needed. */
  audio(): AudioProbe | null;
  /** The bindings the player's input device holds now (action id to input codes), or null without one. */
  keybinds(): Record<string, readonly string[]> | null;
  /** True while any input bound to the action is held (false without an input device). */
  held(action: string): boolean;
  /**
   * Test aid: shows the named cutscene's camera frozen at `seconds` (no script runs); false when
   * there is no level or no such cutscene. `endCutscenePreview` hands the camera back.
   */
  previewCutscene(id: string, seconds?: number): boolean;
  endCutscenePreview(): void;
  /** The HUD (null with `?hud=0`); `window.__mission.hud.hud` is the handle with `elements()`, `shown()`. */
  readonly hud: AttachedHud | null;
}

declare global {
  interface Window {
    __mission?: MissionProbe;
  }
}

export interface MissionBootOptions {
  engine: Engine;
  /** Where the canvas and the mission overlay go. */
  root: HTMLElement;
  mission: MissionDef;
  /** The graphics gate (E-02): resolves to the preset and backend. */
  graphics: Promise<GraphicsChoice>;
  /** The page's query string (`location.search`). */
  search: string;
  /** An audio host already running (the title screen's), so the AudioContext carries on. */
  audioHost?: AudioHost;
  /** Buttons on the outcome screen. */
  outcomeActions?: readonly OutcomeAction[];
  /** The graphics service, so the pause menu's Settings can change the preset (main build only). */
  graphicsService?: GraphicsService | null;
  /**
   * Opens How to Play and the content notice from the pause menu. The main build supplies it
   * (a lazy chunk with the front-matter text); the thin build does not, and the pause menu
   * then has neither.
   */
  openFront?: (
    id: 'how-to-play' | 'notice',
    parent: HTMLElement,
    ctx: FrontContext,
  ) => Promise<unknown>;
  /** The pause menu's Settings "Character" row (main build only). */
  character?: PauseMenuOptions['character'];
  /** Quit to title from the pause menu; default reloads the page. */
  onQuit?: () => void;
  /**
   * Restart Mission on the pause menu (a full restart from the intro). The main build supplies
   * it; the thin build has no such entry.
   */
  onRestart?: () => void;
  /** Whether quitting from the pause menu keeps a checkpoint to continue from (changes its note). */
  hasCheckpoint?: () => boolean;
  /**
   * UI-03: restore this checkpoint right after the mission loads (Continue, Retry). The intro is
   * skipped. If the restore fails, `onResumeFailed` is called and the mission carries on from its
   * start.
   */
  resume?: CheckpointData;
  onResumeFailed?: () => void;
  /**
   * Installs `window.__mission` (D-31, ADR 0015). Default true, for the thin mission build, which
   * is a test build. The main build passes `engine.flags.test`, so players only get the probe
   * with `?test=1`. The returned probe is the same either way.
   */
  probe?: boolean;
  /**
   * E-24: hold the mission clock, the intro included, until `mission.reveal` (the caller puts a
   * loading screen up and calls it once the screen is down). Default false, so the thin mission
   * build, which has no loading screen, runs at once. The host lets go by itself after 45 s.
   */
  holdUntilReveal?: boolean;
}

const flagOn = (params: URLSearchParams, name: string): boolean =>
  params.has(name) && params.get(name) !== '0';

/** Boots the scene, loads the mission and starts it. Resolves once the mission is running. */
/** Behind the loading screen the scene is drawn at most this often, ms (see RenderSystem). */
const LOAD_FRAME_MS = 250;

export async function bootMission(options: MissionBootOptions): Promise<MissionProbe> {
  const { engine, root, mission: missionDef } = options;
  const params = new URLSearchParams(options.search);
  const skipIntro = flagOn(params, 'skipIntro');
  const stubUi = flagOn(params, 'stubUi');
  const audioOn = params.get('audio') !== '0';
  const hudOn = params.get('hud') !== '0';
  /** `?captionSpeed=8` plays captions 8 times faster (playtests); it wins over the Settings value. */
  const captionSpeedParam = params.get('captionSpeed');
  const captionSpeed = Number(captionSpeedParam ?? '1');
  const captionSpeedFixed = captionSpeedParam !== null;
  const { getSettings } = await import('../ui/settings');
  const settings = getSettings();

  // The scene loads first, then the mission starts, so the clock does not run while it loads.
  const [choice, sceneModule] = await Promise.all([
    options.graphics,
    import('../gameplay/player/test-scene'),
  ]);
  // L-01: a mission whose map has a level layout stands on its own ground and gets its sky,
  // buildings, trees and props behind the loading screen. `?level=0` keeps the generic test scene.
  const levelOn = params.get('level') !== '0';
  const levelModule = levelOn ? await import('../level') : null;
  const prepared = levelModule ? levelModule.prepareLevel(missionDef) : null;
  const scene = await sceneModule.startPlayerTestScene(
    engine,
    root,
    choice,
    prepared && levelModule
      ? { map: prepared.map, sex: await levelModule.playerSexFor(missionDef) }
      : undefined,
  );
  performance.mark('arc:scene-started');
  // The loading screen hides the scene: draw it a few times a second until the reveal (main-app).
  if (options.holdUntilReveal && !engine.flags.test)
    scene.render.setLoadThrottle(
      Math.min(2000, Math.max(0, Number(params.get('loadFrameMs') ?? LOAD_FRAME_MS))),
    );
  const level =
    levelModule && prepared
      ? await levelModule.assembleLevel({
          engine,
          scene,
          mission: missionDef,
          preset: (await import('../core/capabilities/graphics')).effectivePreset(choice),
          layout: prepared.layout,
          root,
          createPrompt: (await import('../ui/prompt/interact-prompt')).createInteractPrompt,
        })
      : null;
  const playerPose = (): { x: number; y: number; z: number; heading: number; pitch: number } =>
    scene.player.pose;

  /** The mission host the audio is attached to; cues are dropped once it is replaced or unloaded. */
  let audioHost: object | null = null;

  const loadUi = async (): Promise<MissionUiHandle | null> => {
    if (stubUi) return null;
    const { createMissionUi } = await import('../ui/mission');
    const speakerNames: Record<string, string> = {};
    for (const g of missionDef.groups) speakerNames[g.id] = g.unit;
    for (const a of missionDef.actors) speakerNames[a.id] = a.name;
    return createMissionUi(root, {
      speakerNames,
      isPaused: () => engine.time.isPaused,
      choiceTimer: () => settings.get().choiceTimer,
      ...(Number.isFinite(captionSpeed) && captionSpeed > 0 ? { captionSpeed } : {}),
      ...(options.outcomeActions ? { outcomeActions: options.outcomeActions } : {}),
      // UI-05: the History Notes card opens from the outcome screen and asks for its music.
      historyNotes: {
        ...missionDef.historyNotes,
        title: missionDef.title,
        dateLabel: missionDef.date.label,
      },
      onHistoryNotes: () => audio?.moment('historyNote'),
    });
  };

  const [commandsModule, ui, audioModule] = await Promise.all([
    import('../gameplay/mission/commands'),
    loadUi(),
    audioOn ? import('../audio') : Promise.resolve(null),
  ]);

  performance.mark('arc:ui-loaded');
  const commands = commandsModule.registerMissionCommands(engine);
  // E-09: silent speech follows the caption UI's own clock, pause and skips.
  if (ui) setCaptionFeed(engine, () => ui.activeCaptions());
  let audio: MissionAudio | null = null;
  if (audioModule) {
    // One backend and one music player for the page; the mission audio shares it.
    const host =
      options.audioHost ??
      audioModule.createAudioHost({ enabled: true, lowQuality: choice.preset === 'low' });
    // The title's host already carries the saved levels; a host made here gets them now.
    if (!options.audioHost) {
      const { wireAudioSettings } = await import('./settings-wire');
      wireAudioSettings(settings, host);
    }
    const summary = (): { stage: string } | null =>
      engine.command('mission.summary') as { stage: string } | null;
    audio = audioModule.createMissionAudio({
      engine,
      def: missionDef,
      host,
      listener: () => playerPose(),
      currentStage: () => summary()?.stage ?? 'start',
      isActive: () => audioHost === null || commands.current() === audioHost,
    });
  }

  // The host reports script sounds and cutscene starts and ends (the intro too: it starts
  // inside mission.load, before the first tick) through the audio hook.
  performance.mark('arc:mission-load');
  const live = audio;
  engine.command('mission.load', missionDef, {
    skipIntro: skipIntro || options.resume !== undefined,
    ...(options.holdUntilReveal ? { holdUntilReveal: true } : {}),
    ...(level ? { observers: level.observers } : {}),
    ...(level?.sexPick ? { sexPick: level.sexPick } : {}),
    ...(ui ? { ui, captions: (lines: CaptionLine[]) => ui.captions(lines) } : {}),
    ...(live
      ? {
          audio: {
            playSound: (s: string, at?: string, loop?: boolean) => live.playSound(s, at, loop),
            stopSound: (s: string) => live.stopSound(s),
            cutsceneStarted: (id: string) => live.startCutscene(id),
            cutsceneEnded: (id: string) => live.endCutscene(id),
          },
        }
      : {}),
  });
  if (live) audioHost = commands.current();
  // Ambient beds of the level (fire, river, woods): started with the level, swapped when a stage
  // brings another layout, dropped when this mission is no longer the current one.
  if (live && level) {
    let playing: readonly { sound: string; at?: string }[] = [];
    const sync = (want: readonly { sound: string; at?: string }[]): void => {
      if (want === playing) return;
      for (const b of playing) live.stopSound(b.sound);
      for (const b of want) live.playSound(b.sound, b.at, true);
      playing = want;
    };
    engine.addFrameSystem('level-beds', () => {
      sync(audioHost === null || commands.current() === audioHost ? level.beds : []);
    });
  }
  if (options.resume) {
    try {
      engine.command('mission.restore', options.resume);
    } catch {
      options.onResumeFailed?.();
    }
  }

  let hud: AttachedHud | null = null;
  if (hudOn) {
    const { attachHud } = await import('../ui/hud');
    hud = attachHud(engine, root, scene as HudScene);
  }

  // Settings that act on the running mission: captions, crouch, HUD switches, then the pause menu.
  const wire = await import('./settings-wire');
  wire.wireHudSettings(settings);
  wire.wireDisplaySettings(settings);
  wire.wireMissionSettings(settings, {
    ui,
    player: scene.player,
    captionSpeedFixed,
  });
  wire.wireBloodSetting(settings, engine);
  // Saved key bindings go to the player's input device now and on every change in Settings.
  wire.wireKeybinds(settings, () => scene.player.input);
  const { attachPause } = await import('./pause-wire');
  attachPause({
    engine,
    root,
    settings,
    graphics: options.graphicsService ? wire.graphicsControl(options.graphicsService) : null,
    difficulty: wire.difficultyControl(engine),
    clearDownloaded: wire.clearDownloadedMissions,
    controls: wire.controlsControl(settings),
    subtitle: missionDef.title,
    // How to Play on the pause menu shows the bindings the player's input device holds now.
    bindings: () => scene.player.input?.keybinds ?? null,
    ...(options.openFront ? { openFront: options.openFront } : {}),
    ...(options.character ? { character: options.character } : {}),
    objectives: () => {
      if (ui) return ui.objectives();
      const sum = engine.command('mission.summary') as {
        objectives?: Record<string, string>;
      } | null;
      return Object.entries(sum?.objectives ?? {}).map(([id, state]) => ({
        id,
        text: id,
        state,
        optional: false,
      }));
    },
    choiceOpen: () => (ui ? ui.currentChoice() !== null : false),
    onQuit: options.onQuit ?? (() => leavePage(location.pathname)),
    ...(options.onRestart ? { onRestart: options.onRestart } : {}),
    ...(options.hasCheckpoint ? { hasCheckpoint: options.hasCheckpoint } : {}),
  });

  const probe: MissionProbe = {
    id: missionDef.id,
    summary: () => engine.command('mission.summary'),
    choice: () => (ui ? ui.currentChoice() : engine.command('mission.choice')),
    choose: (option: string | null) => {
      if (ui) ui.choose(option);
      else void engine.command('mission.choose', option);
    },
    result: () => engine.command('mission.result'),
    ui,
    audio: () => (live ? live.probe() : null),
    keybinds: () => scene.player.input?.keybinds ?? null,
    held: (action: string) =>
      scene.player.input?.held(action as Parameters<InputDevice['held']>[0]) ?? false,
    previewCutscene: (id, seconds = 0) => level?.previewCutscene(id, seconds) ?? false,
    endCutscenePreview: () => level?.endCutscenePreview(),
    hud,
  };
  if (options.probe ?? true) window.__mission = probe;
  return probe;
}
