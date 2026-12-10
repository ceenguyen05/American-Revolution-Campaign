# Low perf baseline: slice thin builds (M10, M11, M12)

Owner: `gameplay-engine-lead` (E-12a). Later tasks compare against these numbers. Re-measure with the
same method and add a dated section below; do not overwrite this one.

## Machine and method

| Item | Value |
|---|---|
| Date | 2026-12-04 (capped and uncapped rounds), spec re-check 2026-12-07 |
| Machine | Laptop, Intel Core i7-8650U, Intel UHD Graphics 620 (driver 31.0.101.2127), 16 GB, Windows 11 Pro 26200 |
| Browser | Chrome 159.0.8154.6 (Playwright `channel: 'chrome'`), headed window parked off-screen (`PW_GPU=1`), 1280x720 viewport |
| Preset | Low, fixed scale 0.75 (test mode turns dynamic resolution off): internal 960x540 |
| Builds | `npm run build:mission -- <id> --no-typecheck` for `a4-midnight-ride` (M10), `a4-lexington-green` (M11), `a4-north-bridge` (M12), served from a temp dir |
| Query | `?test=1&seed=7&skipIntro=1&autostep=1&preset=low&renderer=webgl2&gputime=1` (and `renderer=webgpu`) |
| Views | At the mission spawn, after 30 frames plus 3 s: `spawn` = 8 s standing still; `turn360` = one steady full turn right over 8 s (`input` look 0.75 deg a step) |
| Metrics | fps and frame ms (median, p95) from rAF intervals; GPU ms = median of GPU timestamp queries (`state().render.gpuMs`); draw calls and triangles from `renderer.info` (median and max over the view) |
| Load | Other workers were running art pipelines on the same machine. Capped numbers are 2 rounds; one round of each had a load spike (marked). |

The thin builds use the test scene (procedural terrain, 240 box props, 1500 cone trees, figure proxies),
not the missions' own maps, and no packs. When set packs and real art land, numbers will move; that is
what this baseline is for.

Reproduce: `PERF_BASELINE=1 PW_GPU=1 npx playwright test tests/e2e/perf-baseline.spec.ts --workers 1`
(builds the three missions itself; `PERF_MISSIONS`, `PERF_BACKENDS`, `PERF_ROUNDS` narrow it). For
uncapped headroom add `--disable-gpu-vsync --disable-frame-rate-limit` to the launch args in a scratch
config that spreads `playwright.config.ts` (keep its off-screen window arguments).

## Results, Low

Capped = vsync at 60 Hz (what a player sees); round 1 / round 2. Uncapped = one round with vsync and
the frame limit off (headroom). GPU ms is from the uncapped round (the GPU clocks up; the capped
rounds read 8.6 to 12 ms for the same frames).

| Mission | Backend | View | Capped fps | Capped p95 ms | Uncapped fps | Uncapped median / p95 ms | GPU ms | Draws median / max | Triangles median / max |
|---|---|---|---|---|---|---|---|---|---|
| M10 | WebGL2 | spawn | 60.0 / 60.0 | 16.8 / 16.8 | 106.4 | 9.2 / 13.6 | 8.2 | 374 / 374 | 397k / 397k |
| M10 | WebGL2 | turn360 | 60.0 / 60.0 | 16.8 / 16.8 | 114.5 | 8.3 / 13.2 | 7.5 | 179 / 377 | 352k / 410k |
| M10 | WebGPU | spawn | 58.3 / 39.1 * | 16.8 / 66.4 * | 102.0 | 10.0 / 12.4 | 9.1 | 374 / 374 | 397k / 397k |
| M10 | WebGPU | turn360 | 59.8 / 33.4 * | 16.8 / 66.7 * | 98.3 | 9.9 / 14.4 | 9.0 | 179 / 377 | 352k / 410k |
| M11 | WebGL2 | spawn | 59.1 / 60.0 | 16.8 / 16.8 | 113.2 | 8.8 / 12.2 | 7.8 | 375 / 375 | 396k / 396k |
| M11 | WebGL2 | turn360 | 60.0 / 58.9 | 16.8 / 16.8 | 97.6 | 9.9 / 13.7 | 7.6 | 180 / 378 | 351k / 409k |
| M11 | WebGPU | spawn | 57.8 / 60.0 | 16.9 / 16.8 | 90.7 | 11.3 / 14.1 | 9.1 | 375 / 375 | 396k / 396k |
| M11 | WebGPU | turn360 | 59.6 / 60.0 | 16.8 / 16.8 | 97.8 | 10.1 / 14.0 | 8.8 | 179 / 378 | 351k / 409k |
| M12 | WebGL2 | spawn | 60.0 / 60.0 | 16.8 / 16.8 | 106.8 | 9.3 / 12.5 | 7.7 | 375 / 375 | 398k / 398k |
| M12 | WebGL2 | turn360 | 60.0 / 60.0 | 16.8 / 16.8 | 98.3 | 9.7 / 14.0 | 7.7 | 180 / 378 | 353k / 411k |
| M12 | WebGPU | spawn | 54.6 * / 59.1 | 33.3 * / 16.9 | 100.7 | 10.2 / 13.3 | 9.7 | 375 / 375 | 398k / 398k |
| M12 | WebGPU | turn360 | 58.9 / 59.9 | 16.8 / 16.8 | 100.2 | 9.8 / 12.3 | 9.2 | 179 / 378 | 353k / 411k |

\* Load spike from another worker's job during that view (the same view in the other round, and the
uncapped round, are clean). A trial run of M10 WebGL2 spawn during a type-check on the same machine
gave 37.7 fps, p95 50 ms: on this laptop, background CPU load shows up as missed vsync intervals long
before the GPU is the limit.

Budgets (Low, `src/core/presets.ts`): 400 draws and 800k triangles. All three missions sit at about
94 % of the draw budget at the spawn view (the 240 test-scene boxes are separate draws) and about
50 % of the triangle budget.

## Firefight with smoke, Low (E-12a)

Test scene, 80-man firefight (`npc battle 80 50`) 25 m from the player, the player facing it, plus a
full 48-puff smoke bank (`musket.smokeBank 48 <m>`) 0 to 6 m ahead. GPU ms medians, old / new pairs in
fresh pages, same build (the look switched with `musket.smokeLook`).

| Case | WebGL2 GPU ms | WebGPU GPU ms |
|---|---|---|
| Smoke off | 8.7 | 9.6 |
| E-07 look (3 blobs a puff, scene pass), bank at 0 m | 9.6 / 10.4 | 12.0 / 11.7 |
| Low look (1 blob, cut-off, half-res layer), bank at 0 m | 9.3 / 9.4 | 9.9 / 10.4 |
| Uncapped, bank at 0 m, E-07 look in a build without the layer | 9.0 to 10.3 | - |
| Uncapped, bank at 0 m, Low look | 7.9 / 9.4 | - |
| Empty particle layer, quiet scene (fixed cost) | +0.07 (6.66 to 6.78 vs 6.59 to 6.69) | - |

Capped fps in every smoke case: 59 to 60 on both backends. `tests/e2e/npc-combat.spec.ts` (PW_GPU)
now faces the fight with the 48-puff bank 6 m ahead and asserts WebGL2 at 45 fps or more: WebGL2 60.0,
WebGPU 60.0 (GPU 10.0 and 9.4 ms).

Medium spot check (same scene, bank at 6 m, E-07 look vs the Medium look, which only adds a 0.01
cut-off and a 400 m cap): WebGL2 51.6 / 52.2 and 49.3 / 47.4 fps, GPU 15.9 / 15.5 and 16.4 / 17.1 ms;
WebGPU 33 to 41 fps either way (noise under load). Medium is not tuned for this GPU.

## Test scene load stalls and the Rapier WASM file (E-12b, 2026-12-08)

Same machine and Chrome, off-screen headed window (`PW_GPU=1` arguments), 1280x720, Low, internal
960x540, `?scene=test&test=1&preset=low&autostep=1&gputime=1` with the dev pack (animated first-person
body). Other workers' jobs were running (CPU at 100 % in some rounds); treat single rounds as noisy.

**Cause of the "26 to 35 fps on WebGPU" reading.** Not a steady-state cost. The body loads a few
seconds after `ready()`, and three built its render pipelines synchronously inside a frame. CPU
profile (WebGL2): 9.7 s in `_completeCompile` (program link) across the load, one frame stalled 8.6 s;
WebGPU stalled 3.1 to 3.4 s. A 3 s warm-up + 6 s window (render.spec, E-14) lands on the stall,
more often on WebGPU. Once loaded, both backends hold 60.

**Fix.** `src/render/async-pipelines.ts`: render-path pipelines are created the way `compileAsync()`
creates them (WebGPU `createRenderPipelineAsync`, WebGL2 `KHR_parallel_shader_compile`); the object is
skipped until its shaders are ready, everything else keeps drawing. The first frame after a renderer
(re)build stays blocking (post quads). `?asynccompile=0` restores the old behaviour for comparison;
Renderer panel folder "Shader compile"; `state().render.asyncCompile` = `{ on, started, pending, blocking }`.

First 12 s after `ready()`, capped (two rounds each, same build, flag on / off):

| Backend | Render-path compiles | fps | Longest frame ms | Sum of frames over 50 ms |
|---|---|---|---|---|
| WebGPU | blocking (old) | 37.8 / 33.9 | 3083 / 3266 | 4483 / 4866 |
| WebGPU | async | 54.1 / 54.1 | 383 / 650 | 1100 / 1050 |
| WebGL2 | blocking (old) | 44.9 / 55.2 | 2567 / 517 | 3067 / 916 |
| WebGL2 | async | 53.0 / 56.0 | 600 / 317 | 1399 / 850 |

Blocking builds per load: 20 (WebGL2) / 25 (WebGPU) before, 5 / 10 after (all on the first frame).
The remaining load hitches (300 to 650 ms, sometimes up to 1.5 s on WebGL2) are JS-side node builds
(TSL to shader text, synchronous in three), shadow-pass material builds and texture uploads.

render.spec `Low fps` (PW_GPU, 3 s warm-up + 6 s): WebGPU 59.9 (E-14: 41.3), WebGL2 37.3 (one load
hitch in the window). Steady state after 12 s, uncapped: WebGPU 82.7 fps (GPU 9.96 ms), WebGL2 96.3
(8.73 ms); body off 89.2 / 94.1. WebGPU stays about 10 % behind WebGL2 here; auto-detect already picks
WebGL2 for integrated GPUs (`src/core/capabilities/picker.ts`, `igpu-legacy` and `igpu-modern`).

**Rapier WASM as a file.** `vite.config.ts` `rapierWasmFile()` (production builds only) replaces the
compat build's inline base64 with its own `rapier_wasm3d_bg.wasm` (hash-checked identical, same
package, no install). `physics-runtime` 4,612.98 kB (gzip 1,665.77) becomes 222.16 kB (gzip 38.96)
plus `rapier_wasm3d_bg-*.wasm` 3,292.22 kB (gzip 1,163.20): about 464 kB less over the wire and no
4.4 MB base64 string to parse and decode. Served as `application/wasm`, precached by the service
worker with the other `/assets/*` files. Headless, no cache, title to `ready()` with physics:
inline 6242 / 4705 / 4593 ms, file 6885 / 3992 / 3635 ms (round 1 noisy).

## Grass, water, crowd load and thermal soak (E-12c, 2026-12-08)

Same machine, Chrome and method as above (off-screen headed window, Low, internal 960x540, capped at
60 Hz, `&gputime=1`). Other workers' jobs (Blender, Vitest) were running throughout; GPU ms from the
timestamp queries is the steadier number. Test scene, camera at `&cam=0,2,-20,0,-8&hour=10`
(standing view over the stream valley), 6 s windows after a 4 s settle, three rounds.

**New systems.** Vegetation and water did not exist before E-12c (only the test scene's cone trees),
so there was nothing to tune: both were built to the Low budget and measured.
`&grass=1` (25,281 blades, 30 m, 2 segments a blade, one draw, no shadows) and `&water=1` (one plane,
level -4.5 m, no textures).

| View | Draws | Triangles | WebGL2 GPU ms (3 rounds) | WebGPU GPU ms (3 rounds) | fps |
|---|---|---|---|---|---|
| Base | 351 | 409,666 | 9.04 / 8.88 / 9.70 | 10.35 / 9.24 / 10.49 | 58.6 to 60 |
| Water | 352 | 409,668 | 8.93 / 8.98 / 9.65 | 11.14 / 10.49 / 11.93 | 60 (one 34 fps WebGPU round under load) |
| Grass | 352 | 485,509 | 9.97 / 10.05 / 10.53 | 12.06 / 11.40 / 11.80 | 57 to 60 |
| Grass + water | 353 | 485,511 | 9.73 / 9.91 / 9.29 | 11.47 / 11.80 / 11.86 | 60 |

Grass costs about 1 ms of GPU on WebGL2 and 1.5 to 2 ms on WebGPU; water is within the noise (opaque
plane, soft edge only at the waterline). The renderer counts all 75.8k grass triangles even though
the vertex shader collapses most of them (behind the camera, thinned, steep, under water), so the
triangle figure is an upper bound. Both stay inside the Low budget (400 draws, 800k triangles) with
room. First build of the grass read every blade's ground (12 height-texture loads a vertex); moving
those reads behind the cheap culling tests (`If`) took WebGL2 from 10.1 to 11.5 ms down to 9.7 to 10.5
(A/B in interleaved rounds, same machine). Water and grass on at once: +0.2 to +1.2 ms over the base.

**Crowd attach (E-11c dressed men, `compile()` hook).** Loading the S-24 crowd (24 militia + 55
farmers) into the running test scene on WebGL2, 6 s idle then load, rAF frame log: before the hook
(3 rounds) 2283 to 3150 ms of frames over 50 ms, 5 to 6 frames over 100 ms; with the hook 2617 to 3571
ms, 6 to 7 frames over 100 ms. No measurable change, so the hitches are not pipeline creation: the
hook counted 23 async pipeline starts (6 shadow-pass) and 5 blocking ones, all on the first frame
after the renderer build. What remains in the 0.5 to 0.9 s frames is texture upload, material and rig
cloning and head decoding. Kept (it makes `compile()` the one place that says "ready"). The real
cause is found and fixed in the next section (E-11d): GPU-thread shader compiles.

## Dressed-crowd attach (E-11d, 2026-12-09)

Same machine, Chrome and method (off-screen headed window, Low, `&gputime=1`, `PW_GPU=1`), same
79-man S-24 layout (24 militia within 25 m, 55 farmers beyond), fresh browser profile each run. The
spec is `tests/e2e/npc-attach.spec.ts`: 3 s idle, `mission.load`, every animation frame logged until
79 men are dressed (play) or until `npc.whenReady()` resolves plus 3 s (loading).

**Cause (E-12c guessed wrong).** A CPU profile showed the main thread idle during the 0.4 to 2.6 s
frames, and a Chrome trace (`gpu.angle`) showed `D3DCompile` calls of 100 to 430 ms each, one after
another, on the GPU process's main thread inside WebGL command flushes. Frames stall while ANGLE
compiles the pixel shaders of the new materials (capsule bodies, then the pool members' skin and
garment materials and their shadow variants): nothing in script can be "spread" because the page is
waiting on the GPU. Re-dressing the same 79 men a second time (programs and textures cached) costs
no frame over 67 ms, so per-man script work (compose about 3 ms, make about 3.7 ms) is small
beside the compiles. The 1.1 to 1.9 s frame at the mission load itself is the capsule program(s).

**Fix.** (1) `DressedCrowd` makes men through a queue: nearest first (men behind the player count
2.5x farther), under a per-frame script budget (3.5 ms in play, 14 ms while a loading screen waits;
at least one man a frame, at most six), skipping the frame when the previous one ran over 40 ms
(a compile in progress; at most 3 skips in a row). Capsules show until a man is dressed. (2)
Behind a loading screen, `whenReady()` first compiles each new kind of man (pool, head glb, outfit
glb): one hidden stand-in per kind under the ground with LOD1 to LOD3 shown, one batch
`RenderSystem.compile()` (main and shadow pass), then the men are let through, so their first draws
build nothing. `NpcSystem.whenReady()` (command `npc, 'ready'`) resolves when everyone dressable is
dressed, shaders are in and three frames have drawn; timeout 20 s.

Frames over 50 ms, S-24 layout, three runs each (count / sum ms / worst ms; times in s from the load):

| Backend | Mode | Frames > 50 ms | Sum ms | Worst frame | All dressed | Ready |
|---|---|---|---|---|---|---|
| WebGL2 | before (E-11c: six a frame at once) | 13 / 9 / 16 | 2034 / 2016 / 2533 | 483 / 517 / 683 | 3.0 to 3.7 | n/a |
| WebGL2 | after, play (no loading screen) | 4 / 3 / 7 | 1750 / 1300 / 1267 | 767 / 833 / 350 | 3.6 to 5.6 | n/a |
| WebGL2 | after, loading screen: during | 10 / 15 / 15 | 4283 / 5217 / 5149 | 1117 / 1800 / 1250 | 5.1 to 8.1 | 5.5 / 7.5 / 8.4 |
| WebGL2 | after, loading screen: visible after ready | 1 / 0 / 0 | 0 | 50 / 34 / 34 | | |
| WebGPU | before | 16 / 16 / 18 | 1483 / 1517 / 1617 | 183 / 250 / 250 | 2.4 to 4.1 | n/a |
| WebGPU | after, play | 6 / 5 / 8 | 550 / 434 / 750 | 133 / 133 / 133 | 3.5 | n/a |
| WebGPU | after, loading screen: during | 19 / 18 / 24 | 2050 / 1901 / 2434 | 367 / 233 / 250 | 4.0 to 5.1 | 4.5 / 4.6 / 5.6 |
| WebGPU | after, loading screen: visible after ready | 0 / 0 / 0 | 0 | 50 / 34 / 50 | | |

Reading it. With a loading screen awaiting `whenReady()` (the mission path) the player sees 92 to
124 frames after the reveal with none over 50 ms (the 50 ms entries are one 3-frame tick at 60 Hz
rounding; steady frames are 17 to 34 ms): the stalls happen behind the screen, 5 to 8 s on WebGL2
and 4 to 6 s on WebGPU. Without a loading screen the stalls are the same shader compiles, so they
cannot go away, but they roughly halve: fewer, shorter frames over 50 ms, the worst 0.35 to 0.83 s
on WebGL2 and 133 ms on WebGPU (before: 0.5 to 0.7 s and 183 to 250 ms). Play mode deliberately
does not run the stand-in warm-up (an earlier trial that always did compiled every LOD of every
kind during play: 5.6 to 7.8 s over 50 ms on WebGL2, worse than before). Main chunk unchanged at
29,273 B; `dress-attach` 22.06 kB lazy, `mission-npc` 87.9 kB lazy.

Tried and dropped: warming the capsule meshes with a zero-sized instance through `compile()`; the
compile hung intermittently (2 of 3 runs, never resolved) while the frame loop drew the same mesh.
The first stand-in batch compiles the capsules anyway (they are visible by then).

Not fixed here: the mission-load frame (1.1 to 2.4 s: capsule and mission-level programs) shows if a
loading screen does not await `whenReady()` or a mission has no pooled men; D3DCompile runs on the
GPU thread so only doing it behind a screen, or a warm Chrome shader cache on the second launch,
removes it. Fewer distinct programs would shorten it (art/material side: one outfit material graph
across pools).

**Thermal soak.** `SOAK=1 SOAK_MIN=10 PW_GPU=1 npx playwright test perf-soak` (new, opt-in): test
scene with grass and water, the 79 dressed men in the S-24 layout and a slow camera turn all the
time, sampled every 15 s for 10 minutes (40 samples), WebGL2:

| Window | fps | GPU ms | Notes |
|---|---|---|---|
| First two minutes | 36.5 | 17.8 | |
| Last two minutes | 35.2 | 16.2 | -3.6 % fps, GPU time did not rise |
| Worst sample | 28.4 | | p95 frame 50.1 ms; JS heap 164 to 145 MB (no growth) |

No thermal throttling trend over ten minutes on the UHD 620 laptop, but this scene (79 skinned men
with garment layers) is the heavy one: the same 30 to 37 fps band as the E-11c numbers with Blender
running on the machine, 30+ held on average and one sample under it. A first soak run was cut short
by the laptop suspending; the spec now counts samples rather than reading the clock.

## Warm-up benchmark (E-02b, 2026-12-08)

Reference scene at 960x540 on a detached canvas: 96x96 noise-splat terrain patch, 300 prop draws,
20 k alpha-tested grass cards, one 1024 shadowed sun, Low post chain (AgX, condition, FXAA). Intel UHD 620,
Chrome 158/159, WebGL2, GPU timestamp queries (headless Chrome here uses the real GPU; PW_GPU runs a headed
off-screen window).

| Run | GPU ms (median) | Frames | Init | Compile + warm-up | Total |
|---|---|---|---|---|---|
| headless forced, 6 runs | 11.4, 12.1, 12.2, 12.5, 12.8, 13.3 | 8 to 20 | 22 to 42 ms | 466 to 825 ms | 0.90 to 1.66 s |
| PW_GPU forced | 14.3 | 13 | 29 ms | 1100 ms | 1.58 s |
| PW_GPU first launch (auto budget 1.5 s) | 14.0 | 10 | 27 ms | 622 ms | 1.01 s |
| headless, cold first run | cut at the guard | | | | 3.25 s (forced budget 3 s + 250 ms guard, chunk load included) |

Scored 15 to 18 ms (x1.25 integrated bias) against the 6.0 ms Low threshold: Low with a 2.5x margin.
A frame costs about 29 ms of wall time in the loop (timestamp readback latency), so a 300 ms window gives 10
to 15 samples. Compile dominates the total; a cold shader cache can exceed the 1.5 s budget, in which case the
class prior (Low on this GPU) stands and the next launch retries. Main chunk unchanged at 29,273 B; the
benchmark chunk is 4.9 kB (2.4 kB gzip) and loads only when a run happens.


## Environment: mood sky, grade, kit trees (E-22, 2026-12-09)

Test scene `?scene=test&props=0&env=1`, Low preset, 960x540 internal, Intel UHD 620, Chrome, a headed
off-screen window, GPU timestamp queries (`&gputime=1`), 8 s with the camera walking 60 m so the tree field
updates every frame (median over ~480 frames; rAF stays at 16.7 ms vsync in every row).

| Case | GPU ms WebGL2 | GPU ms WebGPU | Draws | Notes |
|---|---|---|---|---|
| analytic Preetham sky, terrain only | 10.9 | 10.0 | 19 | before |
| mood sky + grade, no trees (day) | 9.8 | | 16 | the gradient dome costs less than the Preetham box (about -1 ms) |
| same with the grade off | 9.6 | | 15 | the grade is about 0.3 ms (a uniform branch plus about 20 ALU ops a pixel) |
| night sky (2400 stars, haze, moon) | 9.8 | | 23 | stars + haze + moon about +0.1 ms |
| 500 kit trees + 8 landmarks, day | 12.6 | 11.5 | 106 | trees 30 draws (all species, LOD0/LOD1/impostor), 59.7 k instanced tris, 138 of 500 culled by the frustum |

The tree field's CPU update (bands, culling, instance matrices) is 0.18 ms median for 500 trees (0.21 ms on
the WebGPU run) and does nothing while the camera stands still. A thousand trees costs the same draws, so only
the 0.4 ms per thousand trees scales. Main chunk unchanged at 29,273 B; the environment lands in the lazy
`scene` chunk (30.8 kB), the grade in the renderer chunk.

## First-person arms and gun (E-23, 2026-12-09)

Same machine and method as above (UHD 620, Chrome headed off-screen, Low, internal 960x540, `gputime=1`, test scene with
props, 7 s per view after a 2.5 to 4 s settle, rAF intervals and GPU timestamp queries). Placeholder musket (`&fp=0`) against the
ART-09 arms, `brown-bess-long`, British line coat arms. Other workers were running on the machine, so the capped rows differ by
noise; no row is worse than a 1 ms GPU difference that also shows in the other direction.

| Backend | View | Arms | fps | Frame median / p95 ms | GPU ms | Draws | Triangles |
|---|---|---|---|---|---|---|---|
| WebGL2 | hip | off | 45.2 * | 16.7 / 16.9 | 12.1 | 376 | 439k |
| WebGL2 | hip | on | 59.9 | 16.7 / 17.1 | 13.0 | 382 | 454k |
| WebGL2 | aim | off | 52.5 * | 16.7 / 16.9 | 12.3 | 376 | 439k |
| WebGL2 | aim | on | 54.1 | 16.7 / 33.3 | 9.1 | 382 | 454k |
| WebGL2 | reload | off | 57.0 | 16.7 / 16.8 | 12.5 | 376 | 439k |
| WebGL2 | reload | on | 57.8 | 16.7 / 17.5 | 12.5 | 382 | 454k |
| WebGPU | hip | off | 54.9 | 16.7 / 19.3 | 12.1 | 376 | 439k |
| WebGPU | hip | on | 59.8 | 16.7 / 17.0 | 12.3 | 382 | 454k |
| WebGPU | aim | off | 60.1 | 16.7 / 16.9 | 12.3 | 376 | 439k |
| WebGPU | aim | on | 60.0 | 16.7 / 16.8 | 13.1 | 382 | 454k |
| WebGPU | reload | off | 58.3 | 16.7 / 18.2 | 13.2 | 376 | 439k |
| WebGPU | reload | on | 59.2 | 16.7 / 18.1 | 14.4 | 382 | 454k |

`*` load spike from another process. Cost of the arms: 6 draws (4 to 5 gun parts, plus the arms meshes; the placeholder's four draws
are hidden) and about 15k triangles (arms LOD0 10.4 to 11.8k, gun LOD0 3.7 to 3.9k); GPU time is inside the run-to-run
spread (about 1 ms). CPU: the mixer updates 40 to 44 tracks and 64 bones for one skinned arms mesh set per frame; frames
stay at the 16.7 ms vsync interval. The skinned arms are the only new skinning cost (the placeholder had none). Main chunk 29,273 B
(arms, gun, clips and view are the lazy `fp-attach` chunk, loaded after the renderer starts); files at 512 tier: arms 106 to 146 KB,
gun 77 to 87 KB, clips 386 KB, gun textures 0.29 MB.
