import { useLastActions } from '../../api/useLastActions';
import { useSets } from '../../api/queries';
import type { LogEntry } from '../../api/types';
import { Icon } from '../../components/Icon';
import { useNames } from '../../components/people';
import { Picture } from '../../components/ui';
import { colorName } from '../../i18n/colors';
import { number } from '../../i18n/format';
import { Toast } from '../check/side';

/** What has just been put away. On the phone only the last piece of this person, to undo it. */
export function Placed() {
  const { entries, last, undo, canUndo, problem, clearProblem } = useLastActions('place');
  const nameOf = useNames();
  return (
    <section className="placed">
      {last && <div className="placed-mine"><span>Ultimo: <Moved entry={last} /></span></div>}
      <button type="button" className="button small" disabled={!canUndo} onClick={() => void undo()}><Icon name="undo" size={18} />Annulla l’ultimo</button>
      {entries.length > 0 && (
        <div className="placed-all">
          <h2>Ultimi pezzi messi via</h2>
          <ul>{entries.slice(0, 5).map((e) => <li key={e.id}><b>{nameOf(e.personId)}</b><Moved entry={e} /></li>)}</ul>
        </div>
      )}
      <Toast text={problem} onClose={clearProblem} />
    </section>
  );
}

function Moved({ entry }: { entry: LogEntry }) {
  const sets = useSets().data;
  const first = entry.moves[0]!;
  const places = [...new Set(entry.moves.map((m) => m.setId))].map((id) => sets?.find((s) => s.id === id));
  return (
    <span className="moved">
      <span>{number(entry.moves.reduce((sum, m) => sum + m.quantity, 0))} {first.name}, {colorName(first.colorName)}</span>
      {places.map((set, i) => set ? <Picture key={set.id} src={set.imageUrl} className="moved-photo" label={set.name} />
        : entry.moves.some((m) => m.place === 'extra') && <span key={`extra${i}`} className="moved-extra">In più</span>)}
    </span>
  );
}
