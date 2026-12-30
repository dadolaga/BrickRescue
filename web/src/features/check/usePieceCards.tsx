import { useCallback, useEffect, useRef, useState, type FocusEvent, type KeyboardEvent, type RefObject } from 'react';
import { newsKey, pieceKey, setHere, useNews, useOthers } from '../../api/live';
import { useMe } from '../../api/me';
import { useClaim, useClaims } from '../../api/queries';
import type { Color, Piece } from '../../api/types';
import { withMouse } from '../../components/device';
import { personColor, useNames } from '../../components/people';
import { PieceCard } from '../../components/PieceCard';
import { colorName } from '../../i18n/colors';
import { signed } from '../../i18n/format';
import type { PersonHere } from './side';
import type { Counting, Pending } from './useCounting';

/** What the server said plus the taps on their way. */
export function numbersOf(pending: Pending[]) {
  const waiting = new Map<string, number>();
  for (const p of pending) waiting.set(pieceKey(p.piece), (waiting.get(pieceKey(p.piece)) ?? 0) + p.delta);
  // Never more than needed: when two people add the last one together, the server refuses one of the two.
  const foundOf = (p: Piece) => Math.min(Math.max(p.found, p.quantity), Math.max(0, p.found + (waiting.get(pieceKey(p)) ?? 0)));
  const missingOf = (p: Piece) => Math.max(0, p.quantity - foundOf(p));
  return { foundOf, missingOf };
}

interface Options {
  /** Empty for the list of all the sets. */
  setId: number | null;
  pieces: Piece[];
  colors: Map<number, Color>;
  counting: Counting;
  numbers: ReturnType<typeof numbersOf>;
  /** Keys of the cards on the page, in order. */
  shown: string[];
  /** What is written in the search, and what the list already shows. */
  text: string;
  query: string;
  search: RefObject<HTMLInputElement | null>;
}

/** The cards to count pieces, the same for one set and for all: who is on which piece, keys, "Lo cerco io". */
export function usePieceCards({ setId, pieces, colors, counting, numbers: { foundOf, missingOf }, shown, text, query, search }: Options) {
  const { add, settle, draft } = counting;
  const byKey = new Map(pieces.map((p) => [pieceKey(p), p]));
  const latest = useRef(pieces);
  latest.current = pieces;

  // --- The piece this person is on. After a second it is theirs, and the others cannot select it ---

  const me = useMe();
  const nameOf = useNames();
  const others = useOthers().filter((p) => p.setId === setId && (setId !== null || p.piece));
  const claims = useClaims().data?.filter((c) => c.setId === setId) ?? [];

  /** Name of who is looking for a piece, when it is someone else. */
  const lockedBy = (key: string) => {
    const piece = byKey.get(key)!;
    const other = others.find((p) => p.holds && p.personId !== me.id && p.piece && pieceKey(p.piece) === key)
      ?? claims.find((c) => c.personId !== me.id && c.partNum === piece.partNum && c.colorId === piece.colorId);
    return other ? nameOf(other.personId) : null;
  };
  const isToFind = (key: string) => missingOf(byKey.get(key)!) > 0 && !lockedBy(key);

  const [current, setCurrent] = useState<string | null>(null);
  const currentNow = useRef<string | null>(null);
  const [taken, setTaken] = useState<string | null>(null);
  const select = useCallback((key: string | null) => {
    // Leaving a piece ends its count.
    if (key !== currentNow.current) settle();
    currentNow.current = key;
    setCurrent(key);
    setHere(setId, key === null ? null : latest.current.find((p) => pieceKey(p) === key) ?? null);
    if (key !== null) setTaken(null);
  }, [setId, settle]);
  // Touching the same piece again leaves it. The function stays the same, or every card would be drawn again.
  const onSelect = useCallback((key: string) => select(currentNow.current === key ? null : key), [select]);

  // Two people on the same piece in the same second: the first one keeps it.
  const holder = current !== null && byKey.has(current) ? lockedBy(current) : null;
  useEffect(() => {
    if (!holder) return;
    if (keyOf(document.activeElement)) (document.activeElement as HTMLElement).blur();
    select(null);
    setTaken(`Questo pezzo lo sta già cercando ${holder}.`);
  }, [holder, select]);

  // While searching, the first piece that is not complete is highlighted.
  const selected = query ? shown.find(isToFind) ?? shown.find((k) => !lockedBy(k)) : undefined;

  const onAdd = useCallback((piece: Piece, delta: number | 'all', shownFound: number) => {
    select(pieceKey(piece));
    add(piece, delta, shownFound);
  }, [add, select]);

  // --- The others: what they have just counted, where they are ---

  const news = useNews();
  const { mutate: claim } = useClaim(setId);
  const onClaim = useCallback((piece: Piece, on: boolean) => claim({ piece, on }), [claim]);

  const noteOf = (key: string): { text: string; color?: string } | null => {
    if (draft && draft.delta !== 0 && pieceKey(draft.piece) === key) return { text: `In conto: ${signed(draft.delta)}`, color: 'var(--blue)' };
    const last = news.get(newsKey(setId, key));
    if (last && last.quantity !== 0) return { text: `${signed(last.quantity)} ${nameOf(last.personId)}`, color: last.personId === null ? undefined : personColor(last.personId) };
    const there = others.filter((p) => p.piece && pieceKey(p.piece) === key);
    return there[0] ? { text: there.map((p) => nameOf(p.personId)).join(', '), color: personColor(there[0].personId) } : null;
  };
  const describe = (p: { partNum: string; colorId: number; kind: Piece['kind'] }) => {
    const piece = byKey.get(pieceKey(p));
    return piece ? `${piece.name}, ${colorName(colors.get(piece.colorId)!.name)}` : p.partNum;
  };
  const people = others.map((p): PersonHere => {
    const piece = p.piece && byKey.get(pieceKey(p.piece));
    return {
      id: p.pageId, personId: p.personId, name: nameOf(p.personId),
      ...(piece ? { key: pieceKey(piece), text: describe(piece), count: `${foundOf(piece)}/${piece.quantity}` } : { text: 'Guarda l’elenco' }),
    };
  });

  // --- Keyboard: the keys act on the selected card ---

  const onSearchKey = (e: KeyboardEvent) => {
    const first = selected ?? shown.find(isToFind) ?? shown.find((k) => !lockedBy(k));
    if (!['Enter', 'Tab', 'ArrowDown'].includes(e.key) || e.shiftKey || !withMouse || !first) return;
    // Straight to the pieces, without going through all the color buttons.
    e.preventDefault();
    if (text.trim() === query) focusCard(first);
  };

  const onKeyDown = (e: KeyboardEvent) => {
    const card = (e.target as Element).closest<HTMLElement>('[data-key]');
    const piece = card && byKey.get(card.dataset.key!);
    if (!withMouse || !piece || lockedBy(pieceKey(piece)) || e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.key === '+') {
      if (missingOf(piece) > 0) onAdd(piece, 1, foundOf(piece));
    } else if (e.key === '-') {
      if (foundOf(piece) > 0) onAdd(piece, -1, foundOf(piece));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (e.repeat) return;
      if (missingOf(piece) > 0) onAdd(piece, 'all', foundOf(piece));
      const next = shown.slice(shown.indexOf(card.dataset.key!) + 1).find(isToFind);
      if (next) focusCard(next);
    } else if (e.key.startsWith('Arrow')) {
      const next = cardTowards(card, e.key);
      // At the edges of the list the arrow scrolls the page, as usual.
      if (!next) return;
      e.preventDefault();
      next.focus();
    } else if (/^[\p{L}\p{N}]$/u.test(e.key)) {
      // A letter or a number starts a new search: the key is written in the search bar.
      search.current!.focus({ preventScroll: true });
      search.current!.select();
    }
  };

  const undoWithKeys = useRef<() => void>(undefined);
  undoWithKeys.current = () => {
    if (!counting.last) return;
    counting.undo();
    focusCard(pieceKey(counting.last));
  };
  useEffect(() => {
    const onKey = (e: globalThis.KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.altKey || e.key.toLowerCase() !== 'z' || document.querySelector('dialog[open]')) return;
      // While writing, Ctrl+Z corrects the text.
      if (e.target === search.current && search.current?.value) return;
      e.preventDefault();
      if (!e.repeat) undoWithKeys.current!();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [search]);

  const card = (key: string) => {
    const piece = byKey.get(key);
    if (!piece) return null;
    const note = noteOf(key);
    const mine = claims.some((c) => c.personId === me.id && c.partNum === piece.partNum && c.colorId === piece.colorId);
    return <PieceCard key={key} id={key} piece={piece} color={colors.get(piece.colorId)!} found={foundOf(piece)} everywhere={setId === null}
      selected={key === selected} focusable={withMouse}
      note={note?.text ?? null} noteColor={note?.color} claimed={mine} lockedBy={lockedBy(key)}
      current={!withMouse && current === key} onAdd={onAdd} onClaim={onClaim} onSelect={onSelect} />;
  };

  return {
    card, people, describe, onSearchKey, taken,
    clearTaken: () => setTaken(null),
    leave: () => select(null),
    /** For the element that contains the cards. */
    cardsProps: {
      onKeyDown,
      onFocus: (e: FocusEvent) => {
        const key = keyOf(e.target);
        if (key) select(key);
      },
      onBlur: (e: FocusEvent) => {
        // Going to another window keeps the piece. Going to the search, or clicking elsewhere, leaves it.
        if (withMouse && document.hasFocus() && !keyOf(e.relatedTarget)) select(null);
      },
    },
  };
}

const keyOf = (element: EventTarget | null) => (element instanceof Element && element.closest<HTMLElement>('[data-key]')?.dataset.key) || null;

const findCard = (key: string) => [...document.querySelectorAll<HTMLElement>('.piece[data-key]')].find((card) => card.dataset.key === key);

/** Selects a card, if it is in the list, and brings it into view. */
const focusCard = (key: string) => findCard(key)?.focus();

/** Brings a card into view without selecting it: looking at what someone else does must not look like doing it. */
export const showCard = (key: string) => findCard(key)?.scrollIntoView({ block: 'center' });

/** The card an arrow key leads to: left and right follow the list, up and down go to the nearest card of the next row. Pieces held by others are skipped. */
function cardTowards(from: HTMLElement, key: string): HTMLElement | undefined {
  const cards = [...document.querySelectorAll<HTMLElement>('.piece[data-key][tabindex]')];
  const index = cards.indexOf(from);
  if (key === 'ArrowLeft') return cards[index - 1];
  if (key === 'ArrowRight') return cards[index + 1];
  // Colors have rows of their own, so the row is found from the positions on screen.
  const start = from.getBoundingClientRect();
  const down = key === 'ArrowDown';
  let best: { card: HTMLElement; rows: number; side: number } | undefined;
  for (const card of down ? cards.slice(index + 1) : cards.slice(0, index).reverse()) {
    const box = card.getBoundingClientRect();
    const rows = Math.abs(box.top - start.top);
    if (rows < 1) continue;
    if (best && rows > best.rows + 1) break;
    const side = Math.abs(box.left - start.left);
    if (!best || side < best.side) best = { card, rows, side };
  }
  return best?.card;
}
