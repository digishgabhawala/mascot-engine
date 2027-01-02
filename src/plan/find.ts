import { ASSETS, BACKDROPS, COLOURS, FACES, LEVELS, MOODS, POSES, SPOTS, choicesOf, inWords, mayStandOn, peopleText, placesOf, recipeOf, waysOf, withTop } from './words.ts';

// Which assets suit some words? Only the cards are asked, no model.

const IDLE = new Set('a an and are as at be by for from he her him his how in into is it its me my not of off on or our she so some that the their them then there they this to too up us we what when where which who will with you your was were why because something new down last very all no again'.split(' '));
/** The part of a word that stays: launch for launches and launching. */
const stem = (word: string): string => { const short = word.replace(/(ings?|ness|ed|ies|es|s|ly|e|y)$/, ''); return short.length >= 3 ? short : word; };
const stems = (text: string): string[] => (text.toLowerCase().match(/[a-z]+/g) ?? []).filter((w) => w.length > 1 && !IDLE.has(w)).map(stem);
/** What each part of a card counts. */
const FIELDS: readonly [weight: number, of: (id: string) => string][] = [
  [4, (id) => `${inWords(id)} ${recipeOf(id).card.words.join(' ')}`], [3, (id) => recipeOf(id).card.when], [2, (id) => waysOf(id).map((w) => w.name).join(' ')], [1.5, (id) => recipeOf(id).card.what],
];
const INDEX = ASSETS.map((id) => ({ id, fields: FIELDS.map(([weight, of]) => ({ weight, words: new Set(stems(of(id))) })) }));
/** How well one word fits an asset. A longer form of the same word counts a little less. */
const fits = (word: string, { fields }: (typeof INDEX)[number]): number => Math.max(...fields.map(({ weight, words }) => (words.has(word) ? weight : word.length > 3 && [...words].some((w) => w.length > 3 && (w.startsWith(word) || word.startsWith(w))) ? weight * 0.6 : 0)));

export interface Found { id: string; score: number }
/** The assets that fit best, at most ten. A word that fits many of them says less. */
export function find(words: string, most = 10): Found[] {
  const score = new Map<string, number>(ASSETS.map((id) => [id, 0]));
  for (const word of new Set(stems(words))) {
    const all = INDEX.map((entry) => fits(word, entry)), many = all.filter((v) => v > 0).length;
    INDEX.forEach(({ id }, i) => score.set(id, score.get(id)! + all[i]! / Math.sqrt(Math.max(1, many))));
  }
  return [...score].map(([id, s]) => ({ id, score: Math.round(s * 100) / 100 })).filter((f) => f.score > 0).sort((a, b) => b.score - a.score || (a.id < b.id ? -1 : 1)).slice(0, most);
}

const levels = Object.keys(LEVELS).join('|');
/** The first sentence of a card, without what only matters to those who measure. */
const saysOf = (what: string): string => what.split(/(?<=\.) /)[0]!.replace(/,? ?\d[\d.]* ?(cm|m)\b( tall)?[^,.:]*/g, '').replace(/[,:]?( with)? (its|whoever|whose|standing|lying|facing)\b[^,.:]*([+-]Z|\borigin)\b[^,.:]*/g, '').replace(/:?[^:.]*[+-]Z\b[^:.]*/g, '').replace(/,? (as with|on whatever)\b[^,.:]*/g, '').replace(/[,: ]*\.?$/, '.');
/** One line for a model: what it is, where it may stand, its ways and its choices. */
export function lineOf(id: string): string {
  const { card } = recipeOf(id), ways = waysOf(id).map((w) => JSON.stringify(w.name)), places = [...(mayStandOn(id) ? ['on a table'] : []), ...placesOf(id)];
  const choices = Object.entries(choicesOf(id)).map(([name, { words, names = words }]) => `${name}=${names.join('|') === levels ? 'LEVEL' : names.join('|')}`);
  return `- ${id}: ${saysOf(card.what)} stands: ${places.join(', ') || 'only in his hand'}${withTop(id) ? ' (things can stand on it)' : ''}; ways: ${ways.join(', ') || 'none, it only stands there'}${choices.length ? `; choices: ${choices.join(', ')}` : ''}`;
}
/** All that a model needs to write a plan, besides docs/PLANS.md. */
export function findText(words: string): string {
  const found = find(words);
  return [
    found.length ? `Assets for "${words}", the best first:` : `No asset fits "${words}". Say it with other words, or use a pose.`, ...found.map(({ id }) => lineOf(id)), '',
    `LEVEL: ${levels}`, `Spots on a thing with a top: ${SPOTS.join(', ')}. A desk is always there for "on".`, '',
    `People, for "who": ${peopleText()}`, '',
    'Poses without a thing:', ...Object.entries(POSES).map(([name, { says }]) => `- ${name}: ${says}`), '',
    `Faces: ${FACES.join(', ')}`, `Backdrops: ${BACKDROPS.join(', ')}`, `Moods: ${MOODS.filter((m) => !COLOURS.includes(m)).join(', ')}; only in the studio: ${COLOURS.join(', ')}`, '',
  ].join('\n');
}
