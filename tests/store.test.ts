import { describe, expect, it, vi } from 'vitest';
import { gameTitle } from '../src/state/app';
import { Store } from '../src/state/store';

describe('Store', () => {
  it('merges patches, notifies with the previous state and unsubscribes', () => {
    const store = new Store({ a: 1, b: 'x' });
    const listener = vi.fn();
    const off = store.subscribe(listener);
    store.set({ a: 2 });
    store.set((s) => ({ a: s.a + 1 }));
    expect(store.get()).toEqual({ a: 3, b: 'x' });
    expect(listener).toHaveBeenNthCalledWith(1, { a: 2, b: 'x' }, { a: 1, b: 'x' });
    off();
    store.set({ a: 9 });
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('never mutates the previous state', () => {
    const store = new Store({ a: 1 });
    const before = store.get();
    store.set({ a: 2 });
    expect(before).toEqual({ a: 1 });
  });
});

describe('gameTitle', () => {
  it('joins the opponent and a short date', () => {
    expect(gameTitle({ opponent: '  Riverside Hawks ', gameDate: '' })).toBe('Riverside Hawks');
    expect(gameTitle({ opponent: '', gameDate: '' })).toBe('');
    expect(gameTitle({ opponent: 'Riverside', gameDate: '2026-12-05' })).toMatch(/^Riverside · \D+ ?5$|^Riverside · 5/);
  });
});
