# ADR 0010: Deploy layout and budget accounting (architect rulings after V-01)

**Status:** accepted · **Date:** 2026-12-03 · **Decider:** Lead Architect (within ADR 0007; no new user decision)

## Context
V-01 (`docs/DEPLOY.md`) checked Vercel Hobby, Vercel Blob and GitHub limits on 2026-12-03. Findings that matter:
- Hobby overage pauses the project for up to 30 days; it is never billed. Blob overage locks Blob for 30 days.
- Fast Data Transfer is 100 GB/month, but Blob Data Transfer is only 10 GB/month and Blob advanced operations 2,000/month.
- GitHub blocks files over 100 MiB and warns at 50 MiB. Git LFS free bandwidth is 10 GiB/month, and each Vercel build would pull LFS objects again.
- Read side by side, ADR 0007's per-pack High caps (80 + 10 × 30 + 24 × 15 = 740 MB) exceed its 600 MB campaign total.

## Decision
1. **Totals bind; per-pack caps are ceilings.** The binding numbers are ADR 0007's campaign totals: ≤ 600 MB stored across all tiers, ≤ 150 MB downloaded per Low playthrough, ≤ 400 MB per High playthrough. A single pack may reach its ceiling only if others stay under. Planning averages that fit the totals:

   | Pack | Low / High ceiling | Planning average, Low / High |
   |---|---|---|
   | Common | 42 / 80 MB (Low raised from 30 on 2026-12-10, lead decision, for the later cast and the women's body; totals still bind) | 30 / 80 MB |
   | Location set (×10) | 10 / 30 MB | 7 / 20 MB |
   | Mission-unique (×24) | 5 / 15 MB | 2 / 5 MB |

   `80_pack.mjs` fails on any pack over its ceiling and on any campaign total over its limit.
2. **Where assets live.** Git holds app code and Low-tier packs (about 250 MB at the ceilings, no file over 50 MiB). Vercel Blob holds High-tier texture tiers only. **No Git LFS.** Raw art stays gitignored. Recommendation for the user: commit pack binaries at act ends only, since binary history never shrinks.
3. **Loader fallback (new task E-13).** The runtime pack loader treats Blob as optional. If a Blob fetch fails (lockout, CORS, network), it falls back to the static Low tier and keeps playing. No pack is planned on Blob until the CORS `curl` check in DEPLOY.md passes on the first deploy.
4. **Headers.** `vercel.json` is as V-01 wrote it: immutable cache for `/assets/` and `/packs/<packId>/<hash>/`, no-cache for `/`, `/index.html` and `/sw.js`, content types for `.wasm`, `.ktx2` and `.glb`. No COOP or COEP: Rapier simd-compat has no `SharedArrayBuffer`, and COEP would block Blob loads. **U-SW must emit the service worker as `/sw.js`.**
5. **Pack cache ownership (amends ADR 0006 ruling 2, after U-SW).** The service worker is the single owner of stored pack files, in `arc-sw-packs-v1`. The engine pack loader (E-13) never calls `cache.put`; it fetches through the service worker and keeps only in-memory state. Without an active service worker (dev, `?test=1`) packs are simply not stored offline. E-13 also prunes `arc-sw-packs-*` entries whose hash is not in the current pack manifest, and the Settings "Clear downloaded missions" action deletes `arc-sw-packs-*`. The UI emits `app.updateAvailable` on `engine.bus` when a new build is waiting. The dev-only `test-scene` chunk is dropped from the precache list once the real title scene exists.
6. **Non-commercial.** Hobby terms allow personal or non-commercial use only. The game stays free, with no ads, donations or paid tier, unless the user decides otherwise.

## Consequences
- Art and level budgets plan to the averages, not the ceilings.
- The first deploy (done by the user) confirms three things DEPLOY.md marks unconfirmed: the static output ceiling, Blob CORS, and whether Vercel honours `vercel.json` content types.
