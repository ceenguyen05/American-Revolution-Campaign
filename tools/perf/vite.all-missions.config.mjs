// Same app with every written mission (released or not) in the data chunk, for measuring M1 to M24 with tools/perf/engine-probe.mjs.
//   ARC_DEV_PACK=0 npx vite build -c tools/perf/vite.all-missions.config.mjs --outDir <dir> --emptyOutDir --bypass-lock
import { mergeConfig, defineConfig } from 'vite';
import base from '../../vite.config.ts';
import { resolve } from 'node:path';
const real = resolve('src/missions/data/index.ts').replace(/\\/g, '/');
const unr = resolve('src/missions/data/unreleased.ts').replace(/\\/g, '/');
export default defineConfig(async (env) => {
  const b = typeof base === 'function' ? await base(env) : base;
  return mergeConfig(b, {
    plugins: [
      {
        name: 'eng-all-missions',
        enforce: 'pre',
        resolveId(id, importer) {
          if (importer && /main-app/.test(importer) && /missions\/data$/.test(id))
            return '\0all-missions';
        },
        load(id) {
          if (id === '\0all-missions')
            return `export * from ${JSON.stringify(real)}; export * from ${JSON.stringify(unr)};`;
        },
      },
    ],
  });
});
