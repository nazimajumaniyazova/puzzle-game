import { describe, expect, it, vi } from 'vitest';

import { createStore } from './store';

type Action = { readonly type: 'add'; readonly by: number } | { readonly type: 'noop' };

const counter = (state: number, action: Action): number =>
  action.type === 'add' ? state + action.by : state;

describe('createStore', () => {
  it('applies actions through the reducer', () => {
    const store = createStore(counter, 0);
    store.dispatch({ type: 'add', by: 2 });
    store.dispatch({ type: 'add', by: 3 });
    expect(store.getState()).toBe(5);
  });

  it('tells subscribers the next state, the previous state and the action', () => {
    const store = createStore(counter, 1);
    const listener = vi.fn();
    store.subscribe(listener);
    const action = { type: 'add', by: 1 } as const;
    store.dispatch(action);
    expect(listener).toHaveBeenCalledExactlyOnceWith(2, 1, action);
  });

  // The core returns the same object when an action does not apply, so nothing needs to redraw
  // or save.
  it('does not notify when the reducer returns the same state', () => {
    const store = createStore(counter, 1);
    const listener = vi.fn();
    store.subscribe(listener);
    store.dispatch({ type: 'noop' });
    expect(listener).not.toHaveBeenCalled();
  });

  it('stops notifying after unsubscribe', () => {
    const store = createStore(counter, 0);
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    unsubscribe();
    store.dispatch({ type: 'add', by: 1 });
    expect(listener).not.toHaveBeenCalled();
  });

  // An effect may dispatch from a listener (the clock pauses a game it sees). Every listener must
  // still see each change once and in order, never a "previous" state that is out of date.
  it('runs an action dispatched by a listener after all listeners saw the current one', () => {
    const store = createStore(counter, 0);
    const seen: string[] = [];
    store.subscribe((next, prev) => {
      seen.push(`a ${String(prev)}→${String(next)}`);
      if (next === 1) store.dispatch({ type: 'add', by: 10 });
    });
    store.subscribe((next, prev) => seen.push(`b ${String(prev)}→${String(next)}`));
    store.dispatch({ type: 'add', by: 1 });
    expect(seen).toEqual(['a 0→1', 'b 0→1', 'a 1→11', 'b 1→11']);
    expect(store.getState()).toBe(11);
  });

  it('never calls a listener after it was unsubscribed, even during a notification', () => {
    const store = createStore(counter, 0);
    const second = vi.fn();
    let unsubscribeSecond = (): void => undefined;
    store.subscribe(() => {
      unsubscribeSecond();
    });
    unsubscribeSecond = store.subscribe(second);
    store.dispatch({ type: 'add', by: 1 });
    store.dispatch({ type: 'add', by: 1 });
    expect(second).not.toHaveBeenCalled();
  });
});
