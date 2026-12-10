import { describe, expect, it } from 'vitest';
import type { CardDef } from '../../src/missions/schema';
import {
  CardQueue,
  cardPlan,
  SCRIPTED_CARD_DEFAULT_SECONDS,
  SCRIPTED_CARD_MAX_SECONDS,
  SEGMENT_CARD_SECONDS,
  STAGE_CARD_SECONDS,
  TOAST_MS,
  ToastTimer,
} from '../../src/ui/mission/card-model';
import {
  ObjectiveBoard,
  COMPLETE_LINGER_MS,
  FAILED_LINGER_MS,
} from '../../src/ui/mission/objective-model';

const card = (name: string): CardDef => ({
  date: { start: '1775-04-18', label: 'April 18, 1775' },
  place: { name, region: 'Massachusetts Bay' },
});

describe('cardPlan', () => {
  it('uses 4 s for scripted cards by default and honours seconds', () => {
    expect(cardPlan('scripted').totalMs).toBe(SCRIPTED_CARD_DEFAULT_SECONDS * 1000);
    expect(cardPlan('scripted', { seconds: 6 }).totalMs).toBe(6000);
    expect(cardPlan('scripted', { seconds: 99 }).totalMs).toBe(SCRIPTED_CARD_MAX_SECONDS * 1000);
    expect(cardPlan('scripted', { seconds: 0 }).totalMs).toBe(1000);
    expect(cardPlan('scripted', { seconds: Number.NaN }).totalMs).toBe(4000);
  });

  it('stage and segment cards ignore seconds and use their own length', () => {
    expect(cardPlan('stage', { seconds: 9 }).totalMs).toBe(STAGE_CARD_SECONDS * 1000);
    expect(cardPlan('segment').totalMs).toBe(SEGMENT_CARD_SECONDS * 1000);
  });

  it('keeps both fades inside short cards', () => {
    const p = cardPlan('scripted', { seconds: 1 });
    expect(p.fadeInMs + p.fadeOutMs).toBeLessThan(p.totalMs);
  });
});

describe('CardQueue', () => {
  it('moves through in, hold and out and then resolves', () => {
    const q = new CardQueue();
    let done = 0;
    q.show(card('Charlestown'), 'scripted', { seconds: 4 }, () => done++);
    const plan = cardPlan('scripted', { seconds: 4 });
    expect(q.current()?.phase).toBe('in');
    q.tick(plan.fadeInMs);
    expect(q.current()?.phase).toBe('hold');
    q.tick(plan.totalMs - plan.fadeInMs - plan.fadeOutMs);
    expect(q.current()?.phase).toBe('out');
    q.tick(plan.fadeOutMs - 1);
    expect(done).toBe(0);
    q.tick(1);
    expect(done).toBe(1);
    expect(q.current()).toBeNull();
    expect(q.busy).toBe(false);
  });

  it('queues a second card and carries leftover time into it', () => {
    const q = new CardQueue();
    const order: string[] = [];
    q.show(card('A'), 'scripted', { seconds: 2 }, () => order.push('a'));
    q.show(card('B'), 'scripted', { text: 'Later.', seconds: 2 }, () => order.push('b'));
    expect(q.current()?.card.place.name).toBe('A');
    q.tick(2500);
    expect(order).toEqual(['a']);
    const cur = q.current();
    expect(cur?.card.place.name).toBe('B');
    expect(cur?.text).toBe('Later.');
    q.tick(1500);
    expect(order).toEqual(['a', 'b']);
  });

  it('a very long frame finishes a chain without hanging', () => {
    const q = new CardQueue();
    let n = 0;
    for (let i = 0; i < 3; i++) q.show(card(String(i)), 'stage', undefined, () => n++);
    q.tick(1_000_000);
    expect(n).toBe(3);
  });

  it('gives each card its own serial and clear finishes all', () => {
    const q = new CardQueue();
    let n = 0;
    q.show(card('A'), 'stage', undefined, () => n++);
    q.show(card('B'), 'stage', undefined, () => n++);
    const first = q.current()?.serial;
    q.clear();
    expect(n).toBe(2);
    q.show(card('C'), 'stage', undefined, () => n++);
    expect(q.current()?.serial).not.toBe(first);
  });
});

describe('ToastTimer', () => {
  it('shows the latest label for TOAST_MS and restarts on a new one', () => {
    const t = new ToastTimer();
    t.show('Reached the road');
    t.tick(TOAST_MS - 1);
    expect(t.label).toBe('Reached the road');
    t.show('Crossed the bridge');
    const s = t.serial;
    t.tick(TOAST_MS - 1);
    expect(t.label).toBe('Crossed the bridge');
    t.tick(1);
    expect(t.label).toBeNull();
    t.show('Crossed the bridge');
    expect(t.serial).toBeGreaterThan(s);
  });
});

describe('ObjectiveBoard', () => {
  it('lists primary first, then optional, each in first-seen order', () => {
    const b = new ObjectiveBoard();
    b.set('opt-1', 'Warn the town', 'active', true);
    b.set('p-1', 'Reach the road', 'active', false);
    b.set('p-2', 'Cross the bridge', 'active', false);
    expect(b.entries().map((e) => e.id)).toEqual(['p-1', 'p-2', 'opt-1']);
  });

  it('hides hidden objectives and removes them if they go back to hidden', () => {
    const b = new ObjectiveBoard();
    b.set('p-1', 'Reach the road', 'hidden', false);
    expect(b.entries()).toEqual([]);
    b.set('p-1', 'Reach the road', 'active', false);
    b.set('p-1', 'Reach the road', 'hidden', false);
    expect(b.entries()).toEqual([]);
  });

  it('keeps position and bumps the revision when the state changes; ignores repeats', () => {
    const b = new ObjectiveBoard();
    b.set('p-1', 'A', 'active', false);
    b.set('p-2', 'B', 'active', false);
    const v = b.version;
    b.set('p-2', 'B', 'active', false);
    expect(b.version).toBe(v);
    const r = b.entries()[1]?.revision as number;
    b.set('p-1', 'A', 'complete', false);
    expect(b.entries().map((e) => e.id)).toEqual(['p-1', 'p-2']);
    expect(b.entries()[0]?.state).toBe('complete');
    expect(b.entries()[0]?.revision).toBeGreaterThan(r);
  });

  it('drops complete and failed objectives after their linger time', () => {
    const b = new ObjectiveBoard();
    b.set('p-1', 'A', 'complete', false);
    b.set('p-2', 'B', 'failed', false);
    b.set('p-3', 'C', 'active', false);
    expect(b.busy).toBe(true);
    b.tick(COMPLETE_LINGER_MS);
    expect(b.entries().map((e) => e.id)).toEqual(['p-2', 'p-3']);
    b.tick(FAILED_LINGER_MS - COMPLETE_LINGER_MS);
    expect(b.entries().map((e) => e.id)).toEqual(['p-3']);
    expect(b.busy).toBe(false);
  });

  it('an active objective never expires', () => {
    const b = new ObjectiveBoard();
    b.set('p-1', 'A', 'active', false);
    b.tick(10 * 60_000);
    expect(b.entries().length).toBe(1);
  });
});
