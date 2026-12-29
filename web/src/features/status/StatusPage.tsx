import type { ReactNode } from 'react';
import { useStatus } from '../../api/queries';
import { CatalogImport } from '../../components/CatalogImport';
import { Icon } from '../../components/Icon';
import { Loading, PageHeader, Problem } from '../../components/ui';
import { count, dateTime, number } from '../../i18n/format';

export function StatusPage() {
  const { data: status, isError, error } = useStatus();
  return (
    <div className="page">
      <PageHeader title="Stato del server" />
      {isError && <Problem error={error} />}
      {!status && !isError && <Loading />}
      {status && !isError && (
        <>
          <ul className="services">
            <Service name="App" ok text="Attiva">Accesa dal {dateTime(status.startedAt)}</Service>
            <Service name="PostgreSQL" ok={status.database} text={status.database ? 'Attivo' : 'Non risponde'}>
              {status.database ? count(status.ownedSets, 'set salvato', 'set salvati') : 'I dati non sono disponibili'}
            </Service>
            <Service name="Catalogo Rebrickable" ok={status.catalog !== null} text={status.catalog ? 'Pronto' : status.database ? 'Da scaricare' : 'Non disponibile'}>
              {status.catalog && <>{number(status.catalog.sets)} set e {number(status.catalog.parts)} tipi di pezzo. Aggiornato il {dateTime(status.catalog.importedAt)}</>}
            </Service>
          </ul>
          {status.database && <CatalogImport label={status.catalog ? 'Aggiorna il catalogo' : 'Scarica il catalogo'} />}
        </>
      )}
    </div>
  );
}

function Service({ name, ok, text, children }: { name: string; ok: boolean; text: string; children: ReactNode }) {
  return (
    <li>
      <b>{name}</b>
      <span className={ok ? 'state ok' : 'state bad'}><Icon name={ok ? 'check' : 'warning'} size={20} />{text}</span>
      <span>{children}</span>
    </li>
  );
}
