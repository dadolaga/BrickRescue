import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router';
import { ApiError } from '../../api/client';
import { useAddSet, usePreview } from '../../api/queries';
import type { SetPreview, SetStatus } from '../../api/types';
import { CatalogImport } from '../../components/CatalogImport';
import { Dialog } from '../../components/Dialog';
import { Bin, Loading, Picture, Problem, StatusChoice } from '../../components/ui';
import { count, number, pieces, setNumber } from '../../i18n/format';

export function AddSetDialog() {
  const navigate = useNavigate();
  const [text, setText] = useState('');
  const [status, setStatus] = useState<SetStatus>('to_sort');
  const [chosen, setChosen] = useState<string | null>(null);
  const typed = text.trim();
  const searched = useDelayed(typed, 300);
  const preview = usePreview(searched);
  const add = useAddSet();

  // While typing, what is shown must belong to the number in the field.
  const upToDate = typed !== '' && typed === searched;
  const sets = upToDate && preview.data ? preview.data.sets : [];
  const set = sets.find((s) => s.setNum === chosen) ?? sets[0];

  return (
    <Dialog title="Aggiungi un set" parent="/set">
      <form className="form" onSubmit={(e) => {
        e.preventDefault();
        if (set && !add.isPending) add.mutate({ setNum: set.setNum, status }, { onSuccess: () => navigate('/set', { replace: true }) });
      }}>
        <div className="field">
          <label htmlFor="number">Numero del set</label>
          <input id="number" type="text" inputMode="numeric" autoComplete="off" data-autofocus maxLength={30} placeholder="Per esempio 10300"
            value={text} onChange={(e) => { setText(e.target.value); setChosen(null); add.reset(); }} />
          <span>Lo trovi sulla scatola o sulle istruzioni.</span>
        </div>

        {typed !== '' && (!upToDate || preview.isPending) && <Loading />}
        {upToDate && preview.isError && <NotFound error={preview.error} typed={typed} />}

        {sets.length > 1 && <p className="hint">Ci sono {sets.length} set con questo numero. Scegli il tuo.</p>}
        {sets.length > 0 && (
          <div className="stack">
            {sets.map((s) => <PreviewCard key={s.setNum} set={s} selected={sets.length > 1 ? s === set : undefined} onSelect={() => setChosen(s.setNum)} />)}
          </div>
        )}

        {set && preview.data && (
          <>
            {set.ownedCopies > 0 && <p className="notice">Ne hai già {count(set.ownedCopies, 'copia', 'copie')}. Se continui ne aggiungi un’altra.</p>}
            <div className="field">
              <span className="label">Com’è adesso?</span>
              <StatusChoice value={status} onChange={setStatus} />
            </div>
            {status === 'to_sort'
              ? <div className="bin-hint"><Bin number={preview.data.nextBinNumber} size="large" /><p>Prepara un contenitore e scrivici sopra il numero <b>{preview.data.nextBinNumber}</b>.</p></div>
              : <div className="bin-hint"><Bin number={null} size="large" /><p>Sarà segnato come completo. Non riceverà pezzi e non avrà un contenitore.</p></div>}
            {add.isError && <Problem error={add.error} />}
            <button type="submit" className="button primary" disabled={add.isPending}>{add.isPending ? 'Aggiungo…' : 'Aggiungi ai miei set'}</button>
          </>
        )}
      </form>
    </Dialog>
  );
}

function NotFound({ error, typed }: { error: unknown; typed: string }) {
  const code = error instanceof ApiError ? error.code : '';
  if (code === 'set_not_found') return <Problem error={error}>Nessun set con il numero <b>{typed}</b>. Controlla di averlo scritto bene.</Problem>;
  if (code === 'catalog_empty') return <div className="stack"><Problem error={error} /><CatalogImport label="Scarica il catalogo" /></div>;
  return <Problem error={error} />;
}

function PreviewCard({ set, selected, onSelect }: { set: SetPreview; selected?: boolean; onSelect: () => void }) {
  const extras = [
    set.spares > 0 && `${number(set.spares)} di scorta`,
    set.minifigs > 0 && `${number(set.minifigs)} minifigure`,
    set.stickers > 0 && count(set.stickers, 'foglio di adesivi', 'fogli di adesivi'),
  ].filter(Boolean);
  const content = (
    <>
      <Picture src={set.imageUrl} className="set-photo" />
      <span className="set-text">
        <b>{set.name}</b>
        <span>{setNumber(set.setNum)} · {set.year}</span>
        <span className="strong">{set.expected > 0 ? pieces(set.expected) : 'Elenco dei pezzi non disponibile'}</span>
        {extras.length > 0 && <span>Non contati: {extras.join(', ')}</span>}
      </span>
    </>
  );
  return selected === undefined
    ? <div className="preview">{content}</div>
    : <button type="button" className="preview" aria-pressed={selected} onClick={onSelect}>{content}</button>;
}

function useDelayed(value: string, milliseconds: number) {
  const [delayed, setDelayed] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDelayed(value), milliseconds);
    return () => clearTimeout(timer);
  }, [value, milliseconds]);
  return delayed;
}
