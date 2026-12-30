import { Link, Outlet } from 'react-router';
import { useSets, useStatus } from '../../api/queries';
import type { SetSummary } from '../../api/types';
import { CatalogImport } from '../../components/CatalogImport';
import { Icon } from '../../components/Icon';
import { opensDialog } from '../../components/Dialog';
import { Credit, Me } from '../../components/Layout';
import { SetPeople } from '../../components/people';
import { Bin, Loading, PageHeader, Picture, Problem, Progress } from '../../components/ui';
import { number, percent, setNumber } from '../../i18n/format';

export function SetsPage() {
  const sets = useSets();
  const status = useStatus();
  // The catalog may have just been imported by someone else: do not ask for it while not sure.
  const noCatalog = status.data?.database === true && status.data.catalog === null;

  return (
    <div className="page">
      <PageHeader title="I miei set">
        {!noCatalog && !!sets.data?.length && <AddButton className="on-wide" />}
        <div className="phone-only"><Me /></div>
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
  const expected = toSort.reduce((sum, s) => sum + s.expected, 0);
  const found = toSort.reduce((sum, s) => sum + s.found, 0);
  return (
    <>
      {toSort.length > 0 && (
        <div className="summary">
          <div><span>Pezzi sistemati</span><b>{number(found)} di {number(expected)}</b>{expected > found && <span className="on-table">Ne mancano {number(expected - found)}.</span>}</div>
          <Progress found={found} expected={expected} />
        </div>
      )}
      <div className="sets" role="table" aria-label="I miei set">
        <div className="sets-head" role="row">
          {['Set', 'Contenitore', 'Pezzi', 'Mancano', 'Completamento', 'Azione'].map((name) => <span key={name} role="columnheader">{name}</span>)}
        </div>
        {sets.map((set) => <SetRow key={set.id} set={set} />)}
      </div>
      <div className="floating"><AddButton /></div>
    </>
  );
}

/** A row of a table on wide screens, a card on the others. The whole row opens the set. */
function SetRow({ set }: { set: SetSummary }) {
  const missing = set.expected - set.found;
  const built = set.status === 'built';
  return (
    <div className={built ? 'set-row built' : 'set-row'} role="row">
      <span className="cell-bin" role="cell"><Bin number={set.binNumber} /></span>
      <span className="cell-name" role="rowheader">
        <Picture src={set.imageUrl} className="set-thumb" />
        <span className="set-text">
          <Link to={`/verifica/${set.id}`}>{set.name}</Link>
          <span>{setNumber(set.setNum)}<span className="on-card"> · {built ? 'montato, non riceve pezzi' : missing === 0 ? 'completo' : missing === 1 ? 'manca 1 pezzo' : `mancano ${number(missing)} pezzi`}</span></span>
        </span>
        <SetPeople setId={set.id} />
      </span>
      <span className="cell-number" role="cell">{number(set.expected)}</span>
      <span className="cell-number" role="cell">{built ? 0 : number(missing)}</span>
      <span className="cell-progress" role="cell">
        {built ? <span className="on-table"><b>Montato</b>, non riceve pezzi</span> : <><Progress found={set.found} expected={set.expected} /><b>{percent(set.found, set.expected)}%</b></>}
      </span>
      <span className="cell-action" role="cell">
        <Link className="button small" to={`/set/${set.id}/modifica`} state={opensDialog} aria-label={`Modifica ${set.name}`}>Modifica</Link>
      </span>
    </div>
  );
}
