/**
 * Third-party licence texts (UI-06). Pure: the Vite plugin in vite.config.ts hands in a reader
 * over `node_modules`, so the texts shipped are the ones the packages themselves carry (the MIT
 * and Apache licences ask that the notice travels with the code, MPL-2.0 asks for the licence
 * text; the Credits table alone does not carry it). The list mirrors the Libraries table of
 * CREDITS.md and a unit test keeps the two in step.
 */
import type { LicenseEntry } from './front-types';

interface Source {
  id: string;
  /** Name as the Libraries table of CREDITS.md prints it (the part before any bracket). */
  name: string;
  spdx: string;
  /** Path under node_modules, or a template built from another package's MIT text. */
  file?: string;
  /** Keep the text before this line (Vite's file continues with its bundled dependencies). */
  stopAt?: string;
  /** lil-gui ships no licence file inside three.js: its MIT text, with its own copyright line. */
  mitFrom?: { file: string; copyright: string };
  /** The Apache-2.0 text of another package, with the notice line of the code that ships. */
  apacheFrom?: { file: string; copyright: string };
}

export const LICENSE_SOURCES: readonly Source[] = [
  { id: 'three', name: 'three.js', spdx: 'MIT', file: 'three/LICENSE' },
  {
    id: 'rapier',
    name: 'Rapier',
    spdx: 'Apache-2.0',
    file: '@dimforge/rapier3d-simd-compat/LICENSE',
  },
  { id: 'bitecs', name: 'bitECS', spdx: 'MPL-2.0', file: 'bitecs/LICENSE' },
  {
    id: 'lil-gui',
    name: 'lil-gui',
    spdx: 'MIT',
    mitFrom: { file: 'three/LICENSE', copyright: 'Copyright (c) 2019 George Michael Brower' },
  },
  {
    id: 'vite',
    name: 'Vite',
    spdx: 'MIT',
    file: 'vite/LICENSE.md',
    stopAt: '# Licenses of bundled',
  },
  // Decoders that ship in the build (three.js loads them for KTX2 textures and meshopt meshes).
  {
    id: 'basis',
    name: 'Basis Universal',
    spdx: 'Apache-2.0',
    apacheFrom: {
      file: '@dimforge/rapier3d-simd-compat/LICENSE',
      copyright: 'Copyright Binomial LLC',
    },
  },
  { id: 'meshopt', name: 'meshoptimizer', spdx: 'MIT', file: 'meshoptimizer/LICENSE.md' },
  {
    id: 'ktx-parse',
    name: 'ktx-parse',
    spdx: 'MIT',
    mitFrom: { file: 'three/LICENSE', copyright: 'Copyright (c) 2020 Don McCurdy' },
  },
  {
    id: 'zstddec',
    name: 'zstddec',
    spdx: 'MIT',
    mitFrom: { file: 'three/LICENSE', copyright: 'Copyright (c) 2020 Don McCurdy' },
  },
];

const normalise = (text: string): string =>
  text
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+$/gm, '')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

/** Reads the licence files through `read(pathUnderNodeModules)`. Throws when one is missing or empty. */
export function buildLicenseEntries(read: (path: string) => string): LicenseEntry[] {
  return LICENSE_SOURCES.map((s) => {
    let text: string;
    if (s.apacheFrom) {
      text = normalise(read(s.apacheFrom.file)).replace(
        /^ *Copyright 20\d\d .*$/m,
        s.apacheFrom.copyright,
      );
    } else if (s.mitFrom) {
      const base = normalise(read(s.mitFrom.file));
      text = base.replace(/^Copyright.*$/m, s.mitFrom.copyright);
    } else {
      text = read(s.file!);
      if (s.stopAt) {
        const at = text.indexOf(s.stopAt);
        if (at > 0) text = text.slice(0, at);
        // Vite's file opens with a heading line; the licence itself starts at "MIT License".
        const mit = text.indexOf('MIT License');
        if (mit > 0) text = text.slice(mit);
      }
      text = normalise(text);
    }
    if (text.length < 200) throw new Error(`licence text for ${s.id} is missing or too short`);
    return { id: s.id, name: s.name, spdx: s.spdx, text };
  });
}

/** The entry for a Libraries-table name ("Rapier (`@dimforge/...`)" finds "Rapier"). */
export function licenseFor(
  entries: readonly LicenseEntry[],
  libraryName: string,
): LicenseEntry | undefined {
  const lower = libraryName.toLowerCase();
  return entries.find((e) => lower.startsWith(e.name.toLowerCase()));
}

/** One plain-text file for the build output (`licenses.txt`). */
export function licensesPlainText(entries: readonly LicenseEntry[]): string {
  const rule = '='.repeat(72);
  const parts = ['American Revolution: Campaign', 'Third-party licences', ''];
  for (const e of entries) parts.push(rule, `${e.name} (${e.spdx})`, rule, '', e.text, '');
  return `${parts.join('\n')}\n`;
}
