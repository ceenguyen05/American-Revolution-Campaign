# Art pipelines

Scripted, idempotent asset steps. Plan and budgets: `docs/research/art-pipeline.md` (budgets per ADR 0007). Owner: art-director.

```powershell
node assets-src/pipelines/run.mjs                 # run all steps; fresh ones are skipped
node assets-src/pipelines/run.mjs --id hero_m     # global steps + one character
node assets-src/pipelines/run.mjs --list          # step status
node assets-src/pipelines/run.mjs --force 70      # re-run matching steps (and their items)
node assets-src/pipelines/run.mjs --check-tools   # Blender, MPFB, gltf-transform, ktx; names the step a missing tool blocks
```

## Build order at a glance

Each line is one command from the repo root (`node assets-src/pipelines/<script>`). Every step is idempotent (a fresh one is skipped; state in `assets-src/.pipeline-state.json`) and runs one Blender job at a time. Raw art, `out/`, `work/`, `logs/` and `blob-packs/` stay out of git; only `public/packs/` ships.

1. **Tools.** `run.mjs --check-tools` (Blender 5.3, MPFB, gltf-transform, ktx).
2. **Bodies, clothes, animation.** `run.mjs`: 00 fetch, 01 and 02 MPFB, 10 character, 60 export, 70 optimize, 40 and 45 skin, 30 and 75 retarget and optimize clips, 71 fabrics, then per outfit 20, 25, 26 or 27 (garment builder named by the spec's `builder`), 21 fit, 72 optimize, 78 pool manifests, 90 previews. Specs: `specs/characters`, `garments`, `outfits`, `pools`, `anim`.
3. **Hair, arms, horse, poses.** `hair_run.mjs` (58, 76 hair textures, 79 attach, then 78), `fp_run.mjs` (33 gun, 31 drill clips, 76 gun textures, 77 arms, guns, clips and manifest), `horse_run.mjs` (34), `pose_run.mjs` (32 then 75). After any outfit or head change re-run `78_pool_manifest.mjs`.
4. **Places.** `env_run.mjs` (50, 51, 52, 73: the ART-11 Lexington kit) then `env2_run.mjs` (54 tree textures, 53, 56, 63, 64, 65 or 67 Blender builds, 74 optimize with the far-LOD reduction of `common/lodreduce.mjs`, 57 tree impostors, kit manifests; `--kit-only` rewrites the manifests). Shared libraries: `76_env_sky.mjs`, `66_winter_textures.mjs` (snow, ice, brush), `tools/gen_lod_colours.mjs` (mean colours for the far LODs). Ships: `ship_run.mjs --spec hms_somerset | merchant_transport`.
5. **Packs.** `80_pack.mjs --dry-run`, then `80_pack.mjs` (or `--pack <id>`), then `80_pack.mjs --verify`. Plan and ceilings: `specs/packs.json`, `specs/budgets.json`, ADR 0010. The starter `common` and the cast slices `cast-m10` and `cast` (each requires the one before it): build `cast` before `cast-m10` when pools move between them, because a key may sit in one pack only.
6. **Checks (headless).** `tools/check_pool.mjs`, `check_outfit.mjs`, `check_fp.mjs`, `check_sets.mjs`, `check_ship.mjs [--ship ship_merchant_transport]`, `check_env.mjs`, `check_env2.mjs`. Sheets go to `out/**/three/`.
7. **Generators.** `tools/gen_*.py|mjs` write specs (outfits, pools, sets, kits) from one place; they are idempotent and the specs they write say "do not hand edit". `tools/measure_fit_caps.py`, `underarm_metrics.py` and `horse_preview.py` are one-off measuring helpers.

| Step | Runs in | Does |
|---|---|---|
| `00_fetch_sources.mjs` | Node | Downloads `specs/sources.json` entries into `assets-src/raw/` (resumable, mirror fallback, pinned sha256, zip checks); entries with an `itch` block are free itch.io downloads (no account; the short-lived file URL is resolved at fetch time); writes `assets-src/credits-pending.json` |
| `01_mpfb_install_packs.py` | Blender | Installs the MPFB pack zips into MPFB's user data folder; one file manifest per pack in `assets-src/logs/mpfb/` |
| `02_verify_mpfb.py` | Blender | Fails unless skins, eyes, brows, lashes and proxies are listed and all 15 visemes + 52 ARKit units load as shape keys |
| `10_build_character.py` | Blender | `specs/characters/<id>.json` → MPFB human, `mixamo_unity` rig (prefix stripped), skin, parts, face morphs per `specs/morph-contract.json` (MPFB visemes02 + faceunits01 sources, interpolated onto face parts, spec `face.partMorphs` rules: `drop` a morph from a part, or rebuild it `fromSurface` of the skin under the part; nearest-surface transfer onto decimated copies), LODs (base / decimated base / proxies) → `work/characters/<id>.blend` + `.build.json` |
| `60_export_gltf.py` | Blender | glTF-friendly materials (skin ORM from spec map, spec-driven texture repairs: `mirrorPatch`, and `lidFill`, which repaints the skin under the eyelids that a blink stretches, with the mask computed from the mesh; eye color) → `work/characters/<id>.export.glb` + `.export.blend` |
| `70_optimize.mjs` | Node (gltf-transform SDK from the global CLI) | Dedup, one shared skin, tangents only where normal-mapped, head split for morph LODs, morph-contract check, material settings from the spec, texture tiers, meshopt; validation + budget report (glb bytes, morph glb bytes, GPU morph-texture bytes); **fails when over budget** |
| `90_preview_render.py` | Blender (EEVEE, Cycles CPU fallback) | `out/characters/<id>/preview/turntable.png`, `head.png`, `lods.png` |
| `40_skin_mask.py` | Blender | Shared skin mask (`specs/skin-shader.json` → `mask`) from the `maskSource` character's base mesh: per vertex R detail strength (eye rims and lips faded, below-neck lower), G thinness (inward ray thickness; mouth-bag and cavity hits capped), B closed-lid weight (skin `blink_L/R` moves), smoothed, rasterized into the skin UV atlas with gutter fill → `work/shared/skin/skin_mask.png` + `skin_mask.json` (UV density) + `mask_preview.png` |
| `45_skin_shader.mjs` | Node | Procedural tiling skin detail (seeded: pores, warped two-scale skin lines, grain, undulation) → RGB normal + A cavity; KTX2 tiers of it and the mask (UASTC + zstd, linear, wrap mips for the tile); `out/shared/skin/skin-shader.json` (uvRepeat from face texel density, per-preset settings, bytes per tier); **fails when over** `budgets.json` → `skinShader` |
| `tools/check_skin_shader.mjs` (step 97) | Node + headless Chrome | three/webgpu with `runtime/skin-material.ts` (transpiled on the fly): before/after sheets `out/shared/skin/three/{face_low,face_high,eyes_blink,eyes_blink_high,mid_low,mid_high,backlit}.png` and Low perf (WebGL2 960x540: rAF fps, GPU-bound ms, GPU timestamps) in `check.json`. Tuning: `--only <sheets> --override '{json}' --shared '{json}' --debug mask|uv|geom|normal --out-dir <dir>`; `--gpu` uses a real window parked at -32000,-32000 |
| `30_retarget_anim.py` | Blender | Per animation set `specs/anim/<set>.json`: extracts the source clip file from its zip into `work/anim/src/`, retargets every listed clip onto the hero rig with the bone map `specs/anim/rigs/<rig>.json` (method below), bakes in-place loops at `sampleFps`, measures root speed, loop seam, foot slide and elbow/knee bend error against the source → `work/anim/<set>.export.glb` (rig nodes + one animation per clip, no mesh) + `.blend` + `.retarget.json` |
| `75_optimize_anim.mjs` | Node (gltf-transform SDK) | Contract check against `specs/anim-contract.json`, drops channels that stay at the rest pose, resample, meshopt (16-bit quaternion filter for rotations, 12-bit exponential for translations), gltf-validator, budget (`budgets.json` → `anim`) → `out/anim/<set>/<set>.glb`, `<set>.manifest.json`, `<set>.budget.json`; **fails when over budget** |
| `tools/check_three_anim.mjs` (step 96) | Node + headless Chrome | Loads the target character and the set with the game's three.js, checks every track binds to a bone, plays each clip on an `AnimationMixer`, re-measures foot slide in three, renders `out/anim/<set>/three/contact.png` (per clip: 0/25/50/75 %, side view, right hand) and `contact_source.png` (same layout on the source mannequin, to judge the retarget) |
| `tools/check_three_load.mjs` (step 95) | Node + headless Chrome | Loads the result with the game's three.js (meshopt, KTX2, tier swap), checks one skeleton, no console errors and that every LOD head's `morphTargetDictionary` has every contract name; screenshots and face contact sheets (`faces_lod0.png`, `faces_lod1.png`, `presets_lod0.png`, `eyes_blink.png`: both eyes at blink 0 / 0.5 / 1 and `emo_eyeWide`, LOD0 and LOD1) into `out/characters/<id>/three/`. Diagnostics: `--eyes-only <png> [--hide eyelashes,eyebrows] [--view-args "dist=0.1&side=1&blinks=0.7,0.85,1"]` |
| `71_fabric_textures.mjs` | Node | Fabric library `specs/fabrics.json` (CC0 Poly Haven scans): neutral detail albedo (desaturated, mean normalized, so the outfit tint gives the colour), normal, ORM (roughness remapped per fabric) as tiling KTX2 tiers `out/shared/fabric/tex/{512,1k,2k}/<fabric>_<slot>.ktx2` (256 / 512 / 1024 px; ORM half) + `fabric.json` (tile size, mean albedo, sheen, bytes); **fails when over** `budgets.json` → `fabric` |
| `28_headwear_build.py` | Blender | ART-07 (2026-12-15): 25 plus the kinds of `common/headwear.py` (`grenadier_cap` with parts body and plate, `dragoon_helmet` with parts body and crest) for garment specs with `"builder": "headwear"`; a fork by source injection like 26 and 27, so editing the headwear kinds never re-runs a coat, women's or breech garment. `tools/gen_art07_headwear.py` writes the four headwear garments, the outfits `british-grenadier`, `british-dragoon` and `sea-jacket`, and re-points the pools `redcoat-grenadier`, `british-dragoon`, `sailor`, `naval-watch` and `civilian-boatman` (run it with Blender's python) |
| `tools/art_audit_*.mjs`, `tools/audit_blends.py` | Node, Blender | Read-only art audit (2026-12-15): `art_audit_stats` (every shipped glb: tris per LOD, texel density by tier), `audit_blends.py` (all `.blend` files, nothing saved), `art_audit_jobs` + `art_audit_sheets` (contact sheets rendered from `public/packs`, tiers from `public` and `blob-packs`), `art_audit_montage` (recomposes the pool and first-person check sheets); outputs `assets-src/out/audit/` and `docs/qa/art-audit/` |
| `20_garment_build.py` | Blender | `specs/garments/<id>.json` → pattern pieces in cm as Coons-patch quad grids (UV = cm / fabric tile), placed on the drape body by rays from body axes onto the MPFB helper-tights shell (rows spread by arc length, so extra pattern width becomes fullness; yokes run to a polyline over body landmarks), seams as sewing springs (optional `snap` pre-sews far pieces), pins, Blender cloth on the CPU against the body and lower layers, seams welded, penetration fixed; method `fit` (knit) copies the leg surface instead. Writes the MPFB MakeClothes asset `work/garments/<id>/<id>.mhclo/.obj/.mhmat` with a delete group of the body vertices it hides, refit check, `preview.png`, `.build.json`. Lower layers build first (`layer`). Also writes `<id>.trims.json` (vertex anchors for trims such as buttons, read by 21). Diagnostics: `--panels-only` (placement render, no sim), `--draft` (full drape, edges and checks without the slow MHCLO; `draft.png` + `<id>.draft.blend`, nothing in work/ replaced), `--no-render` |
| `21_fit_outfit.py` | Blender | `specs/outfits/<id>.json`: fits every garment's `.mhclo` to a fresh MPFB human with the character's macros (MPFB binding + weight interpolation), moves them to the character's rig (rest pose checked), smooths weights (4 influences), deletes garment faces under outer layers, deletes body faces under the clothes (LOD0 by the MHCLO delete groups, LOD1-3 by coverage), resolves triangle-level intersections between layers, builds trims (buttons) from the garments' `.trims.json`, garment LODs by collapse decimation, fit test (vertex poke-through and triangle intersections per layer pair, self-intersections per garment, in bind, crouch, walk; **fails above `fitGate`**, default 0 for layer pairs, per-part caps for self-intersections) → `work/outfits/<id>/<character>.export.glb`, `.blend`, `.fit.json` (`--render`: `.fit.png`) |
| `72_optimize_outfit.mjs` | Node (gltf-transform SDK) | Garment materials `<outfit>_<part>`: shared fabric KTX2 (relative URI to `out/shared/fabric/tex/1k/`), tint from the outfit spec compensated by the fabric's mean albedo, `KHR_materials_sheen` on wool, double-sided; bodies lose their head triangles (same rule as 70, the head stays in the character glb) and morphs; one skin, meshopt, gltf-validator; budget `budgets.json` → `outfits` (garment tris per LOD, materials, bones, glb) and the dressed total against `characters.<tier>.trisPerLod` → `out/outfits/<id>/<character>/<id>.glb` + `.budget.json`; **fails when over budget** |
| `78_pool_manifest.mjs` | Node | Character pools (ART-06): `specs/pools/<id>.json` + pool heads + outfit -> `out/pools/<id>/<id>.pool.json` (schema and pick: `runtime/pool-pick.ts`), head-library budget `out/pools/pools.budget.json`; **fails when over budget** or when a guarantee cannot hold |
| `80_pack.mjs` | Node | Packs (ART-14): `specs/packs.json` -> `public/packs/<id>/<hash>/` with an E-13 manifest, Blob tiers staged in `blob-packs/`; **fails when over budget**; see Packs below |
| `tools/check_pool.mjs` (step 99) | Node + headless Chrome | Slice groups built from the manifests with the seeded pick: `out/pools/three/{faces,colorways,g-concord,g-militia-line,lods}.png` and Low perf of the 20-man M11 line (all LOD0 and LOD by distance) in `check.json`; page server on 127.0.0.1:4395 |
| `tools/check_outfit.mjs` (step 98) | Node + headless Chrome | Character + outfit + clips in three/webgpu (outfit bound to the character skeleton by bone name, character body hidden, its skin material on the outfit body): `out/outfits/<id>/<character>/three/{bind,motion,close_low,close_high,lods}.png` (before = bare, after = dressed; bind front/side/back, crouch and walk frames) and Low perf (WebGL2 960x540, fabric tier 512, hero tier 1k; rAF fps, GPU-bound ms, GPU timestamps, bare vs dressed) in `check.json`. `--only <sheets>`, `--gpu` (window at -32000,-32000) |

## Runtime asset contract (characters)

- `out/characters/<id>/<id>.glb`: meshopt (`EXT_meshopt_compression`, `KHR_mesh_quantization`), textures **external** in `tex/512/`, `tex/1k/`, `tex/2k/` (`KHR_texture_basisu` KTX2; WebP via `EXT_texture_webp` only on machines without ktx). The glb references `tex/1k/...`; the loader swaps `/tex/1k/` for the active tier with `LoadingManager.setURLModifier`.
- Node names `<id>_LOD<n>_<part>` (`body`, `head`, `eyes`, `eyebrows`, `eyelashes`, `teeth`, `tongue`); show one LOD at a time. All skinned meshes share **one skin** (64 bones, Mixamo names without the `mixamorig:` prefix, plus `Root`, `Jaw`, eyes, eyelids). Meshes sit at the scene root.
- Materials `<id>_<role>`: skin (base color, normal, ORM), eyes and teeth (MASK), eyebrows and eyelashes (BLEND, double-sided), tongue.
- Rest pose is MPFB's A-pose. Clips come from separate clips-only sets (below) and bind by bone name.

## Face morph contract

Machine-readable: [`specs/morph-contract.json`](specs/morph-contract.json) (import it; do not copy the names). Version 1, 32 morphs (cap 35, ADR 0006 ruling 7). The glb's `mesh.extras.targetNames` use exactly these names, in this order, so three.js fills `morphTargetDictionary` with them.

- **Where:** LOD0 and LOD1 only. Each has `<id>_LOD<n>_head` (face and scalp triangles, all 32 morphs) plus the face parts that a morph moves: `eyebrows` (8; brows ignore `blink_*`), `eyelashes` (8), `teeth` (9), `tongue` (9, LOD0). The rest of the body and LOD2/LOD3 have no morphs. Set the same weight on every visible mesh whose dictionary has the name.
- **Range:** every morph is a delta from the neutral face, 0 = rest, 1 = full shape; weights add. Keep the sum of `vis_*` at or below 1. `typical` in the JSON is the useful band.
- **Sides:** `_L` / `_R` = the character's own left / right.
- **Silence** is every `vis_*` at 0 (MPFB's `viseme_sil` is empty, so there is no `vis_sil`). Gaze uses the `LeftEye` / `RightEye` bones.

| Name | Does | Range (typical) |
|---|---|---|
| `vis_PP` | p, b, m: lips pressed | 0-1 (0.6-1) |
| `vis_FF` | f, v: lower lip under upper teeth | 0-1 (0.6-1) |
| `vis_TH` | th: tongue between teeth | 0-1 (0.5-0.9) |
| `vis_DD` | t, d: slightly open, tongue on ridge | 0-1 (0.5-0.9) |
| `vis_kk` | k, g, ng: open, tongue back | 0-1 (0.5-0.9) |
| `vis_CH` | ch, j, sh: lips forward, teeth near closed | 0-1 (0.5-0.9) |
| `vis_SS` | s, z: teeth near closed, lips spread | 0-1 (0.5-0.9) |
| `vis_nn` | n, l: slightly open, tongue up | 0-1 (0.5-0.9) |
| `vis_RR` | r: lips slightly rounded | 0-1 (0.5-0.9) |
| `vis_aa` | a (father): jaw open wide | 0-1 (0.5-0.9) |
| `vis_E` | e (bed): mid open, lips spread | 0-1 (0.5-0.9) |
| `vis_I` | i, ee: small opening, lips spread | 0-1 (0.5-0.9) |
| `vis_O` | o (go): rounded open lips | 0-1 (0.5-0.9) |
| `vis_U` | u, oo, w: small rounded lips pushed forward | 0-1 (0.5-0.9) |
| `blink_L`, `blink_R` | close the left / right eyelids | 0-1 (0-1) |
| `emo_squint_L`, `emo_squint_R` | raise and tighten the lower lid | 0-1 (0-0.7) |
| `emo_eyeWide` | both eyes wide (fear, surprise) | 0-1 (0-0.7) |
| `emo_browInnerUp` | inner brows up (worry, grief) | 0-1 (0-0.8) |
| `emo_browOuterUp_L`, `emo_browOuterUp_R` | outer brow up (surprise, doubt) | 0-1 (0-0.8) |
| `emo_browDown_L`, `emo_browDown_R` | brow down and in (anger, focus, pain) | 0-1 (0-0.8) |
| `emo_smile_L`, `emo_smile_R` | mouth corner up and back | 0-1 (0-0.7) |
| `emo_frown_L`, `emo_frown_R` | mouth corner down | 0-1 (0-0.7) |
| `emo_mouthPress` | lips pressed together (resolve) | 0-1 (0-0.7) |
| `emo_cheekSquint` | both cheeks up (genuine smile, wince) | 0-1 (0-0.6) |
| `emo_sneer` | nose wrinkle, upper lip up (disgust, strain) | 0-1 (0-0.6) |
| `emo_jawOpen` | jaw open (gasp, shout); keep low under visemes | 0-1 (0-0.5) |

`presets` in the JSON are starter weights for the caption tone tags (BRIEF §6): tuning data, not part of the name contract. Rules for changes: append new names at the end and bump `version`; never rename or reorder. 10, 70 and 95 all read the contract, so a change rebuilds and re-checks the character.

## Skin shader (shared by every MPFB character)

Runtime files in `out/shared/skin/`: `skin-shader.json` (generated, do not edit; source of truth is `specs/skin-shader.json`), `tex/<tier>/skin_detail_normal.ktx2` (tiling, RGB tangent normal in glTF convention + A cavity) and `tex/<tier>/skin_mask.ktx2` (skin UV atlas: R detail strength, G thinness, B closed-lid weight). Both linear (`NoColorSpace`); detail `RepeatWrapping`, mask clamp. Material code: [`runtime/skin-material.ts`](runtime/skin-material.ts) (three/webgpu + TSL, typecheck with `npx tsc -p assets-src/pipelines/runtime`). `applySkinMaterial(root, { detailNormal, mask }, params, presetId)` swaps every `*_skin` material; call `prepareSkinTextures` first; call again to switch preset.

Node graph (per fragment): `s1 = detail(uv * uvRepeat)`, on the lid `mix(s1, detail(uv * lidScale * uvRepeat), mask.b)`; High/Ultra add `rot⁻¹ * detail(rot * uv * uvRepeat * 2.7).xy * octave2`. Tangent normal = normalize(base.xy * normalScale + detail.xy * sign(normalScale) * mask.r * detailStrength, base.z); frame = mesh tangents, blended to a screen-derivative frame by mask.b (morphs do not turn tangents, so the closed lid lost its normal map); color *= 1 - (1 - cavity) * mask.r * cavityAlbedo; roughness *= 1 + (1 - cavity) * mask.r * cavityRoughness. Lighting = `PhysicalLightingModel` + per direct light: wrap w = mix(wrap, wrapThin, mask.g), extra = max(sat((N·L + w)/(1 + w)) - sat(N·L), 0), diffuse += albedo/π · lightColor · scatterColor · scatterStrength · extra; if transmission > 0: diffuse += albedo/π · lightColor · transmissionColor · pow(sat(V·-(L + 0.3 N)), 2) · mask.g · transmission. No screen-space scattering.

| Preset | Textures (tier) | Detail | Lid sample | Octave 2 | Cavity albedo / rough | Wrap (skin / thin) | Transmission | Texture fetches added |
|---|---|---|---|---|---|---|---|---|
| Low (WebGL2) | 512: detail 256 px, mask 512 px | 1.1 | [1, 1.6] | off | 0.28 / 0.25 | 0.35 / 0.9 | off | 3 (mask, detail, lid) |
| Medium | 1k: detail 512, mask 512 | 1.0 | [1, 2.2] | off | 0.24 / 0.22 | 0.35 / 0.9 | 1.0 | 3 |
| High | 2k: detail 512, mask 1024 | 0.85 | [1, 2.8] | 0.45 | 0.18 / 0.2 | 0.35 / 1.0 | 1.6 | 4 |
| Ultra | 2k (same files) | 0.9 | [1, 2.8] | 0.5 | 0.2 / 0.2 | 0.35 / 1.0 | 2.0 | 4 |

Scatter color (0.95, 0.32, 0.2), strength 0.6 (Ultra 0.65). `uvRepeat` 36.53 (one 24 mm tile of facial skin; the body's texels are about 2x coarser, so its mask R is 0.55).

## Garments and outfits (ART-05)

Specs: `specs/garments/<id>.json` (one garment: pattern pieces in cm, grid, placement, seams, pins, sim, layer), `specs/outfits/<id>.json` (garments, tints, LOD ratios, fit poses, R-08 checklist), `specs/fabrics.json` (shared fabric scans). Every garment is checked against `docs/research/uniforms-and-clothing.md` (R-08); its `r08` field names the row it follows. Outfit ids are the `SLICE_OUTFITS` ids in `src/missions/data/registries.ts`.

**Runtime contract (engine):**
- `out/outfits/<outfit>/<character>/<outfit>.glb`: meshopt, one skin with the character's 64 bones (same names and rest pose). Bind each skinned mesh to the character's skeleton by bone name (`new Skeleton(bones mapped by name, mesh.skeleton.boneInverses)`, then `mesh.bind`), as `tools/check_outfit.mjs` does.
- Garment nodes `<outfit>_LOD<n>_<part>` (part = `shirt`, `breeches`, `stockings`, `waistcoat`; ART-06 adds `coat`, `neckcloth`, `shoes`, `hat`). Show the LOD that matches the character's LOD.
- Body nodes `<character>_LOD<n>_body`: the character's body with the faces under the clothes removed and without the head triangles. When dressed, hide the character glb's `<character>_LOD<n>_body` and show this one; the head, eyes, brows, lashes, teeth and tongue stay from the character glb. Give these bodies the character's skin material (the glb carries a texture-free placeholder with the same name, `<character>_skin`).
- Materials `<outfit>_<part>`: `MeshPhysicalMaterial` after GLTFLoader (wool has `KHR_materials_sheen`), double-sided, colour = `baseColorFactor` (recolour a garment by setting `material.color`; the textures are neutral). Textures are the shared fabric library at the relative URI `../../../shared/fabric/tex/1k/<fabric>_<slot>.ktx2`; the same `/tex/1k/` -> `/tex/<tier>/` URL modifier picks the tier (fabric tiers are 256 / 512 / 1024 px).
- Clipping is handled in the asset: body faces and inner-layer faces under outer layers are deleted, so nothing under a garment can poke through it.
- Trims: `<outfit>_LOD<n>_buttons` (LOD0-2; none at LOD3), material `<outfit>_buttons` (untextured metal or horn from the garment spec's `buttons.material`, single-sided). Skinned like the cloth under each button.

**Clean edges and closed seams (ART-05c), garment spec keys:**
- `seamSnap: {rows, minGapCm}`: every seam whose pre-sim gap is above `minGapCm` starts closed (both sides moved to the midpoint, fading `rows` grid rows into each piece). A seam's own `snap: {rows}` moves side a onto side b (a sleeve onto the armhole); `snap: false` opts out. Long sewing springs end in gaps, and the weld turns gaps into stretched, torn-looking bands.
- `anchors: [{ref, theta | point: "crotch", pin, rows}]`: soft pins with a target on the body (a ray from the torso axis at the vertex's station, or straight down the midline to the crotch). The breeches hold the crotch junction and the lowest centre-seam rows with them; otherwise the junction sags into a flap between the legs.
- `drape.compressLowerMm`: lower layers in `collideWith` are pressed to this distance from the body before they become colliders and placement surfaces (a waistcoat flattens the full shirt). `21_fit_outfit` pulls the real inner layer under the outer one the same way (`resolve` in the outfit spec).
- `seamRelax: {rings, iterations}` (default 3 / 4): Laplacian relax near the welded seams. `drape.settleFrames`: a second short sim on the welded mesh.
- `edges: {smoothIterations, thickMm, hemMm}` (default 8 / 3 / 10): Taubin smoothing along every open edge, then a turned hem (a roll of `thickMm` round the edge and a strip `hemMm` back inside). Knit stockings are cut with a plane across the leg axis first, so the welt is one smooth ring.
- Outfit `cull.erodeRings` (default 2): the faces deleted under an outer layer shrink by this many vertex rings, so cut edges stay well under the cover. `fit.json` `restPokeThrough` counts inner vertices outside an outer layer in the rest pose (away from its openings); the per-pose fit test only follows vertices that were covered.
- Patterns must be big enough for what they cover: a skirt or hem narrower than the layers under it rides up to where the body is narrower (the ART-05 waistcoat hem was 84 cm over 105 cm of breeches seat).

**Openings, trims and the triangle gate (ART-05d):**
- Seam `open: {over, overlapMm, liftMm, sinkMm, rows}` (a buttoned front): sewn and welded like any seam for the sim and the settle (the fronts hang closed), then split; the `over` side laps half the overlap across the seam line and lifts `liftMm`, the other side goes half the overlap under and sinks `sinkMm`, both fading over `rows` vertex rings. Men's garments lap left over right (front_L is the wearer's left, +X). Leave the lowest rows unsewn for a cut-away below the waist.
- `pins: [{piece, rows, cols?}]`: grid rows (optionally only columns c0..c1) held in place during the sim.
- `buttons: {count, topCm, bottomCm, insetMm, diameterMm, heightMm, segments, lodSegments, material}` on a garment with an open seam: anchors along the over side's edge go to `<id>.trims.json`; 21 builds low domes on the fitted garment of any body.
- `edges.repairPasses` (default 8): the turned hem's inner ring sits on the vertex's own faces (not the nearest surface, which over a lapped front is the other front); any strip triangle that still intersects the garment gets pulled back toward the roll until none does. `build.json` reports `selfIntersections` (triangle pairs; neighbours skipped).
- `drape.compressLowerMm` > 0 now also means: placement on the body shell pushed out by the cap, and the colliders are the body and the tights helper thickened to cap + 2 mm (the pressed lower layers lie inside). Pressed layers as colliders were coplanar and their open edges (a waistband) snagged the cloth into a crease.
- Outfit `triangleResolve: {stepMm, passes}` (default 1.5 / 16) and `fitGate: {maxPokeThrough, maxTriangleIntersections}` (default 0 / 0). The vertex poke-through count misses an inner triangle whose corners are all covered but whose middle cuts through the outer layer between its vertices (the ART-05c shirt patches on the waistcoat chest); `fit.json` now counts BVH triangle overlaps per layer pair per pose and the step fails above the gate.

**Seams that cannot gap, untangled folds, self-intersection gate (ART-05f):**
- `preWeld: true` (garment) or a seam's own `preWeld`: seams are merged into one mesh before the sim (after the snap; open seams excepted). A sewn seam is only springs, and colliders pull it open again (the shirt's left armhole opened to 24 mm between the arm and the chest; the post-sim weld left a torn notch and buckled folds). Pre-welded seams are relaxed after the sim like welded ones (`seamRelax`).
- `sim.selfCollision: true`: Blender cloth self-collision (3 mm). Roughly doubles the shirt's sim time (70 -> 150 s).
- `drape.tightsCollider: true`: the MPFB tights helper is a collider even without pressed lower layers. It bridges the seat cleft and the crotch as breeches do; on the bare body the breeches seat fell into the cleft and crumpled into a knot under the centre back.
- `untangle: {passes, rings, iterations, factor, minOffMm}`: after the settle, pass by pass, the vertices of self-intersecting triangle pairs (plus `rings` rings) are Laplacian-smoothed and kept `minOffMm` outside the body. A fold that crosses itself renders as jagged shards; one that does not is just cloth.
- Outfit `triangleResolve.maxLiftMm`: total lift cap per outer vertex; past it the inner layer takes the whole step under the lip. Uncapped, a waistcoat armhole lip caught on a shirt fold climbed ~3 cm off the shoulder. `fit.json` `triangleResolve.largestMoveMm` reports the biggest move per layer.
- 21 culling: a face is hidden only if a ray along its normal (or against it, for turned-hem strips that face the body) meets an outer layer from the inside, within `cull.maxGapCm` (2.5 cm for this outfit: covered layers sit within about 1 cm after the pull; under a lip that flares off the body the cloth is seen at an angle). A shirt sleeve face in the armpit looking across at the outside of the waistcoat side is in view and stays. After the layer pull, garment vertices inside the body are put 1 mm outside it (`fit.json` `pushedOutOfBody`); moves in the triangle resolve never end inside the body, and a lip whose inner layer is already down on the body may lift past `maxLiftMm`.
- Outfit `fitGate.maxSelfIntersections: {<part>: n}`: per-garment self-intersection caps (triangle pairs on LOD0 after culling, every fit pose); a part without a cap is reported only.

**Yoke clearance and what did not work (ART-05g):**
- With `drape.compressLowerMm`, placement is the body shell + cap + `clearanceM`, and pinned rows never move. Keep `clearanceM` at about the collider's rest distance: cap + 2 mm collider + 4 mm collision distance, so 0.006 for a 7 mm cap. At 0.012 the waistcoat yoke hung 19 mm off the shoulder and its armhole edge stood off the shirt as a rolled lip.
- Underarm (open): the shirt panels are mirror-symmetric before the sim. Both armholes start with ~13 cm faces under the arm. The first yoke rows blend from the torso side toward `tip_L/R`, the blend point lies inside the arm root, and the torso-axis ray through it exits on the far side of the arm. Re-placing those points (torso radius beside them, or interpolating down the column) cut shirt self-intersections 114 -> 32 but moved the skin band from the right upper arm to the left. Fix it in the underarm topology (a gusset piece, or a sleeve placed with the arm lowered), not in the rays.
- Layer pull fade (open): ramping `resolve_layers` in over 1-2 cm from the outer opening removed the step in the shirt's neck slit but left shirt cloth outside the waistcoat near every opening, and the triangle resolve lifted the waistcoat (self-intersections 88 -> 180-230, over the 120 cap). Any fade must be limited to the inner layer's own open edges.

**Underarm, neck slit, hem side, real fit poses (ART-05h):**
- The fit poses never bent a joint before ART-05h: the clips key `rotation_quaternion` and the character rig's pose bones were Euler XYZ, so every ART-05d..05g "pose" was the bind pose with the hips moved. `set_action` in 21 (and `tools/underarm_metrics.py`) now sets the pose bones to quaternion. Outfit `fitGate.poses[<label>]` overrides the caps for one pose; the posed caps are regression caps at the ART-05g level measured in the real poses (the deep musket crouch folds breeches and waistcoat at the hip with linear skinning: open).
- Garment `sim.patternShrink: {above, target, max, armpitCm?}`: Blender cloth keeps the placed mesh as its rest shape, so a face the placement stretched stays stretched. Per vertex, the largest pattern-to-3D stretch of its faces (UVs are pattern cm / tile) sets a cloth shrink weight: rest lengths shrink by min(max, 1 - target / stretch) where stretch > above. The shirt rows that bridged the side of the chest and the outside of the upper arm (4-7x) pull in round the arm root. Keep `above` high (1.8): at 1.3 it also took the fullness out of the sleeves. `armpitCm` limits it to the underarms.
- Not used, kept for reference: `cap.armRoot: {jumpCm}` (yoke points whose torso ray jumps past the arm root re-placed down their grid column) and snapping the body armhole onto the sleeve ring; both left larger faces or a gap at the sleeve. A gusset piece was not built: it fills the underarm corner but does not move the stretched rows, and equal-count seams would mean re-gridding the body and sleeves.
- Waistcoat back strap (open): 58-69 of the waistcoat's 500 hem-strip vertices measure about 3 mm outside the cloth at the top of each back armhole, the neck points and the front lap, which reads as a thin turned band. Turning the edge frame by the body normal (16 edges) and moving outside strip vertices inside before the repair pass (29) both left 58-68 outside and raised the waistcoat's self-intersections (44 -> 58-72), so both were reverted; `finish_edges` is as in ART-05g. Next: measure the strip against the cloth after the repair pass, which pulls the strip back toward the roll.
- Outfit `resolve.edgeFade: {parts, fadeCm, innerEdgeCm}`: within innerEdgeCm of the inner layer's own open edges, the pull under the outer layer ramps in over fadeCm past `edgeMarginCm` (the shirt's neck slit where the waistcoat neckline crosses it). The rest of the layer keeps the hard start. Measured effect on this outfit: none (fit counts identical with it on and off, and the notch is still visible in `edges.png`), so the notch is probably not the pull; next suspect is the cull (`cull.marginCm` 4.5 from the waistcoat opening) cutting the slit edge.
- Review: `tools/check_outfit.mjs` sheets `armpit.png` (both underarms, front and back; bind, idle, walk 25/75 %, crouch, crouch forward) and `edges.png` (neck slit, back straps); `--only a.png,b.png --out <folder>` writes a before/after set under `three/<folder>/`. `tools/underarm_metrics.py -- --id <outfit> [--blend <kept fit blend>] [--out <json>]` writes per pose and side the shirt's underarm stretch (p95, max, faces over 1.5x / 2x), longest edge and skin vertices outside the sleeve.

**Adding a garment:** write `specs/garments/<id>.json` (copy the closest one), run `20_garment_build.py --panels-only` until `work/garments/<id>/panels.png` shows a clean placement, then the full step; check `preview.png` and the seam gaps in the log. **Adding an outfit:** list garments and tints in `specs/outfits/<id>.json`; `run.mjs` runs 21 -> 72 -> 98.

## British regulars (ART-07)

Outfits `british-line-infantry` (battalion company), `british-light-infantry` (short coat, red waistcoat, black slings, leather cap; 23rd Foot colours by default, ADR 0012 S-33) and `british-gunner`, all on `hero_m`. Specs are generated (idempotent): `python tools/gen_coat_specs.py` (coat_regimental, coat_short, facings, collar, stock, belts, gaiters, hat_cocked, cap_light), `python tools/gen_british_outfits.py`, `python tools/gen_british_pools.py`. R-08 sections 3.1, 3.2, 3.3 and 3.6 are quoted in each spec's `r08` field.

- **Builder `25_coat_build.py`** (a fork of 20, selected by `"builder": "coat"`; `run.mjs` keys the steps `25_coat_build:<id>`), so 20, `common/garment.py`, `common/state.*` and `fabrics.json` stay as they were and the farmer drapes stay cached. Methods: `drape` (default, as 20), `extract` (faces of a source garment's tagged regions: the facing is the coat's own lapel and cuff faces), `overlay` (placed on the outer layers, no sim: collar, stock, belts), `fit` (offset copy of the leg, as the stockings, with `decimate: {ratio}` for the triangle budget), `procedural` (rigid headwear from the head size).
- **Placement:** `place.skirt {fromV, flare, drop}` (rows below the hip leave the body surface, drop along gravity and flare), `place.rowNormalize` (every row of a tapered piece goes all the way round the arm), `place.diag` strips, per-face attributes `grid_i`, `grid_j`, `region`; `regions` and `extract` in the spec.
- **Sim:** a free coat skirt gathered into a sack behind the legs and the lower sleeves fell off the arms in every cloth setting tried (gravity, bending, shrink). A tailored wool coat holds its shape, so `pins` hold the sleeves and every body row above the lowest 3 (`HEM_FREE`) where the placement put them; the sim only closes seams and settles the hem.
- **Headwear:** no accessory attach convention exists (`accessories/` is empty), so hats are outfit garments (part `hat`, layer 9), single sheets (`thicknessM: 0`, double-sided material). White hat binding is not modelled (a second shell on the brim intersects the first and fails the triangle gate).
- **Material groups (hero tier: 6 materials, body and buttons included):** an outfit garment entry may carry `"material": "<group>"` and `"fabric"`: parts of one group share one material, one draw call and one tint (21 builds the material once, 72 and 78 key tints by group). British outfits: `white` (shirt, breeches, stockings, waistcoat, belts; wool broadcloth, so the shirt linen and the stocking knit lose their own texture), `black` (stock, gaiters, hat, and the light company's slings), `coat`, `facing` (facing and collar), light company `red` (coat and waistcoat). 72 no longer dedups materials (identical default tints merged into one material and a colourway could not tint the parts apart); only the bodies' placeholders are merged. Colourway `parts` in the pool specs name groups.
- **Buttons on two garments:** 21 now accepts buttons on more than one garment (waistcoat and the coat's lapels): one trim object, one material (the last garment's, white metal), each dome keeps its garment's size.
- **Budget (hero tier caps 30,000 / 12,000 / 4,500 / 1,400 garment triangles):** LOD0 28,380 (light 26,832), LOD1 10,955, LOD2 4,394, LOD3 1,308; glb about 1.0 MB; download with the shared wool fabric 1.03 MB at 512, 1.19 MB at 1k, 1.71 MB at 2k. LOD ratios 0.37 / 0.14 / 0.030. Cuts that got it there: belts without a turned hem and on a coarser grid, gaiters collapse-decimated to half, single-sheet hats with 36 segments.
- **Fit gate caps:** the first fit of an outfit fails the farmer caps (outputs are still written); `python tools/measure_fit_caps.py` writes `tools/british_caps.json` (about 10 % over the measured counts) and `gen_british_outfits.py` merges it. Bind pose layer pairs are 0. The deep crouch folds coat skirts, breeches and belts with linear skinning (corrective shapes later).
- **Not modelled:** lace stripes, the regimental button number, cockade and loop, white hat binding, cap plate and feather, shoe buckles (the foot is shoe and gaiter in one piece), and a gusset under each arm (the A-pose shows the shirt through the armhole gap; arms-down poses close it).
- **Pools:** `redcoat-line-infantry` (colourways cw-4th, cw-23rd, cw-47th, cw-marines: Percy's brigade; 20 entries), `redcoat-light-infantry` (ten corps by facing colour, the 5th in two gosling-green shades (ART-16), the 23rd weighted 1.4 and pinned to Roberts, Jones and the sergeant in `a4-north-bridge`; 50 entries), `redcoat-gunner` (one colourway, 5 entries; Royal Artillery colours from R-23, see "Royal Artillery, 5th Foot colours and arm skin (ART-16)"). Heads are the five pool faces of European descent (`pool_m01`..`m05`); no source puts Black or Native men in a regular's coat at these actions (ADR 0022 source rules). No new heads: the head library stays at 7.72 MB (512) and 11.96 MB (1k, 2k).
- **Review:** 98 sheets under `out/outfits/<outfit>/hero_m/three/`; 99 adds `redcoat-colorways.png`, `redcoat-light-colorways.png`, `g-percy.png`, `g-light-column.png`, `g-percy-guns.png` and a 20-man redcoat line perf run (Low, headless Intel UHD 620: LOD0 48 fps, by distance 52 fps).

## Character pools (ART-06)

Crowds and groups wear pool characters: a **head** (face, scalp and face parts) on the shared base body, in one **outfit** and one **colourway**. A pool's manifest lists every allowed combination as an **entry** with a weight; the engine (E-11c) draws a group's members from it with a seed per group, so a group looks the same on every run.

**Steps.** `specs/characters/pool_m*.json` (pool heads) run through 10 / 60 / 70 / 90 / 95 like any character; `specs/pools/<id>.json` -> `78_pool_manifest.mjs` -> `out/pools/<id>/<id>.pool.json` and `out/pools/pools.budget.json` (head library against `budgets.json` -> `pools`; fails when over); `tools/check_pool.mjs` (step 99) renders the slice groups and measures Low perf. `run.mjs --id pools` runs 78 and 99 only.

**Pool heads keep the base body.** A head spec `extends` hero_m (`common/spec.py`, `common/spec.mjs`: objects merge key by key, arrays and scalars replace, `null` deletes) and overrides macros (age, weight, ancestry), face `targets` (MPFB modifier names), skin, eye colour and brows. `bodyFrom: {character, headRings, rampRings, lodBodies}` keeps the base's shape outside the head: 10 builds the base human, takes the face region (every vertex a morph-contract source moves, the region 70 splits off as `<id>_LOD<n>_head`), moves the variant's head onto the base's by the similarity transform (scale, rotation, shift) that best fits the region's edge band (another age or build puts the head elsewhere: pool_m01's sat 13 cm lower), and adds a shape key giving final = (1 - w) * base + w * aligned variant, with w = 0 for the region's outer `headRings` rings and outside it, a smoothstep to 1 over `rampRings`, helpers following the nearest skin vertex, and joint cubes 0 except the eyes and the mouth. So the body, every body bone and the neck seam are the base's to the micrometre; only the face, the jaw and eye bones differ. LOD1 (`lodBodies`) is the base's LOD1 mesh moved by the face offset, not a fresh decimation, so its head split matches too. 70 checks the split (`seam check`: head verts and tris and body tris per morph LOD equal the base's) and fails otherwise.
- `pool.headOnly`: 70 drops the rest-of-body meshes; the glb holds `<head>_LOD0_{head,eyes,eyebrows,eyelashes,teeth,tongue}` and `<head>_LOD1_{head,eyes,eyebrows,eyelashes,teeth}`, all 32 contract morphs on LOD0 and LOD1 (named pool actors speak). LOD2 and LOD3 use the base character's face parts on the outfit body, whose LOD2/3 still carry the base head shape (a few millimetres of eye offset at that distance).
- `pool.shareTextures: {"<role>_<slot>": character}`: the texture points at the other character's files (`../hero_m/tex/1k/hero_m_skin_normal.ktx2`; the tier swap still works) and is not counted again. Pool heads share hero_m's teeth and tongue maps; each ships its own skin colour map (UASTC, capped at 1024: `materials.skin.maxSize`), eye colour (capped at 512), brows and lashes. `skinMaps: "diffuseOnly"` (60) drops a skin's own normal and spec maps: pool_m07's Mindfront maps put the head library over its 1k cap (13.26 MB > 13 MB), so every pool head ships a colour map only and takes its fine detail from the shared skin shader. Do not share the hero's skin normal: it carries Aksel's wrinkles and marks, and in the first build every pool face read as the hero. 60 still supports `skinMapsFrom: <character>` (borrow another character's repaired normal and spec) for skins painted to match one.
- `pool: {ancestry, skinTone, ageYears}` is descriptive data for rules and reviews; it is never shown to the player.

**Manifest schema** (version 1, `format: "arc-character-pool"`; types, validator and pick in [`runtime/pool-pick.ts`](runtime/pool-pick.ts), pure TypeScript that Node loads directly and the engine can import):

| Field | Meaning |
|---|---|
| `id` | Pool id = the archetype id of the mission data (`GroupDef.character`, `ActorDef.character`). The file is `pools/<id>/<id>.pool.json` in a pack (dev pack today; `80_pack.mjs` puts it in `common`, ART-14) |
| `base` | `{character, glb}`: the skeleton's rest pose and the LOD2/3 face parts |
| `heads.<head>` | `glb`, `skinMaterial` (put it on the outfit body: hands and neck), `lods` (face nodes per LOD), `ancestry`, `skinTone` (1 lightest to 6 darkest), `ageYears`, `label`, `bytes` per tier |
| `outfits.<outfit>` | `glb`, `materials` (garment part -> material name), `lods` (body and garment nodes per LOD) |
| `colorways.<cw>` | `label`, `parts.<part>`: `tint` (R-08 sRGB hex), `baseColorFactor` (linear, already divided by the fabric's mean albedo as 72 does: `material.color.setRGB(...)`), `sheenColorFactor` (wool: `material.sheenColor.setRGB(...)`) |
| `accessories` | Library of hats, coats and other add-ons (`{glb, lods}`); empty in version 1 data (next slice) |
| `entries[]` | `id` (`<pool>/<head>/<colorway>`), `head`, `skinTone`, `outfit`, `colorway`, `accessories` (ids), `weight` (> 0), `lods[0..3]`: `{files, nodes}`, the glbs and node names to show at that LOD |
| `guarantees[]` | `{id, scopes: [{mission, group}], min, match: {ancestry?, heads?}, source}`: at least `min` members of those groups come from matching heads, each a different head |
| `pins[]` | `{actor, missions, head, colorway?, reserve?, note}`: a named actor without a unique head wears this head; `reserve` (default true) keeps the head out of every group draw in those missions |

**Building a member** (as `tools/check_pool.mjs` does): clone the head glb's scene (`SkeletonUtils.clone`: its bones are the member's skeleton); bind every skinned mesh of the outfit glb and the base glb's LOD2/3 face parts to that skeleton by bone name with their own `boneInverses`; give the outfit body (`hero_m_LOD<n>_body`) the head's skin material (and the skin shader); clone garment materials once per colourway and set their colours; show one LOD at a time from the entry's `lods`. All entries share geometry: a pool adds one head glb per face, not per member.

**Pick** (`pickGroup(manifest, missionId, groupId, count, salt?)`, deterministic): seed = FNV-1a of `<pool>|<mission>|<group>`; heads pinned in this mission are left out; guarantee rules for this group take their seats first (different matching heads, weighted, at seats spread through the group, `round((i + 1) * count / (min + 1)) - 1`); the other seats are shared out by head weight (each head floor(k * w / W) seats, leftovers by systematic sampling, so faces repeat as little as the pool allows and rare heads stay rare), then shuffled; each seat's colourway is a weighted draw that avoids repeating a head + colourway pair. `pickActor(manifest, missionId, actorId)` returns the pin or a seeded draw. A rule, not a seed, guarantees required members: any `salt` keeps them.

**Slice pools.** `civilian-farmer` and `militia-man` share one library of 8 heads (`pool_m01`..`pool_m08`: 5 of European descent, skin tones 1 to 3, ages 20 to 60; 3 of African descent, tones 5 to 6, ages 22 to 55) and 8 colourways from the R-08 palette (§1.1, §1.3 ads and inventories), so 64 entries each. Black heads weigh about 2 % of a draw (Massachusetts c. 1775); S-58 is the guarantee `s58-g-concord` (M12 `g-concord`, 2 different Black men), and Prince Estabrook (M11) is pinned to `pool_m07` and reserved in M11. Barrett and Brown (M12, S-35 pool faces) are pinned to `pool_m03` and `pool_m02`.


Machine-readable: [`specs/anim-contract.json`](specs/anim-contract.json) (names, loop, stance, blend meaning; import it, do not copy names). Measured values are build outputs in `out/anim/<set>/<set>.manifest.json`: `durationS`, `frames`, `rootSpeedMps`, `rootVelocity` (glTF axes), `loopSeamDeg`, `footSlideCm`, `footSlideFlag`.

- **Delivery:** one clips-only `.glb` per set (`out/anim/loco_base/loco_base.glb`): the rig's nodes and animations, no mesh, no skin. Load it once and play its `gltf.animations` on any character built on the hero rig: `new AnimationMixer(characterScene).clipAction(clip)`. Tracks are named `<Bone>.quaternion` (plus `Hips.position`), so they bind by bone name. Bones without a track stay at rest. This keeps clips out of every character glb, and one set serves every NPC.
- **Names:** `<group>_<action>[_<direction>]`, for example `loco_walk_fwd`. Append, never rename; a rename or meaning change bumps `version`. 75 fails if a set clip is not in the contract.
- **Root motion:** every clip is **in place**. The Root bone never moves and the Hips carry no average horizontal travel. The source's root travel per second, scaled by leg length (`legScale`), is published as `rootSpeedMps`. The engine moves the character and sets `action.timeScale = groundSpeed / rootSpeedMps` so planted feet stay planted. Idle clips publish 0.
- **Turning:** procedural in v1 (no free turn-in-place clips): the engine yaws the character and, past about 45° of built-up yaw while idle, plays `loco_walk_fwd` slowly or steps with foot IK until the feet catch up.
- **Loops:** first and last frames hold the same pose (`loopSeamDeg` ≤ 1.2°); play with `THREE.LoopRepeat`. 30 fps samples.

| Name | Group | Does | Source | Root speed | Foot slide L/R (ART-04 -> ART-04b) |
|---|---|---|---|---|---|
| `loco_idle` | loco | standing idle | UAL1 `Idle_Loop` | 0 | 0.04 / 0.09 cm |
| `loco_walk_fwd` | loco | ordinary walk | UAL1 `Walk_Loop` | 1.02 m/s | 1.2 / 1.3 cm |
| `loco_walk_formal` | loco | upright measured walk | UAL1 `Walk_Formal_Loop` | 1.02 m/s | 1.4 / 1.5 cm |
| `loco_walk_brisk` | loco | brisk walk (new rung) | CMU 07_12 | 2.09 m/s | new: 0 / 0 cm |
| `loco_jog_fwd` | loco | upright trot | CMU 16_35 (was UAL1 `Jog_Fwd_Loop`, 5.60 m/s) | 2.93 m/s | 6.0 / 6.0 -> 0.6 / 0.6 cm |
| `loco_run_fwd` | loco | upright run, not a sprint | CMU 16_45 (was UAL1 `Sprint_Loop`, 8.62 m/s) | 4.12 m/s | 1.6 / 2.1 -> 0.14 / 1.06 cm |
| `loco_crouch_idle` | loco | crouch, musket at the ready, eyes 0.92 m | CMU 81_04 + crouch + grip (was UAL1 deep crouch, eyes 0.67 m) | 0 | 0.9 / 1.7 -> 1.03 / 1.12 cm |
| `loco_crouch_fwd` | loco | crouched advance with the musket | CMU 139_31 + crouch + footLock + grip (was UAL1, 0.78 m/s) | 1.01 m/s | 5.0 / 6.5 -> 0.56 / 0.29 cm |
| `loco_walk_bwd` | loco_dir | backpedal | CMU 143_39 | 1.63 m/s back | new: 0.8 / 1.85 cm |
| `loco_walk_left` / `_right` | loco_dir | side-steps | CMU 143_40 | 1.65 / 1.54 m/s | new: 0.95 / 0.73, 0.98 / 0 cm |
| `loco_crouch_left` / `_right` | loco_dir | crouched side-steps with the musket | CMU 143_41 + crouch + footLock + grip | 1.12 / 1.21 m/s | new: 1.04 / 1.09, 1.66 / 0.97 cm |
| `pair_assist_wounded` | pair | M11: limping, left arm over the helper's shoulders | CMU 139_19 + lean + footLock + reach | 0.67 m/s | new: 2.81 / 1.26 cm (dragged leg; source 2.7 / 3.8) |
| `pair_assist_helper` | pair | M11: arm round the wounded man, holds his wrist | CMU 07_04 resampled to the partner (syncTo) + footLock + reach | 0.67 m/s | new: 0 / 0 cm |

Speed ladder (stand): idle, walk 1.02, brisk 2.09, jog 2.93, run 4.12, so the controller's walk 2.0 and run 4.4 m/s play at rate 0.96 and 1.07; crouch 1.1 m/s plays at 1.09. `loco_dir` and `pair` clips are off the ladder (the engine picks them by move direction or by the pair).

**CMU sources (ART-04b):** `common/cmu_amc.py` reads the subject's `.asf` and a trial's `.amc`; 30 builds a source armature (floor at z 0) with a synthetic `ground` bone that carries straight-line root travel and a yaw that turns the travel to `travelDeg`. The loop is found automatically inside `window` (pose and velocity match over `cycleS`), then `loopClose` spreads the seam residual. Post ops: `crouch` (lean, hips to `eyeM`, leg IK on the source feet), `footLock` (cyclic plants, one anchor each, leg IK: this is what took crouch-forward from 5-6.5 cm to under 1 cm), `grip` (two hands on a musket in a pelvis-heading frame, arm IK, palms onto the musket axis, finger curl), `relaxHands`, `reach` (one hand to a point; anchor Root = absolute height). `syncTo` resamples a clip to an earlier clip's length and publishes that clip's speed (pairs). 96 also renders `three/pair.png` (both partners at the contract's `pair.partnerOffsetM`) and draws a 1.6 m stand-in musket on gripped clips. Mocap clips have no finger data; the source sheet (`contact_source.png`) only covers UAL1 clips.

**Retarget method** (`30_retarget_anim.py`, no constraints or bake operator): (1) a reference pose of the target that matches the source rest pose, built parent first: trunk and clavicles keep their rest orientation (both rigs stand upright), limb and finger bones turn so head-to-child matches the source direction, hands also match the palm plane (index to pinky knuckles) and feet the left-right axis; (2) per frame, target world rotation = source world rotation (relative to the source root) × (source rest⁻¹ × target reference); (3) Hips position = target rest + `legScale` × the source pelvis offset. The report's joint bend error (elbows, knees) is 0.0° for every clip.

**Adding clips:** add the name to `anim-contract.json`, then a `{ "name", "from" }` row to the set spec (CMU: list the trial and the subject's `.asf` in `sources.json` as `cmu-mocap-<trial>-amc` / `cmu-mocap-<subject>-asf`, fetch only those files; the site asks not to be crawled). A new source rig needs a bone map in `specs/anim/rigs/` (Mixamo needs a map whose root motion comes from the Hips, since it has no root bone). Raw Mixamo files stay in `assets-src/raw/mixamo/`.

## Environment kit (ART-11)

Parametric buildings, stone walls, rail fences and the North Bridge, built from one spec and one shared texture library. All steps are idempotent; progress is under the `env:*` keys of `.pipeline-state.json` (separate from the character keys).

| Step | What it does |
|---|---|
| `50_env_fetch.mjs` | Downloads the 2K Poly Haven scans named in `specs/env/materials.json` (CC0) into `assets-src/raw/polyhaven/`, pins sha256 in `specs/env/sources.lock.json`. |
| `51_env_textures.mjs` | Builds the library `out/shared/env/tex/{512,1k,2k}/<mat>_{base,normal,orm}.ktx2` (ETC1S colour and ORM, UASTC normals), the procedural `shingle` and `window` (sash atlas plus emissive mask), and `out/shared/env/env-materials.json`. Fails when a tier is over `specs/env/budgets.json` (512 2.5 MB, 1k 6.5 MB, 2k 17 MB). |
| `52_env_build.py` | Blender, `-- --id <asset>`. `common/envgen.py` (mesh builder, openings, rocks) and `common/envkit.py` (house, hall, wall, fence, bridge generators) build every LOD from `specs/env/assets.json` and export `work/env/<id>.export.glb`, `.blend` and `.build.json` (triangles, bbox, anchors, colliders). |
| `73_env_optimize.mjs` | Binds the shared textures and paints, welds, meshopt, validates and checks the per-class triangle and byte caps. Writes `out/env/<id>/<id>.glb` and `<id>.budget.json`. |
| `env_run.mjs` | Runs it all, one Blender job at a time, and writes `out/env/env.kit.json`. Flags: `--only id,id`, `--force`, `--list`, `--no-textures`, `--kit-only`, `--build-only`. |
| `tools/check_env.mjs` | Headless three.js check (WebGL2, port 4395): sheets in `out/env/three/` and a Low-tier perf run (`--perf-only`, `--tier 512`). |

**Using an asset in the test scene.** Load `env.kit.json` (dev pack path `/packs/dev/<hash>/env/env.kit.json`), then each `assets[id].glb` with `GLTFLoader` plus `MeshoptDecoder` and `KTX2Loader`. The glb image URIs point at `../../shared/env/tex/1k/`; a loading-manager URL modifier swaps `/tex/1k/` for `/tex/512/` (Low) or `/tex/2k/` (Ultra). Nodes are `<id>_LOD0..n`: show one per distance band (buildings 35 m and 90 m, walls and fences 14 m and 40 m work well). Y up, building fronts face +Z. `env.kit.json` also carries per-asset `bbox`, `anchors` (doors, signs, bridge ends) and box `colliders` in glTF space. Wall and fence pieces are 4 m and 3 m modules: use `InstancedMesh` for runs.

**Paints.** Siding, boards and plaster are neutral textures; the colour is the `baseColorFactor` from the material name `env_<texture>__<paint>` (paints: lime_white, red_ochre, yellow_ochre, barn_red, weathered_grey, weathered_brown, stain_brown, door_green, black). To repaint, clone the material and set `color` from the paint hex in `env-materials.json` divided by the texture's `meanAlbedoLinear`. Natural textures (stone, brick, thatch, dirt_road, grass_field) take no paint; `grass_field.suggestedFactor` is a colour multiplier that keeps the early-spring grass from reading as dry desert.

**Night windows.** `env_window` has an emissive mask with `emissiveFactor` 0. Clone it and set a warm colour (about 1.0, 0.62, 0.26, intensity 2) to light the panes.

**Limits.** Dimensions and room-free shells are estimates, not surveys. Tangents are generated at runtime (the validator note MESH_PRIMITIVE_GENERATED_TANGENT_SPACE is accepted). Nothing here is written to `public/`; pack assembly is ART-12.

## Environment kit extension (ART-12): landmarks, trees, skies, grade, two location sets

New files only; ART-11's generators and library are reused. State keys `art12:*` in `.pipeline-state.json`. Everything is idempotent (inputs hash) and Blender runs one job at a time.

| Step | What it does |
|---|---|
| `common/envkit2.py` + `tools/gen_landmark_specs.py` | Landmark generators (church tower stages, belfry, wharf, headstones, gate, milestone, hand lantern, gambrel and ell houses) on top of `envgen.py`/`envkit.py`; the generator writes `specs/env/landmarks.json` (24 assets, set `lexington` or `boston`) and `specs/env/budgets2.json` holds the per-class caps. |
| `53_env2_build.py` | Blender, `-- --id <asset>`: LOD nodes `<id>_LOD0..n`, anchors (doors, windows, chimneys, lanterns, berths, lights) and colliders in `work/env2/<id>.build.json`. |
| `54_tree_textures.mjs` | Fetches the three CC0 bark scans (sha256 pinned in `specs/env/trees.sources.lock.json`), mutes them per spec, builds `bark_oak`, `bark_apple`, `bark_pine` and the procedural 4x2 twig/needle card atlas `tree_cards` (RGBA, colour filled under alpha) at 512/1k/2k into `out/shared/env/tex/` and `tree-materials.json`. |
| `56_tree_build.py` + `common/treegen.py` | Seeded branch skeleton, smooth bark tubes, alpha-cut spray cards; LOD0 (cap 5200 tris) and LOD1 (cap 1500). Species: white and red oak, American elm (flowering and bare), apple (bud, bare), white pine. |
| `57_tree_impostor.mjs` | Headless three.js bake (WebGL2, port 4395, EADDRINUSE retried): a 12-frame azimuth ring atlas per tree (4 x 3 grid, KTX2 per tier) and `<id>.impostor.glb` (two crossed alpha-cut quads, 4 tris, 1.7 KB) with `<id>.impostor.json` (ring metadata). |
| `74_env2_optimize.mjs` | Same recipe as 73 plus flat colour materials (`env_flat_*`), card materials (alpha MASK 0.42) and the Boston library copy; writes `out/env/<id>/<id>.glb` (Boston: `out/env-boston/`) and `<id>.budget.json`. |
| `env2_run.mjs` | Runs 54, then per asset 53 or 56, 74, then 57, then writes `out/env/env2.kit.json` (Lexington additions and trees) and `out/env-boston/env-boston.kit.json`. Flags: `--only id,id`, `--force`, `--list`, `--kit-only`, `--build-only`, `--no-trees`, `--no-textures`. |
| `76_env_sky.mjs` | From `specs/env/skies.json`: nine moods, 22 clock keyframes, 9 colour-grade LUT strips (`out/shared/sky/lut/<mood>.ktx2`), moon atlas (waning gibbous 88 and 86 percent), Milky Way haze, cloud tile and the star catalogue inside `skies.json`. |
| `tools/check_gun_split.mjs` | ART-37: loads the split field gun as the engine does, asserts the node contract and pivots against the kit anchors, renders the rest, recoil and LOD sheets (`out/env2/three/gun_split_*.png`) |
| `tools/check_env2.mjs` (+ `check_env2_scenes.mjs`) | Headless three.js sheets and Low perf (960x540, tier 512, WebGL2) into `out/env2/three/`: landmark and tree sheets, Boston night, Lexington dawn series, North Bridge morning, road back (noon, afternoon, golden), night ride, orchard. `--perf-only`, `--gpu`, `--only a.png,b.png`. |

**Sets and packs.** `env/` + `shared/env/` is `set-05-lexington` (M10 stage 2, M11, M12; ART-11 kit, Lexington landmarks, trees, impostors). `env-boston/` + `shared/env-boston/` is `set-04-boston` (M10 stage 1). A pack never points outside itself and an asset key belongs to one pack, so the Boston glbs point at their own texture subset at `shared/env-boston/tex/<tier>/`; the library textures Boston uses (brick, shingle, window, boards, rock, ...) are therefore carried twice (Boston's copy is 0.9 MB at 512, 3.2 MB at 1k, 12.2 MB at 2k; a cross-pack texture reference in `pack.mjs` would remove it). `shared/sky/` goes into `common` (every set uses it).

**Using it in the test scene.** Load `env.kit.json`, `env2.kit.json` and `env-boston.kit.json` (same format, `assets[id].glb`, `lods`, `bbox`, `anchors`, `colliders`, `impostor`). Trees: show `<id>_LOD0` under about 26 m, `<id>_LOD1` to about 75 m, then the impostor (`assets[id].impostor.glb` for the crossed quads, or one camera-facing quad on the ring frame `round(azimuth / 30)`; frame 0 is seen from +Z, 90 degrees from +X; `ring.frameWorld` is the quad size, base at y 0). Material `env_tree_cards` is alpha MASK 0.42 and double sided. Moods: `out/shared/sky/skies.json` (`moods`, `keyframes`, `starfield`, `moonCells`, `lutFiles`, `lutLayout`).

**LUT layout.** 1024 x 32 RGBA8 (KTX2, uncompressed + zstd, display-referred sRGB in and out): x = blue * 32 + red, y = green. The numbers (lift, gamma, gain, tint, saturation, shadowTint, blackLift) are in `moods[*].grade`, so a shader can use either.

**Stars.** A star cannot live in an equirect map at these tiers (one texel is 6 to 18 screen pixels), so `skies.json` carries a catalogue (`starfield.records`, base64, 6-byte records: azimuth u16, elevation i16, magnitude u8, tint u8). Draw it as `THREE.Points`, size 1.2 to 2.6 px, additive.

**Limits.** Dimensions are estimates from published descriptions, not surveys. The impostor ring is baked under soft overcast light, so tint it with the scene's hemisphere light. 1k and 2k ring atlases use the same frame size (256 long side) on purpose.

## Packs (ART-14)

`80_pack.mjs` turns pipeline output (`assets-src/out`) into the runtime packs the game loads. Plan: `specs/packs.json`; library: `common/pack.mjs` (typed in `common/pack.d.mts`); E-13's own functions (`validateManifest`, `summarizePack`, `checkPackBudgets`, `packHashInput`) are imported from `src/core/assets/pack-format.ts`, never copied.

```powershell
node assets-src/pipelines/80_pack.mjs                          # build every enabled pack (idempotent)
node assets-src/pipelines/80_pack.mjs --pack common            # one pack
node assets-src/pipelines/80_pack.mjs --dry-run [--include-disabled]   # plan, check and size; writes nothing
node assets-src/pipelines/80_pack.mjs --report                 # size report of public/packs as it is
node assets-src/pipelines/80_pack.mjs --verify                 # re-hash every file on disk against the folder names
node assets-src/pipelines/80_pack.mjs --force                  # rewrite even when current
npx playwright test -c assets-src/pipelines/tools/playwright.pack.config.ts   # game loads the real pack (port 4395, headless)
```

- **Output.** `public/packs/<id>/<hash>/manifest.json` plus the pack's files (glb, ktx2, json only; JSON is minified). `<hash>` is the first 12 hex digits of SHA-256 over `packHashInput` of every file. Exactly one hash folder per pack stays; older ones are removed.
- **Pack plan.** `pools` pull a pool manifest, every glb it names and, for each glb, its KTX2 images at all three tiers (`tex/512`, `tex/1k`, `tex/2k`; the glb names 1k and the loader swaps the folder). `assets` take whole asset-key folders (`anim/loco_base`, `shared/skin`). An asset key (first two path segments) belongs to one pack only; the build fails otherwise.
- **Tiers and Blob.** `blobTiers` (default `1k`, `2k`) are listed in the manifest and written to `assets-src/blob-packs/<id>/<hash>/` instead of `public/`, ready for the upload loop in `docs/DEPLOY.md` section 2 (`<blob-packs-dir>` = `assets-src/blob-packs`). The 512 tier always stays in git and is the Low fallback when Blob is off or not configured. `blobTiers` joins the hash input, so moving a tier changes the folder name.
- **Gates (build fails, nothing written for the pack).** Per-pack ceilings by kind and the campaign totals (`checkPackBudgets`: 600 MB stored, 150 MB Low and 400 MB High playthrough), Blob 700 MB, no static file over 40 MB, every texture present at every tier, every glb reference resolved inside the pack, only supported glTF extensions, no wording that must not ship (AI, tool and vendor names) in JSON or glb headers, no raw art types.
- **State.** `80_pack:<id>` (hash, sizes, status) and `80_pack` (the run), in `.pipeline-state.json`. A pack is built in `assets-src/work/pack-<id>/` and moved into place, so an interrupted run leaves no half pack.
- **Env packs.** `set-05-lexington` (`env`, `shared/env`) and `set-04-boston` (`env-boston`, `shared/env-boston`) are enabled (ART-12); `common` also takes `shared/sky`. `--dry-run --include-disabled` still sizes packs that are switched off.
- **Testing a real pack.** `ARC_DEV_PACK=0` leaves the dev pack (assets-src/out) out of a build, so only `public/packs` is in the index; `tests/e2e/art-pack.spec.ts` does that and also fakes the Blob origin from the staging folder.

## First-person arms and drill clips (ART-09)

Orchestrator `fp_run.mjs` (state keys `art09:*` in `.pipeline-state.json`; idempotent, one Blender job at a time):
`33_gun_build.py` (five long arms, Blender) -> `31_drill_anim.py` (clips on the hero rig, Blender) -> `76_fp_textures.mjs`
(walnut, iron and brass KTX2 maps, procedural) -> `77_fp_optimize.mjs` (guns, clips, arms, manifest) -> `tools/check_fp.mjs`
(three.js in headless Chrome on port 4391, then 4392; sheets in `out/fp/three/`).

```powershell
node assets-src/pipelines/fp_run.mjs [--force] [--only guns,drill,textures,optimize,check] [--no-render] [--list]
```

- **Specs.** `specs/fp/guns.json` (variants, item ids, budgets), `specs/fp/drill.json` (pose table, hands and grips, 23 clips),
  `specs/fp/arms.json` (outfits, cut rule), `specs/fp/stages.json` (reload stage and action to clip map). Gun dimensions and
  furniture: `VARIANTS` in `common/gungen.py` (Long Land 46 in, Short Land 42 in, Charleville, militia piece, long rifle).
- **Outputs (asset keys `fp/guns`, `fp/drill`, `fp/arms`, all in the `common` pack).** `out/fp/guns/<variant>.glb` (LOD0-2, parts
  `<variant>_LOD<n>_<body|cock|frizzen|rammer|bayonet>`, three materials `gun_wood|gun_iron|gun_brass`), `out/fp/drill/fp_drill.glb`
  (clips only: 64 rig nodes plus `prop_gun`, `prop_cock`, `prop_frizzen`, `prop_rammer`; 23 clips and the `clip@variant` stage
  clips), `out/fp/drill/fp.manifest.json` (the contract), `out/fp/arms/<outfit>.glb` (arms-only skinned view-model per outfit).
- **How the engine binds it.** Load `arms/<outfit>.glb`, add its scene to the camera (the `fp_mount` node puts the camera at the
  origin looking down -Z; skinned meshes `frustumCulled = false`), the arms' `hero_m_skin` now has the hero's maps and UVs (ART-16), so the skin material applies as for the FP body. Load
  `guns/<variant>.glb`, parent each `<variant>_LOD0_<part>` node to its bone (`partBone` in the manifest: body and bayonet to
  `prop_gun`, cock to `prop_cock`, frizzen to `prop_frizzen`, rammer to `prop_rammer`; nothing else is needed, the bones carry
  the full gun-frame transform). Load `drill/fp_drill.glb`, play clips on the arms scene with an `AnimationMixer` (tracks bind by
  name). Reload stage `s` plays `stageClips[s]` (or `<clip>@<variant>` when the manifest lists it for the piece) with
  `timeScale = clip.duration / stageSeconds`; the other actions are in `actionClips`; `fireEvent`: the lock falls at 0.03 s.
- **Frames.** Gun frame: origin at the pan, muzzle along the rig's forward axis, lock on the right. Clips are authored for the
  standing rig; the camera is the animated eyes plus 6 cm (`mount.cameraRigBlender`).
- **Tracks.** The exporter writes the free `prop_*` bones in the armature's Z-up axes; `77_fp_optimize.mjs` converts those tracks to
  glTF axes and zeroes their rest pose, so the gun meshes (glTF axes) attach with no extra transform.
- **Budgets.** Guns: LOD0 9000 / LOD1 2600 / LOD2 800 tris, 768 KiB a glb (actual 3.6-3.9k / 1.3-1.4k / 0.7k tris, 77-87 KB).
  Clips 768 KiB (actual 386 KB with the variant stage clips). Arms 16000 tris, 400 KiB a glb (actual 10.4-11.8k tris, 106-146 KB).
  Textures per tier 512 0.29 MB, 1k 0.92 MB, 2k 2.75 MB for all five guns (shared by every variant).
- **Cut rule (arms).** LOD0 triangles whose vertices carry at least `keepWeight` of their weight on the listed bones: skin keeps
  forearm and hand, garments upper arm to hand; the waistcoat is skipped. The cut edge sits at the shoulder, behind the near plane.
- **Armholes, stockings, toes (21_fit_outfit.py, ART-09).** `poseCull` (list of passes): inner-layer faces weighted to the arm and
  shoulder bones that show through the outer layers in any listed pose (bind, idle, walk, musket crouch, aim, ram) are deleted with
  one ring around them (`mode: exposed`); a second pass in `mode: poke` only takes faces that were covered in the bind pose.
  `dropAtLod` removes a layer at the far LODs (stockings under gaiters at LOD2/3, where decimation lifted them out as shards).
  `footCover` names the part that covers the foot and the leather it takes. Every outfit with a `footCover` also gets a
  lofted shoe per foot at all four LODs (`common/shoes.py`, step 4b of 21, after the fit test): a buckled shoe, or a
  moccasin when the part is `leggings`. The shoe is built on the uncut body on a straight last (one centre line from
  heel to ball); the skin, stockings, leggings and gaiters are cut level inside its mouth (a per-face delete left jagged
  edges) and pulled inside the leather, and at LOD2/3 the skin under hose below the calf is removed. A gaiter gets a
  rounded tongue over the instep. `"shoes": false` in the outfit spec turns it off. Specs for the British outfits come
  from `tools/gen_british_outfits.py`.
- **Shirt front (21 step 4c, `common/neckline.py`).** The shirt pattern has an open V neck. In an outfit with a `stock`,
  the chest skin still bare between the lapels is handed to the shirt (same vertices and weights, cloth UVs at the
  shirt's own density), so it follows the body in every pose.

## Royal Artillery, 5th Foot colours and arm skin (ART-16, R-23)

Source: `docs/research/uniforms-and-clothing.md` section 3.7 (R-23, 2026-12-09). Generators (idempotent): `python tools/gen_ra_specs.py` (the artillery garments and `specs/outfits/british-gunner.json`), `python tools/gen_british_pools.py`. The gunner outfit is no longer written by `gen_british_outfits.py`.

- **Gunner (`british-gunner`).** Coat `#26407A` (artillery blue; the earlier `#2E3F66` ran too dark and grey), scarlet `#C8302A` collar, cuffs, half-lapels and lining, yellow worsted lace `#D8B23C`, plain brass buttons, white `#EDE9DD` waistcoat, breeches, stockings and belts, black spatterdashes, black cocked hat with yellow tape. New garment ids so the cached infantry builds do not move: `coat_ra` (the regimental coat's pattern and sim with its own regions: half-lapels are the upper 10 of 48 rows, about 15 cm below the collar; cuff 3 rows with a lace ring above it; lace bars at three button rows; lining bands on the skirt fronts and the back vent edges), `coat_ra_facing`, `coat_ra_lining`, `coat_ra_lace` (all cut from `coat_ra`'s own faces with `method: extract`), `hat_tape` (the `tape` part of the procedural cocked hat: the outermost brim band as a 4 mm solid; 21 deletes the hat faces under it) and `gaiters_ra` (the half gaiter's fit method with the top raised to `kneeZ -0.07`, under the breeches' knee band). Layers: lining 6, lace 7, tape 10. `dropAtLod` removes lace at LOD2 and 3 and the tape at LOD3.
- **Seven materials.** White, black, coat, facing (facing, collar and lining), lace (lace and hat tape), brass buttons and the body (7 of 7). The infantry outfits stay at six: an outfit spec may now carry `budgetOverride` (read by 72; the gunner has `maxMaterials: 7`). The lace material is textured wool like the rest, so its red channel clips at the glTF limit of 1 (target `#D8B23C`, effective about `#CCB23C`).
- **Colours as built** (effective sRGB after the fabric's mean albedo, from the 72 report): coat 38,64,122; scarlet 200,48,42; 5th Foot gosling green 163,168,98 (`#A3A862`) and its sun-faded colourway 180,182,122 (`#B4B67A`), both well above the `#8E9650` floor (142,150,80).
- **5th Foot.** `redcoat-light-infantry` colourways `cw-5th` (`#A3A862`, weight 0.75) and `cw-5th-worn` (`#B4B67A`, weight 0.25, so the company keeps one share of the pool). The pool has no battalion-company 5th (the 5th was not with Percy; Breed's Hill is outside the slice). Infantry lining is white in R-23, and no infantry coat in the pipeline shows a lining, so none is modelled for the 5th.
- **Arm skin.** 72 now keeps `TEXCOORD_0` on the dressed body (`prune({ keepAttributes: true })`; before, the body placeholder lost its UVs along with its textures, which also left every crowd body sampling one texel of the head's skin map). 77 gives `hero_m_skin` in `fp/arms/*.glb` the hero's own base colour, normal and ORM maps (`specs/fp/arms.json` `skin`: relative URIs `../../characters/hero_m/tex/1k/...`, tier swap by the loader as everywhere), so the arms are textured on the character's skin atlas and the engine's skin material (detail normal, mask) works on them with no new code: `FpView` only paints `FP_SKIN_TONE` when the glb has no map or no UVs.
- **Sleeve variants** (`specs/fp/arms.json` `variants`, built by `makeVariant` in 77 from the British coat sleeve): `militia-minuteman` (brown homespun `#6B5239`, no facing or buttons), `continental-light-infantry` (royal blue `#2B4A8B`, white New England cuff `#EDE9DD`), `sailor` (dark indigo `#2E3F66`, no facing). They are listed in `fp.manifest.json` `outfitArms`; the engine's `FP_ARMS_OUTFITS` / `armsForOutfit` (src/gameplay/weapons/fp/fp-contract.ts) needs the three ids added.
- **Ports.** `tools/check_outfit.mjs` and `tools/check_fp.mjs` serve on 4391, then 4392; `tools/check_pool.mjs` on 4391; the pack Playwright config on 4391 (`PW_PACK_PORT`); `CHECK_PORTS=a,b` overrides.
- **Fit caps and budget (gunner).** First fit measured with `tools/measure_fit_caps.py british-gunner`; `gen_ra_specs.py` merges `british_caps.json` into the outfit's `fitGate` (bind-pose layer pairs 0). Garments LOD0 29,506 / LOD1 11,292 / LOD2 3,885 / LOD3 729 of 30,000 / 12,000 / 4,500 / 1,400; dressed LOD0 50,894 of 60,000; glb 1,089 KB of 1,536 KB.
- **Pack.** `common` rebuilt as `55c8e6fd6c4a` (258 files): Low download 25.26 MB of 30, High 43.41 MB of 80 (was 24.54 / 42.69); campaign 109.12 of 600 MB. The arms glbs carry the skin by a relative URI into `characters/hero_m/tex/` in the same pack. `check_fp.mjs --flat` renders the old flat tone for before/after sheets.

## Period hair and face detail (ART-15)

Pool heads used to render bald. Every head now ships with 1775 hair as extra skinned meshes in its own glb, and the skin colour maps carry painted variation.

**Pipeline** (`node assets-src/pipelines/hair_run.mjs`, state keys `art15:*`, idempotent; `--only 76|58|79|78`, `--id <head>`, `--force`):

| Step | Does |
|---|---|
| `76_hair_textures.mjs` | Two shared tiling maps, own work: `strands` (combed locks, fine strands, alpha 0.6 to 1 so the rim breaks into ragged ends at the 0.5 cut) and `coily` (tight curl tufts). Light grey (mean 0.94 / 0.72 linear) so baseColorFactor sets the colour. Basecolor + normal, KTX2 at 256 / 512 / 1024 px for tiers 512 / 1k / 2k -> `out/shared/hair/` (pack key `shared/hair`) |
| `58_hair_build.py` (Blender) + `common/hairgen.py` | Per head and style (`specs/hair/styles.json`, `specs/hair/heads.json`): a shell fitted to the head's own skull by ray casts from the head centre (hairline per style and per head, receding temples and thin crown for the old men, thickness profile crown / front / side / back, low-frequency noise, rim alpha), UVs polar around a tie point on the nape so strands converge on the queue, a tapered queue with a ribbon band (vertex colour black), a folded club, an upward plait, or a side roll above each ear. LOD0..LOD3 (about 1.8k to 2.2k / 0.65k to 0.8k / 0.25k / 70 tris) -> `work/hair/<id>/<style>.json`, previews `out/hair/preview/<id>_<style>.png` |
| `79_hair_attach.mjs` | Copies the head glb and adds `<id>_LOD<n>_hair` (one primitive, one material `<id>_hair`, alpha mask 0.5, double-sided, joints Head / Neck / Spine2 weighted by height down the queue) -> `out/characters/<id>/<id>.hair-<variant>.glb` + `.budget.json`. The strand map is the shared one (`../../shared/hair/tex/1k/...`, the loader swaps the tier). 70 folds its quantization into the skin's inverse bind matrices, so the hair is stored as floats in that quantized space (`v = Q^-1 p`, Q read back from the Head joint); a second quantize pass would have moved the head |
| `78_pool_manifest.mjs` | `specs/pools/<pool>.json` field `hair` (`natural`, `club`, `plait`) points every head of the pool at its variant glb and adds the hair node to each LOD's list (LOD2 and LOD3 list only the hair node: their face parts come from the base character). Library budget counted as shipped (see below) |

**Styles (research check, `docs/research/uniforms-and-clothing.md`).** `queue` (civilian and militia, own unpowdered hair tied back with a ribbon, V [1][12]), `short` (younger civilian, cut at the collar), `crop` (the three heads of African descent: a plain close-cropped curl, G because the research doc gives no hair detail), `club` (British battalion men and gunners: short folded club with ribbon and a roll above each ear, V [2]; powder is G, on for m01, m03, m05 and off for m02 and m04), `plait` (light company: close at the sides, plait tucked up under the cap, V [2]). Wigs are not modelled (rare in Concord and Lexington by 1775).

**Hat fit.** Crown thickness is 4.5 to 5.5 mm, the cocked hat sits 8 mm off the skull, the hair at the brim line is 5 mm, so tricorn and cap stay clear of it; the queue hangs outside the coat collar (it follows the back profile of the coat plus its radius). Checked in `check_pool` (`hair-british.png`, `hair-light.png`).

**Face (`60_export_gltf.py` + `common/facepaint.py`).** `skinTextureFixes` entry `{"type": "faceDetail", "maps": ["diffuse"], ...}` in each `specs/characters/pool_m*.json`. Regions come from the head mesh interpolated into UV space (x, y, z, mouth-morph travel per texel), so one set of numbers works on every head: `stubble` (jaw, chin, upper lip, kept off the lips by the mouth morphs, tone + single-texel dots, colour per head: grey for the old men, ginger for m04), `flush` (windburn on cheeks and nose), `eyeBags`, `spots` (age), `tanLine` (pale forehead under the hat, m05), `scalpTint` (the scalp above the hairline takes the hair colour so no pale skin shows through the thin rim). Seeded from the head id: a rebuild is identical. Colour map only; the shared skin shader supplies the fine detail. Brow and lash tints already matched each head's hair colour and were left as they were.

**Budgets.** `budgets.json`: pool head `maxMaterials` 6 -> 7 (hair); `hair` section (hair tris 3200 / 1200 / 450 / 130 per LOD, one variant glb at most 1 MB, shared maps 0.4 / 1.1 / 3 MB per tier); the head library is counted as shipped (18 glbs: 8 natural, 5 club, 5 plait; each head's own textures once; shared hair maps once) with caps 17 / 22 / 24 MB.

## Notes

- **State:** `assets-src/.pipeline-state.json`. A step is skipped when its input hash matches and its outputs still exist unchanged. Writes are atomic; `run.mjs` holds `assets-src/.pipeline-state.lock`.
- **Logs:** `assets-src/logs/<step>.log`.
- **Blender:** `C:/Program Files/Blender Foundation/Blender 5.3/blender.exe` (`BLENDER_EXE`), run as `-b --factory-startup -noaudio --python-exit-code 1`. Scripts set `sys.dont_write_bytecode`.
- **KTX-Software:** `ktx` on PATH, `C:/Program Files/KTX-Software/bin/ktx.exe`, or `KTX_EXE`. Called by direct path.
- **Never** put raw files in `public/`. Mixamo downloads are manual, into `assets-src/raw/mixamo/`, and are never redistributed.

## HMS Somerset set-dressing model (ART-13)

Orchestrator `ship_run.mjs` (state keys `art13:*` in `.pipeline-state.json`; idempotent, one Blender job at a time): `55_ship_textures.mjs` (canvas weave and
ratline card, procedural) -> `59_ship_build.py` (Blender, spec `specs/ships/hms_somerset.json`, generator `common/shipgen.py` on top of `envgen.py`) ->
`59_ship_optimize.mjs` (weld, meshopt, KTX2 library textures, validator, budget gate from `specs/ships/budgets.json`) -> `59_ship_impostor.mjs` (12-frame ring atlas
and a 4-triangle glb, headless Chrome on port 4391 then 4392) -> `out/ships/somerset/ship.kit.json`. A second ship is a new spec file plus a new asset key.

```powershell
node assets-src/pipelines/ship_run.mjs [--spec hms_somerset] [--force] [--build-only] [--kit-only] [--no-impostor]
node assets-src/pipelines/tools/check_ship.mjs [--gpu] [--only somerset_night.png,...] [--perf-only]   # three.js sheets in out/ships/somerset/three/, Low perf at 960x540
```

- **Axes.** Bow +X, starboard +Z, waterline y 0, origin at midships on the centreline. LOD nodes `ship_hms_somerset_LOD0..2` (LOD0 about 14.7k tris, LOD1 about 5.6k, LOD2 about 1.6k; engine switch distances 130 / 380 / 900 m, impostor beyond).
- **Hull colour.** `scheme` in the spec: `black_ochre_band` (default: black topsides, yellow ochre band along the upper gunports, black wales and bulwark) or `ochre_sides`. The research docs give no colour; the choice rests on secondary sources named in the spec (assumption).
- **Anchors** (in the kit manifest, glTF space): `lights` (three stern lanterns and two riding lanterns, with kind), `watch` (five standing points for 4 to 6 deck figures), `berths` (the hawse: where the cable leaves the ship, the pivot for a slow yaw on the cable). Lit panes are the `env_flat_glow` and `env_flat_lamp` materials (emissive; the engine sets the intensity).
- **Pack.** Asset key `ships/somerset` belongs to `set-04-boston` (hull, deck and spars point at the Boston library's boards and timber textures, so there is no second copy). It is not in `common`.

## Frontier and Saratoga sets, saddle horse (ART-10, ART-05e)
- Location sets: `node assets-src/pipelines/tools/gen_set_specs.mjs` writes specs/env/sets.json; `node assets-src/pipelines/54_tree_textures.mjs` paints the leaf atlas; `node assets-src/pipelines/env2_run.mjs --only <ids>` (or `--kit-only`) builds assets and the `env-frontier` / `env-saratoga` kits; `tools/check_sets.mjs --ids a,b --cols N --name x.png` renders a contact sheet. Packs: `80_pack.mjs --pack set-03-frontier` and `--pack set-08-saratoga` (self-contained; textures copied into `shared/env-<set>`).
- Horse: `node assets-src/pipelines/horse_run.mjs [--force]` (Blender build, meshopt glb, budget gate, `out/horse/horse.glb` + `horse.kit.json`, state keys `art10:*`); `tools/horse_preview.py` makes a four-view Workbench sheet from `work/horse/horse.blend`. The horse is articulated rigid parts on pivot empties (read `pivots` in the kit); the engine drives them from `gaits`.
- Tack (ART-10b): `common/tackgen.py` is called from `34_horse_build.py`; node `horse_tack_LOD<n>` (one mesh per LOD, one draw, same material, COLOR_0: leather, wool cloth, steel) holds the saddle (padded seat, pommel, cantle, skirts), cloth, girth, stirrup leathers and irons, bridle, bit and reins. It is rigid with the body and shown by the same `_LOD<n>` rule as the other nodes, so the engine needs no code for it. Kit anchors added: `reinHandL/R` (where the rein hands go), `bitRingL/R`; `saddleSeat` is the saddle top, stirrups at `stirrupL/R` as before. Horse budget now 8,900 / 4,300 / 2,150 triangles (tack adds 1,888 / 988 / 152).
- Pose clips (ART-10b): `node assets-src/pipelines/pose_run.mjs [--force] [--no-render]` (state keys `art10:pose:*`) runs `32_pose_anim.py` (Blender; pose tables solved with `common/fpkit.py`: pelvis, spine and neck rotate about their heads, two-bone IK for arms and legs, fingers curl) then `75_optimize_anim.mjs --id loco_pose --spec specs/pose/loco_pose.json` (the spec lives in `specs/pose/` so `run.mjs` does not retarget it). Output `out/anim/loco_pose/loco_pose.glb` (clips only, 117 KB, asset key `anim/loco_pose`). Clips (contract group `pose`): `ride_seat_idle`, `ride_seat_gait`, `ride_seat_gallop`, `row_stroke`, `sit_boat_idle`, `collapse_heat` (one shot, 4.2 s), `lie_heat`. Frames: the Root is the seat surface (ride, row, sit) or the ground (collapse). Riding: put the character Root at the kit `saddleSeat` anchor, yaw pi (the horse nose is -Z, the character faces +Z); the feet land in the stirrups, the hands on the rein points. Rowing and sitting: Root at the thwart seat surface, facing aft, feet on a stretcher 0.52 m ahead and 0.36 m below the seat; row_stroke is 25 strokes a minute at timeScale 1. Collapse: ends lying on the left side along +X, head toward +X, about 0.2 m from the start. Previews: `work/anim/prev/sheet_<clip>.png`.
- Skin: `45_skin_shader.mjs` bakes specs/skin-shader.json; `tools/check_skin_shader.mjs` renders the real `src/render/materials/skin.ts`.

## Late cast: Rhode Island faces, women's dress, Continental, loyalist, Hessian and French (ART-17)
- **Faces.** `node tools/gen_art17_heads.mjs` writes `pool_m09`, `pool_m10` (men of Native descent, army clothes, no nation named: ADR 0022, `native-nations.md`) and `pool_m11` (a man of African descent), plus their hair entries. The Native heads clone `pool_m05` with a `toneShift` skin fix (per-channel linear gain on the diffuse, `60_export_gltf.py`); `pool_m11` uses the MPFB `middleage_african_male` skin.
- **Male outfits.** `python tools/gen_late_cast.py` (imports `gen_british_outfits.py`) writes `continental-worn`, `loyalist-provincial`, `hessian-musketeer`, `french-grenadier` and the pools `continental-private` (Rhode Island guarantees: `g-ri-company` 3 African + 2 Native heads, `g-ri-light` 2 + 1), `loyalist-provincial`, `loyalist-militia`, `hessian-musketeer`, `brunswick-grenadier`, `french-grenadier`, `camp-water-carrier`. French and Hessian facings and the French hat are guesses, flagged G in the specs. No Brunswick miter cap: the pool falls back to the Hessian coat with a cocked hat.
- **Women.** `node tools/gen_art17_women.mjs` writes `hero_f` (macros gender 0, MPFB 1.0 female) and `pool_f01..f03`; hair style `cap`, `dz` -0.139 (the hair offset for the shorter body). `node tools/gen_art17_garments.mjs` writes the seven female garments (`shift_f`, `petticoat_f`, `bodice_f`, `overskirt_f`, `apron_f`, `kerchief_f`, `cap_lappet`), the outfit `woman-with-army` and the pools `woman-with-army` and `camp-water-carrier-f`.
- **Female garment builder.** A garment spec with `"builder": "female"` runs `26_female_build.py`: it reads `25_coat_build.py`, splices `common/femalegen.py` in and execs the result. New kinds: `skirt` (ray-cast loft with flare, pleats, open sector), `body_region` (bodice, shift, kerchief, fichu by bone-weight face selection with a z-plane cut) and `lappet_cap`.

## Delaware winter set (ART-19)

Pack `set-07-delaware` (map ids `set-07-delaware-m1` Trenton and `-m2` the ferry; set `delaware`, key `env-delaware/`, library `shared/env-delaware/`, kit `env-delaware/env-delaware.kit.json`, self-contained texture copy).

| Step | What |
|---|---|
| `tools/gen_delaware_specs.mjs` | Writes `specs/env/delaware.json` (24 assets): five houses (stone x2, brick, frame x2) plus cape house, stone ferry-house, 34 m barracks, plain church with cupola, outbuilding, stable, bridge stand-in, two split-rail panels, post-and-rail, fieldstone wall, Durham boat, oar, three ice floes, three drifts/bank pieces. Every roof uses the `snow` material. |
| `66_winter_textures.mjs` | Procedural `snow` and `river_ice` (specs/env/winter.json, own work): base ETC1S, normal UASTC, ORM, three tiers, to `out/shared/env-winter/` (not a pack key; the set build copies the files it uses). `art12_lib.mjs` `texFile`/`loadLibrary` find them. |
| `64_delaware_build.py` + `common/envkit4.py` | Build script for set `delaware` (routed by `env2_run.mjs`, so no earlier asset's build hash changed). envkit4: `durham` (lofted pointed hull, 18 by 2.4 m, rocker and sheer, gunwale cap, nine thwarts, thole pins at the `oarPairs`, steering sweep; anchors `oarlocks`, `thwarts`), `oar` (pivot at origin, handle -X, blade +X), `floe` (irregular plate, top just above z 0 water), `drift` (overlapping lumpy domes). |
| Run | `node assets-src/pipelines/66_winter_textures.mjs`, `node assets-src/pipelines/env2_run.mjs --only <ids> --no-trees`, `--kit-only`, `80_pack.mjs --pack set-07-delaware`. Sheets: `tools/check_sets.mjs --ids a,b --ground e6ecf2 --name x.png --sun low` (out/env2/three). |

Boat space: origin midships on the waterline, bow +Z, starboard +X, empty freeboard 0.5 m, draft 0.28 m, gunwale 0.5 m (rising to 1.05 m at the stems). Oarlocks are at z -1.8, -0.6, 0.6 (the `durham-m15` profile's `oarPairs`), one per side; thwart tops at y 0.32. Ground layers for the engine terrain: kit library `snow` (4 m tile) and `river_ice` (5 m tile), files `<mat>_{base,normal,orm}.ktx2` under the library `tex/<tier>/`. Limits: hull lines are a design estimate; no oar animation or crew; bridge is the timber kit, not the stone bridge the Trenton crossing is usually described with; no bare pines.

## ART-21 and ART-22 location packs: set-06-new-york and set-10-yorktown

Both follow the set-07 recipe: a spec generator writes `specs/env/<set>.json`, a set-specific Blender script (routed by `env2_run.mjs` on `spec.set`, so no earlier asset's build hash changed) builds each asset, `74_env2_optimize.mjs` checks it against `specs/env/budgets2.json`, `env2_run.mjs --kit-only` writes the kit manifest, `80_pack.mjs --pack <id>` packs it.

| Pack | Maps | Generator | Build script and kits | Kit file |
|---|---|---|---|---|
| `set-06-new-york` (set `newyork`, key `env-newyork/`) | `set-06-new-york-m1` Brooklyn ferry shore, `-m2` lower Manhattan | `tools/gen_newyork_specs.mjs` (34 assets) | `65_newyork_build.py`; `common/envkit5.py` (ruin shells with a torn skyline and stepped gables, standing chimney, burnt foundation, canvas hut, plinth, iron rail, dismounted gun) plus envkit/envkit2 houses, wharves, fences, wall | `env-newyork/env-newyork.kit.json` |
| `set-10-yorktown` (set `yorktown`, key `env-yorktown/`) | `set-10-yorktown-m1` Redoubts, `-m2` Surrender Field | `tools/gen_yorktown_specs.mjs` (29 assets) | `67_yorktown_build.py`; `common/envkit6.py` (earthwork parapet with fascine or gabion facing, salient corner, embrasures, fraise, gabion row, fascine stack, tents, field gun, wagons, river bluff) plus envkit2 stockade, abatis, houses, fences, and envkit5 ruin | `env-yorktown/env-yorktown.kit.json` |

Run: `node assets-src/pipelines/tools/gen_<set>_specs.mjs`, `node assets-src/pipelines/env2_run.mjs --only <ids> --no-trees --no-textures`, `node assets-src/pipelines/env2_run.mjs --kit-only`, `node assets-src/pipelines/80_pack.mjs --pack set-06-new-york` and `--verify`. Work pieces face -Y in Blender (+Z in the kit): the outside of a parapet, the muzzle of a gun, the front of a house.

## Character backlog (ART-21 in the specs, journal ART-23): officers, sergeants, artillery, dragoons, light infantry, winter militia

Mission data names about 40 `character` ids; ART-06, ART-07, ART-16 and ART-17 covered 17 of them. `python tools/gen_character_backlog.py` (run with Blender's Python, idempotent) writes the rest as pools on built outfits, plus one new outfit:

| Outfit | Cut | New parts |
|---|---|---|
| `officer-coat` | regimental coat, waistcoat, breeches, stockings, stock, cocked hat; no cross belts, no gaiters | overlay garments `sash_waist` (waist band: crimson sash, or a black sword belt by tint) and `epaulette` (right shoulder); both built by `25_coat_build.py` method `overlay` like the cross belts. 8 materials (`budgetOverride.maxMaterials` 8): white, black, coat, facing, lace (epaulette), sash, buttons, body |

| Pool (mission character id) | Outfit | Notes |
|---|---|---|
| `continental-officer`, `redcoat-officer`, `french-officer`, `brunswick-officer` | `officer-coat` | blue (facings by region, R-08 5.1), scarlet with the 1768 regimental facings (3.2, 3.4), white (5.3), blue (5.2); lace metal and facings flagged G |
| `continental-sergeant` | `officer-coat` | worsted epaulette, black sword belt (marks G) |
| `militia-officer`, `civilian-gentleman` | `officer-coat` | civil colourways: epaulette and band take the coat's colour, so only the cut shows |
| `continental-artillery` | `british-gunner` | blue faced scarlet (5.1), lace in the coat colour |
| `continental-dragoon`, `british-dragoon`, `british-dragoon-officer`, `continental-light-infantry` | `british-light-infantry` | the `red` group (coat and waistcoat) re-coloured: white, green, blue; leather cap stands in for the dragoon helmet |
| `redcoat-grenadier`, `redcoat-drummer`, `redcoat-sergeant` | `british-line-infantry` | grenadier wings and bearskin not modelled; drummer in reversed colours (3.4); mock-scarlet sergeant |
| `continental-line` | `continental-worn` | same colourways as `continental-private` |
| `militia-winter` | `hunting-shirt` | the knee-length frock stands in for the great coat |
| `sailor`, `civilian-artisan` | `male-civilian-farmer` | waistcoat layer as the jacket; apron and knit cap not modelled |
| `civilian-woman-working`, `civilian-woman-middling` | `woman-with-army` | working and better-cloth colourways |

Not built: `native-man`, `native-woman`, `native-trade-cloth` (no nation-specific kit in `native-nations.md`; ADR 0011 and 0022), `civilian-boy` (no child body), `naval-watch`. Heads: pools that use hair `club` are limited to `pool_m01`..`m05` (the hair variants that exist); the others use `natural`.

First-person arms (`specs/fp/arms.json` variants, built by `77_fp_optimize.mjs --step arms`): `hunting-shirt`, `militia-winter`, `civilian-surtout` (the frock sleeve in leaf brown, grey-brown and dark wool), `continental-worn`, `hessian-musketeer`, `brunswick-grenadier`, `french-grenadier`. The engine's `FP_ARMS_OUTFITS` (src/gameplay/weapons/fp/fp-contract.ts) lists the ids that ship.

Run: `node assets-src/pipelines/run.mjs --id sash_waist`, `--id epaulette`, `--id officer-coat` (21, 72, 98), `--id pools` (78, 99), `node assets-src/pipelines/77_fp_optimize.mjs --step arms,manifest`, `node assets-src/pipelines/80_pack.mjs --pack common` and `--verify`.

Props in the same task (`set-11-props`): `pr_wagon_covered`, `pr_wagon_open` (envkit6 army wagon), `pr_limber` (`common/envkit7.py`), built with `63_props_build.py`.

Split field gun (ART-37, `set-11-props`): `pr_gun_6pdr`, a 6-pounder for the gun drill, built by `68_fieldgun_build.py` with `common/envkit8.py` (spec `buildScript` key in `specs/env/props.json`, written by `tools/gen_props_specs.mjs`; optimised by the usual `74_env2_optimize.mjs`, class `fieldgun`). Node contract: `pr_gun_6pdr_LOD0` and `_LOD1` are the static carriage mesh and carry three pivot nodes, each with one `<pivot>_mesh` child: `_barrel` (origin on the trunnion axis), `_wheel_negx` and `_wheel_posx` (origin on the hubs); `_LOD2` is one fused static mesh with no children. A consumer that only knows `_LOD<n>` nodes shows the whole gun at rest. Check: `tools/check_gun_split.mjs` (node and pivot asserts, sheets `out/env2/three/gun_split_poses.png` and `gun_split_lods.png`).

## M16 Oriskany people (ART-24): the Haudenosaunee trade-cloth kit

Source: `docs/research/native-dress-oriskany.md` (sourced by the historian; no nation reviewed it and the game never says one did). One plain kit for every man; the nation is the name on the figure, never a costume. Left out by rule: paint, feather, headdress, headband, roach, regalia, ribbon shirt, kilt, sash, silver, fringe, leather breechclout, trophy props. Generators (idempotent): `python tools/gen_haudenosaunee.py` (run with Blender's Python; writes garments, the two outfits and the six pools) and `node tools/gen_haudenosaunee_heads.mjs` (the head `pool_f04` and its hair entry).
- **Garments:** `shirt_long` (the shirt_linen pattern with a 26 cm skirt, builder 25 `place.skirt`), `leggings_cloth` and `leggings_cloth_f` (method `fit`, like stockings; the foot takes the `footCover` material: belt leather on the men, the legging cloth on the woman), `skirt_wrap_f` (femalegen skirt, mid calf, little pleat). The belt is `sash_waist` as a plain waist band; the plain hat is `hat_cocked`.
- **Outfits:** `haudenosaunee-trade-cloth` (hero_m: leggings, shirt, belt, hat; LOD ratios 0.7 / 0.30 / 0.12 / 0.03) and `haudenosaunee-trade-cloth-f` (hero_f: shift as the linen shirt, wrapped skirt, leggings).
- **Pools:** `oneida-man`, `seneca-man`, `mohawk-man`, `haudenosaunee-trade-cloth` (the player's role outfit, the plain Oneida set), `oneida-woman`, `haudenosaunee-trade-cloth-f`. Men use `pool_m09` and `pool_m10` (Native descent, nation not stated), the women use the new `pool_f04`. The Oneida set has no calico. About one man in four wears a plain hat: three colourways carry `hide: ["hat"]` and one does not (weights 3 : 1).
- **Colourway `hide` (new, 78 and `runtime/pool-pick.ts`):** a colourway may list outfit parts it does not wear. 78 drops those parts' meshes from every entry's LOD node list. A loader that composes every mesh of the outfit glb (the current `composeMember`) must skip meshes named `<outfit>_LOD<n>_<part>` for each part in `colorways[entry.colorway].hide`.
- **`pool.dropMorphs` (new, 79):** `pool_f04` ships without its 32 face morphs (about 490 KB): nobody in the Oneida group speaks. The node and mesh names are unchanged.
- **Budgets:** head library 15 heads, caps 24 / 32 / 34 MB (512 / 1k / 2k). First-person arms: not built (the arms set for this outfit read as a plain linen sleeve like `male-civilian-farmer`, which `armsForOutfit` already returns for an unlisted outfit).

## ART-25: Act I and M6 pools, child heads, M6 props, trees, pack entries

Source list: `docs/ART-NEEDS.md`. Generators (idempotent, Blender's Python for the .py ones): `tools/gen_lenape.py` (M1 Lenape build, M2/M3 Ulster pools), `tools/gen_bushy_run.py` (M6 kilt, round hat, `highland-42nd` and `packhorse-driver` outfits, pools `highland-soldier`, `packhorse-driver`), `tools/gen_p0_pools.py` (surtout, minuteman, naval watch, boy), `tools/gen_p2_pools.py` (the P2 and P3 pools on built outfits), `tools/gen_p0.mjs` (child heads `pool_c01`, `pool_c02`), `tools/gen_haudenosaunee_heads.mjs` (also `pool_f04`, `pool_m12`), `tools/gen_empty_kits.mjs`, `tools/gen_props_specs.mjs` (M6 props).
- **Lenape build:** `lenape-plain` outfit (hip-high leggings with a soft-shoe foot, breechcloth flaps front and back, a plain waist band; bare torso). New garment kind `flap` (`common/breechgen.py`, builder `breech`, `27_breech_build.py`).
- **One pool, two looks:** a colourway may carry `outfit` (78): `highland-soldier` uses `highland-42nd` for the 42nd and `british-line-infantry` for the 60th and 77th; `manifest.outfits` holds both.
- **Child heads:** `pool_c01`, `pool_c02` (age macro lowered, fitted to the adult neck like every pool head) carry `pool.scale` 0.74; 78 writes it as `heads[id].scale`. The loader must multiply the whole member by it (no child body or child animation set exists).
- **Head variants:** `specs/hair/heads.json` `dropMorphLods: [1]` removes the LOD1 face morphs from every shipped variant (about 190 KB per head, 79); `pool.dropMorphs` removes all of them for one head.
- **Arms:** `skin.baseColor` in a `specs/fp/arms.json` variant swaps only the colour map (the Native roles use the `pool_m09` complexion); variants `lenape-plain`, `lenape-plain-f`, `haudenosaunee-trade-cloth`, `haudenosaunee-trade-cloth-f`.
- **Props (set-11-props):** `pr_flour_stack_a`, `pr_flour_stack_b`, `pr_litter`, `pr_flour_pack` (common/envkit7.py): block-built from boxes, placeholder-grade.
- **Full-leaf trees (set-05 library):** `tree_oak_a_leaf`, `tree_oak_b_leaf`, `tree_elm_a_leaf`, `tree_elm_b_leaf`, `tree_apple_a_leaf`, `tree_apple_b_leaf`; elm and apple use the 2x2 atlas `tree_leaf2` (`env_tree_leaf2__summer_elm_a` and so on).
- **Packs:** `set-01-atlantic` and `set-02-philadelphia` are enabled and hold only an empty kit manifest (`env-<set>/env-<set>.kit.json`), so the ids resolve; the M2 layouts use code props.

## Art pass 2026-12-15 notes

- **Quantised outfit glbs:** the outfit glbs read by 77 hold int16 positions and int8 normals; the scale and offset sit in the inverse bind matrices (W * IBM = Q). `common/fp_space.mjs` converts to metres and back; use it for any per-vertex work on arms. `common/fp_sleeve.mjs` (cuff, seam, folds) and `common/fp_hand.mjs` (knuckles, creases, nail plates) run inside `77_fp_optimize.mjs --step arms`; switch off with `sleeveDetail: false` or `handDetail: false` in specs/fp/arms.json. `tools/check_fp.mjs --views handL,handLt,handR` renders hand close-ups.
- **2k heads for the cast packs:** `materials.skin.maxSize2k: 2048` in a character spec lifts only that character's 2k tier (and its 2k budget cap) in `70_optimize.mjs`. Used for hero_f and pool_c01, pool_f01 to f04, pool_m09 to m12 (packs cast and cast-m10); common heads stay at 1k so common High holds at 30 MB.
- **Building detail:** `_detail_pass` in `common/envkit.py` (LOD0 only, `detail: false` in a spec turns it off; `shingleCourses: false`, `battens`, `rafterTails`) and `shutters` on a wall spec (`common/envgen.py`). Because `envkit.py` is in every house hash, the delaware, newyork and yorktown houses rebuild on their next env2_run.
- **Iris recolour:** the library brown eye map is strongly red; `common/eyefix.mjs` shifts the iris pixels (not the sclera) to amber-brown in `70_optimize.mjs` for `eyeColor: brown` specs (`irisRecolour: false` turns it off).
- **Ships:** `detail_pass()` in `common/shipgen.py` adds a cap rail along the sheer (LOD0 and LOD1) and, at LOD0 only, chain wales, deadeyes, individual shrouds with lanyards, and footropes with stirrups under the yards (`detail: false` in a ship spec turns it off). The merchant impostor step fails with "no optimized glb" (pre-existing); build with `--no-impostor` and keep the existing impostor.
- **Tents and huts:** `common/envkit6.py` (bell, ridge, marquee) and `common/envkit5.py` `build_hut` add LOD0 guy lines, pegs, scalloped skirt, valance and rolled door flaps using thin 3-sided prisms (`_rope`). LOD1 and LOD2 are unchanged.
- **Barn battens in sets:** the delaware, newyork and yorktown generators give barn-budget boards-wall houses `battens` and `rafterTails` (brick warehouses are excluded; battens add a 7th material over the barn cap of 6).
- **Horse coat maps (2026-12-16):** `34_horse_build.py` gives every part position-based side-projection UVs (`specs/horse.json` `coatUv`: u from the nose-tail axis, v from the height) and neutral grey COLOR_0 shading; `horse_textures.mjs` paints the five coats (bay, chestnut, black, grey, dun) as a function of the same coordinates, with a hair patch (mane, tail) and a white patch (tack) at the right edge; `horse_run.mjs` attaches coat_bay as the glb map (KHR_texture_basisu, required) and writes `coatMaps` into horse.kit.json. 512 tier 512x256; 1k and 2k tiers 1024x512 (the 2k tier counts against common's High ceiling). `tools/art_audit_sheets.mjs` cells take `coat` to preview a variant.
- **Grenadier wings:** `grenadier_wings` (red cloth, one per shoulder) and `grenadier_wing_lace` (six white bars each) are overlays on the epaulette's shoulder landmark path (`diag` paths at shoulderZ), generated by `tools/gen_art07_headwear.py` into the british-grenadier outfit (materials coat and white, no new draw).
- **Tartan:** `71b_tartan_texture.mjs` paints `wool_tartan` (simplified Government sett, twill) into its own asset key `shared/fabric_tartan`; only the base colour is new, normal and orm come from wool_broadcloth (`slots` in the fabric entry, read by `72_optimize_outfit.mjs`). Used by the highland-42nd kilt (material tartan, tint white) via `tools/gen_bushy_run.py`. The sett is a simplification, flagged for the historian.
- **Leftovers:** oar (tapered loom, leather button, lens-section blade), ice floe (rubble blocks and slush lip) and split-rail fences (bowed rails, pointed stakes with a lashing) in `common/envkit4.py` and `common/envkit.py`, LOD0 only.

2K face maps (2026-12-16): every shipped head has a 2048 px skin map on the 2K tier. pool_m01..m08 (pack common) use `materials.skin.maxSize2k: 2048` with `codec2k: "etc1s-hq"` (BasisLZ clevel 4, qlevel 255, about 0.55 MB, smaller than the 1K UASTC map it replaces), so common stays under its 30 MB High ceiling without cutting other textures. The 512 and 1K tiers are unchanged. Close-up sheets: docs/qa/art-pass/faces-common-high-*.jpg.

Child bodies (round 5): a character spec with `normalizeHips: {to}` is built at its real size, then scaled about the origin so its hips sit at the other character's height (factor k in work/characters/<id>.build.json). The adult clips then drive it unchanged, 21_fit_outfit fits garments on it with the same factor, and 78 publishes head `scale` 1/k. A head that carries its own body sets `pool.ownBody` (pool_c01, outfit child-farmer).

Far stockings (round 5): a part `stockings` listed in `dropAtLod` is not dropped but lofted per leg by 21_fit_outfit far_stockings. Without gaiters that is a tube and closed foot (224 tris at LOD2, 120 at LOD3); under gaiters only the band above the gaiter is built (64 and 24), because a full tube shows through the decimated gaiter.
