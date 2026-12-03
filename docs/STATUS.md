# STATUS

**Phase:** 1 – Setup (§3): **complete, awaiting user checkpoint**
**Act / Mission:** n/a

## Done
- Prerequisites: Git 2.51.1, Git LFS 3.8.1 (`git lfs install` done), Node 22.20.0, npm 10.9.3, Chrome 158, Blender 5.3.0 + MPFB2 (enabled), FFmpeg/ffprobe 9.1, gltf-transform 4.5.1.
- Vite 8 + TS 6 strict scaffold. three 0.187, Rapier simd-compat 0.21. ESLint/Prettier, Vitest, Playwright (Chrome channel). package.json version 1.0.0.
- CI: `.github/workflows/ci.yml` (lint, typecheck, test, build). **Dependabot removed at the user's request (no PR bots).**
- vercel.json (immutable caching, wasm/ktx2/glb MIME types, SPA fallback), .gitignore (raw art blocked), CREDITS.md.
- AGENTS.md, CLAUDE.md (@AGENTS.md), .claude/settings.json (subagent cap + git/vercel deny for Bash and PowerShell), 4 workers.
- OpenGame cloned/built at C:/Users/caseyn/tools/opengame. `.mcp.json` server `opengame` verified over stdio: 14 `openmotion_game_*` tools, workflow resource read, `openmotion_game_get` read `tidebreaker`. Port 4317, telemetry off.
- ADR 0001: OpenGame as a sidecar.
- Verified green: lint, typecheck, 3/3 unit tests, build, 1/1 Playwright e2e.

## In progress
- none

## Blocked / waiting on user
- Restart Claude Code to load the agents, settings and MCP; approve the `opengame` MCP server; run `/mcp` to confirm.
- Optional: OpenGame skill global install was blocked by the permission system (the MCP workflow resource covers it).
- All checkpoint questions answered (creator credit "Cee", art/music/difficulty/map size): see docs/decisions/0002.
- User's "go" to start Phase 2 research.

## NEXT 3 STEPS
1. After restart: confirm `/mcp` shows opengame connected, then call `openmotion_game_get` in-session.
2. Phase 2 research: dispatch historian-mission-designer (timeline.md first, then the other §4 docs, section by section).
3. Meanwhile, the architect drafts the mission schema + engine interfaces (ADR 0002).

## Uncommitted changes since last COMMIT POINT
(none: COMMIT POINT announced for Phase 1 setup, waiting on the user's commit)
Files in that commit point: .claude/, .github/workflows/ci.yml, .gitignore, .mcp.json, .nvmrc, .prettierignore, .prettierrc.json, AGENTS.md, CLAUDE.md, CREDITS.md, README.md, assets-src/README.md, docs/, eslint.config.js, index.html, package.json, package-lock.json, playwright.config.ts, src/, tests/, tsconfig.json, vercel.json, vite.config.ts, vitest.config.ts
