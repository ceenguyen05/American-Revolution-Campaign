export const GAME_TITLE = 'American Revolution: Campaign';

export const APP_VERSION: string = __APP_VERSION__;

/** Footer label shown on the title screen, e.g. "v1.0.0". */
export function versionLabel(version: string = APP_VERSION): string {
  return `v${version}`;
}
