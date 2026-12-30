import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useRef, useState } from 'react';
import { Link, Outlet } from 'react-router';
import { ApiError, errorMessage } from '../../api/client';
import { partKey } from '../../api/live';
import { sendChange } from '../../api/outbox';
import { useSets, useTray } from '../../api/queries';
import type { Allocation, PlaceTaken, SetSummary, Suggestion, TrayItem } from '../../api/types';
import { useLastActions } from '../../api/useLastActions';
import { useDestinations, withChoice } from '../../components/destinations';
import { withMouse } from '../../components/device';
import { opensDialog } from '../../components/Dialog';
import { Icon } from '../../components/Icon';
import { useNames } from '../../components/people';
import { useSetCode } from '../../components/sets';
import { Loading, PageHeader, Picture, Problem } from '../../components/ui';
import { colorName } from '../../i18n/colors';
import { number, pieces } from '../../i18n/format';
import { Toast } from '../check/side';
import { openTray } from './arrivals';
import { markSeen, useIsNew } from './seen';
import { setSound, useSound } from './sound';

/** Pieces that leave the tray, each with the sets it goes to. */
type Leaving = { item: TrayItem; allocations: Allocation[] }[];

/** Pieces found and to be put away: one by one, or set by set. */
export function TrayPage() {
  const tray = useTray();
  const sound = useSound();
  const [bySet, setBySet] = useState(false);
  const { putAway, problem, clearProblem } = usePutAway();
  const undo = useLastActions('tray');
  const items = tray.data ?? [];
  const total = items.reduce((sum, i) => sum + i.quantity, 0);

  useEffect(openTray, []);
  // On PC everything is already open: it has been seen when leaving the page.
  const latest = useRef(items);
  latest.current = items;
  useEffect(() => () => { if (withMouse) markSeen(latest.current, latest.current); }, []);

  return (
    <div className="page tray">
      <PageHeader title={total > 0 ? `Vassoio: ${pieces(total)}` : 'Vassoio'}>
        <button type="button" className="button small sound" aria-label={sound ? 'Suono attivo' : 'Suono spento'} aria-pressed={sound} onClick={() => setSound(!sound)}><Icon name={sound ? 'sound' : 'mute'} size={20} /><b>Suono <span>{sound ? 'attivo' : 'spento'}</span></b></button>
      </PageHeader>
      {tray.isPending && <Loading />}
      {tray.isError && !tray.data && <Problem error={tray.error} />}
      {items.length > 0 && (
        <div className="tabs" role="group" aria-label="Vista">
          <button type="button" aria-pressed={!bySet} onClick={() => setBySet(false)}>Pezzi</button>
          <button type="button" aria-pressed={bySet} onClick={() => setBySet(true)}>Set</button>
        </div>
      )}
      {items.length > 0 && (bySet
        ? <BySet items={items} onPutAway={putAway} onChoose={() => setBySet(false)} />
        : <Pieces items={items} onPutAway={putAway} />)}
      {tray.data && items.length === 0 && (
        <section className="empty">
          <Icon name="check" size={56} />
          <h2>Il vassoio è vuoto</h2>
          <p>I pezzi segnati in “Cerca i pezzi” dal PC appaiono qui, con il set in cui metterli.</p>
        </section>
      )}
      {undo.last && <button type="button" className="button small tray-undo" disabled={!undo.canUndo} onClick={() => void undo.undo()}><Icon name="undo" size={18} />Annulla l’ultima<span className="hint">{describe(undo.last.type, undo.last.moves)}</span></button>}
      <Toast text={problem ?? undo.problem} onClose={() => { clearProblem(); undo.clearProblem(); }} />
      <Outlet />
    </div>
  );
}

function describe(type: string, moves: { name: string; place: string; quantity: number }[]) {
  const inTray = moves.filter((m) => m.place === 'tray');
  const what = inTray.length === 1 ? inTray[0]!.name : `${number(inTray.length)} tipi di pezzo`;
  return type === 'correct' ? `Correzione: ${what}` : `${number(-inTray.reduce((sum, m) => sum + m.quantity, 0))} messi via: ${what}`;
}

/** Takes the pieces off the list at once. If the server refuses they come back, with the new sets. */
function usePutAway() {
  const client = useQueryClient();
  const nameOf = useNames();
  const [problem, setProblem] = useState<string | null>(null);
  const putAway = async (leaving: Leaving) => {
    setProblem(null);
    await client.cancelQueries({ queryKey: ['tray'] });
    const gone = new Map(leaving.map((l) => [partKey(l.item), l.allocations.reduce((sum, a) => sum + a.quantity, 0)]));
    client.setQueryData<TrayItem[]>(['tray'], (items) => items?.map((i) => without(i, gone.get(partKey(i)) ?? 0, leaving)).filter((i) => i.quantity > 0));
    try {
      await sendChange(client, '/tray/placements', { items: leaving.map(({ item, allocations }) => ({ partNum: item.partNum, colorId: item.colorId, allocations })) });
    } catch (error) {
      let text = errorMessage(error);
      if (error instanceof ApiError && error.code === 'slot_taken') {
        const { takenBy, takenSetId } = error.body as PlaceTaken;
        const name = client.getQueryData<SetSummary[]>(['sets'])?.find((s) => s.id === takenSetId)?.name ?? 'quel set';
        text = `${takenBy === null ? 'Non c’è più posto in' : `${nameOf(takenBy)} ha appena messo via gli ultimi pezzi che servivano a`} ${name}. Guarda dove vanno adesso.`;
      } else if (error instanceof ApiError && error.code === 'already_moved') text = 'Questi pezzi non sono più nel vassoio: qualcuno li ha già messi via.';
      setProblem(text);
      for (const key of ['parts', 'sets']) void client.invalidateQueries({ queryKey: [key] });
    }
    void client.invalidateQueries({ queryKey: ['tray'] });
  };
  return { putAway, problem, clearProblem: () => setProblem(null) };
}

/** What stays of a piece until the server answers. */
function without(item: TrayItem, quantity: number, leaving: Leaving): TrayItem {
  if (quantity === 0) return item;
  const gone = leaving.find((l) => partKey(l.item) === partKey(item))!.allocations;
  const allocations = item.where.allocations.filter((a) => !gone.some((g) => g.setId === a.setId && g.kind === a.kind));
  return { ...item, quantity: item.quantity - quantity, where: { ...item.where, allocations } };
}

function Pieces({ items, onPutAway }: { items: TrayItem[]; onPutAway: (leaving: Leaving) => void }) {
  const isNew = useIsNew();
  // The sets stay the same while a piece is open: the person is already walking there.
  const [open, setOpen] = useState<{ key: string; quantity: number; where: Suggestion } | null>(null);
  const toggle = (item: TrayItem) => {
    const key = partKey(item);
    markSeen([item], items);
    setOpen(open?.key === key ? null : { key, quantity: item.quantity, where: item.where });
  };
  return (
    <div className="tray-pieces">
      <div className="tray-head" aria-hidden="true"><span>Pezzo, i nuovi in fondo</span><span>Quantità</span><span>Dove va</span><span>Azione</span></div>
      <ul>{items.map((item) => {
        const key = partKey(item);
        const opened = open?.key === key;
        return <PieceRow key={key} item={item} where={opened && open.quantity === item.quantity ? open.where : item.where} open={opened} isNew={isNew(item)}
          onToggle={() => toggle(item)} onPutAway={(allocations) => { setOpen(null); onPutAway([{ item, allocations }]); }} />;
      })}</ul>
    </div>
  );
}

function PieceRow({ item, where, open, isNew, onToggle, onPutAway }: {
  item: TrayItem; where: Suggestion; open: boolean; isNew: boolean; onToggle: () => void; onPutAway: (allocations: Allocation[]) => void;
}) {
  const destinations = useDestinations();
  const sets = useSets().data;
  const code = useSetCode();
  const picture = <Picture src={item.imageUrl} className="piece-photo" />;
  const name = <span className="tray-name"><b>{item.name}</b><span>{colorName(item.colorName)}, {item.partNum}</span></span>;
  const label = isNew && <span className="new-label">Nuovo</span>;
  const quantity = <b className="tray-quantity">{number(item.quantity)}</b>;
  return (
    <li className={open ? 'tray-piece open' : 'tray-piece'}>
      {withMouse
        ? <><span className="tray-open">{picture}{name}{label}</span>{quantity}</>
        : <button type="button" className="tray-open" aria-expanded={open} onClick={onToggle}>{picture}{name}{label}{quantity}</button>}
      <div className="tray-where">
        {destinations(where.allocations).map((d) => (
          <p key={d.set?.id ?? 'extra'}>
            <b className="tray-amount">{number(d.quantity)}</b>
            {d.set ? <Picture src={d.set.imageUrl} className="tray-photo" /> : <span className="tray-photo extra" aria-hidden="true">+</span>}
            <span><b>{d.set?.name ?? 'In più'}</b>
              {d.set && <span><b className="set-code">{code(d.set)}</b>{d.spares > 0 && (d.spares === d.quantity ? ' · come scorta' : ` · ${number(d.spares)} di scorta`)}</span>}</span>
          </p>
        ))}
        {where.toChoose > 0 && (
          <div className="tray-choose">
            <p>{where.allocations.length > 0 ? `Gli altri ${number(where.toChoose)} possono` : 'Può'} essere di una minifigure. Scegli tu dove:</p>
            {where.choices.map((c) => {
              const set = sets?.find((s) => s.id === c.setId);
              return set && <button key={c.setId} type="button" className="button small" onClick={() => onPutAway(withChoice(where, c.setId))}><Picture src={set.imageUrl} className="tray-photo" /><span>{set.name}<b className="set-code">{code(set)}</b></span></button>;
            })}
            <button type="button" className="button small" onClick={() => onPutAway(withChoice(where, null))}>Non lo so, in “In più”</button>
          </div>
        )}
      </div>
      <div className="tray-actions">
        <Link className="button" to={`/vassoio/correggi/${encodeURIComponent(item.partNum)}/${item.colorId}`} state={opensDialog}>Correggi</Link>
        {where.toChoose === 0 && <button type="button" className="button primary" onClick={() => onPutAway(where.allocations)}>{item.quantity === 1 ? 'Messo via' : 'Messi via'}</button>}
      </div>
    </li>
  );
}

/** The same pieces by set, to put away everything that goes in one place. */
function BySet({ items, onPutAway, onChoose }: { items: TrayItem[]; onPutAway: (leaving: Leaving) => void; onChoose: () => void }) {
  const sets = useSets().data;
  const code = useSetCode();
  const groups = new Map<number | null, Leaving>();
  for (const item of items) {
    for (const setId of new Set(item.where.allocations.map((a) => a.setId))) {
      const allocations = item.where.allocations.filter((a) => a.setId === setId);
      groups.set(setId, [...(groups.get(setId) ?? []), { item, allocations }]);
    }
  }
  const setOf = (id: number | null) => sets?.find((s) => s.id === id);
  // As in "I miei set", with "In più" last.
  const position = (id: number | null) => (id === null ? Infinity : sets?.findIndex((s) => s.id === id) ?? 0);
  const order = [...groups].sort(([a], [b]) => position(a) - position(b));
  const toChoose = items.reduce((sum, i) => sum + i.where.toChoose, 0);
  const amount = (allocations: Allocation[]) => allocations.reduce((sum, a) => sum + a.quantity, 0);
  return (
    <div className="tray-sets">
      {order.map(([setId, leaving]) => {
        const set = setOf(setId);
        const total = leaving.reduce((sum, l) => sum + amount(l.allocations), 0);
        return (
          <section key={setId ?? 'extra'}>
            <header className={set ? undefined : 'extra'}>
              {set ? <Picture src={set.imageUrl} className="tray-photo" /> : <span className="tray-photo extra" aria-hidden="true">+</span>}
              <h2>{set?.name ?? 'In più'}{set && <b className="set-code">{code(set)}</b>}<span>{pieces(total)} dal vassoio</span></h2>
            </header>
            <ul>{leaving.map(({ item, allocations }) => (
              <li key={partKey(item)}><Picture src={item.imageUrl} className="piece-photo" /><span className="tray-name"><b>{item.name}</b><span>{colorName(item.colorName)}, {item.partNum}</span></span><b className="tray-quantity">{number(amount(allocations))}</b></li>
            ))}</ul>
            <button type="button" className="button primary" onClick={() => onPutAway(leaving)}>{total === 1 ? 'Messo via' : 'Messi via tutti'}</button>
          </section>
        );
      })}
      {toChoose > 0 && (
        <section>
          <header className="extra"><h2>Da scegliere<span>{pieces(toChoose)}</span></h2></header>
          <p>Possono essere di una minifigure: scegli tu il set.</p>
          <button type="button" className="button" onClick={onChoose}>Vai ai pezzi</button>
        </section>
      )}
    </div>
  );
}
