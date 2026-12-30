import type { Color, Piece } from '../../api/types';
import { categoryName } from '../../i18n/categories';
import { colorName } from '../../i18n/colors';
import { normalize } from '../../i18n/search';

/** The pieces needed in the largest number first. It uses the total and not what is missing, so nothing moves while counting. */
export const byQuantity = (pieces: Piece[]) => [...pieces].sort((a, b) => b.quantity - a.quantity);

export const searchText = (p: Pick<Piece, 'partNum' | 'name' | 'category'>, color?: Color) =>
  normalize([p.partNum, p.name, categoryName(p.category), color && `${colorName(color.name)} ${color.name}`].join(' '));

/** Colors with the most pieces first. The order depends on the set, not on what has been found. */
export function colorsBySize(pieces: Piece[], colors: Map<number, Color>) {
  const totals = new Map<number, number>();
  for (const p of pieces) totals.set(p.colorId, (totals.get(p.colorId) ?? 0) + p.quantity);
  return [...totals].sort((a, b) => b[1] - a[1] || a[0] - b[0]).map(([id]) => colors.get(id)!);
}
