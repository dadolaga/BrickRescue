import { partKey } from '../../api/live';
import { useMe } from '../../api/me';
import { createStore, useStore } from '../../api/store';
import type { TrayItem } from '../../api/types';

type Seen = Record<string, number>;
const name = 'seen';

function read(): Seen {
  try {
    return (JSON.parse(localStorage.getItem(name) ?? '{}') ?? {}) as Seen;
  } catch {
    return {};
  }
}

const store = createStore(read());

/** Pieces already looked at on this device. More of them arriving later are new again. `tray` is what is there now: the rest is forgotten. */
export function markSeen(items: TrayItem[], tray: TrayItem[]) {
  const before = store.get();
  const next: Seen = {};
  for (const item of tray) {
    const key = partKey(item);
    if (items.includes(item)) next[key] = item.lastArrival;
    else if (before[key] !== undefined) next[key] = before[key];
  }
  localStorage.setItem(name, JSON.stringify(next));
  store.set(next);
}

/** What this person has found is not new for them. */
export function useIsNew() {
  const seen = useStore(store);
  const me = useMe();
  return (item: TrayItem) => item.foundBy !== null && item.foundBy !== me.id && item.lastArrival > (seen[partKey(item)] ?? 0);
}
