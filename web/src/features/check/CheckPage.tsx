import { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Link, Outlet, useParams } from 'react-router';
import { useChangeSet, useSet, useSets } from '../../api/queries';
import type { Color, Piece, SetDetails, SetSummary } from '../../api/types';
import { opensDialog } from '../../components/Dialog';
import { Icon } from '../../components/Icon';
import { PieceCard } from '../../components/PieceCard';
import { Bin, Extras, Loading, PageHeader, Picture, Problem, Progress, Swatch } from '../../components/ui';
import { categoryName } from '../../i18n/categories';
import { colorName } from '../../i18n/colors';
import { count, number, percent, pieces as piecesText, setNumber } from '../../i18n/format';
import { compareNames, matches, normalize } from '../../i18n/search';
import { pieceKey, useCounting, type Action } from './useCounting';

/** On PC the search is ready to type and the pieces can be counted with the keyboard. On a touch screen the keyboard would cover half of the page. */
const withMouse = matchMedia('(hover: hover) and (pointer: fine)').matches;

export function CheckPage() {
  const id = Number(useParams().id);
  const details = useSet(id);
  useSets(); // The windows above this page need the list.

  return (
    <div className="page">
      {!details.data && <PageHeader title="Verifica un set" back="/set" />}
      {!details.data && (details.isError ? <Problem error={details.error} /> : <Loading />)}
      {details.data && (
        <>
          <PageHeader title={details.data.set.name} back="/set">
            <Link className="link on-pc" to="/verifica">Cambia set</Link>
            <Link className="link" to={`/verifica/${id}/modifica`} state={opensDialog}>Modifica</Link>
          </PageHeader>
          {details.isPlaceholderData ? <Loading />
            : details.data.pieces.length === 0 ? <p className="notice">Rebrickable non ha l’elenco dei pezzi di questo set.</p>
            : details.data.set.status === 'built' ? <Built details={details.data} />
            : <Check key={id} details={details.data} />}
        </>
      )}
      <Outlet />
    </div>
  );
}

function Built({ details }: { details: SetDetails }) {
  const { set } = details;
  const colors = new Map(details.colors.map((c) => [c.id, c]));
  return (
    <>
      <section className="built-notice">
        <Picture src={set.imageUrl} className="set-photo" />
        <div><b>È montato</b><p>Risulta completo, quindi non c’è niente da contare. Se lo smonti, tocca “Modifica” e scegli “Da smistare”.</p></div>
      </section>
      <PlainGroup title="I suoi pezzi" pieces={details.pieces.filter((p) => p.kind === 'normal')} colors={colors} />
    </>
  );
}

function Check({ details: given }: { details: SetDetails }) {
  // Read here too: the taps and the numbers they become must change in the same render, or the count jumps back for an instant.
  const details = useSet(given.set.id).data ?? given;
  const { set } = details;
  const counting = useCounting(set.id);
  const { add, pending } = counting;
  const change = useChangeSet(set.id);

  const [text, setText] = useState('');
  const query = useDeferredValue(text.trim());
  const [color, setColor] = useState<number | null>(null);
  const [onlyMissing, setOnlyMissing] = useState(false);

  // --- Numbers: what the server said plus the taps on their way ---

  const waiting = new Map<string, number>();
  for (const p of pending) waiting.set(p.key, (waiting.get(p.key) ?? 0) + p.delta);
  const foundOf = (p: Piece) => Math.max(0, p.found + (waiting.get(pieceKey(p)) ?? 0));
  const missingOf = (p: Piece) => Math.max(0, p.quantity - foundOf(p));
  const counted = details.pieces.filter((p) => p.kind === 'normal');
  const found = set.expected - counted.reduce((sum, p) => sum + missingOf(p), 0);

  // --- What to show. Pieces must not move while counting, so this does not depend on the numbers ---

  const latest = useRef({ pieces: details.pieces, missingOf });
  latest.current = { pieces: details.pieces, missingOf };
  const colors = useMemo(() => new Map(details.colors.map((c) => [c.id, c])), [details.colors]);
  const { groups, results, spares } = useMemo(() => {
    const { pieces, missingOf } = latest.current;
    const code = query.toLowerCase();
    const candidates = byQuantity(pieces).filter((p) => (p.kind === 'normal' || p.kind === 'spare')
      && (color === null || p.colorId === color) && (!onlyMissing || missingOf(p) > 0));
    const exact = code ? candidates.filter((p) => p.partNum.toLowerCase() === code) : [];
    const visible = exact.length > 0 ? exact
      : query ? candidates.filter((p) => matches(searchText(p, colors.get(p.colorId)), query))
      : candidates;
    const normal = visible.filter((p) => p.kind === 'normal');
    const groups = byColor(pieces, normal, colors);
    const order = compareNames(query);
    return {
      groups: query ? [] : groups.map((g) => ({ color: g.color, keys: g.pieces.map(pieceKey) })),
      results: query ? groups.flatMap((g) => g.pieces).sort((a, b) => order(a.name, b.name) || b.quantity - a.quantity).map(pieceKey) : [],
      spares: visible.filter((p) => p.kind === 'spare').map(pieceKey),
    };
  }, [colors, query, color, onlyMissing]);
  const byKey = new Map(details.pieces.map((p) => [pieceKey(p), p]));

  // The search bar stays on screen while scrolling: new results must be read from the first one.
  const main = useRef<HTMLDivElement>(null);
  const filters = `${query}/${color}/${onlyMissing}`;
  const lastFilters = useRef(filters);
  useLayoutEffect(() => {
    if (lastFilters.current === filters) return;
    lastFilters.current = filters;
    const top = main.current!.getBoundingClientRect().top - 12; // The space above the search bar.
    if (top < 0) window.scrollBy(0, top);
  }, [filters]);

  // While searching, the first piece that is not complete is highlighted.
  const shown = [...results, ...groups.flatMap((g) => g.keys), ...spares];
  const selected = query ? shown.find((k) => missingOf(byKey.get(k)!) > 0) ?? shown[0] : undefined;

  const onAdd = useCallback((piece: Piece, delta: number | 'all', shownFound: number) =>
    add(piece, delta, shownFound, `${piece.name}, ${colorName(colors.get(piece.colorId)!.name)}`), [add, colors]);

  // --- Keyboard: the keys act on the selected card ---

  const search = useRef<HTMLInputElement>(null);

  const onSearchKey = (e: KeyboardEvent) => {
    const first = selected ?? shown.find((k) => missingOf(byKey.get(k)!) > 0) ?? shown[0];
    if ((e.key !== 'Enter' && e.key !== 'Tab') || e.shiftKey || !withMouse || !first) return;
    // Straight to the pieces, without going through all the color buttons.
    e.preventDefault();
    if (text.trim() === query) focusCard(first);
  };

  const onPieceKey = (e: KeyboardEvent) => {
    const card = (e.target as Element).closest<HTMLElement>('[data-key]');
    const piece = card && byKey.get(card.dataset.key!);
    if (!withMouse || !piece || e.ctrlKey || e.altKey || e.metaKey) return;
    if (e.key === '+') {
      if (missingOf(piece) > 0) onAdd(piece, 1, foundOf(piece));
    } else if (e.key === '-') {
      if (foundOf(piece) > 0) onAdd(piece, -1, foundOf(piece));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (e.repeat) return;
      if (missingOf(piece) > 0) onAdd(piece, 'all', foundOf(piece));
      const next = shown.slice(shown.indexOf(card.dataset.key!) + 1).find((k) => missingOf(byKey.get(k)!) > 0);
      if (next) focusCard(next);
    } else if (/^[\p{L}\p{N}]$/u.test(e.key)) {
      // A letter or a number starts a new search: the key is written in the search bar.
      search.current!.focus({ preventScroll: true });
      search.current!.select();
    }
  };

  const undoWithKeys = useRef<() => void>(undefined);
  undoWithKeys.current = () => {
    const last = counting.actions[0];
    if (!last) return;
    counting.undo();
    focusCard(last.key);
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
  }, []);

  const card = (key: string) => {
    const piece = byKey.get(key)!;
    return <PieceCard key={key} id={key} piece={piece} color={colors.get(piece.colorId)!} found={foundOf(piece)} allLabel="Ci sono tutti"
      selected={key === selected} focusable={withMouse} onAdd={onAdd} />;
  };
  const minifigs = details.pieces.filter((p) => p.kind === 'minifig');
  const filtered = query !== '' || color !== null || onlyMissing;

  return (
    <div className="check">
      <aside className="check-side">
        <Totals set={set} found={found} />
        <div className="check-extras"><Extras value={set} onChange={(e) => change.mutate(e)} /></div>
        <LastActions actions={counting.actions} onUndo={counting.undo} />
        <dl className="keys" aria-label="Tasti">
          <dt><kbd>+</kbd> <kbd>−</kbd></dt><dd>uno in più, uno in meno</dd>
          <dt><kbd>Invio</kbd></dt><dd>ci sono tutti, e avanti</dd>
          <dt><kbd>Tab</kbd></dt><dd>pezzo dopo</dd>
          <dt><kbd>Ctrl</kbd> <kbd>Z</kbd></dt><dd>annulla</dd>
        </dl>
      </aside>

      <div className="check-main" ref={main} onKeyDown={onPieceKey}>
        <div className="search-row">
          <input ref={search} className="search" type="search" autoFocus={withMouse} value={text} placeholder="Cerca per nome o codice" aria-label="Cerca un pezzo per nome o codice" autoComplete="off"
            onChange={(e) => setText(e.target.value)} onKeyDown={onSearchKey} />
          <button type="button" className="chip" aria-pressed={onlyMissing} onClick={() => setOnlyMissing(!onlyMissing)}>Solo mancanti</button>
        </div>
        <div className="chips">
          <button type="button" className="chip" aria-pressed={color === null} onClick={() => setColor(null)}>Tutti i colori</button>
          {colorsBySize(counted, colors).map((c) => {
            const missing = counted.reduce((sum, p) => sum + (p.colorId === c.id ? missingOf(p) : 0), 0);
            return (
              <button key={c.id} type="button" className="chip" aria-pressed={color === c.id} onClick={() => setColor(color === c.id ? null : c.id)}
                aria-label={`${colorName(c.name)}, ${missing === 0 ? 'completo' : `mancano ${missing}`}`}>
                <Swatch color={c} />{colorName(c.name)}<span>{missing === 0 ? <Icon name="check" size={16} /> : number(missing)}</span>
              </button>
            );
          })}
        </div>

        {shown.length === 0 && (
          <div className="empty small">
            <p>{onlyMissing && !query ? 'Qui non manca niente.' : 'Nessun pezzo trovato.'}</p>
            <button type="button" className="button small" onClick={() => { setText(''); setColor(null); setOnlyMissing(false); }}>Mostra tutti i pezzi</button>
          </div>
        )}
        {results.length > 0 && <ul className="pieces">{results.map(card)}</ul>}
        {groups.map((g) => (
          <section className="group" key={g.color.id}>
            <h2 className="sticky"><Swatch color={g.color} />{colorName(g.color.name)}</h2>
            <ul className="pieces">{g.keys.map(card)}</ul>
          </section>
        ))}
        {spares.length > 0 && (
          <section className="group">
            <h2>Scorte</h2>
            <p className="hint">Pezzi in più nella scatola. Puoi contarli, ma non cambiano la percentuale.</p>
            <ul className="pieces">{spares.map(card)}</ul>
          </section>
        )}
        {minifigs.length > 0 && !filtered && (
          <PlainGroup title="Pezzi delle minifigure" pieces={minifigs} colors={colors}
            note={`${count(details.minifigs, 'minifigura', 'minifigure')}. Vanno nel contenitore del set, ma non si contano.`} />
        )}
      </div>

      <div className="check-bar">
        <button type="button" className="button" disabled={counting.actions.length === 0} onClick={counting.undo}><Icon name="undo" size={20} />Annulla</button>
        <button type="button" className={onlyMissing ? 'button' : 'button primary'} onClick={() => setOnlyMissing(!onlyMissing)}>
          {onlyMissing ? 'Vedi tutti' : 'Vedi mancanti'}
        </button>
      </div>
      <Toast text={counting.problem ?? (change.isError ? 'Non salvato. Riprova.' : null)} onClose={() => { counting.clearProblem(); change.reset(); }} />
    </div>
  );
}

/** Selects a card, if it is in the list, and brings it into view. */
function focusCard(key: string) {
  for (const card of document.querySelectorAll<HTMLElement>('.piece[data-key]')) if (card.dataset.key === key) return card.focus();
}

function Totals({ set, found }: { set: SetSummary; found: number }) {
  const missing = set.expected - found;
  return (
    <section className="totals" aria-label="Completamento">
      <Bin number={set.binNumber} size="large" />
      <div>
        <p><b>{percent(found, set.expected)}%</b><span>{number(found)} di {number(set.expected)}</span></p>
        <Progress found={found} expected={set.expected} />
        <p className="totals-missing">{missing === 0 ? 'Non manca niente!' : missing === 1 ? 'Manca 1 pezzo' : `Mancano ${piecesText(missing)}`}</p>
      </div>
      <Picture src={set.imageUrl} className="totals-photo" />
      <span className="totals-number">Set {setNumber(set.setNum)} · {set.year}</span>
    </section>
  );
}

function LastActions({ actions, onUndo }: { actions: Action[]; onUndo: () => void }) {
  return (
    <section className="last-actions">
      <h2>Ultime azioni</h2>
      <button type="button" className="button small" disabled={actions.length === 0} onClick={onUndo}><Icon name="undo" size={18} />Annulla l’ultima</button>
      {actions.length === 0 ? <p className="hint">Qui vedi i pezzi che conti.</p> : (
        <ol>{actions.slice(0, 4).map((a) => <li key={a.id}><b>{a.delta > 0 ? '+' : '−'}{number(Math.abs(a.delta))}</b><span>{a.label}</span></li>)}</ol>
      )}
    </section>
  );
}

function Toast({ text, onClose }: { text: string | null; onClose: () => void }) {
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!text) return;
    const timer = setTimeout(() => close.current(), 8000);
    return () => clearTimeout(timer);
  }, [text]);
  return <div className="toast" role="alert">{text && <><Icon name="warning" /><span>{text}</span><button type="button" className="close" aria-label="Chiudi" onClick={onClose}><Icon name="close" size={20} /></button></>}</div>;
}

/** Pieces that are only shown, not counted. */
function PlainGroup({ title, note, pieces, colors }: { title: string; note?: string; pieces: Piece[]; colors: Map<number, Color> }) {
  return (
    <section className="group">
      <h2>{title}</h2>
      {note && <p className="hint">{note}</p>}
      <ul className="pieces">
        {byQuantity(pieces).map((p) => (
          <li className="piece plain" key={pieceKey(p)}>
            <Picture src={p.imageUrl} className="piece-photo" />
            <div className="piece-text"><b>{p.name}</b><span>{colorName(colors.get(p.colorId)!.name)}, {p.partNum}</span></div>
            <b className="quantity">{p.quantity}×</b>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** The pieces needed in the largest number first. It uses the total and not what is missing, so nothing moves while counting. */
const byQuantity = (pieces: Piece[]) => [...pieces].sort((a, b) => b.quantity - a.quantity);

const searchText = (p: Piece, color?: Color) =>
  normalize([p.partNum, p.name, categoryName(p.category), color && `${colorName(color.name)} ${color.name}`].join(' '));

/** Colors with the most pieces first. The order depends on the set, not on what has been found. */
function colorsBySize(pieces: Piece[], colors: Map<number, Color>) {
  const totals = new Map<number, number>();
  for (const p of pieces) totals.set(p.colorId, (totals.get(p.colorId) ?? 0) + p.quantity);
  return [...totals].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([id]) => colors.get(id)!);
}

function byColor(all: Piece[], visible: Piece[], colors: Map<number, Color>) {
  return colorsBySize(all.filter((p) => p.kind === 'normal'), colors)
    .map((color) => ({ color, pieces: visible.filter((p) => p.colorId === color.id) }))
    .filter((g) => g.pieces.length > 0);
}
