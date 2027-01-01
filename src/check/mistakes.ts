import type { z } from 'zod';
import { flatten, type Issue } from '../engine/scene.ts';
import { nearest, pathOf, set, type Finding } from './finding.ts';

// What is wrong with a file, place by place, and what to write instead: for scenes and for recipes.
export type Path = PropertyKey[];
export const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
export const say = (what: string, problem: string, fix: string): Finding => ({ level: 'error', check: 'file', what, problem, try: fix });

/** A name that does not exist, with the ones that come nearest. */
export function unknown(kind: string, path: Path, name: string, names: readonly string[]): Finding {
  const near = nearest(name, names), all = [...names].sort();
  return say(pathOf(path), `there is no ${kind} "${name}"${near.length ? `; nearest: ${near.join(', ')}` : ''}${!near.length || all.length <= 8 ? `; there are: ${all.join(', ') || 'none'}` : ''}`,
    near.length || all.length === 1 ? set(path, near[0] ?? all[0]) : all.length ? `set ${pathOf(path)} to one of those names` : `remove ${pathOf(path)}`);
}

/** The fields a part of a schema knows. */
export function fieldsOf(schema: z.ZodType, path: Path, value?: unknown): string[] {
  type Def = { type: string; discriminator?: string; getter?: () => z.ZodType; shape?: Record<string, z.ZodType>; innerType?: z.ZodType; element?: z.ZodType; options?: z.ZodType[]; valueType?: z.ZodType; keyType?: { options?: string[] }; items?: z.ZodType[] };
  const def = schema.def as unknown as Def;
  const inner = def.innerType ?? def.getter?.();
  if (inner) return fieldsOf(inner, path, value);
  if (def.options && def.type === 'union') {
    const by = def.discriminator, own = by && isObject(value) ? def.options.filter((o) => ((o.def as unknown as Def).shape![by] as z.ZodLiteral).values.has(value[by] as string)) : def.options;
    return own.flatMap((o) => fieldsOf(o, path, value));
  }
  const [key, ...rest] = path;
  if (key === undefined) return def.shape ? Object.keys(def.shape) : def.keyType?.options ?? [];
  const next = def.shape?.[String(key)] ?? def.element ?? def.valueType;
  return next ? fieldsOf(next, rest, (value as Record<PropertyKey, unknown> | undefined)?.[key]) : [];
}

const example: Record<string, unknown> = { number: 0, int: 1, string: 'name', boolean: true };
function fromIssue(issue: Issue, input: unknown, schema: z.ZodType, at: Path): Finding[] {
  const path = [...at, ...issue.path], where = pathOf(path) || 'scene', value = issue.path.reduce<unknown>((v, k) => (v as Record<PropertyKey, unknown> | undefined)?.[k], input);
  if (issue.code === 'unrecognized_keys') return issue.keys.map((key) => {
    const fields = fieldsOf(schema, issue.path, input), [near] = nearest(key, fields.filter((f) => !isObject(value) || !(f in value)), 1), full = pathOf([...path, key]);
    return say(full, `there is no field "${key}"${path.length ? ` in ${where}` : ''}; it knows: ${fields.join(', ') || 'none'}`, near ? `rename ${full} to "${near}"` : `remove ${full}`);
  });
  if (where === 'motion' && Array.isArray(value)) return [say(where, 'must be an object, not a list', set(path, { moves: value }))];
  if (issue.code === 'invalid_key') return [say(where, `the name "${String(path.at(-1))}" ${issue.issues[0]?.message ?? 'cannot be used'}`, 'choose another name')];
  const message = issue.message.replace(/^Invalid (input|option): /, '');
  if (issue.code === 'invalid_value') {
    const names = issue.values.map(String);
    return [typeof value === 'string' ? unknown('choice', path, value, names) : say(where, `must be one of: ${names.join(', ')}`, set(path, names[0]))];
  }
  if (issue.code === 'invalid_union' && issue.message.startsWith('Invalid discriminator')) { // such as the kind of a part
    const names = [...issue.message.matchAll(/'([^']+)'/g)].map(([, name]) => name!);
    return [typeof value === 'string' ? unknown('choice', path, value, names) : say(where, `must be one of: ${names.join(', ')}`, `add ${where}`)];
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
export const against = (schema: z.ZodType, input: unknown, at: Path = []): Finding[] => {
  const result = schema.safeParse(input);
  return result.success ? [] : result.error.issues.flatMap((i) => flatten(i as Issue, input)).flatMap((i) => fromIssue(i, input, schema, at));
};
