# Deploying American Revolution: Campaign

Owner: level-ui-qa-engineer. Task V-01. Limits read from Vercel's and GitHub's own docs on **2026-12-03**. The user runs every deploy and every `vercel` or `git` write command; agents never do. Commands in this file are for the user only.

Hosting rule (ADR 0007): **Vercel only**. Static deploy first, Vercel Blob for overflow (at most 700 MB stored). When a limit gets close, cut or compress content. Never add another host.

Confidence tags: **confirmed** = stated on the cited page; **inferred** = my reading of the docs; **unconfirmed** = not found in the docs, verify before relying on it.

## 1. Vercel Hobby limits that matter

| Limit | Hobby value | Source (page last updated) | Confidence |
|---|---|---|---|
| Fast Data Transfer (bandwidth) | first 100 GB per month | <https://vercel.com/docs/plans/hobby> (2026-11-12) | confirmed |
| CDN Requests (formerly "Edge Requests") | first 1,000,000 per month, shared across the team's Vercel services | <https://vercel.com/docs/plans/hobby> (2026-11-12) | confirmed |
| Fast Origin Transfer | first 10 GB per month (hit by cache misses, Blob misses and external rewrites) | same | confirmed |
| Overage behaviour | **Paused, never billed.** "Hobby plans will be paused when they exceed the included free tier usage"; "you will have to wait until 30 days have passed before you can use the feature again" | <https://vercel.com/docs/plans> (2026-11-12), <https://vercel.com/docs/plans/hobby> (2026-11-12) | confirmed |
| Build time | 45 minutes per deployment | <https://vercel.com/docs/limits> (2026-09-16) | confirmed |
| Build machine | Basic: 2 vCPU, 8 GB memory, 64 GB disk; builds over memory or disk are cancelled | <https://vercel.com/docs/builds/managing-builds> (2026-09-17), <https://vercel.com/docs/deployments/troubleshoot-a-build> (2026-09-21) | confirmed |
| Build cache | 5 GB, kept one month | <https://vercel.com/docs/limits> (2026-09-16) | confirmed |
| Concurrent builds | 1 | <https://vercel.com/docs/limits> (2026-09-16) | confirmed |
| Deployments per day | 100 (also 100 per hour, 60 per five minutes) | <https://vercel.com/docs/limits> (2026-09-16) | confirmed |
| Routes per deployment | 2,048 (each rewrite, redirect and header rule counts as one; we use 10) | <https://vercel.com/docs/limits> (2026-09-16) | confirmed |
| "Static File uploads" | 100 MB, but the text scopes it to **CLI deploys**: "When using the CLI to deploy, the maximum size of the source files that can be uploaded is limited to 100 MB for Hobby". A Git-integration deploy clones the repo on Vercel and does not upload source | <https://vercel.com/docs/limits> (2026-09-16) | confirmed for CLI, inferred for Git |
| CLI source file count | 15,000 files (`--archive=tgz` raises it) | <https://vercel.com/docs/limits> (2026-09-16) | confirmed (CLI only) |
| Output file count | "no upper limit for output files created during a build"; many thousands (100,000+) slow the build | <https://vercel.com/docs/limits> (2026-09-16) | confirmed |
| **Total output size / max single static file** | **No Hobby number is published.** The limits page, the build-troubleshooting page and a community thread (<https://community.vercel.com/t/what-is-the-build-size-limit-on-vercel/3859>, 2025-01) give none. The 10 MB and 250 MB figures in the docs apply to Function responses and Function bundles, not static files | pages above | **unconfirmed** |
| CDN compression | gzip and brotli only for compressible MIME types (JS, CSS, JSON, `application/wasm`, SVG, text). `.glb` and `.ktx2` are **not** compressed, so ship them already compressed (meshopt, KTX2) | <https://vercel.com/docs/how-vercel-cdn-works/compression> (2026-03-05) | confirmed |
| Static caching | Automatic on the global CDN. "Vercel doesn't allow bypassing the cache for static files by design." Header rules in `vercel.json` set the browser cache | <https://vercel.com/docs/caching/cdn-cache> (2026-09-14) | confirmed |
| Private repos | A Hobby team cannot deploy a private repo owned by a GitHub **organization**. A private repo on the owner's personal account works, and the commit author must be the Hobby team owner | <https://vercel.com/docs/git> (2026-09-18) | confirmed |

### Non-commercial clause
Terms of Service section 4: "You shall only use the Services under a Hobby plan for your personal or non-commercial use." (<https://vercel.com/legal/terms>, last updated 2026-10-19). The terms do not define "commercial". The game is free, with no ads, purchases or accounts, so Hobby fits. **Adding ads, a paid tier, sponsorship or a donation button would likely move it to commercial use** and would need a Pro plan, which BRIEF forbids. Keep it that way.

### What Hobby overage means for us
A bandwidth overrun does not cost money. It **pauses the project for up to 30 days**, which takes the whole game offline. With the ADR 0007 budgets, 100 GB is roughly 4,000 cold first loads (25 MB each) or roughly 680 full Low playthroughs (150 MB each) per month. Return visits cost nothing because packs and the app shell are cached on the device. See section 6 for the tighter Blob limit.

## 2. Vercel Blob on Hobby (overflow packs only)

| Limit | Hobby value | Source (updated) | Confidence |
|---|---|---|---|
| Storage | 1 GB per month (monthly average) | <https://vercel.com/docs/vercel-blob/usage-and-pricing> (2026-09-23) | confirmed |
| Blob Data Transfer | first **10 GB per month** | same | confirmed |
| Simple operations | first 10,000 per month (counted on cache MISS or metadata reads only) | same | confirmed |
| Advanced operations | first **2,000** per month (uploads, copies, lists, store creation, TTL, and **dashboard browsing**). A multipart upload costs 1 start + 1 per part + 1 completion | same | confirmed |
| Operation rate | 1,200 simple per minute, 900 advanced per minute | same | confirmed |
| Cache size | blobs over 512 MB are never cached; ours stay well under | same | confirmed |
| Max file size | 5 TB | same | confirmed |
| Overage | "You **will not pay** for any additional usage. However, you will not be able to access Vercel Blob if limits are exceeded ... wait until 30 days have passed" | same | confirmed |

**Public delivery.** A public store serves `https://<store-id>.public.blob.vercel-storage.com/<pathname>` straight from Vercel's CDN, with an `ETag` and `304` support. The default cache lifetime is 30 days (`--cache-control-max-age 2592000`). Minimum configurable is 60 seconds; the docs give no maximum. We set **one year** on content-hashed packs. (<https://vercel.com/docs/vercel-blob/public-storage>, 2026-08-11; <https://vercel.com/docs/cli/blob>, 2026-08-13.)

**CORS: unconfirmed.** No Vercel doc says whether public blob URLs send `Access-Control-Allow-Origin`. Community reports are mixed. The game fetches packs with `fetch()` (GLTFLoader, KTX2 loader, manifests), so the header is required once packs move to Blob. Test it as soon as the store exists (section 5, step 7). If the header is missing, two options remain, both untested and both worth an ADR note before use:
1. A same-origin proxy rewrite in `vercel.json`, for example `{ "source": "/blob/:path*", "destination": "https://<store-id>.public.blob.vercel-storage.com/:path*" }`. It makes the app fetch same-origin, but then every Blob byte also counts as Fast Data Transfer and Fast Origin Transfer (10 GB cap), so it halves the Blob headroom.
2. Keep that pack in the static deploy instead.

Do **not** send `Cross-Origin-Embedder-Policy`. It would block cross-origin Blob loads that lack a resource policy.

### Uploads (user only; agents never run these)
Install and sign in once, from the repo root in PowerShell:

```powershell
npm i -g vercel          # or: npx vercel@latest <command>
vercel login
vercel link              # creates the local .vercel/ folder, which is gitignored
vercel blob create-store arc-packs --access public --yes
```

Upload one file. Use `--no-multipart` for files under 100 MB, because multipart is the CLI default and spends 3+ of the 2,000 monthly advanced operations per file (the docs recommend multipart only above 100 MB):

```powershell
vercel blob put <local-file> --access public `
  --pathname packs/<packId>/<contentHash>/<file> `
  --cache-control-max-age 31536000 --no-multipart
```

The CLI documents single-file uploads only, so a whole pack folder needs a loop.

**Where the Blob-bound files are.** `assets-src/pipelines/80_pack.mjs` stages the Blob tiers (1k and 2k) in `assets-src/blob-packs` (gitignored). The layout is `<id>/<hash>/<path-with-tier-folder>`, for example `common/c20e6ab5f548/characters/hero_m/tex/1k/hero_m_skin_basecolor.ktx2`. Re-run `node assets-src/pipelines/80_pack.mjs` after any pack change, so the folder holds the current hashes. The 512 tier stays in git under `public/packs` and is the Low fallback. Run the loop from the repo root in PowerShell (the folder name is relative to it):

```powershell
$root = (Resolve-Path assets-src/blob-packs).Path
Get-ChildItem -Recurse -File $root | ForEach-Object {
  $rel = $_.FullName.Substring($root.Length + 1) -replace '\\','/'
  vercel blob put $_.FullName --access public --pathname "packs/$rel" `
    --cache-control-max-age 31536000 --no-multipart
}
```

Packs are content-hashed, so a changed pack is a new path and nothing is overwritten. `vercel blob list --prefix packs/` shows what is stored (a list call is one advanced operation). Avoid browsing the store in the dashboard; each click counts as an operation.

**Tell the app where the store is.** The store's public address looks like `https://<store-id>.public.blob.vercel-storage.com` (no trailing slash needed; the app trims it). The `vercel blob put` output prints a full URL for each file; the part before `/packs/` is the origin. Set it in one of two ways before the production build, no code change needed (ADR 0006 ruling 10):

1. A file `public/packs/packs.config.json` (create it; it is read at build time):

   ```json
   { "blobOrigin": "https://<store-id>.public.blob.vercel-storage.com" }
   ```

2. Or the environment variable `ARC_PACK_BLOB_ORIGIN` (for Vercel: Project Settings, Environment Variables; for a local build: `$env:ARC_PACK_BLOB_ORIGIN = "https://..."` in PowerShell). The variable wins when both are set.

The origin is baked into the app at build time, so rebuild and redeploy after changing it. Until an origin is set, there is no Blob use at all: Medium and High play on the 512 textures, which is a working fallback. Test CORS (section 5, step 7) before relying on it.

## 3. Git deploy constraints and where assets live

| Constraint | Value | Source (updated) | Confidence |
|---|---|---|---|
| GitHub per-file warning | 50 MiB | <https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-large-files-on-github> | confirmed |
| GitHub per-file block | 100 MiB | same | confirmed |
| GitHub repo size | "ideally less than 1 GB, and less than 5 GB is strongly recommended" | same | confirmed |
| Git LFS per-file limit | 2 GB on Free | <https://docs.github.com/en/repositories/working-with-files/managing-large-files/about-git-large-file-storage> | confirmed |
| Git LFS free quota | 10 GiB storage and 10 GiB bandwidth per month **per account**, counted against the repo owner. Over the bandwidth cap with no payment method: "Git LFS support is disabled on your account until the next month". Storage cap: clones get pointer files only | <https://docs.github.com/en/billing/concepts/product-billing/git-lfs> | confirmed |
| Does Vercel pull LFS? | **Yes, if enabled.** Project Settings, **Git**, "Git Large File Storage (LFS)" toggle. "When support is enabled, Vercel will pull the LFS objects that are used in your repository." You must redeploy after turning it on. LFS is free on all Vercel plans | <https://vercel.com/docs/project-configuration/git-settings> (2026-08-25); <https://vercel.com/changelog/git-lfs-support> | confirmed |
| Does a Vercel LFS pull use GitHub LFS bandwidth? | GitHub states that Actions downloads do. It does not mention Vercel | GitHub billing page above | **unconfirmed**, assume yes |

LFS is a trap for this project. Every production build and every preview build would re-download the LFS files, so a 150 MB LFS payload burns the 10 GiB monthly allowance in about 68 builds, and then LFS goes dark for the whole account and builds fail. **Do not use LFS.** Leave the Vercel LFS toggle off, and leave `actions/checkout` at its default (`lfs: false`) in `.github/workflows/ci.yml`.

### Recommendation: what lives where

| Asset | Home | Why |
|---|---|---|
| App code, `index.html`, Vite chunks, Rapier (WebAssembly is 3.3 MB, embedded as base64 in the JS, so about 4.4 MB once imported; the current build does not import it yet) | Git, built into `dist/assets/` | First interactive load must stay under 25 MB (ADR 0007) |
| **Low-tier packs**: `common` (30 MB cap), every location set (10 MB cap each), every mission pack (5 MB cap each) | Git, under `public/packs/<packId>/<contentHash>/` | Total of the Low caps is 30 + 100 + 120 = **250 MB**, every Low file is far under 50 MiB, and static traffic draws on the 100 GB allowance instead of Blob's 10 GB |
| **High-tier packs** (caps: 80 / 30 / 15 MB) | Vercel Blob, within the 700 MB cap, loaded only for players on High or Ultra | Keeps the git repo and history small; the player base on High is the smaller share, which protects the 10 GB Blob transfer cap |
| Raw art (`assets-src/**`, `.blend`, `.fbx`, `.wav`, 4K and EXR) | Never committed; already in `.gitignore` | Raw art never ships (BRIEF section 9) |

Rules that follow:
1. **No file over 50 MiB in git, no LFS.** The High `common` cap of 80 MB is above GitHub's warning level, which is one more reason High lives on Blob. If any Low file ever approaches 40 MB, `80_pack.mjs` splits it.
2. **Commit packs at COMMIT POINTs only (act ends), never every iteration.** Binary files do not delta-compress in git, so each regenerated pack adds its full size to the history forever. Content hashing makes an unchanged pack byte-identical, so it costs nothing to re-commit, but a changed one is permanent. 250 MB of Low packs rebuilt three or four times would pass 1 GB of history.
3. A pack that moves between git and Blob keeps the same `packs/<packId>/<contentHash>/` path, so only the base URL changes.
4. **Pack failure must degrade, not break.** If a High-tier pack fetch fails because Blob is locked for 30 days, the loader must fall back to the Low tier. Raised to the architect for the engine (section 7).

## 4. `vercel.json` (current)

Changes against the file committed in the first commit (the full diff is in the V-01 report):

| Rule | Purpose |
|---|---|
| `/(.*)`: `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin` | Safe defaults; nosniff is why the explicit MIME rules below matter |
| `/`, `/index.html`, `/sw.js`: `public, max-age=0, must-revalidate` | The shell and the service worker must always revalidate, or players get stuck on an old build. **U-SW must emit the worker as `/sw.js` at the site root** (rename the rule if it does not) |
| `/assets/(.*)`: `public, max-age=31536000, immutable` | Vite hashed chunks (kept) |
| `/packs/:packId/:hash/:file*`: immutable | Content-hashed packs, per ADR 0005 layout `packs/<packId>/<contentHash>/...`. Anything shallower under `/packs/` (for example a top-level index) is **not** immutable by design, so keep any unhashed index at `/packs/index.json` |
| `.wasm`, `.ktx2`, `.glb`: `Content-Type` only (`application/wasm`, `image/ktx2`, `model/gltf-binary`) | Correct MIME. I removed the blanket `immutable` from these three, since an unhashed `.glb` in `public/` would otherwise be cached for a year. Binaries get their cache header from `/assets/` or `/packs/` |
| Rewrite to `/index.html` now also skips `packs/` | The game has no client routes (queries only: `?debug`, `?test=1`), so the fallback is a safety net. It never matches a path with a file extension or under `/assets/` or `/packs/`, so a missing pack returns a real 404 |

Notes:
- **No COOP or COEP headers.** Rapier `simd-compat` 0.21.0 embeds its WebAssembly in the JS (`application/wasm` data URI in `rapier.mjs`) and the package contains no `SharedArrayBuffer`, so cross-origin isolation is not needed. Revisit only if threads are added. COEP would also break Blob loads.
- Same-origin static packs need no CORS headers.
- Vercel documents `has` and `missing` matching but no precedence rule when two header rules set the **same key** on one path (unconfirmed). The file avoids overlap on `Cache-Control` and `Content-Type` for that reason.
- Whether Vercel honours a `Content-Type` set in `vercel.json` over its own extension lookup for `.ktx2` and `.glb` is unconfirmed. Check after the first deploy (section 5, step 6).

## 4b. Offline service worker (`/sw.js`)

- Source: `src/ui/sw/` (`strategy.ts` pure rules, `worker.ts` the worker, `register.ts` page side). `vite.config.ts` has an `app-shell-worker` plugin that builds the worker to `dist/sw.js` after the main build, injecting the shell file list and a build version (`<package version>-<10-char hash of the asset file names and index.html>`).
- Caches: `arc-shell-<version>` (index.html plus every `/assets/*` file, precached on install; old shell caches are deleted on activate) and `arc-sw-packs-v1` (packs cached on first use). The service worker is the only owner of stored pack files: the engine pack loader never writes caches (ADR 0010 section 5, E-13), and ADR 0010 section 5 has E-13 delete `arc-sw-packs-*` entries that the current pack manifest no longer lists.
- Routing: navigations are network first with the cached `index.html` as fallback (4 s timeout); `/assets/*` and `/packs/<packId>/<hash>/*` (same origin or a Blob origin) are cache first; everything else goes to the network. Range requests, non-GET and opaque responses are never cached.
- Registers only in production builds and never with `?test=1`. A new deploy installs in the background and waits; the page reports `sw.status = 'updated'` and fires `arc:update-available`, and `applyUpdate()` swaps workers and reloads.
- `/sw.js` is served `no-cache` by `vercel.json`, so browsers see a new worker on the next visit.

## 5. Steps for the user: first deploy

> **Deploy only through Vercel's git build. Never upload a locally built `dist`.** A local `npm run build` includes the local dev asset pack (`/packs/dev/`, made from `assets-src/out`). That pack is left out when `VERCEL` or `CI` is set, which Vercel's own build does, so the git build ships only the packs committed under `public/packs`. Do not run `vercel deploy` or `vercel --prebuilt` from a local build, and do not drag a local `dist` into any host.

Prerequisites: the repo is on your **personal** GitHub account (private is fine) or public. You are the Hobby team owner and the commit author.

1. Commit the build files yourself (`vercel.json`, `package.json`, `package-lock.json`).
2. Vercel dashboard, **Add New, Project**, import the GitHub repository.
3. Settings on the import screen: **Framework Preset = Vite**, Build Command `npm run build`, Output Directory `dist`, Install Command default. These match `vercel.json`. Under General, set **Node.js Version** to 22.x (`package.json` asks for 22.18 or newer; confirm the version in the first build log, because I could not confirm which 22.x patch Vercel runs). No environment variables are needed for the static game.
4. Leave **Git LFS off** (Settings, Git).
5. Deploy. `main` is the production branch; every other branch gets a preview URL. Preview deployments sit behind Vercel Authentication on Hobby, so open them while signed in.
6. Check headers on the live URL (PowerShell: use `curl.exe`):

   ```powershell
   curl.exe -sI https://<your-domain>/                      # expect cache-control: public, max-age=0, must-revalidate
   curl.exe -sI https://<your-domain>/assets/<hashed>.js     # expect cache-control: ... immutable
   curl.exe -sI https://<your-domain>/packs/<packId>/<hash>/<file>.glb   # expect content-type: model/gltf-binary and immutable
   curl.exe -sI https://<your-domain>/packs/<packId>/<hash>/<file>.ktx2  # expect content-type: image/ktx2
   ```
7. Once the Blob store has a pack, test CORS from the app's origin:

   ```powershell
   curl.exe -sI -H "Origin: https://<your-domain>" https://<store-id>.public.blob.vercel-storage.com/packs/<packId>/<hash>/<file>.glb
   ```
   Look for `access-control-allow-origin`, `cache-control: public, max-age=31536000` and the right `content-type`. Send me the output; if the CORS header is missing, see section 2.
8. Open the Usage page in the Vercel dashboard monthly. Watch Fast Data Transfer, Blob Data Transfer and Blob operations.

If the first deploy fails with a size or file-size error, stop and send the exact build-log line. That would be the first real data on the unconfirmed static-size limit, and the fix is moving packs to Blob, not a new host.

## 6. Budget guard: Vercel limit against the ADR 0007 number

| Vercel limit | ADR 0007 number that keeps us inside | Headroom | Status |
|---|---|---|---|
| Fast Data Transfer 100 GB per month | First load at most 25 MB; one Low playthrough at most 150 MB | About 4,000 cold first loads or about 680 full Low playthroughs per month, before return-visit caching | Safe |
| CDN Requests 1,000,000 per month | Few, large pack files (about 3 to 15 per mission) instead of thousands of small ones | A first load of about 50 requests allows about 20,000 loads | Safe if file counts stay low |
| Blob storage 1 GB | Overflow at most 700 MB | 30% | Safe |
| **Blob Data Transfer 10 GB per month** | High-tier overflow only; a High playthrough is at most 400 MB | **At most about 25 full High playthroughs per month if all 400 MB came from Blob** | **Tight. Not safe for a public launch** (see section 7, risk 1) |
| Blob advanced operations 2,000 per month | About 24 + 10 + 1 packs, a few files each, uploaded with `--no-multipart` | Roughly 70 to 150 operations per full refresh | Safe if multipart is avoided and the dashboard is not browsed |
| Build time 45 min, 8 GB, 64 GB disk | `tsc` plus Vite takes under 2 seconds for the code today. Packs are prebuilt, never built on Vercel (raw art is not in git) | Large | Safe |
| Static output size (unpublished) | Static share is the Low tier, at most 250 MB, every file under 50 MiB | Unknown ceiling | **Verify with the first deploy** |
| GitHub 50 MiB warn, 100 MiB block | Every tracked file under 50 MiB | n/a | Safe with Low-only static |
| GitHub repo 1 GB ideal, 5 GB strong | 250 MB of Low packs, committed at act ends only | Depends on commit discipline | Safe with rule 2 in section 3 |
| LFS 10 GiB bandwidth | LFS not used | n/a | Safe by avoidance |
| 100 deployments per day, 1 concurrent build | One push per COMMIT POINT | n/a | Safe |
| Hobby non-commercial | Free game, no ads, purchases or accounts | n/a | Safe; keep it free |

## 7. Risks for the architect

1. **Blob Data Transfer (10 GB per month) is ten times tighter than Fast Data Transfer (100 GB).** ADR 0007 says "static deploy first", which is right, but the overflow tier is the weakest link: a modest burst of High-tier players exhausts it, and Blob then goes dark for 30 days. Mitigations: keep Blob to High-tier packs only; the pack loader falls back to Low when a Blob fetch fails (new requirement for `gameplay-engine-lead`); the client caches every pack (Cache API plus `storage.persist()`), so each player pays once.
2. **Whole-project pause on Fast Data Transfer overrun.** Hobby is paused, not billed. A viral spike at 150 MB per player is about 680 players; at 25 MB per cold load it is about 4,000. This is inherent to Hobby. Keeping the first load small is the best defence.
3. **The unpublished static size ceiling.** No document gives a total or single-file cap for Git-integration static output. Our 250 MB static share and 50 MiB per file stay far under any figure I found (the nearest published figures are the 100 MB CLI-upload cap and GitHub's 100 MiB file block), but the first deploy must confirm it.
4. **Budget arithmetic in ADR 0007 does not add up if the High numbers are standalone.** The Low caps total 250 MB (30 + 10 x 10 + 24 x 5). The High caps total 740 MB (80 + 10 x 30 + 24 x 15), which already exceeds the 600 MB campaign total and the 700 MB Blob cap, and Low plus High is 990 MB. If High means "Low plus the High-only extras", the sum is fine. **Please clarify whether the High caps are standalone or incremental**; if standalone, the High caps need cutting (about 8 MB per mission pack and about 20 MB per location set would fit 600 MB). This is not a Vercel limit, and the fix is cutting content, not another host.
5. **Blob CORS is unconfirmed.** Until step 7 above passes, do not plan on any pack living on Blob.
6. **Git history growth.** Rule 2 in section 3 needs the architect's COMMIT POINT discipline: packs are committed at act ends only.

## 8. Not covered here
Cloud saves, Render and Neon (BRIEF section 9b) are optional and out of scope for V-01; this file will gain those steps if a backend is added.
