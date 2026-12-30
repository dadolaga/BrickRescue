import { useNavigate } from 'react-router';
import { Icon } from '../../components/Icon';
import { useNames } from '../../components/people';
import { count } from '../../i18n/format';
import { clearArrivals, useArrivals } from './arrivals';

/** On phone and tablet, above any page: someone has put pieces in the tray. */
export function NewPieces() {
  const { quantity, people } = useArrivals();
  const nameOf = useNames();
  const navigate = useNavigate();
  return (
    <div className="arrivals touch-only" role="status">
      {quantity > 0 && (
        <>
          <button type="button" className="arrivals-open" onClick={() => void navigate('/vassoio')}>
            <b>{count(quantity, 'nuovo pezzo', 'nuovi pezzi')}</b>
            <span>{quantity === 1 ? 'L’ha trovato' : people.length > 1 ? 'Li hanno trovati' : 'Li ha trovati'} {people.map(nameOf).join(' e ')}. Tocca per {quantity === 1 ? 'vederlo' : 'vederli'}.</span>
          </button>
          <button type="button" className="close" aria-label="Chiudi" onClick={clearArrivals}><Icon name="close" size={20} /></button>
        </>
      )}
    </div>
  );
}
