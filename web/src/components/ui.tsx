import { useState, type ReactNode } from 'react';
import { Link } from 'react-router';
import type { SetStatus } from '../api/types';
import { errorMessage } from '../api/client';
import { Icon } from './Icon';

/** Title of a page, with the arrow to go back when it is not a main section. */
export function PageHeader({ title, back, children }: { title: string; back?: string; children?: ReactNode }) {
  return (
    <header className={back ? 'page-header inner' : 'page-header'}>
      {back && <Link className="back" to={back} aria-label="Indietro"><Icon name="back" /></Link>}
      <h1>{title}</h1>
      {children}
    </header>
  );
}

/** The number written on the container, or a check mark when the set is built. */
export function Bin({ number, size = 'medium' }: { number: number | null; size?: 'medium' | 'large' }) {
  return number === null
    ? <span className={`bin built ${size}`} role="img" aria-label="Montato"><Icon name="check" size={size === 'large' ? 34 : 26} /></span>
    : <span className={`bin ${size}`} role="img" aria-label={`Contenitore ${number}`}>{number}</span>;
}

/** Image from Rebrickable, with a drawing in its place when it is missing. */
export function Picture({ src, className }: { src: string | null; className: string }) {
  const [failed, setFailed] = useState<string | null>(null);
  return (
    <span className={`picture ${className}`}>
      {src && failed !== src
        ? <img src={src} alt="" loading="lazy" decoding="async" onError={() => setFailed(src)} />
        : <Icon name="brick" size={32} />}
    </span>
  );
}

export function StatusChoice({ value, onChange }: { value: SetStatus; onChange: (status: SetStatus) => void }) {
  const option = (status: SetStatus, label: string) => (
    <button type="button" aria-pressed={value === status} onClick={() => value !== status && onChange(status)}>
      {value === status && <Icon name="check" size={18} />}{label}
    </button>
  );
  return (
    <div className="choice" role="group" aria-label="Com’è adesso?">
      {option('to_sort', 'Da smistare')}
      {option('built', 'Montato')}
    </div>
  );
}

export function Problem({ error, children }: { error: unknown; children?: ReactNode }) {
  return <div className="notice problem" role="alert"><Icon name="warning" /><div>{children ?? errorMessage(error)}</div></div>;
}

export const Loading = () => <p className="loading" role="status">Carico…</p>;
