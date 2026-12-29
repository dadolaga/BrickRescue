import { useEffect } from 'react';
import { NavLink, Outlet, useLocation } from 'react-router';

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
        <Credit />
      </nav>
      <main><Outlet /></main>
      {onPhone.length > 1 && (
        <nav className="bottom" aria-label="Sezioni">
          {onPhone.map((s) => <NavLink key={s.to} to={s.to}>{s.phone}</NavLink>)}
        </nav>
      )}
    </div>
  );
}

/** Rebrickable asks to be named as the source of the data. */
export function Credit() {
  return (
    <p className="credit">Dati e immagini di <a href="https://rebrickable.com" target="_blank" rel="noreferrer">Rebrickable</a></p>
  );
}
