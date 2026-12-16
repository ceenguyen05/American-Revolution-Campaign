# J-1 load and crash sweep

Run 2026-12-16. Jetson AGX, MODE_30W_ALL (clock state unreadable, sudo needs a password), headless Chrome 159, WebGL2 on the Tegra GPU through ANGLE gl-egl (WebGPU: no adapter), Low preset, seed 7, test=1, one mission at a time. Build: scratch all-missions build of the tree (`index.ts` temporarily extended, then restored and checksum-verified). Load time is from navigation to the loading screen clearing; fps and p95 are a 6 s rAF sample 4 s after the reveal, no sim stepping.

Result: **24 of 24 missions load clean, 0 with errors or failed requests.**

Relative figures only: Jetson numbers, not a Low-preset verdict for the laptop baseline.

| Mission | Id | Load s | fps | p95 ms | Draws | Heap MB | Errors | Failed req |
|---|---|---|---|---|---|---|---|---|
| M1 | a1-the-walk | 29 | 60.2 | 17 | 17 | 155 | 0 | 0 |
| M2 | a1-below-deck | 27 | 31.4 | 34 | 215 | 148 | 0 | 0 |
| M3 | a1-road-south | 30 | 56 | 33 | 120 | 158 | 0 | 0 |
| M4 | a2-great-meadows | 30 | 60.2 | 17 | 46 | 158 | 0 | 0 |
| M5 | a2-monongahela | 31 | 30.1 | 50 | 117 | 197 | 0 | 0 |
| M6 | a2-edge-hill | 29 | 34.5 | 50 | 178 | 150 | 0 | 0 |
| M7 | a3-distributor | 27 | 52.4 | 33 | 65 | 131 | 0 | 0 |
| M8 | a3-king-street | 30 | 49.1 | 33 | 153 | 176 | 0 | 0 |
| M9 | a3-teapot | 28 | 56.4 | 33 | 84 | 150 | 0 | 0 |
| M10 | a4-midnight-ride | 38 | 34.3 | 67 | 89 | 216 | 0 | 0 |
| M11 | a4-lexington-green | 30 | 31.5 | 50 | 54 | 202 | 0 | 0 |
| M12 | a4-north-bridge | 34 | 42.8 | 33 | 57 | 220 | 0 | 0 |
| M13 | a4-breeds-hill | 35 | 27.5 | 50 | 159 | 202 | 0 | 0 |
| M14 | a4-night-crossing | 27 | 50.1 | 33 | 59 | 170 | 0 | 0 |
| M15 | a5-trenton | 28 | 29.2 | 50 | 226 | 197 | 0 | 0 |
| M16 | a5-oriskany | 28 | 31.9 | 33 | 144 | 207 | 0 | 0 |
| M17 | a5-bemis-heights | 33 | 28.7 | 50 | 208 | 230 | 0 | 0 |
| M18 | a5-valley-forge | 31 | 36 | 33 | 118 | 197 | 0 | 0 |
| M19 | a5-monmouth | 32 | 30.5 | 50 | 108 | 221 | 0 | 0 |
| M20 | a6-camden | 28 | 38.1 | 33 | 50 | 183 | 0 | 0 |
| M21 | a6-kings-mountain | 35 | 23.9 | 50 | 139 | 204 | 0 | 0 |
| M22 | a6-cowpens | 30 | 51.2 | 33 | 18 | 198 | 0 | 0 |
| M23 | a6-redoubts | 35 | 20.3 | 67 | 201 | 257 | 0 | 0 |
| M24 | a6-evacuation | 44 | 17.3 | 83 | 232 | 283 | 0 | 0 |

Lowest fps: a6-evacuation 17.3, a6-redoubts 20.3, a6-kings-mountain 23.9, a4-breeds-hill 27.5, a5-bemis-heights 28.7.

Spec: `tests/e2e/jetson/load-sweep.spec.ts` (`SWEEP=1`). The 2026-12-15 first pass ran in software GL by mistake and was discarded.
