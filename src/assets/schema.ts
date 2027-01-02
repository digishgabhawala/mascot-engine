import { z } from 'zod';
import { pretty } from '../check/finding.ts';
import { BEHAVIOURS } from './behaviours/index.ts';
import { TONE } from './looks.ts';
import { recipeSchema } from './recipe.ts';

// The contract of an asset file, asset.schema.json. Its form comes from the rules in `recipe.ts`, which the checker uses too; the words that explain it stand here.
// A field without an explanation, or an explanation without a field, is an error.

type Json = Record<string, unknown>;
type Words = Readonly<Record<string, string>>;

const COMMON: Words = {
  kind: 'What kind of part this is.',
  name: 'A name you make up, so that "on", "in" or a behaviour can find this part.',
  note: 'A remark for people. The program ignores it.',
  if: 'The part is drawn only when this is true, such as "kind == wood".',
  repeat: 'Draws one copy for each value. {"i": 5} counts 0 to 4, {"side": [-1, 1]} takes each in turn, two names give every pair. Or a list of rows: [{"x": 1, "tall": 2}, ...].',
  at: 'Where it stands, in metres, from the middle of the group it is in: [right, up, towards the viewer].',
  turn: 'Degrees around the x, y and z axis. [0, 0, 20] leans it to the left.',
};
const SURFACED: Words = { ...COMMON, look: 'The name of one of the "looks" in this file.' };
const SOLID: Words = { ...SURFACED, stretch: 'How much longer it is along x, y and z, before it is turned. [1, 0.5, 1] is half as high.' };
const LAID: Words = {
  on: 'The name of an earlier part in the same group. This one is laid on its surface, and its points are then flat: [right, up].',
  facing: 'With "on": the side from which it is laid on, in degrees. 0 = front, 90 = its right in the picture.',
  wrap: 'With "on": bends it round a thing of this radius.',
};
const LAYER = 'Higher layers cover lower ones, 1 to 9.', SIDES = 'How many flat pieces make the round shape. More = smoother. Seldom needed.';
const TONED: Words = { lit: 'Makes its look lighter by this share: a patch of light.', dim: 'Draws it in the shadow colour of its look.', tint: 'Draws it in any other colour, such as "#3fa45b".', layer: LAYER };

/** What each kind of part is, its fields, and the shortest example of it. docs/overview.html shows a picture of each. */
export const PARTS: Readonly<Record<string, { says: string; example: Json; fields: Words }>> = {
  lathe: {
    says: 'A round thing, made by turning an outline once around the upright axis, as clay on a potter\'s wheel: cups, bottles, bells.',
    example: { kind: 'lathe', look: 'blue', profile: [[0, 0], [0.05, 0], [0.08, 0.14], [0, 0.14]] },
    fields: { ...SOLID, profile: 'Half of its outline, from bottom to top: rows of [how far from the middle, how high]. Begin and end at 0 from the middle, so that it is closed.', sides: SIDES },
  },
  box: {
    says: 'A block with six sides.',
    example: { kind: 'box', look: 'blue', size: [0.2, 0.12, 0.12], round: 0.01, at: [0, 0.06, 0] },
    fields: { ...SURFACED, size: 'Width, height and depth in metres.', round: 'How round its edges are, in metres.', lines: 'Pen lines along its edges.', bend: 'Bends it, in degrees.' },
  },
  plate: {
    says: 'A flat shape with some thickness, as if cut out of board. It faces the viewer.',
    example: { kind: 'plate', look: 'blue', shape: { rect: [0.2, 0.14], round: 0.04 }, thick: 0.02, at: [0, 0.08, 0] },
    fields: { ...SOLID, shape: 'The outline that is cut out.', thick: 'How thick it is, in metres.', bevel: 'How far its edges are cut off, in metres.', bend: 'Bends it, in degrees.' },
  },
  tube: {
    says: 'A round rod that follows a path: handles, legs, cables, pipes.',
    example: { kind: 'tube', look: 'blue', radius: 0.012, path: [[-0.08, 0.02, 0], [-0.06, 0.14, 0], [0.06, 0.14, 0], [0.08, 0.02, 0]] },
    fields: { ...SOLID, path: 'The points it runs through: [right, up, towards the viewer].', radius: 'Half its thickness, in metres. It may change along the way: "t" runs from 0 to 1.', closed: 'Joins its end to its beginning.', straight: 'Goes straight from point to point, with corners. Otherwise it bends smoothly.', steps: 'How many pieces there are along the path. Seldom needed.', sides: SIDES },
  },
  ball: {
    says: 'A ball. With "stretch" it becomes an egg, a pebble or a cushion.',
    example: { kind: 'ball', look: 'blue', radius: 0.07, at: [0, 0.07, 0] },
    fields: { ...SOLID, ...LAID, radius: 'From its middle to its surface, in metres.', sides: 'How many flat pieces it has around and from top to bottom. Seldom needed.' },
  },
  disc: {
    says: 'A round slice that lies flat, as a coin on a table: tea in a cup, a wheel, a button.',
    example: { kind: 'disc', look: 'blue', radius: 0.08, thick: 0.03, at: [0, 0.03, 0] },
    fields: { ...SOLID, radius: 'From its middle to its rim, in metres.', thick: 'How thick it is, in metres. Without it, it is a flat circle that is seen only from above.', sides: 'How many corners it has. 6 makes the head of a bolt.' },
  },
  ring: {
    says: 'A ring that faces the viewer: an eyelet, a hoop, the rim of a bucket.',
    example: { kind: 'ring', look: 'blue', radius: 0.06, thick: 0.014, at: [0, 0.08, 0] },
    fields: { ...SOLID, radius: 'From the middle of the hole to the middle of the rod, in metres.', thick: 'The radius of the rod it is bent from, in metres.', sides: 'How many flat pieces the rod and the ring have. Seldom needed.' },
  },
  group: {
    says: 'Several parts that move, turn and grow together, such as a lid with its handle.',
    example: { kind: 'group', turn: [0, 0, 20], parts: [{ kind: 'box', look: 'blue', size: [0.16, 0.05, 0.1], at: [0, 0.06, 0] }, { kind: 'ball', look: 'red', radius: 0.03, at: [0, 0.11, 0] }] },
    fields: { ...COMMON, turn: `${COMMON.turn} A group turns about its own "at", as a lid about its hinge.`, scale: 'Makes all of it larger or smaller: 2 is twice the size. Or three numbers, for x, y and z.', mirror: 'Swaps left and right.', sign: 'It is no thing but a mark for sound, light or speed, which may hang in the air.', parts: 'The parts in it. Their places count from the middle of the group.' },
  },
  mesh: {
    says: 'A ready-made 3D model from assets/meshes, for things with too many small shapes to write.',
    example: { kind: 'mesh', mesh: 'burger' },
    fields: { ...COMMON, mesh: 'The name of a file in assets/meshes, without ".json". That file names a look for each of its colours.', smooth: 'Faces that meet at less than this many degrees look like one round surface. Default: 40.' },
  },
  pen: {
    says: 'A thin line drawn on a thing, as with a pen: a fold, a seam, a crack.',
    example: { kind: 'pen', look: 'blue', on: 'body', points: [[-0.02, 0.06], [0.015, 0.085], [0.05, 0.06]], width: 0.007 },
    fields: { ...SURFACED, ...LAID, points: 'The points it runs through. With "on" they are [right, up], else [right, up, towards the viewer].', width: 'How thick the line is.', out: 'The direction away from the surface it lies on. [0, 0, 1] is towards the viewer.', taper: 'How much of the line is used to grow thick at its start, and thin at its end. Shares from 0 to 1.', color: 'Another colour than the outline of its look.', closed: 'Joins its end to its beginning.', straight: 'Goes straight from point to point, with corners.', plain: 'A strip of even width, which may lie on a curved surface.', dash: 'A dashed line: [length of a dash, length of a gap], in metres.', layer: LAYER },
  },
  patch: {
    says: 'A flat shape laid on a part, without an outline: a light spot, a shadow or a stain.',
    example: { kind: 'patch', look: 'blue', on: 'body', lit: 0.6, shape: { brush: [[0, 0.118], [-0.022, 0.1], [-0.03, 0.07]], width: 0.018 } },
    fields: { ...SURFACED, look: 'The look of the part that it lies on.', ...LAID, ...TONED, shape: 'Its outline.', sides: SIDES },
  },
  band: {
    says: 'A strip of colour that follows a path over a curved surface, such as the light on a glass.',
    example: { kind: 'band', look: 'blue', lit: 0.6, path: [{ arc: [0, 0, 0.058, 235, 325], steps: 14, point: ['x', 0.113, '-y'] }], out: ['x', 0.043, '-y'], width: 0.016 },
    fields: { ...SURFACED, ...TONED, path: 'The points its middle runs through: [right, up, towards the viewer].', out: 'The direction away from the surface it lies on. It may use x, y, i and t of the path.', width: 'How wide it is, in metres. It may change along the way: "t" runs from 0 to 1.' },
  },
  print: {
    says: 'Flat colours without lines, as if printed on a surface: a screen, a label, the page of a book.',
    example: { kind: 'print', region: 'blue', at: [0, 0.08, 0.0106], shapes: [{ box: [-0.03, 0.02, 0.09, 0.02], color: '#ffffff' }, { disc: [0.05, -0.02, 0.018], color: '#f3bb45' }] },
    fields: { ...COMMON, region: 'The region of the look it is printed on, which is the name of that look if it gives none. So no line is drawn between them.', shapes: 'What is printed: box, disc, poly or line, each with a "color".' },
  },
  shadow: {
    says: 'The soft shadow on the ground below the thing.',
    example: { kind: 'shadow', shape: { ellipse: [0.09, 0.07] } },
    fields: { ...COMMON, shape: 'Its outline on the ground, seen from above.', strength: 'How dark it is, 0 to 1.' },
  },
  behaviour: {
    says: 'Something that shapes alone cannot do, written as code: steam that rises, water that runs, a cable that hangs.',
    example: { kind: 'behaviour', do: 'steam', with: { from: 0.12 } },
    fields: { ...COMMON, do: 'Which one.', with: 'Its settings. src/assets/behaviours explains those of each.' },
  },
};

const SHAPE: Words = {
  rect: '[width, height].', circle: 'The radius.', ellipse: '[half the width, half the height].', polygon: 'Any shape with corners: its points in order, as [right, up].', smooth: 'Any round shape: a smooth curve through these points, as [right, up].',
  brush: 'A stroke along these points, pointed at both ends. Needs "width".', sickle: 'A stroke along a circle of this radius. Needs "from", "to" and "width".',
  round: 'How round the corners of a "rect" are, in metres.', from: 'Where a "sickle" begins, in degrees against the clock from the right.', to: 'Where a "sickle" ends, in degrees.', width: 'How wide a "brush" or "sickle" is at its widest.', peak: 'Where a "brush" or "sickle" is widest: 0 = at its start, 1 = at its end.',
  middle: 'Moves the shape: [right, up].', sides: 'For a hole: how many pieces each of its curves has. Seldom needed.', holes: 'Shapes that are cut out of it.',
};
const RUN: Words = {
  arc: 'Points on a circle: [middle x, middle y, radius, from, to], in degrees against the clock from the right.', flow: 'A smooth curve through these points.', even: 'false: the points of "flow" lie closer together where those given do.', edge: 'Points round the edge of a flat shape.',
  repeat: 'One point for each value. "point" says where.', if: 'Leaves out the points for which this is not true.', steps: 'How many points it makes.', point: 'What to make of each point. It knows x, y, the counter i, and t, which runs from 0 to 1.',
};
const LOOK: Words = {
  tone: 'A colour from our palette, with its shadow colour. Or the name of an option that holds one.', color: 'A colour of its own instead of a tone, such as "#3fa45b".', shade: 'With "color": its colour in the shadow.',
  region: 'Parts of one region join without a line between them. Default: the name of the look.', apart: 'Draws a line between the copies of a repeated part: one region for each value of this, such as "i".',
  outline: 'The line round the whole thing.', edge: 'The line where it meets another look.', fold: 'The line where the same look passes in front of itself.', inside: 'How much of the line lies inside the shape, 0 to 1. Thin parts need 0.25.',
  shadowAt: 'How much of it is in shadow: 0.1 little, 0.4 much, -1 none.', casts: 'Whether it may throw a shadow on other parts.', opacity: 'How solid it is: 0 = invisible, 1 = solid.', layer: 'Lifts the look over what it lies on, 1 to 9.',
};
const OPTION: Words = {
  type: 'What may be chosen: one of some words (choice), a number, yes/no, or a row of numbers.', of: 'The words to choose from.', default: 'What it is when nobody chooses.', about: 'What it does, in plain words.', moving: 'It may change while the scene moves. It may then stand only in "at", "turn", "scale", "if" and the "with" of a behaviour.',
  min: 'The lowest number that is allowed.', max: 'The highest number that is allowed.', whole: 'Only whole numbers.', words: 'Words for some of its values, such as {"shut": 0, "open": 1}.', count: 'How many numbers there are.',
};
const SPOT: Words = { in: 'A named group that it moves along with.', if: 'It counts only when this is true.', at: 'Where it is, in metres: [right, up, towards the viewer].' };
const CARD: Words = {
  what: 'What the thing is, in one sentence.', when: 'What it can stand for in a picture, so that a person or an AI can choose it.', words: 'Words to find it by.', size: 'Its width, height and depth in metres, with no option set.', front: 'What one sees from the front.', stands: 'Where it may be.',
  source: 'Who made the shape and how it may be used. Needed when it uses a mesh.', as: 'Options that it needs in one of its places, such as {"wall": {"stand": false}}.', tops: 'Flat tops on which other things can stand.', grip: 'Where a hand holds it.', contacts: 'Named places on its surface that a hand can touch.', heart: 'The contact that matters most. The person points at it.', ways: 'How a person uses it, the usual way first. In the words of a scene.',
};
const SOURCE: Words = { name: 'Who made it, and what it is called.', licence: 'How it may be used, such as CC0.', address: 'Where it was found.' };
const TOP: Words = { height: 'How high the top is, in metres.', size: '[width, depth] in metres.', if: 'It counts only when this is true.' };
const GRIP: Words = { ...SPOT, thumb: 'Where the side of the fist with the thumb points.', fingers: 'Where the fingers would point if the hand were open.' };
const CONTACT: Words = { ...SPOT, faces: 'The direction away from the surface.', area: 'Half the width and height of a place where anywhere will do.' };
const WAY: Words = {
  name: 'In plain words, such as "carried by its handle".', pose: 'How the person stands: a name from docs/SCENE-MENU.md, or a list with the best first.', hands: 'The shape of each hand.', reach: 'Where the hands or feet go, in metres.', headTurn: 'Degrees that the head is turned.', gaze: 'Where the eyes look: [right, up].',
  hand: 'Which hand holds it: R or L.', position: 'Where it stands in the scene, in metres.', rotation: 'Degrees around x, y and z.', scale: 'Makes it larger or smaller.', on: 'The other prop it stands on.', meet: 'Puts two contacts together.', options: 'The options it is used with.', with: 'Other props that the scene needs.', camera: 'Where the scene is seen from, and how much of it is seen.',
};
const PRINTED: Words = {
  name: COMMON.name!, note: COMMON.note!, if: 'It is printed only when this is true.', repeat: COMMON.repeat!, at: 'Moves it, in metres.', turn: 'Degrees around x, y and z.', color: 'Its colour, such as "#3fa45b" or "light(oak)".', layer: LAYER.replace('1', '0'),
  box: 'A rectangle: [middle x, middle y, width, height].', round: 'How round its corners are, in metres.', tilt: 'Degrees that it is turned.', disc: 'A circle: [middle x, middle y, radius].', poly: 'A shape with corners: its points.', line: 'A line through these points. Needs "width".', width: 'How wide the line is, in metres.',
};
const TOP_LEVEL: Words = {
  card: 'What the thing is, when to use it and how to hold it.', options: 'What a scene may choose, such as its colour or how far it is open. You make up the names.', values: 'Names for numbers or formulas that are used more than once. Each may use those before it. You make up the names.',
  lines: 'How thick the black lines are, for every look that does not say so itself.', looks: 'The materials: a colour, and how its lines and shadow are drawn. You make up the names.', parts: 'The shapes that the thing is built of, in order.', $schema: 'Where this contract is, so that an editor can help: "../asset.schema.json".',
};
/** What a place takes that may hold a number, a word or a formula. */
const PLACES: Words = {
  number: 'a number, or a formula.', length: 'metres from -6 to 6, or a formula.', size: 'metres from 0 to 6, or a formula.', times: 'a number from 0 to 6, or a formula.', share: 'a number from 0 to 1, or a formula.',
  word: 'a word, or a formula that gives one.', 'yes or no': 'true, false, or a question such as "kind == wood".', line: 'metres up to 0.1, or none, fine, medium or heavy, or a formula.', anything: 'a number, a word, true or false, or a formula.',
};
const FORMULA = 'A formula, such as "width / 2 - 0.1" or "open > 0.5 ? 1 : 0". It may use the options, the values and the counters of a repeat. See docs/ASSETS-MORE.md.';
const ABOUT = `The contract of an asset file of mascot-engine. Each file describes one thing that the program can draw. Made from the rules in the code by "npm run asset -- schema"; do not edit it by hand.
An editor can use it to suggest words and mark mistakes. It knows the form only. Whether names exist, formulas work, parts touch each other and hands can hold the thing, "npm run asset -- check <file>" says.
Metres and degrees. x runs to the right, y up, z towards the viewer. The ground is y = 0.`;

/** Explains each field of an object, and refuses to leave one out. In draft 7 nothing beside a `$ref` counts, so that goes into an `allOf`. */
function tell(at: string, object: unknown, words: Words): void {
  const fields = (object as { properties: Record<string, Json> }).properties, missing = Object.keys(fields).filter((f) => !words[f]), stale = Object.keys(words).filter((f) => !fields[f]);
  if (missing.length || stale.length) throw new Error(`src/assets/schema.ts: ${at}${missing.length ? ` does not explain ${missing.join(', ')}` : ''}${stale.length ? ` explains ${stale.join(', ')}, which it does not have` : ''}`);
  for (const [name, field] of Object.entries(fields)) { const takes = PLACES[String(field.$ref).slice('#/definitions/'.length)]; field.description = takes ? `${words[name]} It takes: ${takes}` : words[name]; if (field.$ref) { field.allOf = [{ $ref: field.$ref }]; delete field.$ref; } }
}
const only = (names: readonly string[]): Json => ({ oneOf: names.map((n) => ({ required: [n] })) });

/** The contract, as a JSON Schema. Draft 7, which every editor knows. */
export function assetSchema(): Json {
  const formula = { $ref: '#/definitions/formula' }, schema = z.toJSONSchema(recipeSchema, {
    io: 'input', target: 'draft-7', unrepresentable: 'any',
    override: ({ zodSchema, jsonSchema }) => {
      const json = jsonSchema as Json, { wants } = ((zodSchema as unknown as z.ZodType).meta() ?? {}) as { wants?: string };
      if (wants && !json.anyOf) { delete json.wants; json.$ref = `#/definitions/${wants.replace('/', ' or ')}`; }
      if (json.example !== undefined) { if (!wants) json.examples = [json.example]; delete json.example; }
      if (Array.isArray(json.allOf) && json.allOf.length === 1) { Object.assign(json, json.allOf[0]); delete json.allOf; }
    },
  }) as unknown as { properties: Record<string, never>; definitions: Record<string, Json> };
  const { definitions: d, properties: p } = schema, range = (minimum: number, maximum: number): Json => ({ type: 'number', minimum, maximum });
  const numbers: Record<string, Json[]> = {
    number: [range(-1e6, 1e6)], length: [range(-6, 6)], size: [range(0, 6)], times: [range(0, 6)], share: [range(0, 1)], word: [], 'yes/no': [{ type: 'boolean' }], line: [range(0, 0.1), { enum: ['none', 'fine', 'medium', 'heavy'] }], anything: [range(-1e6, 1e6), { type: 'boolean' }],
  };
  for (const [wants, takes] of Object.entries(numbers)) d[wants.replace('/', ' or ')] = { anyOf: [...takes, formula] };
  // An editor shows the innermost description, which should be that of the field. So what fields refer to has a comment instead.
  d.formula = { $comment: FORMULA, type: 'string', minLength: 1, maxLength: 200 };

  tell('the file', schema, TOP_LEVEL);
  const card = p.card as { properties: Record<string, never> }, { source, tops, grip, contacts, ways } = card.properties as Record<string, never>;
  type Items = { items: Json; anyOf: [Json, { items: Json }]; additionalProperties: Items };
  tell('the card', card, CARD);
  tell('source', source, SOURCE); tell('tops', (tops as Items).items, TOP); tell('ways', (ways as Items).items, WAY);
  for (const [at, field, words] of [['grip', grip as Items, GRIP], ['contacts', (contacts as Items).additionalProperties, CONTACT]] as const) { tell(at, field.anyOf[0], words); tell(at, field.anyOf[1].items, words); }
  tell('lines', p.lines, { outline: LOOK.outline!, edge: LOOK.edge!, fold: LOOK.fold! });

  tell('a look', d.look, LOOK);
  const look = d.look as { properties: Record<string, Json> };
  look.properties.tone = { description: LOOK.tone, anyOf: [{ enum: Object.keys(TONE) }, formula] };
  Object.assign(look, only(['tone', 'color']));
  tell('a shape', d.shape, SHAPE);
  Object.assign(d.shape!, { $comment: 'A flat shape: exactly one of rect, circle, ellipse, polygon, smooth, brush or sickle.' }, only(['rect', 'circle', 'ellipse', 'polygon', 'smooth', 'brush', 'sickle']));
  const many = (d.points as unknown as Items).items.anyOf as Json[];
  many[0]!.description = 'One point. In an outline, a row of 4 or 6 numbers bends on its way to the last two, pulled by the points before them.';
  tell('a run of points', many[1], RUN);
  Object.assign(many[1]!, { description: 'Many points at once: exactly one of arc, flow, edge or repeat.' }, only(['arc', 'flow', 'edge', 'repeat']));
  d.points!.$comment = 'Points in order. Each is a row of numbers, or an object that makes many points at once.';
  const options = d.option!.oneOf as { properties: Json }[], names = (of: unknown): Json => ({ enum: (of as { const: string }[]).map((c) => c.const) });
  for (const o of options) tell('an option', o, Object.fromEntries(Object.entries(OPTION).filter(([n]) => o.properties[n])));

  // Said here too, so that an editor lists all of them where one is wrong.
  d.option!.properties = { type: names(options.map((o) => o.properties.type)) };
  const kinds = d.part!.oneOf as { properties: Record<string, Json> }[];
  for (const kind of kinds) {
    const name = String(kind.properties.kind!.const), { says, example, fields } = PARTS[name] ?? { says: '', example: {}, fields: {} };
    tell(`the part "${name}"`, kind, fields);
    kind.properties.kind!.description = says;
    Object.assign(kind, { title: name, description: says, examples: [example] });
    if (name === 'behaviour') kind.properties.do = { description: fields.do, oneOf: Object.entries(BEHAVIOURS).map(([n, b]) => ({ const: n, description: `${b.says} Settings: ${Object.keys(b.settings.shape).join(', ')}.` })) };
    if (name === 'print') for (const printed of (kind.properties.shapes as unknown as Items).items.anyOf as unknown as { properties: Json }[]) tell('a print', printed, Object.fromEntries(Object.entries(PRINTED).filter(([n]) => printed.properties[n])));
  }
  d.part!.properties = { kind: names(kinds.map((k) => k.properties.kind)) };
  return { $schema: 'http://json-schema.org/draft-07/schema#', title: 'Asset file of mascot-engine', description: ABOUT, ...schema };
}
/** As it is saved. */
export const assetSchemaText = (): string => `${pretty(assetSchema())}\n`;
