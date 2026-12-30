import { useStartImport, useStatus } from '../api/queries';
import type { ImportState } from '../api/types';
import { Problem } from './ui';

const steps = { downloading: 'Scarico il catalogo da Rebrickable', reading: 'Leggo i set e i pezzi', saving: 'Salvo il catalogo' };
const errors: Record<NonNullable<ImportState['error']>, string> = {
  download: 'Non riesco a scaricare il catalogo. Controlla che il server sia collegato a internet, poi riprova.',
  format: 'I file di Rebrickable non sono come previsto. Riprova domani: li aggiornano ogni giorno.',
  save: 'Non riesco a salvare il catalogo. Riprova.',
};

/** Button that downloads the catalog, then the progress of the work. */
export function CatalogImport({ label }: { label: string }) {
  const { data: status } = useStatus();
  const start = useStartImport();
  const state = status?.import;

  if (state?.running) {
    return (
      <div className="import" role="status">
        <div className="import-text"><span>{steps[state.step ?? 'downloading']}…</span><b>{state.percent}%</b></div>
        <div className="bar" role="progressbar" aria-label="Avanzamento" aria-valuenow={state.percent} aria-valuemin={0} aria-valuemax={100}>
          <div style={{ width: `${state.percent}%` }} />
        </div>
        <p>Ci vuole un minuto o poco più. Puoi continuare a usare l’app.</p>
      </div>
    );
  }
  return (
    <div className="stack">
      {state?.error && <Problem error={null}>{errors[state.error]}{status?.catalog && ' Quello di prima è ancora valido.'}</Problem>}
      {start.isError && <Problem error={start.error} />}
      <button type="button" className="button primary" disabled={start.isPending} onClick={() => start.mutate()}>{label}</button>
    </div>
  );
}
