/**
 * E-30: rain and snow fade out under cover (a barn roof, a tent, an arcade) and back in outside,
 * while the sky, fog and light stay as they are. `open` is the share of precipitation shown, 1 in
 * the open and 0 fully covered; it moves linearly over `SHELTER_FADE_SECONDS`. Pure.
 */
export const SHELTER_FADE_SECONDS = 0.4;

export function stepShelter(open: number, covered: boolean, dt: number): number {
  const step = Math.max(0, dt) / SHELTER_FADE_SECONDS;
  return covered ? Math.max(0, open - step) : Math.min(1, open + step);
}
