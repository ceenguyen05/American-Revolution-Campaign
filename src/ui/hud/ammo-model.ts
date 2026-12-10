/**
 * Ammo and lock state for the HUD, DOM free (UI-04). Reads the player's musket through the
 * small `MusketLike` shape (the real `Musket` class satisfies it by shape; src/ui does not import gameplay code, ADR 0005 section 7) and turns it into a plain
 * view: rounds left, what the lock is doing, reload progress, and the prompts for a misfire
 * or a tired lock. Equal views compare equal, so the renderer writes only on change.
 */
export type CockState = 'down' | 'half' | 'full';
export type MusketPhase = 'idle' | 'make-ready' | 'lock' | 'hangfire' | 'reload';
export type MisfireKind = 'flash-in-pan' | 'fail-to-spark' | 'hangfire';
/** A reload stage id as the musket names it ('prime', 'ram', ...). Unknown ids show as they are. */
export type ReloadStageId = string;

/** What the HUD reads from the musket each frame (fields of `Musket`). */
export interface MusketLike {
  rounds: number;
  cock: CockState;
  phase: MusketPhase;
  loaded: boolean;
  stage: ReloadStageId | null;
  reloadProgress: number;
  lastMisfire: MisfireKind | null;
  consecutiveMisfires: number;
  flintShots: number;
  shotsSinceClean: number;
  tuning: {
    flintLifeShots: number;
    foulingFreeShots: number;
    foulingPerShot: number;
    foulingCap: number;
    misfiresBeforeDraw: number;
  };
}

/** What the HUD reads of the player's bayonet (E-24): fitted to the role, and the drill's phase. */
export interface BayonetLike {
  available: boolean;
  phase: 'off' | 'fixing' | 'fixed' | 'removing';
}

export const STAGE_LABEL: Readonly<Record<string, string>> = {
  'half-cock': 'Half cock',
  'handle-cartridge': 'Bite the cartridge',
  prime: 'Prime the pan',
  'shut-pan': 'Shut the pan',
  'cast-about': 'Cast about',
  charge: 'Charge',
  'draw-rammer': 'Draw the rammer',
  ram: 'Ram home',
  'return-rammer': 'Return the rammer',
  'check-flint': 'Check the flint',
  'pick-vent': 'Pick the vent',
  'change-flint': 'Change the flint',
  'draw-charge': 'Draw the charge',
};

/** The loading drill in order; remedies are not part of it. */
export const DRILL_ORDER: readonly ReloadStageId[] = [
  'half-cock',
  'handle-cartridge',
  'prime',
  'shut-pan',
  'cast-about',
  'charge',
  'draw-rammer',
  'ram',
  'return-rammer',
];

/** "3 of 9" for a drill stage; null for a remedy such as picking the vent. */
export function drillStep(stage: ReloadStageId | null): string | null {
  if (stage === null) return null;
  const i = DRILL_ORDER.indexOf(stage);
  return i < 0 ? null : `${i + 1} of ${DRILL_ORDER.length}`;
}

export type AmmoTone = 'ready' | 'idle' | 'busy' | 'warn';

export interface HudPrompt {
  /** What happened ("Flash in the pan"). */
  title: string;
  /** The key to press ("R"), or null when nothing can be done yet. */
  key: string | null;
  /** What the key does ("to clear"); with no key, a short instruction. */
  action: string;
}

export interface AmmoView {
  rounds: number;
  /** "Half cock", "Full cock", "Not loaded", "Cocking", "Firing", "Hangfire", "Empty" or the stage. */
  status: string;
  tone: AmmoTone;
  /** Drill position ("3 of 9") while reloading a drill stage, else null. */
  step: string | null;
  reloading: boolean;
  /** 0..1 through the whole reload, in steps of one percent; 0 when not reloading. */
  progress: number;
  prompts: HudPrompt[];
  /** A short transient line (a broken-off reload), or null. */
  notice: string | null;
}

/** Foul points the vent has built up, as a share of the cap (1 = the cap, tend it). */
function foulingShare(m: MusketLike): number {
  const t = m.tuning;
  const points = Math.max(0, m.shotsSinceClean - t.foulingFreeShots) * t.foulingPerShot;
  return t.foulingCap > 0 ? points / t.foulingCap : 0;
}

/** True when the flint is worn or the vent is fouled to the cap: V will help. */
export function needsTending(m: MusketLike): boolean {
  return m.flintShots >= m.tuning.flintLifeShots || foulingShare(m) >= 1;
}

export function promptsFor(m: MusketLike, bayonet?: BayonetLike | null): HudPrompt[] {
  if (m.phase === 'reload' || m.phase === 'make-ready' || m.phase === 'lock') return [];
  if (m.phase === 'hangfire') {
    return [{ title: 'Hangfire', key: null, action: 'Hold steady' }];
  }
  const out: HudPrompt[] = [];
  if (m.consecutiveMisfires >= m.tuning.misfiresBeforeDraw) {
    out.push({ title: 'Failed three times', key: 'R', action: 'to draw the charge' });
  } else if (m.lastMisfire === 'flash-in-pan') {
    out.push({ title: 'Flash in the pan', key: 'R', action: 'to clear' });
  } else if (m.lastMisfire === 'fail-to-spark') {
    out.push({ title: 'Failed to spark', key: 'R', action: 'to clear' });
  } else if (m.lastMisfire === 'hangfire') {
    out.push({ title: 'Hangfire', key: 'R', action: 'to clear' });
  } else if (!m.loaded && m.rounds > 0) {
    out.push({ title: 'Not loaded', key: 'R', action: 'to load' });
  }
  if (needsTending(m)) {
    const worn = m.flintShots >= m.tuning.flintLifeShots;
    out.push({ title: worn ? 'Flint worn' : 'Vent fouled', key: 'V', action: 'to tend' });
  }
  // Nothing left to fire and a bayonet in the kit: steel is what remains (key B, E-24).
  if (bayonet?.available && bayonet.phase === 'off' && !m.loaded && m.rounds <= 0) {
    out.push({ title: 'Fix bayonet', key: 'B', action: 'for close work' });
  }
  return out;
}

function statusFor(m: MusketLike): { status: string; tone: AmmoTone } {
  switch (m.phase) {
    case 'reload':
      return { status: m.stage ? (STAGE_LABEL[m.stage] ?? m.stage) : 'Reloading', tone: 'busy' };
    case 'make-ready':
      return { status: 'Cocking', tone: 'busy' };
    case 'lock':
      return { status: 'Firing', tone: 'busy' };
    case 'hangfire':
      return { status: 'Hangfire', tone: 'warn' };
    default:
      break;
  }
  if (!m.loaded) {
    return m.rounds <= 0
      ? { status: 'Empty', tone: 'warn' }
      : { status: 'Not loaded', tone: 'idle' };
  }
  if (m.cock === 'full') return { status: 'Full cock', tone: 'ready' };
  if (m.cock === 'half') return { status: 'Half cock', tone: 'ready' };
  return { status: 'Cock down', tone: 'idle' };
}

/** Builds the view for the current musket state. `notice` comes from `NoticeTimer`. */
export function deriveAmmo(
  m: MusketLike,
  notice: string | null = null,
  bayonet: BayonetLike | null = null,
): AmmoView {
  const { status, tone } = statusFor(m);
  const reloading = m.phase === 'reload';
  return {
    rounds: Math.max(0, Math.floor(m.rounds)),
    status,
    tone,
    step: reloading ? drillStep(m.stage) : null,
    reloading,
    progress: reloading ? Math.round(Math.min(1, Math.max(0, m.reloadProgress)) * 100) / 100 : 0,
    prompts: promptsFor(m, bayonet),
    notice,
  };
}

/** Plain compare for two views (the renderer skips the write when equal). */
export function sameAmmo(a: AmmoView, b: AmmoView): boolean {
  if (
    a.rounds !== b.rounds ||
    a.status !== b.status ||
    a.tone !== b.tone ||
    a.step !== b.step ||
    a.reloading !== b.reloading ||
    a.progress !== b.progress ||
    a.notice !== b.notice ||
    a.prompts.length !== b.prompts.length
  ) {
    return false;
  }
  return a.prompts.every((p, i) => {
    const q = b.prompts[i] as HudPrompt;
    return p.title === q.title && p.key === q.key && p.action === q.action;
  });
}

/** Text for a bus event that is worth a moment on screen. */
export function noticeFor(
  type: 'weapon.interrupted' | 'weapon.noRounds',
  data?: { spilled?: boolean },
): string {
  if (type === 'weapon.noRounds') return 'No cartridges left';
  return data?.spilled ? 'Priming spilled' : 'Reload broken off';
}

export const NOTICE_MS = 2600;

/** Why a trigger pull or a load press was refused (E-21a `weapon.blocked`). */
export type BlockedReason = 'fire-lock' | 'reload-lock';

/** How long the blocked-fire cue stays up (shorter than the gap, so it never stacks), at normal caption speed. */
export const BLOCKED_CUE_MS = 1800;
/** At most one cue per this much real time. */
export const BLOCKED_CUE_GAP_MS = 2000;

/** The quiet line for a refused pull (a fire lock) or a refused load (a reload lock). */
export function blockedCue(reason: BlockedReason): string {
  return reason === 'reload-lock' ? 'Not now.' : 'Hold your fire.';
}

/** Lets one cue through per gap of real time; `tick` with the frame time, `take` per event. */
export class CueLimiter {
  private sinceMs: number;

  constructor(private readonly gapMs = BLOCKED_CUE_GAP_MS) {
    this.sinceMs = gapMs;
  }

  tick(dtMs: number): void {
    if (dtMs > 0) this.sinceMs = Math.min(this.sinceMs + dtMs, this.gapMs);
  }

  /** True when a cue may show now; the gap starts again. */
  take(): boolean {
    if (this.sinceMs < this.gapMs) return false;
    this.sinceMs = 0;
    return true;
  }
}

/** One short line that lapses on its own (real time, milliseconds). */
export class NoticeTimer {
  private leftMs = 0;
  private current: string | null = null;

  get text(): string | null {
    return this.current;
  }

  get busy(): boolean {
    return this.current !== null;
  }

  show(text: string, ms = NOTICE_MS): void {
    this.current = text;
    this.leftMs = ms;
  }

  tick(dtMs: number): void {
    if (this.current === null || !(dtMs > 0)) return;
    this.leftMs -= dtMs;
    if (this.leftMs <= 0) this.current = null;
  }

  clear(): void {
    this.current = null;
    this.leftMs = 0;
  }
}
