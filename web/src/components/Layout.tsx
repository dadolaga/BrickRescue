import { useEffect } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { useConnected, useOthers } from '../api/live';
import { setMe, useMe } from '../api/me';
import { useWaiting } from '../api/outbox';
import { useSets, useTray } from '../api/queries';
import { useDelayed } from '../features/sets/useDelayed';
import { NewPieces } from '../features/tray/NewPieces';
import { number } from '../i18n/format';
import { Icon } from './Icon';
import { Avatar, useNames } from './people';

/** On the phone a set is checked starting from "I miei set". Some sections need a mouse, others a device in the hand. */
const sections: { to: string; label: string; phone?: string; only?: 'pc-only' | 'touch-only' }[] = [
  { to: '/set', label: 'I miei set', phone: 'Set' },
  { to: '/verifica', label: 'Verifica un set' },
  { to: '/cerca', label: 'Cerca i pezzi', only: 'pc-only' },
  { to: '/smista', label: 'Smista', phone: 'Smista', only: 'touch-only' },
  { to: '/vassoio', label: 'Vassoio', phone: 'Vassoio' },
  { to: '/mancanti', label: 'Mancanti', phone: 'Mancanti' },
  { to: '/stato', label: 'Stato del server', only: 'pc-only' },
];

export function Layout() {
  const { pathname } = useLocation();
  // The braces matter: recent browsers return a promise from scrollTo, and React would take it for a cleanup function.
  // Opening a window must not move the page below, and "Smista" looks after its own list.
  const page = /^\/(set|smista|vassoio)\b/.exec(pathname)?.[0] ?? pathname.replace(/\/(modifica|togli)$/, '');
  useEffect(() => { window.scrollTo(0, 0); }, [page]);

  const onPhone = sections.filter((s) => s.phone);
  return (
    <div className="layout">
      <nav className="side" aria-label="Sezioni">
        <div className="brand">Riordina</div>
        {sections.map((s) => (
          <NavLink key={s.to} to={s.to} className={s.only}>{s.label}{s.to === '/vassoio' && <TrayCount />}</NavLink>
        ))}
        <Online />
        <Me />
        <Credit />
      </nav>
      <main><Outlet /></main>
      <Connection />
      <NewPieces />
      <nav className="bottom" aria-label="Sezioni">
        {onPhone.map((s) => <NavLink key={s.to} to={s.to}><span>{s.phone}{s.to === '/vassoio' && <TrayCount />}</span></NavLink>)}
      </nav>
    </div>
  );
}

/** How many pieces are waiting to be put away. */
function TrayCount() {
  const total = useTray().data?.reduce((sum, i) => sum + i.quantity, 0) ?? 0;
  return total > 0 && <span className="tray-count" aria-label={`${number(total)} nel vassoio`}>{number(total)}</span>;
}

/** Who else is using the app, and on which set. */
function Online() {
  const others = useOthers();
  const sets = useSets().data;
  const nameOf = useNames();
  if (others.length === 0) return null;
  return (
    <section className="online">
      <h2>Adesso</h2>
      {others.map((p) => {
        const set = sets?.find((s) => s.id === p.setId);
        const content = <><Avatar id={p.personId} size={30} /><span><b>{nameOf(p.personId)}</b><span>{set?.name ?? (p.piece ? 'Cerca i pezzi' : 'Collegato')}</span></span></>;
        return set ? <Link key={p.pageId} to={`/verifica/${set.id}`}>{content}</Link> : <div key={p.pageId}>{content}</div>;
      })}
    </section>
  );
}

/** Who is using this device. Pressing goes back to the choice of the name. */
export function Me() {
  const me = useMe();
  return (
    <button type="button" className="me" onClick={() => setMe(null)} aria-label={`Sei ${me.name}. Cambia nome`}>
      <Avatar id={me.id} size={36} /><span><b>{me.name}</b><span>Cambia nome</span></span>
    </button>
  );
}

/** Without a connection the numbers of the others do not arrive: people must know. */
function Connection() {
  const connected = useConnected();
  const pending = useWaiting();
  // Short interruptions repair themselves before anyone notices.
  const lost = useDelayed(!connected, 2000) && !connected;
  if (!lost) return null;
  return (
    <p className="offline" role="status"><Icon name="warning" size={20} />
      {pending > 0 ? `Collegamento perso. Quello che hai contato si salva appena torna (${pending}).` : 'Collegamento perso. Riprovo…'}
    </p>
  );
}

/** Rebrickable asks to be named as the source of the data. */
export function Credit() {
  return (
    <p className="credit">Dati e immagini di <a href="https://rebrickable.com" target="_blank" rel="noreferrer">Rebrickable</a></p>
  );
}
