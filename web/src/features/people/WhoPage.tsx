import { useState } from 'react';
import { setMe } from '../../api/me';
import { useAddPerson, usePeople } from '../../api/queries';
import { Avatar } from '../../components/people';
import { Loading, Problem } from '../../components/ui';

/** Shown until a name is chosen, on any address: the page asked for appears right after. */
export function WhoPage() {
  const people = usePeople();
  const add = useAddPerson();
  const [name, setName] = useState('');

  return (
    <main className="who">
      <div className="who-bricks" aria-hidden="true">{['#c4281b', '#f6f7f8', '#a3aab1'].map((c) => <Brick key={c} color={c} />)}</div>
      <div>
        <h1>Chi smista oggi?</h1>
        <p>Il nome serve solo per sapere chi ha messo via cosa. Nessuna password.</p>
      </div>
      {people.isPending && <Loading />}
      {people.isError && <Problem error={people.error} />}
      {!!people.data?.length && (
        <ul>{people.data.map((p) => (
          <li key={p.id}><button type="button" onClick={() => setMe(p)}><Avatar id={p.id} size={40} />{p.name}</button></li>
        ))}</ul>
      )}
      <form onSubmit={(e) => {
        e.preventDefault();
        if (name.trim() && !add.isPending) add.mutate(name, { onSuccess: setMe });
      }}>
        <label htmlFor="name">{people.data?.length ? 'Oppure scrivi un nome nuovo' : 'Scrivi il tuo nome'}</label>
        <input id="name" className="search" type="text" placeholder="Nome" maxLength={30} autoComplete="off" value={name} onChange={(e) => setName(e.target.value)} />
        {add.isError && <Problem error={add.error} />}
        <button type="submit" className="button primary" disabled={!name.trim() || add.isPending}>Entra</button>
      </form>
    </main>
  );
}

const Brick = ({ color }: { color: string }) => (
  <svg width="56" height="56" viewBox="12 12 40 40" fill={color} stroke="#14202b" strokeWidth="1.5">
    <rect x="13" y="13" width="38" height="38" rx="1.5" />
    {[22, 42].flatMap((x) => [22, 42].map((y) => <circle key={`${x}${y}`} cx={x} cy={y} r="5.8" strokeOpacity=".55" />))}
  </svg>
);
