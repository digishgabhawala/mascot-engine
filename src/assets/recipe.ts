import { z } from 'zod';
import { nearest, pathOf, set, type Finding } from '../check/finding.ts';
import { against, isObject, say, type Path } from '../check/mistakes.ts';
import { BEHAVIOURS } from './behaviours/index.ts';
import { Formula, WORDS, formulas, read } from './formula.ts';
import { TONE } from './looks.ts';

// The form of a recipe, the JSON file that describes one asset. docs/ASSETS.md explains it to those who write one.

/** So that no file can hang the page. */
export const LIMITS = { copies: 64, list: 200, deep: 8, reach: 6, pieces: 1500, corners: 600_000, tries: 20_000, points: 2000, ink: 150 } as const;

const place = <T>(wants: Formula['wants']) => z.unknown().transform((v, c): T | Formula<T> => {
  try { return read<T>(wants, v); } catch (e) { c.addIssue({ code: 'custom', message: v === undefined ? 'is missing' : (e as Error).message }); return z.NEVER; }
});
const num = place<number>('number'), word = place<string>('word'), yes = place<boolean>('yes/no'), line = place<number | 'none' | 'fine' | 'medium' | 'heavy'>('line'), any = place<unknown>('anything');
const p2 = z.tuple([num, num]), p3 = z.tuple([num, num, num]), share = z.int().min(3).max(256);
const name = z.string().regex(/^[A-Za-z]\w{0,30}$/, 'must be one word of letters and digits').refine((n) => !WORDS.includes(n), 'is a word that formulas use themselves');
const many = <T extends z.ZodType>(of: T) => z.array(of).max(LIMITS.list);
const WAYS = ['front', 'back', 'left', 'right', 'up', 'down'] as const;
export type Way = (typeof WAYS)[number];

/**
 * One copy for each value: `{ "i": 5 }` counts 0 to 4, `{ "side": [-1, 1] }` takes each in turn, two names give every pair.
 * Later names may use earlier ones, and a single value, `{ "i": 5, "far": ["i * 0.1"] }`, is a handy name for it. Or a list of rows: `[{ "x": 1, "y": 2 }, ...]`.
 */
const repeat = z.union([z.record(name, z.union([z.array(any).min(1).max(LIMITS.copies), num])), z.array(z.record(name, any)).min(1).max(LIMITS.copies)]);
const oneOf = <T extends object>(names: readonly (keyof T & string)[]) => (c: { value: T; issues: unknown[] }): void => {
  const has = names.filter((n) => c.value[n] !== undefined);
  if (has.length !== 1) c.issues.push({ code: 'custom', input: c.value, path: [], message: has.length ? `has ${has.join(' and ')}, but takes only one of them` : `needs one of: ${names.join(', ')}` });
};

/** Many points at once. `point` says what to make of each: it knows `x`, `y`, the counter `i` and `t`, which runs from 0 to 1. */
interface RunOf { arc?: unknown; flow?: unknown; edge?: unknown; repeat?: unknown }
const run = z.strictObject({
  /** [middle x, middle y, radius, from, to], in degrees against the clock from the right. */
  arc: z.tuple([num, num, num, num, num]).optional(),
  /** A smooth curve through these. */
  flow: many(p2).min(2).optional(),
  /** false: the points of `flow` lie closer together where those given do. */
  even: z.literal(false).optional(),
  /** Round the edge of a flat shape. */
  get edge() { return shape.optional(); },
  repeat: repeat.optional(),
  /** Leaves points out. */
  if: yes.optional(),
  steps: z.int().min(1).max(256).optional(), point: z.array(num).min(2).max(3).optional(),
}).check(oneOf<RunOf>(['arc', 'flow', 'edge', 'repeat']));
/** In an outline, a row of 4 or 6 numbers bends on its way to the last two, pulled by the one or two points before them. */
const points = many(z.union([z.array(num).min(2).max(6), run])).min(1);

const SHAPES = ['rect', 'circle', 'ellipse', 'polygon', 'smooth', 'brush', 'sickle'] as const;
/** A flat shape: x to the right, y up. */
const shape: z.ZodType<ShapeOf> = z.strictObject({
  rect: p2.optional(), circle: num.optional(), ellipse: p2.optional(), polygon: points.optional(), smooth: many(p2).min(3).optional(),
  /** A mark along these points, `width` at its fullest, that runs out to a point at both ends. */
  brush: many(p2).min(2).optional(),
  /** The same along a circle of this radius, `from` and `to` in degrees. */
  sickle: num.optional(),
  round: num.optional(), from: num.optional(), to: num.optional(), width: num.optional(), peak: num.optional(), middle: p2.optional(),
  /** For a hole: how many pieces each of its curves has. */
  sides: z.int().min(1).max(64).optional(),
  get holes() { return z.array(shape).max(16).optional(); },
}).check(oneOf<ShapeOf>(SHAPES)) as never;
type N = number | Formula<number>;
export interface ShapeOf { rect?: [N, N]; circle?: N; ellipse?: [N, N]; polygon?: Points; smooth?: [N, N][]; brush?: [N, N][]; sickle?: N; round?: N; from?: N; to?: N; width?: N; peak?: N; middle?: [N, N]; sides?: number; holes?: ShapeOf[] }
export type Points = z.output<typeof points>;
export type Repeat = z.output<typeof repeat>;

const common = {
  /** For `in`, `on` and behaviours. */
  name: name.optional(), note: z.string().optional(), if: yes.optional(), repeat: repeat.optional(),
  /** Metres from the middle of the group it is in, and degrees around x, y, z. */
  at: p3.optional(), turn: p3.optional(),
};
const surfaced = { ...common, look: word };
/** `stretch`: how much longer it is along x, y and z, before it is turned. */
const solid = { ...surfaced, stretch: p3.optional() };
/** Lies on the part with this name, in the same group, or around a group that has no place of its own: its points are then flat, as seen from the side it is `facing` (0 = front, 90 = its right in the picture). `wrap`: bent round a thing of this radius. */
const laid = { on: name.optional(), facing: num.optional(), wrap: num.optional() };
/** Another colour on the look: lighter by a share, in its shadow colour, or any other. Higher layers cover lower ones. */
const toned = { lit: num.optional(), dim: z.literal(true).optional(), tint: word.optional(), layer: z.int().min(1).max(9).optional() };
const flat = { ...common, color: word, layer: z.int().min(0).max(9).optional() };
const printed = z.union([
  z.strictObject({ ...flat, box: z.tuple([num, num, num, num]), round: num.optional(), tilt: num.optional() }), z.strictObject({ ...flat, disc: p3 }), z.strictObject({ ...flat, poly: points }), z.strictObject({ ...flat, line: points, width: num }),
]);
const KINDS = [
  z.strictObject({ ...solid, kind: z.literal('lathe'), profile: points, sides: share.optional() }),
  z.strictObject({ ...surfaced, kind: z.literal('box'), size: p3, round: num.optional(), lines: z.boolean().optional(), bend: num.optional() }),
  z.strictObject({ ...solid, kind: z.literal('plate'), shape, thick: num, bevel: num.optional(), bend: num.optional() }),
  z.strictObject({ ...solid, kind: z.literal('tube'), path: points, radius: num, closed: z.boolean().optional(), straight: z.boolean().optional(), steps: share.optional(), sides: share.optional() }),
  z.strictObject({ ...solid, ...laid, kind: z.literal('ball'), radius: num, sides: z.tuple([share, share]).optional() }),
  z.strictObject({ ...solid, kind: z.literal('disc'), radius: num, thick: num.optional(), sides: share.optional() }),
  z.strictObject({ ...solid, kind: z.literal('ring'), radius: num, thick: num, sides: z.tuple([share, share]).optional() }),
  z.strictObject({ ...surfaced, ...laid, kind: z.literal('pen'), points, width: line.optional(), out: p3.optional(), taper: p2.optional(), color: word.optional(), closed: z.boolean().optional(), straight: z.boolean().optional(), plain: z.boolean().optional(), dash: p2.optional(), layer: z.int().min(1).max(9).optional() }),
  z.strictObject({ ...surfaced, ...laid, ...toned, kind: z.literal('patch'), shape, sides: share.optional() }),
  z.strictObject({ ...surfaced, ...toned, kind: z.literal('band'), path: points, out: p3, width: num }),
  z.strictObject({ ...common, kind: z.literal('print'), region: z.string(), shapes: many(printed) }),
  z.strictObject({ ...common, kind: z.literal('shadow'), shape, strength: num.optional() }),
  z.strictObject({ ...common, kind: z.literal('behaviour'), do: z.string(), with: z.record(z.string(), any).default({}) }),
] as const;
type Simple = z.output<(typeof KINDS)[number]>;
export type Group = z.output<z.ZodObject<typeof common>> & { kind: 'group'; scale?: N | [N, N, N]; mirror?: true; parts: Part[] };
export type Part = Simple | Group;
const group = z.strictObject({ ...common, kind: z.literal('group'), scale: z.union([p3, num]).optional(), mirror: z.literal(true).optional(), get parts(): z.ZodType<Part[]> { return many(part); } });
const part = z.discriminatedUnion('kind', [...KINDS, group]) as unknown as z.ZodType<Part>;

const look = z.strictObject({
  /** A name from the palette, or a colour of its own with its shade. */
  tone: word.optional(), color: word.optional(), shade: word.optional(),
  /** Parts of one region join without a line. Default: the name of the look. */
  region: z.string().optional(),
  /** Copies of a repeated part are regions of their own, one for each value of this. Such a look may use the names of that repeat. */
  apart: any.optional(),
  outline: line.optional(), edge: line.optional(), fold: line.optional(), inside: num.optional(), shadowAt: num.optional(), casts: z.boolean().optional(), opacity: num.optional(), layer: z.int().min(1).max(9).optional(),
}).check((c) => { if ((c.value.tone === undefined) === (c.value.color === undefined)) c.issues.push({ code: 'custom', input: c.value, path: [], message: 'needs either a tone or a color' }); });

const option = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('choice'), of: z.array(z.string()).min(1).max(40), default: z.string(), about: z.string().optional(), moving: z.literal(true).optional() }),
  /** A formula as default is worked out for as long as nobody sets the option. */
  z.strictObject({ type: z.literal('number'), default: num, min: z.number().optional(), max: z.number().optional(), whole: z.literal(true).optional(), about: z.string().optional(), moving: z.literal(true).optional() }),
  z.strictObject({ type: z.literal('yes/no'), default: z.boolean(), about: z.string().optional(), moving: z.literal(true).optional() }),
  /** A row of numbers, such as a place. */
  z.strictObject({ type: z.literal('numbers'), count: z.int().min(2).max(4), default: z.array(z.number()).optional(), about: z.string().optional(), moving: z.literal(true).optional() }),
]);
const way = z.enum(WAYS), spot = {
  /** A named group it goes along with. Of several copies, say which: "pan 2". */
  in: z.string().optional(), if: yes.optional(), at: p3,
};
const text = z.string().min(1).max(400);
/** One thing, or a list of which the first that applies counts. */
const first = <T extends z.ZodType>(of: T) => z.union([of, z.array(of).min(1).max(8)]);
/** Places and sizes may depend on moving options too, but count as they are at the start, unless a place is `in` a group that moves. */
const card = z.strictObject({
  what: text, when: text, words: z.array(text).min(1),
  /** Width, height and depth in metres, as it is without any option set. */
  size: z.tuple([z.number().positive(), z.number().positive(), z.number().positive()]),
  /** What one sees from the front, which is always the side towards +z. */
  front: text, stands: z.array(z.enum(['floor', 'table', 'hand', 'both hands', 'wall', 'air'])).min(1),
  /** Flat tops for other things: how high, how wide and how deep. */
  tops: z.array(z.strictObject({ height: num, size: p2, if: yes.optional() })).default([]),
  /** The middle of the fist, where its thumb side points and where its fingers close. */
  grip: first(z.strictObject({ ...spot, thumb: way, fingers: way })).optional(),
  /** Places to touch, on the surface. `area`: half the width and height of a place where anywhere will do. */
  contacts: z.record(name, first(z.strictObject({ ...spot, faces: way, area: p2.optional() }))).default({}),
});
export const recipeSchema = z.strictObject({
  card, options: z.record(name, option).default({}), values: z.record(name, any).default({}),
  /** Line widths for every look that gives none itself. */
  lines: z.strictObject({ outline: line.optional(), edge: line.optional(), fold: line.optional() }).default({}),
  looks: z.record(name, look).default({}), parts: many(part).min(1),
});
export type Recipe = z.output<typeof recipeSchema>;

/** A file that cannot be used, with all that is wrong with it. */
export class RecipeError extends Error {
  readonly mistakes: Finding[];
  constructor(id: string, mistakes: Finding[]) {
    super(`The recipe "${id}" is not valid:\n  ${mistakes.map((m) => `${m.what}: ${m.problem}; try: ${m.try}`).join('\n  ')}`);
    this.mistakes = mistakes;
  }
}

/** Checks a recipe and fills in what was left out. Throws one error that lists every mistake. */
export function readRecipe(id: string, input: unknown): Recipe {
  const wrong = isObject(input) ? against(recipeSchema, input) : [say('recipe', 'the file must hold one object', 'start with {"card": {...}, "parts": [...]}')];
  if (wrong.length) throw new RecipeError(id, wrong);
  const recipe = recipeSchema.parse(input), faults = faultsIn(recipe);
  if (faults.length) throw new RecipeError(id, faults);
  return recipe;
}

/** What the form alone cannot tell: names that stand for nothing, and moving options where nothing can move. */
function faultsIn({ card, options, values, looks, parts }: Recipe): Finding[] {
  const out: Finding[] = [], moving = new Set(Object.keys(options).filter((n) => options[n]!.moving)), groups: string[] = [], known = new Set(Object.keys(options));
  const wrong = (path: Path, problem: string, fix: string): void => { out.push(say(pathOf(path), problem, fix)); };
  const missing = (path: Path, kind: string, name: string, names: readonly string[], text = name): void => {
    const [near] = nearest(name, names, 1);
    wrong(path, `there is no ${kind} "${name}"; there are: ${names.join(', ') || 'none'}`, near ? set(path, text.replace(new RegExp(`\\b${name}\\b`, 'g'), near)) : `use one of these, or add "${name}"`);
  };
  /** Names in formulas. `moves`: a moving option may stand here. */
  const check = (from: unknown, path: Path, names: ReadonlySet<string>, moves = false, words: readonly string[] = []): void => {
    for (const [f, rest] of formulas(from)) {
      if (words.includes(f.text)) continue;
      const here = [...path, ...rest], choices = f.names.flatMap(({ name: n }) => { const o = options[n]; return o?.type === 'choice' ? o.of : []; }), plain = f.wants === 'word' || f.wants === 'anything' || f.wants === 'line';
      for (const { name: n, compared } of f.names) {
        if (names.has(n)) { if (!moves && moving.has(n)) wrong(here, `"${f.text}" uses "${n}", which can change while the scene moves; only at, turn, scale and if may`, `move the part with one of those, or remove "moving" from the option ${n}`); }
        else if (compared ? choices.length && !choices.includes(n) : !plain || (words.length && !words.includes(n))) missing(here, compared ? 'choice' : words.length ? 'such name' : 'option or value', n, compared ? choices : words.length ? words : [...names], f.text);
      }
    }
  };
  const TONES = Object.keys(TONE), LOOKS = Object.keys(looks);

  for (const [n, o] of Object.entries(options)) {
    const at: Path = ['options', n, 'default'];
    if (o.type === 'choice' && !o.of.includes(o.default)) missing(at, 'choice', o.default, o.of);
    if (o.type === 'number' && typeof o.default === 'number' && (o.default < (o.min ?? -Infinity) || o.default > (o.max ?? Infinity))) wrong(at, `${o.default} is outside ${o.min} to ${o.max}`, set(at, Math.max(o.min ?? -Infinity, Math.min(o.max ?? Infinity, o.default))));
    if (o.type === 'number') check(o.default, at, new Set(Object.keys(options).filter((other) => other !== n)), true);
    if (o.type === 'numbers' && o.default && o.default.length !== o.count) wrong(at, `has ${o.default.length} numbers, not ${o.count}`, set(at, Array.from({ length: o.count }, (_, i) => o.default![i] ?? 0)));
  }
  for (const [n, v] of Object.entries(values)) {
    if (known.has(n)) wrong(['values', n], 'an option has the same name', `rename values.${n}`);
    check(v, ['values', n], known, true);
    if ([...formulas(v)].some(([f]) => f.names.some((m) => moving.has(m.name)))) moving.add(n);
    known.add(n);
  }
  const copied = new Set(known);
  (function each(list: readonly Part[]): void { for (const p of list) { for (const n of namesIn(p.repeat)) copied.add(n); if (p.kind === 'group') each(p.parts); } })(parts);
  for (const [n, { tone, color, shade, region: _region, ...rest }] of Object.entries(looks)) { const names = rest.apart === undefined ? known : copied; check(tone, ['looks', n, 'tone'], names, false, TONES); check({ color, shade }, ['looks', n], names, false, TONES); check(rest, ['looks', n], names); }

  const checkRepeat = (repeat: Repeat | undefined, path: Path, outer: ReadonlySet<string>): void => {
    if (!repeat || Array.isArray(repeat)) return check(repeat, path, outer);
    const names = new Set(outer);
    for (const [n, v] of Object.entries(repeat)) { check(v, [...path, n], names); names.add(n); }
  };
  const visit = (list: readonly Part[], path: Path, outer: ReadonlySet<string>, solids: string[], deep: number): void => list.forEach((p, i) => {
    const at = [...path, i], names = new Set([...outer, ...namesIn(p.repeat)]);
    if (deep > LIMITS.deep) { wrong(at, `groups lie ${deep} deep in each other`, `use at most ${LIMITS.deep}`); return; }
    checkRepeat(p.repeat, [...at, 'repeat'], outer);
    check({ if: p.if, at: p.at, turn: p.turn }, at, names, true);
    if (p.kind === 'group') {
      check(p.scale, [...at, 'scale'], names, true);
      if (p.name) groups.push(p.name);
      visit(p.parts, [...at, 'parts'], names, isPlaced(p) ? [] : [...solids], deep + 1);
      return;
    }
    if (p.kind === 'behaviour') {
      const known = Object.keys(BEHAVIOURS), does = BEHAVIOURS[p.do];
      if (!does) return missing([...at, 'do'], 'behaviour', p.do, known);
      const takes = Object.keys(does.settings.shape);
      for (const key of Object.keys(p.with)) if (!takes.includes(key)) missing([...at, 'with', key], `setting of ${p.do}`, key, takes);
      for (const key of does.looks ?? []) check(p.with[key], [...at, 'with', key], names, true, LOOKS);
      check(p.with, [...at, 'with'], names, true);
      groups.push(...does.parts ?? [], ...(p.name ? [p.name] : []));
      if (p.name) solids.push(p.name);
      return;
    }
    if (p.kind === 'print') { p.shapes.forEach(({ repeat, ...s }, k) => { checkRepeat(repeat, [...at, 'shapes', k, 'repeat'], names); checkPoints(s, [...at, 'shapes', k], new Set([...names, ...namesIn(repeat)])); }); return; }
    if (p.kind !== 'shadow') {
      const { look: own, ...rest } = p;
      check(own, [...at, 'look'], names, false, LOOKS);
      if ('tint' in rest) check(rest.tint, [...at, 'tint'], names, false, TONES);
      if ('on' in rest && rest.on !== undefined && !solids.includes(rest.on)) missing([...at, 'on'], 'earlier part in this group called', rest.on, solids);
      if (p.name) solids.push(p.name);
    }
    const { name: _n, note: _o, if: _i, repeat: _r, at: _a, turn: _t, ...rest } = p;
    for (const [key, v] of Object.entries(rest)) if (key !== 'look' && key !== 'tint') checkPoints(v, [...at, key], new Set([...names, ...((key === 'radius' && p.kind === 'tube') || (key === 'width' && p.kind === 'band') ? ['t'] : key === 'out' ? ['x', 'y', 'i', 't'] : [])]));
  });
  /** Inside a run of points, `point` knows more names than the rest. */
  const checkPoints = (v: unknown, path: Path, names: ReadonlySet<string>): void => {
    if (Array.isArray(v)) v.forEach((w, i) => checkPoints(w, [...path, i], names));
    else if (v && typeof v === 'object' && !(v instanceof Formula)) for (const [k, w] of Object.entries(v)) if (k === 'repeat') checkRepeat(w as Repeat, [...path, k], names); else checkPoints(w, [...path, k], k === 'point' || k === 'if' ? new Set([...names, ...namesIn((v as { repeat?: Repeat }).repeat), 'x', 'y', 'i', 't']) : names);
    else check(v, path, names);
  };
  visit(parts, ['parts'], known, [], 1);

  for (const [n, spots] of [...Object.entries(card.contacts).map(([n, c]) => [`contacts.${n}`, c] as const), ...(card.grip ? [['grip', card.grip] as const] : [])]) for (const c of [spots].flat()) {
    check(c, ['card', n], known, true);
    if (c.in !== undefined && !groups.includes(c.in.replace(/ \d+$/, ''))) missing(['card', n, 'in'], 'group called', c.in, groups);
  }
  check(card.tops, ['card', 'tops'], known, true);
  return out;
}
/** A group that is moved, turned, scaled or mirrored. What is in it cannot lie `on` a part around it. */
export const isPlaced = ({ at, turn, scale, mirror }: Group): boolean => [at, turn, scale, mirror].some((v) => v !== undefined);
export const namesIn = (repeat: Repeat | undefined): string[] => (!repeat ? [] : Array.isArray(repeat) ? [...new Set(repeat.flatMap((row) => Object.keys(row)))] : Object.keys(repeat));
