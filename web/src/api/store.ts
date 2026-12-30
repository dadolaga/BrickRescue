import { useSyncExternalStore } from 'react';

/** A value shared by the whole app that does not come from a request. */
export function createStore<T>(initial: T) {
  let value = initial;
  const listeners = new Set<() => void>();
  return {
    get: () => value,
    set(next: T) {
      if (Object.is(next, value)) return;
      value = next;
      for (const listener of [...listeners]) listener();
    },
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
  };
}

export type Store<T> = ReturnType<typeof createStore<T>>;

export const useStore = <T,>(store: Store<T>): T => useSyncExternalStore(store.subscribe, store.get);
