import { useDeferredValue, useEffect, useLayoutEffect, useMemo, useRef } from 'react';
import { Link, Outlet, useLocation, useMatch, useNavigate, useParams } from 'react-router';
import { partKey, setHere } from '../../api/live';
import { useParts } from '../../api/queries';
import type { Color, Part, PartList } from '../../api/types';
import { isPhone } from '../../components/device';
import { opensDialog } from '../../components/Dialog';
import { Icon } from '../../components/Icon';
import { Loading, PageHeader, Picture, Problem, Swatch } from '../../components/ui';
import { useMore } from '../../components/useMore';
import { categoryName } from '../../i18n/categories';
import { colorName } from '../../i18n/colors';
import { number } from '../../i18n/format';
import { compareNames, matches } from '../../i18n/search';
import { searchText } from '../check/lists';
import { clearPhoto } from '../photo/photo';
import { clearSearch, setBag, setFilters, sizeOf, toFind, useFilters, type Filters } from './filters';
import { Placed } from './Placed';
import type { WhereState } from './WherePage';

/** Phone and tablet: from the piece in the hand to its set. On the phone one thing at a time, on the tablet side by side. */
export function SortPage() {
  const parts = useParts();
  const filters = useFilters();
  const photo = useMatch('/smista/foto') !== null;
  const open = useParams().partNum !== undefined || photo;
  useEffect(() => { setHere(null, null); }, []);

  // On the phone the list disappears while looking at a piece: coming back, it must be where it was.
  const scroll = useRef(0);
  useLayoutEffect(() => { if (isPhone()) window.scrollTo(0, open ? 0 : scroll.current); }, [open]);

  const known = parts.data?.colors.some((c) => c.id === filters.color) ?? false;
  return (
    <div className={open ? 'page sort open' : 'page sort'}>
      <div className="sort-list">
        <PageHeader title={known ? 'Che pezzo hai in mano?' : 'Di che colore è il sacchetto?'} />
        {parts.isPending && <Loading />}
        {parts.isError && !parts.data && <Problem error={parts.error} />}
        {parts.data && (parts.data.pieces.length === 0
          ? <p className="notice">Non hai set da smistare. <Link to="/set/aggiungi">Aggiungi un set</Link></p>
          : known ? <Pieces list={parts.data} filters={filters} open={open} onOpen={() => { scroll.current = window.scrollY; }} />
          : <Colors list={parts.data} />)}
      </div>
      <div className="sort-side">
        {!open && <p className="sort-hint">{known ? 'Tocca il pezzo che hai in mano: qui appare il set in cui metterlo.' : 'Scegli il colore, poi tocca il pezzo che hai in mano.'}</p>}
        <Outlet />
        <Placed />
      </div>
    </div>
  );
}

/** All the colors, those with the most pieces to find first. */
export function Colors({ list }: { list: PartList }) {
  const totals = new Map<number, number>();
  for (const p of list.pieces) totals.set(p.colorId, (totals.get(p.colorId) ?? 0) + toFind(p));
  const colors = [...list.colors].sort((a, b) => (totals.get(b.id) ?? 0) - (totals.get(a.id) ?? 0) || a.id - b.id);
  return (
    <ul className="bags">{colors.map((c) => (
      <li key={c.id}><button type="button" onClick={() => { setBag(c.id); window.scrollTo(0, 0); }}>
        <Swatch color={c} /><span><b>{colorName(c.name)}</b>{(totals.get(c.id) ?? 0) === 0 ? 'completo' : `${number(totals.get(c.id)!)} da trovare`}</span>
      </button></li>
    ))}</ul>
  );
}

/** The bag and the colors easily mixed up with it. */
export function ColorChips({ list, filters }: { list: PartList; filters: Filters }) {
  const colors = new Map(list.colors.map((c) => [c.id, c]));
  const bag = colors.get(filters.bag!) ?? colors.get(filters.color!)!;
  return (
    <div className="chips">
      {[bag, ...bag.similar.map((id) => colors.get(id)!)].map((c) => (
        <button key={c.id} type="button" className="chip" aria-pressed={filters.color === c.id} onClick={() => setFilters({ color: c.id, category: null, size: null })}>
          <Swatch color={c} />{colorName(c.name)}
        </button>
      ))}
      <button type="button" className="chip other" onClick={() => setBag(null)}>Altri colori</button>
    </div>
  );
}

/** Pieces that pass the filters. The window of the filters uses it too, to say how many they are. */
export function filterParts(list: PartList, { color, text, category, size }: Filters): Part[] {
  const colors = new Map<number, Color>(list.colors.map((c) => [c.id, c]));
  const query = text.trim();
  const inColor = list.pieces.filter((p) => p.colorId === color && (category === null || p.category === category) && (size === null || sizeOf(p) === size));
  const exact = inColor.filter((p) => p.partNum.toLowerCase() === query.toLowerCase());
  return exact.length > 0 || !query ? (exact.length > 0 ? exact : inColor) : inColor.filter((p) => matches(searchText(p, colors.get(p.colorId)), query));
}

function Pieces({ list, filters, open, onOpen }: { list: PartList; filters: Filters; open: boolean; onOpen: () => void }) {
  const navigate = useNavigate();
  const opened = useParams();
  // On the tablet the list stays beside the open page, which is replaced.
  const here = useLocation().state as WhereState | null;
  const state: WhereState = { back: open ? here?.back : 1 };
  const { color, text: typed, category, size } = filters;
  const text = useDeferredValue(typed.trim());

  // Sorted when it opens or when a filter changes, then the pieces stay in place while putting them away.
  const latest = useRef(list);
  latest.current = list;
  const signature = `${color}/${text}/${category}/${size}/${list.pieces.length}`;
  const keys = useMemo(() => {
    const order = compareNames(text);
    return filterParts(latest.current, { bag: null, color, text, category, size })
      .sort((a, b) => (text ? order(a.name, b.name) : 0) || toFind(b) - toFind(a) || b.spares - a.spares || b.minifigs - a.minifigs)
      .map(partKey);
  }, [signature]);
  const { visible, more } = useMore(keys, signature);
  const byKey = new Map(list.pieces.map((p) => [partKey(p), p]));
  const active = (category === null ? 0 : 1) + (size === null ? 0 : 1);

  return (
    <>
      <ColorChips list={list} filters={filters} />
      <div className="sort-search">
        <input className="search" type="search" value={typed} placeholder="Nome o misura" aria-label="Cerca un pezzo per nome, misura o codice" autoComplete="off" enterKeyHint="search"
          onChange={(e) => setFilters({ text: e.target.value })} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
        <Link className={active ? 'button primary' : 'button'} to="/smista/filtri" state={opensDialog}>Filtri{active > 0 && ` (${active})`}</Link>
        <Link className="button primary camera" to="/smista/foto" replace={open} state={state} aria-label="Riconosci il pezzo con una foto" onClick={() => { onOpen(); clearPhoto(); }}><Icon name="camera" size={28} /></Link>
      </div>
      {active > 0 && (
        <div className="chips">
          {category !== null && <button type="button" className="chip on" onClick={() => setFilters({ category: null, size: null })} aria-label={`Togli il filtro ${categoryName(category)}`}>{categoryName(category)}<Icon name="close" size={16} /></button>}
          {size !== null && <button type="button" className="chip on" onClick={() => setFilters({ size: null })} aria-label={`Togli il filtro ${size}`}>{size === 'other' ? 'Senza misura' : size}<Icon name="close" size={16} /></button>}
        </div>
      )}
      {keys.length === 0 && <p className="notice">Nessun pezzo così in questo colore.</p>}
      <ul className="sort-pieces">{visible.map((key) => {
        const part = byKey.get(key);
        const selected = part && opened.partNum === part.partNum && Number(opened.colorId) === part.colorId;
        return part && (
          <li key={key}><button type="button" aria-pressed={selected} onClick={() => {
            onOpen();
            void navigate(`/smista/pezzo/${encodeURIComponent(part.partNum)}/${part.colorId}`, { replace: open, state });
          }}>
            <Picture src={part.imageUrl} className="piece-photo" />
            <span className="sort-text"><b>{part.name}</b><span>{part.partNum}</span></span>
            <Need part={part} />
          </button></li>
        );
      })}</ul>
      {more}
      {!more && (
        <div className="notice sort-extra">
          <p><b>Non lo trovi?</b> Guarda nei colori simili. Se non c’è nemmeno lì, non serve a nessuno dei tuoi set: mettilo in “In più”.</p>
          {(typed || active > 0) && <button type="button" className="button small" onClick={clearSearch}>Togli i filtri</button>}
        </div>
      )}
    </>
  );
}

/** How many are to be found or, when none, what else the piece is good for. */
export function Need({ part }: { part: Part }) {
  const count = toFind(part);
  if (count > 0) return <span className="sort-need"><b>{number(count)}</b>da trovare</span>;
  return <span className="sort-need">{part.tray > 0 && part.missing > 0 ? 'nel vassoio' : part.spares > 0 ? 'solo scorta' : part.minifigs > 0 ? 'minifigure' : <><Icon name="check" />completo</>}</span>;
}
