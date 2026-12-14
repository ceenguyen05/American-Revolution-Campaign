// gen_empty_kits.mjs: ART-25 kit manifests with no assets for the two M2 location sets (set-01-atlantic, set-02-philadelphia), so their pack ids resolve.
// The M2 layouts build everything from code props (hull, timber, bunk, pump, quay, plank), the Philadelphia waterfront uses the Boston stand-in pack
// (set-04-boston) and no kit id is missing (docs/ART-NEEDS.md section 6). A later pass adds real assets here and flips nothing else. Idempotent.
//   node assets-src/pipelines/tools/gen_empty_kits.mjs
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const OUT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'out');
const sets = [
  ['atlantic', 'set-01-atlantic', 'M2 map 1: the merchant ship between decks and weather deck (code-built props; no kit asset yet)'],
  ['philadelphia', 'set-02-philadelphia', 'M2 map 2 and M3: the Delaware anchorage and the Market Street wharf of 1750 (the Boston kit stands in; no Philadelphia asset yet)'],
];
for (const [set, pack, note] of sets) {
  const dir = path.join(OUT, `env-${set}`);
  mkdirSync(dir, { recursive: true });
  const kit = {
    version: 1, set, pack,
    notes: `ART-25 empty kit manifest: ${note}. Same conventions as env-props.kit.json; the asset list is empty on purpose.`,
    library: { path: `shared/env-${set}`, bytesPerTier: { '512': 0, '1k': 0, '2k': 0 }, shared: 'none' },
    totals: { assets: 0, glbBytes: 0 },
    assets: {},
  };
  const file = path.join(dir, `env-${set}.kit.json`);
  const text = `${JSON.stringify(kit, null, 2)}\n`;
  let old = null;
  try { old = readFileSync(file, 'utf8'); } catch { /* new */ }
  if (old !== text) writeFileSync(file, text);
  console.log(`${old === text ? 'same  ' : 'wrote '}${file}`);
}
