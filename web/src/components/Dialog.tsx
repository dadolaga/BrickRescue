import { useEffect, useRef, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { Icon } from './Icon';

/** Links that open a window pass this, so that closing it is the same as going back. */
export const opensDialog = { dialog: true };

/** The page under a window: /set/3/modifica is above the list, /verifica/3/modifica above that set. */
export const pageBelow = (pathname: string) =>
  pathname.startsWith('/set') ? '/set' : pathname.startsWith('/vassoio') ? '/vassoio' : pathname.replace(/\/[^/]+$/, '');

/**
 * Window above the page. It has its own address: the back button closes it, as people expect on the phone.
 * The element with `data-autofocus` receives the focus.
 */
export function Dialog({ title, children }: { title: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const navigate = useNavigate();
  const { state, pathname } = useLocation();
  const parent = pageBelow(pathname);

  useEffect(() => {
    const dialog = ref.current!;
    dialog.showModal();
    dialog.querySelector<HTMLElement>('[data-autofocus]')?.focus();
    return () => dialog.close();
  }, []);

  // Every way of closing ends here: the button, Esc, a click outside, the back gesture of Android.
  const closed = () => {
    if (ref.current?.open !== false) return;
    if ((state as { dialog?: boolean } | null)?.dialog) void navigate(-1);
    else void navigate(parent, { replace: true });
  };

  return (
    <dialog ref={ref} aria-labelledby="dialog-title" onClose={closed}
      onPointerDown={(e) => e.target === e.currentTarget && e.currentTarget.close()}>
      <div className="dialog-body">
        <header>
          <h2 id="dialog-title">{title}</h2>
          <button type="button" className="close" aria-label="Chiudi" onClick={() => ref.current?.close()}><Icon name="close" /></button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

/** Buttons at the end of a window, the main one last. `start` stays on the other side. */
export const DialogButtons = ({ start, children }: { start?: ReactNode; children: ReactNode }) => (
  <footer className="dialog-buttons">{start}<div>{children}</div></footer>
);

export const CloseButton = ({ children, autoFocus, primary }: { children: ReactNode; autoFocus?: boolean; primary?: boolean }) => (
  <button type="button" className={primary ? 'button primary' : 'button'} data-autofocus={autoFocus || undefined} onClick={(e) => e.currentTarget.closest('dialog')?.close()}>{children}</button>
);
