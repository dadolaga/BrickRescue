import type { MissingPiece } from '../../api/types';
import { colorName } from '../../i18n/colors';

/** For Excel in Italian: semicolons, and the mark that says it is UTF-8. */
export function downloadCsv(pieces: MissingPiece[], name: string) {
  const cell = (value: string | number) => (/[;"\r\n]/.test(`${value}`) ? `"${`${value}`.replace(/"/g, '""')}"` : `${value}`);
  const rows = [['Codice', 'Codice BrickLink', 'Pezzo', 'Colore', 'Mancano'],
    ...pieces.map((p) => [p.partNum, p.bricklinkId ?? '', p.name, colorName(p.colorName), p.missing])];
  const url = URL.createObjectURL(new Blob(['\uFEFF', rows.map((r) => r.map(cell).join(';')).join('\r\n'), '\r\n'], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  // The browser reads it after the click.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
