/**
 * Test-hook commands for the mission host (`?test=1`, lazy chunk). Playwright loads a
 * mission definition through `__game.mission.load(def)`, so no test content ships in src.
 */
import type { Engine } from '../../core/engine';
import type { CheckpointData, MissionEvent, MissionUi } from '../../missions/runtime-api';
import type { CaptionLine, MissionDef } from '../../missions/schema';
import { validateMission } from '../../missions/validate';
import {
  MissionHost,
  type MissionAudioHook,
  type MissionHostOptions,
  type MissionObservers,
} from './mission-host';

export interface MissionLoadOptions {
  /** Real mission UI (in-process callers such as tools/mission-build); the stub fills the rest. */
  ui?: MissionUi;
  /** Caption player for `playDialogue` (see MissionHostOptions.captions). */
  captions?: (lines: CaptionLine[]) => PromiseLike<void>;
  /**
   * Mission sounds and cutscene starts and ends (see MissionHostOptions.audio). The intro
   * cutscene starts inside `mission.load`, so pass it here rather than after the load.
   */
  audio?: MissionAudioHook;
  /** Level-assembly listeners: environment, markers, cutscenes (L-01, see MissionObservers). */
  observers?: MissionObservers;
  skipIntro?: boolean;
  /**
   * E-24: hold the simulation, the intro clock included, until `mission.reveal`. The caller
   * that puts a loading screen up passes it and calls the command once the screen is down.
   */
  holdUntilReveal?: boolean;
  choiceTimerSeconds?: number | null;
  autoHesitate?: boolean;
  /** E-27: the body picked for a `sex: 'choice'` role. */
  sexPick?: 'male' | 'female';
}

export function registerMissionCommands(engine: Engine): { current(): MissionHost | null } {
  let host: MissionHost | null = null;
  const need = (): MissionHost => {
    if (!host) throw new Error('no mission loaded');
    return host;
  };

  engine.addCommand('mission.load', (def, options) => {
    const m = def as MissionDef;
    const result = validateMission(m);
    if (!result.ok) {
      throw new Error(
        `mission ${m.id} has errors: ${result.errors.map((e) => `${e.path}: ${e.message}`).join('; ')}`,
      );
    }
    host?.dispose();
    const o = (options ?? {}) as MissionLoadOptions;
    const hostOptions: MissionHostOptions = {};
    if (o.skipIntro !== undefined) hostOptions.skipIntro = o.skipIntro;
    if (o.holdUntilReveal !== undefined) hostOptions.holdUntilReveal = o.holdUntilReveal;
    if (o.choiceTimerSeconds !== undefined) hostOptions.choiceTimerSeconds = o.choiceTimerSeconds;
    if (o.autoHesitate !== undefined) hostOptions.autoHesitate = o.autoHesitate;
    if (o.sexPick) hostOptions.sexPick = o.sexPick;
    if (o.ui) hostOptions.ui = o.ui;
    if (o.captions) hostOptions.captions = o.captions;
    if (o.audio) hostOptions.audio = o.audio;
    if (o.observers) hostOptions.observers = o.observers;
    host = new MissionHost(engine, m, hostOptions);
    host.start();
    return host.hostState();
  });
  // E-24: the loading screen is down and the first frame is on screen; the held clock starts.
  // Returns false when no mission is loaded or nothing was held (safe to call always).
  engine.addCommand('mission.reveal', () => host?.reveal() ?? false);
  // E-15: the crowd's wait, askable as soon as a mission is loaded. The `npc` command only
  // appears once the NPC chunk has attached, which a fast boot can beat: the loading screen
  // then lifted on undressed men. Null for a mission without NPCs.
  engine.addCommand('mission.npcReady', (timeoutMs) => {
    const attached = host?.npcReady;
    if (!attached) return null;
    return attached.then(() => {
      if (!engine.hasCommand('npc')) return null;
      return typeof timeoutMs === 'number'
        ? engine.command('npc', 'ready', timeoutMs)
        : engine.command('npc', 'ready');
    });
  });
  engine.addCommand('mission.unload', () => {
    host?.dispose();
    host = null;
  });
  // E-14: a path of the loaded mission by id, any stage (boat routes, patrols).
  engine.addCommand('mission.path', (id) => {
    const def = host?.def;
    if (!def) return null;
    const maps = [def.map, ...(def.stages ?? []).map((s) => s.map)];
    for (const m of maps) {
      const p = m.paths.find((q) => q.id === id);
      if (p) return p;
    }
    return null;
  });
  engine.addCommand('mission.state', () => host?.runtime.state() ?? null);
  // E-27: the player's body and outfit; `mission.sex male|female` picks a body (choice roles).
  engine.addCommand('mission.look', () => need().look);
  engine.addCommand('mission.sex', (sex) => {
    if (sex !== 'male' && sex !== 'female') throw new RangeError('mission.sex: male or female');
    return need().setSex(sex);
  });
  engine.addCommand('mission.summary', () => host?.hostState() ?? null);
  engine.addCommand('mission.inject', (event) => need().push(event as MissionEvent));
  engine.addCommand('mission.choose', (option) => {
    const stub = need().stub;
    if (!stub) throw new Error('mission uses a real UI; answer through it');
    if (!stub.choose((option as string | null | undefined) ?? null)) {
      throw new Error('no choice is open');
    }
  });
  engine.addCommand('mission.choice', () => need().stub?.choice ?? null);
  engine.addCommand('mission.calls', () => [...(need().stub?.calls() ?? [])]);
  engine.addCommand('mission.log', () => [...need().runtime.recentLog()]);
  engine.addCommand('mission.result', () => need().runtime.result);
  engine.addCommand('mission.lastCheckpoint', () => need().runtime.lastCheckpoint);
  engine.addCommand('mission.restore', (cp) => need().runtime.restore(cp as CheckpointData));
  return { current: () => host };
}
