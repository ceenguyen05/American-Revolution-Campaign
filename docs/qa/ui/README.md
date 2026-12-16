# UI pass, 1280x720 and 1920x1080 (L-44, 2026-12-15)

Headless Chrome, Low preset, WebGL2, a scratch build of the current tree. Shots are JPEGs in `1280x720/` and `1920x1080/`:
title (01), title menu (02), Campaign / mission select (03, 04), History Notes (04b), mission start loading card (04c), Settings General and Controls (05, 06), How to Play (07), About (08), Credits (09), in Mission 11: HUD (10), captions (11), choice card (12), pause (13), Objectives (14), pause Settings (15), Quit confirm (16), outcome pass (17) and fail (18).
`audit.json` is the scripted check of the last run in each folder (clipped text, off-screen text, text contrast against a flat background, type under 11 px). After the fixes below every shot audits clean, apart from the compass strip's tick labels that sit outside the strip on purpose (it clips them).

## Found and fixed (CSS only, no TypeScript)
| Where | Problem | Fix |
|---|---|---|
| Mission select, 1920x1080 | The panel was a fixed `60rem` while the type grows with screen height, so the selected row's title column shrank to about one word wide (title and blurb stacked one word per line). Fine at 1280x720. | `src/ui/menu/menu.css`: panel width `min(66em, 92vw)`, row columns `10em minmax(14em, 1fr) auto`. |
| Credits, Art and Sound table | `overflow-wrap: anywhere` let a long address squeeze Author and License to one letter ("AUTH OR", "CCo 1.0" broken). | `src/ui/front/front.css`: `min-width: 5.4em` on cells (first column excepted). |
| Outcome screen, History Notes | A reset with higher specificity than the classes (`.arc-mui p`, `.arc-hist p`) overrode the classes' own margins: the outcome summary sat on the stats rule, History Notes section headings touched the paragraph above, the choice hint lost its top margin. | `:where(...)` resets in `src/ui/mission/mission-ui.css` and `src/ui/history/history.css` (`front.css` already did this). |
| Captions and ammo panel | Two stacked caption lines overlapped the ammo panel (bottom right) by about 12 px. | `.arc-caps` bottom 6vh to 8.4vh; HUD prompts 24vh to 27vh and the interact prompt 31vh to 34vh keep their gaps. |
| Small type at 720p | Settings notes, HUD wind, rounds label, step label and the objective "optional" tag were 9.6 to 10.6 px. | `max(<em size>, 11px)` floors in `settings.css`, `hud.css`, `mission-ui.css`; settings note colour 0.62 to 0.7 alpha. |

Checked, no change: title, menu, Controls, How to Play, About, pause menu and its confirms, the choice card (four options, 1280 and 1920), outcome fail. Settings General and Credits scroll inside their panel (a half row at the bottom edge is the scroll cut, not clipping).
