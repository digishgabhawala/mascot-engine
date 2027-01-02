import { json, nearest, type Finding } from '../check/finding.ts';
import { against, isObject, say, unknown, type Path } from '../check/mistakes.ts';
import { z } from 'zod';
import { registry } from '../engine/registry.ts';
import { find } from './find.ts';
import { ASSETS, BACKDROPS, COLOURS, FACES, FEELINGS, MOODS, MOST_THINGS, PEOPLE, POSES, a, aroundSchema, inWords, mayStandOn, optionsFor, placesOf, recipeOf, thingSchema, waySchema, waysOf, withTop, type Chosen, type Plan, type Thing } from './words.ts';
import type { Use } from '../assets/recipe.ts';

// Is this a plan, and can it work at all? What is wrong is said in words, with what to write instead.

const KNOWN = ['does', 'things', ...Object.keys(aroundSchema)];
/** What others call it. */
const ALSO: Readonly<Record<string, string>> = { mascot: 'who', person: 'who', character: 'who' };
const PLACED: Readonly<Record<string, string>> = { floor: 'on the floor', table: 'on a table', wall: 'on the wall', air: 'in the air', hand: 'in his hand', 'both hands': 'in both hands' };
const standsIn = (id: string): string => recipeOf(id).card.stands.map((s) => PLACED[s]).filter((s, _, all) => all.length === 1 || !/hand/.test(s!)).join(' or ') || 'in his hand';
/** How to write a place where it may be. */
const rightPlace = (id: string): string => (mayStandOn(id) ? '"on": "desk"' : placesOf(id)[0] ? `"place": ${JSON.stringify(placesOf(id)[0])}` : '');
export const wayOf = (does: Plan['does']): Use | undefined => ('asset' in does ? waysOf(does.asset).find((w) => w.name === does.way) : undefined);
/** The prop as it is with these choices. */
export const propOf = (id: string, options: Record<string, unknown>) => { const def = registry.props.get(id)!; return def.create(def.options.parse(options) as never, 1); };

/** An asset must exist before anything else can be said about it. */
function assetAt(path: Path, holder: Record<string, unknown>, out: Finding[]): string | undefined {
  const { asset } = holder, at: Path = [...path, 'asset'];
  if (typeof asset === 'string' && ASSETS.includes(asset)) return asset;
  if (typeof asset !== 'string') { out.push(say(`${pathText(path)}.asset`, 'is missing', `add "asset": "${ASSETS[0]}" to ${pathText(path)}, or another name that find gives`)); return undefined; }
  // A slip of the pen, or another word for something that is there.
  const [typed] = nearest(asset, ASSETS, 1), near = typed && Math.abs(typed.length - asset.length) < 3 ? typed : find(inWords(asset), 1)[0]?.id;
  out.push(say(pathText(at), `there is no asset "${asset}"`, near ? `set ${pathText(at)} to "${near}", or run find with what it should say` : 'run find with what it should say, and take a name from there; or leave it out'));
  return undefined;
}
const pathText = (path: Path): string => path.map((p, i) => (typeof p === 'number' ? `[${p}]` : i ? `.${String(p)}` : String(p))).join('') || 'plan';

function readDoes(does: unknown, out: Finding[]): void {
  if (!isObject(does)) { out.push(say('does', does === undefined ? 'is missing' : 'must be an object', 'add "does": {"pose": "thinks"}, or {"asset": "mug", "way": "held"}')); return; }
  if (!('asset' in does)) {
    const { pose } = does;
    if (typeof pose === 'string' && !(pose in POSES)) { const miss = unknown('pose', ['does', 'pose'], pose, Object.keys(POSES)); out.push({ ...miss, problem: `there is no pose "${pose}"; there are: ${Object.keys(POSES).join(', ')}` }); return; }
    out.push(...against(z.strictObject({ pose: z.string() }), does, ['does']));
    return;
  }
  const id = assetAt(['does'], does, out);
  if (!id) return;
  const ways = waysOf(id), way = ways.find((w) => w.name === does.way);
  if (!ways.length) { out.push(say('does', `he does nothing with ${a(id)}; it only stands there`, `set does to {"pose": "stands"} and add {"asset": "${id}", ${rightPlace(id)}} to things`)); return; }
  if (!way) {
    const names = ways.map((w) => w.name), near = nearest(String(does.way), names)[0] ?? names[0]!;
    out.push(say('does.way', typeof does.way === 'string' ? `the ${inWords(id)} has no way "${does.way}"; its ways: ${names.join(', ')}` : `is missing; the ways of the ${inWords(id)}: ${names.join(', ')}`, `set does.way to ${JSON.stringify(near)}`));
    return;
  }
  const own = against(waySchema(id, way), does, ['does']);
  out.push(...own);
  if (own.length) return;
  // Some choices take away what he touches, such as the lever of a control box.
  const at = typeof way.meet === 'object' ? way.meet.at : undefined, chosen = (does.choices ?? {}) as Chosen;
  if (at && !Object.keys(propOf(id, { ...way.options, ...optionsFor(id, chosen, way) }).contacts ?? {}).includes(at)) out.push(say('does.choices', `with these choices the ${inWords(id)} has no ${at} to touch`, `remove does.choices.${Object.keys(chosen).join(' and does.choices.')}`));
}

function readThing(t: unknown, i: number, out: Finding[]): void {
  const path: Path = ['things', i], at = pathText(path);
  if (!isObject(t)) { out.push(say(at, 'must be an object', `set ${at} to {"asset": "mug", "on": "desk"}`)); return; }
  const id = assetAt(path, t, out);
  if (!id) return;
  const places = placesOf(id), sent = (fix: string) => `remove ${at}.on and add ${fix}`;
  if (!mayStandOn(id) && !places.length) { const [way] = waysOf(id); out.push(say(at, `${a(id)} cannot stand by itself, he has to hold it`, `remove ${at}, and set "does": {"asset": "${id}", "way": ${JSON.stringify(way?.name)}}`)); return; }
  if (t.on !== undefined && t.place !== undefined) { out.push(say(at, 'has both "on" and "place"; one of them says where it is', `remove ${at}.place`)); return; }
  if (typeof t.on === 'string' && ASSETS.includes(t.on) && !mayStandOn(id)) { out.push(say(at, `${a(id)} cannot stand on ${a(t.on)}; it may stand ${standsIn(id)}`, sent(rightPlace(id)))); return; }
  if (typeof t.on === 'string' && ASSETS.includes(t.on) && !withTop(t.on)) { out.push(say(at, `nothing can stand on ${a(t.on)}; it has no flat top. These have one: ${ASSETS.filter(withTop).join(', ')}`, `set ${at}.on to "desk"`)); return; }
  if (typeof t.place === 'string' && /wall|air/.test(t.place) && !places.includes(t.place as never)) { out.push(say(at, `${a(id)} cannot be ${t.place}; it may stand ${standsIn(id)}`, `remove ${at}.place and add ${rightPlace(id)}`)); return; }
  if (t.place === 'in front of him' && !places.includes(t.place)) { out.push(say(at, `${a(id)} in front of him would hide him`, `set ${at}.place to "beside him", or "behind him"`)); return; }
  const measured = Object.keys(t).filter((key) => typeof t[key] === 'number' || Array.isArray(t[key]));
  for (const key of measured) out.push(say(`${at}.${key}`, `there is no field "${key}": a plan has no numbers, the engine works out where things are`, `remove ${at}.${key}, and say the place in words: ${rightPlace(id)}`));
  const own = against(thingSchema(id, ASSETS.filter((other) => withTop(other) && other !== id)), Object.fromEntries(Object.entries(t).filter(([key]) => !measured.includes(key))), path);
  out.push(...own);
  if (own.length || t.place === undefined || t.at === undefined) return;
  if (t.place === 'in the air' || t.place === 'in front of him') out.push(say(`${at}.at`, `what is ${t.place} has no left or right`, `remove ${at}.at, or set ${at}.place to ${JSON.stringify(places.find((p) => p !== t.place) ?? t.place)}`));
  else if (t.at !== 'left' && t.at !== 'right') out.push(say(`${at}.at`, `"${String(t.at)}" is a spot on something with a top, not ${String(t.place)}`, `set ${at}.at to "left" or "right", or remove it`));
}

/** What the things want of each other. */
function readTogether({ does, things = [], face }: Plan, out: Finding[]): void {
  const brought = ['desk', ...('asset' in does ? [does.asset, ...(wayOf(does)?.with ?? []).map((p) => p.id)] : [])];
  things.forEach((t, i) => {
    const at = `things[${i}]`;
    if (t.on === undefined) return;
    const base = things.find((other, j) => j !== i && other.asset === t.on);
    if (!base && !brought.includes(t.on)) { out.push(say(at, `there is no ${inWords(t.on)} in this plan to stand on`, `add {"asset": "${t.on}", ${rightPlace(t.on)}} to things, or set ${at}.on to "desk"`)); return; }
    for (let under: Thing | undefined = base, steps = 0; under; under = things.find((o) => o.asset === under!.on), steps++) if (under === t || steps > things.length) { out.push(say(at, `the ${inWords(t.asset)} and the ${inWords(t.on)} stand on each other`, `set ${at}.on to "desk"`)); return; }
    if (base && propOf(base.asset, optionsFor(base.asset, base.choices)).top === undefined) out.push(say(at, `nothing can stand on ${a(t.on)} with these choices`, `remove things[${things.indexOf(base)}].choices, or set ${at}.on to "desk"`));
  });
  // Joy and sorrow in one picture: nobody would know which is meant.
  const pose = 'pose' in does ? does.pose : undefined, feels = pose && POSES[pose]!.feels, falls = things.findIndex((t) => t.asset === 'confetti'), mood = feels || (falls >= 0 || ('asset' in does && does.asset === 'confetti') ? 'glad' : undefined);
  if (feels === 'low' && falls >= 0) out.push(say(`things[${falls}]`, `he ${pose}, but confetti is for joy`, `remove things[${falls}], or set does to {"pose": "cheers"}`));
  else if (mood && face && FEELINGS[mood === 'glad' ? 'low' : 'glad'].includes(face)) out.push(say('face', `"${face}" does not fit, as ${feels ? `he ${pose}` : 'confetti is for joy'}`, `set face to "${FEELINGS[mood][0]}", or ${feels ? 'set does to {"pose": "stands"}' : 'leave out the confetti'}`));
  const shows = 'pose' in does && POSES[does.pose]!.shows, shown = things.findIndex((t) => t.place === 'beside him' && t.at !== undefined);
  if (shows && shown >= 0 && things[shown]!.at === 'left' && !things.some((t) => t.at !== 'left' && t.on === undefined)) out.push(say(`things[${shown}].at`, `he ${(does as { pose: string }).pose} to the right of the picture, so the ${inWords(things[shown]!.asset)} must be there`, `set things[${shown}].at to "right"`));
}

/** A plan that can be worked with, or all that is wrong with it. */
export function readPlan(input: unknown): { plan?: Plan; mistakes: Finding[] } {
  const out: Finding[] = [];
  if (!isObject(input)) return { mistakes: [say('plan', 'a plan is one JSON object', 'start with {"does": {"pose": "thinks"}}')] };
  for (const key of Object.keys(input)) if (!KNOWN.includes(key)) { const near = [ALSO[key], ...nearest(key, KNOWN, 1)].find((k) => k && !(k in input)); out.push(say(key, `there is no field "${key}" in a plan; it knows: ${KNOWN.join(', ')}`, near ? `rename ${key} to "${near}"` : `remove ${key}`)); }
  readDoes(input.does, out);
  const { things, who, face, backdrop, mood } = input;
  if (things !== undefined && !Array.isArray(things)) out.push(say('things', 'must be a list', 'set things to [{"asset": "mug", "on": "desk"}]'));
  else if (things && things.length > MOST_THINGS) out.push(say('things', `a picture takes at most ${MOST_THINGS} things besides what he does; these are ${things.length}`, `leave out ${things.length - MOST_THINGS} of them, those that say least`));
  else (things ?? []).forEach((t: unknown, i: number) => readThing(t, i, out));
  for (const [field, value, names] of [['who', who, PEOPLE], ['face', face, FACES], ['backdrop', backdrop, BACKDROPS], ['mood', mood, MOODS]] as const) if (value !== undefined && !names.includes(value as string)) out.push(typeof value === 'string' ? unknown(field, [field], value, names) : say(field, 'must be one word', `set ${field} to ${json(names[0])}`));
  if (COLOURS.includes(mood as string) && backdrop !== undefined && backdrop !== 'studio') out.push(say('mood', `${String(mood)} is a colour of the studio, not of the ${String(backdrop)}`, `set "mood" to "day" or "evening", or "backdrop": "studio"`));
  if (!out.length) readTogether(input as unknown as Plan, out);
  return out.length ? { mistakes: out } : { plan: input as unknown as Plan, mistakes: [] };
}
