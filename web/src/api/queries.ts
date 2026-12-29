import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { api, ApiError } from './client';
import type { SetDetails, SetExtras, SetPreviewResponse, SetStatus, SetSummary, Status } from './types';

export const useSets = () => useQuery({ queryKey: ['sets'], queryFn: () => api<SetSummary[]>('GET', '/sets') });

export function useSet(id: number) {
  const client = useQueryClient();
  return useQuery({
    queryKey: ['set', id],
    queryFn: () => api<SetDetails>('GET', `/sets/${id}`),
    // The header appears at once, with what the list already knows.
    placeholderData: () => {
      const set = client.getQueryData<SetSummary[]>(['sets'])?.find((s) => s.id === id);
      return set && { set, minifigs: 0, pieces: [], colors: [] };
    },
  });
}

export const previewQuery = (number: string) => ({
  queryKey: ['preview', number],
  queryFn: () => api<SetPreviewResponse>('GET', `/catalog/sets/${encodeURIComponent(number)}`),
  // The next free container can change at any time.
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
      for (const key of ['sets', 'set', 'preview']) void client.invalidateQueries({ queryKey: [key] });
    }
    wasRunning.current = running;
  }, [running, client]);
  return query;
}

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
    onSuccess: () => client.invalidateQueries({ queryKey: ['sets'] }),
  });
}

export function useRemoveSet() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: number) => api<void>('DELETE', `/sets/${id}`),
    onSuccess: (_, id) => {
      client.setQueryData<SetSummary[]>(['sets'], (sets) => sets?.filter((s) => s.id !== id));
      void client.invalidateQueries({ queryKey: ['sets'] });
    },
  });
}

/** Lowest container number that no set is using. The server decides, this is only what people see before saving. */
export function useFreeBin() {
  const used = new Set(useSets().data?.map((s) => s.binNumber));
  let free = 1;
  while (used.has(free)) free++;
  return free;
}

/** Puts what the server says about a set in the list and in its page. */
export function updateSet(client: QueryClient, set: Partial<SetSummary> & { id: number }) {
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
    onError: (_, __, before) => before && updateSet(client, before),
    onSuccess: (set) => updateSet(client, set),
    onSettled: () => client.invalidateQueries({ queryKey: ['sets'] }),
  });
}
