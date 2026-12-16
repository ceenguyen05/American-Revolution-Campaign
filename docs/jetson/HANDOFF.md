# Jetson handoff (2026-12-16)

State: J-1, J-3, J-4, J-5 done; J-6 skipped (no files sent). J-2 partly done. Nothing is running. Gate: tsc clean, tests pass (mission and audio suites), build green; lint red only on the tracked `zz-viewer.ts` (request in `docs/requests/to-laptop.md`).

Next steps:
1. Read `docs/requests/to-jetson.md` first.
2. J-2: regression play of M10 to M12 and the BT-19/21/22 read; M13 to M24 have only been loaded, not played. Append findings to `docs/qa/jetson-playtest.md`, `JBT-nn` rows in `docs/jetson/TASKS.md`.
3. Once the laptop answers the audio request (four layouts without a bed), re-run `npx vitest run tests/unit/level-beds.test.ts`.
4. Someone should listen to the audio by ear (Listen panel), especially a heavy volley in M17 or M19.

Run setup: `source /mnt/nvme/tools/arc-env.sh`. For GPU Chrome use `--use-gl=angle --use-angle=gl-egl` (in `tests/e2e/jetson/playwright.jetson.config.ts`). The all-missions scratch build needs recreating (`/mnt/nvme/tmp/dist-all` was removed). The laptop sync scripts need `JETSON_HOST=10.0.5.54` and `JETSON_DIR=/mnt/nvme/American-Revolution-Campaign`.
