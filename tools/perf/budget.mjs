/**
 * The Low budget a mission must stay under (AGENTS.md perf baseline, Low preset): the engine probe
 * asserts it with `--assert`, and `low-guard.mjs` runs every mission against it.
 *
 * Draws are the worst frame of the window (a frame over the cap is a hitch of its own); triangles
 * are the median frame, because the shadow map redraws every ~100 ms and that frame carries the
 * shadow pass too (its peak is reported, with a looser ceiling).
 */
export const BUDGET = Object.freeze({
  /** Most draw calls in any frame of the window. */
  drawsMax: 400,
  /** Median triangles per frame. */
  trisMedian: 800_000,
  /** Ceiling for the shadow-redraw frame. */
  trisPeak: 900_000,
  /** Lowest acceptable fps (UHD 620 laptop baseline is 30; sweeps hold 52 or more). */
  fpsMin: 45,
});

/** The 24 campaign missions in order (M1 to M24). */
export const ALL_MISSIONS = Object.freeze([
  'a1-the-walk',
  'a1-below-deck',
  'a1-road-south',
  'a2-great-meadows',
  'a2-monongahela',
  'a2-edge-hill',
  'a3-distributor',
  'a3-king-street',
  'a3-teapot',
  'a4-midnight-ride',
  'a4-lexington-green',
  'a4-north-bridge',
  'a4-breeds-hill',
  'a4-night-crossing',
  'a5-trenton',
  'a5-oriskany',
  'a5-bemis-heights',
  'a5-valley-forge',
  'a5-monmouth',
  'a6-camden',
  'a6-kings-mountain',
  'a6-cowpens',
  'a6-redoubts',
  'a6-evacuation',
]);

/**
 * What a probe `view` breaks, as readable lines (empty when it passes). `view` is the object
 * `engine-probe.mjs` reports: `drawsMax`, `trisMed`, `trisMax`, `fps`.
 * @param {{drawsMax: number, trisMed: number, trisMax: number, fps: number}} view
 * @param {typeof BUDGET} [budget]
 * @returns {string[]}
 */
export function checkBudget(view, budget = BUDGET) {
  const out = [];
  if (view.drawsMax > budget.drawsMax) out.push(`draws ${view.drawsMax} over ${budget.drawsMax}`);
  if (view.trisMed > budget.trisMedian)
    out.push(`median triangles ${view.trisMed} over ${budget.trisMedian}`);
  if (view.trisMax > budget.trisPeak)
    out.push(`peak triangles ${view.trisMax} over ${budget.trisPeak}`);
  if (view.fps < budget.fpsMin) out.push(`fps ${view.fps} under ${budget.fpsMin}`);
  return out;
}
