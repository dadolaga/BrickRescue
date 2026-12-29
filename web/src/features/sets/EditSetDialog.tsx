import { useState } from 'react';
import { Link, useLocation, useParams } from 'react-router';
import { useChangeSet, useFreeBin, useSets } from '../../api/queries';
import type { SetSummary } from '../../api/types';
import { CloseButton, Dialog, DialogButtons, pageBelow } from '../../components/Dialog';
import { Bin, Extras, Loading, Problem, StatusChoice } from '../../components/ui';

export function EditSetDialog() {
  const id = Number(useParams().id);
  const sets = useSets();
  const set = sets.data?.find((s) => s.id === id);
  return (
    <Dialog title={set?.name ?? 'Modifica il set'}>
      {set ? <Form key={id} set={set} /> : sets.isPending ? <Loading /> : <Problem error={sets.error}>{sets.data && 'Questo set non c’è.'}</Problem>}
    </Dialog>
  );
}

function Form({ set }: { set: SetSummary }) {
  const { pathname, state } = useLocation();
  // The set is changed on screen before the server answers: the text must keep comparing with how it was.
  const [before] = useState(set);
  const [status, setStatus] = useState(set.status);
  const [extras, setExtras] = useState({ hasInstructions: set.hasInstructions, hasStickers: set.hasStickers, hasBox: set.hasBox });
  const freeBin = useFreeBin();
  const [newBin] = useState(freeBin);
  const change = useChangeSet(set.id);
  const bin = status === 'built' ? null : before.binNumber ?? newBin;

  return (
    <form className="form" onSubmit={(e) => {
      e.preventDefault();
      const dialog = e.currentTarget.closest('dialog');
      if (!change.isPending) change.mutate({ status, ...extras }, { onSuccess: () => dialog?.close() });
    }}>
      <div className="field">
        <span className="label">Com’è adesso?</span>
        <StatusChoice value={status} onChange={setStatus} />
        <div className="bin-hint">
          <Bin number={bin} />
          <p>{status === 'to_sort'
            ? before.binNumber !== null ? 'È il suo contenitore.' : 'Smontato: prepara un contenitore con questo numero.'
            : before.binNumber !== null ? `Risulta completo e il contenitore ${before.binNumber} torna libero.` : 'È completo: non riceve pezzi.'}</p>
        </div>
      </div>
      <div className="field">
        <span className="label">Cosa hai di questo set?</span>
        <Extras value={extras} onChange={(e) => setExtras({ ...extras, ...e })} />
      </div>
      {change.isError && <Problem error={change.error} />}
      <DialogButtons start={<Link className="link danger" replace to={`${pageBelow(pathname)}${pathname.startsWith('/set') ? `/${set.id}` : ''}/togli`} state={state}>Togli il set</Link>}>
        <CloseButton>Chiudi</CloseButton>
        <button type="submit" className="button primary" disabled={change.isPending}>Salva</button>
      </DialogButtons>
    </form>
  );
}
