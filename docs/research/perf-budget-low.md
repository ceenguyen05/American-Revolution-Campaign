# Low preset budget audit, M1 to M24 (static, L-33)

Owner: `level-ui-qa-engineer`. Date: 2026-12-11. No GPU and no mission was loaded: the numbers come
from the layout data (`src/level/layouts`), the pack kit tables (`public/packs/*/*/env*/*.kit.json`,
per-LOD triangle and draw counts), the character budget files (`assets-src/out/**/*.budget.json`) and
the mission data (actors and groups). They are estimates to rank stages and find what dominates; the
real numbers must come from a PW_GPU run (`docs/qa/perf-baseline-low.md` is the method).

The Low preset budget is 400 draw calls and 800k triangles (`src/core/presets.ts`). The only
measured reference is the thin-build baseline: 375 draws, 397k triangles, 8 ms GPU, 60 fps capped on the
UHD 620.

## Method and assumptions

One row per mission stage, at the stage spawn, over the best of eight headings (a 90 degree wedge, so a
frustum). A temporary Vitest script produced the numbers; it was not kept.

| Part | Model |
|---|---|
| Fixed | 125 draws and 240k triangles for terrain, sky, water, grass, post, the first-person body and gun. Not measured; taken from the baseline minus its 240 boxes. |
| Landmarks (buildings) | Not instanced: each is a LOD object, LOD0 within 70 m, LOD1 to 180 m, then LOD2 (`BUILDING_LOD_DISTANCES`). Cost is the kit's draws and triangles at that LOD, for the buildings in the wedge. |
| Trees | Instanced per species: LOD0 under 26 m, LOD1 to 60 m, an impostor (4 triangles) to 400 m on Low. At most 4 draws a species. Scatter positions without the keep-clear set, so the count is an upper bound. |
| Walls and fences | Before: one instanced mesh per kit part for the whole run, LOD0 only, no per-piece culling. After (this task): 64 m cells, each a LOD with the kit's own LOD1 at 90 m and LOD2 at 200 m. |
| Props | Placeholder boxes. Before: one draw per box. After: one draw per material (merged). 35 percent assumed in view. |
| Men | Every initial actor and group member, nearest 60 dressed (the cap this audit assumes, see engine finding 2). A dressed man is 20.3k, 6.3k and 1.8k triangles at NPC LOD1, 2, 3 (`outfit.budget.json` dressedTris) and about 11 draws (6 outfit materials plus about 5 head and hair parts; the engine's own comment says "about ten"). NPC LODs on Low switch at 6 m and 22 m (`lodSettingsFor`), the nearest 24 are unrestricted, the next 60 floor at LOD2, the rest at LOD3. Men beyond the cap are one capsule draw. Share in view is the wedge share, at least 50 percent. |

Uncertainty, in order: the crowd draws per man (6 to 18 depending on whether the outfit meshes merge at
runtime), the dressed cap, the fixed overhead. The landmark and run numbers are firmer.

## Results, all stages

Men are initial members; "later" are spawned by script during the stage (the peak is the sum).
Before and after differ only by the two layout-side fixes below (merged props, run cells with LOD).

| M | Stage | Men (+later) | Landmarks (unique) | Trees (species) | Props | Wall+fence pieces | Draws, before | Draws, after | Tris, before | Tris, after | Low budget used (after) |
|---|---|---|---|---|---|---|---|---|---|---|---|
| 1 | start | 12 (+21) | 8 (3) | 362 (5) | 11 | 0 | 279 | 276 | 273k | 273k | 69% draws, 34% tris |
| 2 | start | 19 | 0 (0) | 0 (0) | 56 | 0 | 382 | 339 | 478k | 478k | 85% draws, 60% tris |
| 2 | st-anchor | 0 (+26) | 10 (4) | 12 (3) | 17 | 0 | 197 | 171 | 242k | 242k | 43% draws, 30% tris |
| 3 | start | 3 (+21) | 11 (7) | 400 (4) | 24 | 47 | 234 | 216 | 275k | 268k | 54% draws, 34% tris |
| 4 | start | 16 (+35) | 10 (4) | 530 (4) | 11 | 0 | 327 | 317 | 302k | 302k | 79% draws, 38% tris |
| 4 | st-meadows | 0 (+53) | 5 (5) | 570 (4) | 12 | 7 | 163 | 159 | 284k | 284k | 40% draws, 36% tris |
| 5 | start | 43 (+44) | 6 (3) | 534 (4) | 24 | 0 | 455 | 426 | 392k | 392k | 107% draws, 49% tris |
| 6 | start | 9 (+56) | 5 (3) | 590 (5) | 56 | 0 | 423 | 271 | 301k | 301k | 68% draws, 38% tris |
| 7 | start | 16 (+28) | 76 (6) | 77 (5) | 29 | 38 | 428 | 410 | 293k | 293k | 103% draws, 37% tris |
| 7 | st-tree | 0 (+16) | 76 (6) | 77 (3) | 28 | 38 | 292 | 278 | 248k | 248k | 70% draws, 31% tris |
| 8 | start | 5 (+55) | 28 (4) | 74 (3) | 39 | 0 | 338 | 297 | 258k | 258k | 74% draws, 32% tris |
| 8 | st-trial | 0 (+26) | 28 (4) | 74 (4) | 44 | 0 | 273 | 236 | 244k | 244k | 59% draws, 31% tris |
| 9 | start | 10 | 53 (4) | 56 (5) | 8 | 0 | 358 | 356 | 264k | 264k | 89% draws, 33% tris |
| 9 | st-wharf | 0 (+72) | 43 (6) | 46 (3) | 32 | 0 | 338 | 299 | 251k | 251k | 75% draws, 31% tris |
| 10 | start | 43 | 115 (12) | 67 (6) | 5 | 28 | 707 | 710 | 353k | 318k | 178% draws, 40% tris |
| 10 | s-ride | 28 (+12) | 46 (16) | 486 (8) | 8 | 297 | 469 | 509 | 642k | 296k | 127% draws, 37% tris |
| 11 | start | 35 (+44) | 15 (11) | 386 (8) | 6 | 171 | 469 | 480 | 692k | 645k | 120% draws, 81% tris |
| 12 | start | 52 | 18 (9) | 364 (8) | 3 | 182 | 700 | 731 | 567k | 446k | 183% draws, 56% tris |
| 12 | st-meriam | 8 (+90) | 20 (11) | 404 (8) | 1 | 377 | 269 | 294 | 667k | 364k | 74% draws, 45% tris |
| 13 | start | 57 (+86) | 54 (8) | 116 (7) | 9 | 153 | 747 | 761 | 429k | 402k | 190% draws, 50% tris |
| 14 | start | 52 (+23) | 68 (15) | 54 (5) | 7 | 11 | 498 | 498 | 327k | 327k | 125% draws, 41% tris |
| 15 | start | 41 (+34) | 102 (14) | 240 (4) | 9 | 103 | 547 | 542 | 487k | 455k | 136% draws, 57% tris |
| 15 | trenton | 83 (+74) | 114 (14) | 230 (7) | 8 | 60 | 832 | 825 | 450k | 429k | 206% draws, 54% tris |
| 16 | start | 44 (+62) | 18 (13) | 470 (5) | 27 | 50 | 481 | 453 | 359k | 353k | 113% draws, 44% tris |
| 17 | start | 67 (+117) | 54 (6) | 544 (4) | 0 | 137 | 838 | 855 | 616k | 595k | 214% draws, 74% tris |
| 18 | start | 20 (+53) | 122 (6) | 258 (5) | 2 | 205 | 570 | 583 | 378k | 330k | 146% draws, 41% tris |
| 19 | start | 76 (+20) | 36 (7) | 564 (8) | 9 | 168 | 589 | 598 | 372k | 350k | 150% draws, 44% tris |
| 20 | start | 21 (+76) | 2 (2) | 400 (5) | 4 | 0 | 363 | 362 | 423k | 423k | 91% draws, 53% tris |
| 21 | start | 47 (+80) | 53 (6) | 530 (7) | 5 | 0 | 509 | 508 | 373k | 373k | 127% draws, 47% tris |
| 22 | start | 17 (+68) | 0 (0) | 217 (5) | 9 | 0 | 242 | 238 | 278k | 278k | 60% draws, 35% tris |
| 23 | start | 61 (+26) | 72 (7) | 300 (9) | 6 | 257 | 769 | 812 | 608k | 509k | 203% draws, 64% tris |
| 23 | st-field | 58 | 3 (3) | 178 (7) | 0 | 204 | 622 | 632 | 370k | 332k | 158% draws, 42% tris |
| 24 | start | 79 (+54) | 76 (24) | 56 (4) | 17 | 69 | 630 | 630 | 403k | 334k | 158% draws, 42% tris |

Read: nearly every stage with 40 or more men is over the 400-draw budget on this model, whatever the
dressing around them. Trees, props, runs and fixed cost together are 150 to 300 draws; the crowd is the
other 300 to 600. Triangles are inside the budget everywhere (the worst, M11 at 645k, is the
Green with 35 close men).

## The five heaviest stages (after the fixes; share of the Low budget, the larger of draws and triangles)

| # | Stage | Draws | Triangles | What dominates |
|---|---|---|---|---|
| 1 | M17 Bemis Heights, start | 855 (214%) | 595k | 586 draws are 60 dressed men of 67 initial (+117 later: with no cap all 184 would dress, about 2000 draws). Landmarks 104 draws for 54 placements of 6 kits, unmerged and not instanced. 137 fence pieces, 5 ids. |
| 2 | M15 Crossing the Ice, Trenton | 825 (206%) | 429k | Crowd 415 draws (60 of 83 men dressed, 23 capsules). Landmarks 240 draws: 114 placements of only 14 kits (avg 8 copies each), 6 to 8 draws per building at LOD0 and LOD1, none instanced. |
| 3 | M23 Redoubt 10, start | 812 (203%) | 509k | Crowd 538 draws, 245k triangles. 257 fence pieces over 7 ids cost 56 draws after cells (they were 13 draws and 100k extra triangles before). 72 landmarks, 7 kits. |
| 4 | M13 Breed's Hill, start | 761 (190%) | 402k | Crowd 458 draws. 117 landmark draws (54 placements of 8 kits). 55 wall and 98 fence pieces. |
| 5 | M12 The Bridge, start | 731 (183%) | 446k | Crowd 508 draws (52 dressed). 140 stone-wall pieces and 42 fences: before 567k triangles total, the walls alone were 152k. M10 start (710 draws, 178%) is next: 115 Boston buildings of 12 kits, 198 draws. |

Triangle leaders, for reference: M11 start 645k (81%: 35 close men, 371k), M12 start 446k, M2 below deck
start 478k (60%: 19 men in a small ship interior).

## Measured, headless Chrome (L-34, 2026-12-11)

Headless Chrome (software GL on this host), WebGL2, Low, 1280x720, `?test=1&levelStage=...&skipIntro=1`,
read from `__game.state().sections.render` (`renderer.info` of the last frame) after the layout was up and 4
steps run. The crowd was **not** waited for, so the men are capsules (about 1 draw): these numbers are the
level without dressed men, the part of the model this task changed. The "before" build is the same app
built at 10:01 today (before `run-instances.ts` and prop merging); other workers' changes since then are
also in the "after" build (for example the Meriam house in the M12 view is drawn at full detail in the
"after" shots), so small differences are not all mine. Main chunk of the "after" build: 29.27 kB.

| View | Draws before | Draws after | Tris before | Tris after | Estimate in this doc (no crowd) |
|---|---|---|---|---|---|
| M12 Meriam stage, spawn | 218 | 249 | 849k | 520k | about 230 draws, about 295k (view-dependent) |
| M12 Meriam, 10 m before the long wall, along it | 177 | 213 | 746k | 437k | |
| M12 Meriam, 100 m before it | 169 | 197 | 683k | 322k | |
| M12 Meriam, 40 m south of the wall, facing it | 52 | 61 | 620k | 351k | |
| M12 Meriam, 240 m south of the wall | 61 | 82 | 655k | 277k | |
| M10 ride stage, spawn | 125 | 123 | 665k | 313k | about 295 draws, about 255k |
| M10 ride, along the stone wall at 10 m / 60 m / 100 m | 59 / 52 / 70 | 72 / 64 / 82 | 639k / 654k / 651k | 349k / 353k / 324k | |
| M23 start, spawn | 619 | 655 | 672k | 570k | |
| M23 along the parapet, 10 m / 60 m / 100 m | 61 / 93 / 120 | 86 / 113 / 135 | 367k / 390k / 401k | 290k / 311k / 321k | |
| M6 spawn | 828 | 286 | 401k | 387k | about 270 draws, about 300k |

Read:
- **Walls (M12, M10).** About 300k fewer triangles in every view that has stone walls in front of it
  (M12 spawn 849k to 520k, M10 ride 665k to 313k), for 5 to 35 more draws (one per cell and kit part).
  Triangles now vary with the view (277k to 520k) where they were flat at 620k to 655k whichever way
  the camera faced, which was the culling hole in the old single mesh. The estimate for triangles was
  low in M12 (the fixed 240k is a floor, terrain and trees add more) and the draw estimate matches within
  about 10 percent there. M10's ride spawn view is the counter-example: 123 draws measured in total
  against about 295 estimated, because the 125-draw fixed term is too high for a view that faces open
  ground, so the audit's draw totals are upper bounds for a view with the crowd and buildings on screen.
- **Fences (M23).** Spawn 672k to 570k triangles, draws +36 (parapet cells; the parapet is 257 pieces over 2
  kit ids). The cell draws pay off as soon as the player is near: along the parapet 100k fewer triangles
  at the cost of +15 to +25 draws.
- **Merged props (M6).** 828 to 286 draws at the spawn view (the estimate was 423 to 271 for the whole
  stage), same picture (compared by eye: the same sacks, same colours).
- **No seams, holes or flicker seen.** Pixel diff of before and after shots at the wall: 80 m and 100 m from
  the wall, 3,600 and 13,400 pixels differ in a two-row strip at the wall line (mean 0.02 and 0.06 of 765),
  210 m: no pixel above the noise. Close up at a cell boundary (12 m and 25 m from the wall at the 64 m
  cell edge) the wall is the same stones in the same places, no gap at the edge, no missing piece. The LOD
  steps at 90 m and 200 m are visible only as a triangle drop in the counter (M12: 369k at 80 m, 329k at 90
  m, 298k at 195 m, 273k at 210 m).
- **Where the pop is hidden.** LOD1 is 352 triangles a stone-wall piece against 1,244 for LOD0, on the same
  shape with the same texture; beyond 90 m a wall is two or three pixels tall on Low and the fog is thick,
  so the swap is not visible. The switch is on the distance to the cell centre (up to 45 m off the
  nearest piece), with 5 percent hysteresis.

Not measured: dressed men, so the crowd rows in the estimate table still stand as estimates. Re-measure
with `?test=1` plus waiting for `sections.crowd.ready` to get the real "draw calls (dressed)".

## Measured after ART-33, building LODs (L-40, 2026-12-11)

ART-33 reduced the far-LOD building materials (LOD1 at most 3 draws, LOD2 1 draw) and re-hashed the packs.
Same method as above (headless Chrome, Low, WebGL2, 1280x720, `sections.render` after 2 s, crowd not waited
for). Before = the scratch bundle built just before ART-33 landed (17:39), after = a bundle of the current tree
(17:47). Building LOD switches on Low are at 55 m and 110 m (`LOW_BUILDING_LOD_DISTANCES`). "dN" = N m from
the nearest building of the view, looking at it, on the line from it to the spawn. Triangles are identical
before and after in M10, M11 and M15 (same geometry, fewer materials), so the gain is all draws.

| View | Draws before | Draws after | Tris (both) |
|---|---|---|---|
| M10 Boston start (115 landmarks), spawn | 140 | 109 | 268k |
| M10, d30 / d60 / d100 / d150 from a brick townhouse | 195 / 168 / 184 / 211 | 136 / 115 / 119 / 123 | 256k / 258k / 261k / 260k |
| M11 Lexington Green, d60 / d100 from the meeting house | 75 / 83 | 59 / 67 | 290k / 340k |
| M11 spawn (35 men, open view toward the Green) | 386 | 373 | 829k |
| M12 start, d100 / d150 from a saltbox house | 166 / 164 | 157 / 156 | 341k / 327k |
| M15 Trenton, spawn | 371 | 260 | 381k |
| M15 Trenton, d30 / d60 / d100 / d150 from a barn | 269 / 292 / 320 / 324 | 165 / 175 / 199 / 205 | 317k / 340k / 354k / 350k |

Building-heavy views lose 15 to 45 percent of their draws (M10 -22 percent at spawn, M15 Trenton -30 to -40
percent). The M12 spawn view and the M12 d30 to d60 views differ in triangles between the two bundles
(367k against 518k at the spawn), because the crowd was at a different stage of attaching and other changes
landed between the builds; they are not a clean comparison and are left out above.

Colour and holes at the switches (screens of both bundles at 30, 50, 60, 100, 120 and 150 m, pixel diffs
and crops):
- No hole, no missing part and no flicker at 55 m or 110 m in M10, M11, M12 or M15.
- M10 and M11: no difference above noise (a few hundred pixels differ at most).
- **M12 saltbox: the chimney is more saturated brick red at LOD1 (from 55 m) than at LOD0 (terracotta
  brown).** Walls, roof and windows match. Minor.
- **M15 Trenton barn: the roof is flat dark grey at LOD1 (from 55 m), where LOD0 is blue-grey with texture.**
  A visible darkening when the roof steps from LOD0 to LOD1 (about 5,000 pixels differ above the threshold
  between the two bundles in the 60 m view). Minor to moderate on snow, where roofs are conspicuous.
- M24 transport (tar-dark hull, one stern window row) and the M2 fleet read right from the deck, shore and
  250 m inland: dark hull, one row of pale stern windows, rigging intact; 80 to 107 draws at the quay.

## What was fixed (layout and level side, my files)

1. **Run instancing (`src/level/run-instances.ts`, used by `assemble.ts`).** Walls and fences were
   one always-LOD0 mesh per run, so any visible piece drew all of them. M10's ride stage drew 276 stone
   wall pieces (350k triangles) and M12's Meriam stage 282 (353k). They are now binned into 64 m cells;
   each cell is a LOD with the kit's LOD1 (352 triangles against 1244 for a stone wall) from 90 m and LOD2
   (10) from 200 m, and the frustum culls cells. M10 ride: 642k to 296k triangles; M12 Meriam: 667k to
   364k; M12 start 567k to 446k. The cost is draws (about +30 for a long road), not worth worrying about
   next to the crowd. `tests/unit/level-run-instances.test.ts` covers the binning, the LOD levels, the
   placement and the bounding sphere.
2. **Prop merging (`src/level/props.ts`, `mergePropParts`).** Each placeholder prop was a group of
   boxes, one draw each. Parts now merge to one mesh per material and shadow setting. M6 (packhorse
   strings and flour sacks) 423 to 271 draws, M2 382 to 339, M8 338 to 297, M9 st-wharf 338 to 299,
   M5 455 to 426. A guard test fails if any prop kind a layout uses goes over six draws.
3. **No layout fix needed for duplicates.** No layout places two of the same prop on the same spot (checked
   with the height included). Tree counts are modest (instanced, impostor beyond 60 m). Every landmark,
   wall, fence and tree id in every layout resolves in its pack (no missing kit ids).

## Engine-side findings (for the Engine worker, `src/render`, `src/gameplay`, `src/core`)

1. **A dressed man is about 11 draws at every NPC LOD.** Outfit LOD0 to LOD3 are 13, 13, 12 and 11
   nodes (`british-line-infantry.budget.json`), plus head and hair parts; the LOD3 the budget file shows is 1,781 triangles over 10 or 11 nodes, not the single 800-triangle
   proxy `docs/research/art-pipeline.md` s1.6 plans. Sixty men are over 600 draws on their own, more
   than the whole 400-draw Low budget. Suggested: merge a man's meshes by material at LOD2 (two draws) and
   LOD3 (one draw, or an instanced proxy), and drop the face parts beyond LOD1. This is the largest single
   lever on every stage with a crowd.
2. **`preset.npcs.crowd` is never read.** Low sets it to 60, but no code caps the number of dressed men
   (the budget `fullRig` and `midLod` only set LOD floors). M17 has 67 men at start and up to 184 over the
   stage, M15 Trenton 157, M13 143. Needs a cap or a far-man capsule fallback by count, not only by LOD.
3. **`buildingLod` hysteresis is 5 (`src/render/env/kits.ts`).** three's LOD hysteresis is a fraction of the
   distance; 5 makes the exit distance negative, so a building that has reached the far LOD stays on LOD2
   until the player is inside 70 m, skipping LOD1. Should be 0.05 (the new run LODs use 0.05).
4. **Buildings are not instanced and LOD1 and LOD2 barely cut draws.** A kit building is 6 to 8 draws at LOD0
   and LOD1, 3 to 4 at LOD2 (the largest, `lm_buckman_tavern`, 11). M18 Valley Forge places 122 huts of 6
   kits, M15 Trenton 114 of 14, M10 115 of 12: 200 to 240 draws in a wedge. The same cell approach as the
   runs (an InstancedMesh per kit part per cell, with window lighting per instance) would cut these by
   about two thirds. Alternatively merge LOD1 to one or two materials in the art pipeline.
5. **Trees are fine** (at most four draws a species, impostors from 60 m on Low), as are water and the sky
   (not modelled beyond the fixed estimate).
6. **Fixed overhead is a guess.** A one-time PW_GPU read of `renderer.info` on an empty M-layout stage
   (no men, no props) would replace the 125-draw, 240k-triangle assumption.
7. **Pack gaps seen while counting:** `set-01-atlantic` and `set-02-philadelphia` kit tables list no
   assets (their packs hold one file); M2's start stage dresses from the ship kit and props only.

## Next measurements

PW_GPU spawn views of M17 start, M15 Trenton, M12 start and M10 start would confirm or correct the crowd
model; one number is needed most: `dress-attach` panel "draw calls (dressed)" with 60 men on Low.
