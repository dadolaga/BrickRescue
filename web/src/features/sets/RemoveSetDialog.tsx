import { useNavigate, useParams } from 'react-router';
import { useRemoveSet, useSets } from '../../api/queries';
import { CloseButton, Dialog, DialogButtons } from '../../components/Dialog';
import { SetCard } from '../../components/sets';
import { Loading, Problem } from '../../components/ui';
import { number } from '../../i18n/format';

export function RemoveSetDialog() {
  const id = Number(useParams().id);
  const sets = useSets();
  const remove = useRemoveSet();
  const navigate = useNavigate();
  const set = sets.data?.find((s) => s.id === id);

  return (
    <Dialog title="Togli il set?">
      {!set && (sets.isPending ? <Loading /> : <Problem error={sets.error}>{sets.data && 'Questo set non c’è.'}</Problem>)}
      {set && (
        <div className="form">
          <SetCard set={set} />
          <p className="big-text">
            <b>{set.name}</b> esce dall’app{set.status === 'built' ? ' con tutti i suoi pezzi'
              : set.binPieces === 0 ? ''
              : set.binPieces === 1 ? ' con il pezzo già trovato'
              : ` con i ${number(set.binPieces)} pezzi già trovati`}. Gli altri set e il vassoio non cambiano.
          </p>
          <p className="hint">Se lo aggiungi di nuovo, riparte da zero.</p>
          {remove.isError && <Problem error={remove.error} />}
          <DialogButtons>
            <CloseButton autoFocus>Tienilo</CloseButton>
            <button type="button" className="button danger" disabled={remove.isPending}
              onClick={() => remove.mutate(id, { onSuccess: () => navigate('/set', { replace: true }) })}>
              {remove.isPending ? 'Tolgo…' : 'Togli il set'}
            </button>
          </DialogButtons>
        </div>
      )}
    </Dialog>
  );
}
