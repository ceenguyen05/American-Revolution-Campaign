# Deploying American Revolution: Campaign

Owner: level-ui-qa-engineer. Task V-01, revised in L-26 (2026-12-11) and L-45 (2026-12-15). Limits read from Vercel's and GitHub's own docs on **2026-12-03**. The user runs every deploy and every `vercel` or `git` write command; agents never do. Commands in this file are for the user only.

**State on 2026-12-15 (measured with `80_pack.mjs --report` and a local production build; section 5a has the commands).** 14 packs are built: `common` (the starter), `cast-m10` (the people of the first mission, ADR 0028), `cast` (every other shared character, requires `common`), the nine location sets `set-03-frontier` to `set-11-props`, and the two empty M2 manifests `set-01-atlantic` and `set-02-philadelphia` (no assets yet). `public/packs` holds 892 files, 63.56 MB (the Low tier, in git). The Blob-bound tiers (1k and 2k) are staged in `assets-src/blob-packs` (gitignored): 832 files, 227.99 MB. Campaign total stored: 291.54 MB of the 600 MB budget (48.6 %). With all 24 missions released (2026-12-16), a local production build gives a `dist` of 1006 files and 72.1 MB: 64.4 MB of packs, 7.7 MB of app (entry chunk 29.26 kB, three.js 0.89 MB, Rapier WebAssembly 3.29 MB as its own file, Basis transcoder 0.53 MB). The mission data is one lazy chunk of 967 kB (about 215 kB as brotli), fetched after the title has drawn; Vite warns that it is over 500 kB. The numbers move whenever the art worker rebuilds a pack, so re-run the 5a commands before every deploy instead of trusting this paragraph. The bundle was searched for tool and AI names on 2026-12-11; the 5a search repeats it.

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
A bandwidth overrun does not cost money. It **pauses the project for up to 30 days**, which takes the whole game offline. With the ADR 0007 budgets, 100 GB is roughly 2,600 cold first loads (the first mission pulls 33.7 MB of Low packs plus a shell of about 4.5 MB, measured 2026-12-15; 4,000 at the old 25 MB target) or roughly 680 full Low playthroughs per month (counted at the 150 MB planning figure; the measured Low download is 63.56 MB plus the app). Return visits cost nothing because packs and the app shell are cached on the device. See section 6 for the tighter Blob limit.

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
| App code, `index.html`, Vite chunks, the service worker `sw.js`, Rapier (its 3.29 MB WebAssembly ships as a separate file `dist/assets/rapier_wasm3d_bg-<hash>.wasm`, served `application/wasm`, immutable, precached by the service worker; the `rapierWasmFile()` plugin in `vite.config.ts` does this and checks the file against the inline copy on every build) | Git, built into `dist/` | App shell about 6.5 MB; the title screen needs the 29.27 kB entry chunk, and a mission adds three.js, Rapier and the packs it names. First interactive load stays under the 25 MB of ADR 0007 |
| **Low-tier packs**: `common` (the starter: Low download 13.34 MB of its 15 MB cap), `cast-m10` (11.08 MB) and `cast` (15.52 MB), both under the 40 MB cap, nine location sets (1.8 to 5.3 MB each, cap 10 MB), and later the mission packs (5 MB cap each) | Git, under `public/packs/<packId>/<contentHash>/` | Measured 2026-12-15: **63.56 MB** for the fourteen packs (planning ceiling 250 MB), the largest pack file about 1.1 MB, and static traffic draws on the 100 GB allowance instead of Blob's 10 GB |
| **High-tier textures** (1k and 2k maps, marked `blobTiers` in each pack's manifest; caps 80 / 30 / 15 MB per pack with the Low tier included) | Vercel Blob, within the 700 MB cap, loaded only for players on Medium, High or Ultra when a Blob origin is set | Measured 2026-12-15: **227.99 MB** staged in 832 files (largest about 2.9 MB). Keeps the git repo and history small; the pack loader falls back to the Low tier when a Blob file fails (`fallbacks` counter in the loader state), so a locked store degrades the picture, never the game |
| Raw art (`assets-src/**`, `.blend`, `.fbx`, `.wav`, 4K and EXR) | Never committed; already in `.gitignore` | Raw art never ships (BRIEF section 9) |

Rules that follow:
1. **No file over 50 MiB in git, no LFS.** The High `common` cap of 80 MB is above GitHub's warning level, which is one more reason High lives on Blob. If any Low file ever approaches 40 MB, `80_pack.mjs` splits it.
2. **Commit packs at COMMIT POINTs only (act ends), never every iteration.** Binary files do not delta-compress in git, so each regenerated pack adds its full size to the history forever. Content hashing makes an unchanged pack byte-identical, so it costs nothing to re-commit, but a changed one is permanent. 250 MB of Low packs rebuilt three or four times would pass 1 GB of history.
3. A pack that moves between git and Blob keeps the same `packs/<packId>/<contentHash>/` path, so only the base URL changes.
4. **Pack failure degrades, never breaks.** Done in the pack loader (`src/core/assets/pack-loader.ts`): a failed Blob fetch falls back to the 512 tier and counts in `fallbacks`; once Blob is judged down it stays on the Low tier for the session.

## 4. `vercel.json` (current)

The rules in the file now (nine header rules and one rewrite, so 10 of the 2,048 routes; `tests/unit/deploy-config.test.ts` checks them against this list, so a change to `vercel.json` that breaks one fails the unit run). Reviewed against the 2026-12-15 build: every file type the build emits is covered (`.js` and `.css` and the two `.wasm` under `/assets/`; `.glb`, `.ktx2` and the `.json` manifests under `/packs/`; `sw.js`, `index.html`, `licenses.txt` and `favicon.svg` at the root).

| Rule | Purpose |
|---|---|
| `/(.*)`: `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin` | Safe defaults; nosniff is why the explicit MIME rules below matter |
| `/`, `/index.html`, `/sw.js`: `public, max-age=0, must-revalidate` | The shell and the service worker must always revalidate, or players get stuck on an old build. **U-SW must emit the worker as `/sw.js` at the site root** (rename the rule if it does not) |
| `/assets/(.*)`: `public, max-age=31536000, immutable` | Vite hashed chunks (kept) |
| `/packs/:packId/:hash/:file*`: immutable | Content-hashed packs, per ADR 0005 layout `packs/<packId>/<contentHash>/...` (`:file*` takes any depth: `characters/hero_m/hero_m.glb` matches). The pack index is built into the app, so there is no top-level index file. A file `public/packs/packs.config.json` (only if you use it for the Blob origin, section 2) sits one level up, so it is **not** immutable, which is right: it is read at build time and not at run time |
| `.wasm`, `.ktx2`, `.glb`: `Content-Type` only (`application/wasm`, `image/ktx2`, `model/gltf-binary`) | Correct MIME (the Rapier and Basis `.wasm` files live in `/assets/`, the `.glb` and `.ktx2` in `/packs/`). No blanket `immutable` on these three, since an unhashed `.glb` in `public/` would otherwise be cached for a year. Binaries get their cache header from `/assets/` or `/packs/` |
| Rewrite to `/index.html` now also skips `packs/` | The game has no client routes (queries only: `?debug`, `?test=1`), so the fallback is a safety net. It never matches a path with a file extension or under `/assets/` or `/packs/`, so a missing pack returns a real 404 |

Notes:
- **No COOP or COEP headers.** Rapier `simd-compat` 0.21.0 embeds its WebAssembly in the JS (`application/wasm` data URI in `rapier.mjs`) and the package contains no `SharedArrayBuffer`, so cross-origin isolation is not needed. Revisit only if threads are added. COEP would also break Blob loads.
- Same-origin static packs need no CORS headers.
- Vercel documents `has` and `missing` matching but no precedence rule when two header rules set the **same key** on one path (unconfirmed). The file avoids overlap on `Cache-Control` and `Content-Type` for that reason.
- Whether Vercel honours a `Content-Type` set in `vercel.json` over its own extension lookup for `.ktx2` and `.glb` is unconfirmed. Check after the first deploy (section 5, step 6).

### Fallbacks, and how each is checked (L-45)

| Fallback | Behaviour | Check |
|---|---|---|
| SPA fallback | The one rewrite sends any path without a file extension, outside `/assets/` and `/packs/`, to `/index.html`. Files Vercel finds on disk are served before rewrites run, so real files always win. A missing pack file or chunk is a real 404, never the shell (which a loader would try to parse as a model). | `tests/unit/deploy-config.test.ts` runs the rewrite pattern over page paths, files, chunks and pack paths |
| Blob to static | With no `blobOrigin` the app makes no Blob request at all and Medium, High and Ultra play on the 512 maps. With an origin set, a failed or CORS-blocked Blob fetch falls back to the static Low file and counts in `fallbacks`; a run of failures marks Blob down for the session (`blobDown`). | `tests/unit/core-packs.test.ts` (E-13); after the first Blob upload, 5c step 5 reads the counters on the live site |
| Packs and Content-Type | Every file the packs hold is `.glb`, `.ktx2` or `.json`, each served with an explicit type, `nosniff` is on, and each file sits at `packs/<id>/<hash>/<file>`, so the one-year immutable rule reaches all of them. | `tests/unit/deploy-config.test.ts` walks `public/packs`; a new file type fails it until a rule and a line here exist |
| Offline | After one visit the service worker serves the shell and every pack it fetched, so the game opens with no network. | `tests/e2e/offline.spec.ts` |

## 4b. Offline service worker (`/sw.js`)

- Source: `src/ui/sw/` (`strategy.ts` pure rules, `worker.ts` the worker, `register.ts` page side). `vite.config.ts` has an `app-shell-worker` plugin that builds the worker to `dist/sw.js` after the main build, injecting the shell file list and a build version (`<package version>-<10-char hash of the asset file names and index.html>`).
- Caches: `arc-shell-<version>` (index.html plus every `/assets/*` file, precached on install; old shell caches are deleted on activate) and `arc-sw-packs-v1` (packs cached on first use). The service worker is the only owner of stored pack files: the engine pack loader never writes caches (ADR 0010 section 5, E-13), and ADR 0010 section 5 has E-13 delete `arc-sw-packs-*` entries that the current pack manifest no longer lists.
- Routing: navigations are network first with the cached `index.html` as fallback (4 s timeout); `/assets/*` and `/packs/<packId>/<hash>/*` (same origin or a Blob origin) are cache first; everything else goes to the network. Range requests, non-GET and opaque responses are never cached.
- Registers only in production builds and never with `?test=1`. A new deploy installs in the background and waits; the page reports `sw.status = 'updated'` and fires `arc:update-available`, and `applyUpdate()` swaps workers and reloads.
- `/sw.js` is served `no-cache` by `vercel.json`, so browsers see a new worker on the next visit.

## 5. Steps for the user: first deploy

> **Deploy only through Vercel's git build. Never upload a locally built `dist`.** A local `npm run build` includes the local dev asset pack (`/packs/dev/`, made from `assets-src/out`). That pack is left out when `VERCEL` or `CI` is set, which Vercel's own build does, so the git build ships only the packs committed under `public/packs`. Do not run `vercel deploy` or `vercel --prebuilt` from a local build, and do not drag a local `dist` into any host.

Prerequisites: the repo is on your **personal** GitHub account (private is fine) or public. You are the Hobby team owner and the commit author.

### 5a. Before you push (local, nothing is written)

Run these from the repo root in PowerShell. Expected output is the state on 2026-12-15; a different number means a pack changed and the commit must include it.

```powershell
node assets-src/pipelines/80_pack.mjs --verify    # every pack re-hashed against its folder name: 14 lines ending "ok"
node assets-src/pipelines/80_pack.mjs --report    # size report, below
$env:VERCEL = "1"; npm run build; Remove-Item Env:VERCEL   # tsc then vite build, as Vercel runs it (leaves the local dev pack out)
```

`--report` should read: 14 packs; Low download 63.56 MB of 150 MB for a playthrough; High download 207.48 MB of 400 MB; stored in git 63.56 MB; staged for Blob 227.99 MB of 700 MB; campaign stored 291.54 MB of 600 MB (48.6 %). Per pack (Low download in git, then the staged Blob tiers):

| Pack | Files | In git (Low) | Blob tiers |
|---|---|---|---|
| `common` (starter) | 231 | 13.34 MB | 1k, 2k |
| `cast-m10` (the first mission's people, requires `common`) | 118 | 11.08 MB | 1k, 2k |
| `cast` (the other shared people, requires `common`) | 142 | 15.52 MB | 1k, 2k |
| `set-01-atlantic` | 1 | 0.00 MB | none (empty kit manifest) |
| `set-02-philadelphia` | 1 | 0.00 MB | none (empty kit manifest) |
| `set-03-frontier` | 141 | 2.71 MB | 1k, 2k |
| `set-04-boston` | 106 | 1.95 MB | 1k, 2k |
| `set-05-lexington` | 254 | 5.33 MB | 1k, 2k |
| `set-06-new-york` | 131 | 2.70 MB | 1k, 2k |
| `set-07-delaware` | 101 | 1.78 MB | 1k, 2k |
| `set-08-saratoga` | 146 | 2.73 MB | 1k, 2k |
| `set-09-carolinas` | 104 | 1.88 MB | 1k, 2k |
| `set-10-yorktown` | 142 | 2.50 MB | 1k, 2k |
| `set-11-props` | 92 | 2.03 MB | 1k, 2k |

The build should end with `dist` at about 72 MB and 1006 files (`dist/packs` 64.4 MB, `dist/sw.js`, `dist/licenses.txt`), the entry chunk at 29.26 kB, and no `dist/packs/dev`. Check the output for names that must not ship (the command prints nothing when it is clean):

```powershell
Select-String -Path dist\index.html, dist\assets\*.js, dist\sw.js, dist\licenses.txt -Pattern 'OpenGame|Anthropic|Claude' -List
```

L-46 also scanned every file of the 2026-12-15 build (999 files, 70.6 MB: scripts, styles, manifests, pack JSON, `.glb`, `.ktx2`, `.wasm`, file names) for `opengame`, `anthropic`, `claude`, `openai`, `chatgpt`, `midjourney`, `copilot`, `gemini`, `AI generated|made|art`, `artificial intelligence` and `language model`, case-insensitive: no match (three `LLM` byte runs inside a `.ktx2` texture are noise, not text). `licenses.txt` carries nine notices: three.js, Rapier, bitECS, lil-gui, Vite and the decoders that ship (Basis Universal transcoder, meshoptimizer, ktx-parse, zstddec); `tests/unit/credits-complete.test.ts` and `ui-front.test.ts` keep it in step with the Libraries table of `CREDITS.md`.

The first mission (M10) opens the starter `common` (13.34 MB, then cached for good by the service worker), `cast-m10` (11.08 MB), and its three location sets (`set-04-boston` 1.95 MB, `set-05-lexington` 5.33 MB and `set-11-props` 2.03 MB): 33.73 MB of pack data on Low plus a shell of about 4.5 MB, so about 38 MB raw on a cold first load (ADR 0028, user decision 2026-12-11: M10 is dressed from the first frame; the 25 MB target of ADR 0007 no longer applies to the first load). The shell is JavaScript and WebAssembly that the host compresses; the packs are already compressed, so the download is a little under the raw figure. The rest of `cast` (15.52 MB) and the other sets arrive after the reveal and before a mission that needs them; `src/app/mission-packs.ts` is the rule (the first mission of a browser does not wait for `cast`, later missions wait for it). Moving the woman pools (about 4.9 MB) from `cast-m10` back to `cast` would take the first load down by that much. A full Low playthrough is 63.56 MB of packs, well under the 150 MB planning figure.

How the packs are served: each pack is a static folder `/packs/<packId>/<hash>/` (immutable, one year; the app knows each pack's hash from its build-time index). `common`, `cast` and the sets are one mechanism, there is no separate path for `common`. The Low (512) textures and every mesh are in that folder. The 1k and 2k texture maps are not in `public/packs`; they are `https://<store>.public.blob.vercel-storage.com/packs/<packId>/<hash>/<path>` once a Blob origin is configured (5b), and a missing origin or a failed fetch means the 512 maps are used.

Not yet built and not in this deploy: real assets for `set-01-atlantic` and `set-02-philadelphia` (M2; both packs exist as empty manifests so their ids resolve) and the mission packs. M1 to M9 and M13 to M24 have no data in the shipped build and show as "In production" in the mission list; M10 to M12 are the playable slice.

### 5b. First deploy (static only; this works on its own)

1. Commit and push the repository yourself. The commit must hold `public/packs/**` (892 files, 63.56 MB), `vercel.json`, `package.json`, `package-lock.json` and the source. Do not commit `assets-src/blob-packs` (it is gitignored) or `dist`.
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

### 5c. Optional second step: the High textures on Blob

Do this only after 5b works. Until it is done, Medium, High and Ultra all play on the 512 maps, which is a complete, working game.

1. `vercel login`, `vercel link`, `vercel blob create-store arc-packs --access public --yes` (section 2).
2. Re-run `node assets-src/pipelines/80_pack.mjs` only if you changed a pack since 5a (it stages `assets-src/blob-packs`; unchanged packs are skipped). Then upload with the PowerShell loop in section 2: **832 files**, each one an advanced operation with `--no-multipart`, so about 42 % of the 2,000 monthly operations. A changed pack is a new hash folder, so a later refresh uploads only that pack's files (for example `common` alone is 116 files, `set-05-lexington` 120); never re-upload unchanged packs, and do not run the loop twice in one month.
3. Check CORS (step 7 above). If `access-control-allow-origin` is missing, stop and see section 2.
4. Set `ARC_PACK_BLOB_ORIGIN` in Vercel (Project Settings, Environment Variables, Production) to `https://<store-id>.public.blob.vercel-storage.com` and redeploy. The origin is baked in at build time.
5. Open the live site on a High preset with `?test=1` and read `__game.state().sections.packs` in the console: it should show Blob requests and `fallbacks: 0`. A `fallbacks` count above 0 means files fell back to 512, which is safe but means the store is unreachable or CORS-blocked.

If the first deploy fails with a size or file-size error, stop and send the exact build-log line. That would be the first real data on the unconfirmed static-size limit, and the fix is moving packs to Blob, not a new host.

## 6. Budget guard: Vercel limit against the ADR 0007 number

| Vercel limit | ADR 0007 number that keeps us inside | Headroom | Status |
|---|---|---|---|
| Fast Data Transfer 100 GB per month | First load about 38 MB raw (ADR 0028; the ADR 0007 target was 25 MB); one Low playthrough at most 150 MB | About 2,600 cold first loads or about 680 full Low playthroughs per month, before return-visit caching | Safe |
| CDN Requests 1,000,000 per month | Few, large pack files (about 3 to 15 per mission) instead of thousands of small ones | A first load of about 50 requests allows about 20,000 loads | Safe if file counts stay low |
| Blob storage 1 GB | Overflow at most 700 MB | 30% | Safe |
| **Blob Data Transfer 10 GB per month** | High-tier textures only. Measured 2026-12-15: a High playthrough of all fourteen packs downloads 207.48 MB, of which about 143.9 MB is Blob (the rest is the Low tier from static). The cap is 400 MB for the whole campaign | **About 70 full High playthroughs a month at today's size, about 25 at the 400 MB cap**; a player who plays one mission pulls far less (one location set plus `common`: about 25 to 80 MB of Blob) | **Tight. Not safe for a public launch** (see section 7, risk 1) |
| Blob advanced operations 2,000 per month | Measured 2026-12-15: 832 files staged for Blob (`common` alone 116), one operation each with `--no-multipart` | A full first upload is about 40 %; a refresh of one changed pack is 38 to 120 operations | Safe if multipart is avoided, the dashboard is not browsed and the full loop is run once |
| Build time 45 min, 8 GB, 64 GB disk | `tsc` plus Vite takes under 2 seconds for the code today. Packs are prebuilt, never built on Vercel (raw art is not in git) | Large | Safe |
| Static output size (unpublished) | Measured 2026-12-15: `dist` is 70.35 MB in 999 files, the largest file 3.29 MB (Rapier), the largest pack file about 1.1 MB | Unknown ceiling, but far under every published figure | **Verify with the first deploy** |
| GitHub 50 MiB warn, 100 MiB block | Every tracked file under 50 MiB | n/a | Safe with Low-only static |
| GitHub repo 1 GB ideal, 5 GB strong | 250 MB of Low packs, committed at act ends only | Depends on commit discipline | Safe with rule 2 in section 3 |
| LFS 10 GiB bandwidth | LFS not used | n/a | Safe by avoidance |
| 100 deployments per day, 1 concurrent build | One push per COMMIT POINT | n/a | Safe |
| Hobby non-commercial | Free game, no ads, purchases or accounts | n/a | Safe; keep it free |

## 7. Risks for the architect

1. **Blob Data Transfer (10 GB per month) is ten times tighter than Fast Data Transfer (100 GB).** ADR 0007 says "static deploy first", which is right, but the overflow tier is the weakest link: a modest burst of High-tier players exhausts it, and Blob then goes dark for 30 days. Mitigations: keep Blob to High-tier packs only; the pack loader falls back to Low when a Blob fetch fails (new requirement for `gameplay-engine-lead`); the client caches every pack (Cache API plus `storage.persist()`), so each player pays once.
2. **Whole-project pause on Fast Data Transfer overrun.** Hobby is paused, not billed. A viral spike at 150 MB per player is about 680 players; at about 38 MB per cold load (ADR 0028) it is about 2,600. This is inherent to Hobby. Keeping the first load small is the best defence; the user accepted the larger first load on 2026-12-11.
3. **The unpublished static size ceiling.** No document gives a total or single-file cap for Git-integration static output. Our 250 MB static share and 50 MiB per file stay far under any figure I found (the nearest published figures are the 100 MB CLI-upload cap and GitHub's 100 MiB file block), but the first deploy must confirm it.
4. **Resolved (ADR 0010).** The pack report counts a High download as the Low files plus the Blob tiers, and the binding total counts every tier once: 291.54 MB of 600 MB today for fourteen packs. The planned 24 mission packs still have to fit in the remaining 314 MB (about 13 MB each, at or under their caps), so watch the report as they land.
5. **Blob CORS is unconfirmed.** Until step 7 above passes, do not plan on any pack living on Blob.
6. **Git history growth.** Rule 2 in section 3 needs the architect's COMMIT POINT discipline: packs are committed at act ends only.

## 8. Not covered here
Cloud saves, Render and Neon (BRIEF section 9b) are optional and out of scope for V-01; this file will gain those steps if a backend is added.
