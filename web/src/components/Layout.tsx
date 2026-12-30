import { useEffect } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router';
import { useConnected, useOthers } from '../api/live';
import { setMe, useMe } from '../api/me';
import { useSets } from '../api/queries';
import { usePending } from '../features/check/useCounting';
import { useDelayed } from '../features/sets/useDelayed';
import { Icon } from './Icon';
import { Avatar, useNames } from './people';

/** On the phone a set is checked starting from "I miei set". `pcOnly` sections do not appear on the tablet either. */
const sections: { to: string; label: string; phone?: string; pcOnly?: boolean }[] = [
  { to: '/set', label: 'I miei set', phone: 'Set' },
  { to: '/verifica', label: 'Verifica un set' },
  { to: '/stato', label: 'Stato del server', pcOnly: true },
];

export function Layout() {
  const { pathname } = useLocation();
  // The braces matter: recent browsers return a promise from scrollTo, and React would take it for a cleanup function.
  const page = pathname.startsWith('/set') ? '/set' : pathname.replace(/\/(modifica|togli)$/, ''); // Opening a window must not move the page below.
  useEffect(() => { window.scrollTo(0, 0); }, [page]);

  // With a single section the bar at the bottom of the phone would be of no use.
  const onPhone = sections.filter((s) => s.phone);
  return (
    <div className="layout">
      <nav className="side" aria-label="Sezioni">
        <div className="brand">Riordina</div>
        {sections.map((s) => (
          <NavLink key={s.to} to={s.to} className={s.pcOnly ? 'pc-only' : undefined}>{s.label}</NavLink>
        ))}
        <Online />
        <Me />
        <Credit />
      </nav>
      <main><Outlet /></main>
      <Connection />
      {onPhone.length > 1 && (
        <nav className="bottom" aria-label="Sezioni">
          {onPhone.map((s) => <NavLink key={s.to} to={s.to}>{s.phone}</NavLink>)}
        </nav>
      )}
    </div>
  );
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
        const content = <><Avatar id={p.personId} size={30} /><span><b>{nameOf(p.personId)}</b><span>{set?.name ?? 'Collegato'}</span></span></>;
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
  const pending = usePending().length;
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
