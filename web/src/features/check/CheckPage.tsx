import { useCallback, useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { Link, Outlet, useParams } from 'react-router';
import { newsKey, pieceKey, setHere, useNews, useOthers } from '../../api/live';
import { useMe } from '../../api/me';
import { useChangeSet, useClaim, useClaims, useSet, useSets } from '../../api/queries';
import type { Color, Piece, SetAction, SetDetails, SetSummary } from '../../api/types';
import { opensDialog } from '../../components/Dialog';
import { Icon } from '../../components/Icon';
import { Avatar, personColor, useNames } from '../../components/people';
import { PieceCard } from '../../components/PieceCard';
import { Bin, Extras, Loading, PageHeader, Picture, Problem, Progress, Swatch } from '../../components/ui';
import { categoryName } from '../../i18n/categories';
import { colorName } from '../../i18n/colors';
import { count, number, percent, pieces as piecesText, setNumber, shortTime, signed } from '../../i18n/format';
import { compareNames, matches, normalize } from '../../i18n/search';
import { useCounting } from './useCounting';

/** On PC the search is ready to type and the pieces can be counted with the keyboard. On a touch screen the keyboard would cover half of the page. */
const withMouse = matchMedia('(hover: hover) and (pointer: fine)').matches;

export function CheckPage() {
  const id = Number(useParams().id);
  const details = useSet(id);
  const sets = useSets();
  const removed = sets.isSuccess && !sets.isFetching && !sets.data.some((s) => s.id === id);
  useEffect(() => {
    setHere(id, null);
    return () => setHere(null, null);
  }, [id]);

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
          {removed ? <p className="notice">Questo set è stato tolto. <Link to="/set">Torna ai tuoi set</Link></p>
            : details.isPlaceholderData ? <Loading />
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
  for (const p of pending) waiting.set(pieceKey(p.piece), (waiting.get(pieceKey(p.piece)) ?? 0) + p.delta);
  // Never more than needed: when two people add the last one together, the server refuses one of the two.
  const foundOf = (p: Piece) => Math.min(Math.max(p.found, p.quantity), Math.max(0, p.found + (waiting.get(pieceKey(p)) ?? 0)));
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


  // --- The piece this person is on. After a second it is theirs, and the others cannot select it ---

  const me = useMe();
  const nameOf = useNames();
  const others = useOthers().filter((p) => p.setId === set.id);
  const claims = useClaims().data?.filter((c) => c.setId === set.id) ?? [];

  /** Name of who is looking for a piece, when it is someone else. */
  const lockedBy = (key: string) => {
    const piece = byKey.get(key)!;
    const other = others.find((p) => p.holds && p.personId !== me.id && p.piece && pieceKey(p.piece) === key)
      ?? claims.find((c) => c.personId !== me.id && c.partNum === piece.partNum && c.colorId === piece.colorId);
    return other ? nameOf(other.personId) : null;
  };
  const isToFind = (key: string) => missingOf(byKey.get(key)!) > 0 && !lockedBy(key);

  const [current, setCurrent] = useState<string | null>(null);
  const [taken, setTaken] = useState<string | null>(null);
  const select = useCallback((key: string | null) => {
    setCurrent(key);
    setHere(set.id, key === null ? null : latest.current.pieces.find((p) => pieceKey(p) === key) ?? null);
    if (key !== null) setTaken(null);
  }, [set.id]);
  // Touching the same piece again leaves it. The function stays the same, or every card would be drawn again.
  const currentNow = useRef(current);
  currentNow.current = current;
  const onSelect = useCallback((key: string) => select(currentNow.current === key ? null : key), [select]);

  // Two people on the same piece in the same second: the first one keeps it.
  const holder = current === null ? null : lockedBy(current);
  useEffect(() => {
    if (!holder) return;
    if (keyOf(document.activeElement)) (document.activeElement as HTMLElement).blur();
    select(null);
    setTaken(`Questo pezzo lo sta già cercando ${holder}.`);
  }, [holder, select]);

  // While searching, the first piece that is not complete is highlighted.
  const shown = [...results, ...groups.flatMap((g) => g.keys), ...spares];
  const selected = query ? shown.find(isToFind) ?? shown.find((k) => !lockedBy(k)) : undefined;

  const onAdd = useCallback((piece: Piece, delta: number | 'all', shownFound: number) => {
    select(pieceKey(piece));
    add(piece, delta, shownFound);
  }, [add, select]);

  // --- The others: what they have just counted, where they are ---

  const news = useNews();
  const { mutate: claim } = useClaim(set.id);
  const onClaim = useCallback((piece: Piece, on: boolean) => claim({ piece, on }), [claim]);

  const noteOf = (key: string): { text: string; color?: string } | null => {
    const last = news.get(newsKey(set.id, key));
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

  const search = useRef<HTMLInputElement>(null);

  const onSearchKey = (e: KeyboardEvent) => {
    const first = selected ?? shown.find(isToFind) ?? shown.find((k) => !lockedBy(k));
    if (!['Enter', 'Tab', 'ArrowDown'].includes(e.key) || e.shiftKey || !withMouse || !first) return;
    // Straight to the pieces, without going through all the color buttons.
    e.preventDefault();
    if (text.trim() === query) focusCard(first);
  };

  const onPieceKey = (e: KeyboardEvent) => {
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
  }, []);

  const card = (key: string) => {
    const piece = byKey.get(key)!;
    const note = noteOf(key);
    const same = claims.filter((c) => c.partNum === piece.partNum && c.colorId === piece.colorId);
    return <PieceCard key={key} id={key} piece={piece} color={colors.get(piece.colorId)!} found={foundOf(piece)} allLabel="Ci sono tutti"
      selected={key === selected} focusable={withMouse}
      note={note?.text ?? null} noteColor={note?.color} claimed={same.some((c) => c.personId === me.id)} lockedBy={lockedBy(key)}
      current={!withMouse && current === key} onAdd={onAdd} onClaim={onClaim} onSelect={onSelect} />;
  };
  const minifigs = details.pieces.filter((p) => p.kind === 'minifig');
  const filtered = query !== '' || color !== null || onlyMissing;

  return (
    <div className="check">
      <aside className="check-side">
        <Totals set={set} found={found} />
        <div className="check-extras"><Extras value={set} onChange={(e) => change.mutate(e)} /></div>
        <section className="here">
          <h2>Su questo set</h2>
          {people.length === 0 ? <p className="hint">Ci sei solo tu.</p> : <People people={people} />}
        </section>
        <LastActions actions={counting.actions} canUndo={!!counting.last} describe={describe} onUndo={counting.undo} />
        <dl className="keys" aria-label="Tasti">
          <dt><kbd>+</kbd> <kbd>−</kbd></dt><dd>uno in più, uno in meno</dd>
          <dt><kbd>Invio</kbd></dt><dd>ci sono tutti, e avanti</dd>
          <dt><kbd>Frecce</kbd></dt><dd>spostati tra i pezzi</dd>
          <dt><kbd>Tab</kbd></dt><dd>pezzo dopo</dd>
          <dt><kbd>Ctrl</kbd> <kbd>Z</kbd></dt><dd>annulla</dd>
        </dl>
      </aside>

      <div className="check-main" ref={main} onKeyDown={onPieceKey} onFocus={(e) => {
        const key = keyOf(e.target);
        if (key) select(key);
      }} onBlur={(e) => {
        // Going to another window keeps the piece. Going to the search, or clicking elsewhere, leaves it.
        if (withMouse && document.hasFocus() && !keyOf(e.relatedTarget)) select(null);
      }}>
        <div className="search-row">
          <input ref={search} className="search" type="search" autoFocus={withMouse} value={text} placeholder="Cerca per nome o codice" aria-label="Cerca un pezzo per nome o codice" autoComplete="off" onFocus={() => select(null)}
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
        {people.length > 0 && <People people={people} />}
        <button type="button" className="button" disabled={!counting.last} onClick={counting.undo}><Icon name="undo" size={20} />Annulla</button>
        <button type="button" className={onlyMissing ? 'button' : 'button primary'} onClick={() => setOnlyMissing(!onlyMissing)}>
          {onlyMissing ? 'Vedi tutti' : 'Vedi mancanti'}
        </button>
      </div>
      <Toast text={counting.problem ?? taken ?? (change.isError ? 'Non salvato. Riprova.' : null)} onClose={() => { counting.clearProblem(); setTaken(null); change.reset(); }} />
    </div>
  );
}

const keyOf = (element: EventTarget | null) => (element instanceof Element && element.closest<HTMLElement>('[data-key]')?.dataset.key) || null;

const findCard = (key: string) => [...document.querySelectorAll<HTMLElement>('.piece[data-key]')].find((card) => card.dataset.key === key);

/** Selects a card, if it is in the list, and brings it into view. */
const focusCard = (key: string) => findCard(key)?.focus();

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

/** Brings a card into view without selecting it: looking at what someone else does must not look like doing it. */
const showCard = (key: string) => findCard(key)?.scrollIntoView({ block: 'center' });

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

interface PersonHere { id: string; personId: number; name: string; key?: string; text: string; count?: string }

/** What each of the others is doing right now. Pressing goes to their piece. */
function People({ people }: { people: PersonHere[] }) {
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

function LastActions({ actions, canUndo, describe, onUndo }: { actions: SetAction[]; canUndo: boolean; describe: (a: SetAction) => string; onUndo: () => void }) {
  const nameOf = useNames();
  return (
    <section className="last-actions">
      <h2>Ultime azioni</h2>
      <button type="button" className="button small" disabled={!canUndo} onClick={onUndo}><Icon name="undo" size={18} />Annulla la mia ultima</button>
      {actions.length === 0 ? <p className="hint">Qui vedi i pezzi contati da tutti.</p> : (
        <ol>{together(actions).slice(0, 5).map((a) => (
          <li key={a.id}>
            <b>{signed(a.quantity)}</b>
            <span><b style={a.personId === null ? undefined : { color: personColor(a.personId) }}>{nameOf(a.personId)}</b> {describe(a)}</span>
            <time dateTime={a.createdAt}>{shortTime(a.createdAt)}</time>
          </li>
        ))}</ol>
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
