# ADR 0028: The first mission downloads about 33 MB, over the 25 MB first-load target

- Status: accepted (user decision, 2026-12-11)
- Date: 2026-12-11
- Amends: ADR 0007 ("First interactive load stays under 25 MB"), and the first-load figures in `docs/DEPLOY.md` and BRIEF §7

## Context

ADR 0007 set a first interactive load under 25 MB so that a viral spike on Vercel Hobby costs as few players as possible (the Fast Data Transfer allowance is 100 GB a month, and an overrun pauses the project for up to 30 days; it is never billed). Until now the first mission (M10) opened with the starter `common` pack and its two location sets, about 19.8 MB of packs plus the app shell, and the larger `cast` pack (the shared people) was fetched in the background after the mission had started. The cost of that was that M10's first frames showed placeholder figures until `cast` arrived.

The user was shown the trade and chose to dress M10 from the first frame.

## Decision

1. **M10 is dressed from the first frame.** The people it needs are loaded with the mission, before play, instead of in the background. The first mission therefore downloads **about 33 MB** on a cold first visit. This is the figure the user accepted; it is above the 25 MB target of ADR 0007 by about 8 MB.
2. **How it was measured (engine, after the cast split).** The first estimate, before any split, was 46.6 MB, because it pulled the whole `cast` pack (24.44 MB). Art then split the shared people into `cast-m10` (11.08 MB on Low, 16.38 MB on High) and a smaller `cast` (13.47 MB on Low). Measured on the wire for M10 stage 1 on Low: **35.89 MB raw, about 32.6 MB with Vercel's compression of the Rapier WebAssembly file**, made of: app shell 4.49 MB, `common` 11.92, `set-05-lexington` 5.22, `set-04-boston` 1.89, `set-11-props` 1.88 and `cast-m10` 10.46. The full `cast` (10.59 MB) and six other location sets (14.2 MB) arrive after the reveal, in the background. So the split resolved the 46.6 MB problem, and the final first load is **about 36 MB raw, 32.6 MB compressed**, which is the user's "about 33 MB" measured honestly in compressed terms.
3. **Nothing else in ADR 0007 changes.** The campaign total stays at 600 MB stored, a full Low playthrough stays under 150 MB (the last measured figure was 60.31 MB of packs) and a High playthrough under 400 MB. No second host is added. The 25 MB figure remains the target for any later change that is not this one; the first-load budget is now "about 33 MB for the first mission, M10".
4. **What it costs on the free plan.** At 32.6 MB compressed a cold load, 100 GB a month allows about 3,000 first loads; at the 36 MB raw figure about 2,800; down from about 4,000 at 25 MB. The compressed figure is what Vercel bills, so the working estimate is about 3,000, with 2,800 as the low end. Return visits cost nothing because the packs and the app shell are cached on the device. The risk named in DEPLOY.md (a viral spike pausing the project) is a little larger and is accepted.
5. **If the budget has to come back down**, the options are, in order: move the woman pools (about 4.9 MB) from `cast-m10` back to `cast`, so they arrive after the reveal (M10's night ride then has no women in its first frames, which the first mission does not need at once); lower the texture tier of the first load; or turn the background fetch back on. These change the look or the loading order, not the missions, and need a decision before they are done.

## Where this is recorded

- `docs/decisions/README.md` (the index row for this ADR, and the note on ADR 0007).
- `docs/decisions/0007-vercel-budget-and-condensed-scope.md` (a line under the campaign totals pointing here).
- `docs/BRIEF.md` (the Hosting row of the Locked Decisions table, and the first-load line in section 7).
- `docs/DEPLOY.md` (the first-load figures and the cold-load counts).
