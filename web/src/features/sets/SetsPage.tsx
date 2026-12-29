import { Link, Outlet } from 'react-router';
import { useSets, useStatus } from '../../api/queries';
import type { SetSummary } from '../../api/types';
import { CatalogImport } from '../../components/CatalogImport';
import { Icon } from '../../components/Icon';
import { opensDialog } from '../../components/Dialog';
import { Credit } from '../../components/Layout';
import { Bin, Loading, PageHeader, Picture, Problem } from '../../components/ui';
import { number, pieces, setNumber } from '../../i18n/format';

export function SetsPage() {
  const sets = useSets();
  const status = useStatus();
  // The catalog may have just been imported by someone else: do not ask for it while not sure.
  const noCatalog = status.data?.database === true && status.data.catalog === null;

  return (
    <div className="page">
      <PageHeader title="I miei set">
        {!noCatalog && !!sets.data?.length && <AddButton className="on-wide" />}
      </PageHeader>
      {sets.isPending && <Loading />}
      {sets.isError && <Problem error={sets.error} />}
      {noCatalog ? <FirstImport /> : sets.data && (sets.data.length === 0 ? <NoSets /> : <SetList sets={sets.data} />)}
      <div className="phone-only"><Credit /></div>
      <Outlet />
    </div>
  );
}

const AddButton = ({ className = '' }: { className?: string }) => (
  <Link className={`button primary ${className}`} to="/set/aggiungi" state={opensDialog}><Icon name="plus" size={20} />Aggiungi un set</Link>
);

function FirstImport() {
  return (
    <section className="empty">
      <Icon name="brick" size={56} />
      <h2>Prima serve il catalogo</h2>
      <p>È l’elenco di tutti i set LEGO con i loro pezzi. Si scarica una volta sola.</p>
      <CatalogImport label="Scarica il catalogo" />
    </section>
  );
}

function NoSets() {
  return (
    <section className="empty">
      <Icon name="brick" size={56} />
      <h2>Aggiungi il primo set</h2>
      <p>Ti basta il numero scritto sulla scatola o sulle istruzioni.</p>
      <AddButton />
    </section>
  );
}

function SetList({ sets }: { sets: SetSummary[] }) {
  const toSort = sets.filter((s) => s.status === 'to_sort');
  const built = sets.filter((s) => s.status === 'built');
  return (
    <>
      <div className="summary">
        <div><b>{toSort.length}</b><span>set da smistare</span></div>
        <div><b>{built.length}</b><span>{built.length === 1 ? 'montato' : 'montati'}</span></div>
        <div><b>{number(toSort.reduce((sum, s) => sum + s.expected, 0))}</b><span>pezzi da sistemare</span></div>
      </div>
      {toSort.length > 0 && <Group title="Da smistare" sets={toSort} />}
      {built.length > 0 && <Group title="Montati" sets={built} />}
      <div className="floating"><AddButton /></div>
    </>
  );
}

function Group({ title, sets }: { title: string; sets: SetSummary[] }) {
  return (
    <section className="group">
      <h2>{title}</h2>
      <ul className="sets">
        {sets.map((set) => (
          <li key={set.id}>
            <Link className="set-row" to={`/set/${set.id}`}>
              <Bin number={set.binNumber} />
              <Picture src={set.imageUrl} className="set-thumb" />
              <span className="set-text">
                <b>{set.name}</b>
                <span>{setNumber(set.setNum)} · {set.year}</span>
                <span>{pieces(set.expected)}</span>
              </span>
              <Icon name="next" size={20} />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
