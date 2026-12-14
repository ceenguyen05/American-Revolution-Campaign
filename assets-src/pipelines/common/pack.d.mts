// Types for common/pack.mjs (so tests/unit can import the library under strict TypeScript).
import type { PackManifest, PackSummary, TierId } from '../../../src/core/assets/pack-format';

export interface PackRoots {
  out: string;
  publicPacks: string;
  blobPacks: string;
  work: string;
}
export interface PackSpec {
  id: string;
  enabled: boolean;
  label: string;
  pools: string[];
  assets: string[];
  files: string[];
  /** ART-26: pack ids this pack's glbs point into (the cast pack requires common). */
  requires?: string[];
  blobTiers: TierId[];
}
export interface PackEntry {
  path: string;
  bytes: number;
  sha256: string;
  data: Buffer;
}
export interface BuiltManifest {
  manifest: PackManifest;
  text: string;
  hash: string;
}
export interface LargestStatic {
  path: string;
  bytes: number;
}
export interface DiskPack {
  id: string;
  hash: string;
  dir: string;
  manifest: PackManifest;
}
export interface BudgetResult {
  problems: string[];
  totals: { stored: number; low: number; high: number; blob: number; git: number };
  summaries: PackSummary[];
  largest: Record<string, LargestStatic>;
}

export const DEFAULT_ROOTS: PackRoots;
export const SPEC_FILE: string;
export const REPO_ROOT: string;
export function mb(bytes: number): string;
export function sha256(data: string | Buffer): string;
export function readSpec(file?: string): { packs: Record<string, PackSpec> };
export function isRuntimeFile(rel: string): boolean;
export function readGlbJson(bytes: Buffer): { json: Record<string, unknown>; text: string };
export function glbReferences(glbPath: string, json: Record<string, unknown>): string[];
export function planPack(
  spec: PackSpec,
  roots?: PackRoots,
): Map<string, { src: string; json: boolean }>;
export function buildEntries(plan: Map<string, { src: string; json: boolean }>): PackEntry[];
export function checkEntries(spec: PackSpec, entries: PackEntry[], external?: Set<string>): string[];
export function planWithRequires(
  specs: Record<string, PackSpec>,
  id: string,
  roots?: PackRoots,
): { plan: Map<string, { src: string; json: boolean }>; external: Set<string> };
export function makeManifest(spec: PackSpec, entries: PackEntry[]): BuiltManifest;
export function describeBuilt(
  spec: PackSpec,
  built: BuiltManifest,
): { summary: PackSummary; largest: LargestStatic };
export function readPublicPacks(publicPacks?: string): {
  packs: DiskPack[];
  summaries: PackSummary[];
  largest: Record<string, LargestStatic>;
  problems: string[];
};
export function budgetFor(options?: {
  roots?: PackRoots;
  replace?:
    | { summary: PackSummary; largest: LargestStatic }
    | Array<{ summary: PackSummary; largest: LargestStatic }>;
}): BudgetResult;
export function formatReport(report: Pick<BudgetResult, 'summaries' | 'totals'>): string;
export function writePack(
  spec: PackSpec,
  built: BuiltManifest,
  entries: PackEntry[],
  roots?: PackRoots,
): void;
export function isCurrent(spec: PackSpec, built: BuiltManifest, roots?: PackRoots): boolean;
export function verifyPackOnDisk(pack: DiskPack, roots?: PackRoots): string[];
