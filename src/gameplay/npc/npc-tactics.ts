/**
 * NPC tactics (E-11b): formations, unit anchors and the movement of the combat and crowd
 * behaviours, pure (no engine, renderer or physics). The NPC world calls `orderUnit` when a
 * group takes a behaviour, `stepUnit` once per group per step, and `moveTactic` for every
 * living NPC whose mode is one of these:
 *
 * - `line-hold`: form a line at the unit's centre (one rank up to 12 men, else two),
 *   facing the nearest enemy (else the way the unit faced), and stand. It fires at will. A
 *   group of formation `ring` stands on a circle instead, every man facing outward (E-21b).
 * - `present-arms`: the same stand as `line-hold`, the arms presented and never fired
 *   (E-21b, the salute at M24).
 * - `volley-by-subdivision`: stand where ordered; npc-combat.ts fires the sub-divisions in
 *   turn. A wavering unit falls back to fire at will.
 * - `line-advance:<place>`: the line walks at quick step toward the place and halts while
 *   an enemy is inside its fire range (4.1 note 3), then goes on.
 * - `open-order-advance:<place>`: two ranks with opened files walk to the place; the men
 *   load and fire on the move (4.2 note 3).
 * - `charge-bayonet:<place>`: closed up at quick step, quickening to the charge pace inside
 *   40 m; a man inside 6 m of an enemy goes for him with the bayonet. The charge shakes
 *   enemy units inside 50 m once (row 38).
 * - `column-march:<path>`, `retreat:<path>`: a column of twos behind its lead on the
 *   route, no pauses; an open route ends at its end. A fallen lead's place is taken by the
 *   next man. Both fire on the move (retreat: "face about, fire, march", 4.1 note 5).
 * - `skirmish[:<zone>]`: each man runs to a spot in the zone (or near where he stands),
 *   kneels and fires at will, and after a shot sometimes moves to a new spot (4.3 note 1).
 * - `ambush-from-cover:<zone>`: each man goes to a spot in the zone and kneels, holding
 *   fire until an enemy comes inside the zone or the unit's range, or the mission reaches
 *   combat alertness; then the unit opens with one volley and fires at will.
 * - `crowd:<zone>`: wander between spots in the zone at a slow walk, standing a while.
 * - `follow:<target>`, `escort:<target>`: keep behind (beside) the player, an actor or a
 *   group's lead, running to catch up.
 * - `flee:<place>`: run to the place (a group spreads around it) and stand.
 * - `panic`: run from the nearest enemy until 60 m clear, then crouch.
 *
 * A broken unit (morale.ts) overrides all of it: its men run from the nearest enemy and
 * crouch once clear; when it rallies it re-forms where it stands.
 */
import { parseBehavior, type GroupDef, type ZoneDef } from '../../missions/schema';
import {
  CHARGE,
  COVER,
  MORALE,
  ROUT,
  SABRE,
  enemies,
  militiaMelee,
  type Troop,
} from './npc-combat-tuning';
import { BUTT_TUNING } from '../weapons/butt-stroke';
import { inZoneShape, pointAt, zoneCenter, type Route, type RoutePoint } from './geometry';
import type { MoraleState } from './morale';
import {
  ANCHOR_MODES,
  CATCH_UP,
  COLUMN_GAP,
  CROWD_PAUSE,
  ESCORT_SIDE,
  FOLLOW_GAP,
  PAIR_LOCK,
  PAIR_RELEASE,
  LINE_FILE,
  MARCH_FIRE_MODES,
  MOUNT_SPREAD,
  RING_MIN_RADIUS,
  RING_SPACING,
  ONE_RANK_MAX,
  OPEN_FILE,
  PACE_SPEED,
  PANIC_DISTANCE,
  RANK_GAP,
  SKIRMISH_GAP,
  COLUMN_WIDTH,
  type NpcMode,
} from './npc-tuning';
import { headingTo } from './perception';

/** A group's shared state (everything a checkpoint needs; JSON-safe). */
export interface NpcUnitState extends MoraleState {
  /** Formation anchor and facing (anchor modes, line). */
  ax: number;
  az: number;
  heading: number;
  /** Members at spawn (strength = 1 - lost / initial). */
  initial: number;
  /** Members killed or wounded and down, in play or by script. */
  lost: number;
  /** Anchor modes: 'advance' | 'charge' | 'arrived'; ambush: 'hidden' | 'sprung'. */
  phase: 'none' | 'advance' | 'charge' | 'arrived' | 'hidden' | 'sprung';
  /** Volleys: next sub-division, seconds before it may present, rounds fired, salute. */
  sub: number;
  subWait: number;
  round: number;
  /** 0 not a salute, 1 firing a salute, 2 salute done. */
  salute: 0 | 1 | 2;
  /** Ids of charging units that have already shaken this one. */
  shocked: string[];
  /** Orders taken (seeds spots, so each order spreads the men afresh). */
  order: number;
  /** Nearest enemy to the unit at the last look (broken units run from it). */
  threatX: number;
  threatZ: number;
  threatD: number;
}

export interface NpcUnit {
  readonly id: string;
  readonly def: GroupDef;
  st: NpcUnitState;
  /** From the data or the side and kit (npc-combat-tuning.ts). */
  breakAt: number;
  standsCharge: boolean;
  fireRange: number;
}

/** What the tactics read and write on an NPC (a slice of NpcAgent). */
export interface TacticAgent {
  readonly id: string;
  readonly group: string | null;
  readonly side: import('../../missions/schema').Side;
  /** Side in a fight (a Native's camp as a side; npc-combat-tuning.ts `fightingSide`). */
  readonly fights: import('../../missions/schema').Side;
  readonly mounted: boolean;
  readonly index: number;
  /** E-19: troop class (militia close on an enemy with the butt when out of rounds). */
  readonly troop?: Troop;
  behavior: string;
  mode: NpcMode;
  route: Route | null;
  place: { x: number; z: number } | null;
  zone: ZoneDef | null;
  homeX: number;
  homeZ: number;
  homeHeading: number;
  speed: number;
  follow: string | null;
  st: {
    x: number;
    z: number;
    heading: number;
    s: number;
    dir: 1 | -1;
    wait: number;
    joining: boolean;
    arrived: boolean;
    lookX: number;
    lookZ: number;
    dead: boolean;
    wounded: boolean;
    down: boolean;
    crouch: boolean;
    drill: string;
    target: string | null;
    spot: boolean;
    spotX: number;
    spotZ: number;
    visits: number;
    /** E-20: seconds left crouched after a ball went by. */
    duck?: number;
  };
}

/** The world as the tactics see it. */
export interface TacticsHost {
  readonly alertness: number;
  /** Steps run so far (work that is spread over steps). */
  readonly steps: number;
  unitOf(a: TacticAgent): NpcUnit | null;
  /** Living members of a group in member order (cached per step). */
  livingOf(group: string): readonly TacticAgent[];
  /** Position of a follow target: 'player', an actor id or a group id (its lead). */
  positionOf(id: string): { x: number; z: number } | null;
  /** Nearest enemy of fighting side `side` to (x, z) within `max` (the player included). */
  nearestEnemy(side: TacticAgent['fights'], x: number, z: number, max: number): Near | null;
  zoneOf(id: string): ZoneDef | null;
  /** E-15: ground height and sight through walls, ground and smoke (0..1), for cover. */
  groundAt?(x: number, z: number): number;
  sightLine?(ax: number, ay: number, az: number, bx: number, by: number, bz: number): number;
  placeOf(id: string): { x: number; z: number } | null;
  /**
   * E-08b: the slot a follower paired with the player walks in (beside the player for the
   * assisted walk, ahead for the carry) and whether it stood in it last step; null when the
   * agent is not paired. `lockPair` records that it stands in its slot this step.
   */
  pairSlot?(a: TacticAgent): { x: number; z: number; heading: number; locked: boolean } | null;
  lockPair?(a: TacticAgent): void;
}

export interface Near {
  id: string;
  x: number;
  z: number;
  d: number;
}

const rp: RoutePoint = { x: 0, z: 0, heading: 0 };

/** Small seeded hash to 0..1 (spots, pauses); stable across runs and restores. */
export function hash01(seed: number, n: number): number {
  let t = (seed + Math.imul(n + 1, 0x9e3779b9)) >>> 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function strHash(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export type SlotKind = 'line' | 'open' | 'column' | 'skirmish' | 'crowd' | 'ring';

/** E-21b: radius of a ring of `n` men at `spacing` m a man (`spread` widens it for horses). */
export function ringRadius(n: number, spread = 1): number {
  return Math.max(RING_MIN_RADIUS, (n * RING_SPACING * spread) / (2 * Math.PI));
}

/**
 * E-21b: the man of `rank` on a ring of `n`: his offset from the centre in the frame of the
 * ring's heading (rank 0 straight ahead, the rest clockwise) and the heading he faces, outward
 * (radians from the ring's heading, 0 = ahead).
 */
export function ringSlot(
  rank: number,
  n: number,
  spread = 1,
): { r: number; f: number; facing: number } {
  const theta = (2 * Math.PI * rank) / Math.max(1, n);
  const radius = ringRadius(n, spread);
  return { r: Math.sin(theta) * radius, f: Math.cos(theta) * radius, facing: theta };
}

/**
 * Offset of the man of `rank` (0 first) in a formation of `n`, in metres right (`r`) and
 * forward (`f`) of the anchor. `spread` (E-21b: `MOUNT_SPREAD` for horsemen) multiplies the
 * spacing.
 */
export function slotOffset(
  kind: SlotKind,
  rank: number,
  n: number,
  seed = 0,
  spread = 1,
): { r: number; f: number } {
  if (spread !== 1 && kind !== 'ring') {
    const o = slotOffset(kind, rank, n, seed, 1);
    return { r: o.r * spread, f: o.f * spread };
  }
  switch (kind) {
    case 'ring':
      return ringSlot(rank, n, spread);
    case 'line': {
      if (n <= ONE_RANK_MAX) return { r: (rank - (n - 1) / 2) * LINE_FILE, f: 0 };
      const files = Math.ceil(n / 2);
      return { r: (Math.floor(rank / 2) - (files - 1) / 2) * LINE_FILE, f: -(rank % 2) * RANK_GAP };
    }
    case 'open': {
      const files = Math.ceil(n / 2);
      return {
        r: (Math.floor(rank / 2) - (files - 1) / 2) * OPEN_FILE,
        f: -(rank % 2) * OPEN_FILE,
      };
    }
    case 'column':
      return { r: ((rank % 2) - 0.5) * COLUMN_WIDTH, f: -Math.floor(rank / 2) * COLUMN_GAP };
    case 'skirmish':
      return { r: (rank - (n - 1) / 2) * SKIRMISH_GAP, f: (hash01(seed, rank) - 0.5) * 2 };
    case 'crowd': {
      const radius = 1.2 * Math.sqrt(n) * Math.sqrt(hash01(seed, rank));
      const ang = hash01(seed, rank + 101) * Math.PI * 2;
      return { r: Math.cos(ang) * radius, f: Math.sin(ang) * radius };
    }
  }
}

/** World point of an offset from an anchor facing `h` (0 = north, clockwise). */
export function slotPoint(
  ax: number,
  az: number,
  h: number,
  o: { r: number; f: number },
): { x: number; z: number } {
  const fx = Math.sin(h);
  const fz = -Math.cos(h);
  const rx = Math.cos(h);
  const rz = Math.sin(h);
  return { x: ax + fx * o.f + rx * o.r, z: az + fz * o.f + rz * o.r };
}

export function slotKindFor(mode: NpcMode, formation: GroupDef['formation']): SlotKind {
  if (mode === 'open-order') return 'open';
  if (mode === 'line' || mode === 'present') return formation === 'ring' ? 'ring' : 'line';
  if (mode === 'advance' || mode === 'charge') return 'line';
  switch (formation) {
    case 'ring':
      return 'ring';
    case 'line':
      return 'line';
    case 'skirmish':
      return 'skirmish';
    case 'crowd':
      return 'crowd';
    default:
      return 'column';
  }
}

/** Fresh unit state for a group at its spawn. */
export function freshUnit(g: GroupDef, count: number): NpcUnitState {
  return {
    ax: g.spawn.position.x,
    az: g.spawn.position.z,
    heading: ((g.spawn.headingDeg ?? 0) * Math.PI) / 180,
    initial: count,
    lost: 0,
    stress: 0,
    morale: 'steady',
    quiet: 0,
    phase: 'none',
    sub: 0,
    subWait: 0,
    round: 0,
    salute: 0,
    shocked: [],
    order: 0,
    threatX: 0,
    threatZ: 0,
    threatD: Infinity,
  };
}

/**
 * A group takes a behaviour: set its anchor and each member's home, place or spot.
 * `live`: a change mid-mission (at spawn the men keep their spawn slots for standing modes).
 */
export function orderUnit(
  w: TacticsHost,
  unit: NpcUnit,
  members: readonly TacticAgent[],
  live: boolean,
): void {
  const u = unit.st;
  const living = members.filter((m) => !m.st.dead && !m.st.down);
  const first = living[0] ?? members[0];
  if (!first) return;
  const mode = first.mode;
  const { arg } = parseBehavior(first.behavior);
  u.order++;
  u.phase = 'none';
  u.sub = 0;
  u.subWait = 0;
  u.round = 0;
  u.salute = 0;
  u.shocked = [];
  for (const m of members) {
    m.st.spot = false;
    m.st.visits = 0;
  }
  let cx = u.ax;
  let cz = u.az;
  if (living.length > 0) {
    cx = 0;
    cz = 0;
    for (const m of living) {
      cx += m.st.x;
      cz += m.st.z;
    }
    cx /= living.length;
    cz /= living.length;
  }
  if (live || ANCHOR_MODES.has(mode)) {
    u.ax = cx;
    u.az = cz;
  }
  const n = living.length;
  const seed = strHash(unit.id) + u.order;
  switch (mode) {
    case 'present':
    case 'line': {
      if (!live) break;
      if (unit.def.formation === 'ring') {
        // E-21b: a ring re-forms as a ring: every man faces outward (it fights every way).
        u.heading = first.st.heading;
        living.forEach((m, rank) => {
          const slot = ringSlot(rank, n, mountSpread(m));
          const p = slotPoint(cx, cz, u.heading, slot);
          m.homeX = p.x;
          m.homeZ = p.z;
          m.homeHeading = u.heading + slot.facing;
        });
        break;
      }
      const foe = w.nearestEnemy(first.fights, cx, cz, 300);
      u.heading = foe ? headingTo(cx, cz, foe.x, foe.z) : first.st.heading;
      living.forEach((m, rank) => {
        const p = slotPoint(cx, cz, u.heading, slotOffset('line', rank, n, 0, mountSpread(m)));
        m.homeX = p.x;
        m.homeZ = p.z;
        m.homeHeading = u.heading;
      });
      break;
    }
    case 'volley':
      if (live)
        for (const m of living) {
          m.homeX = m.st.x;
          m.homeZ = m.st.z;
        }
      {
        const foe = w.nearestEnemy(first.fights, cx, cz, 300);
        if (foe) u.heading = headingTo(cx, cz, foe.x, foe.z);
      }
      break;
    case 'advance':
    case 'open-order':
    case 'charge': {
      const place = arg ? w.placeOf(arg) : null;
      if (place) u.heading = headingTo(cx, cz, place.x, place.z);
      u.phase = 'advance';
      break;
    }
    case 'ambush':
      u.phase = 'hidden';
      break;
    case 'goto':
    case 'surrender':
    case 'flee': {
      const place = arg ? w.placeOf(arg) : null;
      if (!place) break;
      const h = headingTo(cx, cz, place.x, place.z);
      const kind = mode === 'flee' ? 'crowd' : slotKindFor(mode, unit.def.formation);
      living.forEach((m, rank) => {
        m.place = slotPoint(place.x, place.z, h, slotOffset(kind, rank, n, seed, mountSpread(m)));
      });
      break;
    }
    default:
      break;
  }
}

/** E-21b: spacing multiplier of a man (horsemen keep wider order). */
export function mountSpread(a: { readonly mounted: boolean }): number {
  return a.mounted ? MOUNT_SPREAD : 1;
}

/** Point `k` (0, 1, ...) inside a zone, seeded; the centre when sampling fails. */
export function zoneSpot(zone: ZoneDef, seed: number, k: number): { x: number; z: number } {
  let minX: number;
  let maxX: number;
  let minZ: number;
  let maxZ: number;
  if (zone.shape === 'circle') {
    minX = zone.center.x - zone.radius;
    maxX = zone.center.x + zone.radius;
    minZ = zone.center.z - zone.radius;
    maxZ = zone.center.z + zone.radius;
  } else if (zone.shape === 'box') {
    const r = Math.hypot(zone.size.x, zone.size.z) / 2;
    minX = zone.center.x - r;
    maxX = zone.center.x + r;
    minZ = zone.center.z - r;
    maxZ = zone.center.z + r;
  } else {
    minX = Infinity;
    maxX = -Infinity;
    minZ = Infinity;
    maxZ = -Infinity;
    for (const p of zone.points) {
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x);
      minZ = Math.min(minZ, p.z);
      maxZ = Math.max(maxZ, p.z);
    }
  }
  for (let i = 0; i < 16; i++) {
    const x = minX + (maxX - minX) * hash01(seed, k * 32 + i * 2);
    const z = minZ + (maxZ - minZ) * hash01(seed, k * 32 + i * 2 + 1);
    if (inZoneShape(zone, x, 0, z)) return { x, z };
  }
  return zoneCenter(zone);
}

/** Moves toward (tx, tz), stopping `keep` short. Returns the travel heading, NaN if there. */
function seek(
  a: TacticAgent,
  tx: number,
  tz: number,
  speed: number,
  dt: number,
  keep: number,
): number {
  const st = a.st;
  const dx = tx - st.x;
  const dz = tz - st.z;
  const d = Math.hypot(dx, dz);
  if (d <= keep + 1e-4) return NaN;
  const len = Math.min(speed * dt, d - keep);
  st.x += (dx / d) * len;
  st.z += (dz / d) * len;
  return headingTo(st.x - dx, st.z - dz, tx, tz);
}

/**
 * E-08b / E-08c: a pair partner walks to its slot (at `fast`, never under a quick walk), then
 * keeps to it exactly and faces as the anchor faces. It lets go only past `PAIR_RELEASE`.
 * Returns the heading it wants.
 */
export function keepPairSlot(
  w: Pick<TacticsHost, 'lockPair'>,
  a: TacticAgent,
  slot: { x: number; z: number; heading: number; locked: boolean },
  fast: number,
  dt: number,
): number {
  const st = a.st;
  const ds = Math.hypot(slot.x - st.x, slot.z - st.z);
  if (ds <= PAIR_LOCK || (slot.locked && ds <= PAIR_RELEASE)) {
    st.x = slot.x;
    st.z = slot.z;
    w.lockPair?.(a);
    return slot.heading;
  }
  const hs = seek(a, slot.x, slot.z, Math.max(fast, PACE_SPEED.quick), dt, 0);
  return Number.isNaN(hs) ? slot.heading : hs;
}

/** Formation member: walk to its slot, catching up when far. */
function toSlot(a: TacticAgent, tx: number, tz: number, speed: number, dt: number): number {
  const far = Math.hypot(tx - a.st.x, tz - a.st.z) > 3;
  return seek(a, tx, tz, far ? speed * 1.5 : speed, dt, 0.05);
}

/** Is the man presenting or firing (he stands still unless he marches as he fires)? */
function holding(a: TacticAgent): boolean {
  const d = a.st.drill;
  if (d === 'thrust' || d === 'butt' || d === 'stagger') return true;
  return (d === 'present' || d === 'fire') && !MARCH_FIRE_MODES.has(a.mode);
}

/**
 * One step of a tactic for one NPC. Returns the heading it wants (NaN: keep its own; the
 * caller turns toward a firing target first).
 */
export function moveTactic(w: TacticsHost, a: TacticAgent, dt: number, speed: number): number {
  const st = a.st;
  const unit = w.unitOf(a);
  if (unit && unit.st.morale === 'broken') return runFrom(a, unit.st, speed, dt);
  // E-20: a ball has just gone by: down on one knee where he is.
  if ((st.duck ?? 0) > 0) {
    st.crouch = true;
    return NaN;
  }
  if (holding(a)) return NaN;
  const close = closeForButt(w, a, unit, speed, dt);
  if (!Number.isNaN(close)) return close;
  const { arg } = parseBehavior(a.behavior);
  st.crouch = false;
  switch (a.mode) {
    case 'line':
    case 'present':
    case 'volley': {
      const h = toSlot(a, a.homeX, a.homeZ, speed, dt);
      // A ring faces outward at every slot (E-21b); other formations face the unit's way.
      if (Number.isNaN(h))
        return unit && unit.def.formation !== 'ring' ? unit.st.heading : a.homeHeading;
      return h;
    }
    case 'advance':
    case 'open-order':
    case 'charge':
      return anchorMove(w, a, unit, arg, speed, dt);
    case 'column':
    case 'retreat':
      return columnMove(w, a, speed, dt);
    case 'skirmish':
    case 'ambush':
      return spotMove(w, a, unit, arg, speed, dt);
    case 'crowd':
      return crowdMove(w, a, arg, speed, dt);
    case 'follow':
    case 'escort': {
      const t = a.follow ? w.positionOf(a.follow) : null;
      if (!t) return NaN;
      const d = Math.hypot(t.x - st.x, t.z - st.z);
      const fast = d > CATCH_UP ? (a.mounted ? PACE_SPEED.canter : PACE_SPEED.run) : speed;
      const slot = a.mode === 'follow' ? (w.pairSlot?.(a) ?? null) : null;
      if (slot) return keepPairSlot(w, a, slot, fast, dt);
      if (a.mode === 'escort') {
        // Beside the target, on its right as seen from the escort's approach.
        const h = headingTo(st.x, st.z, t.x, t.z);
        const tx = t.x + Math.cos(h) * ESCORT_SIDE;
        const tz = t.z + Math.sin(h) * ESCORT_SIDE;
        return seek(a, tx, tz, fast, dt, 0.4);
      }
      const hd = seek(a, t.x, t.z, fast, dt, FOLLOW_GAP);
      return Number.isNaN(hd) ? headingTo(st.x, st.z, t.x, t.z) : hd;
    }
    case 'flee': {
      const t = a.place;
      if (!t) return NaN;
      const h = seek(a, t.x, t.z, speed, dt, 0.3);
      if (Number.isNaN(h)) {
        st.arrived = true;
        st.crouch = true;
      }
      return h;
    }
    case 'panic': {
      const dx = st.x - st.lookX;
      const dz = st.z - st.lookZ;
      const d = Math.hypot(dx, dz);
      if (d >= PANIC_DISTANCE || d < 1e-3) {
        st.crouch = d >= PANIC_DISTANCE;
        return NaN;
      }
      return seek(a, st.x + (dx / d) * 5, st.z + (dz / d) * 5, speed, dt, 0);
    }
    default:
      return NaN;
  }
}

/** A broken man: run from the unit's threat, crouch once clear. */
/**
 * E-19: a militiaman out of rounds steps in on an enemy inside `closeAt` (4 m) to use the
 * butt (combat strikes once he is in contact). Weapons free only; units with no enemy near
 * skip the search. Returns the heading he wants, or NaN when he has nothing to close on.
 */
function closeForButt(
  w: TacticsHost,
  a: TacticAgent,
  unit: NpcUnit | null,
  speed: number,
  dt: number,
): number {
  const st = a.st;
  if (a.troop !== 'militia' || st.drill !== 'out' || w.alertness < 3) return NaN;
  if (unit && unit.st.threatD > BUTT_TUNING.closeAt + 30) return NaN;
  const foe = w.nearestEnemy(a.fights, st.x, st.z, BUTT_TUNING.closeAt);
  const choice = foe ? militiaMelee(a.troop, st.drill, foe.d) : 'none';
  if (!foe || choice === 'none') return NaN;
  st.crouch = false;
  // In contact: stand and face him (combat swings at its next look).
  if (choice === 'strike') return headingTo(st.x, st.z, foe.x, foe.z);
  const h = seek(a, foe.x, foe.z, Math.max(speed, PACE_SPEED.quick), dt, BUTT_TUNING.reach * 0.8);
  return Number.isNaN(h) ? headingTo(st.x, st.z, foe.x, foe.z) : h;
}

function runFrom(a: TacticAgent, u: NpcUnitState, speed: number, dt: number): number {
  const st = a.st;
  const dx = st.x - u.threatX;
  const dz = st.z - u.threatZ;
  const d = Math.hypot(dx, dz);
  if (!Number.isFinite(u.threatD) || d >= MORALE.fleeDistance || d < 1e-3) {
    st.crouch = true;
    return NaN;
  }
  st.crouch = false;
  // E-15: a rout scatters: every man leans his own way off the straight line, at his own pace.
  const seed = strHash(a.id);
  const lean = (hash01(seed, 3) - 0.5) * 2 * ROUT.scatter;
  const c = Math.cos(lean);
  const s = Math.sin(lean);
  const fx = (dx * c - dz * s) / d;
  const fz = (dx * s + dz * c) / d;
  const pace = 1 + hash01(seed, 4) * ROUT.pace;
  const run = Math.max(speed, a.mounted ? PACE_SPEED.canter : PACE_SPEED.run) * pace;
  return seek(a, st.x + fx * 5, st.z + fz * 5, run, dt, 0);
}

function anchorMove(
  w: TacticsHost,
  a: TacticAgent,
  unit: NpcUnit | null,
  arg: string | undefined,
  speed: number,
  dt: number,
): number {
  const st = a.st;
  const charging = a.mode === 'charge' && (unit ? unit.st.phase === 'charge' : true);
  // E-33: horsemen charge at a canter and turn on a foe from further out than men on foot.
  const pace = charging ? Math.max(speed, a.mounted ? PACE_SPEED.canter : CHARGE.speed) : speed;
  if (a.mode === 'charge' && charging) {
    // Inside 6 m of an enemy (12 m for a rider): go for him.
    const foe = w.nearestEnemy(a.fights, st.x, st.z, a.mounted ? SABRE.closeAt : CHARGE.closeAt);
    if (foe) {
      st.target = foe.id;
      const h = seek(a, foe.x, foe.z, pace, dt, (a.mounted ? SABRE.reach : CHARGE.reach) * 0.8);
      return Number.isNaN(h) ? headingTo(st.x, st.z, foe.x, foe.z) : h;
    }
  }
  if (!unit) {
    // An actor alone: straight to the place.
    const place = arg ? w.placeOf(arg) : null;
    if (!place || st.arrived) return NaN;
    const h = seek(a, place.x, place.z, pace, dt, 0.3);
    if (Number.isNaN(h)) st.arrived = true;
    return h;
  }
  const u = unit.st;
  const living = w.livingOf(unit.id);
  const rank = living.indexOf(a);
  const kind: SlotKind = a.mode === 'open-order' ? 'open' : 'line';
  const p = slotPoint(
    u.ax,
    u.az,
    u.heading,
    slotOffset(kind, Math.max(0, rank), living.length, 0, mountSpread(a)),
  );
  const h = toSlot(a, p.x, p.z, pace, dt);
  return Number.isNaN(h) ? u.heading : h;
}

function columnMove(w: TacticsHost, a: TacticAgent, speed: number, dt: number): number {
  const st = a.st;
  const route = a.route;
  if (!route) return NaN;
  const living = a.group ? w.livingOf(a.group) : [a];
  const lead = living[0] ?? a;
  const k = Math.max(0, living.indexOf(a));
  if (lead === a) {
    if (st.joining) {
      pointAt(route, st.s, rp);
      const h = seek(a, rp.x, rp.z, speed, dt, 0.05);
      if (Number.isNaN(h)) st.joining = false;
      return h;
    }
    if (st.arrived) return NaN;
    advanceRoute(a, route, speed * dt);
  } else {
    // Pairs behind the lead along the route.
    const off = Math.floor(k / 2) * COLUMN_GAP * mountSpread(a);
    st.s = clampS(route, lead.st.s - lead.st.dir * off);
    st.dir = lead.st.dir;
  }
  pointAt(route, st.s, rp);
  const side = ((k % 2) - 0.5) * COLUMN_WIDTH * mountSpread(a);
  const tx = rp.x + Math.cos(rp.heading) * side;
  const tz = rp.z + Math.sin(rp.heading) * side;
  if (lead === a) {
    const h = seek(a, tx, tz, speed * 2, dt, 0.01);
    return Number.isNaN(h) ? (st.dir > 0 ? rp.heading : rp.heading + Math.PI) : h;
  }
  const h = toSlot(a, tx, tz, speed, dt);
  return Number.isNaN(h) ? lead.st.heading : h;
}

function clampS(route: Route, s: number): number {
  if (route.loop) return ((s % route.total) + route.total) % route.total;
  return Math.min(route.total, Math.max(0, s));
}

/** A column lead on its route: no pauses; an open route ends at its end. */
function advanceRoute(a: TacticAgent, route: Route, len: number): void {
  const st = a.st;
  if (route.total <= 0) return;
  st.s += st.dir * len;
  if (route.loop) st.s = clampS(route, st.s);
  else if (st.s >= route.total || st.s <= 0) {
    st.s = Math.min(route.total, Math.max(0, st.s));
    st.arrived = true;
  }
}

function spotMove(
  w: TacticsHost,
  a: TacticAgent,
  unit: NpcUnit | null,
  arg: string | undefined,
  speed: number,
  dt: number,
): number {
  const st = a.st;
  if (!st.spot) {
    // E-15: the cover rays of a group ordered together are spread over a few steps.
    if (unit && (w.steps + a.index) % COVER.stagger !== 0) return NaN;
    const zone = arg ? w.zoneOf(arg) : null;
    const seed = strHash(a.id) + (unit ? unit.st.order * 7919 : 0);
    const threat = unit ? coverThreat(w, a, unit, zone ? zoneCenter(zone) : st) : null;
    const p = coverSpot(w, threat, (j) => {
      const k = st.visits + j * 101;
      if (zone) return zoneSpot(zone, seed, k);
      return {
        x: st.x + (hash01(seed, k * 2) - 0.5) * 6,
        z: st.z + (hash01(seed, k * 2 + 1) - 0.5) * 6,
      };
    });
    st.spotX = p.x;
    st.spotZ = p.z;
    st.spot = true;
  }
  const pace = a.mode === 'ambush' ? Math.min(speed, PACE_SPEED.quick) : speed;
  const h = seek(a, st.spotX, st.spotZ, pace, dt, 0.2);
  if (Number.isNaN(h)) {
    st.crouch = true;
    return unit ? headingTo(st.x, st.z, unit.st.threatX, unit.st.threatZ) : NaN;
  }
  return h;
}

/**
 * E-15: where fire on the ground at `from` is expected: the nearest enemy, else ahead of the
 * way the unit faces (men ordered or spawned before an enemy is in sight still take cover).
 */
function coverThreat(
  w: TacticsHost,
  a: TacticAgent,
  unit: NpcUnit,
  from: { x: number; z: number },
): { x: number; z: number } {
  const foe = w.nearestEnemy(a.fights, from.x, from.z, COVER.maxThreat);
  if (foe) return foe;
  const h = unit.st.heading;
  return { x: from.x + Math.sin(h) * COVER.expected, z: from.z - Math.cos(h) * COVER.expected };
}

/**
 * E-15: the first of a few spots that hides a kneeling man from `threat` and still lets him
 * fire at it (behind a wall, a rail or a fold of ground). With no threat, or no spot that
 * serves, the first spot.
 */
export function coverSpot(
  w: Pick<TacticsHost, 'groundAt' | 'sightLine'>,
  threat: { x: number; z: number } | null,
  candidate: (j: number) => { x: number; z: number },
): { x: number; z: number } {
  const first = candidate(0);
  if (!w.sightLine || !w.groundAt || !threat) return first;
  const { x: tx, z: tz } = threat;
  const eye = w.groundAt(tx, tz) + COVER.threatEye;
  for (let j = 0; j < COVER.tries; j++) {
    const p = j === 0 ? first : candidate(j);
    const g = w.groundAt(p.x, p.z);
    if (w.sightLine(tx, eye, tz, p.x, g + COVER.chest, p.z) >= 0.5) continue;
    if (w.sightLine(p.x, g + COVER.muzzle, p.z, tx, eye, tz) >= 0.5) return p;
  }
  return first;
}

function crowdMove(
  w: TacticsHost,
  a: TacticAgent,
  arg: string | undefined,
  speed: number,
  dt: number,
): number {
  const st = a.st;
  const zone = arg ? w.zoneOf(arg) : null;
  if (!zone) return NaN;
  if (st.wait > 0) {
    st.wait = Math.max(0, st.wait - dt);
    return NaN;
  }
  const seed = strHash(a.id) ^ 0x5bd1e995;
  if (!st.spot) {
    const p = zoneSpot(zone, seed, st.visits);
    st.spotX = p.x;
    st.spotZ = p.z;
    st.spot = true;
  }
  const h = seek(a, st.spotX, st.spotZ, speed, dt, 0.2);
  if (Number.isNaN(h)) {
    st.visits++;
    st.spot = false;
    st.wait = CROWD_PAUSE[0] + (CROWD_PAUSE[1] - CROWD_PAUSE[0]) * hash01(seed, st.visits + 999);
  }
  return h;
}

/**
 * One step of a group: morale clock, the nearest enemy, the anchor of an advancing or
 * charging line, the ambush trigger and the charge's shock on enemy units (`shake`).
 * `look`: this step refreshes the nearest enemy (the sense rate).
 */
export function stepUnit(
  w: TacticsHost,
  unit: NpcUnit,
  dt: number,
  look: boolean,
  weaponsFree: boolean,
  shake: (target: NpcUnit, by: NpcUnit) => void,
  units: Iterable<NpcUnit>,
): void {
  const u = unit.st;
  const living = w.livingOf(unit.id);
  const first = living[0];
  if (!first) return;
  if (look) {
    let cx = 0;
    let cz = 0;
    for (const m of living) {
      cx += m.st.x;
      cz += m.st.z;
    }
    cx /= living.length;
    cz /= living.length;
    const foe = w.nearestEnemy(first.fights, cx, cz, 400);
    u.threatX = foe ? foe.x : cx;
    u.threatZ = foe ? foe.z : cz;
    u.threatD = foe ? foe.d : Infinity;
    if (first.mode === 'ambush' && u.phase === 'hidden') {
      const zone = parseBehavior(first.behavior).arg;
      const z = zone ? w.zoneOf(zone) : null;
      const inside = foe !== null && z !== null && inZoneShape(z, foe.x, 0, foe.z);
      if (weaponsFree || inside || (foe !== null && foe.d <= unit.fireRange)) u.phase = 'sprung';
    }
  }
  if (!ANCHOR_MODES.has(first.mode) || u.morale === 'broken') return;
  const { arg } = parseBehavior(first.behavior);
  const place = arg ? w.placeOf(arg) : null;
  if (!place || u.phase === 'arrived') return;
  const d = Math.hypot(place.x - u.ax, place.z - u.az);
  if (first.mode === 'charge' && u.phase === 'advance') {
    if (d <= CHARGE.quickenAt || u.threatD <= CHARGE.quickenAt) u.phase = 'charge';
  }
  if (first.mode === 'charge' && u.phase === 'charge' && look) {
    for (const other of units) {
      if (other === unit || other.st.shocked.includes(unit.id)) continue;
      const near = w
        .livingOf(other.id)
        .some((m) => Math.hypot(m.st.x - u.ax, m.st.z - u.az) <= CHARGE.shockRange);
      const foe = w.livingOf(other.id)[0];
      if (near && foe && enemies(first.fights, foe.fights)) shake(other, unit);
    }
  }
  const wavering = u.morale !== 'steady';
  const firing = first.mode === 'advance' && weaponsFree && u.threatD <= unit.fireRange;
  if (wavering || firing) return;
  const speed = u.phase === 'charge' ? CHARGE.speed : first.speed;
  if (d <= speed * dt + 0.05) {
    u.ax = place.x;
    u.az = place.z;
    u.phase = 'arrived';
    return;
  }
  u.ax += ((place.x - u.ax) / d) * speed * dt;
  u.az += ((place.z - u.az) / d) * speed * dt;
  u.heading = headingTo(u.ax, u.az, place.x, place.z);
}
