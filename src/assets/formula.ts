import { TONE, mix, type Tone } from './looks.ts';

/** What a formula may use: options, values and the counters of repeats, by name. A repeat looks up what it does not know in the scope around it. */
export type Scope = Record<string, unknown>;
type Wants = 'number' | 'word' | 'yes/no' | 'line' | 'anything';
type Run = (s: Scope) => unknown;

const LONGEST = 200, NUMBER = 1e6;
const WEIGHTS = ['none', 'fine', 'medium', 'heavy'];
/** What each kind of place in a recipe takes, for messages. */
const SAYS: Record<Wants, string> = { number: 'a number, or a formula such as "width / 2 - 0.1"', word: 'a word', 'yes/no': 'true, false, or a question such as "kind == wood"', line: `a width in metres or one of: ${WEIGHTS.join(', ')}`, anything: 'a number, a word or a formula' };
const fits = (wants: Wants, v: unknown): boolean => (wants === 'number' ? typeof v === 'number' && Math.abs(v) <= NUMBER : wants === 'word' ? typeof v === 'string' : wants === 'yes/no' ? typeof v === 'boolean'
  : wants === 'line' ? (typeof v === 'number' && v >= 0 && v <= 0.1) || WEIGHTS.includes(v as string) : typeof v !== 'number' || Math.abs(v) <= NUMBER);

const RAD = Math.PI / 180;
const tone = (name: unknown, i: 0 | 1): string => { if (!Object.hasOwn(TONE, String(name))) throw new Error(`there is no tone "${String(name)}"; there are: ${Object.keys(TONE).join(', ')}`); return TONE[name as Tone][i]; };
/** Name, how many things stand in its brackets, and what it does. Angles are degrees. */
const FUNCTIONS: Record<string, [takes: number, run: (...a: never[]) => unknown]> = {
  sin: [1, (a: number) => Math.sin(a * RAD)], cos: [1, (a: number) => Math.cos(a * RAD)], sqrt: [1, Math.sqrt], pow: [2, Math.pow], abs: [1, Math.abs], sign: [1, Math.sign], round: [1, Math.round], floor: [1, Math.floor], min: [2, Math.min], max: [2, Math.max],
  /** 0 to 1, slow at both ends. */
  soft: [1, (v: number) => { const t = Math.max(0, Math.min(1, v)); return t * t * (3 - 2 * t); }],
  /** A number from 0 to 1 that looks left to chance, but is always the same for the same `n`. */
  chance: [1, (n: number) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); }],
  light: [1, (name: string) => tone(name, 0)], dark: [1, (name: string) => tone(name, 1)], mix: [3, mix],
};
/** Words that cannot be a name. */
export const WORDS = ['and', 'or', 'not', 'true', 'false'];

/**
 * A number, a word or a yes/no that depends on options, such as `width / 2 - 0.1` or `kind == wood ? oak : slate`.
 * It is read by this small parser and never run as code. A name that stands for nothing means itself: `oak`.
 */
export class Formula<T = unknown> {
  /** Every name in it; `compared` when it stands next to == or !=, where a plain word is right. */
  readonly names: { name: string; compared: boolean }[] = [];
  private readonly run: Run;
  private readonly tokens: string[] = [];
  private at = 0;
  readonly text: string;
  readonly wants: Wants;

  constructor(text: string, wants: Wants) {
    this.text = text;
    this.wants = wants;
    if (text.length > LONGEST) throw new Error(`is longer than ${LONGEST} letters; give parts of it a name in "values"`);
    for (const token = /\s*(?:(\d+(?:\.\d+)?|\.\d+|#[0-9a-fA-F]{6}\b|[A-Za-z]\w*|[=!<>]=|[-+*/%<>()?:,])|(\S))/y; token.lastIndex < text.trimEnd().length;) {
      const [, good, odd] = token.exec(text)!;
      if (odd) throw new Error(`"${text}" cannot be read at "${odd}"`);
      this.tokens.push(good!);
    }
    this.run = this.choice();
    if (this.at < this.tokens.length) throw new Error(`"${text}" cannot be read at "${this.tokens[this.at]}"`);
  }

  solve(scope: Scope): T {
    const v = this.run(scope);
    if (!fits(this.wants, v)) throw new Error(`"${this.text}" gives ${typeof v === 'number' || typeof v === 'string' ? `"${v}"` : typeof v}, but this must be ${SAYS[this.wants].split(',')[0]}`);
    return v as T;
  }

  private take(...wanted: string[]): string | undefined { return wanted.includes(this.tokens[this.at]!) ? this.tokens[this.at++] : undefined; }
  private need(token: string): void { if (!this.take(token)) throw new Error(`"${this.text}" needs a "${token}"${this.at < this.tokens.length ? ` before "${this.tokens[this.at]}"` : ' at the end'}`); }

  private choice(): Run {
    const ask = this.either();
    if (!this.take('?')) return ask;
    const yes = this.choice();
    this.need(':');
    const no = this.choice();
    return (s) => (ask(s) ? yes(s) : no(s));
  }
  private either(): Run { let a = this.both(); while (this.take('or')) { const x = a, y = this.both(); a = (s) => !!x(s) || !!y(s); } return a; }
  private both(): Run { let a = this.compare(); while (this.take('and')) { const x = a, y = this.compare(); a = (s) => !!x(s) && !!y(s); } return a; }
  private compare(): Run {
    const from = this.names.length, a = this.sum(), sign = this.take('==', '!=', '<', '<=', '>', '>=');
    if (!sign) return a;
    const at = this.at, b = this.sum();
    if (sign === '==' || sign === '!=') {
      for (const n of this.names.slice(from)) n.compared = true;
      // `kind == wood` means the word, even if there is an option called `wood`.
      const word = this.at === at + 1 && /^[A-Za-z]/.test(this.tokens[at]!) ? this.tokens[at] : undefined, same = (s: Scope): boolean => { const v = a(s); return v === (typeof v === 'string' && word ? word : b(s)); };
      return sign === '==' ? same : (s) => !same(s);
    }
    const [x, y] = [this.number(a), this.number(b)];
    return sign === '<' ? (s) => x(s) < y(s) : sign === '<=' ? (s) => x(s) <= y(s) : sign === '>' ? (s) => x(s) > y(s) : (s) => x(s) >= y(s);
  }
  private number(a: Run): (s: Scope) => number { return (s) => { const v = a(s); if (typeof v !== 'number') throw new Error(`"${this.text}" calculates with "${String(v)}", which is not a number`); return v; }; }
  private sum(): Run {
    let a = this.product();
    for (let sign = this.take('+', '-'); sign; sign = this.take('+', '-')) { const x = this.number(a), y = this.number(this.product()); a = sign === '+' ? (s) => x(s) + y(s) : (s) => x(s) - y(s); }
    return a;
  }
  private product(): Run {
    let a = this.single();
    for (let sign = this.take('*', '/', '%'); sign; sign = this.take('*', '/', '%')) { const x = this.number(a), y = this.number(this.single()); a = sign === '*' ? (s) => x(s) * y(s) : sign === '/' ? (s) => x(s) / y(s) : (s) => x(s) % y(s); }
    return a;
  }
  private single(): Run {
    if (this.take('-')) { const x = this.number(this.single()); return (s) => -x(s); }
    if (this.take('not')) { const x = this.compare(); return (s) => !x(s); }
    if (this.take('(')) { const x = this.choice(); this.need(')'); return x; }
    const word = this.tokens[this.at++];
    if (word === undefined) throw new Error(this.text.trim() ? `"${this.text}" stops too early` : 'is empty');
    if (/^[\d.]/.test(word)) { const v = Number(word); return () => v; }
    if (word.startsWith('#')) return () => word;
    if (word === 'true' || word === 'false') return () => word === 'true';
    if (!/^[A-Za-z]/.test(word)) throw new Error(`"${this.text}" cannot be read at "${word}"`);
    if (this.take('(')) {
      const [takes, run] = Object.hasOwn(FUNCTIONS, word) ? FUNCTIONS[word]! : [0, undefined], inside: Run[] = [];
      if (!run) throw new Error(`"${this.text}": there is no function "${word}"; there are: ${Object.keys(FUNCTIONS).join(', ')}`);
      do inside.push(this.choice()); while (this.take(','));
      this.need(')');
      if (inside.length !== takes) throw new Error(`"${this.text}": ${word} takes ${takes} thing${takes > 1 ? 's' : ''} in its brackets, not ${inside.length}`);
      return (s) => run(...inside.map((f) => f(s)) as never[]);
    }
    this.names.push({ name: word, compared: false });
    return (s) => (word in s ? s[word] : word);
  }
}

/** Reads what stands in a recipe: a fixed value, or a formula. */
export function read<T>(wants: Wants, v: unknown): T | Formula<T> {
  if (typeof v !== 'string' && v !== null && typeof v !== 'object' && fits(wants, v)) return v as T;
  if (typeof v !== 'string') throw new Error(`must be ${SAYS[wants]}`);
  return new Formula<T>(v, wants);
}

/** The same thing with every formula in it replaced by what it gives. */
export type Solved<T> = T extends Formula<infer V> ? V : T extends (...a: never[]) => unknown ? T : T extends object ? { [K in keyof T]: Solved<T[K]> } : T;
export function solve<T>(from: T, scope: Scope): Solved<T> {
  if (from instanceof Formula) return from.solve(scope) as Solved<T>;
  if (Array.isArray(from)) return from.map((v) => solve(v, scope)) as Solved<T>;
  if (from && typeof from === 'object') return Object.fromEntries(Object.entries(from).map(([k, v]) => [k, solve(v, scope)])) as Solved<T>;
  return from as Solved<T>;
}
/** Every formula in a thing, with the way to it. */
export function* formulas(from: unknown, path: readonly PropertyKey[] = []): Generator<[Formula, readonly PropertyKey[]]> {
  if (from instanceof Formula) yield [from, path];
  else if (from && typeof from === 'object') for (const [k, v] of Object.entries(from)) yield* formulas(v, [...path, Array.isArray(from) ? Number(k) : k]);
}
