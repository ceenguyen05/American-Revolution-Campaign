# Art audit, 2026-12-15 (laptop art worker)

Read-only: no asset, spec or pack was changed. Packs verified before and after the audit (`80_pack --verify`, ok on all 14). Method and tools below; sheets are in `docs/qa/art-audit/`.

## Method

| Step | Tool | Output |
|---|---|---|
| Static census of every shipped glb (322 files in 14 packs): triangles and draws per LOD, bounds, textures per tier (KTX2 headers), LOD0 texel density (world surface area against UV area, px per cm) | `assets-src/pipelines/tools/art_audit_stats.mjs` | `assets-src/out/audit/stats.json` |
| Census of all `.blend` files (334 under `assets-src/work`, plus 1 old `before_art05h` fit file under `out/`): mesh triangles, UV layers, materials, shape keys, images | `tools/audit_blends.py` (Blender 5.3 headless, `--factory-startup`, nothing saved) | `assets-src/out/audit/blends.json` |
| Contact sheets of shipped assets from `public/packs` (three/webgpu WebGL2, KTX2 and meshopt as the engine loads them; 1k tier unless noted, 512 sheets show Low) | `tools/art_audit_sheets.mjs` with jobs from `tools/art_audit_jobs.mjs` | `docs/qa/art-audit/*.jpg` (all under 320 KB) |
| Character and first-person sheets from the existing pool and fp checks, recomposed | `tools/check_pool.mjs`, `tools/check_fp.mjs`, `tools/art_audit_montage.mjs` | `docs/qa/art-audit/chars-*.jpg`, `fp-arms-aim.jpg` |

Browsers were headless, the Blender and Chrome jobs ran at below-normal priority, and the whole audit was on the CPU or the headless Chrome GPU path for a few minutes, so it is a small perturbation of a parallel Low fps measurement. Texel density is in px per cm of world surface at the stated tier; tiling fabric and ground textures count by their physical tile, so it is a real on-screen figure. A guide: 5 px/cm is a sharp prop at arm's length, 10+ for first-person arms and guns, 15+ for faces.

## Verdict by family (WORKFLOW section 7 order)

| # | Family | Rating | One line |
|---|---|---|---|
| 1a | First-person guns (5) | **good** | 3.6k to 3.9k tris LOD0, 10.6 px/cm at 512, 42 px/cm at 2k, wood and iron with normal and AO; reads right in `fp-guns-2k.jpg`. Missing: trade gun, powder horn, bayonet as its own prop (not wrong, not built) |
| 1b | First-person arms (16 outfits) | **soft** | 7.4k to 12.5k tris, skin on the real `hero_m_skin` map (5 px/cm at 512, 20 at 2k, so ART-16's "real skin texture" is done); but the hands are smooth, plastic, nail-less and the sleeves are a flat tint of one fabric tile with no cuff seam or fold relief (`fp-arms-aim.jpg`). `lenape-plain` is the weak one: one material, 1.4 px/cm at 512 and only 2.8 at 2k |
| 2a | Hero bodies (hero_m, hero_f) | **good** | 31.9k LOD0, four LODs, 64 bones, 32 morphs; body skin 2k at 15 px/cm. Hands are a closed fist only (no relaxed or gripping hand set) |
| 2b | Pool heads (17) and hair (27) | **good, soft at High** | 11.7k tris, believable ages and skin range (`chars-faces.jpg`), but the face map is capped at 1024 for every preset (`budgets.json` pool `maxTextureSize` 2k=1024), so High and Ultra show no more face detail than Medium. Hair is a cap mesh with a strand atlas: fine at 3 m, plain at 1 m |
| 2c | Outfits (12 built) and pools (62) | **good, plain** | 20k to 39k tris dressed LOD0, 9 to 10 px/cm at 512 (the farmer 11) from tiled fabrics, sheen on wool, colourways work (`chars-g-concord.jpg`, `chars-colorways.jpg`). No wear, dirt, patches or hem detail, so crowds read as clean costume. Named wrongs: grenadier has no wings or mitre, dragoon has no helmet, the Highland kilt is a flat green or blue (no tartan, no bonnet detail at LOD1), naval-watch and sailor are barefoot waistcoats with no short sea jacket, `civilian-boy` is a shrunken adult head on an adult build (`chars-cast-b.jpg`, top left and right) |
| 3 | Horse (1 glb, saddle, tack) | **wrong, low-poly look** | 8.7k tris spent badly: angular crude barrel and legs, spike-card mane and a flat card tail, **one material with no texture at all** (`horse_coat`, a flat colour), bent stance in bind pose (`horse.jpg`). The worst asset in the game relative to how much of the slice it fills (M10 ride, M11 officer horses) |
| 4a | M10 Boston set | **soft, low-poly in places** | Houses 1.4k to 1.7k tris at 7 px/cm (clean, but a flat clapboard slab with a roof texture and no eave overhang or window reveal depth). Church 2.7k, spire is an 8-sided cone. `lm_lantern_hand` is a 204-tri faceted prism: it is the hero prop Revere holds, it is **wrong**. `bos_warehouse` 338 tris and `lm_burying_gate` 144 tris are plain boxes. Headstones are flat slabs. Wharves fine |
| 4b | M11 and M12 Lexington set | **soft, low-poly in places** | Same house grammar (13 buildings 1.0k to 2.4k tris); barn 254 and thatch outbuilding 156 tris are bare boxes; `bldg_meetinghouse` and `lm_lexington_meetinghouse` are the same mesh (2180 tris both); fence post 12 tris and milestone 36 tris are boxes. Stone walls, bridges, fences and trees are good (wall stone 1.2k tris with a real rock normal) |
| 4c | Shared props set-11 | **mixed** | Gun, limber, wagons, boulders good. `pr_flour_pack`, `pr_flour_stack_a`, `pr_flour_stack_b` (132, 432, 240 tris) are **plain white boxes, wrong** (they are the M-slice flour sacks); `pr_litter` is a bare plank |
| 4d | Trees (52 glb files: 30 species, plus billboard glbs; LOD0 1.5k to 4.5k) | **good, soft** | Procedural cards read as trees at LOD0 and LOD1; leaf cards are blobby and 2 to 4 px/cm. Billboards are 4 tris. Fine for the budget |
| 5 | Ships (HMS Somerset 14.7k, merchant transport 11.3k) | **good** | Hull, deck, rigging and yards read well and LODs hold (`ships.jpg`); the furled sails read as plain tubes on the yards and the hull is a single colour with little planking relief at LOD0 |
| 6 | Remaining sets (frontier, New York, Delaware, Saratoga, Carolinas, Yorktown; 140 glb) | **soft, low-poly in places** | Same builders as set 4: houses good-clean, small kit pieces thin (tent 154 tris flat canvas, fascine and gabion good, field gun 1k tris, palisade good, 36-tri posts). Cabins (14 to 15 px/cm) are the sharpest |
| 7 | Animation clips (loco, pose, fp drill) | not rendered in this audit | Binding and foot-slide were measured at build time (ART-04 to ART-09, ART-12) |

**Pack budgets (dry run):** campaign 288.73 of 600 MB, Low playthrough 60.74 of 150, High 204.67 of 400, git 60.74 of 250, Blob 227.99 of 700. `common` sits at 12.56 of 15 MB Low and 28.50 of 30 High (**tight: any more starter content needs a ceiling decision from the Lead**), the two cast packs at 13.47 and 11.08 of 40, location sets 1.8 to 5.3 of 10.

## Texel density and LOD notes

- Environment kits stop at 1k by decision. At 1k the houses are 7 px/cm (cabins 15, fences and posts 20), at the Low 512 tier 3.5 px/cm: acceptable for buildings seen at 5 m and more. The "soft" read on `env-m10-boston-low512.jpg` comes from geometry flatness, not resolution.
- Every env mesh is a single colour atlas per material plus a shared normal and ORM per material (`env_clapboard`, `env_shingle`, ...): good for the budget, and the reason a clapboard wall is flat is that the relief is a texture, not a surface.
- Characters: skin 15 px/cm (body 2k), faces 14 to 18 px/cm (1k cap), garments 9 to 11 px/cm at 512 (44 at 2k; a fabric tile of 256, 512 and 1024 px at the three tiers).
- LOD ladders are sane: dressed character LOD0 to LOD3 about 36k, 16k, 6k, 1.6k; houses LOD1 about 100 to 250 tris; billboards 4 tris. The `lm_lod1` material fold (ART-35) keeps colours.
- The `.blend` sources are consistent with the packs: 192 env2 files with a median 1.2k tris (that is the low-poly root cause: the kit was authored for the Low budget), 40 character files near 48k, 61 garment sim files near 40k, 16 outfit files near 75k, the horse 14.8k in Blender against 8.7k shipped, 2 ship files near 22k (`blends.json`; all environment `.blend` files carry no images, their textures are applied at optimise time from the shared library).

## Prioritised fix list (WORKFLOW section 7 order)

Each item runs through the pipeline stages (spec, Blender build, optimise, pack), idempotent, with `80_pack --verify` after each family. Repacking waits for a fresh Low baseline from the engine worker.

1. **First-person arms and weapons**
   1. Arms: re-model the hand (relaxed fingers, nails, knuckle and tendon relief, wrist), add a cuff seam and fold normal to the sleeve, and a skin detail normal at 2k. Spend the 2k tier here (arms already get it). Rebuild `lenape-plain` and the two haudenosaunee arms on the shared skin map instead of one flat material.
   2. Guns: no change; add the missing trade gun and a powder horn only when the Lead confirms the item table (`docs/ART-NEEDS.md` section 7).
2. **Hero and pool characters**
   1. Add the missing period pieces: grenadier wings and mitre or bearskin, dragoon helmet, tartan texture for the Highland kilt and plaid, short sea jacket and cap for `sailor` and `naval-watch`, a real child body and head for `civilian-boy` (not a scale).
   2. Faces at High and Ultra: raise the pool-head map cap from 1024 to 2048 for the faces that are on screen at 1 to 2 m (about +25 MB on Blob, within the 600 MB total) and re-bake the face normal and AO; the 17 heads share one map layout.
   3. Fabric wear pass: hem fray, patches, soil by the colourway; relaxed and gripping hand poses.
   4. ART-06, ART-07 and ART-05i leftovers (see the work log below).
3. **Horse**: rebuild from a subdivision-surface model (barrel, neck, haunch and leg forms with proper hocks), real coat texture set (bay, chestnut, grey, with a coat normal and ORM), hair-card mane and tail from the existing hair pipeline, 8 to 9k tris LOD0 with LOD1 and LOD2, keep the rig and the saddle and tack parts so the riding animation set binds unchanged (`34_horse_build.py`, `horsegen.py`, `horse_run.mjs`).
4. **M10 to M12 props and environments**
   1. Fix the wrongs: `lm_lantern_hand` (round glass, tin frame, pierced top, candle), `pr_flour_*` sacks (sack mesh with tied neck), `fence_post_end`, `lm_milestone`, headstones (carved top, thickness, lichen), `bos_warehouse`, barn and outbuildings.
   2. Building LOD0 detail pass (affects 13 + 7 buildings): eave and gable overhang, corner boards, window and door reveals, chimney caps, shingle courses as geometry strips on the near LOD, clapboard normal map at 1k. Keep LOD0 under about 3.5k tris; LOD1 and LOD2 are untouched.
   3. De-duplicate the meetinghouse (one mesh, two keys).
5. **Ships**: fold and tie detail on the furled sails (a few hundred tris), planking normal on the hull LOD0.
6. **Remaining environments**: apply the same building detail pass through the shared builders (`envkit*.py`), then replace the thin kit pieces (tent, posts, small crops) as the missions that use them come up.

Cross-cutting checks to repeat when an item lands: before and after sheets with these tools, Low fps baseline, anisotropic filtering and mip bias in the renderer (an engine item), and the 2k tier only where the player looks.

## Findings carried over from `docs/ART-NEEDS.md` (2026-12-11, partly stale)

`civilian-boy`, `naval-watch`, `virginia-provincial`, `french-marine`, `canadian-militia`, `trade-cloth-man`, `highland-soldier`, `tea-party-man` and `packhorse-driver` are **built pools** in the shipped packs now; what remains is the quality of the pools (items 2.1 above), not their existence.

## Files

Tools added (all read-only on assets): `assets-src/pipelines/tools/art_audit_stats.mjs`, `art_audit_sheets.mjs`, `art_audit_jobs.mjs`, `art_audit_montage.mjs`, `audit_blends.py`. Sheets: `docs/qa/art-audit/` (29 JPG files).

## Staged after the audit (2026-12-15, not repacked)

`docs/qa/art-audit/after-art07-staged.jpg` (top to bottom: `redcoat-grenadier`, `british-dragoon`, `sailor`, `naval-watch`): grenadier bearskin cap with front plate, dragoon helmet with fur crest, and the seaman's short jacket and round hat are built and fitted in `assets-src/out` and wired into the pool specs, but `public/packs` is unchanged because `docs/qa/perf-baseline-low.md` has no fresh entry. A dry-run of the repack gives `common` 13.35 of 15 MB Low and 29.29 of 30 MB High (the sea jacket goes into `common` with the sailor pools), `cast` 15.52 of 40, campaign 291.57 of 600.
