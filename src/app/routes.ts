/**
 * The page's routes, a lazy chunk loaded from src/main.ts so the main chunk stays small:
 *   `?scene=test`   the renderer test scene with physics and a first-person player;
 *   otherwise       the title screen and mission select, or `?mission=<id>` straight in;
 *   `?test=1`       also the mission host commands for automated playthroughs (`__game.mission`).
 * Resolves when every part it started is ready (the engine's `ready()` waits for it).
 */
import type { GraphicsService } from '../core/capabilities/graphics';
import type { Engine } from '../core/engine';

export function startRoutes(
  engine: Engine,
  root: HTMLElement | null,
  graphics: Promise<GraphicsService>,
): Promise<unknown> {
  const choice = graphics.then((g) => g.ready);
  const parts: Array<Promise<unknown>> = [];
  if (root && engine.flags.scene === 'test') {
    parts.push(
      Promise.all([choice, import('../gameplay/player/test-scene')]).then(([c, m]) =>
        m.startPlayerTestScene(engine, root, c),
      ),
    );
  }
  parts.push(import('./main-app').then((m) => m.startMainApp(engine, root, choice, graphics)));
  if (engine.flags.test) {
    parts.push(
      import('../gameplay/mission/commands').then((m) => m.registerMissionCommands(engine)),
    );
  }
  return Promise.all(parts);
}
