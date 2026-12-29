import { useEffect, useRef, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { Icon } from './Icon';

/** Links that open a window pass this, so that closing it is the same as going back. */
export const opensDialog = { dialog: true };

/**
 * Window above the page. It has its own address: the back button closes it, as people expect on the phone.
 * The element with `data-autofocus` receives the focus.
 */
export function Dialog({ title, parent, children }: { title: string; parent: string; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const navigate = useNavigate();
  const { state } = useLocation();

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
