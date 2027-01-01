import { describe, expect, test } from 'vitest';
import { registry } from '../src/engine/registry.ts';
import { find, findText, lineOf } from '../src/plan/find.ts';
import { readPlan } from '../src/plan/read.ts';
import { makeScene } from '../src/plan/scene.ts';
import { ASSETS, POSES, choicesOf, jsonSchema, optionsFor, placesOf, planSchema, recipeOf, waysOf, type Plan } from '../src/plan/words.ts';

describe('find', () => {
  const first = (words: string, n = 3): string[] => find(words).slice(0, n).map((f) => f.id);
  test('finds by the words, the use and the name on the cards', () => {
    expect(first('a deadline that comes too soon')).toEqual(expect.arrayContaining(['clock', 'calendar']));
    expect(first('coffee break', 1)).toEqual(['mug']);
    expect(first('our costs are too high', 1)).toEqual(['moneyBag']);
    expect(first('repairing the production bug')).toEqual(expect.arrayContaining(['toolbox', 'pipe']));
    expect(first('launching a startup', 1)).toEqual(['rocket']);
    expect(first('comparing two options fairly', 1)).toEqual(['scales']);
  });
  test.each([
    ['locked out of my account', 'padlock'], ['one key insight', 'key'], ['an email nobody answered', 'envelope'], ['my to-do list is done', 'sheet'], ['we won an award', 'trophy'], ['watch out, this is risky', 'warningSign'], ['the roof leaks', 'bucket'], ['searching for the bug in the logs', 'magnifier'],
    ['we hit our goal', 'target'], ['prices go up again', 'priceTag'], ['time is running out', 'hourglass'], ['a new opportunity opens', 'door'], ['the app crashed', 'laptop'],
  ])('%s: %s is among the first', (words, id) => { expect(first(words)).toContain(id); });
  test('ten at most, the same each time, and none for words that fit nothing', () => {
    expect(find('work office computer screen notes plan idea box tool time money').length).toBe(10);
    expect(find('server outage')).toEqual(find('server outage'));
    expect(find('xylophone')).toEqual([]);
  });
  test('one line says what it is, where it may stand, its ways and its choices', () => {
    const text = findText('fix tools'), line = text.split('\n').find((l) => l.startsWith('- toolbox:'))!;
    expect(line).toMatch(/Metal toolbox/);
    expect(line).toMatch(/stands: .*on a table.*beside him/);
    expect(line).toMatch(/ways: .*"carried by its handle"/);
    expect(line).toMatch(/choices: .*color=red\|blue/);
    expect(line).not.toMatch(/\d/);
  });
  test('poses, faces, places and moods are always listed', () => {
    const text = findText('xylophone');
    for (const word of ['thinks', 'cheers', 'points', 'focused', 'homeDesk', 'evening', 'lilac']) expect(text, word).toContain(word);
  });
});

test('the line of an asset says what it is, without places and sizes', () => {
  for (const id of ASSETS) expect(lineOf(id).split(' stands: ')[0]).toMatch(/^- \w+: [A-Z][^+\d]*[\w)]\.$/);
  for (const id of ASSETS) expect(lineOf(id).split(' stands: ')[0]).not.toMatch(/origin|, *,/);
});

describe('the words', () => {
  test('every choice, place and way gives something the asset takes', () => {
    for (const id of ASSETS) {
      const def = registry.props.get(id)!;
      for (const [name, { words }] of Object.entries(choicesOf(id))) for (const word of words) expect(def.options.safeParse(optionsFor(id, { [name]: word })).success, `${id}.${name}=${word}`).toBe(true);
      for (const options of Object.values(recipeOf(id).card.as)) expect(def.options.safeParse(options).success, `${id}.as`).toBe(true);
      expect(placesOf(id).length + waysOf(id).length, id).toBeGreaterThan(0);
    }
  });
  test('every pose of Dev is reached by a word or by a way', () => {
    const used = new Set([...Object.values(POSES).map((p) => p.pose), ...ASSETS.flatMap((id) => waysOf(id).flatMap((w) => [w.pose].flat().map((p) => (typeof p === 'object' ? p.name : p))))]);
    expect(Object.keys(registry.characters.get('dev')!.poses ?? {}).filter((p) => !used.has(p))).toEqual([]);
  });
  test('the schema knows the names of the assets that were found, and no others', () => {
    const plan = (asset: string): Plan => ({ does: { pose: 'thinks' }, things: [{ asset, on: 'desk', at: 'left' }] }), schema = planSchema(['mug', 'clock']);
    expect(schema.safeParse(plan('mug')).success).toBe(true);
    expect(schema.safeParse(plan('kite')).success).toBe(false);
    expect(schema.safeParse(plan('laptop')).success).toBe(false);
    const text = JSON.stringify(jsonSchema(['mug', 'clock']));
    expect(text).toContain('"held"');
    expect(text).not.toContain('laptop');
    expect(text).not.toMatch(/"type":"(number|integer)"/);
  });
});

/** Each says what is wrong, and what to write instead. */
const WRONG: [name: string, plan: unknown, says: RegExp][] = [
  ['an asset that does not exist', { does: { pose: 'thinks' }, things: [{ asset: 'laptob', on: 'desk' }] }, /things\[0\]\.asset: there is no asset "laptob".*-> set things\[0\]\.asset to "laptop"/],
  ['a side where there is none', { does: { pose: 'thinks' }, things: [{ asset: 'lightBulb', place: 'in the air', at: 'left' }] }, /things\[0\]\.at: .*in the air.*-> remove things\[0\]\.at/],
  ['an asset nobody drew', { does: { pose: 'thinks' }, things: [{ asset: 'xylophone' }] }, /no asset "xylophone".*-> .*find/],
  ['a way that does not exist', { does: { asset: 'mug', way: 'thrown' } }, /mug has no way "thrown"; its ways: held, carried on the way/],
  ['a pose that does not exist', { does: { pose: 'dances' } }, /there is no pose "dances".*thinks/],
  ['a ladder on a desk', { does: { pose: 'thinks' }, things: [{ asset: 'ladder', on: 'desk' }] }, /a ladder cannot stand on a desk; it may stand on the floor.*-> .*remove things\[0\]\.on.*"place": "beside him"/],
  ['a monitor on the wall', { does: { pose: 'thinks' }, things: [{ asset: 'monitor', place: 'on the wall' }] }, /a monitor cannot be on the wall; it may stand on a table.*-> .*"on": "desk"/],
  ['something only for the hand', { does: { pose: 'stands' }, things: [{ asset: 'megaphone', place: 'beside him' }] }, /a megaphone cannot stand by itself.*-> .*"does": \{"asset": "megaphone", "way": "shouted into, a fist up"\}/],
  ['a mug on a plant', { does: { pose: 'thinks' }, things: [{ asset: 'plant' }, { asset: 'mug', on: 'plant' }] }, /nothing can stand on a plant.*-> .*desk/],
  ['on a thing that is not there', { does: { pose: 'thinks' }, things: [{ asset: 'mug', on: 'paperStack' }] }, /there is no paper stack in this plan.*-> add \{"asset": "paperStack"/],
  ['on an open parcel', { does: { pose: 'thinks' }, things: [{ asset: 'parcel', choices: { open: 'highest' } }, { asset: 'mug', on: 'parcel' }] }, /nothing can stand on a parcel with these choices/],
  ['each on the other', { does: { pose: 'thinks' }, things: [{ asset: 'parcel', on: 'paperStack' }, { asset: 'paperStack', on: 'parcel' }] }, /stand on each other/],
  ['both a thing and a place', { does: { pose: 'thinks' }, things: [{ asset: 'mug', on: 'desk', place: 'beside him' }] }, /both "on" and "place".*-> remove things\[0\]\.place/],
  ['numbers', { does: { pose: 'thinks' }, things: [{ asset: 'paperStack', choices: { height: 0.6 } }] }, /height.*lowest, low, middle, high, highest/],
  ['a position', { does: { pose: 'thinks' }, things: [{ asset: 'mug', position: [0, 0, 1] }] }, /there is no field "position".*-> remove things\[0\]\.position/],
  ['a choice that does not exist', { does: { asset: 'mug', way: 'held', choices: { color: 'green' } } }, /no choice "green".*cream/],
  ['a choice that takes away what he touches', { does: { asset: 'controlBox', way: 'its lever moved', choices: { control: 'dial' } } }, /no lever to touch.*-> .*choices/],
  ['too many things', { does: { pose: 'thinks' }, things: Array.from({ length: 7 }, () => ({ asset: 'mug' })) }, /at most 5 things.*-> leave out 2/],
  ['a studio colour in a room', { does: { pose: 'thinks' }, backdrop: 'office', mood: 'coral' }, /coral is a colour of the studio.*-> .*"backdrop": "studio"/],
  ['a face that does not exist', { does: { pose: 'thinks' }, face: 'joyful' }, /there is no face "joyful".*-> set face to "bigSmile"/],
  ['a board in front of him', { does: { pose: 'thinks' }, things: [{ asset: 'whiteboard', place: 'in front of him' }] }, /a whiteboard in front of him would hide him.*-> .*beside him/],
  ['a spot that a place does not have', { does: { pose: 'thinks' }, things: [{ asset: 'plant', place: 'beside him', at: 'front' }] }, /"front" is a spot on something with a top.*-> .*left.*right/],
  ['what he points at on the wrong side', { does: { pose: 'points' }, things: [{ asset: 'rocket', place: 'beside him', at: 'left' }] }, /he points to the right of the picture.*-> .*"right"/],
  ['a cheer with a sad face', { does: { pose: 'cheers' }, things: [{ asset: 'confetti' }], face: 'sad' }, /^face: "sad" does not fit, as he cheers -> set face to "bigSmile", or set does to \{"pose": "stands"\}$/],
  ['a raised fist with a worried face', { does: { pose: 'pumps his fist' }, face: 'worried' }, /"worried" does not fit, as he pumps his fist -> set face to "bigSmile"/],
  ['a head in his hands with a grin', { does: { pose: 'holds his head' }, face: 'grin' }, /"grin" does not fit, as he holds his head -> set face to "tired"/],
  ['a tired face in confetti', { does: { asset: 'laptop', way: 'typed on' }, things: [{ asset: 'confetti' }], face: 'tired' }, /"tired" does not fit, as confetti is for joy -> set face to "bigSmile", or leave out the confetti/],
  ['a head in his hands in confetti', { does: { pose: 'holds his head' }, things: [{ asset: 'laptop' }, { asset: 'confetti' }] }, /things\[1\]: he holds his head, but confetti is for joy -> remove things\[1\]/],
  ['no action', { things: [] }, /does: is missing.*-> add "does"/],
  ['no object', 'a man with a mug', /one JSON object/],
];

describe('a wrong plan says in words what to change', () => {
  test.each(WRONG)('%s', (_, plan, says) => {
    const { mistakes, plan: read } = readPlan(plan), text = mistakes.map((m) => `${m.what}: ${m.problem} -> ${m.try}`).join('\n');
    expect(text).toMatch(says);
    expect(read).toBeUndefined();
  });
  test('a raised fist may be angry, and who only stands there may feel anything', () => {
    for (const plan of [{ does: { pose: 'cheers' }, face: 'angry' }, { does: { pose: 'holds his head' }, face: 'focused' }, { does: { pose: 'stands' }, face: 'sad' }, { does: { pose: 'thinks' }, face: 'bigSmile' }]) expect(readPlan(plan).mistakes, JSON.stringify(plan)).toEqual([]);
  });
  test('without a word for it his face says what his pose says', () => {
    const face = (pose: string) => { const { scene } = makeScene({ does: { pose } }); return typeof scene!.face === 'object' ? scene!.face.name : scene!.face; };
    expect(['cheers', 'holds his head', 'stands'].map(face)).toEqual(['bigSmile', 'tired', 'smile']);
  });
  test('a right one has nothing to say', () => {
    expect(readPlan({ does: { asset: 'monitor', way: 'its screen touched' }, things: [{ asset: 'mug', on: 'desk', at: 'left', choices: { color: 'coral' } }], face: 'smile', backdrop: 'office', mood: 'day' }).mistakes).toEqual([]);
  });
});
