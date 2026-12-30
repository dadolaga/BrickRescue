import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';
import { api, ApiError, errorMessage, isOffline } from '../../api/client';
import { applied, applyChange, myRequests, pieceKey } from '../../api/live';
import { meStore, setMe, useMe } from '../../api/me';
import { useActions } from '../../api/queries';
import { newRequestId } from '../../api/requestId';
import { createStore, useStore } from '../../api/store';
import type { Change, PieceRef, Piece, SetAction } from '../../api/types';

/** A tap that the server has not answered yet. */
interface Pending { id: string; setId: number; piece: PieceRef; delta: number; personId: number; at: string; undoes?: string }

// Outside of the page, so that nothing is lost by going elsewhere while the network is down.
const pendingStore = createStore<Pending[]>([]);
const problemStore = createStore<{ setId: number; text: string } | null>(null);
export const usePending = () => useStore(pendingStore);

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

/**
 * Counts the pieces of a set. The number shown is what the server said plus the taps it has not answered yet:
 * it changes at once, and when a tap is refused only that one goes back.
 */
export function useCounting(setId: number) {
  const client = useQueryClient();
  const me = useMe();
  const saved = useActions(setId).data;
  const problem = useStore(problemStore);
  // The event about a change can arrive before the answer: then the change is already in the numbers.
  const pending = usePending().filter((p) => p.setId === setId && !applied.has(p.id));

  const send = useCallback((tap: Pending, path: string, body: object) => {
    problemStore.set(null);
    myRequests.add(tap.id);
    pendingStore.set([...pendingStore.get(), tap]);
    queue = queue.then(async () => {
      try {
        applyChange(client, await sendUntilAnswered(path, { requestId: tap.id, personId: tap.personId, ...body }));
      } catch (error) {
        let text = errorMessage(error);
        if (error instanceof ApiError && error.code === 'slot_taken') {
          const other = client.getQueryData<SetAction[]>(['actions', setId])?.find((a) => a.personId !== tap.personId && pieceKey(a) === pieceKey(tap.piece));
          const name = client.getQueryData<{ id: number; name: string }[]>(['people'])?.find((p) => p.id === other?.personId)?.name;
          if (name) text = `${name} ha appena completato questo pezzo. Ho aggiornato i numeri.`;
        }
        if (error instanceof ApiError && error.code === 'person_not_found' && meStore.get()?.id === tap.personId) setMe(null);
        problemStore.set({ setId, text });
        for (const key of [['set', setId], ['actions', setId], ['sets']]) void client.invalidateQueries({ queryKey: key });
      } finally {
        pendingStore.set(pendingStore.get().filter((p) => p !== tap));
      }
    });
  }, [client, setId]);

  const add = useCallback((piece: Piece, delta: number | 'all', shown: number) => {
    const expected = delta === 'all' ? piece.quantity - shown : delta;
    if (expected === 0) return;
    const { partNum, colorId, kind } = piece;
    send({ id: newRequestId(), setId, piece: { partNum, colorId, kind }, delta: expected, personId: me.id, at: new Date().toISOString() },
      `/sets/${setId}/counts`, { partNum, colorId, kind, ...(delta === 'all' ? { all: true } : { delta }) });
  }, [send, setId, me.id]);

  // Everybody's actions, the last one first, with those of this page before they are saved.
  const actions = useMemo(() => {
    const undone = new Set(pending.map((p) => p.undoes));
    const mine = pending.filter((p) => !p.undoes).reverse()
      .map((p): SetAction => ({ id: p.id, setId, personId: p.personId, ...p.piece, quantity: p.delta, createdAt: p.at }));
    return [...mine, ...(saved ?? [])].filter((a) => !undone.has(a.id));
  }, [pending, saved, setId]);

  /** The last action of this person, also when it was done on another device. */
  const last = actions.find((a) => a.personId === me.id);
  const undo = () => {
    if (!last) return;
    send({ id: newRequestId(), setId, piece: { partNum: last.partNum, colorId: last.colorId, kind: last.kind }, delta: -last.quantity, personId: me.id, at: '', undoes: last.id },
      `/operations/${last.id}/undo`, {});
  };

  return {
    pending, actions, last, add, undo,
    problem: problem?.setId === setId ? problem.text : null,
    clearProblem: useCallback(() => problemStore.set(null), []),
  };
}
