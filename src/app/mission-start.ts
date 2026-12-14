/**
 * Guarded mission start (UI-10): the sequence behind Play, with every failure caught.
 *
 * Play is fired from the title as `void startMission(...)`, so a throw or a rejection (the mission
 * data, the loading screen, the scene boot, the save wiring) used to be a floating promise: the
 * loading screen could hang, or the player could land back on the title with nothing said. Here
 * any error is logged, the loading screen comes down, the half-built mission is dropped, the
 * title menu comes back and a plain notice with Retry and Back goes up.
 *
 * Pure orchestration over injected steps, so a unit test can drive it without a DOM or a renderer.
 * It imports no UI, gameplay or audio (ADR 0005 s7).
 */

/** The loading screen as the guard sees it. */
export interface StartLoading {
  finish(): Promise<void>;
  /** Changes the loading screen's status line (UI-13: "Mustering the men"). */
  setStatus?(text: string): void;
}

export interface StartSteps<Def> {
  /** Looks the mission up and settles the saved record. Throws when there is no data. */
  prepare(id: string, resume: boolean): Promise<Def>;
  /** Puts the loading screen up. */
  showLoading(def: Def): Promise<StartLoading>;
  /**
   * ART-26: fetches the packs the mission needs behind the loading screen. Optional. A throw is
   * logged and the mission boots with stand-ins (the step bounds its own wait), except an error with
   * `fatal: true` (the mission's own cast is not in yet and the wait ran out): that is a failed
   * start, with the notice and Retry.
   */
  fetchPacks?(def: Def, loading: StartLoading): Promise<void>;
  /** Takes the title down, boots the scene and starts the mission. Resolves once it is running. */
  boot(def: Def, id: string, resume: boolean): Promise<void>;
  /**
   * UI-13: after a good boot and before the reveal, waits for the dressed crowd while the loading
   * screen is still up. Optional. It is never a failure path: a throw or a rejection is logged and
   * the mission is revealed anyway (the step should bound its own wait).
   */
  muster?(def: Def, loading: StartLoading): Promise<void>;
  /**
   * E-24: right after the loading screen is down, releases the held mission clock (the host's
   * `mission.reveal`). Optional; the host also lets go by itself after 45 s.
   */
  reveal?(): void;
  /** After a failure: drops what the boot built and brings the title menu back. */
  recover(): void | Promise<void>;
  /** After a failure: the notice over the title. Retry starts again; Back is the notice's own and leaves the menu showing. */
  notify(retry: () => void): void | Promise<void>;
  /** Retry: a fresh start of the same mission (a page reload, so nothing half-built is reused). */
  retry(id: string, resume: boolean): void;
  /** Written to the console, never shown. */
  log(message: string, error: unknown): void;
}

export type StartResult = { ok: true } | { ok: false; error: unknown };

/** Runs a mission start and never rejects. */
export async function startGuarded<Def>(
  id: string,
  resume: boolean,
  steps: StartSteps<Def>,
): Promise<StartResult> {
  let loading: StartLoading | null = null;
  let started!: Def;
  try {
    const def = await steps.prepare(id, resume);
    started = def;
    loading = await steps.showLoading(def);
    if (steps.fetchPacks) {
      try {
        await steps.fetchPacks(def, loading);
      } catch (error) {
        if ((error as { fatal?: boolean } | null)?.fatal === true) throw error;
        steps.log('The packs were not all fetched; the mission starts anyway.', error);
      }
    }
    await steps.boot(def, id, resume);
  } catch (error) {
    steps.log('The mission could not start.', error);
    await settle(loading, steps);
    try {
      await steps.recover();
    } catch (again) {
      steps.log('Returning to the menu failed.', again);
    }
    try {
      await steps.notify(() => steps.retry(id, resume));
    } catch (again) {
      steps.log('The start notice could not be shown.', again);
    }
    return { ok: false, error };
  }
  if (steps.muster && loading) {
    try {
      await steps.muster(started, loading);
    } catch (error) {
      steps.log('The men were not ready in time; the mission starts anyway.', error);
    }
  }
  await settle(loading, steps);
  try {
    steps.reveal?.();
  } catch (error) {
    steps.log('The mission clock could not be released.', error);
  }
  return { ok: true };
}

/** Takes the loading screen down; a failure there is only logged. */
async function settle<Def>(loading: StartLoading | null, steps: StartSteps<Def>): Promise<void> {
  if (!loading) return;
  try {
    await loading.finish();
  } catch (error) {
    steps.log('The loading screen could not be removed.', error);
  }
}
