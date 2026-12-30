import { useLastActions } from '../../api/useLastActions';
import { useSets } from '../../api/queries';
import type { LogEntry } from '../../api/types';
import { Icon } from '../../components/Icon';
import { useNames } from '../../components/people';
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
  const bins = [...new Set(entry.moves.map((m) => (m.place === 'extra' ? 'In più' : sets?.find((s) => s.id === m.setId)?.binNumber ?? '–')))];
  return (
    <span className="moved">
      <span>{number(entry.moves.reduce((sum, m) => sum + m.quantity, 0))} {first.name}, {colorName(first.colorName)}</span>
      {bins.map((b) => <span key={b} className={typeof b === 'number' ? 'bin small' : 'bin small extra'}>{b}</span>)}
    </span>
  );
}
