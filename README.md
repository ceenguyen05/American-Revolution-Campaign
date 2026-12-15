# American Revolution: Campaign

American Revolution: Campaign is a free, first-person, story-driven campaign about the American Revolution, from a Lenape town on the Lehigh in 1737 and an emigrant ship in 1750 to the British evacuation of New York in 1783. It runs in a desktop browser with no account and no install, works offline once loaded, and keeps your progress in local saves. The campaign is 24 missions in six acts. Characters speak through captions and facial animation, with no voice acting. Three missions are playable now: the Midnight Ride, the Green at Lexington, and the Bridge and the Road Back (M10 to M12). The rest are in production and show as "In production" on the mission select.

## Controls

Click the game once to capture the mouse (that click does not fire). Press Esc to free the mouse and open the pause menu. All of these can be rebound in Settings, Controls.

| Action | Default |
|---|---|
| Move | W, A, S, D or the arrow keys |
| Look | Mouse |
| Run | Shift (hold) |
| Jump | Space |
| Crouch | C (hold; Settings can make it a toggle) |
| Interact, talk, mount and dismount a horse | E |
| Raise the musket to the shoulder (aim) | Right mouse button (hold) |
| Fire | Left mouse button |
| Load | R |
| Pick the vent, change the flint | V |
| Butt stroke | F |
| Fix or remove the bayonet | B |
| Choose a choice card option | 1 to 4, or click |
| Show or hide the on-screen display | H |
| Pause | Esc |

The in-game How to Play screen (title menu or pause menu) explains loading, firing and the choice cards in full.

## Local development

Requirements: Node 22.18 or newer (`.nvmrc` says 22) and npm. The Playwright playtests also need Google Chrome installed.

```sh
npm ci
npm run dev          # dev server at http://localhost:5173
npm run build        # type-check, then a production build in dist/
npm run preview      # serve dist/ at http://localhost:4280
npm test             # unit tests (Vitest)
npm run typecheck    # tsc --noEmit
npm run lint         # eslint
npm run format       # prettier --write
npm run test:e2e     # Playwright playtests (headless, local only)
```

Notes:

- Port 4280 is used for the preview server and the Playwright runs.
- Browser tests run headless. Set `PW_GPU=1` for a run on the real GPU; it uses a window parked off-screen.
- On Linux, headless Chrome falls back to software rendering unless launched with `--use-angle=gl-egl --ignore-gpu-blocklist`.
- On Windows, run Vitest from a PowerShell prompt, or from Git Bash after `cd c:/...` with a lowercase drive letter. A path that starts with `/c/...` makes Vitest load two copies of itself.
- `npm run build:mission -- <mission-id>` builds one mission on its own into `dist-mission/`.
- Runtime art ships as content-hashed packs under `public/packs/`. The raw source art is not part of this repository; the scripts that build the packs are in `assets-src/pipelines/`.
- Deployment is a static build on Vercel. The steps are in `docs/DEPLOY.md`.

## Documentation

All project documents are in `docs/`.

| Document | What it holds |
|---|---|
| `docs/BRIEF.md` | The full specification and the locked decisions |
| `docs/STATUS.md` | Where the project is now, with a dated log |
| `docs/TASKS.md` | The task list and the bug triage table |
| `docs/HANDOFF.md` | The exact next step for whoever resumes |
| `docs/DEPLOY.md` | First deploy steps and the budget checks |
| `docs/decisions/README.md` | One line for each architecture decision record, with links |
| `docs/research/` | Historical research, one file for each topic and battle, plus performance notes |
| `docs/missions/` | The campaign outline and a script for each mission |
| `docs/qa/` | Playtest and performance reports |

## Credits and licence

Third-party libraries, models, textures, music sources and historical sources are credited in [CREDITS.md](CREDITS.md) with their licences. This repository does not yet include a licence file for the game's own code and content; until one is added, all rights are reserved.