import type { QueryClient } from '@tanstack/react-query';
import { api, ApiError, isOffline } from './client';
import { applyChange, myRequests } from './live';
import { meStore, setMe } from './me';
import { newRequestId } from './requestId';
import { createStore, useStore } from './store';
import type { Change } from './types';

const waitingStore = createStore(0);
/** How many changes the server has not answered yet. */
export const useWaiting = () => useStore(waitingStore);

// Requests leave one at a time, in the order of the taps.
let queue: Promise<unknown> = Promise.resolve();

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** When the server does not answer it asks again, with the same `requestId`: the server never saves it twice. */
async function sendUntilAnswered(path: string, body: object): Promise<Change> {
  for (;;) {
    try {
      return await api<Change>('POST', path, body);
    } catch (error) {
      if (!isOffline(error)) throw error;
      await wait(2000);
    }
  }
}

/** Saves a change to the pieces and puts it on screen. It fails only when the server refuses. */
export function sendChange(client: QueryClient, path: string, body: object, id = newRequestId(), personId = meStore.get()!.id): Promise<Change> {
  myRequests.add(id);
  waitingStore.set(waitingStore.get() + 1);
  const sent = queue.then(async () => {
    try {
      const change = await sendUntilAnswered(path, { requestId: id, personId, ...body });
      applyChange(client, change);
      return change;
    } catch (error) {
      if (error instanceof ApiError && error.code === 'person_not_found' && meStore.get()?.id === personId) setMe(null);
      throw error;
    } finally {
      waitingStore.set(waitingStore.get() - 1);
    }
  });
  queue = sent.catch(() => {});
  return sent;
}
