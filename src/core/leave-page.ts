/**
 * Leaves this page for another page of the game (next mission, retry, the campaign list, the
 * title). The history entry is replaced, never added to: with `assign`, the browser keeps the page
 * behind it whole for Back (textures, buffers, decoded audio, the drawing context), so memory grew
 * by a whole mission at every switch.
 */
export function leavePage(url: string, target: Pick<Location, 'replace'> = window.location): void {
  target.replace(url);
}
