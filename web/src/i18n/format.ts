const numbers = new Intl.NumberFormat('it-IT', { useGrouping: 'always' } as Intl.NumberFormatOptions);
const dates = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

const times = new Intl.DateTimeFormat('it-IT', { hour: '2-digit', minute: '2-digit' });
const days = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short' });

export const number = (value: number) => numbers.format(value);
export const count = (value: number, one: string, many: string) => `${number(value)} ${value === 1 ? one : many}`;
export const pieces = (value: number) => count(value, 'pezzo', 'pezzi');
export const dateTime = (iso: string) => dates.format(new Date(iso));

/** The time for today, the day for the rest. */
export function shortTime(iso: string) {
  const date = new Date(iso);
  return date.toDateString() === new Date().toDateString() ? times.format(date) : days.format(date);
}

/** "60320-1" is the usual variant, and on the box there is only "60320". */
export const setNumber = (setNum: string) => setNum.replace(/-1$/, '');

/** Rounded down, so that 100% means nothing is missing. */
export const percent = (found: number, expected: number) => (expected > 0 ? Math.floor((found * 100) / expected) : 0);

/** With its sign: +3, −1. */
export const signed = (value: number) => `${value > 0 ? '+' : '−'}${number(Math.abs(value))}`;
