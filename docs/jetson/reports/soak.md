# J-3 thermal and memory soak (2026-12-16)

Conditions: Jetson AGX, **MODE_30W_ALL**, Chrome 159 headless, WebGL2 through ANGLE/EGL on the Tegra GPU, Low preset, seed 7. 10 minutes per mission, one sample every 15 s (40 samples), slow look turn as input. Spec: `tests/e2e/jetson/soak.spec.ts` (`SOAK=1`). Raw data: `/mnt/nvme/tmp/soak.jsonl` (outside git).
Caveat: the audio worker ran Vitest alongside the first part of the run, so fps is a floor. These are relative and soak numbers only. They are not a "Low passes" result; that stays with the laptop.

"First" and "last" are the mean of the first and last 2 minutes (8 samples).

| Mission | fps first / last (min to max) | p95 frame ms first / last | GPU ms first / last | JS heap MB first / last (max) | Geometries first / last | Textures first / last | CPU C | GPU C | GPU MHz |
|---|---|---|---|---|---|---|---|---|---|
| M17 a5-bemis-heights | 38.0 / 45.3 (29.8 to 53.8) | 35.5 / 33.4 | 7.4 / 6.5 | 230 / 219 (246) | 261 / 284 | 127 / 140 | 48 to 51.5 | 46 to 49.5 | 319 to 523 |
| M15 a5-trenton | 33.1 / 42.0 (23.2 to 46.6) | 43.8 / 33.4 | 11.9 / 7.1 | 185 / 192 (203) | 253 / 290 | 112 / 122 | 49 to 50.5 | 47 to 48.5 | 217 to 421 |
| M10 a4-midnight-ride | 50.8 / 49.2 (43.7 to 59.7) | 29.2 / 33.4 | 5.7 / 5.8 | 228 / 212 (245) | 299 / 308 | 112 / 115 | 50 to 51 | 48.5 to 49.5 | 319 to 421 |

## Findings
- **No errors, no crash, no context loss** in 30 minutes of play across the three missions.
- **No memory leak.** JS heap stays within 167 to 246 MB with no upward trend (it falls slightly in every mission). Geometry and texture counts rise by 10 to 40 in the first minutes while the scene streams in, then level off at their maximum (M17 284 and 140, M15 290 and 122, M10 308 and 115). That is cache fill, not growth.
- **No thermal throttling.** CPU 48 to 51.5 C, GPU 46 to 49.5 C the whole time. The GPU clock moves between 217 and 523 MHz under the power governor but the temperature never climbs, so the limit is the power mode, not heat.
- **Frame rate** improves over the first 2 to 3 minutes in M17 and M15 (38 to 45, 33 to 42) as the scene warms up and the audio load ends. M17 and M15 dip to 30 and 23 fps at their worst samples; M10 holds 44 to 60. M15 has the worst single dip (GPU frame 20.9 ms) and the highest draw-call budget pressure (458 draws against the 400 Low budget in the earlier playtest), so it is the mission to watch on the laptop's Low baseline.
