# Jetson handoff (2026-12-17)

State: J-1 to J-5 done, J-6 skipped. Mission-feel pass (the laptop's 12-16 note) is partly done: pacing report `docs/qa/jetson-pacing.md`, ten data fixes in `src/missions/data` (listed in `docs/jetson/STATUS.md`). Gate green (tsc, eslint, 3435 tests). Everything is uncommitted; the user commits. I did not read the 2026-12-17 laptop note (not pulled yet).

Next steps:
1. After the user pulls, read `docs/requests/to-jetson.md` (including the 12-17 note) first.
2. Re-run the bot on M13, M15, M23 (data fixes not yet re-checked) and look at M12 (stalls at Meriam's Corner `o-brook`) and M16 (stalls at the `m-look-3` press; may be a bot problem). Then M17, M18 (stalls not diagnosed).
3. Write a short list of optional beats for the short missions (M6, M21, M2, M1) for the user to approve; add nothing unasked.
4. Re-run `docs/qa/jetson-pacing.md` rows that changed.

Run setup: `source /mnt/nvme/tools/arc-env.sh`. Scratch build: `npx vite build -c /mnt/nvme/tmp/qa/vite.all.config.mjs --outDir /mnt/nvme/tmp/dist-all --emptyOutDir`, then `vite preview -c /mnt/nvme/tmp/qa/vite.all.config.mjs --outDir /mnt/nvme/tmp/dist-all --port 4281`. Bot: `PACE=1 PACE_ONLY=<id> npx playwright test -c tests/e2e/jetson/playwright.jetson.config.ts pace-bot`. Delete `/mnt/nvme/tmp/dist-all` and stop the preview server when done. Jetson address is now 10.0.7.131.
