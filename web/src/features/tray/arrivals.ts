import { onOthersChange } from '../../api/live';
import { meStore } from '../../api/me';
import { createStore, useStore } from '../../api/store';
import { withMouse } from '../../components/device';
import { playChime } from './sound';

/** What the others have put in the tray since this person last looked at it. */
interface Arrivals { quantity: number; people: number[] }

const none: Arrivals = { quantity: 0, people: [] };
const store = createStore(none);
export const useArrivals = () => useStore(store);
export const clearArrivals = () => store.set(none);

let trayOpen = false;

/** While the tray is open the pieces appear in the list: no notice. */
export function openTray() {
  trayOpen = true;
  clearArrivals();
  return () => { trayOpen = false; };
}

export function startArrivals() {
  onOthersChange(({ type, personId, tray }) => {
    if (personId === null || personId === meStore.get()?.id) return;
    const moved = tray.reduce((sum, t) => sum + t.quantity, 0);
    // Pieces put away from the tray, or going back there, are not new. Those taken out by who found them no longer are.
    if (moved === 0 || (moved > 0 ? type !== 'find' : type !== 'find' && type !== 'undo')) return;
    if (!trayOpen) {
      const { quantity, people } = store.get();
      const left = quantity + moved;
      store.set(left > 0 ? { quantity: left, people: moved > 0 && !people.includes(personId) ? [...people, personId] : people } : none);
    }
    // On PC only who is looking at the tray needs it.
    if (moved > 0 && (trayOpen || !withMouse)) playChime();
  });
}
