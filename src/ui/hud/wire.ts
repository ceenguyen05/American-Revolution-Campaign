/**
 * Puts the HUD on a running engine (UI-04): reads the player's heading and musket from the
 * scene, gates the HUD on the control locks and the mission phase, listens to the `weapon.*`
 * events for short notices, and adds the "HUD" debug panel and a `hud` state section.
 *
 * Gate: hidden while the mission holds the player (cutscene, card, stage load: the
 * `mission` control lock), while a choice card is open (bullet time), and once the mission
 * has ended. Query switch: `?hud=0` leaves the HUD out (for perf comparisons).
 */
import type { Engine } from '../../core/engine';
import type { BayonetLike, MusketLike } from './ammo-model';
import {
  clearHudMeters,
  getHudCaptions,
  getHudElements,
  registerHud,
  setHudElements,
  setHudMeter,
} from './api';
import { createHud, type HudHandle } from './hud';
import { BLOCKED_CUE_MS, blockedCue, CueLimiter, noticeFor } from './ammo-model';
import { windName } from './compass-model';
import { ELEMENT_KEYS, type HudGate } from './visibility-model';

/** The part of the player test scene the HUD reads. */
export interface HudScene {
  readonly player: {
    readonly pose: { readonly heading: number; readonly x: number; readonly z: number };
  };
  readonly musket: {
    readonly musket: MusketLike;
    /** E-20: false for a weaponless role (the ammunition block hides). */
    readonly armed?: boolean;
    /** E-24: the role carries a bayonet and the piece takes one. */
    readonly bayonetAvailable?: boolean;
    readonly bayonet?: { readonly phase: BayonetLike['phase'] };
  };
}

/** How often the mission phase is looked up, in real milliseconds. */
const PHASE_POLL_MS = 250;

/** `window.__hud` under `?test=1`: the Settings API and the handle, for playtests. */
export interface HudTestHook {
  setElements: typeof setHudElements;
  elements: typeof getHudElements;
  setMeter: typeof setHudMeter;
  clearMeters: typeof clearHudMeters;
  readonly handle: HudHandle;
}

declare global {
  interface Window {
    __hud?: HudTestHook;
  }
}

export interface AttachedHud {
  readonly hud: HudHandle;
  dispose(): void;
}

const attached = new WeakMap<Engine, AttachedHud>();

/**
 * Null when `?hud=0` asked for no HUD. One HUD per engine: a second call returns the first
 * (the player test scene attaches it, and the thin mission build asks for the handle).
 */
export function attachHud(engine: Engine, root: HTMLElement, scene: HudScene): AttachedHud | null {
  const params = new URLSearchParams(location.search);
  if (params.get('hud') === '0') return null;
  const existing = attached.get(engine);
  if (existing) return existing;

  let playing = true;
  let sincePoll = PHASE_POLL_MS;
  const pollPhase = (dtMs: number): void => {
    sincePoll += dtMs;
    if (sincePoll < PHASE_POLL_MS) return;
    sincePoll = 0;
    if (!engine.hasCommand('mission.summary')) {
      playing = true;
      return;
    }
    const s = engine.command('mission.summary') as { phase?: string } | null;
    playing = !s || s.phase !== 'ended';
  };
  // The blocked-fire cue: one line per 2 s of real time, whatever the pull rate.
  const cues = new CueLimiter();
  const gate: HudGate = { free: true, choosing: false, playing: true, armed: true };
  let armed = scene.musket.armed !== false;
  const readGate = (): HudGate => {
    const c = engine.controls;
    // A fire-only lock (the saddle, a boat seat, a weapon lock) is not a loss of control: the
    // compass and the objective stay up; only the ammunition block goes.
    gate.free = !c.moveLocked;
    gate.choosing = engine.time.choiceFrozen;
    gate.playing = playing;
    gate.armed = armed && !c.fireLocked;
    return gate;
  };

  const hud = createHud(root, {
    heading: () => scene.player.pose.heading,
    position: () => scene.player.pose,
    musket: () => scene.musket.musket,
    bayonet: () =>
      scene.musket.bayonet
        ? { available: scene.musket.bayonetAvailable === true, phase: scene.musket.bayonet.phase }
        : null,
    gate: readGate,
    elements: getHudElements(),
  });
  hud.setCaptions(getHudCaptions());
  registerHud(hud);

  const removers: Array<() => void> = [
    () => registerHud(null),
    engine.addFrameSystem('hud', (_alpha, time) => {
      const dtMs = time.realDt * 1000;
      cues.tick(dtMs);
      pollPhase(dtMs);
      hud.update(dtMs);
    }),
    // The end of the mission hides the HUD at once, not at the next phase poll (the choice that
    // ends it frees the controls in the same step).
    engine.bus.on('mission.ended', () => {
      playing = false;
      sincePoll = 0;
    }),
    // E-21b meters (thirst, heat): the mission UI forwards them too; the bus covers a mission
    // started without it (the player test scene). The same reading twice changes nothing.
    engine.bus.on('mission.meter', (e) => setHudMeter(e.id, e.label, e.value)),
    engine.bus.on('weapon.interrupted', (e) => hud.notice(noticeFor('weapon.interrupted', e))),
    // E-20: a weaponless role shows no ammunition block (and no musket prompts).
    engine.bus.on('weapon.armed', (e) => {
      armed = e.armed;
    }),
    engine.bus.on('weapon.noRounds', () => hud.notice(noticeFor('weapon.noRounds'))),
    engine.bus.on('npc.playerHit', () => hud.hit()),
    // A pull (or a load) the mission's weapon lock dropped: say why, quietly, now and then.
    engine.bus.on('weapon.blocked', (e) => {
      if (cues.take()) hud.notice(blockedCue(e.reason), BLOCKED_CUE_MS);
    }),
    engine.addStateSection('hud', () => ({
      visible: hud.visible(),
      elements: hud.elements(),
      shown: hud.shown(),
      heading: hud.headingShown(),
      ammo: hud.ammoShown(),
      meters: hud.metersShown(),
      stats: hud.stats(),
    })),
    engine.debug.register('HUD', (ui) => {
      ui.toggle(
        'HUD on (H)',
        () => hud.visible(),
        (v) => hud.setVisible(v),
      );
      for (const key of ELEMENT_KEYS) {
        ui.toggle(
          key,
          () => hud.elements()[key],
          (v) => hud.setElements({ [key]: v }),
        );
      }
      ui.text('showing', () => ELEMENT_KEYS.filter((k) => hud.shown()[k]).join(', ') || 'nothing');
      ui.text('gate', () => {
        const g = readGate();
        return `free ${g.free}, choosing ${g.choosing}, playing ${g.playing}`;
      });
      ui.text('heading', () => `${hud.headingShown()} deg ${windName(hud.headingShown())}`);
      ui.text('ammo', () => {
        const a = hud.ammoShown();
        return a ? `${a.rounds} rounds, ${a.status}${a.step ? ` (${a.step})` : ''}` : '-';
      });
      ui.number('reload %', () => Math.round((hud.ammoShown()?.progress ?? 0) * 100));
      ui.text(
        'meters',
        () =>
          hud
            .metersShown()
            .map((m) => m.text)
            .join('; ') || '-',
      );
      ui.button('test meter 0.5', () => setHudMeter('test', 'Thirst', 0.5));
      ui.button('test meter 0.9', () => setHudMeter('test', 'Thirst', 0.9));
      ui.button('clear meters', () => clearHudMeters());
      ui.text('DOM writes', () => {
        const s = hud.stats();
        return `${s.domWrites} in ${s.updates} updates`;
      });
      ui.button('test hold-fire cue', () => hud.notice(blockedCue('fire-lock'), BLOCKED_CUE_MS));
      ui.button('test notice', () => hud.notice('Reload broken off'));
      ui.button('test hit flash', () => hud.hit());
    }),
  ];

  if (engine.flags.test)
    window.__hud = {
      setElements: setHudElements,
      elements: getHudElements,
      setMeter: setHudMeter,
      clearMeters: clearHudMeters,
      handle: hud,
    };

  const result: AttachedHud = {
    hud,
    dispose: () => {
      attached.delete(engine);
      if (window.__hud?.handle === hud) delete window.__hud;
      for (const r of removers.splice(0).reverse()) r();
      clearHudMeters();
      hud.dispose();
    },
  };
  attached.set(engine, result);
  return result;
}
