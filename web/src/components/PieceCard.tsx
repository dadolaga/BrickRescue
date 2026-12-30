import { memo, type CSSProperties } from 'react';
import type { Color, Piece } from '../api/types';
import { colorName } from '../i18n/colors';
import { Icon } from './Icon';
import { Picture } from './ui';

interface Props {
  /** Identifies the card for the keyboard. */
  id: string;
  piece: Piece;
  color: Color;
  /** How many are marked, including the taps not saved yet. */
  found: number;
  /** The list of all the sets: what is found goes in the tray. */
  everywhere: boolean;
  /** First result of the search: Enter goes to it. */
  selected: boolean;
  /** The whole card is one stop of the Tab key. Otherwise its buttons are. */
  focusable: boolean;
  /** Someone else who is on this piece, or what they have just counted, in their color. */
  note: string | null;
  noteColor: string | undefined;
  /** This person has pressed "Lo cerco io". */
  claimed: boolean;
  /** Name of someone else who is looking for it: until they leave it, here it cannot be touched. */
  lockedBy: string | null;
  /** On a touch screen, the piece this person is on. On PC it is the one with the focus. */
  current: boolean;
  onAdd: (piece: Piece, delta: number | 'all', found: number) => void;
  onClaim: (piece: Piece, on: boolean) => void;
  /** Only on a touch screen. */
  onSelect: (id: string) => void;
}

/** A piece to count. On PC a card with the missing number in large type, on the phone a row. */
export const PieceCard = memo(function PieceCard({ id, piece, color, found, everywhere, selected, focusable, note, noteColor, claimed, lockedBy, current, onAdd, onClaim, onSelect }: Props) {
  const missing = Math.max(0, piece.quantity - found);
  const done = missing === 0;
  const name = `${piece.name}, ${colorName(color.name)}`;
  const locked = lockedBy !== null;
  const tab = focusable ? -1 : undefined;
  return (
    // A click selects the card, so that the keyboard can go on from there.
    <li className={`piece${done ? ' done' : ''}${selected ? ' selected' : ''}${note ? ' noted' : ''}${locked ? ' locked' : ''}${current ? ' current' : ''}`} data-key={id}
      style={note ? { '--person': noteColor } as CSSProperties : undefined}
      {...(!locked && (focusable
        ? { tabIndex: 0, 'aria-label': `${name}: ${found} su ${piece.quantity}`, onClick: (e) => e.currentTarget.focus({ preventScroll: true }) }
        : { onClick: (e) => { if (!(e.target as Element).closest('button')) onSelect(id); } }))}>
      {/* Not reachable with Tab: the "+" button does the same. */}
      <button type="button" className="piece-add" tabIndex={-1} aria-hidden="true" disabled={done || locked} onClick={() => onAdd(piece, 1, found)}>
        <Picture src={piece.imageUrl} className="piece-photo" />
      </button>
      {note && <span className="piece-note">{note}</span>}
      <div className="piece-text">
        <b>{piece.name}</b>
        <span>{colorName(color.name)}, {piece.partNum}</span>
      </div>
      <div className="piece-missing">
        <b>{done ? <Icon name="check" size={38} /> : missing}</b>
        <span>{everywhere ? (done ? 'trovati tutti' : 'da trovare') : done ? 'ci sono tutti' : missing === 1 ? `manca, su ${piece.quantity}` : `mancano, su ${piece.quantity}`}</span>
      </div>
      <div className="piece-count">
        <button type="button" className="minus" tabIndex={tab} aria-label={`Togli uno: ${name}`} disabled={found === 0 || locked} onClick={() => onAdd(piece, -1, found)}>−</button>
        <b aria-label={`${found} su ${piece.quantity}`}>{found}<span>/{piece.quantity}</span></b>
        <button type="button" className="plus" tabIndex={tab} aria-label={`Aggiungi uno: ${name}`} disabled={done || locked} onClick={() => onAdd(piece, 1, found)}>+</button>
      </div>
      <div className="piece-links">
        {(done || !locked) && <button type="button" className="piece-all" tabIndex={tab} disabled={done} onClick={() => onAdd(piece, 'all', found)}>{done ? 'Completo' : everywhere ? 'Trovati tutti' : 'Ci sono tutti'}</button>}
        {locked ? <b className="piece-claimed">Lo cerca {lockedBy}</b>
          : !done && (<button type="button" className="piece-claim" tabIndex={tab} aria-pressed={claimed} aria-label={`Lo cerco io: ${name}`} onClick={() => onClaim(piece, !claimed)}>
              {claimed && <Icon name="check" size={16} />}Lo cerco io
            </button>)}
      </div>
    </li>
  );
});
