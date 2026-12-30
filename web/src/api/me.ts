import { createStore, useStore } from './store';
import type { Person } from './types';

const name = 'person';

function read(): Person | null {
  try {
    return JSON.parse(localStorage.getItem(name) ?? 'null') as Person | null;
  } catch {
    return null;
  }
}

/** Who is using this device. It is remembered until someone changes it. */
export const meStore = createStore(read());

export function setMe(person: Person | null) {
  if (person) localStorage.setItem(name, JSON.stringify(person));
  else localStorage.removeItem(name);
  meStore.set(person);
}

/** Only for what is shown after the name has been chosen. */
export const useMe = () => useStore(meStore)!;
