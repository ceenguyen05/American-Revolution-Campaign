/**
 * Entry for a thin single-mission build (`npm run build:mission -- <mission-id>`).
 *
 * Boots the engine and the test scene (terrain, physics, first-person player), then loads one
 * mission through the MissionHost with the stub backend and starts it. No title screen, no
 * menus, no service worker. The mission definition is embedded by the build script. The boot
 * sequence itself is shared with the main build: src/app/mission-boot.ts.
 *
 * Query: `?skipIntro=1` skips the intro cutscene. `?test=1` installs `window.__game` (manual
 * step mode, as in the normal build). Without `?test=1` the sim runs in real time and
 * `window.__mission` gives a small view for external playtests. The real mission UI (captions,
 * cards, choice cards, objectives, outcome; src/ui/mission, a lazy chunk) is on; `?stubUi=1`
 * falls back to the call-log stub instead. Mission audio (src/audio, a lazy chunk: script sounds,
 * cutscene cues, musket events; sounds are synthesised, nothing is downloaded) is on; `?audio=0`
 * turns it off. Nothing sounds before the first click or key press (browser autoplay rule);
 * `window.__mission.audio()` is a probe of what was requested, for playtests. The HUD
 * (src/ui/hud, a lazy chunk: compass, rounds and lock state, misfire prompts; H hides it) is on;
 * `?hud=0` leaves it out. `window.__mission.hud` is its handle.
 */
import '../../src/styles/main.css';
import { startEngine } from '../../src/core/engine';
import { GAME_TITLE } from '../../src/core/version';
import missionDef from 'virtual:mission-def';
import { bootMission } from '../../src/app/mission-boot';
import type { MissionDef } from '../../src/missions/schema';

const engine = startEngine(location.search);
const root = document.getElementById('app');
document.title = GAME_TITLE;

// Same graphics gate the normal build uses, so the renderer picks its backend and preset.
const graphics = import('../../src/core/capabilities/graphics').then((m) =>
  m.startGraphics(engine),
);
const graphicsChoice = graphics.then((g) => g.ready);
engine.addReadyGate(graphicsChoice);

// The shared mission boot loads the scene first, then the mission, so the clock does not run
// while it loads.
if (root) {
  engine.addReadyGate(
    bootMission({
      engine,
      root,
      mission: missionDef as MissionDef,
      graphics: graphicsChoice,
      search: location.search,
    }),
  );
}
