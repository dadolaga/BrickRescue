import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { api, ApiError } from './client';
import { applyChange, catchUp, logs, type LogName } from './live';
import { useMe } from './me';
import type { Change, Claim, LogEntry, MissingList, PartList, Person, PieceRef, SetAction, SetDetails, SetExtras, SetPreviewResponse, SetStatus, SetSummary, Status, TrayItem } from './types';

export const useSets = () => useQuery({ queryKey: ['sets'], queryFn: async () => catchUp.sets(await api<SetSummary[]>('GET', '/sets')) });

export function useSet(id: number) {
  const client = useQueryClient();
  return useQuery({
    queryKey: ['set', id],
    queryFn: async () => catchUp.details(await api<SetDetails>('GET', `/sets/${id}`)),
    // The header appears at once, with what the list already knows.
    placeholderData: () => {
      const set = client.getQueryData<SetSummary[]>(['sets'])?.find((s) => s.id === id);
      return set && { set, minifigs: 0, pieces: [], colors: [] };
    },
  });
}

/** The last things done to a set by everybody, without what has been undone. */
export const useActions = (setId: number | null) => useQuery({
  queryKey: ['actions', setId],
  queryFn: async () => catchUp.actions(await api<SetAction[]>('GET', `/sets/${setId}/actions`), setId!),
  enabled: setId !== null,
});

/** The pieces of all the sets to be sorted, with their colors. */
export const useParts = () => useQuery({ queryKey: ['parts'], queryFn: async () => catchUp.parts(await api<PartList>('GET', '/parts')) });

export const useTray = () => useQuery({ queryKey: ['tray'], queryFn: () => api<TrayItem[]>('GET', '/tray') });

/** The last things done by everybody by sorting, searching or with the tray. */
export const useLog = (name: LogName, enabled = true) => useQuery({
  queryKey: ['log', name],
  queryFn: async () => catchUp.log(await api<LogEntry[]>('GET', `/actions?${logs[name].map((t) => `type=${t}`).join('&')}`), name),
  enabled,
});

/** The missing pieces of one set, or of all those to be sorted. */
export const useMissing = (setId: number | null) => useQuery({
  queryKey: ['missing', setId],
  queryFn: () => api<MissingList>('GET', `/missing${setId === null ? '' : `?setId=${setId}`}`),
});

export const usePeople = () => useQuery({ queryKey: ['people'], queryFn: () => api<Person[]>('GET', '/people') });

export function useAddPerson() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (name: string) => api<Person>('POST', '/people', { name }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['people'] }),
  });
}

/** They expire on their own, so they are asked again from time to time. */
export const useClaims = () => useQuery({ queryKey: ['claims'], queryFn: () => api<Claim[]>('GET', '/claims'), refetchInterval: 60_000 });

/** "Lo cerco io", on and off. Without a set, it is the list of all the sets. */
export function useClaim(setId: number | null) {
  const client = useQueryClient();
  const me = useMe();
  const mine = (c: Claim, piece: PieceRef) => c.personId === me.id && c.setId === setId && c.partNum === piece.partNum && c.colorId === piece.colorId;
  return useMutation({
    scope: { id: 'claims' },
    mutationFn: async ({ piece, on }: { piece: PieceRef; on: boolean }) => {
      if (on) return void await api('PUT', '/claims', { personId: me.id, setId, partNum: piece.partNum, colorId: piece.colorId });
      const claim = (await api<Claim[]>('GET', '/claims')).find((c) => mine(c, piece));
      if (claim) await api('DELETE', `/claims/${claim.id}`);
    },
    onMutate: async ({ piece, on }) => {
      await client.cancelQueries({ queryKey: ['claims'] });
      client.setQueryData<Claim[]>(['claims'], (claims = []) => [
        ...claims.filter((c) => !mine(c, piece)),
        ...(on ? [{ id: 0, personId: me.id, setId, partNum: piece.partNum, colorId: piece.colorId }] : []),
      ]);
    },
    onSettled: () => client.invalidateQueries({ queryKey: ['claims'] }),
  });
}

export const previewQuery = (number: string) => ({
  queryKey: ['preview', number],
  queryFn: () => api<SetPreviewResponse>('GET', `/catalog/sets/${encodeURIComponent(number)}`),
  // Someone else may add a copy at any time.
  staleTime: 0,
});

export const usePreview = (number: string) => useQuery({ ...previewQuery(number), enabled: number !== '' });

/** State of the server. While the catalog is being imported it is asked every second. */
export function useStatus() {
  const client = useQueryClient();
  const query = useQuery({
    queryKey: ['status'],
    queryFn: () => api<Status>('GET', '/status'),
    refetchInterval: (q) => (q.state.data?.import.running ? 1000 : 30_000),
  });

  const running = query.data?.import.running ?? false;
  const wasRunning = useRef(false);
  useEffect(() => {
    if (wasRunning.current && !running) {
      for (const key of ['sets', 'set', 'preview', 'parts', 'tray', 'missing']) void client.invalidateQueries({ queryKey: [key] });
    }
    wasRunning.current = running;
  }, [running, client]);
  return query;
}

/** Asked only by the page that shows it: it goes out to the service every time. */
export const useRecognitionStatus = () => useQuery({
  queryKey: ['recognition-status'],
  queryFn: () => api<{ available: boolean }>('GET', '/recognitions/status'),
  staleTime: 30_000,
  refetchInterval: 60_000,
});

export function useStartImport() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => api('POST', '/catalog/import').catch((e: unknown) => {
      // Someone else has just started it: show that one.
      if (!(e instanceof ApiError && e.code === 'import_running')) throw e;
    }),
    onSuccess: () => client.invalidateQueries({ queryKey: ['status'] }),
  });
}

export function useAddSet() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (set: { setNum: string; status: SetStatus }) => api<SetSummary>('POST', '/sets', set),
    onSuccess: (set) => applyChange(client, setChange(set)),
  });
}

export function useRemoveSet() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api<void>('DELETE', `/sets/${id}`),
    onSuccess: (_, id) => {
      client.setQueryData<SetSummary[]>(['sets'], (sets) => sets?.filter((s) => s.id !== id));
      for (const key of ['sets', 'parts', 'tray', 'missing']) void client.invalidateQueries({ queryKey: [key] });
    },
  });
}

/** Lowest order number that no set is using. The server decides, this only keeps the set in its place until it answers. */
function useFreeBin() {
  const used = new Set(useSets().data?.map((s) => s.binNumber));
  let free = 1;
  while (used.has(free)) free++;
  return free;
}

const setChange = (set: SetSummary): Change =>
  ({ revision: set.revision, operationId: null, type: null, personId: null, undoneOperationId: null, removedSetId: null, pieces: [], sets: [set], tray: [], parts: [], actions: [], log: null });

/** Puts what is expected from the server in the list and in the page of a set. */
function updateSet(client: QueryClient, set: Partial<SetSummary> & { id: number }) {
  client.setQueryData<SetSummary[]>(['sets'], (sets) => sets?.map((s) => (s.id === set.id ? { ...s, ...set } : s)));
  client.setQueryData<SetDetails>(['set', set.id], (d) => d && { ...d, set: { ...d.set, ...set } });
}

/** Changes status and checkboxes at once, then puts them back if the server refuses. */
export function useChangeSet(id: number) {
  const client = useQueryClient();
  const freeBin = useFreeBin();
  return useMutation({
    mutationFn: (change: Partial<SetExtras> & { status?: SetStatus }) => api<SetSummary>('PATCH', `/sets/${id}`, change),
    // One at a time: quick taps on the checkboxes must arrive in order.
    scope: { id: `set-${id}` },
    onMutate: async (change) => {
      await Promise.all([client.cancelQueries({ queryKey: ['sets'] }), client.cancelQueries({ queryKey: ['set', id] })]);
      const before = client.getQueryData<SetSummary[]>(['sets'])?.find((s) => s.id === id);
      const bin = before && change.status && change.status !== before.status ? { binNumber: change.status === 'built' ? null : freeBin } : {};
      updateSet(client, { id, ...change, ...bin });
      return before;
    },
    // Only what was changed here goes back: in the meantime others may have counted.
    onError: (_, change, before) => {
      if (before) updateSet(client, { id, binNumber: before.binNumber, ...Object.fromEntries((Object.keys(change) as (keyof typeof change)[]).map((k) => [k, before[k]])) });
    },
    onSuccess: (set) => applyChange(client, setChange(set)),
    onSettled: () => client.invalidateQueries({ queryKey: ['sets'] }),
  });
}
