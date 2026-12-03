import './styles/main.css';
import { GAME_TITLE, versionLabel } from './core/version';

// Placeholder boot screen. Replaced by the 3D title screen in the vertical slice.
function boot(root: HTMLElement): void {
  document.title = GAME_TITLE;
  root.innerHTML = `
    <main class="boot">
      <h1 class="wordmark">${GAME_TITLE}</h1>
      <p class="tagline">1740s to 1783</p>
    </main>
    <footer class="version-footer" data-testid="version">${versionLabel()}</footer>
  `;
}

const root = document.getElementById('app');
if (root) boot(root);
