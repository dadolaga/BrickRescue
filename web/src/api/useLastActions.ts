import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { errorMessage } from './client';
import type { LogName } from './live';
import { useMe } from './me';
import { sendChange } from './outbox';
import { useLog } from './queries';

/** What everybody did last, and the undo of the last thing this person did, also on another device. */
export function useLastActions(name: LogName) {
  const client = useQueryClient();
  const me = useMe();
  const entries = useLog(name).data ?? [];
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const last = entries.find((e) => e.personId === me.id);
  const undo = async () => {
    if (!last || busy) return;
    setBusy(true);
    setProblem(null);
    try {
      await sendChange(client, `/operations/${last.id}/undo`, {});
    } catch (error) {
      setProblem(errorMessage(error));
      for (const key of ['log', 'parts', 'tray', 'sets']) void client.invalidateQueries({ queryKey: [key] });
    }
    setBusy(false);
  };
  return { entries, last, undo, canUndo: !!last && !busy, problem, clearProblem: () => setProblem(null) };
}
