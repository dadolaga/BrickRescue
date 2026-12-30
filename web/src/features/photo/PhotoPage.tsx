import type { ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router';
import { useParts } from '../../api/queries';
import type { PartList, ProposedPart, Recognition } from '../../api/types';
import { opensDialog } from '../../components/Dialog';
import { Icon } from '../../components/Icon';
import { Loading, Picture, Problem } from '../../components/ui';
import { colorName } from '../../i18n/colors';
import { ColorChips, Colors, Need } from '../sorting/SortPage';
import { clearSearch, useFilters } from '../sorting/filters';
import { useBackToList, type WhereState } from '../sorting/WherePage';
import { sendPhoto, usePhoto } from './photo';

/** From a photo to the piece. The photo gives the shape, the person says which one it is and its color. */
export function PhotoPage() {
  const photo = usePhoto();
  const parts = useParts();
  const navigate = useNavigate();
  const back = (useLocation().state as WhereState | null)?.back;
  const close = useBackToList();
  const byHand = () => {
    clearSearch();
    void navigate('/smista/filtri', { replace: true, state: back === 1 ? opensDialog : undefined });
  };
  const filters = <button type="button" className="button primary" onClick={byHand}>Cerca con i filtri</button>;

  if (photo?.state === 'unavailable') {
    return (
      <Frame title="Foto non disponibile" onClose={close}>
        <div className="photo-none">
          <Icon name="noCamera" size={72} />
          <h2>Il riconoscimento non risponde</h2>
          <p>Il servizio esterno è fermo o manca internet. Puoi continuare a smistare con la lista e i filtri.</p>
        </div>
        <div className="where-buttons tall">{filters}<TakePhoto>Riprova la foto</TakePhoto></div>
      </Frame>
    );
  }
  if (photo?.state === 'done' && photo.result!.proposals.length + photo.result!.unknown.length === 0) {
    return (
      <Frame title="Non l’ho riconosciuto" onClose={close}>
        <div className="photo-none">
          {photo.picture && <div className="photo-frame"><img src={photo.picture} alt="La tua foto" /></div>}
          <p>Riprova con il pezzo da solo, più vicino e su uno sfondo chiaro. Oppure cercalo con i filtri.</p>
        </div>
        <div className="where-buttons tall"><TakePhoto primary>Rifai la foto</TakePhoto><button type="button" className="button" onClick={byHand}>Cerca con i filtri</button></div>
      </Frame>
    );
  }
  if (photo?.state === 'done') {
    return (
      <Frame title="Qual è il tuo?" onClose={close}>
        {parts.data ? <Choices result={photo.result!} picture={photo.picture!} list={parts.data} /> : <Loading />}
        <div className="where-buttons tall">
          <button type="button" className="button" onClick={byHand}>Nessuno di questi, cerco a mano</button>
          <TakePhoto>Rifai la foto</TakePhoto>
        </div>
      </Frame>
    );
  }
  const sending = photo?.state === 'sending';
  return (
    <Frame title="Fotografa il pezzo" onClose={close}>
      {photo?.state === 'failed' && <Problem error={null}>{photo.problem}</Problem>}
      <div className="photo-frame">
        {photo?.picture ? <img src={photo.picture} alt="La tua foto" /> : <span><Icon name="brick" size={72} /></span>}
        {sending && <p role="status">Riconosco il pezzo…</p>}
      </div>
      <p>Un pezzo solo, su uno sfondo chiaro e uniforme. La foto riconosce la forma, il colore lo confermi tu.</p>
      <p className="hint">La foto viene inviata a Brickognize, un servizio esterno: inquadra solo il pezzo.</p>
      <div className="where-buttons tall"><TakePhoto primary disabled={sending}>{photo?.state === 'failed' ? 'Riprova' : 'Scatta'}</TakePhoto></div>
    </Frame>
  );
}

const Frame = ({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) => (
  <section className="photo">
    <header className="page-header inner">
      <button type="button" className="back" aria-label="Indietro" onClick={onClose}><Icon name="back" /></button>
      <h1>{title}</h1>
    </header>
    {children}
  </section>
);

/** Opens the camera of the device. A live preview inside the page would need HTTPS. */
function TakePhoto({ primary, disabled, children }: { primary?: boolean; disabled?: boolean; children: ReactNode }) {
  return (
    <label className={primary ? 'button primary photo-take' : 'button photo-take'}>
      <input className="visually-hidden" type="file" accept="image/*" capture="environment" disabled={disabled} onChange={(e) => {
        const file = e.target.files?.[0];
        // The same file can be chosen again.
        e.target.value = '';
        if (file) void sendPhoto(file);
      }} />
      <Icon name="camera" size={24} />{children}
    </label>
  );
}

/** The color comes before the pieces: pressing one of them confirms both. */
function Choices({ result, picture, list }: { result: Recognition; picture: string; list: PartList }) {
  const navigate = useNavigate();
  const filters = useFilters();
  const back = (useLocation().state as WhereState | null)?.back;
  const color = list.colors.find((c) => c.id === filters.color);
  const mine = <img src={picture} alt="La tua foto" />;
  if (!color) {
    return (
      <>
        <div className="photo-mine">{mine}<h2>Di che colore è?</h2></div>
        <Colors list={list} />
      </>
    );
  }

  const inColor = (part: ProposedPart) => list.pieces.find((p) => p.partNum === part.partNum && p.colorId === color.id);
  const choose = (part: ProposedPart) => void navigate(`/smista/pezzo/${encodeURIComponent(part.partNum)}/${color.id}`, { state: { photo: part, back: back && back + 1 } satisfies WhereState });
  const pictureOf = (part: ProposedPart) => inColor(part)?.imageUrl ?? part.imageUrl;
  const need = (part: ProposedPart) => {
    const known = inColor(part);
    return known ? <Need part={known} /> : <span className="sort-need">{list.pieces.some((p) => p.partNum === part.partNum) ? 'non in questo colore' : 'non è nei tuoi set'}</span>;
  };
  return (
    <>
      <div className="photo-mine">{mine}<p>Controlla il colore, poi tocca il pezzo uguale al tuo.</p></div>
      <div className="photo-group">
        <h2>Che colore è?</h2>
        <ColorChips list={list} filters={filters} />
      </div>
      <div className="photo-group">
        <h2>{result.proposals.length === 0 ? 'Codici non riconosciuti' : 'Che pezzo è?'}</h2>
        {result.proposals.map(({ variants }) => variants.length > 1 ? (
          <div className="photo-group" key={variants[0]!.partNum}>
            <p className="hint">Versioni quasi identiche. Guarda bene le differenze: conta quella esatta.</p>
            <div className="photo-variants">{variants.map((v) => (
              <button key={v.partNum} type="button" onClick={() => choose(v)} aria-label={`${v.name}, ${v.partNum}, ${colorName(color.name)}`}>
                <Picture src={pictureOf(v)} className="piece-photo" />
                <b>{v.name}</b><span className="photo-code">{v.partNum}</span>{need(v)}
              </button>
            ))}</div>
          </div>
        ) : (
          <div className="sort-pieces" key={variants[0]!.partNum}>
            <button type="button" onClick={() => choose(variants[0]!)}>
              <Picture src={pictureOf(variants[0]!)} className="piece-photo" />
              <span className="sort-text"><b>{variants[0]!.name}</b><span>{variants[0]!.partNum}</span></span>
              {need(variants[0]!)}
            </button>
          </div>
        ))}
        {result.unknown.map((u) => (
          <div className="photo-unknown" key={u.code}>
            <Picture src={u.imageUrl} className="piece-photo" />
            <span className="sort-text"><b>{u.name}</b><span>Codice BrickLink {u.code}: non riconosciuto. Se è lui, cercalo a mano.</span></span>
          </div>
        ))}
      </div>
    </>
  );
}
