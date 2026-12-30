import { useSets } from '../api/queries';
import type { SetSummary } from '../api/types';
import { setNumber } from '../i18n/format';
import { Picture } from './ui';

/** The number of a set. With several copies of the same set it also says which one, because picture and name are the same. */
export function useSetCode() {
  const sets = useSets().data;
  return (set: SetSummary) => {
    const copies = sets?.filter((s) => s.setNum === set.setNum).map((s) => s.id).sort((a, b) => a - b) ?? [];
    return copies.length > 1 ? `${setNumber(set.setNum)}, copia ${copies.indexOf(set.id) + 1}` : setNumber(set.setNum);
  };
}

/** The set a window is about. */
export function SetCard({ set }: { set: SetSummary }) {
  const code = useSetCode();
  return (
    <div className="set-card">
      <Picture src={set.imageUrl} className="set-photo" />
      <span className="set-text"><b>{set.name}</b><b className="set-code">{code(set)}</b></span>
    </div>
  );
}
