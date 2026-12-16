# J-4: sound design polish (src/audio)

Date 2026-12-16, Jetson, audio worker. Procedural only: no files, no voice. Checks: `npx tsc --noEmit` clean, eslint clean on the changed files, `npx vitest run tests/unit/audio-*.test.ts tests/unit/level-beds.test.ts --maxWorkers=2` green (13 files, 373 tests; 26 of them new).

Starting point: the library was already in good shape (202 recipes, a limiter on the master, five or four takes for footsteps, an Audio debug panel). The work was an audit plus small, safe fixes. Nothing outside `src/audio` and the audio tests was touched.

## 1. Cue coverage
- Audit: scanned every string literal that looks like `snd-...` or `wpn-...` in all of `src/` (code lines only, not comments), not just the mission registries. Every one resolves to a recipe. The ids built at run time also resolve: the six `snd-step-*` surfaces, `snd-hoof-{dirt,snow,stone,wood}`, the gun-drill stages, the reload stages, the misfire kinds, both thunders.
- Names that appear only in prose (`snd-field-gun`, `snd-fife-drill`, `snd-wind-gale`, `snd-whoop`, `snd-drum-native`, `snd-rain-hut`, `snd-volley-militia`) are historian proposals that missions do not play; the unit tests for M15, M17 and M19 already pin that. No gap to fill.
- New test (`audio-polish.test.ts`, "cue coverage"): fails if any id named in code anywhere in `src/` has no recipe, so a future typo is caught.

## 2. Spatial mix
- Already sane: inverse distance with a per-recipe reference distance, air takes the top off past 25 m, gunfire arrives late by the speed of sound (cap 2.5 s), occlusion mutes and dulls, HRTF panning (equal-power on Low), a place-shaped reverb send that grows with distance.
- Test now pins: every recipe has a reference distance between 1 and 150 m (thunder, siege guns and the ear ringing are the named exceptions, up to 1000 m); guns carry farther than footsteps; looping beds are not delayed; gunfire is.
- Change: the reference distances were not changed.

## 3. Ambience
- Beds come from the level layouts (laptop area). Single calls come from `ambience.ts`.
- Added a street layer for the Boston missions (`a3-*`, the same rule `surfaceFor` uses for stone): by day a dog, a hammer and a far bell; by night a near dog and the bell on top of the owl and far dog. Rain still gives only gusts; below deck still gives only timber. `AmbienceSetting.town` is optional, so nothing else changes.
- Test: every season, hour, weather, roof and street combination yields calls that exist; winter and snow are windy and birdless; calls are never closer than 2.5 s, no voice takes more than 70 percent, at least four voices appear over ten minutes.
- Quietness: every ambient recipe except thunder sits at or below -15 dB RMS and -3 dB peak after its gain (the loudest, ship timbers, is -15.5 dB RMS). A test enforces it.
- Place kinds: town (crowd murmur, town fire, harbour wind), field (woods day, wheat, evening), night (night hill, pines, camp night), river (brook, creek, ford, lap water), snow (sleet wind, creek ice) all exist as ambient-bus beds of at least six seconds; a test checks them.

## 4. Footsteps
- Already: six surfaces plus the water step (`snd-wade-step`, fired on `player.wadeStep`), five takes per surface, never the same take twice running, level spread plus left/right rate offset.
- Test: the takes of each surface differ (correlation under 0.85; the low thump is shared, so the bar is not lower); snow is brighter than mud and stone brighter than wood; all repeating sounds have several takes and a level/pitch spread.
- Change: `snd-dog-bark` had one take (now three), as it now repeats in town.
- Note, not changed: the step stride (0.55 + 0.17 v m) is a little longer than the camera bob stride (0.75 walk, 1.1 run), so at a run the foot lands 3.5 times a second against 4 bob cycles. The two counters cannot be phase-locked from here; it reads fine, but if the laptop wants them to agree, set the stride in `footsteps.ts` to `0.46 + 0.146 v`.

## 5. Weapon sounds
- Already distinct: report, near, far, lock click (the miss), pan flash, two misfires, half-cock (hammer), tear, pour, snap, ramming, scrape, ready, impacts, butt, bayonet.
- Test: 18 weapon sounds are pairwise distinct by envelope, brightness or length; the player's report is the loudest by peak; far is duller and quieter than near; reloads are all at gain 0.85 or lower; the two misfires differ in brightness; reports and volleys travel at the speed of sound.
- Change: volleys and far or unseen shots (the whole `gunfire` mix group: 12 ids) now have two takes (a battle repeats the same volley many times; Low keeps two anyway). Cost: at most one more cached buffer per id the first time it is used.
- Note: `wpn-scrape` is used for both drawing and returning the rammer, and `wpn-flint` for checking and changing the flint, by design in `STAGE_SOUNDS`.

## 6. Clipping and headroom
- Every recipe is finished through a soft clip (`finish`) so renders peak at about 0.946. The old tests allowed up to +0.5 dB after gain. Findings: three recipes had gain 1.0 (`wpn-musket-report`, `snd-gun-fire`, `snd-volley-heavy`) and with the random level spread of a play (up to 2 times the jitter) could reach 1.06.
- Fix: `getRecipe` caps the gain at `1 / (RENDER_PEAK * (1 + 2 * jitter))`, so a single play at its widest spread cannot pass full scale. The cap moves the three recipes down by 0.02 to 0.2 dB (inaudible).
- Tests: (a) no recipe, at the widest spread, reaches 1.0; (b) three takes of every recipe rendered offline have no sample at or over 1.0 after gain; (c) a model of the master limiter (the Web Audio compressor curve, its make-up gain, and `LIMITER_TRIM`) shows 1, 4, 12 and the full 24-voice cap of the loudest sound at once come out under 1.0 and that quiet material passes unchanged; (d) the limiter settings are a real ceiling (threshold -6 dB or lower, ratio 8 or more, attack 5 ms or less).
- Not done: the model is the static curve, not an OfflineAudioContext (node has none; the repo's fake context is used elsewhere). A real-browser check with the laptop would add the attack and release behaviour.

## 7. Debug panel and how to hear each cue
The Audio panel is built in `src/audio/mission-audio.ts` (inside my lane). Its Listen part moved to the new `src/audio/listen.ts` and grew from 22 buttons to about 80 in five folders, plus a browser for the whole library. Open the debug panel in a mission (debug flag as for the other panels), folder "Audio", "Listen".

| Folder | What is there |
|---|---|
| Weapons | musket yours / 20 m / 200 m; lock click (miss); pan flash; both misfires; half cock (the hammer); tear, prime, shut pan, charge; ramming; rammer drawn; ready; hit body and ground; butt swing and blow; bayonet; field gun at 40 and 400 m; volley at 40 m and 400 m (the distant volley); shot far off; canister; ear ringing |
| Feet and body | steps on dirt, grass, snow, wood, mud, stone; the water (wade) step; jump; landing; mantle; gear rattle; a man falls |
| Horse and boat | hooves on dirt, snow, stone, wood; neigh, snort, saddle; oars and muffled oars; boat bump |
| Places and weather | bird, crow, owl, crickets, far dog (night), street dog, hammer and far bell (town); wind gust; thunder near and far; beds: woods day, night hill, camp fire, brook, harbour wind, sleet wind (snow), crowd murmur (town) |
| Interface | menu tick, choice shown, choice made, objective |
| Browse all sounds | "sound number" slider (0 to 201, ordered by bus then name), "selected" (id, bus, gain, length, reference distance), "metres ahead" slider (0 to 600), play selected, next then play, previous then play |

Distances: a button with a metre value plays positionally that far ahead of the listener (so the 400 m volley is heard with travel time, air filtering and reverb). The Audio panel also has bus levels and mutes, the last ten sounds with their source and result, music cues, and "world sounds so far" (counts of footsteps and other quiet world sounds).

No change was needed outside `src/audio`, so nothing was requested for the panel itself.

## Files changed
- `src/audio/sounds.ts` (headroom cap, exported `RENDER_PEAK`), `src/audio/mix.ts` (two takes for gunfire, three for the dog), `src/audio/ambience.ts` and `src/audio/world-audio.ts` (street layer), `src/audio/listen.ts` (new), `src/audio/mission-audio.ts` (uses it).
- `tests/unit/audio-polish.test.ts` (new, 26 tests, about 17 s).
- Docs: this report, `docs/jetson/workers/level-ui-qa-engineer.md`, one row in `docs/requests/to-laptop.md`.

## Open issues
1. Four layouts have no looping bed (request sent): M10 `midnight-ride-s2`, M11 `lexington-m2`, M13 `breeds-hill-m6`, M20 `camden-m20`; `frontier-m1` (M16) too, if it is the Oriskany layout. Suggested ids are in the request. Until then they sound like the sky calls only.
2. Everything here is judged by numbers; nobody has listened. The user should play the Listen folders once (Places and weather, then Weapons) and say if the street layer is too busy or the volleys too thin. The knobs are the voice weights in `ambience.ts` and the gains in `sounds.ts`.
3. The limiter test is a model of the static curve. A headed or off-screen real-browser listen of a heavy volley scene (M17 or M19) would confirm the attack behaviour.
4. Music-bus recipes (`snd-fife-*`) were left alone; they are loud (RMS -8 dB) but ride the music bus, whose level the user sets.

## User decisions needed
None. If the user wants the foot cadence matched to the camera bob, say so and it is a one-line stride change (see section 4).
