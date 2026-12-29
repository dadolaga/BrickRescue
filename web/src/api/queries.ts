import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { api, ApiError } from './client';
import type { SetDetails, SetPreviewResponse, SetStatus, SetSummary, Status } from './types';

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

export const usePreview = (number: string) =>
  useQuery({
    queryKey: ['preview', number],
    queryFn: () => api<SetPreviewResponse>('GET', `/catalog/sets/${encodeURIComponent(number)}`),
    enabled: number !== '',
    // The next free container can change at any time.
    staleTime: 0,
  });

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

/** Changes the status at once, then puts it back if the server refuses. */
export function useChangeStatus(id: number) {
  const client = useQueryClient();
  const update = (change: Partial<SetSummary>) => {
    client.setQueryData<SetSummary[]>(['sets'], (sets) => sets?.map((s) => (s.id === id ? { ...s, ...change } : s)));
    client.setQueryData<SetDetails>(['set', id], (d) => d && { ...d, set: { ...d.set, ...change } });
  };
  return useMutation({
    mutationFn: (status: SetStatus) => api<SetSummary>('PATCH', `/sets/${id}`, { status }),
    onMutate: async (status) => {
      await Promise.all([client.cancelQueries({ queryKey: ['sets'] }), client.cancelQueries({ queryKey: ['set', id] })]);
      const before = client.getQueryData<SetDetails>(['set', id])?.set;
      const used = new Set(client.getQueryData<SetSummary[]>(['sets'])?.map((s) => s.binNumber));
      let free = 1;
      while (used.has(free)) free++;
      update({ status, binNumber: status === 'to_sort' ? free : null });
      return before;
    },
    onError: (_, __, before) => before && update({ status: before.status, binNumber: before.binNumber }),
    onSuccess: (set) => update({ status: set.status, binNumber: set.binNumber }),
    onSettled: () => client.invalidateQueries({ queryKey: ['sets'] }),
  });
}
