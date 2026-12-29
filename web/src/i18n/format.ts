const numbers = new Intl.NumberFormat('it-IT', { useGrouping: 'always' } as Intl.NumberFormatOptions);
const dates = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export const number = (value: number) => numbers.format(value);
export const count = (value: number, one: string, many: string) => `${number(value)} ${value === 1 ? one : many}`;
export const pieces = (value: number) => count(value, 'pezzo', 'pezzi');
export const dateTime = (iso: string) => dates.format(new Date(iso));

/** "60320-1" is the usual variant, and on the box there is only "60320". */
export const setNumber = (setNum: string) => setNum.replace(/-1$/, '');
