import type { Engine } from '../../core/engine';
import type { MissionHost } from './mission-host';
import { simHolds } from './sim-hold';

const LAST_EVENTS = 20;

function list(record: Record<string, unknown>): string {
  const parts = Object.entries(record).map(([k, v]) =>
    typeof v === 'number' ? `${k}=${Math.round(v * 100) / 100}` : `${k}=${String(v)}`,
  );
  return parts.length === 0 ? '-' : parts.join(', ');
}

/** "Mission" debug panel: state, flags, objectives, timers and the last 20 log entries. */
export function registerMissionPanel(engine: Engine, host: MissionHost): () => void {
  return engine.debug.register('Mission', (ui) => {
    const rt = host.runtime;
    ui.text('mission', () => rt.def.id);
    ui.text('phase', () => {
      const s = rt.summary();
      return `${s.phase} | stage ${s.stage} | role ${s.segment}`;
    });
    ui.number('clock s', () => Math.round(rt.elapsedSeconds * 10) / 10);
    ui.toggle(
      'clock running',
      () => rt.clockRunning,
      () => {},
    );
    ui.text(
      'reveal hold / sim holds',
      () =>
        `${host.awaitingReveal ? 'held until revealed' : 'released'} / ${simHolds(engine).join(', ') || '-'}`,
    );
    ui.button('reveal now', () => host.reveal());
    ui.text('holds / choice', () => {
      const s = rt.summary();
      return `${s.holds} | ${s.choice ?? '-'} (+${s.queuedChoices} queued) | ${s.threads} lists`;
    });
    ui.text('input locks', () => {
      const c = engine.controls.view();
      const on = (['move', 'fire', 'interact', 'look', 'pointer'] as const).filter((k) => c[k]);
      return `${on.join(' ') || 'free'} | ${c.sources.join(', ') || '-'}`;
    });
    ui.number('tick us', () => Math.round(host.tickMs * 10000) / 10);
    ui.text('outcome', () => {
      const r = rt.result;
      return r ? `${r.outcome} ${r.kind}${r.grade ? ` ${r.grade} (${r.score})` : ''}` : '-';
    });

    const state = ui.folder('State');
    state.text('flags', () => list(rt.state().flags));
    state.text('objectives', () => list(rt.state().objectives));
    state.text('timers', () => list(rt.state().timers));
    state.text('stats', () => list(rt.state().stats));
    // ADR 0015: what `boatLow` reads (the last boatState), and whether the boat chunk is in.
    state.text('boat', () => {
      const b = rt.state().facts.boat;
      const chunk = host.boatReady ? (host.boatLoaded ? 'loaded' : 'loading') : 'not used';
      return `${b?.aboard ? `aboard ${b.gear}${b.low ? ' low' : ''}` : 'ashore'} | ${chunk}`;
    });
    // E-11a: who is spotting the player (the `spotted` condition), and the NPC chunk.
    state.text('npc', () => {
      const spotted = rt.state().facts.spotted ?? [];
      const chunk = host.npcReady ? (host.npcLoaded ? 'loaded' : 'loading') : 'not used';
      return `spotted by ${spotted.join(', ') || '-'} | detections ${rt.state().stats.detections} | ${chunk}`;
    });
    // E-10: what `playerMounted` reads, and whether the horse chunk is in.
    state.text('horse', () => {
      const mounted = rt.state().facts.mounted;
      const chunk = host.horseReady ? (host.horseLoaded ? 'loaded' : 'loading') : 'not used';
      return `${mounted ? 'mounted' : 'on foot'} | losses ${rt.state().stats.losses} | ${chunk}`;
    });

    // E-27: the player's body and outfit (a `sex: 'choice'` role resolved).
    state.text('look', () => {
      const l = host.look;
      return `${l.sex}${l.chosen ? ' (picked)' : ''} | ${l.outfit} | arms ${l.arms}`;
    });
    state.button('pick the other body', () =>
      host.setSex(host.look.sex === 'male' ? 'female' : 'male'),
    );

    const events = ui.folder(`Last ${LAST_EVENTS}`);
    for (let i = 0; i < LAST_EVENTS; i++) {
      events.text(`${i + 1}`, () => {
        const entries = rt.recentLog();
        const e = entries[entries.length - 1 - i];
        return e ? `${e.t}s ${e.kind}: ${e.text}` : '';
      });
    }

    const stub = host.stub;
    if (stub) {
      const s = ui.folder('Stub world');
      s.text('choice', () => {
        const c = stub.choice;
        return c ? `${c.node}: ${c.options.join(' / ')}` : '-';
      });
      s.button('hesitate', () => stub.choose(null));
      for (let i = 0; i < 4; i++) {
        s.button(`option ${i + 1}`, () => {
          const c = stub.choice;
          if (c && c.options[i]) stub.choose(c.options[i] as string);
        });
      }
      s.text('pending', () => stub.pendingJobs.join(', ') || '-');
      s.text('last call', () => stub.calls().at(-1) ?? '-');
    }
    ui.button('restore last checkpoint', () => {
      const cp = rt.lastCheckpoint;
      if (cp) rt.restore(cp);
    });
  });
}
