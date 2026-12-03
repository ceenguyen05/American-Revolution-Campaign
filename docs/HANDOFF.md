# HANDOFF (note to future self)

**Doing:** Phase 1 Setup is DONE. At the setup checkpoint, waiting on the user for: a commit, a Claude Code restart, MCP approval, and answers to the open questions.
**Next exact step:** after the user replies, run `/mcp`-equivalent verification in-session (call `openmotion_game_get` with id `tidebreaker`), record their answers in docs/decisions/, then start Phase 2 (dispatch historian-mission-designer on docs/research/timeline.md).

**Gotchas:**
- The brief is at docs/BRIEF.md (a copy of the repo-root "Revolution-Game-Brief (1).md"; the user may delete the root copy).
- PATH was changed during setup (git-lfs, ffmpeg, gltf-transform). Sessions started before the restart need:
  `$env:Path = [Environment]::GetEnvironmentVariable('Path','Machine') + ';' + [Environment]::GetEnvironmentVariable('Path','User')`
- PowerShell 5.1 strips quotes in JSON args to native exes: pass JSON through files.
- OpenGame's Studio default port 4173 clashes with Vite preview, so .mcp.json sets PORT=4317. The MCP server auto-starts Studio in the background.
- The permission system blocks self-granting allow rules in .claude/settings.json and global skill installs. Ask the user instead.
- The user does NOT want Dependabot or any PR bots.
- Blender 5.3 exe: "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe". An empty-ish "Blender 4.5" folder remains (installer leftovers).
- MPFB2 asset packs (skins/clothes system assets) are not installed yet. That's an art-director task in Phase 3.
