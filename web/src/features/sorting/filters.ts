import { createStore, useStore } from '../../api/store';
import type { Part } from '../../api/types';
import { normalize } from '../../i18n/search';

export interface Filters {
  /** Color of the bag: the buttons show it with the similar ones. */
  bag: number | null;
  /** The color being looked at, the one of the bag or a similar one. */
  color: number | null;
  text: string;
  category: string | null;
  /** `other` for the pieces without a size in the name. */
  size: string | null;
}

const none = { text: '', category: null, size: null };
const name = 'bag';
const saved = Number(localStorage.getItem(name) ?? NaN);
const bag = Number.isNaN(saved) ? null : saved;

// Outside of the pages, so that the choices stay while looking at where a piece goes.
const store = createStore<Filters>({ bag, color: bag, ...none });
export const useFilters = () => useStore(store);
export const setFilters = (change: Partial<Filters>) => store.set({ ...store.get(), ...change });

/** The bag is remembered on this device: the phone may close the page in the meantime. */
export function setBag(color: number | null) {
  if (color === null) localStorage.removeItem(name);
  else localStorage.setItem(name, String(color));
  store.set({ bag: color, color, ...none });
}

/** The color stays, because the next piece comes from the same bag. */
export const clearSearch = () => setFilters(none);

/** The first two numbers of the name: "Brick 2 x 4" is "2×4", "Slope 30° 1 x 1 x 2/3" is "1×1". */
export const sizeOf = (part: Part) => /(?:^|\s)(\d+)x(\d+)/.exec(normalize(part.name))?.slice(1).join('×') ?? 'other';

export const toFind = (p: Part) => Math.max(0, p.missing - p.tray);

/** The choices of a filter, the most common first. */
export function options(parts: Part[], of: (p: Part) => string): string[] {
  const counts = new Map<string, number>();
  for (const p of parts) counts.set(of(p), (counts.get(of(p)) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([value]) => value);
}
