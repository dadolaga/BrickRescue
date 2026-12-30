import { useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router';
import { pieceKey, setHere } from '../../api/live';
import { useParts, useTray } from '../../api/queries';
import type { PartList, Piece } from '../../api/types';
import { withMouse } from '../../components/device';
import { Icon } from '../../components/Icon';
import { Loading, PageHeader, Problem, Swatch } from '../../components/ui';
import { useMore } from '../../components/useMore';
import { colorName } from '../../i18n/colors';
import { number, signed } from '../../i18n/format';
import { compareNames, matches } from '../../i18n/search';
import { byQuantity, colorsBySize, searchText } from '../check/lists';
import { Keys, LastActions, People, Toast } from '../check/side';
import { useCounting } from '../check/useCounting';
import { numbersOf, usePieceCards } from '../check/usePieceCards';

/** With many sets the colors would push the pieces off the screen. */
const firstColors = 12;

/** PC: the missing pieces of all the sets. What is found goes in the tray. */
export function SearchPage() {
  const parts = useParts();
  useEffect(() => {
    setHere(null, null);
    return () => setHere(null, null);
  }, []);
  return (
    <div className="page">
      <PageHeader title="Cerca i pezzi" />
      {parts.isPending && <Loading />}
      {parts.isError && !parts.data && <Problem error={parts.error} />}
      {parts.data && (parts.data.pieces.length === 0
        ? <p className="notice">Non hai set da smistare. <Link to="/set/aggiungi">Aggiungi un set</Link></p>
        : <Search given={parts.data} />)}
    </div>
  );
}

/** For the cards, a piece is needed as many times as all the sets miss it, and found when it is in the tray. */
const toPieces = (list: PartList) => list.pieces.map((p): Piece => ({ ...p, kind: 'normal', quantity: p.missing, found: p.tray }));

function Search({ given }: { given: PartList }) {
  // Read here too, as when checking a set: taps and numbers must change in the same render.
  const list = useParts().data ?? given;
  const pieces = useMemo(() => toPieces(list), [list]);
  const counting = useCounting(null);
  const inTray = useTray().data;
  const { settle, draft } = counting;
  // Going to another page, or closing this one, ends the count of the last piece.
  useEffect(() => {
    window.addEventListener('pagehide', settle);
    return () => {
      window.removeEventListener('pagehide', settle);
      settle();
    };
  }, [settle]);

  const [text, setText] = useState('');
  const query = useDeferredValue(text.trim());
  const [color, setColor] = useState<number | null>(null);
  const [allColors, setAllColors] = useState(false);

  const numbers = numbersOf(counting.pending);
  const { missingOf } = numbers;

  // The order does not depend on the numbers: pieces must not move while counting.
  const latest = useRef({ pieces, missingOf });
  latest.current = { pieces, missingOf };
  const colors = useMemo(() => new Map(list.colors.map((c) => [c.id, c])), [list.colors]);
  const filters = `${query}/${color}/${pieces.length}`;
  const found = useMemo(() => {
    const { pieces, missingOf } = latest.current;
    const code = query.toLowerCase();
    const candidates = byQuantity(pieces.filter((p) => missingOf(p) > 0 && (color === null || p.colorId === color)).map((p) => ({ ...p, quantity: missingOf(p) })));
    const exact = code ? candidates.filter((p) => p.partNum.toLowerCase() === code) : [];
    if (exact.length > 0 || !query) return (exact.length > 0 ? exact : candidates).map(pieceKey);
    const order = compareNames(query);
    return candidates.filter((p) => matches(searchText(p, colors.get(p.colorId)), query))
      .sort((a, b) => order(a.name, b.name) || b.quantity - a.quantity).map(pieceKey);
  }, [colors, filters]);
  const { visible: shown, more } = useMore(found, filters);

  const main = useRef<HTMLDivElement>(null);
  const lastFilters = useRef(filters);
  useLayoutEffect(() => {
    if (lastFilters.current === filters) return;
    lastFilters.current = filters;
    const top = main.current!.getBoundingClientRect().top - 12;
    if (top < 0) window.scrollBy(0, top);
  }, [filters]);

  const known = useMemo(() => new Set(pieces.map(pieceKey)), [pieces]);
  const search = useRef<HTMLInputElement>(null);
  const { card, people, describe, onSearchKey, taken, clearTaken, leave, cardsProps } =
    usePieceCards({ setId: null, pieces, colors, counting, numbers, shown: shown.filter((k) => known.has(k)), text, query, search });

  const bySize = colorsBySize(pieces, colors);
  const toFind = new Map<number, number>();
  for (const p of pieces) toFind.set(p.colorId, (toFind.get(p.colorId) ?? 0) + missingOf(p));
  const total = [...toFind.values()].reduce((sum, n) => sum + n, 0);
  // With what is on its way, but not the piece still being counted. The tray can also hold pieces that no set uses any more.
  const trayTotal = pieces.reduce((sum, p) => sum + p.found, 0) + counting.pending.reduce((sum, p) => sum + (p.taps ? 0 : p.delta), 0)
    + (inTray ?? []).reduce((sum, i) => sum + (known.has(pieceKey({ ...i, kind: 'normal' })) ? 0 : i.quantity), 0);

  return (
    <div className="check">
      <aside className="check-side">
        <Link className="tray-total" to="/vassoio"><span>Nel vassoio</span><b>{number(Math.max(0, trayTotal))}</b>
          {draft && draft.delta !== 0 && <span className="tray-draft"><b>{signed(draft.delta)} in conto</b>Va nel vassoio quando passi a un altro pezzo</span>}
        </Link>
        <section className="here">
          <h2>Chi sta cercando</h2>
          {people.length === 0 ? <p className="hint">Ci sei solo tu.</p> : <People people={people} />}
        </section>
        <LastActions actions={counting.actions} canUndo={!!counting.last} describe={describe} onUndo={counting.undo} />
        <Keys />
      </aside>

      <div className="check-main" ref={main} {...cardsProps}>
        <div className="search-row">
          <input ref={search} className="search" type="search" autoFocus={withMouse} value={text} placeholder="Cerca per nome o codice" aria-label="Cerca un pezzo per nome o codice" autoComplete="off" onFocus={leave}
            onChange={(e) => setText(e.target.value)} onKeyDown={onSearchKey} />
        </div>
        <div className="chips">
          <button type="button" className="chip" aria-pressed={color === null} onClick={() => setColor(null)}>Tutti i colori<span>{number(total)}</span></button>
          {bySize.filter((c, i) => allColors || i < firstColors || c.id === color).map((c) => {
            const missing = toFind.get(c.id) ?? 0;
            return (
              <button key={c.id} type="button" className="chip" aria-pressed={color === c.id} onClick={() => setColor(color === c.id ? null : c.id)}
                aria-label={`${colorName(c.name)}, ${missing === 0 ? 'completo' : `${missing} da trovare`}`}>
                <Swatch color={c} />{colorName(c.name)}<span>{missing === 0 ? <Icon name="check" size={16} /> : number(missing)}</span>
              </button>
            );
          })}
          {bySize.length > firstColors && <button type="button" className="chip other" aria-expanded={allColors} onClick={() => setAllColors(!allColors)}>{allColors ? 'Meno colori' : 'Altri colori'}</button>}
        </div>
        {shown.length === 0 ? (
          <div className="empty small">
            <p>{query ? 'Nessun pezzo da trovare con questo nome.' : 'Qui non manca niente.'}</p>
            {(query || color !== null) && <button type="button" className="button small" onClick={() => { setText(''); setColor(null); }}>Mostra tutti i pezzi</button>}
          </div>
        ) : <ul className="pieces">{shown.map(card)}</ul>}
        {more}
      </div>
      <Toast text={counting.problem ?? taken} onClose={() => { counting.clearProblem(); clearTaken(); }} />
    </div>
  );
}
