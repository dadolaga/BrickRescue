import { HubConnectionBuilder, HubConnectionState, LogLevel } from '@microsoft/signalr';
import type { QueryClient } from '@tanstack/react-query';
import { meStore } from './me';
import { newRequestId } from './requestId';
import { createStore, useStore } from './store';
import type { Change, LogEntry, OnlinePerson, OperationType, PartList, PieceRef, SetAction, SetDetails, SetSummary, TrayItem } from './types';

export const pieceKey = (p: PieceRef) => `${p.kind}/${p.partNum}/${p.colorId}`;

/** Part and color, whatever the piece is used for. */
export const partKey = (p: { partNum: string; colorId: number }) => `${p.partNum}/${p.colorId}`;

// --- Changes, made here or by others ---

/** Requests sent by this page: what they change is not news for who made them. */
export const myRequests = new Set<string>();

/** Operations already included in the numbers on screen. Answers and events can arrive in any order. */
export const applied = new Set<string>();

// A list that was loading while a change arrived may not include it: it is applied again on top.
let recent: Change[] = [];

function changeSets(sets: SetSummary[], change: Change): SetSummary[] {
  let next = sets.filter((s) => s.id !== change.removedSetId);
  for (const set of change.sets) {
    const old = next.find((s) => s.id === set.id);
    if (!old) next = [...next, set];
    else if (set.revision > old.revision) next = next.map((s) => (s === old ? set : s));
  }
  // As the server does: by order number, and the built ones last.
  return next.sort((a, b) => (a.binNumber === b.binNumber ? a.id - b.id : (a.binNumber ?? Infinity) - (b.binNumber ?? Infinity)));
}

function changeDetails(details: SetDetails, change: Change): SetDetails {
  const set = change.sets.find((s) => s.id === details.set.id);
  const news = new Map(change.pieces.filter((p) => p.setId === details.set.id).map((p) => [pieceKey(p), p.found]));
  return {
    ...details,
    set: set && set.revision > details.set.revision ? set : details.set,
    pieces: news.size === 0 ? details.pieces : details.pieces.map((p) => {
      const found = news.get(pieceKey(p));
      return found === undefined || change.revision <= (p.revision ?? details.loadedRevision ?? 0) ? p : { ...p, found, revision: change.revision };
    }),
  };
}

function changeActions(actions: SetAction[], change: Change, setId: number): SetAction[] {
  const news = change.actions.filter((n) => n.setId === setId && !actions.some((a) => a.id === n.id && pieceKey(a) === pieceKey(n)));
  return [...news, ...actions.filter((a) => a.id !== change.undoneOperationId)].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 30);
}

function changeParts(list: PartList, change: Change): PartList {
  if (change.parts.length === 0) return list;
  const news = new Map(change.parts.map((p) => [partKey(p), p]));
  return {
    ...list,
    pieces: list.pieces.map((p) => {
      const now = news.get(partKey(p));
      return !now || change.revision <= (p.revision ?? list.revision) ? p : { ...p, ...now, revision: change.revision };
    }),
  };
}

/** Each list of last actions, with what it contains. */
export const logs = { place: ['place'], find: ['find'], tray: ['store', 'correct'], transfer: ['transfer'] } satisfies Record<string, OperationType[]>;
export type LogName = keyof typeof logs;

function changeLog(entries: LogEntry[], change: Change, name: LogName): LogEntry[] {
  const { log } = change;
  const next = entries.filter((e) => e.id !== change.undoneOperationId);
  if (!log || !(logs[name] as OperationType[]).includes(log.type) || next.some((e) => e.id === log.id)) return next;
  return [log, ...next].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 30);
}

export const catchUp = {
  parts: (list: PartList) => recent.reduce(changeParts, list),
  log: (entries: LogEntry[], name: LogName) => recent.reduce((all, change) => changeLog(all, change, name), entries),
  sets: (sets: SetSummary[]) => recent.reduce(changeSets, sets),
  details: (details: SetDetails) => recent.reduce(changeDetails, { ...details, loadedRevision: details.set.revision }),
  actions: (actions: SetAction[], setId: number) => recent.reduce((all, change) => changeActions(all, change, setId), actions),
};

/** Puts a change in everything that is on screen. Applying it twice does no harm. */
export function applyChange(client: QueryClient, change: Change) {
  recent = [...recent, change].slice(-200);
  if (change.operationId) applied.add(change.operationId);
  client.setQueryData<SetSummary[]>(['sets'], (sets) => sets && changeSets(sets, change));
  for (const id of new Set([...change.sets.map((s) => s.id), ...change.pieces.map((p) => p.setId)])) {
    client.setQueryData<SetDetails>(['set', id], (details) => details && changeDetails(details, change));
    client.setQueryData<SetAction[]>(['actions', id], (actions) => actions && changeActions(actions, change, id));
  }
  client.setQueryData<PartList>(['parts'], (list) => list && changeParts(list, change));
  for (const name of Object.keys(logs) as LogName[]) client.setQueryData<LogEntry[]>(['log', name], (entries) => entries && changeLog(entries, change, name));
  // A set added, removed or built changes what is needed of many pieces.
  if (!change.operationId && change.parts.length === 0) void client.invalidateQueries({ queryKey: ['parts'] });
  if (!change.operationId) for (const set of change.sets) void client.invalidateQueries({ queryKey: ['set', set.id] });
  // Where the tray pieces go depends on the percentages, so on every count.
  if (change.tray.length > 0 || client.getQueryData<TrayItem[]>(['tray'])?.length) refreshSoon(client, 'tray');
  refreshSoon(client, 'missing');
}

const waiting = new Set<string>();

/** Many changes in a row ask only once. */
function refreshSoon(client: QueryClient, key: 'tray' | 'missing') {
  if (waiting.has(key)) return;
  waiting.add(key);
  setTimeout(() => {
    waiting.delete(key);
    void client.invalidateQueries({ queryKey: [key] });
  }, 100);
}

// --- Numbers just changed by others, shown on the piece for a few seconds ---

export interface News { personId: number | null; quantity: number }
const newsStore = createStore<ReadonlyMap<string, News>>(new Map());
/** Without a set, it is the list of all the sets. */
export const newsKey = (setId: number | null, piece: string) => `${setId}/${piece}`;
export const useNews = () => useStore(newsStore);

function showNews(change: Change) {
  const found = change.type === 'find' ? change.tray.map((t) => ({ ...t, setId: null, kind: 'normal' as const })) : [];
  for (const p of [...change.pieces, ...found]) {
    const key = newsKey(p.setId, pieceKey(p));
    // Quick taps on the same piece add up.
    const before = newsStore.get().get(key);
    const news = { personId: change.personId, quantity: p.quantity + (before?.personId === change.personId ? before.quantity : 0) };
    newsStore.set(new Map(newsStore.get()).set(key, news));
    setTimeout(() => {
      if (newsStore.get().get(key) !== news) return;
      const next = new Map(newsStore.get());
      next.delete(key);
      newsStore.set(next);
    }, 4000);
  }
}

type ChangeListener = (change: Change) => void;
const listeners = new Set<ChangeListener>();

/** Called for what the other devices do. */
export function onOthersChange(listener: ChangeListener) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

// --- Connection ---

const hub = new HubConnectionBuilder()
  .withUrl('/hubs/sorting')
  .withAutomaticReconnect({ nextRetryDelayInMilliseconds: ({ previousRetryCount }) => (previousRetryCount === 0 ? 0 : 2000) })
  .configureLogging(LogLevel.None)
  .build();

const pageId = newRequestId();
const connectedStore = createStore(false);
const onlineStore = createStore<OnlinePerson[]>([]);
export const useConnected = () => useStore(connectedStore);

/** Everyone connected, without this page. */
export const useOthers = () => useStore(onlineStore);

let here: { setId: number | null; piece: PieceRef | null } = { setId: null, piece: null };
let timer: ReturnType<typeof setTimeout> | undefined;

/** Tells the others what is being looked at on this page. */
export function setHere(setId: number | null, piece: PieceRef | null) {
  here = { setId, piece: piece && { partNum: piece.partNum, colorId: piece.colorId, kind: piece.kind } };
  // Going quickly through the pieces sends only the last one.
  clearTimeout(timer);
  timer = setTimeout(tellHere, 80);
}

function tellHere() {
  const me = meStore.get();
  if (me && hub.state === HubConnectionState.Connected) hub.invoke('Here', pageId, me.id, here.setId, here.piece).catch(() => {});
}

export function startLive(client: QueryClient) {
  hub.on('SetUpdated', (change: Change) => {
    if (change.operationId && !myRequests.has(change.operationId) && !applied.has(change.operationId)) {
      showNews(change);
      for (const listener of listeners) listener(change);
    }
    applyChange(client, change);
  });
  hub.on('ClaimsChanged', () => void client.invalidateQueries({ queryKey: ['claims'] }));
  hub.on('PeopleOnline', (people: OnlinePerson[]) => {
    onlineStore.set(people.filter((p) => p.pageId !== pageId));
    const known = client.getQueryData<{ id: number }[]>(['people']);
    if (known && people.some((p) => !known.some((k) => k.id === p.personId))) void client.invalidateQueries({ queryKey: ['people'] });
  });

  const connected = () => {
    connectedStore.set(true);
    tellHere();
    // What happened while disconnected is unknown: load everything again.
    recent = [];
    for (const key of ['sets', 'set', 'actions', 'claims', 'people', 'parts', 'tray', 'log', 'missing']) void client.invalidateQueries({ queryKey: [key] });
  };
  hub.onreconnecting(() => { connectedStore.set(false); onlineStore.set([]); });
  hub.onreconnected(connected);
  let left = false;
  const start = () => { if (!left) hub.start().then(connected, () => setTimeout(start, 2000)); };
  start();
  // Leaving or reloading the page: the others must know at once. The browser may bring back the same page later.
  window.addEventListener('pagehide', () => { left = true; void hub.stop(); });
  window.addEventListener('pageshow', (e) => {
    if (!e.persisted) return;
    left = false;
    void hub.stop().then(start);
  });
  meStore.subscribe(tellHere);
}
