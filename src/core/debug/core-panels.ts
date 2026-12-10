import type { Engine } from '../engine';
import { entityCount } from '../ecs/world';

/** Built-in panels for the loop, time channels, events and the ECS world. */
export function registerCoreDebugPanels(engine: Engine): void {
  engine.debug.register('Loop', (ui) => {
    ui.number('fps', () => Math.round(engine.stats.fps));
    ui.number('frame ms', () => Math.round(engine.stats.frameMs * 10) / 10);
    ui.number('steps this frame', () => engine.stats.stepsLastFrame);
    ui.number('total steps', () => engine.loop.totalSteps);
    ui.number('dropped s', () => Math.round(engine.loop.droppedSeconds * 1000) / 1000);
    ui.number('alpha', () => Math.round(engine.stats.alpha * 100) / 100);
  });

  engine.debug.register('Time', (ui) => {
    ui.number('sim scale', () => Math.round(engine.time.simScale * 1000) / 1000);
    ui.number(
      'speed override',
      () => engine.time.scaleOverride ?? 1,
      (v) => engine.time.setScaleOverride(Math.abs(v - 1) < 1e-3 ? null : v),
      { min: 0, max: 2, step: 0.05 },
    );
    ui.toggle(
      'paused',
      () => engine.time.isPaused,
      (v) => engine.setPaused(v),
    );
    ui.toggle(
      'choice freeze',
      () => engine.time.choiceFrozen,
      (v) => engine.setChoiceFreeze(v),
    );
    ui.button('step once', () => engine.step(1));
  });

  engine.debug.register('Events', (ui) => {
    ui.number('delivered', () => engine.bus.deliveredCount);
    ui.text('last', () =>
      engine.bus
        .recent()
        .slice(-4)
        .map((e) => e.type)
        .join(', '),
    );
  });

  engine.debug.register('World', (ui) => {
    ui.number('entities', () => entityCount(engine.world));
    ui.text('seed', () => engine.flags.seed);
  });
}
