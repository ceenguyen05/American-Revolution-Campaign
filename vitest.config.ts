import { readFileSync } from 'node:fs';
import { defineConfig } from 'vitest/config';

const pkg = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
  version: string;
};

export default defineConfig({
  define: {
    __APP_VERSION__: JSON.stringify(pkg.version),
  },
  test: {
    include: ['tests/unit/**/*.test.ts', 'src/**/*.test.ts'],
    environment: 'node',
    // Wall-clock budgets in a few tests slow down 10x under CPU load; the default 5 s is for
    // quiet machines only (E-12c).
    testTimeout: 30_000,
    hookTimeout: 30_000,
  },
});
