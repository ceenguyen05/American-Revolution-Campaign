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
