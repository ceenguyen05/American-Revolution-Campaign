# J-5: mission scripts and data polish, M13 to M24 (2026-12-16)

Data-only, historian worker on the Jetson. No git writes, no browser, no Blender. `index.ts` and `unreleased.ts` untouched.

## Method
A scratch Vitest probe (in the session scratchpad, outside the repo) loaded M13 to M24 from `unreleased.ts` and listed long captions, flag sets and reads (`collectScript`), History Notes word counts, fail conditions and visible-text prose hits. Original files were copied aside before editing.

## 1. Captions (BT-06)
- Shipped caption band: `.arc-caps` is `min(62em, 90vw)` wide. At 1280 x 720 that is about 125 characters a line, so a 150 to 217 character line is two lines, not three. No caption in M13 to M24 is over 217 characters. Counts over 110 characters: M13 16, M14 10, M15 18, M16 22, M17 28, M18 26, M19 23, M20 38, M21 31, M22 42, M23 52, M24 48 (all single sentences or attributed quotations that `splitCaptions` could not break safely).
- Tried lowering the `splitCaptions` limit from 210 to 170 for M16 to M24. It splits 10 more lines but 29 unit tests fail, because `tests/unit/mission-data-m*.test.ts` pin the dialogue line counts (for example M24 93 lines, M23 `d-cards` 10 lines, M24 24 attested lines). Reverted. A laptop task could take the change together with the test numbers (the new counts are M16 81, M17 99, M18 98, M19 77, M20 82, M21 84, M22 105, M23 110, M24 100 lines).
- Tightened without losing a fact (no line count changed): M18 `d-intro[2]` ("twelve men to a hut"), M20 `d-rally[1]`, M22 `d-camp[1]` (the sergeant's order) and `d-alarm[0]`, M23 `d-intro[0]` and `d-after[3]`.
- Not touched on purpose: Native lines and attributed quotations (list in `j5-native-flags.md`, section 3).

## 2. Flags (BT-07)
63 flags were set and never read by any condition, objective, fail condition, layout (`goFlag` or `removeFlag` in `src/level/layouts`) or unit test. The runtime keeps the chosen option of every node, so each of these only repeated a choice record. Removed from the data (and the empty M16 trigger `tr-rounds` that existed only to set `low-rounds`):

| Mission | Removed |
|---|---|
| M13 | `charlestown-burning`, `fired-early`, `a2-live`, `clash`, `n1-done`, `n2-done`, `n3-done`, `threw-musket` |
| M14 | `order-kept`, `broke-plan`, `quiet-kept`, `order-broken`, `lantern-out`, `lantern-shaded` |
| M15 | `march-done`, `fall-done`, `h-orchard`, `back-main`, `waited`, `street-live`, `left-line`, `keepsake`, `ran` |
| M16 | `low-rounds` (and trigger `tr-rounds`), `herkimer-carried`, `said-wait`, `said-march`, `asked-scouts`, `in-the-open` |
| M17 | `edge-held`, `in-open`, `held-back`, `bru-tents`, `bru-wall`, `bru-slip`, `bru-grounded`, `bru-stayed`, `bru-fled` |
| M18 | `in-back` |
| M19 | `first-crew`, `first-wounded`, `sheltered`, `hoarded`, `stepped-back`, `left-guns`, `kept-water`, `helped-vent`, `rested` |
| M20 | `with-first`, `with-mess` |
| M21 | `hid`, `pressed`, `waited`, `resisted` |
| M22 | `fell-right`, `flank-alone` |
| M23 | `pressed` |
| M24 | `present`, `witness-back`, `n1-done`, `helped`, `record-given`, `n3-done` |

Kept: flags that no condition reads but a unit test asserts as a branch record (for example the `n1-done`, `n2-done` ... markers of M15 to M23, M16 `circle-live`, M17 `mate-helped`, M21 `climbed`, M22 `fired-early`). They are harmless; retiring them needs the laptop to change the tests. M15 `n1-done` is also read by `src/level/layouts/delaware.ts` (`goFlag`). No read-but-never-set flag exists in M13 to M24. No outcome, grade or timer changed.
Each mission doc's flags paragraph got a note listing what was removed; the tables above it still describe the original design.

## 3. Fail timers (BT-22)
Re-checked against the zone positions and the engine speeds (run 4.4, walk 2.0, assisted or carried walk about 1.5 m/s):
- M14 `t-last` 75 s: the fog segment spawns at (362, 14), `z-last-boat` is 22 m away (about 11 s walking); `d-fog-stairs` runs 21.5 s and must finish first. About 33 s needed. Fair.
- M20 `t-cut` 300 s: `z-second-brigade` to `z-rally` is 290 m (66 s running, 193 s all at the assisted pace). The pair forms at the neck, 117 m from the rally, so the real walk is about 167 s. Fair.
- M22 `t-dragoons` 180 s: `z-line` to `z-hollow` is 208 m (54 s running, 104 s walking, 139 s all at 1.5 m/s). Fair.
- M23 `t-ten` 200 s: the longest start is `z-start`, 248 m from `z-work` (56 s running, 124 s walking); normally it starts at the abatis, 45 m away. Fair.
No timer value changed. Stale numbers corrected in `docs/research/playthrough-checklists.md` (it still listed 170, 120 and 140 s) and in the M20, M22 and M23 docs.

## 4. History Notes
The card budget (whatHappened plus dramatized at most 200 words) holds in all twelve: M13 200, M14 187, M15 199, M16 196, M17 194, M18 179, M19 200, M20 197, M21 192, M22 197, M23 185, M24 190. Every mission has 11 to 31 sources, all with a title and an https URL. The separate `limits` list is long by design (M21 totals 2,326 words across 23 entries). Entries over 200 words: M23 `limits[7]` trimmed from 209 to 196 (kept the pinned phrase "could not be opened"); M21 `limits[17]` (260) and M22 `limits[11]` (298) are Native notes, test-pinned, left for a user decision (`j5-native-flags.md`, section 1).

## 5. Prose scan
All visible strings of M13 to M24: zero em dashes, zero emoji, no AI or tool names, no filler words except inside quotations ("very trifling indeed", "finish the journey of life"). Native wording checks are in `j5-native-flags.md`.

## Tests run (Ubuntu arm64, Node 22)
- `npx tsc --noEmit`: no errors in `src/` or `tests/unit`; the only errors are the existing ones in `tests/e2e/jetson/load-sweep.spec.ts` (not mine).
- `npx eslint` on the 12 changed data files: clean.
- `npx prettier --write` on the changed data files (whitespace only, collapsed arrays after the flag removals).
- `npx vitest run` on `mission-data-m13` to `m24`, `mission-no-tool-names`, `mission-schema`, `split-captions`, `app-next-mission`: 16 files, 494 tests, all pass. (First run of M13 to M24 alone: 12 files, 467 tests pass.)

## Files changed
`src/missions/data/m13-breeds-hill.ts` to `m24-evacuation-day.ts` (12 files); `docs/missions/m13` to `m24` (12 docs, flags notes; m20, m22, m23 timer prose); `docs/research/playthrough-checklists.md`; `docs/jetson/reports/j5-mission-data.md`, `j5-native-flags.md`; `docs/jetson/workers/historian-mission-designer.md`.

## Needs a user decision
1. Lower the caption split limit to 170 for M16 to M24 (cosmetic, needs the laptop to update about 29 test numbers), or keep 210 (two lines at most).
2. The two over-200-word Native limits entries (M21, M22).
3. Whether to retire the test-pinned branch-record flags (laptop, with the tests).
