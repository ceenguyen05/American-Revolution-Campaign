/**
 * Gun drill numbers (E-19, docs/research/gun-drill-spec.md). One field piece served by a crew of
 * up to three men: #1 the commander (trail, linstock), #2 the vent man (vent, priming), #3 the
 * muzzle man (sponge-rammer, cartridge). The five stages and their seconds follow the spec's
 * section 3; the seconds are estimates fitted to the sourced two to three aimed rounds a minute,
 * marked (est.) there. Everything here is data: the debug panel and the tests read it.
 *
 * Gun frame: origin at the gun's rest position on the ground (under the axle), +X to the right of
 * the piece when facing the muzzle, the muzzle toward -Z, the trail toward +Z. The art prop
 * (`pr_gun_6pdr`, set-11-props) has its muzzle toward +Z, so a piece placed with rotation r has
 * the gun frame at r + PI.
 */

/** The behavior name mission data gives a crew group (`setBehavior g-crew1 gun-drill`). */
export const GUN_BEHAVIOR = 'gun-drill';

export const STAGES = ['sponge', 'load', 'prime', 'fire', 'runup'] as const;
export type DrillStage = (typeof STAGES)[number];

/** Which round is fired: the full drill, canister (no sponge), the German manner (no sponge), a swivel. */
export type DrillVariant = 'standard' | 'canister' | 'german' | 'swivel';

/** Seconds a stage lasts, by variant (est.). A zero-length stage is skipped. */
export const VARIANT_SECONDS: Readonly<Record<DrillVariant, Readonly<Record<DrillStage, number>>>> =
  {
    standard: { sponge: 7, load: 7, prime: 7, fire: 1, runup: 3 },
    canister: { sponge: 0, load: 7, prime: 7, fire: 1, runup: 3 },
    german: { sponge: 0, load: 7, prime: 6, fire: 1, runup: 3 },
    swivel: { sponge: 0, load: 4, prime: 5.5, fire: 1, runup: 1.5 },
  };

/** A piece loads canister when an enemy man is this near, m, and goes back to ball past the release. */
export const CANISTER_RANGE = 160;
export const CANISTER_RELEASE = 210;

/** Men a variant needs. A swivel runs with two. */
export const VARIANT_CREW: Readonly<Record<DrillVariant, number>> = {
  standard: 3,
  canister: 3,
  german: 3,
  swivel: 2,
};

/** Into the round's timeline: the fire stage touches off this far in, s. */
export const TOUCH_OFF_AT = 0.3;

/** Recoil: the piece rolls back over `out` seconds and is run up in the last stage. */
export const RECOIL = {
  /** Roll back, m (spec: 0.6 to 1). */
  back: 0.8,
  /** Seconds to reach the full roll. */
  out: 0.25,
  /** The tube on its trunnions kicks its muzzle up by this at the shot, radians, and settles. */
  nod: 0.05,
  nodSeconds: 0.5,
} as const;

/** The trail swings the piece this far either side while the commander points it, radians. */
export const POINT_SWING = 0.07;

/** Where the effects sit in the gun frame (the art prop's muzzle and vent anchors). */
export const GUN_POINTS = {
  muzzle: { x: 0, y: 0.96, z: -0.95 },
  vent: { x: 0, y: 1.12, z: 0.49 },
  /** Barrel axis height, m. */
  bore: 0.96,
  /** Wheel radius, m (the wheels turn as the piece rolls). */
  wheelRadius: 0.66,
} as const;

/** The sponge-rammer staff, m. */
export const STAFF = { length: 2.4, radius: 0.018, headRadius: 0.065, headLength: 0.22 } as const;
/** The linstock (a stick with a lit match), m. */
export const LINSTOCK = { length: 1.15, radius: 0.016 } as const;
/** The paper cartridge, m. */
export const CARTRIDGE = { length: 0.2, radius: 0.045 } as const;

/** Crew roles in the order men are given them. */
export type GunRole = 'commander' | 'muzzle' | 'vent';
export const ROLES: readonly GunRole[] = ['commander', 'muzzle', 'vent'];

/** What a man is doing; the dressed view leans his body to it (`gunLean`). */
export type CrewAction =
  | 'none'
  | 'gun-sponge'
  | 'gun-ram'
  | 'gun-vent'
  | 'gun-prime'
  | 'gun-aim'
  | 'gun-fire'
  | 'gun-push';

export interface Station {
  /** Where he stands in the gun frame. */
  x: number;
  z: number;
  /** The point (gun frame) he faces. */
  fx: number;
  fz: number;
  action: CrewAction;
}

const st = (
  x: number,
  z: number,
  fx: number,
  fz: number,
  action: CrewAction = 'none',
): Station => ({
  x,
  z,
  fx,
  fz,
  action,
});

/**
 * Stations by stage and role (spec section 3: who does what). The wheels stand at x = +-0.76 to
 * 0.95, z = +-0.66; the trail reaches z = 2.5. A `gun-push` station moves back with the recoil.
 */
export const STATIONS: Readonly<Record<DrillStage, Readonly<Record<GunRole, Station>>>> = {
  sponge: {
    muzzle: st(0.45, -1.8, 0, -1.3, 'gun-sponge'),
    vent: st(-0.65, 0.98, 0, 0.45, 'gun-vent'),
    commander: st(0.45, 2.8, 0, -6),
  },
  load: {
    muzzle: st(0.45, -1.8, 0, -1.3, 'gun-ram'),
    vent: st(-0.65, 0.98, 0, 0.45, 'gun-vent'),
    commander: st(0.45, 2.8, 0, -6),
  },
  prime: {
    muzzle: st(1.45, -0.95, 0, -6),
    vent: st(-0.65, 0.98, 0, 0.45, 'gun-prime'),
    commander: st(0.45, 2.8, 0, -6, 'gun-aim'),
  },
  fire: {
    muzzle: st(1.65, -0.7, 0, -6),
    vent: st(-1.75, 1.4, 0, 0.45),
    commander: st(1.5, 1.15, 0, 0.45, 'gun-fire'),
  },
  runup: {
    muzzle: st(1.45, -0.95, 0, -6),
    vent: st(-0.95, 0.98, -0.8, -4, 'gun-push'),
    commander: st(0.3, 2.75, 0, -6, 'gun-push'),
  },
};

/** Where the men of a group beyond the three stand by, behind the piece (gun frame). */
export const STANDBY: readonly Station[] = [
  st(-1.9, 3.3, 0, -2),
  st(2.0, 3.6, 0, -2),
  st(-0.8, 4.4, 0, -2),
];

/** A man walks to his next station this fast, m/s, and turns this fast, rad/s. */
export const CREW_WALK = 2.0;
export const CREW_TURN = 6;
/** He sets off for the next stage's station when this many seconds of a stage are left. */
export const LEAD_SECONDS = 1.4;

/**
 * Crew visible per gun: commander, muzzle man and vent man (spec section 4) on every preset. Low still
 * runs one full-drill gun at a time (`fullCap`), so the third man costs it about 8 draws.
 */
export function crewCap(_presetId: string): number {
  return 3;
}

/** Guns that may fire at once with the full effects (flash and smoke) by preset. */
export function activeCap(presetId: string): number {
  return presetId === 'low' ? 3 : 6;
}

/** Crews that may run the full drill at once (the nearest ones); Low shows one (spec section 6). */
export function fullCap(presetId: string): number {
  return presetId === 'low' ? 1 : 3;
}

/** The nearest crew inside this runs the full drill; others inside `mid` fire on a timer; beyond: sound only. */
export const GUN_LOD = { full: 40, fullExit: 46, mid: 80, midExit: 90 } as const;

/** The crew's fire rate under a fire fight (spec: a quarter). */
export const UNDER_FIRE_RATE = 0.25;

/** Camera kick for a player near a gun: inside this range (m), degrees at point blank. */
export const KICK = { range: 15, pitchDeg: -2.2, rollDeg: 1.4 } as const;

/**
 * Body lean of a man at his work, radians (+ forward), from his action and the seconds he has
 * been at it. `npc-dressed.ts` and `npc-view.ts` apply it about the feet.
 */
export function gunLean(action: string, t: number): number {
  switch (action) {
    case 'gun-sponge':
      // Bearing on the staff, turning it: a lean that breathes with the turns.
      return 0.2 + 0.05 * Math.sin(t * 5.2);
    case 'gun-ram':
      // Two hard pumps, seven seconds' worth of load: bend and heave on a 2.2 s beat.
      return 0.13 + 0.14 * Math.max(0, Math.sin(t * 2.86));
    case 'gun-vent':
      return 0.1;
    case 'gun-prime':
      return 0.16 + 0.04 * Math.sin(t * 3);
    case 'gun-aim':
      return 0.14 + 0.1 * Math.max(0, Math.sin(t * 0.9));
    case 'gun-fire':
      // Arm out with the match; a step back from the blast once it goes.
      return t < TOUCH_OFF_AT ? 0.16 : -0.12;
    case 'gun-push':
      return 0.3;
    default:
      return 0;
  }
}

/** Is this a drill action the views lean (`st.drill` of a gun crewman)? */
export function isGunAction(drill: string): boolean {
  return drill.charCodeAt(0) === 103 && drill.startsWith('gun-');
}
