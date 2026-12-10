// Tool discovery shared by run.mjs and the Node steps.
//
// gltf-transform SDK: loaded from the globally installed CLI (@gltf-transform/cli 4.5.x), so the
// game's package.json gets no art-tool dependencies. Override the module folder with
// GLTF_TRANSFORM_MODULES. Everything is loaded through one createRequire so core, extensions and
// functions share a single @gltf-transform/core instance.

import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';

export const KTX_CANDIDATES = [
  'C:/Program Files/KTX-Software/bin/ktx.exe',
  path.join(os.homedir(), 'tools/KTX-Software/bin/ktx.exe'),
];

/** Which pipeline stages need each optional tool (named in --check-tools output). */
export const TOOL_USERS = {
  ktx: '70_optimize.mjs KTX2 texture stage (until installed, 70 writes WebP tiers instead)',
};

function firstLine(text) {
  return (text || '').split(/\r?\n/).find((l) => l.trim()) ?? '';
}

export function probe(cmd, args, opts = {}) {
  const r = spawnSync(cmd, args, { encoding: 'utf8', timeout: 60_000, windowsHide: true, ...opts });
  if (r.error || r.status !== 0) return null;
  return firstLine(r.stdout) || firstLine(r.stderr);
}

export function findKtx() {
  const candidates = [process.env.KTX_EXE, 'ktx', ...KTX_CANDIDATES].filter(Boolean);
  for (const c of candidates) {
    if (c !== 'ktx' && !existsSync(c)) continue;
    const v = probe(c, ['--version']);
    if (v) return { path: c, version: v };
  }
  return null;
}

export function gltfTransformModulesDir() {
  if (process.env.GLTF_TRANSFORM_MODULES) return process.env.GLTF_TRANSFORM_MODULES;
  const appData = process.env.APPDATA || path.join(os.homedir(), 'AppData/Roaming');
  return path.join(appData, 'npm/node_modules/@gltf-transform/cli/node_modules');
}

/** Load the gltf-transform SDK, meshoptimizer, sharp and gltf-validator from the CLI install. */
export async function loadGltfSdk() {
  const dir = gltfTransformModulesDir();
  if (!existsSync(path.join(dir, '@gltf-transform/core'))) {
    throw new Error(
      `gltf-transform SDK not found in ${dir}. Install the CLI (npm i -g @gltf-transform/cli@4.5) or set GLTF_TRANSFORM_MODULES.`,
    );
  }
  const req = createRequire(path.join(dir, 'noop.js'));
  const core = req('@gltf-transform/core');
  const extensions = req('@gltf-transform/extensions');
  const functions = req('@gltf-transform/functions');
  const meshopt = req('meshoptimizer');
  const sharp = req('sharp');
  const validator = req('gltf-validator');
  await meshopt.MeshoptEncoder.ready;
  await meshopt.MeshoptDecoder.ready;
  const version = JSON.parse(readFileSync(path.join(dir, '@gltf-transform/core/package.json'), 'utf8')).version;
  return { core, extensions, functions, meshopt, sharp, validator, version, dir };
}
