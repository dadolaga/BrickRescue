import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { ApiError } from '../../api/client';
import { previewQuery, useAddSet, usePreview, useSets } from '../../api/queries';
import type { SetPreview, SetSummary } from '../../api/types';
import { SetPeople } from '../../components/people';
import { useSetCode } from '../../components/sets';
import { Loading, PageHeader, Picture, Problem } from '../../components/ui';
import { number, percent, pieces, setNumber } from '../../i18n/format';
import { matches, normalize } from '../../i18n/search';
import { useDelayed } from '../sets/useDelayed';

export function ChoosePage() {
  const navigate = useNavigate();
  const client = useQueryClient();
  const sets = useSets();
  const add = useAddSet();
  const [text, setText] = useState('');
  const [problem, setProblem] = useState<unknown>(null);
  const typed = text.trim();

  const mine = sets.data ?? [];
  const same = mine.filter((s) => s.setNum === typed || setNumber(s.setNum) === typed);
  const hits = same.length > 0 ? same : mine.filter((s) => typed !== '' && matches(normalize(`${s.setNum} ${s.name}`), typed));
  // Looks like a number, and it is not one of mine: look for it in the catalog.
  const looksNew = sets.isSuccess && same.length === 0 && /^\d{3,}(-\d+)?$/.test(typed);
  const searched = useDelayed(looksNew ? typed : '', 300);
  const preview = usePreview(searched);
  const upToDate = looksNew && searched === typed;

  const open = (id: number) => navigate(`/verifica/${id}`);
  const addAndOpen = (setNum: string) => { if (!add.isPending) add.mutate({ setNum, status: 'to_sort' }, { onSuccess: (set) => open(set.id) }); };

  /** Enter opens the set, or adds it when there is no doubt about which one. */
  const enter = async () => {
    setProblem(null);
    if (same.length === 1) return open(same[0]!.id);
    if (same.length > 1) return;
    if (!looksNew) return hits.length === 1 ? open(hits[0]!.id) : undefined;
    try {
      const { sets } = await client.fetchQuery({ ...previewQuery(typed), retry: false });
      if (sets.length === 1) addAndOpen(sets[0]!.setNum);
    } catch (error) {
      setProblem(error);
    }
  };

  const list = typed === '' || (hits.length === 0 && looksNew) ? mine.filter((s) => s.status === 'to_sort') : hits;
  const error = problem ?? (upToDate && preview.isError ? preview.error : null);
  return (
    <div className="page">
      <PageHeader title="Quale set vuoi verificare?" />
      <form onSubmit={(e) => { e.preventDefault(); void enter(); }}>
        <input className="search big" type="text" autoFocus autoComplete="off" maxLength={60} aria-label="Numero o nome del set" placeholder="Numero o nome del set"
          value={text} onChange={(e) => { setText(e.target.value); setProblem(null); add.reset(); }} />
      </form>

      {looksNew && !error && (!upToDate || preview.isPending) && <Loading />}
      {error !== null && looksNew && <Problem error={error}>{error instanceof ApiError && error.code === 'set_not_found'
        ? <>Nessun set con il numero <b>{typed}</b>. Controlla di averlo scritto bene.</> : undefined}</Problem>}
      {upToDate && preview.data?.sets.map((set) => (
        <NewSet key={set.setNum} set={set} busy={add.isPending} onAdd={() => addAndOpen(set.setNum)} />
      ))}
      {add.isError && <Problem error={add.error} />}

      {sets.isPending && <Loading />}
      {sets.isError && <Problem error={sets.error} />}
      {list.length > 0 && (
        <section className="group">
          <h2 className="quiet">{typed === '' || hits.length === 0 ? 'I tuoi set da smistare' : 'Tra i tuoi set'}</h2>
          <ul className="choices">{list.map((set) => <li key={set.id}><Choice set={set} /></li>)}</ul>
        </section>
      )}
      {sets.isSuccess && list.length === 0 && !looksNew && (
        <p className="notice">{typed === '' ? 'Non hai set da smistare. Scrivi il numero di un set per aggiungerlo e iniziare a contare.' : 'Nessun set con questo nome. Per aggiungerne uno nuovo scrivi il suo numero.'}</p>
      )}
    </div>
  );
}

function NewSet({ set, busy, onAdd }: { set: SetPreview; busy: boolean; onAdd: () => void }) {
  return (
    <div className="new-set">
      <Picture src={set.imageUrl} className="set-photo" />
      <span className="set-text"><b>{set.name}</b><span><b className="set-code">{setNumber(set.setNum)}</b> · {set.year} · {pieces(set.expected)}</span><span>Non è ancora tra i tuoi set.</span></span>
      <button type="button" className="button primary" disabled={busy} onClick={onAdd}>{busy ? 'Aggiungo…' : 'Aggiungi e verifica'}</button>
    </div>
  );
}

function Choice({ set }: { set: SetSummary }) {
  const code = useSetCode();
  const missing = set.expected - set.found;
  return (
    <Link className="choice-row" to={`/verifica/${set.id}`}>
      <Picture src={set.imageUrl} className="set-thumb" />
      <span className="set-text"><b>{set.name}</b><span><b className="set-code">{code(set)}</b> · {set.status === 'built' ? 'montato' : missing === 1 ? 'manca 1 pezzo' : `mancano ${number(missing)} pezzi`}</span></span>
      <SetPeople setId={set.id} />
      {set.status === 'to_sort' && <b className="big-number">{percent(set.found, set.expected)}%</b>}
    </Link>
  );
}
