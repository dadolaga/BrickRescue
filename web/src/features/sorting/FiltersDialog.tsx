import { useParts } from '../../api/queries';
import { CloseButton, Dialog, DialogButtons } from '../../components/Dialog';
import { categoryName } from '../../i18n/categories';
import { count } from '../../i18n/format';
import { filterParts } from './SortPage';
import { clearSearch, options, setFilters, sizeOf, useFilters } from './filters';

const maxSizes = 15;

export function FiltersDialog() {
  const list = useParts().data;
  const filters = useFilters();
  // Only what exists in this color, so that no choice leads to an empty list.
  const inColor = list ? filterParts(list, { ...filters, category: null, size: null }) : [];
  const inCategory = inColor.filter((p) => filters.category === null || p.category === filters.category);
  const sizes = options(inCategory, sizeOf).filter((s) => s !== 'other').slice(0, maxSizes)
    .sort((a, b) => a.localeCompare(b, 'it', { numeric: true }));
  if (filters.size && filters.size !== 'other' && !sizes.includes(filters.size)) sizes.push(filters.size);
  const shown = inCategory.filter((p) => filters.size === null || sizeOf(p) === filters.size).length;

  return (
    <Dialog title="Filtri">
      <div className="form">
        <Choice label="Misura, in bottoni" values={[...sizes, ...(inCategory.some((p) => sizeOf(p) === 'other') ? ['other'] : [])]} value={filters.size}
          name={(s) => (s === 'other' ? 'Senza misura' : s)} onChange={(size) => setFilters({ size })} />
        <Choice label="Tipo" values={options(inColor, (p) => p.category)} value={filters.category}
          name={categoryName} onChange={(category) => setFilters({ category, size: null })} />
      </div>
      <DialogButtons>
        <button type="button" className="button" onClick={clearSearch}>Togli i filtri</button>
        <CloseButton primary>Mostra {count(shown, 'pezzo', 'pezzi')}</CloseButton>
      </DialogButtons>
    </Dialog>
  );
}

/** Pressing the chosen one again takes the filter away. */
function Choice({ label, values, value, name, onChange }: { label: string; values: string[]; value: string | null; name: (value: string) => string; onChange: (value: string | null) => void }) {
  return (
    <div className="field" role="group" aria-label={label}>
      <span className="label">{label}</span>
      <div className="filter-values">{values.map((v) => (
        <button key={v} type="button" className="chip" aria-pressed={v === value} onClick={() => onChange(v === value ? null : v)}>{name(v)}</button>
      ))}</div>
    </div>
  );
}
