import { useEffect, useRef } from 'react';
import { pieceKey } from '../../api/live';
import type { SetAction } from '../../api/types';
import { Icon } from '../../components/Icon';
import { Avatar, personColor, useNames } from '../../components/people';
import { shortTime, signed } from '../../i18n/format';
import { showCard } from './usePieceCards';

export interface PersonHere { id: string; personId: number; name: string; key?: string; text: string; count?: string }

/** What each of the others is doing right now. Pressing goes to their piece. */
export function People({ people }: { people: PersonHere[] }) {
  return (
    <ul className="people">
      {people.map((p) => (
        <li key={p.id}>
          <button type="button" disabled={!p.key} onClick={() => p.key && showCard(p.key)}>
            <Avatar id={p.personId} />
            <span><b>{p.name}</b><span>{p.text}</span></span>
            {p.count && <b className="people-count">{p.count}</b>}
          </button>
        </li>
      ))}
    </ul>
  );
}

/** Many taps in a row on the same piece are one line. Undo still takes them away one at a time. */
function together(actions: SetAction[]): SetAction[] {
  const lines: SetAction[] = [];
  for (const a of actions) {
    const line = lines.at(-1);
    if (line && line.personId === a.personId && pieceKey(line) === pieceKey(a)) lines[lines.length - 1] = { ...line, quantity: line.quantity + a.quantity };
    else lines.push(a);
  }
  return lines.filter((a) => a.quantity !== 0);
}

export function LastActions({ actions, canUndo, describe, onUndo }: { actions: SetAction[]; canUndo: boolean; describe: (a: SetAction) => string; onUndo: () => void }) {
  const nameOf = useNames();
  return (
    <section className="last-actions">
      <h2>Ultime azioni</h2>
      {/* The piece keeps the focus: undoing a tap must not end its count. */}
      <button type="button" className="button small" disabled={!canUndo} onMouseDown={(e) => e.preventDefault()} onClick={onUndo}><Icon name="undo" size={18} />Annulla la mia ultima</button>
      {actions.length === 0 ? <p className="hint">Qui vedi i pezzi contati da tutti.</p> : (
        <ol>{together(actions).slice(0, 5).map((a) => (
          <li key={`${a.id}/${pieceKey(a)}`}>
            <b>{signed(a.quantity)}</b>
            <span><b style={a.personId === null ? undefined : { color: personColor(a.personId) }}>{nameOf(a.personId)}</b> {describe(a)}</span>
            <time dateTime={a.createdAt}>{shortTime(a.createdAt)}</time>
          </li>
        ))}</ol>
      )}
    </section>
  );
}

export function Toast({ text, onClose }: { text: string | null; onClose: () => void }) {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!text) return;
    const timer = setTimeout(() => close.current(), 8000);
    return () => clearTimeout(timer);
  }, [text]);
  return <div className="toast" role="alert">{text && <><Icon name="warning" /><span>{text}</span><button type="button" className="close" aria-label="Chiudi" onClick={onClose}><Icon name="close" size={20} /></button></>}</div>;
}

/** The keys to count pieces on PC. */
export const Keys = () => (
  <dl className="keys" aria-label="Tasti">
    <dt><kbd>+</kbd> <kbd>−</kbd></dt><dd>uno in più, uno in meno</dd>
    <dt><kbd>Invio</kbd></dt><dd>ci sono tutti, e avanti</dd>
    <dt><kbd>Frecce</kbd></dt><dd>spostati tra i pezzi</dd>
    <dt><kbd>Tab</kbd></dt><dd>pezzo dopo</dd>
    <dt><kbd>Ctrl</kbd> <kbd>Z</kbd></dt><dd>annulla</dd>
  </dl>
);
