import { propOf } from '../src/assets/build.ts';
import { RecipeError } from '../src/assets/recipe.ts';
import { checkAsset } from '../src/check/asset.ts';

// A good small recipe to break, for the tests of assets.
export type Json = Record<string, unknown>;
export const box = { kind: 'box', look: 'wood', size: [0.2, 0.1, 0.2], at: [0, 0.05, 0] };
export const card = { what: 'A box.', when: 'a test', words: ['box'], size: [0.2, 0.1, 0.2], front: 'any side', stands: ['table'] };
/** The good one, with some of it replaced. */
export const recipe = ({ card: own = {}, ...more }: Json = {}): Json => ({ card: { ...card, ...own as Json }, looks: { wood: { tone: 'oak' } }, parts: [box], ...more });
export const create = (input: unknown, options: Json = {}) => { const def = propOf('test', input); return def.create(def.options.parse(options) as never, 1); };
/** What the file alone shows, as `place: problem -> what to write`. */
export const mistakes = (input: unknown): string[] => { try { propOf('test', input); return []; } catch (e) { if (!(e instanceof RecipeError)) throw e; return e.mistakes.map((m) => `${m.what}: ${m.problem} -> ${m.try}`); } };
/** All that `asset check` says. */
export const found = (input: unknown): string => checkAsset('test', input).map((f) => `${f.level} ${f.check} ${f.what}: ${f.problem} -> ${f.try}`).join('\n');
