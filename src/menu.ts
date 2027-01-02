import { z } from 'zod';
import { Formula } from './assets/formula.ts';
import { EXAMPLES } from './check/examples.ts';
import { registry } from './engine/registry.ts';
import { sceneSchema, type SceneInput } from './engine/scene.ts';
import type { Pose } from './engine/types.ts';

/** The sources as text: what stands in a comment above a place, its options, a pose or a person's sheet is what the menu says about it. What it says about props comes from their cards. */
const SOURCES = import.meta.glob<string>(['./backdrops/*.ts', './characters/people/poses.ts', './characters/*/sheet.ts'], { eager: true, import: 'default', query: '?raw' });
const source = (file: string): string => SOURCES[`./${file}.ts`] ?? '';
/** The comment right above the first place where `code` begins a line: at most `sentences` of it, not counting a mere "Yes!". */
function said(text: string, code: string, sentences = 9): string {
  const at = text.search(new RegExp(`^ *${code}`, 'm')), before = text.slice(0, Math.max(0, at)).trimEnd();
  if (at < 0 || !before.endsWith('*/')) return '';
  const words = before.slice(before.lastIndexOf('/**') + 3, -2).replace(/\n\s*\*/g, ' ').replace(/\s+/g, ' ').trim();
  const parts = words.split(/(?<=[.!?]) (?=[A-Z`])/), from = parts[0]!.length < 12 ? 1 : 0;
  return parts.slice(from, from + sentences).join(' ');
}

type Json = { enum?: string[]; const?: unknown; type?: string; minimum?: number; maximum?: number; default?: unknown; properties?: Record<string, Json>; anyOf?: Json[]; items?: Json; prefixItems?: Json[] };
const schemaOf = (s: z.ZodType): Json => z.toJSONSchema(s, { io: 'input', unrepresentable: 'any' }) as Json;
const short = (v: unknown): string => (typeof v === 'string' ? v : JSON.stringify(v));
/** `color=cream|coral|blue`, `count=5(1..7)`, `steam=false`: the default always comes first. `wall:cream|sky` has none. */
function choice(name: string, { enum: names, minimum, maximum, default: first, type, prefixItems }: Json): string {
  if (names) return `${name}${first === undefined ? ':' : '='}${[...(first === undefined ? [] : [first]), ...names.filter((n) => n !== first)].join('|')}`;
  const range = minimum === undefined || Math.abs(minimum) > 1e6 ? '' : maximum === undefined || maximum > 1e6 ? `(from ${minimum})` : `(${minimum}..${maximum})`;
  return `${name}${first === undefined ? (prefixItems ? `=[${prefixItems.map(() => 'number').join(', ')}]` : range ? '' : `=${type ?? 'any'}`) : `=${short(first)}`}${range}`;
}
/** Options that need no words. */
const PLAIN = /^(size|width|count|second|foreground|clock|sillPlant|dim|drawn|held|row|legs|round|screen|window|bottom)$/;
/** What a prop or a place lets one choose, each with its comment. `~` marks what can change over time. Those that are not `key` are only named. */
function choices(options: z.ZodType, says: (name: string) => string, key: (name: string) => boolean, moving: readonly string[] = []): string {
  const all = Object.entries(schemaOf(options).properties ?? {}), mark = (name: string) => (moving.includes(name) ? '~' : ''), rest = all.filter(([name]) => !key(name)).map(([name]) => name + mark(name));
  const main = all.filter(([name]) => key(name)).map(([name, json]) => {
    // Values are explained in sentences that begin with them: all of those, or else the first clause of what is long.
    const comment = says(name), about = PLAIN.test(name) || comment.startsWith('Default:') ? '' : (comment.startsWith('`') ? comment.split(/(?<=\.) /).filter((c) => c.startsWith('`')).join(' ') : comment.length < 75 ? comment : comment.split(/[.;] /)[0]!).replace(/\.$/, '');
    return `${choice(name, json)}${mark(name)}${about ? ` (${about[0]!.toLowerCase()}${about.slice(1)})` : ''}`;
  });
  return `${main.join('; ')}${rest.length ? `${main.length ? '; also ' : ''}${rest.join(', ')}` : ''}.`;
}

const LOOKS = ['color', 'second', 'wood', 'body', 'design', 'steam', 'legs', 'left', 'right'];
/** What stands in the first approved scene with this pose, as far as he holds or touches it. */
function recipe(pose: string): string {
  const { props = [], reach, camera } = Object.values(EXAMPLES).find((s) => s.pose === pose && s.props) ?? {};
  const busy = props.filter(({ id, hand, meet, options }) => hand || meet || registry.props.get(id)!.create(registry.props.get(id)!.options.parse(options ?? {}) as never, 1).follow);
  const used = props.filter((p) => busy.includes(p) || busy.some((b) => b.on === p.id) || (reach && p.id === 'laptop') || (reach && p.id === 'desk'));
  const plain = used.map(({ options = {}, ...p }) => { const own = Object.entries(options).filter(([k]) => !LOOKS.includes(k)); return JSON.stringify({ ...p, ...(own.length ? { options: Object.fromEntries(own) } : {}) }); });
  return plain.length ? ` Angle ${String(camera?.angle ?? 0)}, props \`${plain.join(', ')}\`${reach ? `, and in the scene \`"reach": ${JSON.stringify(reach)}\`` : ''}` : '';
}
/** Options that an approved scene sets, at the start or over time. */
const USED = new Set(Object.values(EXAMPLES).flatMap(({ props = [], motion }) => [
  ...props.flatMap(({ id, options = {} }) => Object.keys(options).map((o) => `${id}.${o}`)),
  ...Object.entries(motion?.props ?? {}).flatMap(([id, tracks]) => Object.keys(tracks).map((o) => `${id}.${o}`)),
]));
const handsOf = ({ hands = {} }: Pose): string => (['L', 'R'] as const).flatMap((s) => (hands[s] && hands[s] !== 'relaxed' ? [`${s} ${hands[s]}`] : [])).join(', ');

const fromSource = (text: string) => (name: string): string => said(text, `${name}: z\\.`);

/** What the cards say: the first words on what it is, as the options tell the rest, how large, whether he can hold it, what can stand on it, and where to touch it. In square brackets: only with these options. */
function props(): string[] {
  /** Things with nothing to choose and nowhere to touch: their names say enough, and the page must stay short. */
  const plain: string[] = [];
  const lines = [...registry.props.values()].flatMap(({ id, recipe, options, moving }) => {
    if (!recipe || id.startsWith('dev-')) return [];
    const { card } = recipe, only = (spots: readonly { if?: unknown }[]): string => { const when = spots.at(-1)?.if; return when instanceof Formula ? ` [${when.text.replace(/ ([=!<>]+) /g, '$1').replaceAll(' and ', '&')}]` : ''; };
    const spots = Object.entries(card.contacts).map(([name, spot]) => name + only([spot].flat())), held = card.grip ? [card.grip].flat() : Object.values(EXAMPLES).some((s) => s.props?.some((p) => p.id === id && p.hand)) ? [{}] : [];
    const facts = [card.size.map((v) => Math.round(v * 100)).join('x'), ...(held.length ? [`holdable${only(held)}`] : []), ...(card.tops.length ? [`top${only(card.tops)}`] : []), ...(spots.length ? [`touch: ${spots.join(', ')}`] : [])];
    if (!Object.keys(recipe.options).length && !card.tops.length && !spots.length) { plain.push(`**${id}** (${facts.join('; ')})`); return []; }
    return [`- **${id}** (${facts.join('; ')}). ${card.what.split(/[,:;.](?: |$)/)[0]}. ${choices(options, (name) => recipe.options[name]!.about ?? '', (name) => name === 'color' || USED.has(`${id}.${name}`) || ![...USED].some((u) => u.startsWith(`${id}.`)), moving)}`];
  });
  return [...lines, ...(plain.length ? [`- Without options: ${plain.join(', ')}`] : [])];
}

/** Short approved scenes that together show the usual ways. */
const SHOWN = { 'lib-coffee': 'He holds something', 'lib-pipeline': 'He shows something beside him', 'lib-rising': 'He touches something on a desk', 'lib-late-fix': 'He sits at a desk and types', 'loop-wave': 'He moves' };
const written = (scene: SceneInput): string => `{\n${Object.entries(scene).map(([k, v]) => ` ${JSON.stringify(k)}: ${k === 'props' && Array.isArray(v) && v.length > 1 ? `[\n${v.map((p) => `  ${JSON.stringify(p)}`).join(',\n')}]` : JSON.stringify(v)}`).join(',\n')}\n}`;

/** One page with everything a scene file may use, for people and for text models. It is made from the code, so it cannot be out of date. */
export function menu(): string {
  const dev = registry.characters.get('dev')!, scene = schemaOf(sceneSchema).properties!, camera = scene.camera!.properties!, hands = scene.hands!.properties!.L!.enum!;
  const text = source('characters/people/poses'), other = [...registry.poses.keys()].filter((id) => !(id in (dev.poses ?? {})));
  /** Dev first: the approved scenes show him. */
  const people = [...registry.characters.keys()].filter((id) => source(`characters/${id}/sheet`)).sort((a, b) => Number(b === 'dev') - Number(a === 'dev'));
  const angles = (camera.angle!.anyOf ?? []).flatMap((a) => a.enum ?? []);
  const lines = [
    '# Scene menu',
    '',
    'Made by `node tools/cli.ts menu`. Do not edit it by hand.',
    '',
    'A scene is one JSON object. Start from an example at the end, change as little as needed, then run `node tools/cli.ts check <file>` and follow what it says.',
    '',
    '- Lengths are metres, angles degrees. `[x, y, z]`: x to his left (the right of the picture from the front), y up, z ahead of him, towards the viewer. He stands at `[0, 0, 0]`.',
    `- Mascots share all poses and faces: ${people.map((id) => `"${id}" (${said(source(`characters/${id}/sheet`), 'export const', 1).replace(/\.$/, '').replace(/^./, (c) => c.toLowerCase())})`).join(', ')}.`,
    '- Fields: `mascot`, `pose`, `face`, `hands`, `headTurn`, `reach` (puts a hand at a point: `{"handL": [x, y, z]}`), `props`, `backdrop`, `seed`, `camera`, `motion`. Use only names from this page.',
    '- A prop has an `id` and one of these: `"hand": "R"` (held in that hand); `"position"` (stands there); `"on": "desk"` (stands on an earlier prop, `position` then counts from the middle of its top); `"meet": {"to": "handR", "at": "lever"}` (slides until that place touches his hand). `to`: `handL`, `handR`, `fingerL`, `fingerR` or `seat`. `on` and `meet` go together. Choices go into `"options": {}`.',
    '- Props face the viewer (+z). When he uses a laptop, a monitor or a book, turn it to him with `"rotation": [0, 180, 0]`.',
    '',
    '## Poses',
    '',
    'In brackets: the shape of his hands; L and R are his own left and right. Then the camera angle and props of an approved scene with this pose: copy them, then change options.',
    '',
    ...Object.entries(dev.poses ?? {}).map(([id, pose]) => { const about = said(text, `${id}: `, 1).replace(/;.*/, '.'), shape = handsOf(typeof pose === 'function' ? pose(0) : pose); return `- **${id}**${shape ? ` (${shape})` : ''}${about ? `: ${about}` : ''}${recipe(id)}`; }),
    `- Plain ones: ${other.join(', ')}`,
    '',
    '## Faces',
    '',
    [...new Set([...registry.faces.keys(), ...Object.keys(dev.faces ?? {})])].join(', '),
    '',
    '## Hands',
    '',
    `The pose shapes them. To change one: \`"hands": {"L": "open"}\`. ${hands.join(', ')}`,
    '',
    '## Props',
    '',
    'In brackets: width x height x depth in cm, whether a hand can hold it, whether other props can stand on its top, and places to touch; in square brackets: only with these options. Then its options: the first value after `=` is the default, with its range; after `:` the seed chooses. `~`: can change in a moving scene. A wrong value is answered with the right ones.',
    '',
    ...props(),
    '',
    '## Places',
    '',
    'As `"backdrop": {"id": "office", "options": {"light": "evening"}}`. The options follow each.',
    '',
    ...[...registry.backdrops.values()].filter(({ id }) => id !== 'room').map((def) => { const own = source(`backdrops/${def.id}`); return `- **${def.id}**: ${said(own, 'export default', 1)} ${choices(def.options, fromSource(own), () => true)}`; }),
    '',
    '## Camera',
    '',
    `- \`angle\`: ${angles.join(', ')}, or degrees: 0 from the front, 45 from his left, -45 from his right.`,
    `- \`framing\`: ${camera.framing!.enum!.join(', ')}.`,
    '- `zoom`: 1 = as framed, 0.8 = more room for props. `shift`: `[0.2, 0]` moves the picture 20% to the right, `[0, 0.1]` 10% up. `pitch`: degrees from above, 6 to 14 is usual.',
    '',
    '## Moves',
    '',
    'As `"motion": {"duration":4,"moves":["wave"]}`. `"motion": {}` alone lets him breathe and blink. A prop option marked `~` changes like this: `"motion": {"props":{"monitor":{"drawn":[{"at":0,"to":0,"ease":"cut"},{"at":0.5,"to":1,"take":1.5}]}}}`.',
    '',
    ...[...registry.moves.values()].map(({ id, says, needs }) => `- **${id}**${needs ? ` (needs ${{ touch: 'a touching hand', drink: 'a mug in the hand', free: 'a free hand' }[needs]})` : ''}: ${says}`),
    '',
    '## Examples',
    ...Object.entries(SHOWN).flatMap(([name, title]) => ['', `${title} (${name}):`, '', '```json', written(EXAMPLES[name]!), '```']),
  ];
  return `${lines.join('\n')}\n`;
}
