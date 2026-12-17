# TASKS: Jetson (ids J-nn, bugs JBT-nn)

| Id | Task | State |
|---|---|---|
| J-0 | Setup, gate, local tooling | done (lint red on `zz-viewer.ts`, laptop request sent) |
| J-1 | Load and crash sweep of all 24 missions (`docs/jetson/reports/load-sweep.md`) | done 2026-12-16: 24/24 clean, GL-on-GPU rerun |
| J-2 | M10 to M12 playthrough, BT-19/21/22 (`docs/qa/jetson-playtest.md`) | partly done: M10 to M12 load clean (J-1) and were played end to end on 2026-12-14; BT-19/21/22 re-read still open |
| J-3 | Thermal and memory soak (`docs/jetson/reports/soak.md`) | done 2026-12-16 |
| J-4 | Sound design polish (`docs/jetson/reports/j4-audio.md`) | done 2026-12-16, needs a listen by ear |
| J-5 | M13-M24 data polish (`docs/jetson/reports/j5-mission-data.md`) | done 2026-12-16, 4 user decisions listed in the report |
| J-6 | Optional KTX2 and upscaling trials | skipped until the laptop sends files |

## Bugs
- JBT-01 `npm run lint` fails: tracked scratch file `zz-viewer.ts` (laptop owns; request logged 2026-12-15).

## 2026-12-16 laptop note (jetson-transfer/from-laptop-2026-12-16.md)
- [~] JF-1 Finish the pacing bot, then run it over all 24 missions from the all-missions scratch build.
- [ ] JF-2 Per mission, ranked by how much a player would notice: dead stretches over 60 s, markers pointing wrong or inside colliders, timers too tight or irrelevant, NPCs stuck or idle, choices opening at a bad moment.
- [ ] JF-3 Data fixes in `src/missions/data` (not `index.ts`) with tests green; engine or layout problems go to `docs/requests/to-laptop.md`.
- [ ] JF-4 Keep scratch builds small; delete mine when done.
- Decisions: all 24 missions go into `index.ts` on the laptop; no deploy until the user says done; M21/M22 Native notes unchanged; caption split stays 210.

## Caption reads (laptop request b, 2026-12-16)
- [x] JBT-02 BT-03 M11 Pitcairn over the walk lines: reads fine at normal speed (see docs/qa/jetson-playtest.md).
- [x] JBT-03 BT-04 M10 `d-stuck` against `d-wheel`: tight, fine; confirm with the pacing bot run on M10.
- [x] JBT-04 BT-06 four long captions: dense (about 16 chars a second), not muddy.
