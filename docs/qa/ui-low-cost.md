# Low cost of the title scene and the loading screen (L-46)

Date 2026-12-15. Owner: `level-ui-qa-engineer`. Spec: `tests/e2e/ui-low-cost.spec.ts` (opt-in: `UI_COST=1 PW_GPU=1 npx playwright test tests/e2e/ui-low-cost.spec.ts --workers=1`).

## Method

Machine: the baseline laptop (Intel UHD 620), Chrome in a window parked off-screen (`PW_GPU=1`), 1280x720, Low preset, WebGL2, main build on port 4280. Each variant is sampled for 10 s in three alternating rounds (A, B, A, B, A, B), so a load spike lands on both. Per sample: rAF interval median and p95, fps, long tasks (50 ms and over). Numbers are the median of the three rounds; the display ran at about 55 Hz (median interval 18 ms is a vsync frame here).

## Title scene

| Variant | fps | Median ms | p95 ms | Long tasks |
|---|---|---|---|---|
| Drawn harbour alone (what automation shows) | 54.8 | 18.0 | 18.4 | 0 |
| Harbour with the 3D ship over it (`titleship=1`, what a player sees) | 55.8 | 17.9 | 18.3 | 0 |

Both sit on every vsync frame with no long task. The 3D ship adds nothing measurable (one outlier frame of 53 ms and 179 and 143 ms on the harbour-only rounds were single stalls from other work on the machine). The harbour is a 2D canvas capped at 30 fps and the ship is one 540-line canvas at 30 fps, both paused while the tab is hidden, as their headers say. Result: the title scene passes the Low cost check.

## Loading screen and tips

Variant A holds the screen up (`loadingHold=60000`) over a running M11 (mission ready, fact on screen); B lets it go as normal. Samples start 2 s after `window.__mission` exists.

| Variant | fps | Median ms | p95 ms | Long tasks (3 rounds) |
|---|---|---|---|---|
| Screen up, fact showing (held) | 54.3 | 18.0 | 18.4 | 30 (26 of them, 2.9 s, in the first round: cold-cache pack decode behind the screen; 2 per round after) |
| Screen gone, mission live | 43.6 | 18.2 | 36.6 | 12 |

The screen itself costs nothing: while it is up the page holds every vsync frame (the scene behind it is drawn at most 4 times a second), the fact rotation is one timer every 8 s and one 0.4 s CSS fade. The lower figure in B is the live M11 level on the Intel GPU at Low (about 44 fps, above the 30 fps floor), not the screen. The facts in the three rounds were three different lines (the seeded walk moves on at each start). Result: loading screens and tips pass.

## Notes

- The first round of A shows what a cold start costs behind the screen (26 long tasks, 2.9 s of main-thread work while the mission's packs decode). The screen stays smooth because it is plain DOM, but a player on a cold cache waits that long; the starter pack streams in behind the title (ART-26) to shorten it.
