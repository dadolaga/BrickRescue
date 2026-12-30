import { useQueryClient } from '@tanstack/react-query';
import { useRef, useState } from 'react';
import { useParams } from 'react-router';
import { sendChange } from '../../api/outbox';
import { useTray } from '../../api/queries';
import type { TrayItem } from '../../api/types';
import { CloseButton, Dialog, DialogButtons } from '../../components/Dialog';
import { Loading, Picture, Problem } from '../../components/ui';
import { colorName } from '../../i18n/colors';
import { count, number, pieces } from '../../i18n/format';

/** The tray holds another quantity: the person says how many are really there. */
export function CorrectDialog() {
  const { partNum, colorId } = useParams();
  const tray = useTray();
  const now = tray.data?.find((i) => i.partNum === partNum && i.colorId === Number(colorId));
  // Saving a zero takes the piece off the list before the window closes.
  const item = useRef<TrayItem>(undefined);
  item.current = now ?? item.current;
  return (
    <Dialog title="Correggi il vassoio">
      {item.current ? <Form item={item.current} />
        : tray.isPending ? <Loading />
        : <><p className="big-text">Questo pezzo non è più nel vassoio.</p><DialogButtons><CloseButton>Chiudi</CloseButton></DialogButtons></>}
    </Dialog>
  );
}

function Form({ item }: { item: TrayItem }) {
  const client = useQueryClient();
  const form = useRef<HTMLFormElement>(null);
  const [quantity, setQuantity] = useState(item.quantity);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const less = item.quantity - quantity;

  const save = async () => {
    if (busy) return;
    setBusy(true);
    setError(null);
    try {
      if (less !== 0) await sendChange(client, '/tray/corrections', { partNum: item.partNum, colorId: item.colorId, quantity });
      form.current?.closest('dialog')?.close();
    } catch (e) {
      setError(e);
      setBusy(false);
      void client.invalidateQueries({ queryKey: ['tray'] });
    }
  };

  return (
    <form ref={form} className="form" onSubmit={(e) => { e.preventDefault(); void save(); }}>
      <div className="preview">
        <Picture src={item.imageUrl} className="piece-photo" />
        <span className="set-text"><b>{item.name}</b><span>{colorName(item.colorName)}, {item.partNum}. {item.quantity === 1 ? 'Ne risulta 1' : `Ne risultano ${number(item.quantity)}`}.</span></span>
      </div>
      <p className="big-text"><b>Quanti ne vedi nel vassoio?</b></p>
      <div className="correct-count">
        <button type="button" aria-label="Uno in meno" disabled={quantity === 0} onClick={() => setQuantity(quantity - 1)}>−</button>
        <input type="text" inputMode="numeric" aria-label="Quanti ne vedi" value={quantity} onFocus={(e) => e.target.select()}
          onChange={(e) => setQuantity(Math.min(9999, Number(e.target.value.replace(/\D/g, ''))))} />
        <button type="button" className="plus" aria-label="Uno in più" onClick={() => setQuantity(quantity + 1)}>+</button>
      </div>
      <p className="hint correct-text" role="status">
        {less > 0 ? `${pieces(less)} ${less === 1 ? 'torna' : 'tornano'} tra quelli da cercare.`
          : less === 0 ? 'Il numero è giusto, non cambia nulla.'
          : `${count(-less, 'pezzo in più di quelli segnati', 'pezzi in più di quelli segnati')}.`}
      </p>
      {error !== null && <Problem error={error} />}
      <DialogButtons>
        <CloseButton>Annulla</CloseButton>
        <button type="submit" className="button primary" disabled={busy}>Salva</button>
      </DialogButtons>
    </form>
  );
}
