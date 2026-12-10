# ADR 0005: Engine technology

**Date:** 2026-12-02 · **Status:** accepted with rulings in ADR 0006 (gameplay-engine-lead, task T-01) · **Supersedes:** nothing · **Refines:** BRIEF §2, §6

## Context
BRIEF §2 lists defaults (three.js `WebGPURenderer` + TSL with a WebGL2 fallback, Rapier, an ECS, data-driven missions). §6 sets the bar: weighty movement, smoky volleys, 30+ fps on Low on an Intel integrated GPU, 60 fps at 1080p High on an RTX 3060 / M1, first interactive load under ~25 MB. ADR 0002 fixes grounded naturalism with AgX, 0.5–1 km² maps (ADR 0007) and Story/Standard/Veteran difficulty. This ADR turns those defaults into decisions the Phase 3 vertical slice ("The Midnight Ride" + "Lexington & Concord") can be built on, checked against the installed packages rather than memory.

**Installed and verified (2026-12-02):** `three` 0.187.0, `@types/three` 0.187.0, `@dimforge/rapier3d-simd-compat` 0.21.0, Vite 8.4, TypeScript 6.0, Vitest 5.1, Playwright 1.65.

**The baseline machine (user's laptop), measured, not assumed:**

| Probe | Result |
|---|---|
| `Get-CimInstance Win32_VideoController` | **Intel(R) UHD Graphics 620**, driver 31.0.101.2127, AdapterRAM 1 GiB (shared), 1920×1080 @ 60 Hz |
| CPU / RAM | Intel Core i7-8650U (4C/8T, Kaby Lake R, 15 W), 15.9 GB |
| Browsers | Chrome 158.0.8127.107, Edge 158.0.4370.45 |
| WebGPU in Chrome 158 (headed, real GPU) | **Available.** `adapter.info` = vendor `intel`, architecture `gen-9`, `device`/`description` empty (privacy-bucketed). `core-features-and-limits` yes, `texture-compression-bc` yes, `rg11b10ufloat-renderable` yes, `timestamp-query` yes, `shader-f16` yes, maxTextureDimension2D 16384 |
| WebGL2 (same browser) | `ANGLE (Intel, Intel(R) UHD Graphics 620 (0x00005917) Direct3D11 vs_5_0 ps_5_0, D3D11)`. S3TC + BPTC yes, ASTC no, `EXT_color_buffer_float`, `EXT_disjoint_timer_query_webgl2`, `WEBGL_multi_draw`, `KHR_parallel_shader_compile`, `EXT_clip_control` all yes |
| WASM SIMD | yes (required by the Rapier SIMD build) |

The probe and benchmark scripts lived in the session scratchpad. They launched the installed Chrome headed (for the hardware GPU path) with the window placed off-screen, against a `127.0.0.1` page, and touched no project files. Off-screen and on-screen frame rates matched, so requestAnimationFrame was not throttled. The UHD 620 is a 24-EU Gen9.5 part (~0.4 TFLOPS FP32) that shares dual-channel DDR4 with the CPU, so **memory bandwidth, not shader ALU, is the limit**. That drives most of the Low numbers in §4: low internal resolution, few full-screen passes, small shadow maps.

## Summary of decisions
| # | Topic | Decision |
|---|---|---|
| 1 | ECS | **bitecs 0.4.0** (SoA, maintained, snapshot serializer) behind a small typed wrapper. miniplex hasn't published since 2023 |
| 2 | Renderer | One `WebGPURenderer`; backend chosen by detection and passed as `forceWebGL`; three's automatic fallback kept as a safety net. All materials in TSL. Post via `RenderPipeline` with AgX. Everything the slice needs works on both backends; SSGI, volumetric fog and GPU-driven culling are WebGPU/Ultra extras |
| 3 | Detection | Requirement checks → GPU class from `adapter.info` / `WEBGL_debug_renderer_info` → ~2 s reference benchmark (both backends on integrated GPUs) → preset. Override and re-detect in Settings |
| 4 | Low preset | **WebGL2 on the baseline, 1280×720 output at 0.75 internal (960×540), dynamic 0.6–1.0, FXAA + AgX + height fog, one 1024² shadow cascade over 50 m, ≤ 400 draws, ≤ 0.8 M triangles, 25 k grass cards in 30 m, 512 textures, 24 full-rig NPCs** |
| 5 | Terrain | CDLOD over a resident R16 heightmap (USGS 3DEP corrected to 1775 shorelines), splat + slope triplanar, one-draw scrolling TSL grass, mesh LOD + octahedral-impostor trees, TSL water (SSR on Ultra) |
| 6 | Physics | Rapier KCC (2 cm offset, 35 cm autostep, 45° climb, snap 0.3 m), custom mantle, 60 Hz fixed step with interpolation, ballistic-segment musket rays with hit zones, **kinematic horse** with an authored gait model |
| 7 | Architecture | `core ← physics ← gameplay`, `core ← render`, ui/audio on `core` only; typed frame-queued event bus; time channels where the sim slows for the choice freeze and UI stays real-time; the engine implements ADR 0003's `MissionWorld` |
| 8 | Loading | ≤ 17 MB first interactive load; per-mission meshopt `.glb` with tiered external KTX2 via URL modifier; static Low + Blob High tiers, service-worker pack cache (ADR 0010); weighted monotonic progress including shader compile; Rapier loads lazily after the first title frame |
| 9 | Animation | Layered `AnimationMixer` (masked subclips, additive), data-driven state machines, two-bone IK, **camera on the head bone** (true first person) with a filtered socket, caption-timed visemes adapted from TalkingHead (MIT) |
| 10 | Debug/test | lil-gui (bundled with three) behind `?debug`; seeded RNG forks; fixed-step `?test=1` mode with a neutral `window.__game` hook; off-screen perf runs on the baseline |

## 1. ECS

**Decision: `bitecs` 0.4.0** (MPL-2.0), wrapped in a thin typed layer in `src/core/ecs/`.

| | bitecs | miniplex |
|---|---|---|
| Current version | 0.4.0, published 2025-12-06 (first release since 0.3.40 in 2023, a full rewrite) | 2.0.0, published 2023-07-16; nothing since |
| Repo activity | `NateTheGreatt/bitECS` pushed 2026-08-24, 1.5k stars, 25 open issues | `hmans/miniplex` pushed 2026-04-05, 1.1k stars, 26 open issues, no npm release in 3.4 years |
| Downloads (npm, week to 2026-12-01) | 23.1k | 10.2k |
| Size / deps | core `index.min.mjs` 16 KB, zero dependencies, types bundled | small, zero deps |
| Data layout | Components are any object you choose; idiomatic use is SoA typed arrays (`soa()` helper) indexed by entity id | Entities are plain JS objects; archetype buckets via `world.with('a','b')` |
| TS ergonomics | Good but manual: component types come from the arrays you declare; queries return `Uint32Array`-like id lists | Excellent: one `Entity` type, queries narrow it |
| Extras that matter here | `observe`/`onAdd`/`onRemove`/`onSet` hooks, relations (`createRelation`, `ChildOf`-style, `Wildcard`, `Pair`), hierarchy queries, **`bitecs/serialization`** with `createSnapshotSerializer`/`createSoASerializer` | React bindings, none of the above |
| License | MPL-2.0 (file-level copyleft: unmodified use is fine; if we ever patch a bitecs file, that file's source must stay public) | MIT |

Rationale:
1. **Maintained.** bitecs had a real release a year ago and an active repo. miniplex has not published since mid-2023. Picking a library that cannot ship fixes is the larger risk over a multi-week build.
2. **Fits the hot paths.** Our hot loops are physics-to-transform sync, projectile integration, NPC steering and animation LOD. SoA `Float32Array` columns sync with Rapier translations and three.js instance matrices without per-entity object allocation, so GC stays quiet on the i7-8650U. At our counts (≤ 300 NPCs, ≤ 500 live projectiles/particles-as-entities, ≤ 2 000 interactive props) either library is fast enough; bitecs keeps the headroom and avoids GC spikes that show up as hitches on weak laptops.
3. **Exact state dumps for tests.** The serialization subpath gives byte-exact world dumps for deterministic tests and the debug panel's "dump state" button. Checkpoints themselves use small per-system JSON (§6).
4. **Relations** model rider↔horse, musket↔carrier, squad↔formation slot without extra bookkeeping.

The ergonomics gap is closed with a small wrapper (one file, ~150 lines): `defineComponent<T>(schema)` returns a typed SoA store, `spawn(world, prefab)`, and typed `query()` helpers. Systems are plain functions `(world, dt) => void` composed with bitecs `pipe`.

Not chosen but noted: **koota** 0.6.6 (pmndrs, ISC, 96k weekly downloads, pushed 2026-12-03) is the active successor in the miniplex style. It is outside BRIEF §2's two options and its docs lean on React; if bitecs stalls, koota is the fallback, and the wrapper above keeps the switch local to `src/core/ecs/`.

Credit: add `bitecs` (MPL-2.0) to `CREDITS.md` when it is installed in Phase 3.

Source: `npm view bitecs|miniplex|koota version time.modified repository license`, `api.npmjs.org/downloads/point/last-week/*`, `api.github.com/repos/*`, and the bitecs 0.4.0 tarball's `dist/core/index.d.ts` and `dist/serialization/index.d.ts` (unpacked in the scratchpad, not installed).

## 2. Renderer and WebGL2 fallback

**Decision:** one renderer class, `WebGPURenderer` from `three/webgpu`, for both backends. We choose the backend explicitly from capability detection (§3) and pass `forceWebGL`; three's automatic fallback stays on as a safety net. Every material is a node material written in TSL, so one shader source runs on WGSL and GLSL ES 3.0. We never import the classic `WebGLRenderer`.

### How the fallback actually works in 0.187 (read from source)
- `src/renderers/webgpu/WebGPURenderer.js`: if `parameters.forceWebGL` is true the backend is `WebGLBackend`. Otherwise it is `WebGPUBackend` and the constructor sets `parameters.getFallback = () => new WebGLBackend(parameters)` (with a three `warn()` saying WebGPU is unavailable).
- `src/renderers/common/Renderer.js` `init()` (line ~899): `await backend.init(this)` inside `try`. On **any** throw it calls `this._getFallback(error)` and inits that backend instead. Only if the fallback also throws does `init()` reject. So `await renderer.init()` is mandatory before the first render, and a rejection means "no WebGL2 either", which routes to the unsupported screen.
- `src/renderers/webgpu/WebGPUBackend.js` `init()` (line ~201): requests the adapter with `featureLevel: 'compatibility'` and our `powerPreference`, throws `Unable to create WebGPU adapter` when it is `null`, then requests a device with **every** feature the adapter supports. If `navigator.gpu` is missing, the property access throws inside the same `try`, so that also falls back. After device creation, `compatibilityMode = !device.features.has('core-features-and-limits')`, and in compatibility mode it forces `renderer._samples = 0` (no MSAA). That is harmless for us because we use post AA, not MSAA.
- Device loss is surfaced through `renderer.onDeviceLost(info)`; uncaptured WebGPU errors through `renderer.onError`. We hook both: autosave, show a "graphics device was reset" card, rebuild the renderer.
- Which backend won: `renderer.backend.isWebGPUBackend === true` or `renderer.backend.isWebGLBackend === true`. Shown in the debug panel and stored with benchmark results.
- three's own console messages go through `setConsoleFunction` (exported from `three/webgpu`). In production we route them to a silent ring buffer that the debug panel can show, so the shipped console stays clean.

Renderer construction (Phase 3 `src/render/renderer.ts`):
```ts
new WebGPURenderer({ forceWebGL: backend === 'webgl2', powerPreference: 'high-performance',
  antialias: false, outputBufferType: preset.hdrTargets ? HalfFloatType : UnsignedByteType });
await renderer.init();
await renderer.compileAsync(scene, camera); // during the loading screen, see §8
```
`KHR_parallel_shader_compile` is present on the baseline machine, so `compileAsync` overlaps shader compiles with loading instead of stalling the first frame.

### Post stack
The post chain uses `RenderPipeline` (renamed from `PostProcessing` in r183; `src/renderers/common/PostProcessing.js` is now a deprecated wrapper). One scene `pass()` with MRT (`output`, packed `normal`, `velocity` only when a node needs them) and `pass.setResolutionScale(s)` for internal resolution. Tone mapping is `AgXToneMapping` (`src/constants.js` value 6; TSL implementation in `src/nodes/display/ToneMappingFunctions.js`), applied once by `RenderPipeline.outputColorTransform`.

I grepped every node in `examples/jsm/tsl/display/`, `lighting/` and `shadows/` for backend checks, storage writes, atomics and compute. Results:

| Effect | Node (import path under `three/addons/`) | WebGPU | WebGL2 | Notes |
|---|---|---|---|---|
| AgX tone map | core (`renderer.toneMapping = AgXToneMapping`) | yes | yes | All presets |
| FXAA | `tsl/display/FXAANode.js` | yes | yes | Low |
| SMAA | `tsl/display/SMAANode.js` | yes | yes | Medium alternative if TRAA ghosts on foliage |
| TRAA (temporal AA) | `tsl/display/TRAANode.js` | yes | yes | Needs velocity MRT, MSAA off. Medium+ |
| TAAU (temporal AA + upscale) | `tsl/display/TAAUNode.js` | yes | yes | Pairs with `setResolutionScale` for dynamic resolution. High/Ultra; candidate for Medium |
| FSR 1 (spatial upscale + sharpen) | `tsl/display/FSR1Node.js` | yes | yes | Low and Medium upscaler after FXAA. Measure: it costs two passes |
| GTAO | `tsl/display/GTAONode.js` (+ optional `DenoiseNode`) | yes | yes | Half-res. Medium+ |
| SSAO | `tsl/display/SSAONode.js` | yes | yes | Not used; GTAO is better per cost |
| Bloom | `tsl/display/BloomNode.js` | yes | yes | Medium+ (muzzle flash, lanterns). Low gets none |
| DOF | `tsl/display/DepthOfFieldNode.js` | yes | yes | Cutscenes and the choice freeze only, Medium+ |
| SSGI | `tsl/display/SSGINode.js` | yes, needs `rg11b10ufloat-renderable` (the node only checks this on WebGPU) | code runs, but too expensive | **Ultra on WebGPU only** |
| SSR | `tsl/display/SSRNode.js` | yes | yes | Ultra only (water and wet ground) |
| God rays | `tsl/display/GodraysNode.js` | yes | yes | Needs a shadowed directional light. High+ (dawn fog at Lexington) |
| Height fog | core `fog()` + `exponentialHeightFogFactor` (`src/nodes/fog/Fog.js`) via `scene.fogNode` | yes | yes | **All presets.** This is our main atmosphere |
| Volumetric fog | no post node exists; `VolumeNodeMaterial` raymarching (as in the `webgpu_volume_lighting` example) | yes | works, too slow | Ultra only, low-res. Everyone else gets height fog + smoke cards + god rays |
| Cascaded shadows | `csm/CSMShadowNode.js` | yes | yes | No backend checks in the file |
| Many small lights | `tsl/lighting/ClusteredLightsNode.js` | compute path | separate WebGL path (`_isWebGLBackend` branch) | Torches/muzzle flashes; Medium+. Low uses ≤ 4 real lights |

**WebGPU-only features and what Low/WebGL2 does instead.** In the WebGL backend, TSL "compute" is emulated with **transform feedback** (`WebGLBackend.compute()` calls `gl.beginTransformFeedback(gl.POINTS)`): each invocation can only write its own element, there are no atomics, no workgroup memory, and `count` must be a plain number (indirect counts are rejected with a warning). Storage buffers are read through PBO textures (`GLSLNodeBuilder.setupPBO`). So:
- **GPU culling + indirect draws** (and `pipelines/MeshletDrawingPipeline.js`, which returns early unless `isWebGPUBackend`): WebGPU only. WebGL2 uses CPU frustum culling per chunk and `BatchedMesh` (which uses `WEBGL_multi_draw`, present on the baseline machine). We design for the WebGL2 path first and treat GPU culling as a WebGPU bonus, never a requirement.
- **Particle integration** (musket smoke, sparks, dust): fits transform feedback's "write your own element" rule, so the same TSL compute runs on both backends. Fixed-size pools.
- **Grass placement:** done in the vertex shader from the instance index and a hash, not in compute, so both backends draw identical grass (§5).
- **SSGI, volumetric fog, SSR:** not on Low or Medium at all.
- **Timestamp queries:** available on both on the baseline machine (`timestamp-query` and `EXT_disjoint_timer_query_webgl2`), so GPU timings show in the debug panel on either backend when present.

## 3. Capability detection and preset auto-detect

**Decision:** a four-step detector in `src/core/capabilities/` that runs on first launch behind the "Click to begin" splash (so it never delays the first paint), stores its result in settings, and re-runs only when the GPU string or browser major version changes, or when the player presses **Re-detect** in Settings → Graphics.

**Step 0: hard requirements (sync, < 50 ms).**
| Check | How | If it fails |
|---|---|---|
| A GPU API | `navigator.gpu?.requestAdapter()` non-null, or a `webgl2` context | Unsupported screen: "This browser or graphics driver can't run the game" + minimum versions + how to update drivers |
| Not software rendering | WebGL unmasked renderer matches `/SwiftShader|llvmpipe|Basic Render Driver|Software/i`, or WebGPU `adapter.info.isFallbackAdapter` | Warning screen: "Hardware acceleration looks switched off" + steps for Chrome/Edge/Firefox + **Try anyway** (forces Low at 0.5 scale) |
| WASM SIMD | `WebAssembly.validate()` on a tiny module that uses one SIMD opcode (needed by `rapier3d-simd-compat`) | Unsupported screen (any browser with WebGL2 from 2021 on has it: Chrome 91, Firefox 89, Safari 16.4) |
| Float render targets | `EXT_color_buffer_float` on WebGL2 (always present on WebGPU) | Force `outputBufferType: UnsignedByteType`, Low |
| Pointer Lock + keyboard | `'pointerLockElement' in document`, no `(pointer: coarse)` only | "Desktop only" notice (LOCKED: desktop only) |
| IndexedDB | open a test DB | Non-blocking banner: progress lasts this session only (private windows) |

Minimum supported: Chrome/Edge 113+ for WebGPU, otherwise any desktop browser with WebGL2 and WASM SIMD (Chrome 91+, Firefox 89+, Safari 16.4+).

**Step 1: identify the GPU (async, < 100 ms).**
- WebGPU: `adapter.info` → `{vendor, architecture, device, description}`. On the baseline machine Chrome reports only `intel` / `gen-9` (device and description are blank for privacy), so we classify by vendor + architecture.
- WebGL2: `WEBGL_debug_renderer_info` → `UNMASKED_RENDERER_WEBGL`, e.g. `ANGLE (Intel, Intel(R) UHD Graphics 620 (0x00005917) Direct3D11 …)`. Firefox and Safari may return a generic string; that's fine, the benchmark decides.
- Also `navigator.hardwareConcurrency` (8 on the baseline), `navigator.deviceMemory` (Chromium only), `screen.width × devicePixelRatio`.
- A small regex table (`gpu-classes.ts`, unit-tested) maps the strings to a class: `igpu-legacy` (Intel HD/UHD 5xx–6xx, gen-9/gen-9.5/gen-11), `igpu-modern` (Iris Xe, gen-12+, Intel Arc iGPU, AMD Vega/680M/780M/890M), `apple` (M-series), `dgpu` (NVIDIA GTX 10xx+, RTX, AMD RX 5000+, Arc dGPU), `unknown`. The class is a prior and a ceiling, not the answer.

**Step 2: micro-benchmark (~2 s, once).** A hidden 960×540 canvas renders a reference scene built from engine code: splat-shaded terrain patch, 300 draw calls, 20 k alpha-tested grass cards, one 1024² shadowed sun, FXAA, AgX. After `compileAsync` (compile time excluded but recorded), it renders 60 frames:
- If timestamps are available (`trackTimestamp: true`, then `renderer.resolveTimestampsAsync('render')` → `renderer.info.render.timestamp`), the score is the **median GPU ms per frame**.
- Otherwise (Firefox masks the WebGL timer, Safari): render 10 frames back-to-back outside rAF, force completion with a 1×1 `readRenderTargetPixelsAsync`, and use wall time / 10. (`renderer.waitForGPU()` was removed in r18x; `Renderer.js` line ~1498 now only logs an error.)
- **Backend choice:** for `igpu-legacy`, `igpu-modern` and `unknown`, run the scene on **both** backends (~1 s each) and keep the faster one, preferring WebGL2 on a tie within 10%. This matters on the baseline: in the fill-bound scene, WebGL2 (ANGLE D3D11) beat WebGPU (D3D12) on the UHD 620 in 6 of 7 pairings, by 45–57% at 1080p and 7–38% at 960×540, while WebGPU at 720p swung between 37 and 61 fps (see §4 data). For `apple` and `dgpu`, use WebGPU directly. Ultra always requires WebGPU.

**Step 3: map score → preset.** Thresholds are on median GPU ms for the reference scene at 960×540 (≈ 0.52 MP):

| Score (GPU ms) | Preset | Class ceiling |
|---|---|---|
| > 6.0, or software renderer, or Step 0 forced | **Low** | — |
| 2.5–6.0 | **Medium** | `igpu-legacy` caps here |
| 0.8–2.5 | **High** | `igpu-modern` caps here |
| < 0.8 and WebGPU | **Ultra** | — |

Starting thresholds come from scaling the baseline (UHD 620 ≈ 0.4 TFLOPS lands Low with margin; an RTX 3060 is ~30× the shader throughput and should land High/Ultra). Phase 3 task E-02 records the real score on the baseline and calibrates. CPU modifier: `hardwareConcurrency ≤ 4` lowers ambient crowd density one step (never mission NPCs).

**Stored result** (`settings.graphics.detected`): `{ preset, backend, scoreMs, compileMs, gpuClass, gpuString, browserMajor, date }`. The Settings screen shows "Recommended: Low (detected Intel UHD Graphics 620, WebGL2)". Player overrides: preset, backend (Auto / WebGPU / WebGL2; a backend change needs a reload because the renderer is rebuilt), and every row of §4 individually ("Custom").

**Amendment (E-02b, 2026-12-08): the warm-up benchmark as built.** `src/core/capabilities/benchmark.ts` holds the pure half (scoring, thresholds, skip rules, a bounded runner); `src/render/benchmark.ts` is the reference scene, a lazy chunk fetched only when a run happens (the core reaches it through one dynamic import in `graphics.ts`, since render imports core). Differences from the text above:
- **One backend, not both.** Running both backends does not fit the budget on the baseline (shader compile alone is about 0.5 s). The benchmark runs on the backend the class prior picked (WebGL2 for integrated parts, which E-03 and E-12b measured), so the "keep the faster one" rule is dropped.
- **Budget.** The whole run (chunk load, renderer start, compile, frames) is cut at 1.5 s on first launch and 3 s for Settings > Re-detect; the service also stops waiting 150 ms later whatever the runner does. Compile time is recorded, not scored. A timed-out or failed run keeps the class prior and is retried on up to three later launches; a success or a software-GL skip is final.
- **Score.** Median GPU ms per frame (timestamp queries); behind a 1x1 readback where the timer is masked. A run whose p90 is over 1.5x its median scores at its p75. Integrated classes (`igpu-legacy`, `igpu-modern`, `unknown`) are scored 25 % slower than measured, so a part that only just clears a threshold stays on the lower preset. Needs 8 usable frames, else no score.
- **Skipped** under `?test=1`, with `?preset=`, on software rendering, in a hidden tab, and when a cap (memory, threads, texture size) already pins Low. `?bench=off` never runs it; `?bench=force` runs it anyway (QA).
- **Calibration, baseline UHD 620:** raw 11.4 to 14.3 ms over 9 runs, scored 15 to 18 ms against the 6.0 ms Low threshold, so Low with a wide margin. Thresholds for the other classes remain extrapolated (ADR 0006 ruling 8).
- Stored in `detected.benchmark`; shown in the Graphics debug panel (Benchmark folder) and `state().sections.graphics.benchmark`.

**Runtime guard (no surprise switches).** Dynamic resolution (§4) absorbs normal swings. If the 10-second average stays under 28 fps with the scale already at its floor, show a quiet toast in the pause menu suggesting a lower preset. The game never changes preset by itself mid-mission, because recompiling shaders causes a hitch worse than the low frame rate.

## 4. Preset budget table

### Measured on the baseline (UHD 620, Chrome 158, three 0.187)
A scratchpad micro-benchmark (not shipped) rendered a 1 km terrain proxy (131 k tris), 300 box props and 40 capsule "NPCs" as separate draws, 1 500 instanced trees, a 1024² shadowed sun, hemisphere light, exponential height fog, AgX and FXAA through `RenderPipeline`. Output canvas 1280×720; internal resolution set with `setPixelRatio`. Frame-rate limit and vsync were lifted, so the numbers are throughput, not 60 Hz caps. 4 s measured after 1.5 s warm-up.

| Scene | Internal res | WebGL2 fps (avg / p95 ms) | WebGPU fps (avg / p95 ms) |
|---|---|---|---|
| Light: untextured, no grass, ~395 draws, 0.5 M tris | 1280×720 | 141 / 10.0 (off-screen re-run 168) | 154 / 9.3 |
| Light, no shadows, no post, ~250 draws | 1280×720 | 219 / 6.0 | 172 / 11.0 |
| Light, 1 200 props (~1 350 draws) | 1280×720 | 61 / 19.1 | 67 / 17.6 |
| Light | 1920×1080 | 102 / 15.1 (8-bit targets: 113) | 117 / 13.1 |
| **Heavy:** + 4-layer triplanar splat terrain + 40 k alpha-tested grass cards in 40 m (0.66 M tris) | **960×540** | **81–85 / 19–20** | 61–76 / 18–21 |

Heavy rows come from three runs (forward order, reverse order, and an off-screen repeat) to separate thermal drift from real backend differences.
| Heavy | 1280×720 | 52–53 / 31–34 | 37–61 / 32–35 (unstable) |
| Heavy | 1920×1080 | 26–28 / 67–73 | 18 / 66–100 |

What this tells us:
1. **Draw calls cost ~10 µs each** on the i7-8650U ((16.4 − 7.1) ms / (1 349 − 395) draws, shadow pass included). 400 draws ≈ 4 ms of CPU before any game logic.
2. **The GPU is fill/bandwidth-bound past ~0.5 MP.** Heavy at 960×540 costs ~12 ms per frame; at 720p native it's ~19 ms, too close to the 33 ms Low budget once skinned characters, smoke and first-person arms are added.
3. **WebGL2 is the right Low backend on this GPU.** In the heavy scene it won 6 of 7 pairings (by 45–57% at 1080p, 7–38% at 960×540) with steadier frame times; the one WebGPU win (61 vs 53 fps at 720p) was not repeatable (37 fps on the next run). With light, CPU-bound scenes WebGPU was 8–15% faster with shadows and post on, and slower without. Because the answer depends on the GPU and the content, the detector benchmarks both backends on integrated GPUs (§3).
4. 8-bit output targets gained nothing at 720p (54.0 vs 53.4 fps) and ~11% at 1080p. We keep HalfFloat targets on all presets to avoid AgX banding in dawn skies and fog.
5. The real game adds skinning, textures with normal maps, particles and UI, so Low targets the 960×540 internal point, which ran at ~2.7× the 30 fps floor. Phase 3 task E-12 re-measures with real content.

### Budgets
"Mission NPCs" (anyone with an objective, a caption, or a gameplay role) are **identical on every preset**, so missions play the same everywhere. Presets only change render LOD, ambient crowd density and cosmetic effects. Physics runs the same everywhere (§6).

| | **Low** | **Medium** | **High** | **Ultra** |
|---|---|---|---|---|
| Target hardware → frame rate | Intel UHD 620-class iGPU → **30+ fps at 720p–900p** (aim 45 to absorb thermal throttling) | Iris Xe / Radeon 680M / GTX 1050 → 45–60 fps at 1080p | RTX 3060 / M1 → 60 fps at 1080p | RTX 3070+ / M1 Pro+ → 60 fps at 1440p+ |
| Backend | Whichever benchmarked faster (WebGL2 on the baseline) | Benchmarked | WebGPU preferred, WebGL2 allowed | WebGPU only |
| Output resolution | 1280×720 (window up to 1600×900, upscaled) | 1920×1080 | 1920×1080 | native, up to 2560×1440 (4K via scale) |
| Internal resolution scale | **0.75 of 720p = 960×540 (0.52 MP)** | 0.75 of 1080p = 1440×810 | 1.0 | 1.0 |
| Dynamic resolution range | 0.6–1.0 (768×432 to 1280×720), target 22 ms GPU frame (≈ 45 fps, leaving thermal headroom above 30) | 0.6–1.0, target 20 ms | 0.67–1.0, target 15 ms | 0.75–1.0, target 15 ms |
| AA / upscale | FXAA at internal res, bilinear upscale (FSR1 as an option, measured in E-12) | TRAA + FSR1 (SMAA if foliage ghosts) | TAAU | TAAU |
| Render targets | HalfFloat | HalfFloat | HalfFloat | HalfFloat |
| Shadows | Sun only, 1 cascade, **1024²**, 50 m, hardware PCF; NPCs cast within 25 m; grass never casts | CSM 2 cascades, 2048², 120 m | CSM 3 cascades, 2048², 250 m, soft PCF | CSM 4 cascades, 4096², 400 m |
| Draw calls (main + shadow) | **≤ 400** (≈ 4 ms CPU) | ≤ 800 | ≤ 1 500 | ≤ 2 500 (GPU culling on WebGPU) |
| Visible triangles (main pass) | **≤ 0.8 M** | ≤ 2 M | ≤ 4 M | ≤ 8 M |
| Grass | **25 k cards, 30 m radius**, wind in vertex shader | 60 k, 50 m | 150 k blades, 80 m | 300 k blades, 120 m |
| Trees | Full mesh ≤ 60 m, impostors to 400 m | ≤ 100 m, impostors to 800 m | ≤ 150 m, impostors map-wide | ≤ 250 m, impostors map-wide |
| View distance (far plane / fog end) | 600 m, height fog hides the edge | 1 000 m | 1 500 m | 2 000 m (whole map + horizon skirt) |
| Terrain LOD error (§5) | 4 px | 2.5 px | 1.5 px | 1 px |
| Texture tier (KTX2 max size) | **512** (1K for first-person arms, musket, hero faces) | 1K (2K hero) | 2K | 2K plus tiling detail normal maps (no 4K tier, ADR 0007) |
| Anisotropic filtering | 2× | 4× | 8× | 16× |
| GPU texture memory | ≤ 512 MB (shared RAM; adapter reports 1 GiB) | ≤ 1 GB | ≤ 2 GB | ≤ 3 GB |
| Post FX | **AgX, height fog, FXAA, one merged "condition" pass** (vignette, health desaturation/blur, choice-freeze desaturation). No bloom, AO or DOF | + GTAO half-res, bloom, DOF in cutscenes and the choice freeze, TRAA | + god rays, TAAU | + SSGI, SSR, low-res volumetric fog |
| Smoke / particles | 1 500 particles, hard-edged, half-res transparency pass | 4 000, soft particles | 10 000, soft + lit | 20 000, soft + lit + shadow-receiving |
| Dynamic lights | Sun + ≤ 3 nearest point lights, no point shadows | 16 (clustered) | 64 | 128 |
| Full-rig NPCs (≤ 25 m, every frame) | **24** | 48 | 96 | 150 |
| Mid-LOD NPCs (≤ 3 k tris, anim at ½–¼ rate) | 60 | 120 | 200 | 300 |
| Ambient crowd (impostors / vertex-animated) | 60 | 120 | 200 | 300 |
| Cosmetic ragdolls at once | 4 | 8 | 16 | 24 |
| Frame cap default | 60 (30 option) | vsync | vsync | vsync |

Dynamic resolution: a controller in `src/render/dynamic-res.ts` reads GPU frame time (timestamp queries when available, else CPU frame time minus measured CPU work), keeps a 0.5 s EMA, and steps `pass.setResolutionScale()` by 0.05 at most every 0.5 s with hysteresis (down at > 105% of target, up at < 85%). The HUD and captions are HTML, so they stay sharp at any scale.

## 5. Terrain, vegetation and water

### Terrain LOD: **CDLOD**, not geometry clipmaps
| | CDLOD (Strugar 2009) | Geometry clipmaps (Losasso & Hoppe 2004; GPU Gems 2 ch. 2) |
|---|---|---|
| Built for | Bounded heightmaps of any size, view-dependent LOD with smooth vertex morphing | Very large or unbounded terrain streamed around the camera through toroidal texture updates |
| Culling | Quadtree nodes are frustum-culled on the CPU before drawing | Rings around the camera are drawn whether in view or not |
| Our case | 0.5–1 km² per mission (ADR 0007). A 1 km × 1 km map at 1 m spacing is a 1025² height texture: **about 2 MB as R16, fully resident**, no streaming needed | The streaming machinery buys nothing at this size |
| Draw calls | All selected nodes go into **one instanced draw** (per-instance offset, scale, LOD level, morph range); +1 for the shadow pass | Similar |
| Works the same on both backends | Yes: height comes from a vertex texture fetch, which WebGL2 supports | Yes |

**Decision: CDLOD.** One shared 33×33-vertex grid mesh (65×65 on High/Ultra), a CPU quadtree with LOD ranges set from the preset's pixel-error target (§4), vertex-shader morphing between levels to hide pops, and normals from a baked RG8 normal map (no per-vertex finite differences). Typical selection at 1.7 m eye height: 40–120 nodes → 1 draw call.

**Heightmap pipeline** (engine owns the runtime format; the art pipeline scripts live in `assets-src/pipelines/terrain/`, coordinated with the art-director):
1. USGS 3DEP bare-earth DEM (public domain), 1 m where it exists, 1/3 arc-second (~10 m) otherwise, downloaded through The National Map.
2. Reproject to the local UTM zone, crop to the mission box plus a 200 m skirt.
3. Correct toward 18th-century ground: shoreline and fill masks drawn from Library of Congress period maps (e.g. Boston's Back Bay and Mill Pond were water; the Neck was a thin causeway), road cuts and modern embankments smoothed out. Masks are versioned vector files so every correction is reviewable.
4. Export **raw little-endian Uint16** heights (`.r16`), delta-encoded and gzipped. The browser decodes with the built-in `DecompressionStream('gzip')`. Not PNG: canvas decoding drops 16-bit PNGs to 8 bits.
5. Bake alongside it: normal map (RG8), splat weights (RGBA8, 1 texel per 1–2 m; a second map for 8 layers on High+), a far-distance color map, a distance-to-shore map for water, and a grass-density channel.

The same heights feed physics as a Rapier `ColliderDesc.heightfield(nrows, ncols, heights, scale)` (signature checked in `dist/geometry/collider.d.ts`). A unit test asserts that a downward Rapier ray and the CPU height sampler agree within 2 cm at 1 000 random points, which catches the row/column-major mix-up that heightfields are prone to.

### Terrain materials
- **Texture arrays** (KTX2 array textures) for the layers, so the terrain shader binds one texture per channel type instead of one per layer.
- **Low:** 4 layers (field grass, dirt/road, rock, mud), planar XZ projection, rock blended in by slope, and past 150 m a single sample of the baked far color map. About 5 samples per pixel.
- **Medium+:** triplanar on steep slopes only (TSL `triplanarTextures`, `src/nodes/utils/TriplanarTextures.js`), stochastic/hex tiling to hide repetition, normal and roughness layers. **High+:** 8 layers (adds shore sand, cobble, leaf litter, snow) and height-based blending.
- Benchmark check: 4-layer full triplanar (13 samples per pixel) over the whole ground still ran 81–85 fps at 960×540 on the baseline, so the Low plan has headroom.

### Grass: GPU-instanced TSL, one draw call
- One `InstancedMesh` per grass type (Low/Medium: crossed cards; High/Ultra: curved 5–7-vertex blades). Instances fill a **camera-centred grid that scrolls toroidally**: each instance's world XZ is `snap(camera, cell) + hash(instanceIndex)` jitter, computed in the vertex shader, so moving costs no CPU and no buffer upload.
- Height from the terrain height texture, density from the splat grass channel (a zero-density instance collapses to a degenerate triangle: vertex cost only, no fragments), colour variation from a low-frequency noise, wind from TSL noise scrolled by a wind uniform (direction and gusts also feed tree sway and smoke drift).
- Grass never casts shadows on any preset; it receives the sun shadow from Medium up.
- **WebGPU High/Ultra bonus:** a compute pass culls instances against the frustum into an indirect draw buffer. WebGL2 skips this and draws the full grid, which the benchmark shows is affordable at Low counts.
- Trampling (High+): a small top-down render target around the player and horse bends blades.

### Trees: mesh LODs + octahedral impostors
- Species set for New England 1775 (white oak, red maple, white pine, elm, birch, apple orchard trees, hedgerow scrub) from the art pipeline, each with 2–3 mesh LODs plus an **octahedral impostor** (8×8 views; albedo, normal and depth atlas baked in Blender by the art-director pipeline).
- One `InstancedMesh` per species per LOD band. The CPU assigns instances to bands per 64 m cell and rebuilds instance buffers only when the camera crosses a cell, not every frame. About 7 species × 3 bands ≈ 21 draws + shadows.
- Impostors blend between the 3 nearest frames in TSL and write depth, so fog and shadows work on them.

### Water
- One TSL water material for rivers (Concord River at the North Bridge, Charles River crossing), ponds and Boston Harbor: two scrolling normal maps (flow maps on rivers), Fresnel reflection of the sky environment map, depth-based absorption colour and shore foam from the baked distance-to-shore map.
- **SSR on Ultra only.** We don't use the planar-reflection `WaterMesh` addon, because it renders the scene a second time.
- Physics: water volumes are sensor colliders that switch the player to wading or swimming. Boats (Phase 4) are dynamic bodies with custom buoyancy forces.

**Implemented (E-12c, 2026-12-08), as built.** Grass: `src/render/vegetation/grass.ts`, one instanced draw of `preset.grass.count` blades on a lattice that the vertex shader slides into a square window around the camera (`grass-math.ts` holds the same formulas and the PCG hash, tested). Blade look comes from a hash of the world cell; blades are thinned by distance and density, collapsed outside the view cone, on slopes over 0.7 and under water, and the 12 height-texture reads run only for blades that survive the cheap tests. Low: 2 segments (5 vertices), no shadows either way, Lambert. Water: `src/render/water/water.ts`, one plane per body, unlit, with no textures at all: the normals are four sines (`water-math.ts`, also the CPU height for boats and wading), depth is the level minus the terrain height texture (soft shore, absorption colour, foam on the waterline), Fresnel mix of the fog colour and one sun glint. Both read the terrain's own height texture through `terrain/height-node.ts`. Both are test-scene only for now (`&grass=1`, `&water=1`); level assembly attaches them per mission with `attachGrass` / `attachWater`. Not built yet: tree bands and impostors (need ART-12 meshes), flow maps and the distance-to-shore bake, SSR on Ultra, displaced water on Medium and up.

## 6. Physics and character controller

**Decision:** Rapier `@dimforge/rapier3d-simd-compat` 0.21.0 on the main thread, behind a `PhysicsWorld` interface in `src/physics/` so it can move to a worker later if it ever costs more than 3 ms per frame on Low. 1 unit = 1 m (`world.lengthUnit` left at 1). All API names below are checked against `dist/control/character_controller.d.ts`, `dist/pipeline/world.d.ts`, `dist/dynamics/rigid_body.d.ts` and `dist/geometry/collider.d.ts`.

### Fixed timestep and interpolation
- `world.timestep = 1/60`. An accumulator on **scaled** sim time (§7) runs 0–5 steps per frame; past 5 it drops the remainder so a long hitch can't spiral. On Low at 30 fps that is 2 steps per frame. Budget: ≤ 2 ms per frame on Low for physics plus controller.
- Every rendered transform is interpolated between the previous and current step with `alpha = accumulator / dt`. This also keeps the choice freeze smooth: at 0.05× sim speed a step happens only every ~20 frames, and interpolation fills the gaps.
- Inputs are sampled per frame and consumed per step, so a recorded input stream replays identically (§10).

### Player: `KinematicCharacterController`
```ts
const kcc = world.createCharacterController(0.02);     // 2 cm skin offset
kcc.setUp({ x: 0, y: 1, z: 0 });
kcc.enableAutostep(0.35, 0.2, false);                  // 35 cm steps, 20 cm min width, not onto dynamic bodies
kcc.setMaxSlopeClimbAngle(45 * DEG);
kcc.setMinSlopeSlideAngle(50 * DEG);
kcc.enableSnapToGround(0.3);
kcc.setSlideEnabled(true);
kcc.setApplyImpulsesToDynamicBodies(true);
kcc.setCharacterMass(80);                              // nudges light props, crates, buckets
```
- **Verified** with a scratchpad Node script against the installed 0.21.0 build (`R.version()` = 0.21.0): with exactly these settings, a capsule walking at 4 m/s climbs a 30 cm step, is stopped by a 50 cm block, and won't climb a 55° slope. This also confirms the compat build runs in Node, so Vitest can test the controller headlessly.
- Body: `RigidBodyDesc.kinematicPositionBased()`. Collider: capsule radius 0.3 m, half-height 0.6 m (1.8 m standing).
- Our movement model sits on top: acceleration and friction curves per surface (mud slows, roads are fast), air control at 20%, gravity integrated by us, stamina and sprint, landing impacts. Each step: `computeColliderMovement(collider, desiredDelta, QueryFilterFlags.EXCLUDE_SENSORS, groups)` → `computedMovement()` → `setNextKinematicTranslation()`. `computedGrounded()` drives ground state, and `computedCollision(i)` gives hit normals for bumps and landing sounds.
- **Crouch:** swap to a capsule with half-height 0.25 m (≈ 1.1 m). Standing up first checks headroom with `world.castShape` upward. The camera eases between heights over 0.2 s.
- **Mantle / vault** (Rapier has no built-in): with forward input against an obstacle, (1) shape-cast a small box forward at chest height to find a wall within 0.6 m; (2) ray down from 0.35 m past the wall face and 1.3 m up to find the top; (3) `castShape` the standing capsule at the top for headroom. If the top is 0.5–1.3 m high and clear, hand off to a 0.45–0.7 s scripted curve (controller off, hands IK'd onto the ledge, camera dips). Fences under 1.2 m with clear ground beyond are vaulted rather than climbed onto. Under 0.35 m, autostep handles it.
- **Ladders:** sensor volumes tagged `ladder` switch to ladder movement along the ladder axis.

### Musket hits: short ballistic segments, not instant hitscan
- Each ball is a lightweight record (not a rigid body) advanced each step with gravity and simple drag. The segment from the previous to the next position is tested with `world.castRayAndGetNormal(ray, segLen, true, flags, groups, shooterCollider)`. Game-paced muzzle velocity is ~320 m/s (tunable in weapon data), so a 100 m shot takes ~0.3 s with visible drop. *(R-09, 2026-12-03: 320 m/s is a fair average over 100 m, not a muzzle value. Modern tests of genuine muskets measured 392–543 m/s at the muzzle, falling to ~285 m/s at 100 m. E-07 may use 400 m/s with drag; the game-numbers table in `docs/research/weapons-and-tactics.md` §6 is the tuning source.)*
- Spread is a cone from weapon accuracy × stance × movement × difficulty (Veteran is wider), applied at fire time with the seeded RNG (§10).
- **Hit zones:** NPCs within 60 m carry sensor colliders for head, torso, arms and legs on a kinematic body, posed from the animation at 30 Hz. Beyond 60 m it's one capsule. The hit returns zone + normal for damage, blood (respecting the Blood & Gore toggle) and decals.
- Near-miss whiz: segments passing within 1.5 m of the listener emit `projectile.nearMiss` for audio and a camera flinch.
- A 30-man volley is ~30 rays per step for under a second, well under 0.1 ms.

### Collision groups (16-bit membership/filter)
`STATIC`, `TERRAIN`, `PLAYER`, `NPC_BODY`, `NPC_HITZONE`, `HORSE`, `PROP_DYNAMIC`, `RAGDOLL`, `TRIGGER`, `WATER`, `INTERACTABLE`. Projectile rays hit `STATIC|TERRAIN|NPC_HITZONE|HORSE|PROP_DYNAMIC|PLAYER` and exclude the shooter. Defined once in `src/physics/groups.ts`, with a unit test for the bit masks.

### Horse: **kinematic, driven by our own gait model**, not a dynamic body
| | Dynamic body | Kinematic + KCC (chosen) |
|---|---|---|
| Momentum and weight | Free from the solver, but hard to tune: tips, slides on slopes, jitters on terrain seams | Authored: per-gait acceleration and braking, turn radius that grows with speed, a little skid. That's the "momentum" §6 asks for |
| Control and readability | Needs PID steering and anti-tip constraints | Exact, predictable for missions (the Midnight Ride has a timed route) |
| Obstacles | Physical | `computeColliderMovement` with a forward-oriented capsule (radius 0.55 m, half-length 0.9 m) at body height, autostep 0.5 m, snap-to-ground 0.5 m |
| Jumps | Impulse plus luck | Jumpable fence (< 1.2 m) found by shape-cast; scripted ballistic arc with a takeoff/landing window |
| Panic under fire | — | AI state reacting to `projectile.nearMiss` and cannon events |

Visual pitch and roll come from two ground probes (fore and aft legs), smoothed, with foot IK on the legs (§9). The rider is attached to the saddle bone; the first-person camera keeps the rider's head bone with gait-tuned bob. Carts and limbers (later) are dynamic bodies with joints; the horse pulling them stays kinematic and drives the joint anchor.

### Checkpoints and snapshots
Checkpoints follow ADR 0003's `CheckpointData = { runtime, world: WorldSnapshot }`. `WorldSnapshot.systems` holds **per-system dynamic state as JSON**: player transform, velocity, stance, health and mount; each live actor's and group member's transform, health, AI state and ammo; horses; moved dynamic props; time of day and weather; RNG state. Restoring rebuilds the static world from the mission pack and then applies this state. That's roughly 10–50 KB per checkpoint.

We deliberately do **not** put `world.takeSnapshot()` into checkpoints: it serializes every collider, including the terrain heightfield (a 2049² map is ~16 MB of floats), and checkpoints happen at calm beats where exact solver continuity doesn't matter. `takeSnapshot()`/`World.restoreSnapshot()` and the bitecs `createSnapshotSerializer` are used for tests and the debug panel's "dump state" button, where exact replay matters. A Vitest test round-trips a Rapier snapshot and asserts identical positions after 120 further steps.

Rapier is deterministic for the same build, inputs and step order on the same machine. The SIMD build is not promised to be bit-identical across CPUs, which is fine: we only need same-machine replay for tests.

## 7. Game loop and architecture

### Module boundaries
| Folder | Owns | May import |
|---|---|---|
| `src/core/` | boot, config, settings store, capabilities + presets (§3–4), clock and time channels, game loop, typed event bus, ECS wrapper (bitecs), seeded RNG, asset/pack loader (§8), debug-panel registry, test hooks (§10), save store (ADR 0003) | nothing from other `src/` folders; `three` only for math types |
| `src/render/` | renderer + `RenderPipeline` per preset, dynamic resolution, terrain/vegetation/water/sky, particles and smoke, decals, impostors, first-person camera, animation runtime (`src/render/anim/`: mixer layers, IK, visemes) | `core`, `three` |
| `src/physics/` | Rapier init, `PhysicsWorld`, collision groups, character controller, horse locomotion core, ballistics queries | `core`, Rapier |
| `src/gameplay/` | ECS components + systems: player, weapons, horses, NPC AI and behaviors, interaction, damage, perception/stealth, the engine's `MissionWorld` implementation (`src/gameplay/mission-host/`) | `core`, `physics`, `render` (through narrow interfaces), `src/missions` types |
| `src/missions/` | schema, validator, grading, runtime (architect + historian) | `core` types only; never engine internals (ADR 0003 §8) |
| `src/ui/`, `src/audio/` | HTML overlay; Web Audio | `core` (event bus, read-only HUD model, settings). Never `three` or Rapier |

Proposed enforcement: ESLint `no-restricted-imports` per folder, in the architect-owned config (§14 question 5). Gameplay talks to render by writing ECS components (`Transform`, `AnimParams`, `CameraRig`, `VfxRequest`); render systems read them. Nothing passes three.js objects across the boundary except inside `render`.

### Event bus
Hand-rolled and typed (~50 lines, `src/core/events.ts`). One `EventMap` interface lists every event name → payload type, e.g. `'weapon.fired': { shooter: Eid; pos: V3; dir: V3; weapon: string }`. Payloads are plain data (entity ids, numbers, strings), never three or Rapier objects.
- `emit()` queues into a per-frame buffer; `flush()` after the sim steps delivers to subscribers. That avoids re-entrancy inside physics callbacks and keeps the order deterministic.
- `emitNow()` for the rare synchronous case (settings changed, pointer lock lost).
- The debug panel shows the last 200 events; Playwright can subscribe through the test hook (§10).
- `MissionEvent`s (ADR 0003) are produced by `mission-host` from bus events (`zone.enter` → `enterZone`, `npc.died` → `actorDied`, …) and pushed into the runtime.

### Frame order
```
rAF(now):
  input.sample()                                  // keyboard, mouse, gamepad -> InputState (real time)
  time.advance(now)                               // realDt, simDt = realDt * simScale (clamped to 0.1 s)
  while accumulator >= 1/60 (max 5):              // fixed step on scaled time
    gameplay.prePhysics(step)                     // player intent -> KCC, AI think (staggered 10 Hz), weapons, ballistics
    physics.step()                                // world.step(eventQueue)
    gameplay.postPhysics(step)                    // sync transforms, damage, zones (10 Hz), perception
    missionHost.tick(step)                        // push MissionEvents; runtime evaluates conditions and timers
  render.interpolate(alpha)                       // previous/current transforms
  anim.update(simDt); vfx.update(simDt)           // follow sim scale
  camera.update(realDt, simDt)                    // FP rig: bob, recoil and landing springs
  audio.listener(camera)                          // real time
  pipeline.render()
  bus.flush()                                     // UI/audio react; the DOM updates on its own
```

### Time channels and the choice freeze (§5b)
`src/core/time.ts` exposes `realDt` and `simDt` and one `simScale` (0…1) that ramps, never jumps.

| Channel | Follows | Examples |
|---|---|---|
| sim | `simScale` | physics steps, AI, weapon reload timers, mission timers and `elapsedSeconds`, projectiles |
| anim / vfx | `simScale` | AnimationMixer, smoke, wind sway, lip-sync and caption clocks for in-world speakers |
| camera | mixed | mouse look stays real-time, so the player can look around during the freeze; bob and recoil springs follow sim |
| ui | real time | choice cards and the **choice countdown** (15 s default from Settings), menus, HUD transitions |
| audio | real time, modulated | ambient and SFX buses get a low-pass (~600 Hz) and −6 dB; music keeps playing |

The freeze is triggered when the runtime calls `ui.presentChoice()`. It ramps `simScale` 1 → 0.05 over 0.35 s (ease-out) and fades the merged post pass to ~70% desaturation with a vignette. When the promise resolves, it ramps back over 0.25 s. Pause sets `simScale = 0` and drops rendering to 20 fps to save battery on laptops. Because physics keeps a fixed `dt` and only the accumulator slows, the freeze cannot change physics results, and interpolation keeps motion smooth. How the runtime tells the engine a choice is open is an open question (§14).

Note: `EnvironmentDef.timeScale` in the schema is the **time-of-day clock** multiplier (compressed travel), not `simScale`. The two are separate in code (`todClock` vs `simScale`).

### How the mission runtime drives the engine
The runtime (a pure state machine in `src/missions/`, ADR 0003) never touches ECS or Rapier. The engine implements `MissionWorld` in `src/gameplay/mission-host/`:
- `spawnGroup` / `despawnGroup` → spawns archetype entities in the chosen formation at the group's `Transform`; mission-relevant counts are never reduced by preset (§4).
- `setBehavior(target, behavior)` → looks the string up in the behavior registry (§11) and swaps the AI behavior on the actor or group.
- `setAlertness` → perception system thresholds plus music intensity (bus event).
- `showMarker` / `hideMarker` → HUD compass and world markers (bus → ui).
- `playDialogue(lines)` → caption queue: captions shown by ui, visemes and emotion by `render/anim`, promise resolves after the last line (sim-time clock).
- `playCutscene(id)` → camera rail over `CameraShot`s, player input locked, letterbox; resolves at the end or on skip.
- `captureWorld` / `restoreWorld` → §6 checkpoints.

The engine pushes `MissionEvent`s back: zones are 2.5D CPU tests (circle/box/polygon from `ZoneDef`) at 10 Hz for the player and any actor a condition names, not physics sensors. `groupStrength` is emitted when a member dies, `shotFired` on every player shot, `detected` from perception, and so on.

**Coordinates (ADR 0003 §7):** map-local metres, origin at the map centre, +x east, +y up, −z north, heading 0 = north, clockwise. Engine conversion, unit-tested: `object.rotation.y = −heading × π/180`; forward vector = `(sin h, 0, −cos h)`.

## 8. Loading and streaming

### First interactive load: budget ≤ 25 MB transferred, target ≈ 18 MB including Rapier
"First interactive" = the live 3D title scene is running and the menus respond.

| Item | Transfer (compressed) | Notes |
|---|---|---|
| App JS (three `webgpu` + `core`, our engine, UI) | ≤ 0.9 MB | `three.webgpu.js` + `three.core.js` are 0.55 MB gzip unminified (measured); tree-shaking and minifying bring that down. Debug panel and test hooks are separate lazy chunks |
| CSS, period fonts (OFL Caslon-style), UI art | ≤ 1.5 MB | WOFF2, KTX2/WebP UI |
| Basis transcoder (WASM + JS) + meshopt decoder | 0.27 MB | 245 KB + 15 KB + 8 KB gzip (measured); runs in a worker |
| Title scene pack (small Lexington Green tile, 3–6 LOD1 figures, fog, sky, drifting smoke) | ≤ 12 MB at Low tier | Same pack format as missions |
| Title music + ambience | ≤ 2 MB | Opus loops plus procedural Web Audio |
| **Total before Rapier** | **≤ 17 MB** | |
| Rapier (lazy, after first paint) | 1.18 MB brotli / 1.65 MB gzip (measured) | `rapier.mjs` is 4.6 MB raw with the WASM inlined as base64. Its own chunk |

### Mission packs
- **Format:** per mission, `packs/<packId>/<contentHash>/manifest.json` + geometry `.glb` files (meshopt via `EXT_meshopt_compression`, `KHR_mesh_quantization`, LODs) with **external KTX2 images in tier folders** (`tex/512/`, `tex/1k/`, `tex/2k/`; no 4K, ADR 0007). At load, `LoadingManager.setURLModifier()` rewrites `tex/x.ktx2` to the preset's tier, so Low never downloads the big textures and geometry isn't duplicated per tier. ETC1S for albedo/roughness/AO, UASTC for normal maps. The baseline machine transcodes to BC (`texture-compression-bc` on WebGPU; S3TC/BPTC on WebGL2), and `KTX2Loader.detectSupport(renderer)` handles `WebGPURenderer` (checked in source). Built by idempotent gltf-transform scripts in `assets-src/pipelines/` (art-director), with progress in `assets-src/.pipeline-state.json`.
- **Shared packs:** `common` (player body and arms, weapons, horse, base characters and outfits, UI) is cached once and reused by every mission.
- **Budgets per pack (Low / High ceilings, ADR 0007; plan to the ADR 0010 averages):** common ≤ 30 / 80 MB; location set ≤ 10 / 30 MB (average 7 / 20); mission-unique ≤ 5 / 15 MB (average 2 / 5). Campaign ≤ 600 MB stored. No 4K tier. The terrain heightmap (§5) is ≤ 4 MB gzipped (a 1 km² map needs far less).
- **Hosting (ADR 0010):** the app and all Low-tier packs ship as static files from the Vercel deploy (in git, no LFS); High texture tiers live on Vercel Blob. Content-hashed URLs come from a `packs.json` generated at build time. If a Blob fetch fails, the loader falls back to the static Low tier. Limits and deploy steps: `docs/DEPLOY.md`.
- **Caching (ADR 0010 §5):** the service worker owns stored packs (`arc-sw-packs-v1`, cache-first on `/packs/<packId>/<hash>/`, written on first use); the engine never calls `cache.put`. Loader flow: `fetch` (through the service worker) with a streamed reader for byte progress (total bytes from the manifest, because compressed responses may not send `Content-Length`) → parse. After the first finished mission, call `navigator.storage.persist()` so the browser doesn't evict packs. Settings shows `navigator.storage.estimate()` and a **Clear downloaded missions** button that deletes `arc-sw-packs-*`. Next-mission prefetch starts on the mission-complete screen at low priority (`fetch(…, { priority: 'low' })`). Stale pack hashes are pruned against the current manifest (E-13).
- **Offline:** the hand-rolled service worker (`/sw.js`, task U-SW, done) precaches the app shell and serves stored packs, so the game starts and replays played missions with no network.

### Loading-screen progress model
Monotonic, weighted by stage, in `src/core/assets/progress.ts`:

| Stage | Weight | Measured by |
|---|---|---|
| Manifest + mission data chunk | 2% | done/not done |
| Download | 68% | bytes received / manifest total bytes (cached files count instantly) |
| Decode: meshopt, KTX2 transcode in the worker pool, heightmap `DecompressionStream` | 15% | items done / items |
| GPU upload + shader compile | 12% | `renderer.compileAsync(scene, camera, null, onProgress)` (the `onProgress` parameter exists in 0.187, `Renderer.js` line ~1019) |
| Physics colliders, nav data, spawns | 3% | items |

The bar eases toward the target value and never moves backwards. Rotating historical facts come from the mission's History Notes and the research docs (ui owns the text). Pressing "Begin" is enabled only after `compileAsync` resolves, so the first gameplay frame has no compile hitch.

### WASM init without blocking the title
1. The title screen renders with no physics (the camera move and smoke don't need it).
2. After the first title frame, a `requestIdleCallback` starts `import('@dimforge/rapier3d-simd-compat')` and `await RAPIER.init()`. `RAPIER.init()` took **162 ms** in Node on the baseline CPU (base64 decode + compile); in the browser it runs asynchronously after first paint, hidden under the "Click to begin" splash. E-05 measures the main-thread part in a Chrome trace.
3. `physicsReady: Promise<void>` is awaited by mission loading only. If the player starts a mission before it resolves, the loading screen simply includes it.
4. Basis and meshopt decoders live in workers, initialized on the first pack load.

`@dimforge/rapier3d-simd` (a separate `.wasm` with streaming compile; the raw WASM is 1.15 MB gzip vs 1.65 MB for the base64 bundle, measured) is the alternative if base64 decoding ever shows up in a trace. It's not worth switching for the slice.

**Amendment (E-12b, 2026-12-08): the compat WASM ships as its own file.** The package stays `rapier3d-simd-compat`, with no install change. `vite.config.ts` carries a build-only plugin, `rapierWasmFile()`, that replaces the inline base64 in `rapier.mjs` with the package's own `rapier_wasm3d_bg.wasm` (hash-checked identical to the inline copy) and points `init()` at that file's URL. Result: the `physics-runtime` chunk drops from 4,612.98 kB to 222.16 kB, and the 3.29 MB `.wasm` is fetched, streamed and cached on its own (service worker app shell, offline spec green). Dev and Vitest keep the inline copy. **Re-check on every Rapier upgrade (E-12c):** the plugin matches the `toByteArray("AGFzbQ...").buffer` call by shape and fails the build with a `rapier-wasm-file:` message when the layout, the copy count or the hash changes. When that happens, either fix the matcher against the new `rapier.mjs` or delete the plugin from `vite.config.ts` and accept the inline chunk; also re-run the `offline` e2e spec and read the `physics-runtime` size in the build output.

## 9. Animation runtime

Split of ownership: the **art-director** owns the rig, clips, retargeting and blendshape authoring. The **engine** owns the runtime in `src/render/anim/` (mixer layers, state machines, IK, viseme scheduler) and the gameplay-side parameters.

### Layered state machine on `AnimationMixer`
| Layer | Bones | Content | Blend |
|---|---|---|---|
| 0 Locomotion | full body | 2D blend space (speed × direction: idle, walk, jog, sprint; crouch set; mounted set per gait) | weights on `AnimationAction`s, normalised |
| 1 Upper body | spine + arms (masked) | weapon states: hold, aim, fire, reload stages, bayonet, melee, carry, reins | override with crossfades |
| 2 Additive | per clip | breathing, recoil kick, hit reactions, lean, flinch on near-miss | `AnimationUtils.makeClipAdditive()` + `AdditiveAnimationBlendMode` |
| 3 Face | morph targets | visemes + emotion + blinks (below) | direct influences |
| 4 IK post-pass | legs, arms, neck | foot placement, hands on musket/reins/ledge, look-at | after mixer update |

- three's mixer has no bone masks, so masked layers use **subclips filtered by track name** (`clip.tracks.filter(t => upperBodyBones.has(boneOf(t)))`), built once per clip at load.
- State machines are **data** (TypeScript objects per archetype: states, transitions with conditions on `AnimParams`, crossfade times), so new archetypes don't need engine changes. `AnimParams` (speed, direction, stance, aiming, reloadStage, mounted, gait, alert) is an ECS component written by gameplay.
- **Animation LOD:** full-rig characters update every frame (≤ 25 m on Low), mid-LOD at ½ or ¼ rate, off-screen ones not at all, and far formations and crowds use **vertex animation textures** baked by the art pipeline on instanced meshes (one draw per unit type, both backends). Characters stay at ≤ 2 draws (outfit merged into body), with ~15 k / 6 k / 2 k triangle LODs.
- The reload drill in weapon data names its clip segment per stage, so a gameplay reload stage and its animation can't drift apart.

### IK
- **Two-bone analytic IK** (our own ~80-line `twoBoneIK()`, unit-tested) for legs and arms; it's cheaper and more stable than the `CCDIKSolver` addon (`examples/jsm/animation/CCDIKSolver.js`), which we keep for longer chains such as a cannon rammer if needed.
- **Feet:** for characters within 15 m, a Rapier ray per foot at 30 Hz; the pelvis drops to the lower foot and the feet align to the ground normal. Horses get the same per leg pair, plus body pitch from fore and aft probes (§6).
- **Hands:** right hand on the musket wrist grip, left hand on the fore-end socket (weapon-defined), reins on horseback, ledge points while mantling.
- **Look-at:** neck and head share the rotation 40/60 within limits; speakers look at the listener.

### First person: **camera on the head bone** (true first person), not a separate arms rig
| | Camera on head bone, one full body (chosen) | Separate arms rig + legs-only body |
|---|---|---|
| Full-body awareness (arms, legs, hands, your horse) | Natural: you see the same body that casts your shadow | Two bodies that don't match; shadows come from the hidden one |
| Assets | One rig and clip set shared with NPCs | A second, first-person-only set of arm clips, including every reload stage |
| Weapon precision | Needs aim IK (below) | Exact by construction |
| Clipping | Needs care (below) | Arms drawn with their own FOV |

Chosen because BRIEF §0/§2 ask for "full-body awareness" and "first-person arms that match the body", and the readable reload drill (bite cartridge, prime, ram) then plays on the same body the player sees. The known problems have known fixes:
- **No camera sway from raw bones:** camera position = head-bone eye socket through a critically damped spring; camera rotation = the player's look input plus only 20–30% of the bone's rotation for weight. Settings → "Reduce camera motion" scales bob and sway toward 0.
- **Head hidden** from the first-person camera (head mesh on a layer excluded from the main camera but kept in the shadow pass). Near plane 0.05 m.
- **Aim offset:** look pitch is distributed over three spine bones, so the musket follows the view without breaking the hips.
- **Aiming down the sights:** while aiming, the weapon is IK'd to an aim socket fixed relative to the camera, so the sights line up exactly; the arms follow through hand IK.
- **Walls:** a short shape-cast from the camera retracts the musket to a raised pose instead of clipping through scenery.
- Fallback if precision ever disappoints: render only the weapon on a separate layer with its own FOV, keeping the body. That's a contained change.

### Silent speech: caption-timed visemes
- **Input:** a `CaptionLine` (speaker, text, tone, duration). Duration comes from one shared pure function (text length × caption-speed setting, or `durationMs`) that the UI also uses, so mouth and caption always match (§11 request).
- **Text → visemes:** adapt the English rules of TalkingHead's `modules/lipsync-en.mjs` (met4citizen/TalkingHead, **MIT**, v1.8.2; credit in `CREDITS.md`) to text only: words → phoneme classes → the 15 Oculus visemes (`sil PP FF TH DD kk CH SS nn RR aa E I O U`).
- **Timing:** the line's duration is spread over its visemes, weighted by class (vowels longer, plosives short), with pauses at punctuation. 60–80 ms attack/decay gives coarticulation with neighbours, jaw opening follows vowels, and the mouth closes at the end of the line.
- **Face around the mouth:** blinks every 2–6 s (seeded), small eye saccades, eye contact with the person addressed, and `tone` → an emotion pose (e.g. `stern` → brow down + mouth press; `afraid` → inner brow up + eyes wide) blended under the visemes.
- **Clock:** caption and viseme clocks run on sim time, so a line in progress stretches with the choice freeze and stays in sync.
- **Rendering cost:** morph targets in the node renderer come from a morph texture, so 15–52 shapes work on both backends. Morphs are only on the separate head mesh (~5 k verts), and influences update only for speaking or nearby characters.
- **Needs from art (T-02):** heads with at least the 15 visemes, ~10 emotion shapes and blink shapes (ARKit-52 naming preferred), on the shared humanoid rig.

## 10. Debug panels and test hooks

### Debug panels: **lil-gui**, already inside three
- `three/addons/libs/lil-gui.module.min.js` (MIT): 29.5 KB raw, 8.3 KB gzip (measured), ships with the `three` package, so there's no new dependency. Loaded by dynamic `import()` only when debug is on, so it costs nothing in the normal bundle.
- `src/core/debug/registry.ts`: `debug.register('physics', (folder, ctx) => { … })`. Each system registers its own panel in its own folder, and nothing is built unless debug is on. Panels for the slice:
  - Renderer: backend, preset, internal resolution, draws, triangles, GPU ms, a toggle per post node
  - Terrain: LOD wireframe, node count, error px
  - Vegetation: densities and radii
  - Physics: Rapier `world.debugRender()` lines, KCC parameters
  - Player: acceleration curves, bob, stamina
  - Weapons: reload stage timings, spread, misfire chance
  - Horse: gait speeds and turn radii
  - AI: behavior per entity, perception cones
  - Animation: layer weights, IK on/off
  - Mission: flags, objectives, fired triggers, force a choice option, jump to a checkpoint
  - Time: `simScale` slider, single-step
  - Events: last 200 bus events
- Tuned values can be copied out as a TypeScript snippet to paste into the data file. Nothing tuned live is saved silently.
- Enabled by `?debug` (dev and preview builds). Separately, a **player-facing** performance overlay (fps, frame ms, backend, preset, resolution scale) is a Settings toggle; it's small and always available.
- three's WebGPU `Inspector` (`examples/jsm/inspector/`) is a dev-only aid for node and GPU timing; it never ships.

### Deterministic Playwright playthroughs
- **Seeded RNG** (`src/core/rng.ts`, sfc32): one root seed per mission run, with named forks per system (`rng.fork('ballistics')`, `rng.fork('ai')`) so adding a system doesn't shift another system's numbers. `Math.random` is banned in `src/gameplay`, `src/physics`, `src/missions` and `src/render/anim` (ESLint `no-restricted-properties`; see §14).
- **Fixed-step test mode:** `?test=1&seed=42` makes the loop ignore wall time. Each frame advances exactly one 1/60 s step, or the hook advances N steps directly, so results don't depend on machine speed or backend (the sim never reads frame time in this mode). `&render=0` skips rendering for fast logic runs; screenshots keep it on.
- **Test hook** on `window.__game`, installed only with `?test=1` from a lazily loaded chunk. In a production bundle it's an unreferenced chunk unless that flag is set. In a single-player offline game the worst it allows is cheating, so it's harmless. The code uses neutral names only: no tool, vendor or AI names in identifiers, strings or comments.
  ```ts
  interface GameTestHook {
    ready(): Promise<void>;                                   // renderer + physics + mission loaded
    startMission(id: string, opts?: { seed?: number; checkpoint?: string }): Promise<void>;
    step(n: number): void;                                    // advance n fixed steps
    input(frames: InputFrame[]): void;                        // scripted move/look/buttons, consumed per step
    teleport(to: string | Vec3): void;                        // spawn/marker id or position
    choose(node: string, option: string | null): void;        // resolve the open choice (null = hesitate)
    emit(e: MissionEvent): void;                              // inject an event for branch tests
    skipCutscene(): void;
    state(): { mission: string; outcome: string | null; objectives: Record<string, string>;
               flags: Record<string, unknown>; player: { pos: Vec3; health: number; mounted: boolean } };
    perf(): { fps: number; cpuMs: number; gpuMs: number | null; drawCalls: number; triangles: number; resScale: number; backend: string; preset: string };
    events(sinceStep?: number): Array<{ step: number; name: string; payload: unknown }>;
  }
  ```
- **Coverage plan:** every branch is first proven headlessly in Vitest through the pure mission runtime (ADR 0003). Playwright then plays each outcome end to end against the production build (`npm run preview`), using `choose` and `emit` for branch selection and scripted `input` for the critical-path movement, and saves a screenshot per outcome.
- **Backends in e2e:** logic specs force `?renderer=webgl2` for stability. Perf specs run on the baseline laptop in headed Chrome with the window **off-screen** (`--window-position=-32000,-32000`, background throttling disabled; never a visible window), on the Low preset, and write `test-results/perf/<mission>.json` (`perf()` sampled each second). A spec fails if Low drops under 30 fps p50 or over 400 draws.
- **Vitest** covers the pure parts: loop accumulator and clamping, time ramps, bus ordering, RNG fork stability, GPU classifier table (including the baseline strings in §Context), score → preset mapping, the dynamic-resolution controller, CDLOD selection, height sampler vs Rapier ray, the KCC in Node (the compat build runs there), ballistics, the reload state machine, two-bone IK, the viseme scheduler, and heading conversion.

## 11. What the engine needs from mission data

Read against `src/missions/schema.ts` (v1), `src/missions/runtime-api.ts` and ADR 0003 as written on 2026-12-02. I did not edit them. Most of v1 works for the engine as is. These are the gaps, in priority order for the vertical slice:

| # | Need | Why | Proposed shape (architect decides) |
|---|---|---|---|
| 1 | **Paths / waypoints** | Patrols, Revere's ride route, the British column on the Concord road, rowing across the Charles: `setBehavior(target, 'patrol-road')` has nowhere to read the road from | `MapDef.paths: { id: string; points: Vec3[]; loop?: boolean }[]`, referenced by behaviors |
| 2 | **Behavior names with an argument** | Behaviors need a target (path, zone, actor, marker) | Grammar `name` or `name:arg`. Engine v1 registry below. The engine exports `KNOWN_BEHAVIORS` so `validateMission` can reject typos and check that `arg` resolves |
| 3 | **What a group is made of** | `GroupDef.unit` is prose ("10th Foot, light company"); the engine needs a character archetype and weapons to spawn | `GroupDef.character: string` (archetype id from art T-02) + optional `loadout: string[]` |
| 4 | **Spawn height semantics** | Designers can't know terrain heights; `Vec3.y` is required | Rule: actor, group and player spawns and markers **snap to the first walkable surface below** (terrain or static mesh, ray from 500 m). Add `absoluteY?: boolean` for interiors, ships and roofs |
| 5 | **Choice-freeze hook** | ADR 0003 says the engine slows time while `presentChoice` is open, but `presentChoice` lives on `MissionUi` (ui-owned), so the engine never hears about it directly | Add `MissionWorld.setChoiceFreeze(active: boolean)` (the runtime calls it around `presentChoice`), or the ui emits `choice.open`/`choice.close` on the bus. The engine prefers the explicit call |
| 6 | **One caption-duration function** | Captions (ui) and lip sync (engine) must agree to the millisecond | A pure `captionDurationMs(line, captionSpeed)` in `src/missions/` or `src/core/`, used by both |
| 7 | **Item, mount and character registries** | `RoleDef.loadout`, `RoleDef.mount`, `ActorDef.character` and `RoleDef.outfit` are free strings | Engine exports `KNOWN_ITEMS` and `KNOWN_MOUNTS`, art exports `KNOWN_CHARACTERS` and `KNOWN_OUTFITS`; the validator checks them |
| 8 | **`who` in `inZone`** | The engine must know which entities to watch | Define `who` as `'player'` (default), an actor id, or a group id (true when any member is inside). The engine builds its watch list by scanning conditions at load (a pure helper next to the validator) |
| 9 | Cutscene staging (v1.1) | `CameraShot` moves the camera, but actors need cues during the intro (walk to the door, point, mount) | Optional `CutsceneDef.cues: { at: number; actor: string; anim?: string; moveTo?: string }[]` |
| 10 | Mid-mission environment (v1.1) | The fog lifting at dawn on Lexington Green; rain starting (misfires) | Action `{ do: 'setEnvironment'; weather?: Weather; hour?: number; transitionSeconds: number }` |
| 11 | Per-group alertness (later) | The schema has one global alertness; stealth missions will want "this patrol is alert, that one isn't" | Not needed for the slice; the engine tracks it per group internally |

Things the engine takes from the schema as is: `map.pack` and `map.terrain` (pack and terrain asset ids), `sizeMeters` (terrain extent + 200 m skirt), `ZoneDef` shapes (CPU zone tests, §7), `MarkerDef` (`at` a zone → its centre), `EnvironmentDef` (start hour → sun position for the date and latitude in `place`, weather → fog/rain/misfire chance, season → foliage set, `timeScale` → time-of-day clock), `CaptionLine.tone` (emotion pose), `ActorDef.essential` (death → fail via runtime), `WorldSnapshot` as JSON (fits §6).

**Engine behavior registry v1** (for the slice; names stable once shipped):

| Behavior | Arg | Used by |
|---|---|---|
| `idle` | — | anyone; ambient fidgets |
| `goto` | marker / zone | walk or run there, then idle |
| `patrol` | path | foot patrols |
| `ride` | path | mounted patrols, couriers |
| `guard` | zone | hold a post, challenge the player when close |
| `stop-travellers` | zone | the mounted patrol that stops Revere (raises a choice via mission triggers) |
| `follow` / `escort` | actor or `player` | companions; escort also fights |
| `flee` | marker / zone | anyone |
| `crowd` | zone | civilians milling, reacting to shots |
| `panic` | — | civilians running from danger |
| `line-hold` | — | regulars in formation, volleys on command or when the enemy is in range |
| `line-advance` | marker | regulars advancing by volleys |
| `column-march` | path | the British column to and from Concord |
| `retreat` | path | fighting withdrawal (the return to Boston) |
| `skirmish` | zone (optional) | militia and riflemen: cover, independent fire |
| `scripted` | — | under cutscene control |

**Difficulty (ADR 0002) lives in engine data,** not mission data: `src/gameplay/difficulty.ts` (Story / Standard / Veteran). Starting values to tune: reload time ×0.85 / 1.0 / 1.2; dry misfire chance 2% / 5% / 8% (×3 in rain; R-09 confirms these as defensible game values below the only test figure found, ~15% in 1834 trials, and adds fouling, flint wear and weather multipliers in weapons-and-tactics.md §6); AI accuracy ×0.6 / 1.0 / 1.3; damage taken ×0.5 / 1.0 / 1.5; detection speed ×0.7 / 1.0 / 1.3.

## 12. Phase 3 build order (engine side)

Each task is 30–45 minutes and ends green (lint, typecheck, `npm test`, `npm run build`), with a debug panel, a test, and a Low-preset perf note in the journal. Perf runs use off-screen headed Chrome on the baseline. Tasks marked ⚑ are the largest and may split in two when started.

| ID | Task | Ends testable with |
|---|---|---|
| **E-01** | **Engine skeleton:** fixed-step loop + interpolation, time channels with ramps (`simScale`), typed event bus, seeded RNG with forks, bitecs wrapper (install `bitecs`, CREDITS row), debug registry + lazy lil-gui shell, `?test=1` hook with `ready/step/state` | Vitest: accumulator clamp, ramp curve, bus order, RNG fork stability. Playwright: boot with `ready()` |
| **E-02** | **Capabilities + presets:** Step 0 checks with reasons the UI can show, GPU classifier, reference benchmark scene, score → preset mapping, settings persistence, re-detect | Vitest: classifier table (baseline strings), mapping. Playwright: headless `?renderer=webgl2` returns a preset; off-screen baseline run records the real score and calibrates §3 thresholds |
| **E-03** | **Renderer + post pipeline:** `WebGPURenderer` with `forceWebGL`, device-lost handling, `RenderPipeline` per preset (Low: AgX + height fog + FXAA + merged condition pass; Medium+ nodes behind flags), dynamic resolution, sky and sun, player perf overlay, three console routed to the debug log | Vitest: dynamic-res controller. Playwright: test-scene screenshot at Low on both backends, zero console errors |
| **E-04** | **Terrain v1:** R16 + gzip heightmap loader, CDLOD quadtree + instanced morphing patch, Low splat material, Rapier heightfield | Vitest: LOD selection, height sampler vs Rapier ray (1 000 points, ≤ 2 cm). Debug: LOD wireframe |
| **E-05** | **Physics + first-person controller:** lazy Rapier init (`physicsReady`), `PhysicsWorld`, collision groups, KCC walk/sprint/crouch/jump/step/slope, inertia model, FP camera springs (bob, landing), pointer lock, crouch headroom, mantle/vault | Vitest (Node): step 30 cm yes / 50 cm no, slope 45° yes / 55° no, crouch headroom, mantle detection. Playwright: scripted walk reaches a marker |
| **E-06** | **Mission host v0:** `MissionWorld` on the engine (zones at 10 Hz, markers, spawn/despawn proxy capsules, behavior registry with `idle`/`goto`/`patrol`), choice freeze, `captureWorld`/`restoreWorld` JSON, hook `choose`/`emit`/`startMission` | Playwright: a toy test-fixture mission (under `tests/`, not mission content) plays two branches deterministically from the same seed |
| **E-07** | **Musket v1:** data-driven weapon defs, reload state machine (bite, prime, load, ram, return) with difficulty timings, ballistic segments + hit zones, seeded spread, rain misfires, recoil spring, muzzle flash, TSL smoke pool (transform-feedback compute on WebGL2) | Vitest: reload timings per difficulty, drop at 100 m, seeded misfire rate. Debug: timings, spread |
| **E-08** ⚑ | **Animation runtime v1:** layered mixer (masked subclips, additive), data-driven state machine, true-first-person rig (filtered head socket, hidden head, spine aim offset, ADS socket), two-bone IK for hands and feet, on the art-director's placeholder humanoid | Vitest: `twoBoneIK`, state transitions. Playwright: FP screenshot with arms, legs and musket visible |
| **E-09** | **Silent speech:** caption-timed viseme scheduler (adapting TalkingHead `lipsync-en`, MIT, credited), blinks, eye contact, tone → emotion, `playDialogue` integration on the sim clock | Vitest: viseme timeline sums to the caption duration, coarticulation bounds, stretches under freeze |
| **E-10** | **Horse v1:** kinematic gait model (walk/trot/canter/gallop), mount/dismount, fence jumps, rider on saddle bone, gait camera bob, whistle call, panic on near-miss | Vitest: acceleration and turn radius per gait. Playwright: mount → ride a path → dismount |
| **E-11** ⚑ | **NPC AI v0:** perception and detection, formations (line, column) with volleys, skirmish and cover, civilian crowd and panic, the rest of the §11 registry, animation LOD + VAT crowds | Vitest: formation slots, perception cone/time. Playwright: a 30-man volley scene at Low within budget |
| **E-12** | **Vegetation + water + Low perf pass:** scrolling grass (1 draw), tree bands + impostors, water material, then a full Low capture on the baseline with real content: FSR1 vs bilinear, draw/triangle budgets, 10-minute thermal soak, update §4 with real numbers | Playwright perf JSON: Low ≥ 30 fps p50, ≤ 400 draws, on the baseline. Vitest: grass grid wrap math |

Dependencies: E-01 → everything; E-03 → E-04, E-12; E-05 → E-06, E-07, E-10; E-06 → E-11; E-08 → E-09, E-10. E-02 can run in parallel with E-03 once E-01 lands.

## 13. Risks

| # | Risk | Mitigation |
|---|---|---|
| 1 | **The node renderer's WebGL2 path on weak iGPUs:** `WebGPURenderer` is younger than `WebGLRenderer`, and big node-material shaders can stall on first use under ANGLE/D3D11 | Backend picked by benchmark (§3); `compileAsync` with progress during loading; a small set of shared uber-materials (terrain, foliage, character, prop, water, smoke); pin `three` 0.187 and upgrade only after a Low perf re-run; Playwright perf gate on every engine task |
| 2 | **CPU draw-call cost (~10 µs per draw measured) and GC on a 4-core 15 W CPU** in battle scenes (100+ NPCs, smoke, props) | ≤ 400-draw budget on Low enforced by the perf spec; instancing, `BatchedMesh` for props, ≤ 2 draws per character, VAT crowds, impostors, per-cell culling; SoA ECS and pooled objects so the sim allocates nothing per frame |
| 3 | **Thermal throttling** on the baseline: sustained play runs 20–40% slower than a short benchmark | Low aims for 45 fps in short runs; dynamic resolution down to 0.6; 60 fps cap by default with a 30 fps option; paused/menu rendering at 20 fps; a 10-minute soak in E-12 |
| 4 | **True first person** on the head bone: motion sickness, body clipping, aiming precision, reload readability | Spring-filtered camera socket with rotation from input, ADS socket IK, weapon retract near walls, "Reduce camera motion" setting; contained fallback to a weapon-only overlay layer (§9) |
| 5 | **Asset size and egress vs. the $0 hosting** (realistic humans, 0.5–1 km² maps, three texture tiers) and the 25 MB first load | Tiered external KTX2 via URL modifier, shared `common` pack, budgets checked by the pipeline (ADR 0010; fail the job when over), service-worker pack cache + `storage.persist()`, prefetch only the next mission, Blob only for High tiers with a Low fallback (`docs/DEPLOY.md`) |

Also watched: Rapier main-thread cost with many hit-zone colliders (hit zones only within 60 m, one capsule beyond; worker fallback behind `PhysicsWorld`), and WebGPU device loss on Intel drivers (handled by `onDeviceLost` + autosave + rebuild).

## 14. Questions for the architect (all answered in ADR 0006; kept so the § references above resolve)

1. **Schema requests from §11:** paths, `GroupDef.character`/`loadout`, the spawn-height rule, a choice-freeze hook on `MissionWorld`, one shared caption-duration function, the `who` definition for `inZone`, and registries for the validator. Accept, amend or reject? Items 9–10 (cutscene cues, `setEnvironment`) could wait for v1.1. This needs a `MISSION_SCHEMA_VERSION` decision.
2. **Offline app shell:** a small service worker is needed for fully offline starts (BRIEF §1). Hand-rolled (~60 lines, generated from the build manifest) or `vite-plugin-pwa` (MIT)? Who owns it (level/UI, next to `vercel.json`)? Phase 3 or Phase 4?
3. **Animation ownership split:** art-director owns rig, clips, retargeting and blendshapes; engine owns the runtime in `src/render/anim/`. OK?
4. **bitecs is MPL-2.0** (file-level copyleft; fine unmodified, credited). Acceptable, or do you want permissive-only, in which case koota (ISC) is the fallback?
5. **ESLint rules** (architect-owned config): per-folder `no-restricted-imports` for §7's boundaries, and banning `Math.random` in sim code (§10).
6. **Debug and test access in production builds:** allow `?debug` (lazy lil-gui chunk) and `?test=1` (lazy `window.__game` hook) in the deployed build? I recommend yes for both. They're harmless in a single-player game, and the debug panel helps the user report performance.
7. **Face rig standard:** ARKit-52 names vs. 15 visemes + ~10 emotions. Needs a joint answer with art (T-02), since MPFB2 doesn't ship ARKit shapes.
8. **Calibration on other hardware:** the High/Ultra thresholds in §3 are extrapolated from the UHD 620. Is there any second machine (or a friend's RTX/M-series laptop) for one detection run before the slice checkpoint, or do we ship the extrapolated thresholds and let players override?

## Sources
**Installed code read for this ADR (three 0.187.0, Rapier 0.21.0):**
- `node_modules/three/src/renderers/webgpu/WebGPURenderer.js`: `forceWebGL`, `getFallback`
- `node_modules/three/src/renderers/common/Renderer.js`: constructor options; `init()` fallback (~l.899); `compileAsync(…, onProgress)` (~l.1019); `waitForGPU` removed (~l.1498); `resolveTimestampsAsync` (~l.3369)
- `node_modules/three/src/renderers/webgpu/WebGPUBackend.js`: `init()` (~l.201): `featureLevel: 'compatibility'`, `compatibilityMode`, device-lost hooks
- `node_modules/three/src/renderers/webgl-fallback/WebGLBackend.js`: transform-feedback `compute()` (~l.928–992), `KHR_parallel_shader_compile`, timer query; `nodes/GLSLNodeBuilder.js` `setupPBO`; `WebGLBufferRenderer.js` multi-draw
- `node_modules/three/src/renderers/common/RenderPipeline.js` and `PostProcessing.js` (deprecated since r183)
- `node_modules/three/examples/jsm/tsl/display/*.js`: FXAA, SMAA, TRAA, TAAU, FSR1, GTAO, SSAO, Bloom, DepthOfField, SSGI (`rg11b10ufloat-renderable` check), SSR, Godrays
- `node_modules/three/examples/jsm/tsl/lighting/ClusteredLightsNode.js`, `csm/CSMShadowNode.js`, `objects/SkyMesh.js`, `objects/WaterMesh.js`, `pipelines/MeshletDrawingPipeline.js`, `loaders/KTX2Loader.js` (`detectSupport` for `WebGPURenderer`), `loaders/GLTFLoader.js`, `animation/CCDIKSolver.js`
- `node_modules/three/src/nodes/fog/Fog.js` (`exponentialHeightFogFactor`), `src/nodes/utils/TriplanarTextures.js`, `src/nodes/display/ToneMappingFunctions.js`, `src/constants.js` (`AgXToneMapping = 6`)
- `node_modules/@dimforge/rapier3d-simd-compat/dist/`: `control/character_controller.d.ts`, `pipeline/world.d.ts` (`castRay`, `castShape`, `takeSnapshot`, `debugRender`, `timestep`), `dynamics/rigid_body.d.ts`, `geometry/collider.d.ts` (`heightfield`, `capsule`), `init.d.ts`; README (SIMD requirement)
- `src/missions/schema.ts`, `src/missions/runtime-api.ts`, `docs/decisions/0003-mission-schema.md`

**Package and repo metadata (queried 2026-12-02):** `npm view` for `bitecs`, `miniplex`, `koota`, `@met4citizen/talkinghead`; `https://api.npmjs.org/downloads/point/last-week/<pkg>`; `https://api.github.com/repos/NateTheGreatt/bitECS`, `/hmans/miniplex`, `/pmndrs/koota`, `/met4citizen/TalkingHead`; the bitecs 0.4.0 tarball (`dist/core/index.d.ts`, `dist/serialization/index.d.ts`, `LICENSE`).

**Measurements on the baseline laptop (2026-12-02):** `Get-CimInstance Win32_VideoController` / `Win32_Processor`; a Chrome 158 capability probe (WebGPU adapter info and features, WebGL2 unmasked renderer and extensions, WASM SIMD); a three 0.187 renderer micro-benchmark matrix (§4); a Rapier 0.21 controller check in Node (§6). The scripts ran from the session scratchpad and were not added to the repo; E-02 and E-12 rebuild them properly inside the engine.

**Techniques:**
- F. Strugar, "Continuous Distance-Dependent Level of Detail for Rendering Heightmaps" (CDLOD), Journal of Graphics, GPU, and Game Tools, 2009. https://github.com/fstrugar/CDLOD
- F. Losasso, H. Hoppe, "Geometry Clipmaps: Terrain Rendering Using Nested Regular Grids", SIGGRAPH 2004; A. Asirvatham, H. Hoppe, GPU Gems 2 ch. 2. https://developer.nvidia.com/gpugems/gpugems2/part-i-geometric-complexity/chapter-2-terrain-rendering-using-gpu-based-geometry
- B. Karis, "High Quality Temporal Supersampling", SIGGRAPH 2014 (cited in `TAAUNode.js`)
- USGS 3D Elevation Program (public domain). https://www.usgs.gov/3d-elevation-program
- met4citizen/TalkingHead (MIT), `modules/lipsync-en.mjs`. https://github.com/met4citizen/TalkingHead
