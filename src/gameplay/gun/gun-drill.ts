/**
 * The gun drill clock (E-19): one piece's round as five stages (sponge, load and ram, prime and
 * point, fire, run up), the touch-off, the recoil curve and where the tools are at each moment.
 * Pure arithmetic, no three.js, no allocation per step: the crew (gun-crew.ts) and the view
 * (gun-view.ts) read it.
 *
 * The clock runs the same whatever the distance: a gun far off keeps its cadence and only the
 * crew and the tools are skipped (gun-crew.ts picks what to show).
 */
import {
  GUN_POINTS,
  POINT_SWING,
  RECOIL,
  STAGES,
  STAFF,
  TOUCH_OFF_AT,
  VARIANT_SECONDS,
  type DrillStage,
  type DrillVariant,
} from './gun-tuning';

/** What one `step` did. The object is reused, read it before the next step. */
export interface DrillStep {
  /** The charge was touched off during this step. */
  fired: boolean;
  /** The stage changed at least once. */
  stageChanged: boolean;
  /** A round ended (the run-up finished). */
  roundDone: boolean;
}

export interface Pt {
  x: number;
  y: number;
  z: number;
}

/** Where the tools are, gun frame. Fields are rewritten by `GunDrill.props`. */
export class DrillProps {
  /** The sponge-rammer: head and butt end points; `staffLay` 0 held at the muzzle .. 1 on the ground. */
  staffTip: Pt = { x: 0, y: 0, z: 0 };
  staffBase: Pt = { x: 0, y: 0, z: 0 };
  staffLay = 1;
  /** Metres of the staff's head inside the bore (0 at the muzzle, negative: not in the piece). */
  staffDepth = 0;
  cartridgeOn = false;
  cartridge: Pt = { x: 0, y: 0, z: 0 };
  linstockOn = false;
  linstockBase: Pt = { x: 0, y: 0, z: 0 };
  linstockTip: Pt = { x: 0, y: 0, z: 0 };
  /** The piece swung on its trail, radians (about its pivot, + is clockwise seen from above). */
  yaw = 0;
}

const smooth = (x: number): number => {
  const k = x <= 0 ? 0 : x >= 1 ? 1 : x;
  return k * k * (3 - 2 * k);
};
const lerp = (a: number, b: number, k: number): number => a + (b - a) * k;
const clamp01 = (x: number): number => (x <= 0 ? 0 : x >= 1 ? 1 : x);

const MUZZLE_Z = GUN_POINTS.muzzle.z;
const BORE = GUN_POINTS.bore;

/** The staff lies on the ground beside the muzzle man's clear station while the piece is primed and fired. */
const LAID = { tipX: 2.1, tipZ: -0.6, baseZ: -3.0 } as const;
/** Linstock raised in the commander's hand, held to the vent, and drawn back from the recoil. */
const LS_RAISED = { bx: 0.75, by: 1.0, bz: 2.6, tx: 0.65, ty: 2.1, tz: 2.45 } as const;
const LS_FIRE = { bx: 1.12, by: 1.18, bz: 0.95, tx: 0.03, ty: 1.17, tz: 0.5 } as const;
const LS_BACK = { bx: 1.4, by: 1.0, bz: 1.15, tx: 1.55, ty: 2.1, tz: 1.05 } as const;

export class GunDrill {
  /** Seconds of the timeline run per real second (a crew under fire runs at a quarter). */
  rate = 1;
  /** Seconds the crew waits at the end of a round before the next (a slower cadence). */
  spacing = 0;
  /** Index in `seq`. */
  index = 0;
  stage: DrillStage = 'sponge';
  /** Seconds into the stage (timeline seconds). */
  stageT = 0;
  stageLen = 0;
  /** The charge has been touched off this round. */
  fired = false;
  /** Real seconds since the last touch-off (large before the first). */
  sinceFire = 1e6;
  /** Rounds fired. */
  rounds = 0;
  /** Waiting out `spacing` at the end of the round. */
  private hold = 0;
  private variantName: DrillVariant = 'standard';
  private seq: DrillStage[] = [];
  private lens: number[] = [];
  private readonly result: DrillStep = { fired: false, stageChanged: false, roundDone: false };

  constructor(variant: DrillVariant = 'standard', phase = 0) {
    this.setVariant(variant);
    this.seek(phase);
  }

  get variant(): DrillVariant {
    return this.variantName;
  }

  /** Changes the round: restarts at its first stage. */
  setVariant(variant: DrillVariant): void {
    this.variantName = variant;
    const table = VARIANT_SECONDS[variant];
    this.seq = STAGES.filter((s) => table[s] > 0);
    this.lens = this.seq.map((s) => table[s]);
    this.index = 0;
    this.begin(0);
    this.fired = false;
    this.hold = 0;
  }

  /** Seconds one round takes at rate 1, spacing not counted. */
  get roundSeconds(): number {
    let sum = 0;
    for (const l of this.lens) sum += l;
    return sum;
  }

  /** The stage names of this variant, in order. */
  get stages(): readonly DrillStage[] {
    return this.seq;
  }

  /** Puts the clock `phase` (0..1) of the way through a round, with the touch-off behind it if it is past. */
  seek(phase: number): void {
    let left = clamp01(phase) * this.roundSeconds;
    this.index = 0;
    this.begin(0);
    this.fired = false;
    this.hold = 0;
    while (this.index < this.seq.length - 1 && left >= this.stageLen) {
      left -= this.stageLen;
      this.begin(this.index + 1);
    }
    this.stageT = Math.min(left, this.stageLen);
    if (this.stage === 'runup' || (this.stage === 'fire' && this.stageT >= TOUCH_OFF_AT)) {
      this.fired = true;
      this.sinceFire = this.stage === 'runup' ? 1 : 0.3;
    } else this.fired = false;
  }

  /** Jumps to the start of a stage (debug and tests); false when this variant skips it. */
  jumpTo(stage: DrillStage): boolean {
    const i = this.seq.indexOf(stage);
    if (i < 0) return false;
    this.begin(i);
    this.hold = 0;
    this.fired = false;
    return true;
  }

  private begin(i: number): void {
    this.index = i;
    this.stage = this.seq[i] as DrillStage;
    this.stageLen = this.lens[i] as number;
    this.stageT = 0;
  }

  /** Advances the clock by `dt` real seconds. */
  step(dt: number): DrillStep {
    const r = this.result;
    r.fired = false;
    r.stageChanged = false;
    r.roundDone = false;
    if (this.fired) this.sinceFire += dt;
    let left = dt * this.rate;
    if (left <= 0) return r;
    // A long step may cross several stages; a held round only counts down.
    for (let guard = 0; left > 0 && guard < 16; guard++) {
      if (this.hold > 0) {
        const used = Math.min(left, this.hold);
        this.hold -= used;
        left -= used;
        if (this.hold > 0) break;
        this.nextRound(r);
        continue;
      }
      const remaining = this.stageLen - this.stageT;
      const to = Math.min(left, remaining);
      const before = this.stageT;
      this.stageT += to;
      left -= to;
      if (
        this.stage === 'fire' &&
        !this.fired &&
        before < TOUCH_OFF_AT &&
        this.stageT >= TOUCH_OFF_AT
      ) {
        this.fired = true;
        this.sinceFire = 0;
        this.rounds++;
        r.fired = true;
      }
      if (this.stageT < this.stageLen) break;
      if (this.index + 1 < this.seq.length) {
        this.begin(this.index + 1);
        r.stageChanged = true;
      } else {
        r.roundDone = true;
        if (this.spacing > 0) this.hold = this.spacing;
        else this.nextRound(r);
      }
    }
    return r;
  }

  private nextRound(r: DrillStep): void {
    this.begin(0);
    this.fired = false;
    r.stageChanged = true;
  }

  /** Progress through the stage, 0..1. */
  get u(): number {
    return this.stageLen > 0 ? clamp01(this.stageT / this.stageLen) : 0;
  }

  /** Recoil 0..1: how far the piece is rolled back now (0 at rest). */
  get recoil01(): number {
    if (!this.fired) return 0;
    const x = clamp01(this.sinceFire / RECOIL.out);
    const out = 1 - (1 - x) * (1 - x);
    const ret = this.stage === 'runup' ? smooth(this.u) : 0;
    return out * (1 - ret);
  }

  /** The tube's kick on its trunnions, 0..1 (up and back within `RECOIL.nodSeconds`). */
  get nod01(): number {
    if (!this.fired) return 0;
    const x = this.sinceFire / RECOIL.nodSeconds;
    return x >= 1 ? 0 : Math.sin(Math.PI * Math.sqrt(x));
  }

  /** Seconds since the muzzle flash began while it is lit, else -1. */
  get flashAge(): number {
    return this.fired && this.sinceFire < 0.5 ? this.sinceFire : -1;
  }

  /** Writes where the tools are into `out`. */
  props(out: DrillProps): DrillProps {
    const u = this.u;
    const t = this.stageT;
    let depth = -1;
    let lay = 1;
    out.cartridgeOn = false;
    out.linstockOn = false;
    out.yaw = 0;
    switch (this.stage) {
      case 'sponge':
        lay = 1 - smooth(u / 0.12);
        depth =
          u < 0.18
            ? 1.3 * smooth(u / 0.18)
            : u < 0.82
              ? 1.3
              : 1.3 * (1 - smooth((u - 0.82) / 0.18));
        break;
      case 'load':
        lay = 0;
        depth = 0;
        if (u < 0.3) {
          out.cartridgeOn = true;
          const k = smooth((u - 0.15) / 0.15);
          out.cartridge.x = lerp(0.28, 0, k);
          out.cartridge.y = lerp(1.05, BORE, k);
          out.cartridge.z = lerp(MUZZLE_Z - 0.55, MUZZLE_Z - 0.03, k);
        } else if (u < 0.8) {
          const x = (u - 0.3) / 0.25;
          // Two strokes: down the bore and back.
          depth = 1.4 * Math.sin(Math.PI * (x - Math.floor(x)));
        }
        break;
      case 'prime':
        lay = smooth(u / 0.2);
        depth = 0;
        if (u < 0.7) out.yaw = POINT_SWING * Math.sin((2 * Math.PI * u) / 0.7);
        if (u >= 0.7) this.linstock(out, LS_RAISED, LS_RAISED, 0);
        break;
      case 'fire':
        if (t < TOUCH_OFF_AT) this.linstock(out, LS_RAISED, LS_FIRE, smooth(t / TOUCH_OFF_AT));
        else this.linstock(out, LS_FIRE, LS_BACK, smooth((t - TOUCH_OFF_AT) / 0.2));
        break;
      case 'runup':
        if (t < 0.6) this.linstock(out, LS_BACK, LS_RAISED, smooth(t / 0.6));
        break;
    }
    out.staffDepth = depth;
    out.staffLay = lay;
    // Held: the head `depth` inside the bore, the butt a staff's length out in front. Laid: on the ground.
    const headZ = MUZZLE_Z + Math.max(0, depth);
    const hz = lerp(headZ, LAID.tipZ, lay);
    out.staffTip.x = lerp(0, LAID.tipX, lay);
    out.staffTip.y = lerp(BORE, 0.06, lay);
    out.staffTip.z = hz;
    out.staffBase.x = lerp(0, LAID.tipX, lay);
    out.staffBase.y = lerp(BORE, 0.06, lay);
    out.staffBase.z = lerp(headZ - STAFF.length, LAID.baseZ, lay);
    return out;
  }

  private linstock(
    out: DrillProps,
    a: { bx: number; by: number; bz: number; tx: number; ty: number; tz: number },
    b: { bx: number; by: number; bz: number; tx: number; ty: number; tz: number },
    k: number,
  ): void {
    out.linstockOn = true;
    out.linstockBase.x = lerp(a.bx, b.bx, k);
    out.linstockBase.y = lerp(a.by, b.by, k);
    out.linstockBase.z = lerp(a.bz, b.bz, k);
    out.linstockTip.x = lerp(a.tx, b.tx, k);
    out.linstockTip.y = lerp(a.ty, b.ty, k);
    out.linstockTip.z = lerp(a.tz, b.tz, k);
  }

  /** Seconds into the crew action the men lean to (the stage clock). */
  get actionT(): number {
    return this.stageT;
  }
}
