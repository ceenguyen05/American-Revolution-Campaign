import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { APP_VERSION, GAME_TITLE, versionLabel } from '../../src/core/version';

const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as {
  version: string;
};

describe('version', () => {
  it('reads the version from package.json', () => {
    expect(APP_VERSION).toBe(pkg.version);
    expect(pkg.version).toBe('1.0.0');
  });

  it('formats the footer label', () => {
    expect(versionLabel('1.0.0')).toBe('v1.0.0');
  });

  it('uses the official game name', () => {
    expect(GAME_TITLE).toBe('American Revolution: Campaign');
  });
});
