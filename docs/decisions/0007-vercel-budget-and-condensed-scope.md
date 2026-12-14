# ADR 0007: Stay inside Vercel's free limits by condensing the campaign

**Date:** 2026-12-02 · **Status:** accepted (user decision, R-13 pre-checkpoint round) · **Amends:** BRIEF LOCKED "Scope" and "Hosting" rows, BRIEF §5 mission length, ADR 0002 map size, ADR 0005 §8 pack budgets, ADR 0006 ruling 10

## Context
T-02 found that the Vercel Blob Hobby allowance (1 GB stored, 10 GB transfer a month, locked for 30 days if exceeded) cannot hold ~45 missions of realistic 3D content. The user was offered a second free host (Cloudflare) and chose instead:

> "I need to stay within Vercel limits, so cut down on the time on missions etc. Condense and compress to the main story events and stay within Vercel limits."

So the campaign shrinks to fit the host, not the other way round. No Cloudflare, no R2.

## Decision

### Scope (replaces "~45 missions, 6–10 hours, 8–25 min each")
| | Before | Now |
|---|---|---|
| Missions | ~45 | **about 24**, split 3 / 3 / 3 / 5 / 5 / 5 across Acts I–VI (ADR 0008), main story turning points only. The final count is set at the R-13 mission-list checkpoint |
| Mission length | 8–25 min | **8–15 min** (the validator enforces this) |
| Total play | 6–10 h | **about 4–5 h** |
| Map size | 1–2 km² | **0.5–1 km²** core (the validator warns outside 0.25–1.5 km²) |
| Locations | ~25 sets | **about 10 shared location sets**, each reused by 2–3 missions (Boston, the Lexington–Concord road, New York, Philadelphia, Valley Forge, Saratoga, the Carolinas, Yorktown, the frontier forts, the Atlantic crossing) |

Every mission still keeps the BRIEF §5 structure: 2+ choice points with 3–4 options, pass/fail/what-if outcomes, an S–D grade and History Notes. Fewer missions, not thinner missions.

### Hosting (Vercel only)
1. **Static deploy first.** Everything that fits ships inside the Vercel deployment, which draws on the Hobby plan's 100 GB a month Fast Data Transfer: the app, Rapier, the shared `common` pack and as many location and mission packs as fit under the deploy limit.
2. **Vercel Blob for overflow only**, at most 700 MB stored (30% headroom under 1 GB). Packs are content-hashed and cached client-side (Cache API plus `storage.persist()`), so a returning player downloads each pack once.
3. **One configurable pack base URL**, so a pack can move between static and Blob without code changes.

### Compression and asset budgets (replaces ADR 0005 §8 and art-pipeline §6.5 targets)
- **Texture tiers are 512 / 1K / 2K. The 4K tier is dropped.** Ultra uses 2K textures plus tiling detail normal maps.
- meshopt geometry plus KTX2 (ETC1S by default; UASTC only for normal maps and hero faces). Aggressive LODs, texture atlases, shared trim sheets, and procedural detail in TSL wherever it replaces a texture.
- **Per-pack budgets (Low / High):** common ≤ 30 / 80 MB; location set ≤ 10 / 30 MB; mission-unique ≤ 5 / 15 MB. *(ADR 0010: these are ceilings; the campaign totals below bind. Planning averages: set 7 / 20 MB, mission 2 / 5 MB.)*
- **Campaign totals:** ≤ 600 MB stored across all tiers and hosts; one full playthrough downloads ≤ 150 MB on Low and ≤ 400 MB on High. First interactive load stays under 25 MB. *(Amended by ADR 0028, 2026-12-11: the first mission, M10, now downloads about 36 MB raw, about 32.6 MB compressed, by the user's decision.)*
- `80_pack.mjs` writes a size report and **fails the job when any budget is exceeded**. The QA gate checks the running totals at the end of each act.

### Audio
Web Audio procedural music and SFX where possible. Recorded audio is Opus at 48–64 kbps, with short loops.

## Consequences
- R-12 drafts a ~24-mission outline built on the main story turning points, using the timeline's corrections and candidate list. The user approves it at R-13.
- The vertical slice (The Midnight Ride + Lexington & Concord) is unchanged and shares one location set.
- If the totals still approach a limit, the fix is fewer or smaller packs, never a second host. The architect warns the user early, as BRIEF §9 asks.
- **Verify task V-01 (level-ui-qa-engineer):** read the current Vercel docs for Git-integration deploys. Check the build output size limit, the file-count limit, what happens to a Hobby project that goes over its Fast Data Transfer, and whether binary assets in `public/` need Git LFS (including GitHub LFS bandwidth used by each Vercel build). Record the results in `docs/DEPLOY.md`. If the static share has to shrink, more packs move to Blob within the 700 MB cap.
