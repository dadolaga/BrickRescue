import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Navigate, useLocation, useNavigate, useParams } from 'react-router';
import { api, ApiError, errorMessage } from '../../api/client';
import { sendChange } from '../../api/outbox';
import { useParts, useSets } from '../../api/queries';
import type { Part, PlaceTaken, Suggestion } from '../../api/types';
import { useDestinations, withChoice, type Destination } from '../../components/destinations';
import { Icon } from '../../components/Icon';
import { useNames } from '../../components/people';
import { useSetCode } from '../../components/sets';
import { Loading, Picture, Problem } from '../../components/ui';
import { colorName } from '../../i18n/colors';
import { count, number, percent } from '../../i18n/format';
import { clearSearch } from './filters';

const max = 999;

/** "Dove metterlo". */
export function WherePage() {
  const { partNum, colorId } = useParams();
  const parts = useParts();
  const part = parts.data?.pieces.find((p) => p.partNum === partNum && p.colorId === Number(colorId));
  if (parts.isPending) return <Loading />;
  if (!part) return <Navigate to="/smista" replace />;
  return <Where key={`${partNum}/${colorId}`} part={part} color={parts.data!.colors.find((c) => c.id === part.colorId)!.name} />;
}

function Where({ part, color }: { part: Part; color: string }) {
  const client = useQueryClient();
  const navigate = useNavigate();
  const fromList = (useLocation().state as { fromList?: boolean } | null)?.fromList;
  /** As the back button of the phone does. */
  const close = () => void (fromList ? navigate(-1) : navigate('/smista', { replace: true }));
  const nameOf = useNames();
  const sets = useSets().data;
  const code = useSetCode();
  const destinations = useDestinations();
  const [quantity, setQuantity] = useState(1);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [taken, setTaken] = useState<PlaceTaken | null>(null);

  // It does not follow the changes of the others: the person is already walking to that set. The server checks when saving.
  const query = useQuery({
    queryKey: ['suggestion', part.partNum, part.colorId, quantity],
    queryFn: () => api<Suggestion>('GET', `/suggestions?${new URLSearchParams({ partNum: part.partNum, colorId: String(part.colorId), quantity: String(quantity) })}`),
    placeholderData: keepPreviousData,
    staleTime: Infinity,
    gcTime: 0,
    refetchOnReconnect: false,
  });
  const where = query.data;
  const ready = where?.quantity === quantity && !query.isPlaceholderData && !busy;

  const change = (value: number) => {
    setQuantity(Math.min(max, Math.max(1, value)));
    setTaken(null);
    setProblem(null);
  };

  const save = async (setId: number | null = null) => {
    if (!where || !ready) return;
    setBusy(true);
    setProblem(null);
    try {
      await sendChange(client, '/placements', { partNum: part.partNum, colorId: part.colorId, allocations: withChoice(where, setId) });
      clearSearch();
      close();
    } catch (error) {
      if (error instanceof ApiError && error.code === 'slot_taken') {
        const news = error.body as PlaceTaken;
        client.setQueryData(['suggestion', part.partNum, part.colorId, quantity], news.newAllocations);
        setTaken(news);
        window.scrollTo(0, 0);
      } else setProblem(errorMessage(error));
      setBusy(false);
    }
  };

  const places = where ? destinations(where.allocations) : [];
  const takenSet = sets?.find((s) => s.id === taken?.takenSetId);
  const goes = quantity === 1 ? 'Va' : 'Vanno';
  const newTitle = places.some((d) => d.set && d.set !== takenSet) ? `${goes} in un altro set` : places.some((d) => !d.set) ? `${goes} in “In più”` : 'È cambiato il posto';
  return (
    <section className="where">
      <header className="page-header inner">
        <button type="button" className="back" aria-label="Indietro" onClick={close}><Icon name="back" /></button>
        <h1>{taken ? newTitle : part.name}</h1>
      </header>
      {taken && (
        <p className="notice where-taken"><Icon name="warning" />
          <span>{taken.takenBy === null ? 'Non c’è più posto in' : <><b>{nameOf(taken.takenBy)}</b> ha appena messo via gli ultimi pezzi che servivano a</>} <b>{takenSet?.name ?? 'quel set'}</b>. {quantity === 1 ? 'Il tuo adesso va' : 'I tuoi adesso vanno'} qui.</span>
        </p>
      )}
      <div className="where-piece">
        <Picture src={part.imageUrl} className="piece-photo" />
        <div><b>Quanti ne hai?</b><span>{colorName(color)}, {part.partNum}</span></div>
        <div className="stepper">
          <button type="button" aria-label="Uno in meno" disabled={quantity === 1 || busy} onClick={() => change(quantity - 1)}>−</button>
          <input type="text" inputMode="numeric" aria-label="Quanti ne hai?" value={quantity} disabled={busy} onFocus={(e) => e.target.select()}
            onChange={(e) => { const value = Number(e.target.value.replace(/\D/g, '')); if (value > 0) change(value); }} />
          <button type="button" className="plus" aria-label="Uno in più" disabled={quantity === max || busy} onClick={() => change(quantity + 1)}>+</button>
        </div>
      </div>
      {query.isError && <Problem error={query.error} />}
      {query.isPending && <Loading />}
      {places.length > 0 && (
        <div className={places.length === 1 && !where!.toChoose ? 'places single' : 'places'}>
          {places.map((d, i) => <PlaceBlock key={d.set?.id ?? 'extra'} place={d} first={i === 0} alone={places.length === 1 && !where!.toChoose} />)}
        </div>
      )}
      {where && where.toChoose > 0 && (
        <div className="where-choose">
          <p className="big-text">{places.length > 0 && <b>Gli altri {number(where.toChoose)}: </b>}
            {where.choices.length === 1 ? 'Può essere della minifigure di questo set.' : `Può essere delle minifigure di ${number(where.choices.length)} set.`} Scegli tu dove metterlo: non viene contato.</p>
          {where.choices.map((c) => {
            const set = sets?.find((s) => s.id === c.setId);
            return set && (
              <button key={c.setId} type="button" className="where-choice" disabled={!ready} onClick={() => void save(c.setId)}>
                <Picture src={set.imageUrl} className="choice-photo" />
                <span><b>{set.name}</b><b className="set-code">{code(set)}</b>{c.quantity < where.toChoose && <span>Qui ne {c.quantity === 1 ? 'serve 1' : `servono ${number(c.quantity)}`}, gli altri vanno in “In più”</span>}</span>
              </button>
            );
          })}
        </div>
      )}
      {problem && <p className="notice problem" role="alert"><Icon name="warning" />{problem}</p>}
      <div className="where-buttons">
        <button type="button" className="button" onClick={close}>Non è lui</button>
        {where && where.toChoose > 0
          ? <button type="button" className="button" disabled={!ready} onClick={() => void save()}>Non lo so: “In più”</button>
          : <button type="button" className="button primary" disabled={!ready} onClick={() => void save()}>{quantity === 1 ? 'Messo via' : 'Messi via'}</button>}
      </div>
    </section>
  );
}

/** One set, with its picture as large as possible: it is how people recognize where to put the pieces. */
function PlaceBlock({ place: { set, quantity, spares }, first, alone }: { place: Destination; first: boolean; alone: boolean }) {
  const code = useSetCode();
  const onlySpares = spares === quantity;
  const it = quantity === 1 ? 'Mettilo' : 'Mettili';
  if (!set) {
    return (
      <div className="place extra">
        <span className="place-photo" aria-hidden="true">+</span>
        <div><span>{alone ? it : `Mettine ${number(quantity)}`} in</span><b>In più</b><span>{alone ? 'Non serve a nessuno dei tuoi set.' : 'Non servono ad altri set.'}</span></div>
      </div>
    );
  }
  return (
    <div className={onlySpares ? 'place spare' : 'place'}>
      <Picture src={set.imageUrl} className="place-photo" />
      <div>
        <span>{onlySpares ? (quantity === 1 ? 'È una scorta di' : `${number(quantity)} sono la scorta di`) : `${alone ? it : `Mettine ${number(quantity)}`} in`}</span>
        <b>{set.name}</b>
        <b className="set-code">{code(set)}</b>
        <span>{onlySpares ? (quantity === 1 ? 'Tienila con il set, ma non cambia la percentuale.' : 'Tienile con il set, ma non cambiano la percentuale.')
          : <>{first ? 'È il più avanti' : 'Poi viene questo'}: {percent(set.found, set.expected)}%{spares > 0 && `. ${count(spares, 'è di scorta', 'sono di scorta')}`}</>}</span>
      </div>
    </div>
  );
}
