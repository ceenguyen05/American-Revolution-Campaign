# TASKS ledger

Status: `todo` / `in-progress` / `done` / `blocked`

| ID | Owner | Status | Task | Files | Result |
|---|---|---|---|---|---|
| S-00 | architect | done | Prerequisites check/install | (system) | Git LFS, FFmpeg, gltf-transform installed. Blender 4.5→5.3 |
| S-01 | architect | done | Resume-safety docs | docs/STATUS.md, TASKS.md, HANDOFF.md, workers/ | created |
| S-02 | architect | done | Blender 5.3 + MPFB2 add-on | (system) | MPFB installed + enabled via extensions CLI |
| S-03 | architect | done | Vite + TS scaffold, scripts, .gitignore, CI | package.json, configs, src/, tests/, .github/workflows/ci.yml, vercel.json | green. Dependabot removed per user |
| S-04 | architect | done | AGENTS.md, CLAUDE.md, settings, 4 workers | AGENTS.md, CLAUDE.md, .claude/ | allow rules / MCP auto-enable left to the user (permission system blocked self-granting) |
| S-05 | architect | done | OpenGame clone/build + .mcp.json + verify | C:/Users/caseyn/tools/opengame, .mcp.json, docs/decisions/0001 | stdio-verified. In-session /mcp check pending restart |
| S-06 | architect | done | Confirm build + tests green | — | lint, typecheck, 3 unit tests, build, 1 e2e all pass |
| S-07 | user | todo | Restart Claude Code, approve opengame MCP | — | |
| R-01 | historian-mission-designer | todo | Research docs §4 | docs/research/ | waits for checkpoint reply |
