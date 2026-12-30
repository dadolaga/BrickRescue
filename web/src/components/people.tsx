import { useOthers } from '../api/live';
import { useMe } from '../api/me';
import { usePeople } from '../api/queries';
import type { Person } from '../api/types';

// Dark enough for white letters, and different from the blue of what is selected.
const colors = ['#8a2f9c', '#b4460f', '#1d7f4a', '#a8231a', '#00707a', '#6b4e16', '#b01868', '#4a4fb5'];
export const personColor = (id: number) => colors[id % colors.length]!;

/** Names by id. This person is "Tu", which happens when they use two devices. */
export function useNames() {
  const people = usePeople().data;
  const me = useMe();
  return (id: number | null) => (id === me.id ? 'Tu' : people?.find((p) => p.id === id)?.name ?? 'Qualcuno');
}

export function Avatar({ id, size = 32 }: { id: number; size?: number }) {
  const name = usePeople().data?.find((p) => p.id === id)?.name ?? '';
  return (
    <span className="avatar" aria-hidden="true" style={{ background: personColor(id), width: size, height: size, fontSize: size * 0.45 }}>
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

/** Who is on a set right now, besides this page. */
export function SetPeople({ setId }: { setId: number }) {
  const people = usePeople().data;
  const ids = [...new Set(useOthers().filter((p) => p.setId === setId).map((p) => p.personId))];
  const here = ids.map((id) => people?.find((p) => p.id === id)).filter((p): p is Person => p !== undefined);
  if (here.length === 0) return null;
  const names = here.map((p) => p.name).join(', ');
  return (
    <span className="set-people" title={`${names}: su questo set adesso`}>
      {here.map((p) => <Avatar key={p.id} id={p.id} size={28} />)}
      <span className="visually-hidden">{names} su questo set adesso</span>
    </span>
  );
}
