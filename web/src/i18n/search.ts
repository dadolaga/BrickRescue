// Lets people search in Italian: "mattone 2x4" finds "Brick 2 x 4". Beginnings of words, so plurals work too.
const words: [string, string[]][] = [
  ['mattonell', ['tile']], ['piastrell', ['tile']], ['matton', ['brick']], ['piastr', ['plate']], ['base', ['baseplate']],
  ['inclinat', ['slope']], ['curv', ['curved']], ['tond', ['round']], ['rotond', ['round']], ['cono', ['cone']], ['arco', ['arch']],
  ['parabol', ['dish']], ['cuneo', ['wedge']], ['angol', ['corner', 'angle']], ['staff', ['bracket']], ['pannell', ['panel']],
  ['cernier', ['hinge']], ['modificat', ['special', 'modified']], ['cilindr', ['cylinder']],
  ['trav', ['beam', 'liftarm']], ['asse', ['axle']], ['assi', ['axle']], ['pern', ['pin']], ['ingranagg', ['gear']],
  ['boccol', ['bush']], ['connettor', ['connector']], ['catena', ['chain']], ['motor', ['motor', 'engine']],
  ['ruot', ['wheel']], ['pneumatic', ['tyre', 'pneumatic']], ['gomm', ['tyre']], ['cerchi', ['wheel']],
  ['finestr', ['window']], ['port', ['door']], ['parabrezz', ['windscreen']], ['vetr', ['glass']],
  ['barr', ['bar']], ['scal', ['ladder', 'stairs']], ['recint', ['fence']], ['tub', ['tube', 'hose']], ['cord', ['string']], ['antenn', ['antenna']],
  ['piant', ['plant']], ['fogli', ['leaves', 'leaf']], ['fior', ['flower']], ['alber', ['tree']], ['bandier', ['flag']],
  ['test', ['head']], ['bust', ['torso']], ['gamb', ['legs']], ['capell', ['hair']], ['casc', ['helmet']], ['cappell', ['hat', 'cap']],
];

/** Lower case, without accents, and with sizes written in one way: "2 x 4", "2×4" and "2x4" become "2x4". */
export const normalize = (text: string) =>
  text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/(\d)\s*[x×]\s*(?=\d)/g, '$1x').trim();

/** The word itself and its English translations. "mattonella" is only a tile, while "matt" can still become a brick or a tile. */
function meanings(word: string): string[] {
  if (word.length < 4) return [word];
  const whole = words.filter(([it]) => word.startsWith(it)).sort((a, b) => b[0].length - a[0].length).slice(0, 1);
  const found = whole.length > 0 ? whole : words.filter(([it]) => it.startsWith(word));
  return [word, ...found.flatMap(([, en]) => en)];
}

/** Every word must be the beginning of a word in `text`, which must already be normalized. */
export function matches(text: string, query: string): boolean {
  const padded = ` ${text.replace(/[(),;]/g, ' ')}`;
  return normalize(query).split(/\s+/).every((word) => meanings(word).some((w) => padded.includes(` ${w}`)));
}

/** Order of the results: first the exact name ("piastra 1x2" gives Plate 1 x 2), then the names that begin with the query. */
export function compareNames(query: string): (a: string, b: string) => number {
  const [first = '', ...rest] = normalize(query).split(/\s+/);
  const beginnings = meanings(first).map((w) => [w, ...rest].join(' '));
  const rank = (name: string) => {
    const text = normalize(name);
    return beginnings.includes(text) ? 0 : beginnings.some((b) => text.startsWith(b)) ? 1 : 2;
  };
  return (a, b) => rank(a) - rank(b);
}
