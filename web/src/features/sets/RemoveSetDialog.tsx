import { useNavigate, useParams } from 'react-router';
import { useRemoveSet, useSet } from '../../api/queries';
import { Dialog } from '../../components/Dialog';
import { Bin, Loading, Problem } from '../../components/ui';
import { setNumber } from '../../i18n/format';

export function RemoveSetDialog() {
  const id = Number(useParams().id);
  const details = useSet(id);
  const remove = useRemoveSet();
  const navigate = useNavigate();
  const set = details.data?.set;

  return (
    <Dialog title="Togli il set" parent={`/set/${id}`}>
      {!set && (details.isError ? <Problem error={details.error} /> : <Loading />)}
      {set && (
        <div className="form">
          <div className="preview">
            <Bin number={set.binNumber} size="large" />
            <span className="set-text"><b>{set.name}</b><span>{setNumber(set.setNum)} · {set.year}</span></span>
          </div>
          <p className="big-text">Il set esce dall’app con tutti i suoi pezzi. Gli altri set non cambiano.</p>
          <p className="big-text">
            {set.binNumber !== null && <>Il contenitore {set.binNumber} torna libero. </>}
            Se aggiungi di nuovo il set, riparte da zero.
          </p>
          {remove.isError && <Problem error={remove.error} />}
          <button type="button" className="button danger" disabled={remove.isPending}
            onClick={() => remove.mutate(id, { onSuccess: () => navigate('/set', { replace: true }) })}>
            {remove.isPending ? 'Tolgo…' : 'Togli il set e i suoi pezzi'}
          </button>
          <button type="button" className="button" data-autofocus onClick={(e) => e.currentTarget.closest('dialog')?.close()}>Tienilo</button>
        </div>
      )}
    </Dialog>
  );
}
