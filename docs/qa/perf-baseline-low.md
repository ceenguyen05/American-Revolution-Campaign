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


## Low baseline before the art pass (2026-12-15, laptop engine session)

Taken before any art change lands (the art worker was on a read-only audit). Method and tools are new and repeatable:
`ARC_DEV_PACK=0 npx vite build -c tools/perf/vite.all-missions.config.mjs --outDir <dir> --emptyOutDir --bypass-lock`
(the real app with all written missions and the real packs), then
`PW_GPU=1 node tools/perf/engine-probe.mjs <dir> <mission-id> --seconds 10 --eval "..."`.
`--eval` runs in the page with `g = __game`, so a scripted pose, `await shotNow(path)`, command toggles and the settle wait
(crowd `ready`) are all in one run. The probe waits for the crowd to be dressed, then measures 10 s at the mission spawn
(camera override cleared, so the intro cutscene shot is not what is measured).

| Item | Value |
|---|---|
| GPU | Intel UHD Graphics 620 (laptop i7-8650U, Windows 11), Chrome stable, headed window parked off-screen (`PW_GPU=1`), 1280x720 viewport |
| Preset | Low, WebGL2, dynamic resolution on (it stayed at 0.75: internal 960x540), `?test=1&seed=7&autostep=1&gputime=1` |
| Host load | Other workers were running tools (tsc, Vitest, Blender) on the same machine; a run that overlapped a gate reads 30 to 35 fps with p95 53 ms, GPU ms unchanged (see the M11 note). The rows below are the clean second round |

| Mission | fps | Frame median / p95 ms | GPU ms | Draws | Triangles | Dressed men | Crowd draws (per man) | Console |
|---|---|---|---|---|---|---|---|---|
| M10 `a4-midnight-ride` (stage 1) | 55.9 | 18.0 / 18.3 | 8.4 | 65 | 268k | 1 | 2 (2.0) | clean |
| M11 `a4-lexington-green` | 52.9 to 55.9 (30.3 in the overlapped run) | 18.2 / 20.4 | 11.5 to 16.0 | 155 to 159 | 761k to 882k | 27 | 68 (2.5) | clean |
| M12 `a4-north-bridge` | 51.8 | 18.0 / 35.6 | 13.9 | 160 | 520k | 34 | 50 (1.5) | clean |
| M15 `a5-trenton` (ferry stage) | 52.4 | 18.2 / 35.3 | 15.3 | 273 | 485k | 18 | 29 (1.6) | clean (BT-L35-04 verified) |
| M17 `a5-bemis-heights` | 55.6 | 18.1 / 18.3 | 12.7 | 211 | 264k | 26 | 38 (1.5) | clean |
| M19 `a5-monmouth` (one crew drilling, gun at 12 m) | 52.7 | 18.0 / 19.8 | 12.0 | 103 | 402k | 28 | 23 (0.8) | clean |
| M20 `a6-camden` | 55.6 | 18.0 / 18.4 | 12.8 | 74 | 316k | 20 | 39 (2.0) | clean |
| M23 `a6-redoubts` | 54.8 | 18.0 / 18.4 | 13.8 | 229 | 534k | 43 | 74 (1.7) | clean |

Reading: every mission start holds the 30 fps floor with room (the cap is the 60 Hz vsync; GPU time 8 to 16 ms on UHD 620).
Draws stay under the 400 budget (worst M15 ferry, 273). Triangles are under 800k everywhere except M11 at the spawn
(761k to 882k): its 27 men are mostly at LOD1 (the Low LOD1 band is 6 to 22 m), and the 27 men alone are about 400k triangles
(M11 with the crowd switched off: 353k). Not changed: the 22 m far swap on Low was lengthened on purpose in an earlier round (test
`anim-lod-swaps`); if M11 needs headroom, shorten it to about 16 m on Low and re-read the faces. Left to the Lead.

### BT-L33-01 (draws per dressed man)

Now 0.8 to 2.5 draws a man across M10 to M23 (it was about 11 per man on the model of the audit). Cause of the drop: E-14 (parts of
one material merged into one mesh from LOD1 on, and the crowd cap) plus the shipped LOD bands: most men are LOD2 or LOD3 (one to two
draws) and only the nearest are LOD1. Per-LOD for a British line man from the glb tables: 6, 6, 5 meshes at LOD1 to LOD3. Verdict: under
budget, closed.

### E-12 pieces measured

- Grass: **not built on Low at all** (`assemble.ts`: `preset.id !== 'low'`); zero cost there. Medium and up only.
- Water, M15 ferry stage: GPU 15.25 ms with the surface, 14.56 ms without: about 0.7 ms. M10 stage 1 with and without the surface
  read 8.4 and 10.8 ms (GPU clock noise larger than the water). No action.
- Trees: no run-time toggle; the earlier measure stands (0.4 ms per thousand, 30 draws for 500).
- Gun drill (M19): one crew drilling plus two firing on a timer, draws 103, GPU 12.0 ms, 52.7 fps (the same view without the guns:
  not separated, inside the run-to-run spread of about 1 ms). The third gunner costs about 8 draws and 1 ms at LOD1.
- Not done: the plain player test scene on WebGPU (26 to 35 fps in the earlier note) and the thermal soak (needs the machine to
  itself for an hour). They remain open under E-12.

### BT-L40-01

Pipeline fix, not an engine one: the merged LOD1 material of a building takes a flat colour for roof and chimney; the pipeline has to
write the LOD0 average colour into it. Art owns it (`docs/research/perf-budget-low.md`, "Measured after ART-33").


## Renderer crispness check, Medium to Ultra (2026-12-15)

What the renderer did above Low before this pass: anisotropic filtering was applied only to the terrain normal map and the ground
noise (4); every glTF and KTX2 texture from the packs stayed at the three default of 1 on all presets, so cloth, wood and walls
smeared at a grazing angle. Medium and High resolved with TRAA (High's `taau` was still TRAA, no upscaler; the upscaler landed later, see "Engine session 2" below), which softens the picture, and
Medium draws at 0.75 of 1080p with the browser stretching the canvas. Nothing sharpened the result. Low (FXAA) is unaffected by
everything below.

Changes (Medium, High and Ultra only; Low keeps its exact pipeline):

1. `src/render/texture-filter.ts` + `src/render/pack-gltf.ts`: every texture of every glTF material, and every standalone KTX2
   texture, gets the preset's anisotropy (Medium 4, High 8, Ultra 16, within `getMaxAnisotropy`). Low stays at 1.
2. `src/render/pipeline.ts`: a `sharpen` pass (three's contrast-adaptive `SharpenNode`) after the grade when the preset is temporal,
   strength 0.5 on TRAA and 0.7 on the TAAU path (scale 0 sharpest, 2 none). Debug: Post panel toggle "sharpen (traa)", and
   `?xp=nosharpen,noaniso` turns both off for a before and after.

Baseline set, `docs/qa/crisp/` (M19 at the ridge, 960x480 crops, same pose, crew dressed, smoke from the guns in the right half; the
`before` files are `xp=nosharpen,noaniso`):

| File | Preset, backend | Internal | GPU ms | Note |
|---|---|---|---|---|
| `medium-gl-before.png` / `-after.png` | Medium, WebGL2 | 960x540 | 24.0 / 25.8 | grass blades, soil and cloth edges visibly crisper |
| `medium-gpu-before.png` / `-after.png` | Medium, WebGPU | 960x540 | 20.6 / 21.6 | same |
| `high-gl-before.png` / `-after.png` | High, WebGL2 | 1280x720 | 41.6 / 42.0 | same, smaller step because scale is 1.0 |

Cost on the UHD 620: the sharpen pass is +0.4 to +1.9 ms (a full-screen five-tap pass); anisotropy is inside the noise. Neither
Medium (about 22 to 26 ms here) nor High (42 ms) is meant for this GPU; the numbers are for the delta only.

Findings left for others, not changed:
- **High terrain read grey and desaturated against Medium's olive green in the same view** (`high-gl-*.png` against
  `medium-gl-*.png`). Fixed since: it was the bloom pass, not the ground tier (see "Engine session 2" below, `bloom-*-before/after.png`).
- Medium renders at 0.75 scale and the browser upscales the canvas bilinearly: the sharpen pass hides most of it. A proper upscaler
  (TAAU with a render scale below 1) was the missing piece for High and Ultra; it is in now (High renders at 0.75, see below).
- No mipmap bias under TRAA (three has none in this build); the sharpen pass stands in for it.

## Engine session 2 (2026-12-15): M11 LOD, TAAU for High, bloom veil, gun crew arms

Rig: UHD 620 laptop, `PW_GPU=1` (real GPU, window parked off-screen), Low preset, WebGL2, 960x540 internal, built app with the repacked
packs (horse, props, headwear, arms), `tools/perf/engine-probe.mjs <dist> <mission> --seconds 10 --settle 6000`. The machine must be
idle: with another process at 99 % CPU (Windows servicing plus other test runs) the same build read 41 to 52 fps and a 36 ms p95 on M11,
so every number below is from an idle run, repeated. The shadow map redraws about every 100 ms on Low, so the triangle count alternates
between a low (no redraw) and a high (redraw) frame; `trisMax` is the redraw frame.

| Mission (Low, WebGL2) | fps | median / p95 ms | GPU ms | draws med / max | triangles med / p95 / max |
|---|---|---|---|---|---|
| M11 `a4-lexington-green` start (two rounds) | 54.4, 53.8 | 18.1 / 18.6, 18.7 | 15.2, 16.0 | 155 / 158 | 628k / 798k / 810k |
| M19 `a5-monmouth` start | 55.6 | 18.1 / 18.4 | 13.0 | 127 / 145 | 199k / 364k / 364k |
| M20 `a6-camden` start | 55.7 | 18.0 / 18.4 | 13.7 | 85 / 96 | 388k / 466k / 502k |
| M12 `a4-north-bridge` start (earlier today, same rig) | 55.7 | / 18.3 | 12.5 | | max 510k |

- **M11 triangles (task 1).** The start is 12 men between 4.8 and 5.4 m of the player, so shortening the far swap alone changed nothing;
  the near swap moved. Low `lodDistances` 6/22/40 to **5/16/40** (near, far, unused) in `render/anim/anim-system.ts`. Peak triangle frame
  over 120 frames: 894k (6/22), 882k (6/16), 773k (5/16), 676k (4/14). With 5/16 the redraw frame is 810k (budget 800k, 1 % over, only
  on the shadow-redraw frame; the median is 628k). A man at 5 m reads as LOD2 in a screenshot (the face and hands are the same set, the
  difference is the cloth bevel). Live: `__game.command('anim', 'lodDistances', [near, far, far2])` for a quick A/B; the anim panel
  shows men per distance band.
- **TAAU on High and Ultra (task 3).** High renders the scene at 0.75 and rebuilds the output with three's `TAAUNode`; Low and Medium
  are untouched (feature lists identical, Low 55.9 fps / 13.7 ms GPU on the test scene). High GPU ms on the test scene: 34.3 old (TRAA at
  full scale), 25.9 TAAU 0.75. M11 High: 35.4 ms TAAU, 38.8 TRAA at 1.0. Neither is meant for this GPU.
- **Bloom veil (Art extra B).** Medium, High and Ultra fed the whole sky pixel into the bloom blur, which washed the ground grey by an
  amount that depended on the render size. The input is now `clamp(hdr - 2, 0, 4)`; same pass count, no measurable cost. Medium M19
  52 fps / 18.7 ms GPU, High 31.6 fps / 30 ms GPU in the same pose. Low has no bloom.
- **M15 stage 2 gun drill live (task 4).** All five pieces bind to their crews after `tr-trot`; nearest `full`, next `timer`, the rest
  `audio`; 20 shots in a minute of mission time. At Knox's battery: 55.9 fps, p95 18.2 ms, GPU 12.9 ms, 95 draws, 359k triangles peak
  (190k between shadow redraws).
- **Gun crew arms (task 5).** The crew's arms now work: sponge, ram, vent, prime, aim, fire (match arm out, hand to the ear after the
  shot) and push, as an additive layer after the life layer (`render/anim/gun-work.ts`, hooked in `character.ts` and fed by
  `npc-dressed.ts`); LOD1 and LOD2 only, eased over 0.12 s, zero cost when nobody is at a gun. Measured at Knox's battery with the crew working (M15 `a5-trenton`,
  12 m from the gun, 10 s): 55.8 fps, p95 18.3 ms, GPU 13.3 ms, 75 draws (110 max), 214k triangles median (395k on the shadow redraw), console clean.
- **M20 `glGetProgramiv` warning.** Not reproduced on this rig (headless software GL and the GPU window, two loads each, console
  warnings captured by the probe: none). See the engine journal.

## Engine session 3 (2026-12-16): all 24 missions on Low, hitches, memory, stage-swap leaks

### Low sweep of all 24 missions

Rig as above (UHD 620, `PW_GPU=1`, Low, WebGL2, 960x540, 10 s window after a 6 s settle, built app with every mission, `tools/perf/engine-probe.mjs`).
The machine was shared with other test runs (CPU 60 to 99 %), which shows as a 36 ms p95 with an 18 ms median (a missed vsync on every shadow
redraw frame). Three missions read that way (M5, M21, M23); each was re-run and is listed from the re-run. Every mission is at or above 52 fps
with 0 console errors and 0 warnings. Budgets (45 fps, 400 draws, 800k triangles): none over on draws; one over on triangles (M5, fixed below).

| M | Mission | fps | p95 ms | GPU ms | draws med / max | tris med / max (k) | men | heap MB | note |
|---|---|---|---|---|---|---|---|---|---|
| M1 | `a1-the-walk` | 55.9 | 18.3 | 12.36 | 77 / 77 | 509 / 509 | 12 | 158 |  |
| M2 | `a1-below-deck` | 55.9 | 18.3 | 15.66 | 205 / 205 | 229 / 253 | 13 | 184 |  |
| M3 | `a1-road-south` | 56.2 | 18.3 | 13.16 | 91 / 115 | 297 / 592 | 2 | 172 |  |
| M4 | `a2-great-meadows` | 55.8 | 18.3 | 12.3 | 81 / 81 | 339 / 339 | 2 | 136 |  |
| M5 | `a2-monongahela` | 55.7 | 18.4 | 13.53 | 105 / 105 | 816 / 816 | 33 | 204 | 816k before the terrain shadow cull, 628k after |
| M6 | `a2-edge-hill` | 55.7 | 18.4 | 13.93 | 181 / 191 | 337 / 396 | 9 | 126 |  |
| M7 | `a3-distributor` | 55.6 | 18.4 | 11.67 | 122 / 122 | 327 / 327 | 4 | 147 |  |
| M8 | `a3-king-street` | 55.7 | 18.3 | 12.87 | 153 / 153 | 274 / 274 | 0 | 163 |  |
| M9 | `a3-teapot` | 55.8 | 18.4 | 11.87 | 67 / 83 | 148 / 296 | 2 | 174 |  |
| M10 | `a4-midnight-ride` | 55.7 | 18.3 | 10.74 | 66 / 66 | 269 / 269 | 1 | 202 |  |
| M11 | `a4-lexington-green` | 55.7 | 18.4 | 14.9 | 155 / 158 | 628 / 810 | 27 | 215 | shadow-redraw peak 810k (5/16 LOD swap) |
| M12 | `a4-north-bridge` | 55.9 | 18.3 | 12.47 | 159 / 159 | 510 / 510 | 34 | 213 |  |
| M13 | `a4-breeds-hill` | 55.6 | 18.3 | 14 | 122 / 123 | 441 / 446 | 35 | 233 |  |
| M14 | `a4-night-crossing` | 55.7 | 18.3 | 13.5 | 82 / 82 | 373 / 403 | 37 | 193 |  |
| M15 | `a5-trenton` | 52.8 | 21 | 14.43 | 272 / 276 | 485 / 632 | 22 | 218 | CPU-bound (272 draws); 52 to 53 fps, hitches 50 to 230 ms under load |
| M16 | `a5-oriskany` | 55.9 | 18.4 | 13.83 | 116 / 116 | 333 / 333 | 27 | 238 |  |
| M17 | `a5-bemis-heights` | 54.3 | 18.6 | 15.34 | 224 / 226 | 407 / 416 | 26 | 246 |  |
| M18 | `a5-valley-forge` | 55.6 | 18.4 | 12.2 | 131 / 155 | 222 / 392 | 20 | 224 |  |
| M19 | `a5-monmouth` | 55.9 | 18.3 | 12.15 | 143 / 145 | 356 / 364 | 24 | 209 |  |
| M20 | `a6-camden` | 55.6 | 18.4 | 13.58 | 85 / 96 | 388 / 502 | 20 | 222 |  |
| M21 | `a6-kings-mountain` | 55.7 | 18.3 | 12.71 | 143 / 144 | 378 / 379 | 47 | 220 | re-run, idle |
| M22 | `a6-cowpens` | 55.9 | 18.4 | 13.8 | 92 / 92 | 316 / 316 | 10 | 222 |  |
| M23 | `a6-redoubts` | 53.9 | 19.2 | 12.64 | 222 / 222 | 474 / 474 | 43 | 279 | re-run, idle |
| M24 | `a6-evacuation` | 54.6 | 18.6 | 13.68 | 191 / 192 | 411 / 412 | 48 | 303 |  |

Triangles are the `info.render` figure of the frame; on the shadow-redraw frame (about every 100 ms) it includes the shadow pass. Where median and
max are equal the window held only one kind of frame.

- **M5 Monongahela, 816k to 628k.** A layer-by-layer hide (`render diag hide`) showed the terrain was 215k of the 427k main-pass triangles and 174k of the
  390k shadow-pass triangles: the shadow pass redrew every selected terrain node, though the Low shadow box is 62 m wide. `Terrain` now orders its
  node selection so the nodes that reach the sun's shadow square (tested in the light's own axes against each node's real height range) come first, and
  the shadow pass draws only those (`onBeforeShadow`, `Sky.shadowFootprint()`). The test is exact, so no shadow is lost; Low only (one cascade). GPU 13.5
  to 13.2 ms; a screenshot against the old build differs by less than two runs of the same build differ from each other. Test:
  `render-terrain-shadow-cull.test.ts` (checks every dropped node against sampled ground points). The saving applies to every Low mission with terrain
  in view; M11's 810k peak is mostly men, not ground.
- **Trenton (M15)** is the heaviest on draws (272) and is CPU-bound: a 20 s CPU profile is flat (matrix updates 8 %, render-list projection 7 %, draw calls
  and uniform uploads the rest). Under a busy machine it shows 50 to 230 ms stalls; on an idle one 52 to 53 fps with none over 55 ms.

### Hitches (frames over 50 ms)

`engine-probe` now lists them (`over50`, `maxMs`, `hitches`, long-task `marks`) and takes `--prof` (a main-thread CPU profile of the window). With the
settle at 0 (the first 20 s after the first frame) M11 had none, M12 and M19 one of 53 ms each (3 frames), at 16 to 17 s of page time, the tail of the
load (crowd attach and pipeline builds finishing). With a 6 s settle all of M11, M12, M19 had none in 20 s. The only repeatable stalls are M15's, and they follow the
machine's load (22 over 50 ms with another process busy, 2 to 5 without). Nothing was changed: shader compile is already asynchronous
(`async-pipelines.ts`), the shadow redraw is already limited to every 100 ms, and no single function shows in the profiles.

### Memory per preset (M11 and M19, 9 s after the first frame, after two `gc()`)

| Preset | Mission | JS heap MB | geometries | textures | texture MB | buffer MB | renderer total MB |
|---|---|---|---|---|---|---|---|
| Low | M11 | 177 | 207 | 117 | 44 | 34 | 82 |
| Low | M19 | 187 | 175 | 96 | 40 | 24 | 66 |
| Medium | M11 | 181 | 210 | 148 | 99 | 34 | 139 |
| Medium | M19 | 146 | 96 | 112 | 95 | 4 | 100 |
| High | M11 | 183 | 211 | 150 | 129 | 34 | 169 |
| High | M19 | 138 | 93 | 112 | 125 | 4 | 131 |

(The M19 Medium and High buffer figures are low because the crowd had not finished dressing 9 s after the first frame on those presets.) The renderer's own tracking is
now in `state().render.memory` (`texturesMB`, `buffersMB`, `totalMB`) and `GPU_BUDGET_MB` (Low 160, Medium 260, High 420, Ultra 640) gives each preset a budget: one
warning is logged when a mission passes it. Compressed textures count as 0 bytes in three's tracker, so the texture MB are a floor.
The hard caps that exist in code held in every run: crowd cap 48 (Low) with 0 men capped, terrain selection under 1024 nodes.

### Mission-to-mission teardown

The app never swaps missions in one page: Play, Restart and Quit all go through `location.assign` (a clean page load), so a mission's memory is freed by the
browser. What does tear down and rebuild in one page is a **stage swap** (M10 Neck, M15 Trenton and others; `level/staged.ts`). I audited that with M15
(start stage to Trenton and back, `restore` of the checkpoint each way, heap after two `gc()`):

| | before | after the engine fix |
|---|---|---|
| geometries per round trip | +100 | +100 (props, Level's file, see below) |
| textures per round trip | +84 | +11 |
| JS heap per round trip | +30 MB | +13 MB |

- Fixed (render lane): `KitModels` (the glbs an environment loads) never disposed its geometries, materials and textures when the environment was torn down.
  `KitModels.dispose()` now does and `attachEnvironment` calls it. Textures per round trip fell from 84 to 11.
- Not fixed (Level's `src/level/`, request filed): `assembleLevel` takes its group down with `removeFromParent()` only, so each stage's primitive props (boxes, cylinders and
  merged props, about 100 geometries) stay uploaded; the V8 sampling profile attributes about 8 MB of retained geometry arrays after three swaps to the level chunk's
  clone path. `src/render/dispose-graph.ts` has `disposeGraph(group)` for it (disposes each geometry once, leaves materials and textures alone, detaches the group);
  `render diag watch` / `watch report` lists what leaked and `watch reap` proves the effect (geometries 494 to 321 in one call).
- A stage swap is rare (once or twice a mission) and the page reloads between missions, so the leak is bounded (about 13 MB per swap); it matters for Retry loops.

### Medium and High after the bloom change

Shots in `docs/qa/crisp/`: `review-<scene>-<preset>-bloom.png` (current build) against `review-<scene>-<preset>-nobloom.png` (`?xp=nobloom`), 1280x720,
Medium and High, WebGL2, spawn view: M10 night, M11 dawn, M12, M15 snow (M12 is April, so the snow scene is M15).

- **Bloom change: no regression.** M10 night keeps its lit-window glow (a soft halo, no veil; High shows the close-up ground bumps Medium lacks). M11 dawn and M12 are
  the same with and without bloom except around the sun and the lamps. Exposure and the bloom knee (2) and cap (4) stay as they are.
- **Found and fixed: Medium and High showed men near the map edge as grey ghosts (M15 landing).** Not the bloom (the `nobloom` shot is the same): the far-edge
  haze in `sky.ts` (`inset` against the map border, above Low only) hazed every fragment within 160 m of the map edge by up to 97 %, near or far, so
  a man 3 m from the camera on the last stretch of the map was almost fully fogged. The edge haze now fades in with distance from the camera (none inside 25 m, whole at 90 m,
  `EDGE_HAZE_NEAR_M` / `EDGE_HAZE_FULL_M`), so the horizon still melts into haze and near things keep their colour. Before and after:
  `review-m15-snow-{medium,high}-bloom.png` and `review-m15-snow-{medium,high}-edgefix.png`; Low for reference: `review-m15-snow-low.png`.
  Low has no edge haze and is unchanged.

## E-13 (2026-12-16): Medium and High sweeps, edge haze, Low guard, M15, crowd, textures

### Medium and High sweeps (M10, M11, M15, M19)

Rig as above (UHD 620, `PW_GPU=1`, WebGL2), idle machine at the start (3 to 4 % CPU), final E-13 build, 10 s window after a 6 s settle, spawn view.
Medium draws the scene at 960x540 (scale 0.75 of 1280x720) into a 960x540 canvas with TRAA. High draws the scene at 960x540 and upscales
with TAAU into a 1280x720 canvas. A first pass on a loaded machine read 15 to 50 fps and is discarded.

| M | preset | fps | p95 ms | GPU ms | draws med / max | tris med / max (k) |
|---|---|---|---|---|---|---|
| M10 | Medium | 58.6 | 17.4 | 16.15 | 123 / 123 | 428 / 428 |
| M11 | Medium | 36.6 | 33.6 | 26.1 | 226 / 227 | 1335 / 1384 |
| M15 | Medium | 46.5 | 33.4 | 20.1 | 368 / 368 | 837 / 860 |
| M19 | Medium | 53.5 | 33.4 | 16.92 | 206 / 206 | 544 / 544 |
| M10 | High | 43.3 | 33.5 | 22.78 | 121 / 121 | 759 / 759 |
| M11 | High | 31.4 | 50 | 30.62 | 243 / 243 | 1942 / 1942 |
| M15 | High | 35.3 | 33.6 | 27.06 | 366 / 366 | 1199 / 1199 |
| M19 | High | 38.9 | 33.5 | 24.65 | 226 / 226 | 1124 / 1124 |

TAAU cost (High with `?xp=notaau`, which is TRAA into a 960x540 canvas, so the difference buys the 1280x720 output):

| M | TAAU fps / GPU ms | no TAAU fps / GPU ms | TAAU cost |
|---|---|---|---|
| M11 | 31.4 / 30.62 | 37.8 / 25.31 | +5.3 ms |
| M15 | 35.3 / 27.06 | 43.0 / 21.73 | +5.3 ms |

All eight runs are above 30 fps; M11 High (31.4) has the least margin. **Open:** Medium and High loads took about 60 s and logged shader compile
give-ups ("shader compile gave up after 12000 ms", 48 on M10) with `glGetProgramiv` warnings; Low logs none. The build from before this round does the same (48 give-ups and 12 GL warnings on both; three M10 Medium loads each read 56 to 58 s old and 58 to 71 s new, the last pair equal), so it is not new. The cause is not found.

### Edge haze re-check, and the M9 wharf "blue silhouettes"

Contact sheets `docs/qa/crisp/edgehaze-{medium,high}-before-after.png` (old build left, new right; the High sheet lacks the M9 wharf row, that
capture failed). With the distance fade-in, M2 below deck goes from a white-out to a readable hold, and M10 (Neck), M9 (wharf) and M15 show
their colours instead of grey ghosts. M4 and M14 are unchanged.

The flat blue houses on M9's wharf are not the edge haze (identical with its strength at 0) but the bloom: facing the morning sun, the capped sun
disc fed a blur that veiled the backlit walls. `BLOOM_CAP` 4 to 1 brings the brick back; raising the knee does nothing; the M10 night windows look
the same at both values. Before and after: `docs/qa/crisp/bloomcap-m9-medium-{before,after}.png`. Low has no bloom. Live tuning:
`render diag bloom <knee>:<cap>:<strength>`, `render diag edgehaze <width>:<near>:<full>:<strength>`.

### Low guard (opt-in)

`npm run perf:guard -- <dist>` (`tools/perf/low-guard.mjs`; `--only id,id`; the probe takes `--assert`). Fails over 400 draws, 800k median or
900k peak triangles, or under 45 fps (`PW_GPU=1`). It is not part of `npm test` or CI. All 24 missions pass on the E-13 build: 57.4 to 59.9 fps, 66 to 275 draws, median triangles up to 629k, peak up to 714k (dev GPU, idle).

### M15 on Low: draws and CPU

About 272 draws at the spawn. By hiding groups (approximate; counts differ between shadow-redraw frames): level props about 69 (25 props), ice,
banks, drifts and houses about 100, boats 16, wall and fence runs 14, trees 11. The CPU profile is flat: matrix updates, render-list projection
and per-draw uniform and binding uploads.

- Done: placed buildings, floes and drifts no longer recompose their matrices each frame (`freeze-static.ts`). The saving is small:
  `scene.updateMatrixWorld()` read 1.0 to 1.3 ms thawed and 0.8 to 1.2 ms frozen, inside the noise on one of two rounds.
- Measured, not wired (Level's `assemble.ts`): `batchStatic` over the 25 props (58 meshes to 37) takes the frame from 272 to 246 draws. No fps
  change shows at vsync on this rig.

### Crowd and animation LOD (M19, M20, Low)

M19 updates about 6 of 25 rigs a frame; M20 updates all 20 (every man within the full-rate distance). The top JS entry is `updateMatrixWorld`
(bone matrices). Men between their turns now hold their matrices: M19 1.25 to 0.94 to 1.08 ms (3070 nodes); M20 unchanged. The gun crew arm pose
(`gun-work.ts`) allocated per man per frame; it no longer does (13 young-generation collections per 400k calls before, 2 to 4 after; test).

Soldiers past about 5 m had no shins: the uniform outfits ship stockings at LOD0 and LOD1 only. The coarsest stockings are now joined into the far
cloth mesh (LOD2 cloth 2833 to 4793 triangles a man, no extra draw).

### Texture growth per M15 stage round trip, and horse coats

M15 start to Trenton and back, three times: textures 112, 121, 130, 139 (+9 a trip); no geometry is left behind now that `assemble.ts` calls `disposeGraph`. The 9 are the wall and fence glbs in Level's own `KitModels` (`assemble.ts`), which is never disposed: with `disposers.push(() => models.dispose())` added in a scratch build the count stays at 106 on all four samples. It was +11 before this round; the other 2 were the placeholder ground mask in `GroundState`, now freed with the terrain.

The three horse profiles now wear `bay`, `chestnut` and `black` coat maps (checked on Low and High; maps named `coat_<id>` in `render diag`).
The GPU copies are released when the horse leaves the stage (texture count drops by one) and upload again on the next use.
