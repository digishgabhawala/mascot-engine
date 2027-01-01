import { mix, toneOf } from './looks.ts';

/** What a formula may use: options, values and the counters of repeats, by name. A repeat looks up what it does not know in the scope around it. */
export type Scope = Record<string, unknown>;
type Wants = 'number' | 'length' | 'size' | 'times' | 'share' | 'word' | 'yes/no' | 'line' | 'anything';
type Run = (s: Scope) => unknown;

const LONGEST = 200, WEIGHTS = ['none', 'fine', 'medium', 'heavy'];
/** Metres that a thing may be long, or away from the middle of its group. */
export const REACH = 6;
/** The lowest and highest number for each kind of place that takes one. */
const RANGE: Partial<Record<Wants, readonly [low: number, high: number]>> = { number: [-1e6, 1e6], length: [-REACH, REACH], size: [0, REACH], times: [0, REACH], share: [0, 1], line: [0, 0.1], anything: [-1e6, 1e6] };
/** What each kind of place in a recipe takes, and a right example, for messages. */
const SAYS: Record<Wants, readonly [takes: string, right: unknown]> = {
  number: ['a number, or a formula such as "width / 2 - 0.1"', 1], length: [`a number of metres from -${REACH} to ${REACH}, or a formula`, 0.1], size: [`a number of metres from 0 to ${REACH}, or a formula`, 0.1], times: [`a number from 0 to ${REACH}, or a formula`, 1], share: ['a number from 0 to 1, or a formula', 0.5],
  word: ['a word', 'name'], 'yes/no': ['true, false, or a question such as "kind == wood"', true], line: [`a width in metres up to 0.1, or one of: ${WEIGHTS.join(', ')}`, 'fine'], anything: ['a number, a word or a formula', 1],
};
export const exampleFor = (wants: Wants): unknown => SAYS[wants][1];
const fits = (wants: Wants, v: unknown): boolean => {
  if (typeof v === 'number') { const range = RANGE[wants]; return !!range && v >= range[0] && v <= range[1]; }
  return wants === 'word' ? typeof v === 'string' : wants === 'yes/no' ? typeof v === 'boolean' : wants === 'line' ? WEIGHTS.includes(v as string) : wants === 'anything';
};
/** Something that cannot stand in a recipe, with what could stand there instead. */
export class Wrong extends Error { readonly right: unknown; constructor(message: string, right: unknown) { super(message); this.right = right; } }

const RAD = Math.PI / 180;
/** Name, how many things stand in its brackets, and what it does. Angles are degrees. */
const FUNCTIONS: Record<string, [takes: number, run: (...a: never[]) => unknown]> = {
  sin: [1, (a: number) => Math.sin(a * RAD)], cos: [1, (a: number) => Math.cos(a * RAD)], sqrt: [1, Math.sqrt], pow: [2, Math.pow], abs: [1, Math.abs], sign: [1, Math.sign], round: [1, Math.round], floor: [1, Math.floor], min: [2, Math.min], max: [2, Math.max],
  /** 0 to 1, slow at both ends. */
  soft: [1, (v: number) => { const t = Math.max(0, Math.min(1, v)); return t * t * (3 - 2 * t); }],
  /** A number from 0 to 1 that looks left to chance, but is always the same for the same `n`. */
  chance: [1, (n: number) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); }],
  light: [1, (name: string) => toneOf(name)[0]], dark: [1, (name: string) => toneOf(name)[1]],
  mix: [3, (a: string, b: string, share: number) => {
    for (const c of [a, b]) if (!/^#[0-9a-f]{6}$/i.test(c)) throw new Error(`mix takes two colours, such as #3fa45b or light(steel), not "${c}"`);
    return mix(a, b, Math.max(0, Math.min(1, share)));
  }],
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
      if (odd) throw new Error(`"${text}" cannot be read at "${odd}"${odd === '#' ? '; a colour has six digits, such as #3fa45b' : ''}`);
      this.tokens.push(good!);
    }
    this.run = this.choice();
    if (this.at < this.tokens.length) throw new Error(`"${text}" cannot be read at "${this.tokens[this.at]}"`);
  }

  solve(scope: Scope): T {
    const v = this.run(scope);
    if (!fits(this.wants, v)) throw new Error(`"${this.text}" gives ${typeof v === 'number' || typeof v === 'string' ? `"${v}"` : typeof v}, but this must be ${SAYS[this.wants][0].split(', or')[0]}`);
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

const UNITS: Record<string, number> = { mm: 1000, cm: 100, m: 1 };
/** Reads what stands in a recipe: a fixed value, or a formula. */
export function read<T>(wants: Wants, v: unknown): T | Formula<T> {
  const [takes, right] = SAYS[wants], [low, high] = RANGE[wants] ?? [0, 0];
  if (typeof v === 'string') {
    const [, amount, unit] = /^\s*(-?[\d.]+)\s*(mm|cm|m)\s*$/.exec(v) ?? [];
    if (unit) throw new Wrong(`"${v}" has a unit, but all lengths are metres, written as a number`, Number(amount) / UNITS[unit]!);
    return new Formula<T>(v, wants);
  }
  if (typeof v === 'object' || !fits(wants, v)) {
    if (typeof v !== 'number' || !RANGE[wants]) throw new Wrong(`must be ${takes}`, right);
    // Somebody who writes 20 for a length means centimetres.
    throw new Wrong(`${v} is too ${v < low ? 'low' : 'far or too large'}: this must be ${takes}`, v < low && -v <= high ? -v : (wants === 'length' || wants === 'size') && Math.abs(v) <= high * 100 ? v / 100 : Math.max(low, Math.min(high, v)));
  }
  return v as T;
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
