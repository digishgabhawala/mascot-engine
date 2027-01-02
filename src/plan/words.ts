import { z } from 'zod';
import type { Recipe, Use } from '../assets/recipe.ts';
import { registry } from '../engine/registry.ts';
import type { SceneInput } from '../engine/scene.ts';

// The words of a plan, and what the engine makes of each. There are no numbers in a plan.

/** Places on a thing with a flat top, as they are seen in the picture. */
export const SPOTS = ['left', 'middle', 'right', 'front', 'back', 'near his hand'] as const;
export const PLACES = ['beside him', 'in front of him', 'behind him', 'on the wall', 'in the air'] as const;
/** How much of an option: a share of its range. */
export const LEVELS = { lowest: 0, low: 0.25, middle: 0.5, high: 0.75, highest: 1 } as const;
export type Spot = (typeof SPOTS)[number];
export type PlaceWord = (typeof PLACES)[number];
export type Chosen = Record<string, string | boolean>;

/** A pose that needs no thing in his hands. */
export interface Free {
  pose: string; says: string;
  /** The best first: by himself, and with things around him. */
  alone: number[]; among: number[];
  pitch: number;
  /** His left arm shows something, so that is where it must be. */
  shows?: true;
  /** He turns his head to what the picture is about. */
  looks?: true;
  /** His whole body says it, so his face must not say the opposite. Without a word in the plan it says the same. */
  feels?: 'glad' | 'low';
  props?: NonNullable<SceneInput['props']>;
}
const SEATED: Free['props'] = [{ id: 'chair', meet: 'seat', options: { seat: 0.31 } }, { id: 'desk', position: [0.05, 0, 0.62], options: { height: 0.61, width: 1.4 } }];
/** The free poses, by the word a plan uses. Angles come from the approved scenes. */
export const POSES: Readonly<Record<string, Free>> = {
  stands: { pose: 'stand', says: 'at ease, one hand in his pocket', alone: [0, 16, -16], among: [0, 14, -14], pitch: 8, looks: true },
  shows: { pose: 'present', says: 'an open hand towards something beside him', alone: [-20, 0], among: [-6, 8, 16], pitch: 8, shows: true, looks: true },
  points: { pose: 'point', says: 'a finger at something beside him', alone: [-35, -20], among: [-20, -10, -30], pitch: 8, shows: true, looks: true },
  'points up': { pose: 'pointUp', says: 'a finger at something high up', alone: [0, 14], among: [5, 14, -8], pitch: 8, shows: true, looks: true },
  thinks: { pose: 'think', says: 'a finger at his chin', alone: [42, 20], among: [0, -10, 10], pitch: 8, looks: true },
  waves: { pose: 'wave', says: 'hello or goodbye, one hand open beside his head', alone: [0, 12], among: [0, 12, -12], pitch: 6 },
  cheers: { pose: 'cheer', says: 'a fist straight up, the other arm flung wide, one foot off the ground', alone: [0, 14], among: [0, 14, -14], pitch: 6, looks: true, feels: 'glad' },
  'pumps his fist': { pose: 'fistPump', says: 'got it: a fist beside his head', alone: [0, 14], among: [0, 14, -14], pitch: 8, looks: true, feels: 'glad' },
  'holds his head': { pose: 'headInHands', says: 'seated at a desk, his head in both hands', alone: [38, 20], among: [20, 30, 12], pitch: 10, feels: 'low', props: SEATED },
  crawls: { pose: 'crawl', says: 'on hands and feet, carefully', alone: [45, 30], among: [45, 30, 60], pitch: 10 },
};

/** `names`: the plain words of the recipe, which say more than levels and yes/no do; those count too. */
export interface Choice { words: readonly (string | boolean)[]; names?: readonly string[]; value(word: string | boolean): unknown }
/** Sizes are the program's business. Only the height of what may stand on a table says something: how much there is. */
const SIZES = ['width', 'depth', 'size', 'seat', 'bottom', 'height'];
/** Marks that only make sense while something moves. */
const FLASHES = ['pulse', 'blink'];
const plain = (v: unknown): v is number => typeof v === 'number';

export const recipeOf = (id: string): Recipe => registry.props.get(id)!.recipe!;
/** The assets a plan may use. */
export const ASSETS: readonly string[] = [...registry.props.values()].filter((d) => d.recipe && !d.id.startsWith('dev-')).map((d) => d.id).sort();
/** What a plan may choose about an asset, in words. What the way or the place needs for itself is not offered. */
export function choicesOf(id: string, way?: Use): Record<string, Choice> {
  const { options, card } = recipeOf(id), taken = new Set(Object.values(card.as).flatMap((o) => Object.keys(o)));
  return Object.fromEntries(Object.entries(options).flatMap(([name, o]): [string, Choice][] => {
    if (taken.has(name) || FLASHES.includes(name)) return [];
    if (o.type === 'choice' || o.type === 'yes/no') {
      const called = (o.type === 'yes/no' && o.words) || {}, names = Object.keys(called), words = o.type === 'choice' ? o.of : [...names, true, false];
      return way?.options && name in way.options && !/colou?r|wood|design/.test(name) || (name === 'held' || name === 'handle') ? [] : [[name, { words, ...(names.length ? { names } : {}), value: (w) => called[w as string] ?? w }]];
    }
    if (o.type !== 'number' || !plain(o.min) || !plain(o.max) || (SIZES.includes(name) && !(name === 'height' && card.stands.includes('table')))) return [];
    const { min, max, whole, words: called = {} } = o, names = Object.keys(called);
    return [[name, { words: [...names, ...Object.keys(LEVELS)], ...(names.length ? { names } : {}), value: (w) => { if (Object.hasOwn(called, w as string)) return called[w as string]; const v = min + (max - min) * LEVELS[w as keyof typeof LEVELS]; return whole ? Math.round(v) : Math.round(v * 100) / 100; } }]];
  }));
}
/** The options of a scene for what a plan chose. */
export const optionsFor = (id: string, chosen: Chosen = {}, way?: Use): Record<string, unknown> => { const all = choicesOf(id, way); return Object.fromEntries(Object.entries(chosen).map(([name, word]) => [name, all[name]!.value(word)])); };

/** The ways in which he does something with it. Where it only stands is a place, not a way. */
export const waysOf = (id: string): Use[] => recipeOf(id).card.ways.filter((w) => w.pose !== undefined);
/** Taller than this it hides him when it stands before him. */
const LOW = 0.9;
/** The places a thing may have by itself. What belongs on a table gets one. */
export function placesOf(id: string): PlaceWord[] {
  const { stands, size } = recipeOf(id).card, down = stands.includes('floor') || stands.includes('table');
  return PLACES.filter((p) => (p === 'on the wall' ? stands.includes('wall') : p === 'in the air' ? stands.includes('air') && !!hanging(id) : down && (p !== 'in front of him' || size[1] <= LOW)));
}
/** How it floats in an approved way, if it does. */
export const hanging = (id: string): Use | undefined => { const { stands, ways } = recipeOf(id).card; return stands.includes('air') ? ways.find((w) => w.position && !w.hand && !w.meet) : undefined; };
/** Lower than this, nobody sees it on the floor. */
const SMALL = 0.28;
/** What stands on a table even where the plan names another place. */
export const needsTable = (id: string): boolean => { const { stands, size } = recipeOf(id).card; return stands.includes('table') && (!stands.includes('floor') || size[1] < SMALL); };
/** A size that the engine sets, within what the recipe allows. */
export const within = (id: string, option: string, v: number): number => { const { min, max } = recipeOf(id).options[option] as { min?: unknown; max?: unknown }; return Math.round(Math.max(plain(min) ? min : -Infinity, Math.min(plain(max) ? max : Infinity, v)) * 10) / 10; };
/** Things on which something can stand, as their cards say. */
export const withTop = (id: string): boolean => recipeOf(id).card.tops.length > 0;
export const mayStandOn = (id: string): boolean => recipeOf(id).card.stands.includes('table');

/** Who can be in the picture, and who it is if the plan does not say. */
export const USUAL = 'dev';
export const PEOPLE: readonly string[] = [USUAL, ...[...registry.characters.values()].filter((c) => c.about && c.id !== USUAL).map((c) => c.id).sort()];
/** `"dev" (developer: glasses, green T-shirt)`, for everybody. */
export const peopleText = (): string => PEOPLE.map((id) => `"${id}" (${registry.characters.get(id)!.about})`).join(', ');
const dev = registry.characters.get(USUAL)!;
export const FACES: readonly string[] = [...new Set([...registry.faces.keys(), ...Object.keys(dev.faces ?? {})])];
export const BACKDROPS: readonly string[] = [...registry.backdrops.keys()].filter((id) => id !== 'room').sort();
/** The faces that say so too, the usual one first. Anger is in neither: it may go with a raised fist. */
export const FEELINGS: Readonly<Record<NonNullable<Free['feels']>, readonly string[]>> = {
  glad: ['bigSmile', 'smile', 'grin', 'laugh', 'excited', 'proud', 'hopeful', 'relieved'],
  low: ['tired', 'sad', 'worried', 'frustrated', 'embarrassed', 'confused', 'asleep'],
};
export const faceFor = (free?: Free): string => (free?.feels ? FEELINGS[free.feels][0]! : 'smile');
const LIGHTS = ['day', 'evening'] as const;
type WithMood = { shape: { mood: z.ZodOptional<z.ZodEnum<Record<string, string>>> } };
/** The colours that the studio has. */
export const COLOURS: readonly string[] = (registry.backdrops.get('studio')!.options as unknown as WithMood).shape.mood.unwrap().options;
export const MOODS: readonly string[] = [...LIGHTS, ...COLOURS];

export interface Thing { asset: string; choices?: Chosen; on?: string; place?: PlaceWord; at?: Spot; faces?: 'viewer' | 'him' }
export type Does = { pose: string } | { asset: string; way: string; choices?: Chosen };
export interface Plan { who?: string; does: Does; things?: Thing[]; face?: string; backdrop?: string; mood?: string }

const list = (words: readonly string[]) => z.enum(words as [string, ...string[]]);
const chosen = (id: string, way?: Use) => {
  const all = Object.entries(choicesOf(id, way));
  return all.length ? { choices: z.strictObject(Object.fromEntries(all.map(([name, { words }]) => [name, (words.includes(true) ? z.union([z.boolean(), ...words.flatMap((w) => (typeof w === 'string' ? [z.literal(w)] : []))]) : list(words as string[])).optional()]))).optional() } : {};
};
/** `tables`: what it may stand on. */
export const thingSchema = (id: string, tables: readonly string[]) => {
  const places = placesOf(id);
  return z.strictObject({
    asset: z.literal(id), ...chosen(id),
    ...(mayStandOn(id) && tables.length ? { on: list(tables).optional() } : {}), ...(places.length ? { place: list(places).optional() } : {}),
    at: list(SPOTS).optional(), faces: z.enum(['viewer', 'him']).optional(),
  });
};
export const waySchema = (id: string, way: Use) => z.strictObject({ asset: z.literal(id), way: z.literal(way.name), ...chosen(id, way) });
export const poseSchema = z.strictObject({ pose: list(Object.keys(POSES)) });
/** More than this is a crowd. */
export const MOST_THINGS = 5;
export const aroundSchema = { who: list(PEOPLE).optional(), face: list(FACES).optional(), backdrop: list(BACKDROPS).optional(), mood: list(MOODS).optional() };

/** The whole plan for these assets. A model that answers within this schema cannot name what does not exist. */
export function planSchema(ids: readonly string[] = ASSETS): z.ZodType {
  const all = [...new Set([...ids, 'desk'])], tables = all.filter(withTop), things = all.filter((id) => placesOf(id).length);
  const does = [poseSchema, ...all.flatMap((id) => waysOf(id).map((w) => waySchema(id, w)))];
  return z.strictObject({
    does: z.union(does as unknown as [z.ZodType, z.ZodType]),
    things: z.array(z.union(things.map((id) => thingSchema(id, tables.filter((t) => t !== id))) as unknown as [z.ZodType, z.ZodType])).max(MOST_THINGS).optional(),
    ...aroundSchema,
  });
}
/** The same as a JSON schema, for a model that answers in a given form. */
export const jsonSchema = (ids?: readonly string[]): object => z.toJSONSchema(planSchema(ids), { io: 'input' });

/** `light bulb` for `lightBulb`. */
export const inWords = (id: string): string => id.replace(/[A-Z]/g, (c) => ` ${c.toLowerCase()}`);
export const a = (id: string): string => { const name = inWords(id); return /[^s]s$/.test(name) ? name : `${/^[aeiou]/.test(name) ? 'an' : 'a'} ${name}`; };
