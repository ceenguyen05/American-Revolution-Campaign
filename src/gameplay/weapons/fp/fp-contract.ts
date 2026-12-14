/**
 * First-person arms, guns and drill clips (E-23): the binding contract with the ART-09 output,
 * as plain data. Pure: no three.js. The numbers are the ones in `fp.manifest.json` and
 * `assets-src/pipelines/specs/fp/stages.json`; the unit test checks them against both, and
 * the loaded manifest overrides clip durations at runtime.
 *
 * Packs: asset keys `fp/arms`, `fp/guns` and `fp/drill` (the `common` pack).
 */
import type { ReloadStageId } from '../musket-tuning';

export const FP_MANIFEST_PATH = 'fp/drill/fp.manifest.json';
export const FP_CLIPS_PATH = 'fp/drill/fp_drill.glb';
export const fpArmsPath = (outfit: string): string => `fp/arms/${outfit}.glb`;
export const fpGunPath = (variant: string): string => `fp/guns/${variant}.glb`;

/** Reload stage to clip (stages.json `stageClips`). */
export const FP_STAGE_CLIPS: Readonly<Record<ReloadStageId, string>> = {
  'half-cock': 'fp_load_half_cock',
  'handle-cartridge': 'fp_load_cartridge',
  prime: 'fp_load_prime',
  'shut-pan': 'fp_load_shut_pan',
  'cast-about': 'fp_load_cast_about',
  charge: 'fp_load_charge',
  'draw-rammer': 'fp_load_draw_rammer',
  ram: 'fp_load_ram',
  'return-rammer': 'fp_load_return_rammer',
  'check-flint': 'fp_check_flint',
  'pick-vent': 'fp_lock_work',
  'change-flint': 'fp_lock_work',
  'draw-charge': 'fp_load_ram',
};

/** Player actions to clip (stages.json `actionClips`). */
export const FP_ACTION_CLIPS = {
  idle: 'fp_idle',
  aim: 'fp_aim',
  raise: 'fp_raise',
  lower: 'fp_lower',
  'make-ready': 'fp_make_ready',
  fire: 'fp_fire',
  'butt-strike': 'fp_butt_strike',
  'bayonet-guard': 'fp_bayonet_guard',
  'bayonet-enter': 'fp_bayonet_enter',
  'bayonet-thrust': 'fp_bayonet_thrust',
  draw: 'fp_draw',
  stow: 'fp_stow',
} as const;

export type FpAction = keyof typeof FP_ACTION_CLIPS;

/** Clip seconds as authored (manifest `clips[].durationS`). */
export const FP_CLIP_SECONDS: Readonly<Record<string, number>> = {
  fp_idle: 4,
  fp_aim: 3,
  fp_raise: 0.5,
  fp_lower: 0.5,
  fp_make_ready: 0.9,
  fp_fire: 0.7,
  fp_load_half_cock: 1,
  fp_load_cartridge: 1.4,
  fp_load_prime: 1,
  fp_load_shut_pan: 0.6,
  fp_load_cast_about: 0.7,
  fp_load_charge: 1.4,
  fp_load_draw_rammer: 0.9,
  fp_load_ram: 1.9,
  fp_load_return_rammer: 0.9,
  fp_check_flint: 1,
  fp_lock_work: 2,
  fp_butt_strike: 0.8,
  fp_bayonet_guard: 3,
  fp_bayonet_enter: 0.5,
  fp_bayonet_thrust: 0.8,
  fp_draw: 0.7,
  fp_stow: 0.5,
};

/** Clips that repeat (stages.json `drive.loops`). */
export const FP_LOOP_CLIPS: ReadonlySet<string> = new Set([
  'fp_idle',
  'fp_aim',
  'fp_bayonet_guard',
  'fp_lock_work',
]);

/** Clips that have a `clip@variant` form, and which variants (manifest `clips[].variantClips`). */
export const FP_VARIANT_CLIPS: Readonly<Record<string, readonly string[]>> = {
  fp_load_charge: ['brown-bess-long', 'brown-bess-short', 'charleville', 'long-rifle'],
  fp_load_draw_rammer: ['brown-bess-long', 'brown-bess-short', 'charleville', 'long-rifle'],
  fp_load_ram: ['brown-bess-long', 'brown-bess-short', 'charleville', 'long-rifle'],
  fp_load_return_rammer: ['brown-bess-long', 'brown-bess-short', 'charleville', 'long-rifle'],
};

/** Crossfade between clips, seconds (stages.json `drive.crossfadeS`). */
export const FP_CROSSFADE_S = 0.12;

/** The lock falls at this clip time of `fp_fire`; the shot, flash and smoke go here. */
export const FP_FIRE_EVENT_S = 0.03;

/** Stages that do work in a loop rather than a fixed drill: the clip repeats at 1x. */
export const FP_WORK_STAGES: ReadonlySet<ReloadStageId> = new Set([
  'pick-vent',
  'change-flint',
  'draw-charge',
]);

/**
 * Loading stages that put the hands low in the frame: the view dips by this many degrees
 * (the arms keep their place in the world, so the hands come up into view). 12 to 18 was the
 * ART-09 request.
 */
export const FP_STAGE_DIP_DEG: Readonly<Partial<Record<ReloadStageId, number>>> = {
  'handle-cartridge': 14,
  prime: 16,
  charge: 16,
  ram: 14,
  'draw-charge': 14,
};

/** Gun glb part to the prop bone it hangs on (manifest `propBones.partBone`). */
export const FP_PART_BONES: Readonly<Record<string, string>> = {
  body: 'prop_gun',
  bayonet: 'prop_gun',
  cock: 'prop_cock',
  frizzen: 'prop_frizzen',
  rammer: 'prop_rammer',
};

/** Engine item id to gun variant (manifest `items`). Unknown ids keep the militia piece. */
export const FP_ITEM_VARIANTS: Readonly<Record<string, string>> = {
  'militia-musket': 'militia-musket',
  'brown-bess-long': 'brown-bess-long',
  'brown-bess-short': 'brown-bess-short',
  'long-rifle': 'long-rifle',
  'continental-musket': 'charleville',
};

/**
 * Item ids mission data uses for a gun the manifest names differently (E-30: M23's
 * `charleville-musket` is the `continental-musket` piece). Kept out of the table above, which
 * mirrors `fp.manifest.json`.
 */
export const FP_ITEM_ALIASES: Readonly<Record<string, string>> = {
  'charleville-musket': 'continental-musket',
};

export const FP_DEFAULT_VARIANT = 'militia-musket';

export function variantForItem(itemId: string | null | undefined): string {
  const id = itemId ? (FP_ITEM_ALIASES[itemId] ?? itemId) : null;
  return (id && FP_ITEM_VARIANTS[id]) || FP_DEFAULT_VARIANT;
}

/** Variants whose glb carries a bayonet (the militia piece and the rifle have none). */
export const FP_BAYONET_VARIANTS: ReadonlySet<string> = new Set([
  'brown-bess-long',
  'brown-bess-short',
  'charleville',
]);

/** Arms glbs the build ships (manifest `outfitArms`). */
export const FP_ARMS_OUTFITS = [
  'male-civilian-farmer',
  'british-line-infantry',
  'british-light-infantry',
  'british-gunner',
  'militia-minuteman',
  'continental-light-infantry',
  'sailor',
  'hunting-shirt',
  'militia-winter',
  'civilian-surtout',
  'continental-worn',
  'hessian-musketeer',
  'brunswick-grenadier',
  'french-grenadier',
  'lenape-plain',
  'haudenosaunee-trade-cloth',
] as const;

export const FP_DEFAULT_ARMS = 'male-civilian-farmer';

/**
 * The arms glb for a role outfit (`RoleDef.outfit`). Fourteen sets ship: the farmer's shirt
 * sleeves, the red coat (grenadier, officer and any other British wardrobe wear the line coat),
 * the minuteman, the Continental light infantry coat (every other Continental outfit not listed
 * wears it too), the sailor's jacket, and the ART-23 sets (hunting shirt, winter militia great
 * coat, civilian surtout, worn Continental coat, and the Hessian, Brunswick and French regimental
 * coats). Any other outfit takes the farmer's sleeves.
 */
export function armsForOutfit(outfit: string | null | undefined): string {
  if (!outfit) return FP_DEFAULT_ARMS;
  if ((FP_ARMS_OUTFITS as readonly string[]).includes(outfit)) return outfit;
  // A woman's outfit (`lenape-plain-f`) shows the same bare forearms: the male arms.
  if (outfit.endsWith('-f')) {
    const male = outfit.slice(0, -2);
    if ((FP_ARMS_OUTFITS as readonly string[]).includes(male)) return male;
  }
  if (outfit.startsWith('british-')) return 'british-line-infantry';
  if (outfit.startsWith('continental-')) return 'continental-light-infantry';
  return FP_DEFAULT_ARMS;
}

/** What the view reads from `fp.manifest.json` (the rest of the file is for the build). */
export interface FpManifest {
  version: number;
  mount: { node: string; fovDeg: number };
  clips: Array<{ name: string; durationS: number; loop: boolean; variantClips: string[] }>;
  guns: Record<
    string,
    {
      glb: string;
      itemId: string;
      bayonet: boolean;
      barrelM: number;
      anchors: Record<string, [number, number, number]>;
    }
  >;
  items: Record<string, string>;
  outfitArms: Record<string, string>;
}

/** Light shape check of a loaded manifest; the problems found, none when usable. */
export function checkFpManifest(m: unknown): string[] {
  const problems: string[] = [];
  const x = m as Partial<FpManifest> | null;
  if (!x || typeof x !== 'object') return ['not an object'];
  if (x.version !== 1) problems.push(`version ${String(x.version)}`);
  if (!x.mount || x.mount.node !== 'fp_mount') problems.push('mount node');
  if (!Array.isArray(x.clips) || x.clips.length === 0) problems.push('clips');
  if (!x.guns || typeof x.guns !== 'object') problems.push('guns');
  return problems;
}

/** Clip seconds from a manifest, over the built-in table for anything it lacks. */
export function clipSecondsFrom(m: Pick<FpManifest, 'clips'> | null): Record<string, number> {
  const out: Record<string, number> = { ...FP_CLIP_SECONDS };
  if (m) for (const c of m.clips) if (c.durationS > 0) out[c.name] = c.durationS;
  return out;
}
