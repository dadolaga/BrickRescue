import { useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Link, Outlet, useParams } from 'react-router';
import { pieceKey, setHere } from '../../api/live';
import { useChangeSet, useSet, useSets } from '../../api/queries';
import type { Color, Piece, SetDetails, SetSummary } from '../../api/types';
import { withMouse } from '../../components/device';
import { opensDialog } from '../../components/Dialog';
import { useSetCode } from '../../components/sets';
import { Extras, Loading, PageHeader, Picture, Problem, Progress, Swatch } from '../../components/ui';
import { Icon } from '../../components/Icon';
import { colorName } from '../../i18n/colors';
import { count, number, percent, pieces as piecesText } from '../../i18n/format';
import { compareNames, matches } from '../../i18n/search';
import { byQuantity, colorsBySize, searchText } from './lists';
import { Keys, LastActions, People, Toast } from './side';
import { useCounting } from './useCounting';
import { numbersOf, usePieceCards } from './usePieceCards';

export function CheckPage() {
  const id = Number(useParams().id);
  const details = useSet(id);
  const sets = useSets();
  const code = useSetCode();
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
          <PageHeader title={details.data.set.name} note={code(details.data.set)} back="/set"
            photo={details.data.set.status === 'to_sort' && <Picture src={details.data.set.imageUrl} className="header-photo" />}>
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
  const change = useChangeSet(set.id);

  const [text, setText] = useState('');
  const query = useDeferredValue(text.trim());
  const [color, setColor] = useState<number | null>(null);
  const [onlyMissing, setOnlyMissing] = useState(false);

  const numbers = numbersOf(counting.pending);
  const { missingOf } = numbers;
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

  const shown = [...results, ...groups.flatMap((g) => g.keys), ...spares];
  const search = useRef<HTMLInputElement>(null);
  const { card, people, describe, onSearchKey, taken, clearTaken, leave, cardsProps } =
    usePieceCards({ setId: set.id, pieces: details.pieces, colors, counting, numbers, shown, text, query, search });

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
        <Keys />
      </aside>

      <div className="check-main" ref={main} {...cardsProps}>
        <div className="search-row">
          <input ref={search} className="search" type="search" autoFocus={withMouse} value={text} placeholder="Cerca per nome o codice" aria-label="Cerca un pezzo per nome o codice" autoComplete="off" onFocus={leave}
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
            note={`${count(details.minifigs, 'minifigura', 'minifigure')}. Restano con il set, ma non si contano.`} />
        )}
      </div>

      <div className="check-bar">
        {people.length > 0 && <People people={people} />}
        <button type="button" className="button" disabled={!counting.last} onClick={counting.undo}><Icon name="undo" size={20} />Annulla</button>
        <button type="button" className={onlyMissing ? 'button' : 'button primary'} onClick={() => setOnlyMissing(!onlyMissing)}>
          {onlyMissing ? 'Vedi tutti' : 'Vedi mancanti'}
        </button>
      </div>
      <Toast text={counting.problem ?? taken ?? (change.isError ? 'Non salvato. Riprova.' : null)} onClose={() => { counting.clearProblem(); clearTaken(); change.reset(); }} />
    </div>
  );
}

function Totals({ set, found }: { set: SetSummary; found: number }) {
  const missing = set.expected - found;
  return (
    <section className="totals" aria-label="Completamento">
      <Picture src={set.imageUrl} className="totals-photo" />
      <div>
        <p><b>{percent(found, set.expected)}%</b><span>{number(found)} di {number(set.expected)}</span></p>
        <Progress found={found} expected={set.expected} />
        <p className="totals-missing">{missing === 0 ? 'Non manca niente!' : missing === 1 ? 'Manca 1 pezzo' : `Mancano ${piecesText(missing)}`}</p>
      </div>
    </section>
  );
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

function byColor(all: Piece[], visible: Piece[], colors: Map<number, Color>) {
  return colorsBySize(all.filter((p) => p.kind === 'normal'), colors)
    .map((color) => ({ color, pieces: visible.filter((p) => p.colorId === color.id) }))
    .filter((g) => g.pieces.length > 0);
}
