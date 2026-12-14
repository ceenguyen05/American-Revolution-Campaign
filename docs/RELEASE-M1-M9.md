# Releasing M1 to M9 (ADR 0014)

Written 2026-12-11 (historian, task MD-09b). Status is read from the repository as of today: the script docs (section 12 of each), `docs/ART-NEEDS.md`, the level worker's journal (L-23 to L-26), `src/level/layouts/`, `public/packs/` and the engine source. Nothing was exported. This is a checklist for the Lead.

## 1. The change

Today `src/missions/data/index.ts` exports M10, M11, M12 and `SLICE_REGISTRIES`. The app (`main-app.ts` `loadMissions()`) turns every exported `MissionDef` into a catalog entry, and mission select shows a row as "In production" exactly when its data is not exported (ADR 0014). So releasing a mission is one line per mission:

```ts
export { M1 } from './m01-the-walk';
export { M2 } from './m02-below-deck';
export { M3 } from './m03-road-south';
export { M4 } from './m04-great-meadows';
export { M5 } from './m05-flying-column';
export { M6 } from './m06-edge-hill';
export { M7 } from './m07-the-distributor';
export { M8 } from './m08-king-street';
export { M9 } from './m09-a-teapot-tonight';
```

Housekeeping that goes with it:

1. Remove the same mission from the `UNRELEASED_MISSIONS` list and import block in `src/missions/data/unreleased.ts` (that file only holds missions that are written but not exported; nothing in `src/app` or `src/ui` imports it).
2. Flip one assertion per mission test, `tests/unit/mission-data-mNN.test.ts` ("is registered for tests and the pending list, not exported to the app (ADR 0014)"): it expects the id in `UNRELEASED_MISSIONS` and not in the index exports. Change it to expect the mission in the index exports and out of `UNRELEASED_MISSIONS`. M1 to M9 each have this test (lines 71 and 84 are the M1 and M9 copies).
3. The registries (`registries-a1.ts`, `-a2.ts`, `-a3.ts`) need no change. The app does not read them at run time; only the validator and tests do. `index.ts` does not need to re-export them.
4. Update the status lines in `docs/missions/campaign-outline.md` and the TASKS rows when a mission goes out.
5. Gate: `npm run typecheck`, `npm run lint`, `npm test` (run Vitest from PowerShell), then `npm run build`. The per-mission e2e in `tests/e2e/mission-build.spec.ts` only imports M10, so add the mission there if the Lead wants it played headless.

One behaviour to know before the first export. The unlock rule (ADR 0014 D-29) is: a mission is open when it is the first mission with data, or when the closest earlier mission with data has been finished. Today M10 is open because it is the first with data. The moment M1 is exported, M1 is the only open mission and M10 reads "Finish ... to unlock" until the exported missions before it are passed. Exporting M1 to M3 only makes M10 wait on M3. This is correct under the rule, but it changes what a first-time player (and the slice demo) sees. If the slice must stay directly playable, decide that before exporting; the rule lives in `src/ui/menu/select-model.ts` and needs no change if the gating is accepted.

Each export also changes the visible outline: the skeleton rows in `src/ui/menu/outline.ts` are replaced by the data's own title, place and blurb. The labels in `outline.ts` were aligned with the game text in MD-09 (M1 "The Lehigh River, Pennsylvania"; M3 "The Waggon-Road, Virginia", "A young settler with a wagon").

## 2. What is already in place for all nine

- Script, data, History Notes and a validating test for each (`docs/missions/m01` to `m09`, `src/missions/data/m01` to `m09`, `tests/unit/mission-data-m01` to `m09`), all passing. Captions split to fit the caption band (MD-09).
- A level layout for each mission, registered in `src/level/layouts/index.ts` (L-23, L-24): `walk-m1`, `below-deck-m2`, `road-south-m3`, `great-meadows-m4` (the Glen and the Meadows), `monongahela-m5`, `edge-hill-m6`, `distributor-m7`, `king-street-m8`, `teapot-m9`.
- A headless look-check of M1 to M9 on Low (L-24): no missing kit ids, nobody underground or on the seabed, nothing unreadably dark; two prop bugs fixed (wagon tilt, M4 trench width).
- Sound recipes for every id in the A1, A2 and A3 registries (audio-sounds test scans every registry file); ambient beds for M1 to M9 maps through `LevelLayout.beds` and the looping `playSound`.
- Engine actions the scripts need that now exist: `weaponLock`, `pair assist` / `unpair`, `meter` (with HUD wiring), `setWater`, `powderDry`, `showCard`, `enterStage`, `switchRole`, `casualty`, `ammoAtMost`, `spotted`, the `crowd`, `skirmish`, `column-march`, `line-hold`, `ring` and `retreat` behaviours, `loop` and `stopSound`, the cutscene preview probe.
- Packs: `common` (starter), `cast`, `set-01-atlantic`, `set-02-philadelphia` (empty kit), `set-03-frontier`, `set-04-boston` and `set-11-props` are built, so every terrain and pool M1 to M9 names exists (campaign 285 to 292 of 600 MB at the last art and level reports).

## 3. Dependencies per mission

"Art" is the art worker's, "Level" the level worker's, "Engine" the engine worker's. Status refreshed 2026-12-11 (MD-10) against the art and engine journals and `public/packs`. Every character and outfit id used by M1 to M9 now has a pool in the `cast` pack (the `common` starter holds only M10's 14 pools), so nothing renders as a capsule for want of a pool. Pools are provisional builds: nothing is dated from a source that dresses a named man in M4 to M6.

| M | Mission | Art | Level | Engine | Verdict |
|---|---|---|---|---|---|
| 1 | The Walk (Lenape, Tier A) | `lenape-man`, `lenape-woman`, `lenape-plain` and `-f` built; first-person arms for `lenape-plain` built (ART-25). CREDITS wants a named row for the Lenape pools. | Layout done (`walk-m1`, `set-03-frontier-m2`); ford and beds checked. | Native role with no camp, group `follow`, wading at the ford (`wading.ts`): in place. One headless play from spawn to the pass is outstanding. | Ready after the Tier A check (section 4) and a headless play. |
| 2 | Below Deck (Ulster emigrants) | `ulster-emigrant`, `-f` and `civilian-boy` (child head) built. | Both maps have layouts. `set-01-atlantic` is built and `set-02-philadelphia` is now built with an empty kit (ART-26), so the anchorage props stay code-built (`hull`, `bunk`, `pump`, `quay`, `plank`). | Stage change, `meter` fever, deck floors (`WalkSurfaces`), `crowd:` on a deck: in place. | Ready after a headless play of both stages. |
| 3 | The Road South | `civilian-boy` built; `haudenosaunee-trade-cloth` is the plain Native kit. | Layout done (`road-south-m3`, `set-03-frontier-m3`); wagon prop fixed. | `interact` on actors and markers; Native role with no camp: in place. | Ready. |
| 4 | Great Meadows (Tier A) | `virginia-provincial`, `french-marine`, `canadian-militia`, `trade-cloth-man` built (plain, provisional). | Glen and Meadows layouts done; trench 4.8 m wide. | `weaponLock`, `powderDry`, `setWater` (now drives the main plane or every local water body, `src/level/water-set.ts`, so the trench rise shows), wet powder (`Musket.damp`), `trade-gun`, wading: in place. | Ready after the Tier A check. |
| 5 | The Flying Column (Tier A) | Same four pools as M4. | Layout done (`monongahela-m5`): river, 68 m ford, 3.7 m road, three ravines. | `ambush-from-cover`, `retreat`, column march on a 3.7 m road, `ammoAtMost`, `pair assist`: in place. | Ready after the Tier A check. |
| 6 | Edge Hill (Tier A) | `highland-soldier` and `packhorse-driver` built; `trade-cloth-man` as above. | Layout done (`edge-hill-m6`); packhorse string with a bolter and colliders; ring of flour stacks. | `ring` plus `line-hold`, `thirst` meter, and the civilian driver is a target for the against-crown fighters through `RoleDef.fights: 'british'` (data sets it): in place. | Ready after the Tier A check. |
| 7 | The Distributor | `civilian-boy` built. | Layout done (`distributor-m7`, `set-04-boston-m2`, winter variant noted); house interior as two rooms. | Unarmed role, household behaviours, large crowd zones: in place. | Ready. |
| 8 | King Street | `civilian-gown` built (the woman's segment) and `civilian-boy`. | Layout done (`king-street-m8`), courtroom included. | Role segment first, scripted volley, live struck test, civilian `pair assist`, crowds: in place. A drop-to-snow clip is welcome, not required. | Ready. |
| 9 | A Teapot Tonight | `tea-party-man` and `tea-party-disguise` built (check the look carries no Native garment, section 4). | Layout done (`teapot-m9`, `set-04-boston-m3`); three ships at a quay; no tide. | `spotted` for a civilian witness, `switchRole` at the start, column march: in place. | Ready after a look at the disguise. |

One loader note: the pools above live in `cast`, which `requires` `common` and is fetched in the background once the first mission runs (ART-26). A player who opens M1 first must have `cast` before the mission composes its people, so the boot order for a non-M10 first mission needs the Lead's check.

## 4. The Tier A check (M1, M4, M5, M6)

ADR 0011 and 0021 require the Lead (architect) to read the Native content of each Tier A mission before it ships, and no mission may claim a nation reviewed it. Before M1, M4, M5 and M6 are exported, read these once against `docs/research/native-nations.md`:

- The History Notes card and the closing line (present-tense; names the nation; no review claim).
- Every Native caption (M1 Lenape; M4 the Half King's band and the French-allied men; M5 the French-allied men; M6 the fighters round the ring, Neolin quoted from the Battlefield Trust page).
- The sound list (no whoop, war cry, drum, flute or Native music; `snd-groan` and `snd-wounded-calls` are generic human voices, checked in MD-08).
- The visible kit: the plain trade-cloth kit only. No war bonnet, no paint, no regalia. The pools `haudenosaunee-trade-cloth` and `trade-cloth-man` are plain; check that M1's Lenape pools and the M4 to M6 pools read as plain people in the first-person and third-person views.

The automated visible-text tests in `mission-data-m01`, `m04`, `m05` and `m06` already fail on caricature words and review claims, so this is a read-through, not a rewrite.

## 5. Recommended release order

Release in groups, each one finished and playable before the next. The unlock rule makes a single chain, so order matters: a gap in the chain leaves the later mission locked.

1. **M7, M8, M9** (Act III opening) first if the Lead wants the cheapest release: layouts, Boston assets and pools are all in place and there is no Tier A work. Exported alone, M7 becomes the first mission with data and M10 waits on M9 (see section 1).
2. **M3, then M1**, once the Tier A check for M1 is done (one Native party, no combat).
3. **M4, M5, M6** (Act II) after the Tier A read. Their pools are provisional and plain, so look at them in play before release.
4. **M2** once its two stages have had a headless play; no pack blocks it any more.

The play-order alternative (M1, M2, M3, then Act II, then Act III) is now open as well: nothing in M2 waits on art, so if the Lead prefers the natural unlock chain from mission 1, release in campaign order after the Tier A reads and the headless plays.

## 6. Open items the Lead should know

- The first-mission pack order: a first mission other than M10 needs the `cast` pack before it starts (section 3).
- CREDITS rows for the Lenape and Ulster emigrant pools and their garments are covered only by broad "later cast" rows; a row for the Philadelphia set is also missing (L-26, art).
- Native first-person arms: `lenape-plain` has its own; other Native roles use the male arms (the -f ids map to them, ART-25).
- Placeholder code-built props (`hull`, `quay`, `wagon`, `flour`, `litter`) remain by design.
- The nine "not exported" tests flip at the same time as the export; the audio, layout and beds tests do not depend on export state.
