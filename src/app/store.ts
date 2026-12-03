/** Called after every change with the new state, the previous one and the action that caused it. */
type Listener<S, A> = (next: S, prev: S, action: A) => void;

export interface Store<S, A> {
  getState(): S;
  dispatch(action: A): void;
  /** Returns a function that removes the listener. */
  subscribe(listener: Listener<S, A>): () => void;
}

/**
 * The single place where the game state changes. Rendering, the clock and autosave subscribe to
 * it. If the reducer returns the same object, the action did not apply and nobody is notified.
 */
export function createStore<S, A>(reducer: (state: S, action: A) => S, initial: S): Store<S, A> {
  let state = initial;
  const listeners = new Set<Listener<S, A>>();
  // Actions dispatched by a listener wait here until every listener has seen the current change,
  // so each listener sees every change once, in order, with the right previous state.
  const queue: A[] = [];
  let notifying = false;

  const dispatch = (action: A): void => {
    queue.push(action);
    if (notifying) return;
    notifying = true;
    try {
      for (let next = queue.shift(); next !== undefined; next = queue.shift()) {
        const prev = state;
        state = reducer(prev, next);
        if (state === prev) continue;
        for (const listener of [...listeners]) {
          if (listeners.has(listener)) listener(state, prev, next);
        }
      }
    } finally {
      notifying = false;
      queue.length = 0;
    }
  };

  return {
    getState: () => state,
    dispatch,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
}
