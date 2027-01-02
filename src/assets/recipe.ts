import { z } from 'zod';
import { nearest, pathOf, set, type Finding } from '../check/finding.ts';
import { MOST, against, andMore, isObject, say, type Path } from '../check/mistakes.ts';
import { gazeField, sceneSchema } from '../engine/scene.ts';
import { BEHAVIOURS } from './behaviours/index.ts';
import { Formula, REACH, WORDS, Wrong, exampleFor, formulas, read } from './formula.ts';
import { TONE, mix } from './looks.ts';
import { meshOf, meshes } from './mesh.ts';

// The form of a recipe, the JSON file that describes one asset. docs/ASSETS.md explains it to those who write one.
// `schema.ts` makes the contract, asset.schema.json, out of this, and says what each word means.

/**
 * So that no file can hang the page or fill its memory. `letters`: of the whole file; `nested`: lists and objects in each other;
 * `variants`: `asset check` builds each value of an option; `ground`: triangles of the parts that others lie `on`, once for each side; `patience`: milliseconds for one prop, or for all measuring of one.
 */
export const LIMITS = { copies: 64, list: 200, deep: 8, reach: REACH, pieces: 1500, triangles: 230_000, ground: 100_000, tries: 20_000, points: 2000, ink: 150, letters: 100_000, text: 400, word: 40, nested: 40, options: 30, variants: 40, patience: 3500 } as const;

const place = <T>(wants: Formula['wants']) => z.unknown().transform((v, c): T | Formula<T> => {
  try { return read<T>(wants, v); } catch (e) { c.addIssue({ code: 'custom', message: (e as Error).message, params: { right: e instanceof Wrong ? e.right : undefined } }); return z.NEVER; }
}).meta({ example: exampleFor(wants), wants });
const num = place<number>('number'), far = place<number>('length'), size = place<number>('size'), times = place<number>('times'), part01 = place<number>('share');
const word = place<string>('word'), yes = place<boolean>('yes/no'), line = place<number | 'none' | 'fine' | 'medium' | 'heavy'>('line'), any = place<unknown>('anything');
const p2 = z.tuple([num, num]), p3 = z.tuple([num, num, num]), far2 = z.tuple([far, far]), far3 = z.tuple([far, far, far]), size2 = z.tuple([size, size]), times3 = z.tuple([times, times, times]), share = z.int().min(3).max(256);
/** Words that every object of the language knows cannot be names. */
const ownWord = (n: string): boolean => n in Object.prototype || n === 'prototype';
const name = z.string().regex(/^[A-Za-z]\w{0,30}$/, 'must be one word of letters and digits').refine((n) => !WORDS.includes(n), 'is a word that formulas use themselves').refine((n) => !ownWord(n), 'is a word that the program uses itself');
const many = <T extends z.ZodType>(of: T) => z.array(of).max(LIMITS.list);
const named = <T extends z.ZodType>(of: T, most: number = LIMITS.list) => z.record(name, of).superRefine((v, c) => { const n = Object.keys(v).length; if (n > most) c.addIssue({ code: 'custom', message: `has ${n} names, but takes at most ${most}` }); });
const WAYS = ['front', 'back', 'left', 'right', 'up', 'down'] as const;
export type Way = (typeof WAYS)[number];

/**
 * One copy for each value: `{ "i": 5 }` counts 0 to 4, `{ "side": [-1, 1] }` takes each in turn, two names give every pair.
 * Later names may use earlier ones, and a single value, `{ "i": 5, "far": ["i * 0.1"] }`, is a handy name for it. Or a list of rows: `[{ "x": 1, "y": 2 }, ...]`.
 */
const repeat = z.union([named(z.union([z.array(any).min(1).max(LIMITS.copies), num])).meta({ example: { i: 5 } }), z.array(named(any)).min(1).max(LIMITS.copies)]).meta({ id: 'repeat' });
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
const points = many(z.union([z.array(num).min(2).max(6).meta({ example: [0.1, 0.1] }), run])).min(1).meta({ id: 'points', example: [[0, 0], [0.1, 0], [0.1, 0.1]] }), path = points.meta({ example: [[0, 0, 0], [0, 0.1, 0]] });

const SHAPES = ['rect', 'circle', 'ellipse', 'polygon', 'smooth', 'brush', 'sickle'] as const;
/** A flat shape: x to the right, y up. */
const shape: z.ZodType<ShapeOf> = z.strictObject({
  rect: size2.optional(), circle: size.optional(), ellipse: size2.optional(), polygon: points.optional(), smooth: many(far2).min(3).optional(),
  /** A mark along these points, `width` at its fullest, that runs out to a point at both ends. */
  brush: many(far2).min(2).optional(),
  /** The same along a circle of this radius, `from` and `to` in degrees. */
  sickle: size.optional(),
  round: size.optional(), from: num.optional(), to: num.optional(), width: size.optional(), peak: part01.optional(), middle: far2.optional(),
  /** For a hole: how many pieces each of its curves has. */
  sides: z.int().min(1).max(64).optional(),
  get holes() { return z.array(shape).max(16).optional(); },
}).check(oneOf<ShapeOf>(SHAPES)).meta({ id: 'shape' }) as never;
type N = number | Formula<number>;
export interface ShapeOf { rect?: [N, N]; circle?: N; ellipse?: [N, N]; polygon?: Points; smooth?: [N, N][]; brush?: [N, N][]; sickle?: N; round?: N; from?: N; to?: N; width?: N; peak?: N; middle?: [N, N]; sides?: number; holes?: ShapeOf[] }
export type Points = z.output<typeof points>;
export type Repeat = z.output<typeof repeat>;

const common = {
  /** For `in`, `on` and behaviours. */
  name: name.optional(), note: z.string().optional(), if: yes.optional(), repeat: repeat.optional(),
  /** Metres from the middle of the group it is in, and degrees around x, y, z. */
  at: far3.optional(), turn: p3.optional(),
};
const surfaced = { ...common, look: word };
/** `stretch`: how much longer it is along x, y and z, before it is turned. */
const solid = { ...surfaced, stretch: times3.optional() };
/** Lies on the part with this name, in the same group, or around a group that has no place of its own: its points are then flat, as seen from the side it is `facing` (0 = front, 90 = its right in the picture). `wrap`: bent round a thing of this radius. */
const laid = { on: name.optional(), facing: num.optional(), wrap: size.optional() };
/** Another colour on the look: lighter by a share, in its shadow colour, or any other. Higher layers cover lower ones. */
const toned = { lit: part01.optional(), dim: z.literal(true).optional(), tint: word.optional(), layer: z.int().min(1).max(9).optional() };
const flat = { ...common, color: word, layer: z.int().min(0).max(9).optional() };
const printed = z.union([
  z.strictObject({ ...flat, box: z.tuple([far, far, size, size]), round: size.optional(), tilt: num.optional() }), z.strictObject({ ...flat, disc: z.tuple([far, far, size]) }), z.strictObject({ ...flat, poly: points }), z.strictObject({ ...flat, line: points, width: size }),
]);
const KINDS = [
  z.strictObject({ ...solid, kind: z.literal('lathe'), profile: points, sides: share.optional() }),
  /** A ready shape from assets/meshes, with a look for each of its colours. `smooth`: faces that meet at less than so many degrees are one round surface. */
  z.strictObject({ ...common, kind: z.literal('mesh'), mesh: z.string().max(LIMITS.word), smooth: z.number().min(0).max(180).optional() }),
  z.strictObject({ ...surfaced, kind: z.literal('box'), size: z.tuple([size, size, size]), round: size.optional(), lines: z.boolean().optional(), bend: num.optional() }),
  z.strictObject({ ...solid, kind: z.literal('plate'), shape, thick: size, bevel: size.optional(), bend: num.optional() }),
  z.strictObject({ ...solid, kind: z.literal('tube'), path, radius: size, closed: z.boolean().optional(), straight: z.boolean().optional(), steps: share.optional(), sides: share.optional() }),
  z.strictObject({ ...solid, ...laid, kind: z.literal('ball'), radius: size, sides: z.tuple([share, share]).optional() }),
  z.strictObject({ ...solid, kind: z.literal('disc'), radius: size, thick: size.optional(), sides: share.optional() }),
  z.strictObject({ ...solid, kind: z.literal('ring'), radius: size, thick: size, sides: z.tuple([share, share]).optional() }),
  z.strictObject({ ...surfaced, ...laid, kind: z.literal('pen'), points, width: line.optional(), out: p3.optional(), taper: z.tuple([part01, part01]).optional(), color: word.optional(), closed: z.boolean().optional(), straight: z.boolean().optional(), plain: z.boolean().optional(), dash: size2.optional(), layer: z.int().min(1).max(9).optional() }),
  z.strictObject({ ...surfaced, ...laid, ...toned, kind: z.literal('patch'), shape, sides: share.optional() }),
  z.strictObject({ ...surfaced, ...toned, kind: z.literal('band'), path, out: p3, width: size }),
  z.strictObject({ ...common, kind: z.literal('print'), region: z.string(), shapes: many(printed) }),
  z.strictObject({ ...common, kind: z.literal('shadow'), shape, strength: part01.optional() }),
  z.strictObject({ ...common, kind: z.literal('behaviour'), do: z.string(), with: z.record(z.string(), any).default({}) }),
] as const;
type Simple = z.output<(typeof KINDS)[number]>;
export type Group = z.output<z.ZodObject<typeof common>> & { kind: 'group'; scale?: N | [N, N, N]; mirror?: true; sign?: true; parts: Part[] };
export type Part = Simple | Group;
/** `sign`: no things, but marks for sound, light or speed, which may hang in the air. */
const group = z.strictObject({ ...common, kind: z.literal('group'), scale: z.union([times3, times]).optional(), mirror: z.literal(true).optional(), sign: z.literal(true).optional(), get parts(): z.ZodType<Part[]> { return many(part); } });
const part = z.discriminatedUnion('kind', [...KINDS, group]).meta({ id: 'part' }) as unknown as z.ZodType<Part>;

const look = z.strictObject({
  /** A name from the palette, or a colour of its own with its shade. */
  tone: word.optional(), color: word.optional(), shade: word.optional(),
  /** Parts of one region join without a line. Default: the name of the look. */
  region: z.string().optional(),
  /** Copies of a repeated part are regions of their own, one for each value of this. Such a look may use the names of that repeat. */
  apart: any.optional(),
  outline: line.optional(), edge: line.optional(), fold: line.optional(), inside: part01.optional(), shadowAt: num.optional(), casts: z.boolean().optional(), opacity: part01.optional(), layer: z.int().min(1).max(9).optional(),
}).check((c) => { if ((c.value.tone === undefined) === (c.value.color === undefined)) c.issues.push({ code: 'custom', input: c.value, path: [], message: 'needs either a tone or a color' }); }).meta({ id: 'look' });

/** What a plan may call a value: `{"shut": 0, "open": 1}`. Levels and yes/no say less. */
const called = <T extends z.ZodType>(of: T) => z.record(z.string().min(1).max(LIMITS.word), of).optional();
const option = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('choice'), of: z.array(z.string().max(LIMITS.word)).min(1).max(40), default: z.string().max(LIMITS.word), about: z.string().optional(), moving: z.literal(true).optional() }),
  /** A formula as default is worked out for as long as nobody sets the option. */
  z.strictObject({ type: z.literal('number'), default: num, min: z.number().optional(), max: z.number().optional(), whole: z.literal(true).optional(), words: called(z.number()), about: z.string().optional(), moving: z.literal(true).optional() }),
  z.strictObject({ type: z.literal('yes/no'), default: z.boolean(), words: called(z.boolean()), about: z.string().optional(), moving: z.literal(true).optional() }),
  /** A row of numbers, such as a place. */
  z.strictObject({ type: z.literal('numbers'), count: z.int().min(2).max(4), default: z.array(z.number()).optional(), about: z.string().optional(), moving: z.literal(true).optional() }),
]).meta({ id: 'option' });
const way = z.enum(WAYS), spot = {
  /** A named group it goes along with. Of several copies, say which: "pan 2". */
  in: z.string().optional(), if: yes.optional(), at: far3,
};
const text = z.string().min(1).max(400);
const { pose, hands, reach, headTurn, props, camera } = sceneSchema.shape, poses = pose.unwrap(), { angle, framing, pitch, zoom, shift } = camera.unwrap().shape, angles = angle.unwrap();
/** Another prop, as a scene names it. */
const thing = props.unwrap().element.extend({ options: z.record(z.string(), z.unknown()).optional() }), { hand, position, rotation, scale, on, meet, options: set_ } = thing.shape;
/** One way to use it: a scene without mood and place, in the words of a scene file. Only what differs from a scene that says nothing. `ways.ts` makes the scene. */
const use = z.strictObject({
  /** In plain words: "carried by its handle". */
  name: z.string().min(1).max(LIMITS.word),
  /** Of several poses or angles each will do, and the first is the best. */
  pose: z.union([...poses.options, z.array(poses).min(1).max(6)]).optional(),
  hands: hands.unwrap().optional(), reach: reach.unwrap().optional(), headTurn, gaze: gazeField.optional(),
  hand, position, rotation, scale, on, meet, options: set_,
  /** What else the scene needs, such as the desk it stands on. */
  with: z.array(thing).max(6).optional(),
  camera: z.strictObject({ angle: z.union([...angles.options, z.array(angles).min(1).max(6)]).optional(), framing: framing.unwrap().optional(), pitch: pitch.unwrap().optional(), zoom: zoom.unwrap().optional(), shift: shift.unwrap().optional() }).optional(),
});
/** One thing, or a list of which the first that applies counts. */
const first = <T extends z.ZodType>(of: T) => z.union([of, z.array(of).min(1).max(8)]);
export const STANDS = ['floor', 'table', 'hand', 'both hands', 'wall', 'air'] as const;
/** Places and sizes may depend on moving options too, but count as they are at the start, unless a place is `in` a group that moves. */
const card = z.strictObject({
  what: text, when: text, words: z.array(text).min(1),
  /** Width, height and depth in metres, as it is without any option set. */
  size: z.tuple([z.number().positive(), z.number().positive(), z.number().positive()]).meta({ example: [0.2, 0.1, 0.2] }),
  /** What one sees from the front, which is always the side towards +z. */
  front: text, stands: z.array(z.enum(STANDS)).min(1),
  /** Who made the shape, if it is not ours: a recipe with a mesh needs it. */
  source: z.strictObject({ name: text, licence: text, address: z.url({ protocol: /^https?$/ }).max(LIMITS.text).meta({ example: 'https://kenney.nl/assets/food-kit' }) }).optional(),
  /** Options that it needs in one of these places, where its defaults will not do: `{"wall": {"place": "wall"}}`. */
  as: z.partialRecord(z.enum(STANDS), z.record(z.string(), z.unknown())).default({}),
  /** Flat tops for other things: how high, how wide and how deep. */
  tops: many(z.strictObject({ height: far, size: size2, if: yes.optional() })).default([]),
  /** The middle of the fist, where its thumb side points and where its fingers close. */
  grip: first(z.strictObject({ ...spot, thumb: way, fingers: way })).optional(),
  /** Places to touch, on the surface. `area`: half the width and height of a place where anywhere will do. */
  contacts: named(first(z.strictObject({ ...spot, faces: way, area: size2.optional() }))).default({}),
  /** The one of them that matters most: he points at it. Default: the middle of the thing. */
  heart: z.string().optional(),
  /** How he uses it. The first is the usual one. */
  ways: z.array(use).max(8).default([]),
}).meta({ example: { what: 'A wooden box.', when: 'something to keep things in', words: ['box', 'chest'], size: [0.2, 0.1, 0.2], front: 'the side with the lock', stands: ['floor', 'table'] } });
export const recipeSchema = z.strictObject({
  card, options: named(option, LIMITS.options).default({}), values: named(any).default({}),
  /** Line widths for every look that gives none itself. */
  lines: z.strictObject({ outline: line.optional(), edge: line.optional(), fold: line.optional() }).default({}),
  looks: named(look).default({}), parts: many(part).min(1).meta({ example: [{ kind: 'box', look: 'wood', size: [0.2, 0.1, 0.2], at: [0, 0.05, 0] }] }),
  /** Where the contract is, for editors. The program does not read it. */
  $schema: z.string().optional(),
});
export type Recipe = z.output<typeof recipeSchema>;
export type Card = Recipe['card'];
export type Use = z.output<typeof use>;

/** A file that cannot be used, with all that is wrong with it. */
export class RecipeError extends Error {
  readonly mistakes: Finding[];
  constructor(id: string, mistakes: Finding[]) {
    super(`The recipe "${id}" is not valid:\n  ${mistakes.map((m) => `${m.what}: ${m.problem}; try: ${m.try}`).join('\n  ')}`);
    this.mistakes = mistakes;
  }
}

/** What is too much to even look at. A plain walk, so that nothing in the file can overflow it. */
function tooMuch(input: object): Finding[] {
  const open: [v: unknown, path: Path][] = [[input, []]];
  let letters = 0;
  for (let next = open.pop(); next; next = open.pop()) {
    const [v, path] = next, entries = v && typeof v === 'object' ? Object.entries(v) : [], long = typeof v === 'string' ? v.length : 1;
    letters += long + (Array.isArray(v) ? 0 : entries.reduce((n, [k]) => n + k.length, 0));
    if (letters > LIMITS.letters) return [say('recipe', `the file has ${letters} letters, more than ${LIMITS.letters}`, 'use repeat and values, or make two assets')];
    if (long > LIMITS.text) return [say(pathOf(path), `has ${long} letters, more than ${LIMITS.text}`, `use a shorter text for ${pathOf(path)}`)];
    if (path.length > LIMITS.nested) return [say(pathOf(path.slice(0, 2)), 'holds things that lie too deep in each other', `use at most ${LIMITS.deep} groups in groups, and no holes in holes`)];
    for (const [k, w] of entries) {
      if (k === '__proto__') return [say(pathOf([...path, k]), `the name "${k}" is a word that the program uses itself`, 'choose another name')];
      if (k.length > LIMITS.text) return [say(pathOf(path) || 'recipe', `holds a name with ${k.length} letters`, 'choose another name')];
      open.push([w, [...path, Array.isArray(v) ? Number(k) : k]]);
    }
  }
  return [];
}

/** Checks a recipe and fills in what was left out. Throws one error that lists every mistake. */
export function readRecipe(id: string, input: unknown): Recipe {
  const refuse = (mistakes: Finding[]): void => { if (mistakes.length) throw new RecipeError(id, mistakes); };
  refuse(isObject(input) ? tooMuch(input) : [say('recipe', 'the file must hold one object', 'start with {"card": {...}, "parts": [...]}')]);
  refuse(against(recipeSchema, input));
  const recipe = recipeSchema.parse(input);
  refuse(faultsIn(recipe));
  return recipe;
}

/** What the form alone cannot tell: names that stand for nothing, and moving options where nothing can move. */
function faultsIn({ card, options, values, looks, parts }: Recipe): Finding[] {
  const out: Finding[] = [], moving = new Set(Object.keys(options).filter((n) => options[n]!.moving)), groups: string[] = [], known = new Set(Object.keys(options));
  /** Named parts that are no group, and what they are. */
  const single = new Map<string, { kind: string; path: Path }>();
  let more = 0;
  const wrong = (path: Path, problem: string, fix: string): void => { if (out.length < MOST) out.push(say(pathOf(path), problem, fix)); else more++; };
  const missing = (path: Path, kind: string, name: string, names: readonly string[], otherwise: string, text = name): void => {
    if (out.length >= MOST) { more++; return; }
    const [near] = nearest(name, names, 1), some = names.slice(0, 20);
    wrong(path, `there is no ${kind} "${name}"; there are: ${some.join(', ') || 'none'}${names.length > some.length ? ` and ${names.length - some.length} more` : ''}`, near === undefined ? otherwise : set(path, text === name ? near : text.replace(new RegExp(`\\b${name}\\b`, 'g'), () => near)));
  };
  /** Names in formulas. `moves`: a moving option may stand here. `words`: only these plain words may, each one a `kind`. */
  const check = (from: unknown, path: Path, names: ReadonlySet<string>, moves = false, words: readonly string[] = [], kind = 'option or value'): void => {
    for (const [f, rest] of formulas(from)) {
      if (words.includes(f.text)) continue;
      const here = [...path, ...rest], choices = f.names.flatMap(({ name: n }) => { const o = Object.hasOwn(options, n) ? options[n] : undefined; return o?.type === 'choice' ? o.of : []; }), plain = f.wants === 'word' || f.wants === 'anything' || f.wants === 'line';
      for (const { name: n, compared } of f.names) {
        if (names.has(n)) { if (!moves && moving.has(n)) wrong(here, `"${f.text}" uses "${n}", which can change while the scene moves; only at, turn, scale and if may`, `move the part with one of those, or remove "moving" from the option ${n}`); }
        else if (compared) { if (choices.length && !choices.includes(n)) missing(here, 'choice', n, choices, `use one of these, or add "${n}" to the choices`, f.text); }
        else if (!plain) missing(here, kind, n, [...names], `write a number, or add "${n}" to values`, f.text);
        else if (words.length && !words.includes(n)) missing(here, kind, n, [...names, ...words], kind === 'look' ? `${words.length && !Object.hasOwn(TONE, n) ? 'use one of these, or ' : ''}add "${n}": {"tone": "${Object.hasOwn(TONE, n) ? n : 'oak'}"} to looks` : 'use one of these', f.text);
      }
    }
  };
  /** Each may use only what is worked out before it. */
  const inOrder = (all: Record<string, unknown>, at: (n: string) => Path): void => {
    const uses = new Map(Object.entries(all).map(([n, v]) => [n, [...formulas(v)].flatMap(([f]) => f.names.filter((m) => !m.compared && Object.hasOwn(all, m.name)).map((m) => m.name))])), before = new Set<string>();
    const needs = (from: string, to: string, seen = new Set<string>()): boolean => from === to || (!seen.has(from) && !!seen.add(from) && uses.get(from)!.some((n) => needs(n, to, seen)));
    for (const [n, used] of uses) {
      for (const m of new Set(used)) if (!before.has(m)) wrong(at(n), m === n ? 'needs itself' : needs(m, n) ? `it and ${pathOf(at(m))} need each other` : `uses "${m}", which stands after it`, m === n || needs(m, n) ? `give ${pathOf(at(n))} a value that does not need "${m}"` : `write ${pathOf(at(m))} before ${pathOf(at(n))}`);
      before.add(n);
    }
  };
  /** A colour of its own: `#3fa45b`, a formula such as `light(steel)`, or the name of an option that holds one. */
  const checkColour = (colour: string | Formula<string> | undefined, path: Path, names: ReadonlySet<string>): void => {
    const text = colour instanceof Formula ? colour.text : '';
    if (/^\w+$/.test(text) && !names.has(text)) wrong(path, `"${text}" is not a colour`, Object.hasOwn(TONE, text) ? set(path, `light(${text})`) : 'write a colour with six digits, such as "#3fa45b"');
    else check(colour, path, names, false, TONES, 'tone');
  };
  const TONES = Object.keys(TONE), LOOKS = Object.keys(looks);

  for (const [n, o] of Object.entries(options)) {
    const at: Path = ['options', n, 'default'];
    if (o.type === 'choice' && !o.of.includes(o.default)) missing(at, 'choice', o.default, o.of, set(at, o.of[0]));
    if (o.type === 'number') {
      const { min = -Infinity, max = Infinity } = o;
      if (min > max) wrong(['options', n], `its min, ${min}, is more than its max, ${max}`, `set its min to ${max} and its max to ${min}`);
      else if (typeof o.default === 'number' && (o.default < min || o.default > max)) wrong(at, `${o.default} is ${o.default < min ? `less than its min, ${min}` : `more than its max, ${max}`}`, set(at, Math.max(min, Math.min(max, o.default))));
      if (o.whole) for (const key of ['min', 'max', 'default'] as const) { const v = o[key]; if (typeof v === 'number' && !Number.isInteger(v)) wrong(['options', n, key], `${v} is not a whole number, but the option is "whole"`, set(['options', n, key], Math.round(v))); }
      for (const [w, v] of Object.entries(o.words ?? {})) if (v < min || v > max) wrong(['options', n, 'words', w], `${v} is ${v < min ? `less than its min, ${min}` : `more than its max, ${max}`}`, set(['options', n, 'words', w], Math.max(min, Math.min(max, v))));
      check(o.default, at, new Set(Object.keys(options)), true);
    }
    if (o.type === 'numbers' && o.default && o.default.length !== o.count) wrong(at, `has ${o.default.length} numbers, not ${o.count}`, set(at, Array.from({ length: o.count }, (_, i) => o.default![i] ?? 0)));
  }
  inOrder(Object.fromEntries(Object.entries(options).flatMap(([n, o]) => (o.default instanceof Formula ? [[n, o.default]] : []))), (n) => ['options', n, 'default']);
  // A plain word in a value is right only if something knows it: else it is a name with a mistake in it.
  const PLAIN = [...TONES, ...LOOKS, 'none', 'fine', 'medium', 'heavy', ...Object.values(options).flatMap((o) => (o.type === 'choice' ? o.of : [])), ...[...formulas([values, looks, parts, card])].flatMap(([f]) => f.names.filter((n) => n.compared).map((n) => n.name)),
    ...Object.values(BEHAVIOURS).flatMap((b) => Object.values(b.settings.shape).flatMap((s) => { const own: unknown = s instanceof z.ZodDefault ? s.unwrap() : s; return own instanceof z.ZodEnum ? own.options.map(String) : []; }))];
  const named = new Set([...known, ...Object.keys(values)]);
  for (const [n, v] of Object.entries(values)) {
    if (Object.hasOwn(options, n)) wrong(['values', n], 'an option has the same name', `rename values.${n}`);
    check(v, ['values', n], named, true, PLAIN);
    if ([...formulas(v)].some(([f]) => f.names.some((m) => moving.has(m.name)))) moving.add(n);
    known.add(n);
  }
  inOrder(values, (n) => ['values', n]);
  const copied = new Set(known);
  (function each(list: readonly Part[]): void { for (const p of list) { for (const n of namesIn(p.repeat)) copied.add(n); if (p.kind === 'group') each(p.parts); } })(parts);
  for (const [n, { tone, color, shade, region: _region, ...rest }] of Object.entries(looks)) {
    const names = rest.apart === undefined ? known : copied, text = tone instanceof Formula ? tone.text : '';
    if (text.includes('#')) wrong(['looks', n, 'tone'], `"${text}" is a colour, and tone takes a name from the palette`, /^#\w{6}$/.test(text) ? `write "color": "${text}", "shade": "${mix(text, '#000000', 0.25)}" instead of "tone"` : 'use "color" and "shade" instead of "tone"');
    else check(tone, ['looks', n, 'tone'], names, false, TONES, 'tone');
    checkColour(color, ['looks', n, 'color'], names);
    checkColour(shade, ['looks', n, 'shade'], names);
    check(rest, ['looks', n], names);
  }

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
      const known = Object.keys(BEHAVIOURS), does = Object.hasOwn(BEHAVIOURS, p.do) ? BEHAVIOURS[p.do] : undefined;
      if (!does) return missing([...at, 'do'], 'behaviour', p.do, known, 'use one of these');
      const takes = Object.keys(does.settings.shape);
      for (const key of Object.keys(p.with)) if (!takes.includes(key)) missing([...at, 'with', key], `setting of ${p.do}`, key, takes, `remove ${pathOf([...at, 'with', key])}`);
      for (const key of does.looks ?? []) check(p.with[key], [...at, 'with', key], names, true, LOOKS, 'look');
      check(p.with, [...at, 'with'], names, true);
      groups.push(...does.parts ?? [], ...(p.name ? [p.name] : []));
      if (p.name) solids.push(p.name);
      return;
    }
    if (p.kind === 'mesh') {
      if (!card.source) wrong(['card', 'source'], 'is missing, and a mesh needs it', 'set card.source to {"name": "Food Kit by Kenney", "licence": "CC0", "address": "https://..."}');
      if (!meshes.has(p.mesh)) return missing([...at, 'mesh'], 'mesh', p.mesh, [...meshes.keys()], 'make one with "asset import"');
      try { for (const n of Object.keys(meshOf(p.mesh).faces)) if (!Object.hasOwn(looks, n)) missing([...at, 'mesh'], 'look', n, LOOKS, `add "${n}": {"tone": "${Object.hasOwn(TONE, n) ? n : 'oak'}"} to looks`); } catch (e) { const [problem, fix] = (e as Error).message.split('; '); wrong([...at, 'mesh'], problem!, fix!); }
      if (p.name) { solids.push(p.name); single.set(p.name, { kind: p.kind, path: at }); }
      return;
    }
    if (p.kind === 'print') { p.shapes.forEach(({ repeat, ...s }, k) => { checkRepeat(repeat, [...at, 'shapes', k, 'repeat'], names); checkPoints(s, [...at, 'shapes', k], new Set([...names, ...namesIn(repeat)])); }); return; }
    if (p.kind !== 'shadow') {
      const { look: own, ...rest } = p;
      check(own, [...at, 'look'], names, false, LOOKS, 'look');
      if ('tint' in rest) checkColour(rest.tint, [...at, 'tint'], names);
      if ('on' in rest && rest.on !== undefined && !solids.includes(rest.on)) {
        if (list.slice(i + 1).some((q) => q.name === rest.on)) wrong([...at, 'on'], `"${rest.on}" stands after it`, `move the part "${rest.on}" before ${pathOf(at)}`);
        else missing([...at, 'on'], 'earlier part in this group called', rest.on, solids, `give the part that it lies on "name": "${rest.on}", and write it before ${pathOf(at)}`);
      }
      if (p.kind === 'patch' && p.on !== undefined && [p.lit, p.dim, p.tint, p.layer].every((v) => v === undefined)) wrong(at, 'a patch that lies on a part needs a colour or a place of its own: lit, dim, tint or layer', `add "lit": 0.4 to ${pathOf(at)}`);
      if (p.name) { solids.push(p.name); single.set(p.name, { kind: p.kind, path: at }); }
    }
    const { name: _n, note: _o, if: _i, repeat: _r, at: _a, turn: _t, ...rest } = p;
    for (const [key, v] of Object.entries(rest)) if (key !== 'look' && key !== 'tint') checkPoints(v, [...at, key], new Set([...names, ...((key === 'radius' && p.kind === 'tube') || (key === 'width' && p.kind === 'band') ? ['t'] : key === 'profile' ? ['around'] : key === 'out' ? ['x', 'y', 'i', 't'] : [])]));
  });
  /** Inside a run of points, `point` knows more names than the rest. */
  const checkPoints = (v: unknown, path: Path, names: ReadonlySet<string>): void => {
    if (Array.isArray(v)) v.forEach((w, i) => checkPoints(w, [...path, i], names));
    else if (v && typeof v === 'object' && !(v instanceof Formula)) for (const [k, w] of Object.entries(v)) if (k === 'repeat') checkRepeat(w as Repeat, [...path, k], names); else checkPoints(w, [...path, k], k === 'point' || k === 'if' ? new Set([...names, ...namesIn((v as { repeat?: Repeat }).repeat), 'x', 'y', 'i', 't']) : names);
    else check(v, path, names);
  };
  visit(parts, ['parts'], known, [], 1);

  for (const [at, spots] of [...Object.entries(card.contacts).map(([n, c]): [Path, typeof c] => [['card', 'contacts', n], c]), ...(card.grip ? [[['card', 'grip'], card.grip] as [Path, typeof card.grip]] : [])]) [spots].flat().forEach((c, i) => {
    const path = Array.isArray(spots) ? [...at, i] : at, inside = c.in?.replace(/ \d+$/, ''), part = inside === undefined ? undefined : single.get(inside);
    check(c, path, known, true);
    if (inside === undefined || groups.includes(inside)) return;
    if (part) wrong([...path, 'in'], `"${inside}" is a ${part.kind}, and only a named group will do`, `put ${pathOf(part.path)} into a group: {"kind": "group", "name": "${inside}", "parts": [...]}`);
    else missing([...path, 'in'], 'group called', c.in!, groups, `remove ${pathOf([...path, 'in'])}, or give a group this name`);
  });
  if (card.heart !== undefined && !Object.hasOwn(card.contacts, card.heart)) missing(['card', 'heart'], 'place to touch', card.heart, Object.keys(card.contacts), 'remove card.heart');
  check(card.tops, ['card', 'tops'], known, true);
  return [...out, ...andMore(more)];
}
/** A group that is moved, turned, scaled or mirrored. What is in it cannot lie `on` a part around it. */
export const isPlaced = ({ at, turn, scale, mirror }: Group): boolean => [at, turn, scale, mirror].some((v) => v !== undefined);
export const namesIn = (repeat: Repeat | undefined): string[] => (!repeat ? [] : Array.isArray(repeat) ? [...new Set(repeat.flatMap((row) => Object.keys(row)))] : Object.keys(repeat));
