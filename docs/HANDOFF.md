# HANDOFF: laptop (overwritten 2026-12-16)

This file belongs to the **laptop**. The Jetson has its own: `docs/jetson/HANDOFF.md`. Rules: `docs/WORKFLOW.md`.

## State
- COMMIT POINT announced 2026-12-16 (see the end of `docs/STATUS.md`). Gate green: typecheck, lint, 3411/3411 unit tests, build, `80_pack --verify` 14/14. Full e2e not run.
- M10 to M12 are playable. M1 to M9 and M13 to M24 are written and tested but not released (`docs/RELEASE-M1-M9.md`).
- `docs/qa` images are now gitignored (user decision 2026-12-16). Send any the Jetson needs through `jetson-transfer` and `tools/sync/jetson-send.ps1`.
- Jetson: `seattle@10.0.5.54`, repo `/mnt/nvme/American-Revolution-Campaign`, about 1.1 GB free. It has 44 uncommitted files (audio, mission docs and data, tests, reports) with no overlap with the laptop's.

## Next, in order
1. User: commit and push on the laptop, then commit, `git pull --rebase` and push on the Jetson, then pull on the laptop.
2. Lead: run the gate on the merged tree (Jetson `src/audio` and `src/missions/data` work is unreviewed on the laptop).
3. Lead: semver-minor `npm update` (TypeScript stays on 6), gate again, commit point.
4. Engine: Medium/High loads take about 60 s with "shader compile gave up after 12000 ms" warnings. Find the cause.
5. Engine then art: High-only geometry path for hero detail; child body for `civilian-boy`.
6. Read the Jetson's `docs/requests/to-laptop.md` and J-2 to J-5 results.
7. After that, further improvement rounds. No deploy until the user says the game is done.

## Held for the user
- Release of M1 to M9 and M13 to M24, Q-SLICE, the Native-content read of M1, M4, M5 and M6.
- Confirm the credited player name in `CREDITS.md` can be public before the first deploy.

## Standing rules
- No git writes, no deploys. Workers are Sonnet 5.5 high, at most 3 on the laptop.
- The perf guard is opt-in (`npm run perf:guard -- <dist>`), never in `npm test`.
