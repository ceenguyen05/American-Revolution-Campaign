import './styles/main.css';
import { registerDifficulty } from './core/difficulty';
import { startEngine } from './core/engine';
import { GAME_TITLE } from './core/version';
import { startServiceWorker } from './ui/sw/register';

document.title = GAME_TITLE;
const root = document.getElementById('app');
const engine = startEngine(location.search);
// Offline app shell. Production only, never under ?test=1; the title screen can subscribe
// to `getServiceWorker().onUpdateAvailable` to offer a reload.
startServiceWorker(engine);
// Capability detection + preset pick, after the first paint (lazy chunk; cheap: one adapter
// request and one throwaway context). The gate makes the test hook's ready() wait for it.
// The Settings screen gets the service from `graphics`.
registerDifficulty(engine);
const graphics = import('./core/capabilities/graphics').then((m) => m.startGraphics(engine));
const graphicsChoice = graphics.then((g) => g.ready);
engine.addReadyGate(graphicsChoice);
// Routes (lazy): the development scene, the title screen or `?mission=<id>`, and the mission
// commands in test mode. See src/app/routes.ts.
engine.addReadyGate(import('./app/routes').then((m) => m.startRoutes(engine, root, graphics)));
