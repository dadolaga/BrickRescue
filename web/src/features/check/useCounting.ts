import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useState } from 'react';
import { api, ApiError, errorMessage } from '../../api/client';
import { updateSet } from '../../api/queries';
import { newRequestId } from '../../api/requestId';
import type { OperationResponse, Piece, SetDetails } from '../../api/types';

export const pieceKey = (p: Pick<Piece, 'kind' | 'partNum' | 'colorId'>) => `${p.kind}/${p.partNum}/${p.colorId}`;

export interface Action { id: string; key: string; delta: number; label: string }
interface Pending { id: string; key: string; delta: number }

// Requests leave one at a time, in the order of the taps, even when the page changes in the meantime.
let queue: Promise<unknown> = Promise.resolve();

/**
 * Counts the pieces of a set. The number shown is what the server said plus the taps it has not answered yet:
 * it changes at once, and when a tap is refused only that one goes back.
 */
export function useCounting(setId: number) {
  const client = useQueryClient();
  const [pending, setPending] = useState<Pending[]>([]);
  const [actions, setActions] = useStoredActions(setId);
  const [problem, setProblem] = useState<string | null>(null);

  const send = useCallback((id: string, key: string, delta: number, path: string, body: object, done: (r: OperationResponse) => void, failed: (error: unknown) => void) => {
    setProblem(null);
    setPending((all) => [...all, { id, key, delta }]);
    const run = async () => {
      try {
        const response = await api<OperationResponse>('POST', path, { requestId: id, ...body });
        // An older answer still on its way must not cover these numbers.
        await client.cancelQueries({ queryKey: ['set', setId] });
        await client.cancelQueries({ queryKey: ['sets'] });
        client.setQueryData<SetDetails>(['set', setId], (d) => d && {
          ...d,
          pieces: d.pieces.map((p) => {
            const news = response.pieces.find((n) => n.setId === setId && pieceKey(n) === pieceKey(p));
            return news ? { ...p, found: news.found } : p;
          }),
        });
        for (const set of response.sets) updateSet(client, set);
        done(response);
      } catch (error) {
        failed(error);
        setProblem(error instanceof ApiError && error.status === 0 ? 'Non salvato: il server non risponde. Il numero è tornato com’era.' : errorMessage(error));
        void client.invalidateQueries({ queryKey: ['set', setId] });
        void client.invalidateQueries({ queryKey: ['sets'] });
      } finally {
        setPending((all) => all.filter((p) => p.id !== id));
      }
    };
    queue = queue.then(run);
  }, [client, setId]);

  const add = useCallback((piece: Piece, delta: number | 'all', shown: number, label: string) => {
    const id = newRequestId();
    const key = pieceKey(piece);
    const expected = delta === 'all' ? piece.quantity - shown : delta;
    if (expected === 0) return;
    setActions((all) => [{ id, key, delta: expected, label }, ...all].slice(0, 30));
    send(id, key, expected, `/sets/${setId}/counts`,
      { partNum: piece.partNum, colorId: piece.colorId, kind: piece.kind, ...(delta === 'all' ? { all: true } : { delta }) },
      (r) => setActions((all) => r.operationId === null
        ? all.filter((a) => a.id !== id)
        : all.map((a) => (a.id === id ? { ...a, delta: r.pieces[0]?.quantity ?? a.delta } : a))),
      () => setActions((all) => all.filter((a) => a.id !== id)));
  }, [send, setActions, setId]);

  const undo = useCallback(() => {
    const last = actions[0];
    if (!last) return;
    setActions((all) => all.filter((a) => a.id !== last.id));
    // When the server refuses, the action can no longer be undone. When it does not answer, it can be tried again.
    send(newRequestId(), last.key, -last.delta, `/operations/${last.id}/undo`, {}, () => {},
      (error) => { if (!(error instanceof ApiError && error.status >= 400 && error.status < 500)) setActions((all) => [last, ...all]); });
  }, [actions, send, setActions]);

  return { pending, actions, add, undo, problem, clearProblem: useCallback(() => setProblem(null), []) };
}

/** The actions done on this device, kept until the browser tab is closed. */
function useStoredActions(setId: number) {
  const name = `actions-${setId}`;
  const [actions, setActions] = useState<Action[]>(() => JSON.parse(sessionStorage.getItem(name) ?? '[]') as Action[]);
  useEffect(() => sessionStorage.setItem(name, JSON.stringify(actions)), [name, actions]);
  return [actions, setActions] as const;
}
