import { useQueryClient } from '@tanstack/react-query';
import { useMemo, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { errorMessage } from '../../api/client';
import { partKey } from '../../api/live';
import { sendChange } from '../../api/outbox';
import { useMissing, useSets } from '../../api/queries';
import type { LogEntry, MissingList, MissingPiece, MissingSet, MissingSource, SetSummary } from '../../api/types';
import { useLastActions } from '../../api/useLastActions';
import { Icon } from '../../components/Icon';
import { useSetCode } from '../../components/sets';
import { Loading, PageHeader, Picture, Problem } from '../../components/ui';
import { useMore } from '../../components/useMore';
import { colorName } from '../../i18n/colors';
import { number, pieces, setNumber } from '../../i18n/format';
import { Toast } from '../check/side';
import { downloadCsv } from './csv';

type Move = (piece: MissingPiece, source: MissingSource, target: MissingSet, quantity: number) => void;

/** What still has to be bought, and where else it can be found at home. */
export function MissingPage() {
  const sets = useSets();
  const [params, setParams] = useSearchParams();
  const toSort = sets.data?.filter((s) => s.status === 'to_sort') ?? [];
  const wanted = Number(params.get('set'));
  const set = toSort.find((s) => s.id === wanted);
  const setId = set?.id ?? null;
  const missing = useMissing(setId);
  const { move, dismantle, problem, clearProblem } = useActions(setId);
  const undo = useLastActions('transfer');
  const code = useSetCode();

  const list = missing.data;
  const keys = useStableOrder(list, setId);
  const byKey = new Map(list?.pieces.map((p) => [partKey(p), p]));
  const all = keys.flatMap((k) => byKey.get(k) ?? []);
  // Without a BrickLink code they are not in the file: they are listed apart.
  const coded = all.filter((p) => p.bricklinkId !== null);
  const byHand = all.filter((p) => p.bricklinkId === null);
  const { visible, more } = useMore(coded, `${setId}`);

  const totals = new Map(list?.sets.map((s) => [s.setId, s.missing]));
  const total = list?.sets.reduce((sum, s) => sum + s.missing, 0) ?? 0;
  const undoButton = undo.last && (
    <button type="button" className="button small missing-undo" disabled={!undo.canUndo} onClick={() => void undo.undo()}>
      <Icon name="undo" size={18} />Annulla l’ultimo spostamento<span className="hint">{describe(undo.last, sets.data)}</span>
    </button>
  );
  const downloads = list && list.pieces.length > 0 && (
    <>
      {Array.from({ length: list.bricklinkFiles }, (_, i) => (
        <a key={i} className="button primary" download href={`/api/missing/export?${setId === null ? '' : `setId=${setId}&`}file=${i + 1}`}>
          {list.bricklinkFiles === 1 ? 'Scarica per BrickLink' : `BrickLink, parte ${i + 1} di ${list.bricklinkFiles}`}
        </a>
      ))}
      <button type="button" className="button" onClick={() => downloadCsv(all, `mancanti-${set ? setNumber(set.setNum) : 'tutti'}.csv`)}>Scarica il CSV</button>
    </>
  );
  const rows = (shown: MissingPiece[]) => (
    <ul>{shown.map((p) => <Row key={partKey(p)} piece={p} setId={setId} sets={sets.data!} onMove={move} onDismantle={dismantle} />)}</ul>
  );

  return (
    <div className="page missing">
      <PageHeader title="Pezzi mancanti"><div className="missing-wide missing-downloads">{downloads}</div></PageHeader>
      {(sets.isPending || (missing.isPending && toSort.length > 0)) && <Loading />}
      {missing.isError && !list && <Problem error={missing.error} />}
      {sets.data && toSort.length === 0 && <p className="notice">Non hai set da smistare. <Link to="/set/aggiungi">Aggiungi un set</Link></p>}
      {toSort.length > 0 && (
        <div className="missing-set">
          {set ? <Picture src={set.imageUrl} className="missing-picture" /> : <span className="picture missing-picture" aria-hidden="true"><Icon name="brick" size={40} /></span>}
          <label>
            <span>Set</span>
            <select value={setId ?? ''} onChange={(e) => setParams(e.target.value ? { set: e.target.value } : {}, { replace: true })}>
              <option value="">Tutti i set{list && `, ${pieces(total)}`}</option>
              {toSort.map((s) => <option key={s.id} value={s.id}>{code(s)} {s.name}{totals.has(s.id) && `, ${pieces(totals.get(s.id)!)}`}</option>)}
            </select>
          </label>
          <div className="missing-wide">{undoButton}</div>
        </div>
      )}
      {list && toSort.length > 0 && (
        <>
          <ul className="missing-notes">
            {list.tray > 0 && <li>{list.tray === 1 ? '1 pezzo è nel vassoio e non è in lista.' : `${number(list.tray)} pezzi sono nel vassoio e non sono in lista.`}</li>}
            {all.some((p) => p.sources.some((s) => s.built)) && <li>“Smontalo” fa diventare da smistare un set montato, con tutti i suoi pezzi dentro.</li>}
            {byHand.length > 0 && <li>{byHand.length === 1 ? '1 tipo di pezzo non ha un codice BrickLink: è in fondo' : `${number(byHand.length)} tipi di pezzo non hanno un codice BrickLink: sono in fondo`}, da cercare a mano.</li>}
            {list.bricklinkFiles > 1 && <li>La lista per BrickLink è divisa in {list.bricklinkFiles} file: caricali uno alla volta.</li>}
            {list.bricklinkFiles > 0 && <li>Su BrickLink carica il file una volta sola: le quantità si sommano.</li>}
          </ul>
          {list.pieces.length === 0 && (
            <section className="empty"><Icon name="check" size={56} /><h2>Non manca niente</h2><p>{list.tray > 0 ? 'Il resto è nel vassoio: mettilo via.' : 'Non c’è niente da comprare.'}</p></section>
          )}
          {coded.length > 0 && (
            <div className="missing-list">
              <div className="missing-head" aria-hidden="true"><span>Pezzo</span><span>Colore</span><span>Codice</span><span>Mancano</span><span>Dove altro si trova</span></div>
              {rows(visible)}
              {more}
            </div>
          )}
          {byHand.length > 0 && !more && (
            <section className="missing-list">
              <h2>Da cercare a mano, senza codice BrickLink</h2>
              {rows(byHand)}
            </section>
          )}
        </>
      )}
      {(downloads || undoButton) && <div className="missing-phone missing-bar">{undoButton}<div className="missing-downloads">{downloads}</div></div>}
      <Toast text={problem ?? undo.problem} onClose={() => { clearProblem(); undo.clearProblem(); }} />
    </div>
  );
}

/** The pieces stay where they are while moving them: the order changes only with another set. */
function useStableOrder(list: MissingList | undefined, setId: number | null) {
  const last = useRef<{ setId: number | null; keys: string[] }>({ setId: null, keys: [] });
  return useMemo(() => {
    if (!list) return [];
    const now = list.pieces.map(partKey);
    const present = new Set(now);
    const before = last.current.setId === setId ? last.current.keys : [];
    const known = new Set(before);
    last.current = { setId, keys: [...before.filter((k) => present.has(k)), ...now.filter((k) => !known.has(k))] };
    return last.current.keys;
  }, [list, setId]);
}

function describe(entry: LogEntry, sets: SetSummary[] | undefined) {
  const to = entry.moves.find((m) => m.quantity > 0);
  if (!to) return '';
  return `${number(to.quantity)} ${to.name} in ${sets?.find((s) => s.id === to.setId)?.name ?? 'un set'}`;
}

/** Numbers change at once. If the server refuses, they are asked again. */
function useActions(setId: number | null) {
  const client = useQueryClient();
  const [problem, setProblem] = useState<string | null>(null);

  const send = async (change: (list: MissingList) => MissingList, path: string, body: object) => {
    setProblem(null);
    await client.cancelQueries({ queryKey: ['missing', setId] });
    client.setQueryData<MissingList>(['missing', setId], (list) => list && change(list));
    try {
      await sendChange(client, path, body);
    } catch (error) {
      setProblem(errorMessage(error));
      for (const key of ['missing', 'sets', 'parts']) void client.invalidateQueries({ queryKey: [key] });
    }
  };

  const move: Move = (piece, source, target, quantity) => void send((list) => afterMove(list, piece, source, target, quantity),
    '/transfers', { partNum: piece.partNum, colorId: piece.colorId, fromSetId: source.setId, toSetId: target.setId, quantity });
  const dismantle = (id: number) => void send(
    (list) => ({ ...list, pieces: list.pieces.map((p) => ({ ...p, sources: p.sources.map((s) => (s.setId === id ? { ...s, built: false } : s)) })) }),
    `/sets/${id}/dismantle`, {});

  return { move, dismantle, problem, clearProblem: () => setProblem(null) };
}

/** As the server will do it: the spares leave first. */
function afterMove(list: MissingList, piece: MissingPiece, source: MissingSource, target: MissingSet, quantity: number): MissingList {
  let left = quantity;
  const take = (there: number) => { const now = Math.min(left, there); left -= now; return there - now; };
  const spare = take(source.spare);
  const normal = take(source.normal);
  const rest = { ...source, spare, normal, minifig: take(source.minifig) };
  const less = (s: MissingSet) => (s.setId === target.setId ? { ...s, missing: s.missing - quantity } : s);
  return {
    ...list,
    sets: list.sets.map(less),
    pieces: list.pieces.map((p) => (partKey(p) !== partKey(piece) ? p : {
      ...p,
      missing: p.missing - quantity,
      targets: p.targets.map(less).filter((t) => t.missing > 0),
      sources: p.sources.map((s) => (s.setId === source.setId ? rest : s)).filter((s) => s.normal + s.spare + s.minifig > 0),
    })).filter((p) => p.missing > 0),
  };
}

function Row({ piece, setId, sets, onMove, onDismantle }: { piece: MissingPiece; setId: number | null; sets: SetSummary[]; onMove: Move; onDismantle: (setId: number) => void }) {
  const color = colorName(piece.colorName);
  return (
    <li className="missing-piece">
      <span className="missing-what">
        <Picture src={piece.imageUrl} className="piece-photo" />
        <span className="tray-name">
          <b>{piece.name}</b>
          <span className="missing-sub">{color}, {piece.partNum}</span>
          {piece.tray > 0 && <span>{number(piece.tray)} nel vassoio</span>}
        </span>
      </span>
      <span className="missing-col">{color}</span>
      <span className="missing-col">{piece.partNum}</span>
      <b className="missing-count">{number(piece.missing)}</b>
      <div className="missing-sources">
        {piece.sources.map((source) => <Source key={source.setId ?? 'extra'} piece={piece} source={source} setId={setId} sets={sets} onMove={onMove} onDismantle={onDismantle} />)}
        {piece.sources.length === 0 && <p className="missing-none">Nessun altro set</p>}
      </div>
    </li>
  );
}

/** One place where the piece is, with what can be done with it. */
function Source({ piece, source, setId, sets, onMove, onDismantle }: {
  piece: MissingPiece; source: MissingSource; setId: number | null; sets: SetSummary[]; onMove: Move; onDismantle: (setId: number) => void;
}) {
  const code = useSetCode();
  const set = sets.find((s) => s.id === source.setId);
  const there = source.normal + source.spare + source.minifig;
  // With all the sets on screen it goes to the one the rule would choose.
  const target = piece.targets.find((t) => (setId === null || t.setId === setId) && t.setId !== source.setId);
  const quantity = target ? Math.min(there, target.missing) : 0;
  const toSet = sets.find((s) => s.id === target?.setId);
  if (source.setId !== null && !set) return null;
  // Two copies have the same name.
  const copy = toSet && code(toSet).includes(', ') ? `, ${code(toSet).split(', ')[1]}` : '';
  const it = quantity === 1 ? 'Se lo prendi' : 'Se li prendi';
  return (
    <div className="missing-source">
      <span className="missing-where">
        <b>{number(there)} in {set ? set.name : '“In più”'}</b>
        {set && <span>{code(set)}{source.built && ', montato'}</span>}
        {set && !source.built && quantity > 0 && <span>{quantity <= source.spare ? (quantity === 1 ? 'È una sua scorta' : 'Sono scorte sue') : `${it}, resta incompleto`}</span>}
      </span>
      {source.built
        ? <button type="button" className="button small" onClick={() => onDismantle(source.setId!)}>Smontalo</button>
        : quantity > 0 && <button type="button" className="button small" onClick={() => onMove(piece, source, target!, quantity)}>Sposta {number(quantity)}{setId === null && toSet && ` in ${toSet.name}${copy}`}</button>}
    </div>
  );
}
