/**
 * Player-facing performance overlay (Settings toggle later; `?perf` for now). Plain DOM,
 * updated four times a second, never intercepts input.
 */

export interface PerfSample {
  fps: number;
  frameMs: number;
  backend: string;
  preset: string;
  scale: number;
  drawCalls: number;
}

export class PerfOverlay {
  readonly element: HTMLDivElement;
  private sinceUpdate = 0;

  constructor(host: HTMLElement) {
    const el = document.createElement('div');
    el.dataset.testid = 'perf-overlay';
    el.setAttribute('aria-hidden', 'true');
    Object.assign(el.style, {
      position: 'fixed',
      top: '8px',
      left: '8px',
      zIndex: '20',
      padding: '4px 8px',
      font: '12px/1.4 ui-monospace, Consolas, monospace',
      color: '#f2ead8',
      background: 'rgba(20, 16, 12, 0.6)',
      borderRadius: '3px',
      pointerEvents: 'none',
      whiteSpace: 'pre',
    } satisfies Partial<CSSStyleDeclaration>);
    host.appendChild(el);
    this.element = el;
  }

  update(sample: PerfSample, dtSeconds: number): void {
    this.sinceUpdate += dtSeconds;
    if (this.sinceUpdate < 0.25 && this.element.textContent !== '') return;
    this.sinceUpdate = 0;
    this.element.textContent = formatPerf(sample);
  }

  dispose(): void {
    this.element.remove();
  }
}

export function formatPerf(s: PerfSample): string {
  const backend = s.backend === 'webgpu' ? 'WebGPU' : s.backend === 'webgl2' ? 'WebGL2' : s.backend;
  return `${Math.round(s.fps)} fps  ${s.frameMs.toFixed(1)} ms\n${backend}  ${s.preset}  ${Math.round(
    s.scale * 100,
  )}%  ${s.drawCalls} draws`;
}
