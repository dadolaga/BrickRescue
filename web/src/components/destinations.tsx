import { useSets } from '../api/queries';
import type { Allocation, SetSummary, Suggestion } from '../api/types';

/** A container and how many pieces go there. Spares go in the same one as the others of their set. */
export interface Destination { set: SetSummary | null; quantity: number; spares: number }

export function useDestinations() {
  const sets = useSets().data;
  return (allocations: Allocation[]): Destination[] => {
    const result: (Destination & { setId: number | null })[] = [];
    for (const { setId, kind, quantity } of allocations) {
      const spares = kind === 'spare' ? quantity : 0;
      const same = result.find((d) => d.setId === setId);
      if (same) {
        same.quantity += quantity;
        same.spares += spares;
      } else result.push({ setId, set: sets?.find((s) => s.id === setId) ?? null, quantity, spares });
    }
    return result;
  };
}

/** Everything that has to be saved, once the person has said which minifigure the last pieces are for. `null` is "In più". */
export function withChoice({ allocations, toChoose, choices }: Suggestion, setId: number | null): Allocation[] {
  if (toChoose === 0) return allocations;
  const inSet = choices.find((c) => c.setId === setId)?.quantity ?? 0;
  return [
    ...allocations,
    ...(inSet > 0 ? [{ place: 'bin', setId, kind: 'minifig', quantity: inSet } as const] : []),
    ...(toChoose > inSet ? [{ place: 'extra', setId: null, kind: 'normal', quantity: toChoose - inSet } as const] : []),
  ];
}
