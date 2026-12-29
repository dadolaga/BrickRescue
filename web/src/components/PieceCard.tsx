import { memo } from 'react';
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
  allLabel: string;
  /** First result of the search: Enter goes to it. */
  selected: boolean;
  /** The whole card is one stop of the Tab key. Otherwise its buttons are. */
  focusable: boolean;
  onAdd: (piece: Piece, delta: number | 'all', found: number) => void;
}

/** A piece to count. On PC a card with the missing number in large type, on the phone a row. */
export const PieceCard = memo(function PieceCard({ id, piece, color, found, allLabel, selected, focusable, onAdd }: Props) {
  const missing = Math.max(0, piece.quantity - found);
  const done = missing === 0;
  const name = `${piece.name}, ${colorName(color.name)}`;
  const tab = focusable ? -1 : undefined;
  return (
    // A click selects the card, so that the keyboard can go on from there.
    <li className={`piece${done ? ' done' : ''}${selected ? ' selected' : ''}`} data-key={id}
      {...(focusable && { tabIndex: 0, 'aria-label': `${name}: ${found} su ${piece.quantity}`, onClick: (e) => e.currentTarget.focus({ preventScroll: true }) })}>
      {/* Not reachable with Tab: the "+" button does the same. */}
      <button type="button" className="piece-add" tabIndex={-1} aria-hidden="true" disabled={done} onClick={() => onAdd(piece, 1, found)}>
        <Picture src={piece.imageUrl} className="piece-photo" />
      </button>
      <div className="piece-text">
        <b>{piece.name}</b>
        <span>{colorName(color.name)}, {piece.partNum}</span>
      </div>
      <div className="piece-missing">
        <b>{done ? <Icon name="check" size={38} /> : missing}</b>
        <span>{done ? 'ci sono tutti' : missing === 1 ? `manca, su ${piece.quantity}` : `mancano, su ${piece.quantity}`}</span>
      </div>
      <div className="piece-count">
        <button type="button" className="minus" tabIndex={tab} aria-label={`Togli uno: ${name}`} disabled={found === 0} onClick={() => onAdd(piece, -1, found)}>−</button>
        <b aria-label={`${found} su ${piece.quantity}`}>{found}<span>/{piece.quantity}</span></b>
        <button type="button" className="plus" tabIndex={tab} aria-label={`Aggiungi uno: ${name}`} disabled={done} onClick={() => onAdd(piece, 1, found)}>+</button>
      </div>
      <button type="button" className="piece-all" tabIndex={tab} disabled={done} onClick={() => onAdd(piece, 'all', found)}>{done ? 'Completo' : allLabel}</button>
    </li>
  );
});
