import type { z } from 'zod';
import type { PropDef } from '../engine/define.ts';
import { registry } from '../engine/registry.ts';
import { flatten, sceneSchema, type Issue } from '../engine/scene.ts';
import { nearest, pathOf, set, type Finding } from './finding.ts';

type Path = PropertyKey[];
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const say = (what: string, problem: string, fix: string): Finding => ({ level: 'error', check: 'file', what, problem, try: fix });

/** A name that does not exist, with the ones that come nearest. */
function unknown(kind: string, path: Path, name: string, names: readonly string[]): Finding {
  const near = nearest(name, names), all = [...names].sort();
  return say(pathOf(path), `there is no ${kind} "${name}"${near.length ? `; nearest: ${near.join(', ')}` : ''}${!near.length || all.length <= 8 ? `; there are: ${all.join(', ') || 'none'}` : ''}`,
    near.length || all.length === 1 ? set(path, near[0] ?? all[0]) : all.length ? `set ${pathOf(path)} to one of those names` : `remove ${pathOf(path)}`);
}

/** The fields a part of a schema knows. */
function fieldsOf(schema: z.ZodType, path: Path): string[] {
  type Def = { type: string; shape?: Record<string, z.ZodType>; innerType?: z.ZodType; element?: z.ZodType; options?: z.ZodType[]; valueType?: z.ZodType; keyType?: { options?: string[] }; items?: z.ZodType[] };
  const def = schema.def as unknown as Def;
  if (def.innerType) return fieldsOf(def.innerType, path);
  if (def.options && def.type === 'union') return def.options.flatMap((o) => fieldsOf(o, path));
  const [key, ...rest] = path;
  if (key === undefined) return def.shape ? Object.keys(def.shape) : def.keyType?.options ?? [];
  const next = def.shape?.[String(key)] ?? def.element ?? def.valueType;
  return next ? fieldsOf(next, rest) : [];
}

const example: Record<string, unknown> = { number: 0, int: 1, string: 'name', boolean: true };
function fromIssue(issue: Issue, input: unknown, schema: z.ZodType, at: Path): Finding[] {
  const path = [...at, ...issue.path], where = pathOf(path) || 'scene', value = issue.path.reduce<unknown>((v, k) => (v as Record<PropertyKey, unknown> | undefined)?.[k], input);
  if (issue.code === 'unrecognized_keys') return issue.keys.map((key) => {
    const fields = fieldsOf(schema, issue.path), [near] = nearest(key, fields.filter((f) => !isObject(value) || !(f in value)), 1), full = pathOf([...path, key]);
    return say(full, `there is no field "${key}"${path.length ? ` in ${where}` : ''}; it knows: ${fields.join(', ') || 'none'}`, near ? `rename ${full} to "${near}"` : `remove ${full}`);
  });
  if (where === 'motion' && Array.isArray(value)) return [say(where, 'must be an object, not a list', set(path, { moves: value }))];
  const message = issue.message.replace(/^Invalid (input|option): /, '');
  if (issue.code === 'invalid_value') {
    const names = issue.values.map(String);
    return [typeof value === 'string' ? unknown('choice', path, value, names) : say(where, `must be one of: ${names.join(', ')}`, set(path, names[0]))];
  }
  if (issue.code === 'invalid_union') { // a name or a number, such as camera.angle
    const names = issue.errors.flat().flatMap((e) => (e.code === 'invalid_value' ? e.values.map(String) : []));
    if (typeof value === 'string' && names.length) return [unknown('choice', path, value, names)];
  }
  if (issue.code === 'too_big' && issue.origin !== 'array') return [say(where, `${String(value)} is too much, at most ${issue.maximum}`, set(path, issue.maximum))];
  if (issue.code === 'too_small' && issue.origin !== 'array') return [say(where, `${String(value)} is too little, ${issue.inclusive ? 'at least' : 'more than'} ${issue.minimum}`, set(path, issue.inclusive ? issue.minimum : 1))];
  if (Array.isArray(value) && (issue.code === 'too_small' || issue.code === 'too_big')) {
    const size = Number(issue.code === 'too_small' ? issue.minimum : issue.maximum), full = Array.from({ length: size }, (_, i) => value[i] ?? 0);
    // Two numbers for a place mean across and ahead.
    return [say(where, `has ${value.length} values, but needs ${size}`, set(path, size === 3 && value.length === 2 ? [value[0], 0, value[1]] : full))];
  }
  if (issue.code === 'invalid_type' && value === undefined) return [say(where, 'is missing', path.at(-1) === 'mascot' ? set(path, 'dev') : `add ${where}`)];
  if (issue.code === 'invalid_type' && issue.expected === 'tuple' && isObject(value)) return [say(where, 'must be a list of numbers, not an object', set(path, Object.values(value)))];
  return [say(where, message, issue.code === 'invalid_type' && issue.expected in example ? set(path, example[issue.expected]) : `correct ${where}`)];
}

/** Everything a schema has against `input`, which stands at `at` in the scene file. */
const against = (schema: z.ZodType, input: unknown, at: Path = []): Finding[] => {
  const result = schema.safeParse(input);
  return result.success ? [] : result.error.issues.flatMap((i) => flatten(i as Issue, input)).flatMap((i) => fromIssue(i, input, schema, at));
};

/** Checks what is written, before anything is built: fields, values, and names that must exist. */
export function checkFile(input: unknown): Finding[] {
  if (!isObject(input)) return [say('scene', 'the file must hold one object with fields', 'start with {"mascot": "dev", "pose": "stand"}')];
  if ('slides' in input) return [say('slides', 'this is a list of slides, and the checks take single scenes', 'give each slide as a scene of its own')];
  const out = against(sceneSchema, input), own = registry.characters.get(String(input.mascot));
  const known = (kind: string, path: Path, name: unknown, from: Iterable<string>) => { const names = [...from]; if (typeof name === 'string' && !names.includes(name)) out.push(unknown(kind, path, name, names)); };
  const nameIn = (path: Path, value: unknown, field: string, kind: string, names: Iterable<string>) => (isObject(value) ? known(kind, [...path, field], value[field], names) : known(kind, path, value, names));
  const poses = new Set([...registry.poses.keys(), ...Object.keys(own?.poses ?? {})]), faces = new Set([...registry.faces.keys(), ...Object.keys(own?.faces ?? {})]);

  known('mascot', ['mascot'], input.mascot, registry.characters.keys());
  nameIn(['pose'], input.pose, 'name', 'pose', poses);
  nameIn(['face'], input.face, 'name', 'face', faces);
  nameIn(['backdrop'], input.backdrop, 'id', 'place', registry.backdrops.keys());
  const place = isObject(input.backdrop) ? registry.backdrops.get(String(input.backdrop.id)) : undefined;
  if (place) out.push(...against(place.options, (input.backdrop as Record<string, unknown>).options ?? {}, ['backdrop', 'options']));

  const props = (Array.isArray(input.props) ? input.props : []).map((p) => (isObject(p) ? p : {})), tops: string[] = [], names: string[] = [];
  const defs = props.map((p) => registry.props.get(String(p.id)));
  props.forEach((p, i) => {
    const at: Path = ['props', i], def = defs[i], same = props.slice(0, i).filter((q) => q.id === p.id).length;
    names.push(same ? `${String(p.id)} ${same + 1}` : String(p.id));
    known('prop', [...at, 'id'], p.id, registry.props.keys());
    known('earlier prop to stand on', [...at, 'on'], p.on, tops);
    if (Array.isArray(p.position) && p.position.some((v) => Math.abs(Number(v)) > 8)) out.push(say(`${pathOf(at)}.position`, `${JSON.stringify(p.position)} is ${Math.round(Math.max(...p.position.map((v) => Math.abs(Number(v)))))} metres away; places are in metres`, set([...at, 'position'], p.position.map((v) => Number(v) / 100))));
    if (!def) return;
    // An option of the prop, written one level too high.
    const choices = fieldsOf(def.options, []);
    for (const [key, value] of Object.entries(p)) {
      const i = choices.includes(key) ? out.findIndex((f) => f.what === pathOf([...at, key]) && f.problem.startsWith('there is no field')) : -1;
      if (i >= 0) out[i] = say(pathOf([...at, key]), `"${key}" is an option of the ${def.id}, it belongs in "options"`, `${set([...at, 'options', key], value)} and remove ${pathOf([...at, key])}`);
    }
    const wrong = against(def.options, p.options ?? {}, [...at, 'options']);
    out.push(...wrong);
    if (wrong.length) return;
    // Building it is the only way to know its grip, top and places to touch.
    const made = (def as PropDef).create(def.options.parse(p.options ?? {}) as never, 1), spots = Object.keys(made.contacts ?? {});
    if (made.top !== undefined && p.hand === undefined) tops.push(String(p.id));
    if (p.hand !== undefined && !made.grip) out.push(say(`${pathOf(at)}.hand`, `the ${def.id} cannot be held: no grip`, `remove ${pathOf(at)}.hand and give it a position${tops.length ? ` with "on": "${tops[0]}"` : ''}`));
    if (p.meet !== undefined && !spots.length) out.push(say(`${pathOf(at)}.meet`, `no place to touch on the ${def.id}`, `remove ${pathOf(at)}.meet`));
    else if (isObject(p.meet)) known(`place to touch on the ${def.id}`, [...at, 'meet', 'at'], p.meet.at, spots);
    if (p.hand !== undefined && (p.on !== undefined || p.meet !== undefined)) out.push(say(pathOf(at), 'it is held, so it cannot also stand on something or be brought to a hand', `remove ${pathOf([...at, p.on !== undefined ? 'on' : 'meet'])}`));
    const other = props.findIndex((q, j) => j < i && q.hand !== undefined && q.hand === p.hand);
    if (other >= 0) out.push(say(`${pathOf(at)}.hand`, `hand ${String(p.hand)} already holds the ${String(props[other]!.id)}`, set([...at, 'hand'], p.hand === 'L' ? 'R' : 'L')));
  });

  const motion = isObject(input.motion) ? input.motion : {};
  (Array.isArray(motion.moves) ? motion.moves : []).forEach((m, i) => nameIn(['motion', 'moves', i], m, 'do', 'move', registry.moves.keys()));
  (Array.isArray(motion.pose) ? motion.pose : []).forEach((k, i) => isObject(k) && nameIn(['motion', 'pose', i, 'to'], k.to, 'name', 'pose', poses));
  (Array.isArray(motion.face) ? motion.face : []).forEach((k, i) => isObject(k) && nameIn(['motion', 'face', i, 'to'], k.to, 'name', 'face', faces));
  for (const [name, tracks] of Object.entries(isObject(motion.props) ? motion.props : {})) {
    const def = defs[names.indexOf(name)];
    if (!names.includes(name)) out.push(say(`motion.props.${name}`, `there is no prop "${name}" in this scene; there are: ${names.join(', ') || 'none'}`, names.length ? `rename motion.props.${name} to "${nearest(name, names)[0] ?? names[0]}"` : 'remove motion.props'));
    else if (def && isObject(tracks)) for (const option of Object.keys(tracks)) if (!def.moving?.includes(option)) {
      const [near] = nearest(option, def.moving ?? [], 1);
      out.push(say(`motion.props.${name}.${option}`, `"${option}" of the ${def.id} cannot change over time; these can: ${def.moving?.join(', ') || 'none'}`, near ? `rename motion.props.${name}.${option} to "${near}"` : `remove motion.props.${name}.${option}`));
    }
  }
  return out;
}
