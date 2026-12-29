import { useMemo, type CSSProperties } from 'react';
import { Link, Outlet, useParams } from 'react-router';
import { useChangeStatus, useSet, useSets } from '../../api/queries';
import type { Color, Piece, PieceKind, SetDetails } from '../../api/types';
import { opensDialog } from '../../components/Dialog';
import { Bin, Loading, PageHeader, Picture, Problem, StatusChoice } from '../../components/ui';
import { categoryName } from '../../i18n/categories';
import { colorName } from '../../i18n/colors';
import { count, number, pieces as piecesText, setNumber } from '../../i18n/format';

export function SetPage() {
  const id = Number(useParams().id);
  const details = useSet(id);
  useSets(); // Needed to show at once the container number when the status changes.
  const change = useChangeStatus(id);

  if (!details.data) {
    return (
      <div className="page">
        <PageHeader title="Set" back="/set" />
        {details.isError ? <Problem error={details.error} /> : <Loading />}
      </div>
    );
  }
  const { set } = details.data;
  return (
    <div className="page">
      <PageHeader title={set.name} back="/set">
        <Link className="link" to={`/set/${id}/togli`} state={opensDialog}>Togli</Link>
      </PageHeader>

      <section className="set-head">
        <Picture src={set.imageUrl} className="set-hero" />
        <div className="set-info">
          <div className="set-key">
            <Bin number={set.binNumber} size="large" />
            <div>
              <b>{piecesText(set.expected)}</b>
              <span>Set {setNumber(set.setNum)} · {set.year}</span>
            </div>
          </div>
          <StatusChoice value={set.status} onChange={change.mutate} />
          <p className="hint">{set.status === 'built'
            ? 'È completo: non riceve pezzi e non ha un contenitore.'
            : <>I suoi pezzi vanno nel contenitore <b>{set.binNumber}</b>.</>}</p>
          {change.isError && <Problem error={change.error} />}
        </div>
        {!details.isPlaceholderData && <Facts details={details.data} />}
      </section>

      {details.isPlaceholderData ? <Loading /> : <Pieces details={details.data} />}
      <Outlet />
    </div>
  );
}

/** What is in the box, for screens with room to spare. */
function Facts({ details }: { details: SetDetails }) {
  const total = (kind: PieceKind) => sum(details.pieces.filter((p) => p.kind === kind));
  const facts: [string, number][] = [
    ['Colori', new Set(details.pieces.filter((p) => p.kind === 'normal').map((p) => p.colorId)).size],
    ['Scorte', total('spare')],
    ['Minifigure', details.minifigs],
    ['Adesivi', total('sticker')],
  ];
  return <dl className="facts">{facts.map(([name, value]) => <div key={name}><dt>{name}</dt><dd>{number(value)}</dd></div>)}</dl>;
}

const others: { kind: PieceKind; title: string; note: string }[] = [
  { kind: 'spare', title: 'Scorte', note: 'Pezzi in più nella scatola. Non contano per completare il set.' },
  { kind: 'minifig', title: 'Pezzi delle minifigure', note: 'Vanno nel contenitore del set, ma non si contano.' },
  { kind: 'sticker', title: 'Adesivi', note: 'Non si contano.' },
];

function Pieces({ details }: { details: SetDetails }) {
  const colors = useMemo(() => new Map(details.colors.map((c) => [c.id, c])), [details.colors]);
  const groups = useMemo(() => byColor(details.pieces.filter((p) => p.kind === 'normal'), colors), [details.pieces, colors]);

  if (details.pieces.length === 0) return <p className="notice">Rebrickable non ha l’elenco dei pezzi di questo set.</p>;
  return (
    <>
      {groups.map(({ color, pieces, total }) => (
        <section className="group" key={color.id}>
          <h2 className="sticky"><Swatch color={color} />{colorName(color.name)}<span>{number(total)}</span></h2>
          <PieceGrid pieces={pieces} />
        </section>
      ))}
      {others.map(({ kind, title, note }) => {
        const pieces = details.pieces.filter((p) => p.kind === kind);
        if (pieces.length === 0) return null;
        return (
          <section className="group" key={kind}>
            <h2>{title}<span>{number(sum(pieces))}</span></h2>
            <p className="hint">{kind === 'minifig' ? `${count(details.minifigs, 'minifigure', 'minifigure')}. ` : ''}{note}</p>
            <PieceGrid pieces={pieces} colors={colors} />
          </section>
        );
      })}
    </>
  );
}

/** With `colors`, each card also shows its color: the group has more than one. */
function PieceGrid({ pieces, colors }: { pieces: Piece[]; colors?: Map<number, Color> }) {
  return (
    <ul className="pieces">
      {pieces.map((p) => {
        const color = colors?.get(p.colorId);
        return (
          <li key={`${p.partNum}/${p.colorId}`} >
            <Picture src={p.imageUrl} className="piece-photo" />
            <b className="quantity">{p.quantity}×</b>
            <span className="piece-name">{p.name}</span>
            <span className="piece-category">{categoryName(p.category)}</span>
            {color && <span className="piece-color"><Swatch color={color} />{colorName(color.name)}</span>}
            <span className="piece-code">{p.partNum}</span>
          </li>
        );
      })}
    </ul>
  );
}

const Swatch = ({ color }: { color: Color }) => (
  <span className={color.isTrans ? 'swatch trans' : 'swatch'} style={{ '--swatch': `#${color.rgb}` } as CSSProperties} />
);

const sum = (pieces: Piece[]) => pieces.reduce((total, p) => total + p.quantity, 0);

/** The pieces are already sorted by color in bags: the biggest group comes first. */
function byColor(pieces: Piece[], colors: Map<number, Color>) {
  const groups = new Map<number, Piece[]>();
  for (const piece of pieces) {
    const group = groups.get(piece.colorId);
    if (group) group.push(piece);
    else groups.set(piece.colorId, [piece]);
  }
  return [...groups]
    .map(([id, group]) => ({ color: colors.get(id)!, pieces: group, total: sum(group) }))
    .sort((a, b) => b.total - a.total || a.color.id - b.color.id);
}
