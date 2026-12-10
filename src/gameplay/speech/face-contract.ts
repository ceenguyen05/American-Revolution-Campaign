/**
 * The face morph contract (assets-src/pipelines/specs/morph-contract.json), read once.
 * Morph names never appear in engine code: the driver speaks the standard viseme set
 * (sil, PP, FF, TH, ...) and ARKit-style face units (eyeBlinkLeft, jawOpen), and finds the
 * contract morph built from each through the contract's `sources`. A morph the contract
 * drops or renames therefore turns its shape off instead of writing to a wrong slot.
 */
import contractJson from '../../../assets-src/pipelines/specs/morph-contract.json';

export interface ContractMorph {
  name: string;
  group: string;
  sources: Record<string, number>;
  does: string;
  range: [number, number];
  typical: [number, number];
}

export interface MorphContract {
  version: number;
  maxMorphs: number;
  conventions: { lodsWithMorphs: number[] } & Record<string, unknown>;
  morphs: ContractMorph[];
  presets: Record<string, Record<string, number> | string>;
}

export const MORPH_CONTRACT = contractJson as unknown as MorphContract;

/** Phoneme classes of the standard viseme set, silence excluded (it has no morph). */
export const VISEME_CLASSES = [
  'PP',
  'FF',
  'TH',
  'DD',
  'kk',
  'CH',
  'SS',
  'nn',
  'RR',
  'aa',
  'E',
  'I',
  'O',
  'U',
] as const;
export type VisemeClass = (typeof VISEME_CLASSES)[number];

/** Index of a contract morph built from `source`, or -1. */
function bySource(morphs: readonly ContractMorph[], source: string): number {
  return morphs.findIndex((m) => Object.prototype.hasOwnProperty.call(m.sources, source));
}

export interface FaceLayout {
  /** Contract morph names, in contract order (slot i = morph i). */
  readonly names: readonly string[];
  readonly count: number;
  /** Slots of every morph in the viseme group (the Σ ≤ 1 set). */
  readonly visemeSlots: readonly number[];
  /** Slot per viseme class (VISEME_CLASSES order), -1 when the contract has none. */
  readonly classSlot: readonly number[];
  readonly blinkL: number;
  readonly blinkR: number;
  readonly jawOpen: number;
  /** LODs whose meshes carry morphs. */
  readonly lodsWithMorphs: readonly number[];
  /** Tone name to weights per slot (the contract's starter presets). */
  readonly presets: ReadonlyMap<string, Float32Array>;
}

export function faceLayout(contract: MorphContract = MORPH_CONTRACT): FaceLayout {
  const morphs = contract.morphs;
  const names = morphs.map((m) => m.name);
  const visemeSlots: number[] = [];
  morphs.forEach((m, i) => {
    if (m.group === 'viseme') visemeSlots.push(i);
  });
  const classSlot = VISEME_CLASSES.map((c) => {
    const i = bySource(morphs, `viseme_${c}`);
    return i >= 0 && morphs[i]!.group === 'viseme' ? i : -1;
  });
  const presets = new Map<string, Float32Array>();
  for (const [tone, weights] of Object.entries(contract.presets)) {
    if (tone.startsWith('$') || typeof weights !== 'object') continue;
    const w = new Float32Array(names.length);
    for (const [name, v] of Object.entries(weights)) {
      const i = names.indexOf(name);
      if (i >= 0 && !visemeSlots.includes(i)) w[i] = Math.max(0, Math.min(1, v));
    }
    presets.set(tone, w);
  }
  return {
    names,
    count: names.length,
    visemeSlots,
    classSlot,
    blinkL: bySource(morphs, 'eyeBlinkLeft'),
    blinkR: bySource(morphs, 'eyeBlinkRight'),
    jawOpen: bySource(morphs, 'jawOpen'),
    lodsWithMorphs: [...contract.conventions.lodsWithMorphs],
    presets,
  };
}

export const FACE_LAYOUT = faceLayout();
