import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useMemo } from 'react';
import { ApiError, errorMessage } from '../../api/client';
import { applied, pieceKey } from '../../api/live';
import { useMe } from '../../api/me';
import { sendChange } from '../../api/outbox';
import { useActions, useLog } from '../../api/queries';
import { newRequestId } from '../../api/requestId';
import { createStore, useStore } from '../../api/store';
import type { LogEntry, Piece, PieceRef, SetAction } from '../../api/types';

/** Something the server has not answered yet. */
export interface Pending {
  id: string;
  setId: number | null;
  piece: PieceRef;
  delta: number;
  personId: number;
  at: string;
  undoes?: string;
  /** Only while still counting a piece for the tray: each tap, not sent yet. */
  taps?: number[];
  /** The last tap was "Trovati tutti". */
  all?: boolean;
}

// Outside of the page, so that nothing is lost by going elsewhere while the network is down.
const pendingStore = createStore<Pending[]>([]);
const draftNow = () => pendingStore.get().find((p) => p.taps);
const problemStore = createStore<{ setId: number | null; text: string } | null>(null);

/** What was put in the tray, in the form of the actions on a set. */
const foundActions = (log: LogEntry[]) => log.flatMap(({ id, personId, createdAt, moves }) =>
  moves.map(({ partNum, colorId, quantity }): SetAction => ({ id, setId: null, personId, createdAt, partNum, colorId, kind: 'normal', quantity })));

/**
 * Counts the pieces of a set or, without a set, those that go in the tray. The number shown is what the server said plus
 * the taps it has not answered yet: it changes at once, and when a tap is refused only that one goes back.
 *
 * For a set every tap is saved at once. For the tray the taps stay here while the person is on the piece, and `settle` sends
 * them together: who puts the pieces away must see only what is really in the tray.
 */
export function useCounting(setId: number | null) {
  const client = useQueryClient();
  const me = useMe();
  const setActions = useActions(setId).data;
  const log = useLog('find', setId === null).data;
  const saved = useMemo(() => (setId === null ? foundActions(log ?? []) : setActions ?? []), [setId, log, setActions]);
  const problem = useStore(problemStore);
  // The event about a change can arrive before the answer: then the change is already in the numbers.
  const pending = useStore(pendingStore).filter((p) => p.setId === setId && !applied.has(p.id));

  const send = useCallback(async (tap: Pending, path: string, body: object) => {
    problemStore.set(null);
    pendingStore.set([...pendingStore.get().filter((p) => p.id !== tap.id), tap]);
    try {
      await sendChange(client, path, body, tap.id, tap.personId);
    } catch (error) {
      let text = errorMessage(error);
      if (error instanceof ApiError && error.code === 'slot_taken') {
        const actions = setId === null ? foundActions(client.getQueryData<LogEntry[]>(['log', 'find']) ?? []) : client.getQueryData<SetAction[]>(['actions', setId]);
        const other = actions?.find((a) => a.personId !== tap.personId && pieceKey(a) === pieceKey(tap.piece));
        const name = client.getQueryData<{ id: number; name: string }[]>(['people'])?.find((p) => p.id === other?.personId)?.name;
        if (name) text = `${name} ha appena completato questo pezzo. Ho aggiornato i numeri.`;
      }
      problemStore.set({ setId, text });
      for (const key of setId === null ? [['parts'], ['tray'], ['log']] : [['set', setId], ['actions', setId], ['sets']]) void client.invalidateQueries({ queryKey: key });
    } finally {
      pendingStore.set(pendingStore.get().filter((p) => p !== tap));
    }
  }, [client, setId]);

  /** The piece being counted goes in the tray. */
  const settle = useCallback(() => {
    const draft = setId === null ? draftNow() : undefined;
    if (!draft) return;
    const { taps: _, all, ...tap } = draft;
    if (tap.delta === 0) return pendingStore.set(pendingStore.get().filter((p) => p !== draft));
    const { partNum, colorId } = tap.piece;
    void send(tap, '/tray/items', { partNum, colorId, ...(all ? { all: true } : { delta: tap.delta }) });
  }, [send, setId]);

  const add = useCallback((piece: Piece, delta: number | 'all', shown: number) => {
    const expected = delta === 'all' ? piece.quantity - shown : delta;
    if (expected === 0) return;
    const { partNum, colorId, kind } = piece;
    const tap: Pending = { id: newRequestId(), setId, piece: { partNum, colorId, kind }, delta: expected, personId: me.id, at: new Date().toISOString() };
    if (setId !== null) return void send(tap, `/sets/${setId}/counts`, { partNum, colorId, kind, ...(delta === 'all' ? { all: true } : { delta }) });

    problemStore.set(null);
    if (draftNow() && pieceKey(draftNow()!.piece) !== pieceKey(piece)) settle();
    const draft = draftNow();
    const next = { ...(draft ?? tap), delta: (draft?.delta ?? 0) + expected, taps: [...(draft?.taps ?? []), expected], all: delta === 'all' };
    pendingStore.set([...pendingStore.get().filter((p) => p !== draft), next]);
  }, [send, settle, setId, me.id]);

  // Everybody's actions, the last one first, with those of this page before they are saved.
  const actions = useMemo(() => {
    const undone = new Set(pending.map((p) => p.undoes));
    const mine = pending.filter((p) => !p.undoes).reverse()
      .map((p): SetAction => ({ id: p.id, setId, personId: p.personId, ...p.piece, quantity: p.delta, createdAt: p.at }));
    return [...mine, ...saved].filter((a) => !undone.has(a.id));
  }, [pending, saved, setId]);

  /** The last action of this person, also when it was done on another device. */
  const last = actions.find((a) => a.personId === me.id);
  const undo = () => {
    if (!last) return;
    const draft = setId === null ? draftNow() : undefined;
    if (draft) {
      // Still counting: only the last tap goes away, and nobody else has seen it.
      const taps = draft.taps!.slice(0, -1);
      const rest = pendingStore.get().filter((p) => p !== draft);
      return pendingStore.set(taps.length === 0 ? rest : [...rest, { ...draft, taps, delta: taps.reduce((sum, n) => sum + n, 0), all: false }]);
    }
    void send({ id: newRequestId(), setId, piece: { partNum: last.partNum, colorId: last.colorId, kind: last.kind }, delta: -last.quantity, personId: me.id, at: '', undoes: last.id },
      `/operations/${last.id}/undo`, {});
  };

  return {
    pending, actions, last, add, undo, settle,
    /** The piece being counted for the tray. */
    draft: pending.find((p) => p.taps),
    problem: problem && problem.setId === setId ? problem.text : null,
    clearProblem: useCallback(() => problemStore.set(null), []),
  };
}

export type Counting = ReturnType<typeof useCounting>;
