# HANDOFF (overwritten 2026-12-14, user moving to the NVIDIA GPU machine)

## State
The slice (M10 to M12) is playable and the content for M10 to M24 is shipped data. M1 to M9 stay unreleased (ADR 0014, `docs/RELEASE-M1-M9.md`). The user handles all commits, pushes and deploys.

Repo prep is finished and reported green by its workers (lean gate: tsc, eslint, touched Vitest; main chunk 29.27 kB, 11.10 kB gzip):
- ART-36 (pipeline tidy, CREDITS), E-18 (nine dead exports removed, pool-to-manifest helper deduped), L-41 (`.gitignore`, `.mcp.json.example`, README rewrite, dead code), MD-25 and MD-26 (gun drill spec, NVIDIA prompt).
- The full gate (full Vitest, `npm run build`, `80_pack --verify`, Playwright, e2e subset) has NOT been run by the Lead after these landings. Run it at the start of the GPU session or before the commit.

## Gun drill: where it stands (the one unfinished build)
Spec: `docs/research/gun-drill-spec.md`.
- **Level L-42: done.** `snd-gun-fire` (procedural, 1.8 s) in `src/audio/sounds.ts`; three gun props placed in `src/level/layouts/monmouth-m19.ts` (positions are in its journal entry).
- **Art ART-37: built, final report not received** (killed by the usage limit after writing its journal entry). `pr_gun_6pdr` in pack `set-11-props` with barrel and wheel pivot nodes (`pr_gun_6pdr_LOD<n>_barrel`, `_wheel_negx`, `_wheel_posx`), anchors for muzzle and vent. `80_pack --verify` was reported ok on all 14 packs. Read the end of `docs/workers/art-director.md`. The Level layout still uses the old placeholder prop id; switch it to `pr_gun_6pdr`.
- **Engine E-19: partly built, killed mid-task.** Untracked `src/gameplay/gun/` and changes to `src/gameplay/weapons/smoke.ts` and `smoke-look.ts` (cannon smoke kind in progress). No journal entry yet. The state machine, crew, recoil wiring, debug panel and test may be incomplete.
- **Resume:** SendMessage the Engine worker to finish E-19 (check `git status`, run `tsc --noEmit` first, fix anything half edited). Then wire Art's node names for recoil, switch the M19 layout to `pr_gun_6pdr`, and add the M15 Trenton guns if the spec calls for them. Keep the main chunk at 29.27 kB (lazy chunk) and the Low preset cheap.
- If the usage limit is still active, workers fail with HTTP 429; their work is saved, resume with SendMessage after the reset.

## Next steps, in order
1. The user pastes `docs/NVIDIA-SESSION-PROMPT.md` on the GPU machine (single source for that session; `docs/NEW-SESSION-PROMPT.md` is only a pointer).
2. Finish the gun drill (above), then the full gate.
3. Re-pin any `app-mission-packs` test that still expects the old deferred-`cast` order (Engine reported 15 of 15 passing in that file, so it may already be fixed).
4. Refresh the Phase header in `docs/STATUS.md` and the statuses in `docs/TASKS.md`; announce a COMMIT POINT and log it.

## For the user before pushing publicly (git writes are theirs)
- Untrack now-ignored files: `git rm --cached .mcp.json` and `git rm --cached -r test-results-qa4281`.
- About 777 old pack files show as deleted and the new hash folders are untracked; commit them together.
- No LICENSE file exists (README says all rights reserved). Choose one if wanted.
- Decide whether to publish `.claude/`, `CLAUDE.md`, `AGENTS.md`, the session-prompt docs and `docs/workers/*` (they mention AI and tooling).
- The player credit name in `CREDITS.md` and the "Playing as ..." screen is intentional; confirm it can be public.

## Open items
- Native-content read for M1, M4, M5 and M6 is held for the user.
- Known remainders: stone-house snow roof at LOD1 reads grey; highland feet and one bonnet colourway; petticoat hem; M8 hall length (BT-L35-02); pacing flags BT-19, BT-21, BT-22 need a playtest read; M7 `m-coach` marker sits 2 m inside a collider.
- Optional: building instancing; moving the woman pools back to `cast` to cut first download further (ADR 0028).

## Process
- LEAN mode: per landing run tsc, eslint on changed files and Vitest on touched tests. The full gate runs at a commit point.
- Run Vitest from PowerShell, or `node node_modules/vitest/vitest.mjs run <file>` if `npx` fails.
- Announce saves as `COMMIT POINT: <what>. Build: green/red. Suggested message: "..."`, log in `docs/STATUS.md`. Write `BUILD BROKEN: <reason>` if the build breaks.
- First deploy is the user's job.
