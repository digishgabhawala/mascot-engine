import type { z } from 'zod';
import { flatten, type Issue } from '../engine/scene.ts';
import { json, nearest, pathOf, set, type Finding } from './finding.ts';

// What is wrong with a file, place by place, and what to write instead: for scenes and for recipes.
export type Path = PropertyKey[];
export const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
export const say = (what: string, problem: string, fix: string): Finding => ({ level: 'error', check: 'file', what, problem, try: fix });

/** A name that does not exist, with the ones that come nearest. */
export function unknown(kind: string, path: Path, name: string, names: readonly string[], where = ''): Finding {
  const near = nearest(name, names), all = [...names].sort();
  return say(pathOf(path), `there is no ${kind} "${name}"${where}${near.length && all.length > 1 ? `; nearest: ${near.join(', ')}` : ''}${!near.length || all.length <= 8 ? `; there are: ${all.join(', ') || 'none'}` : ''}`,
    near.length || all.length === 1 ? set(path, near[0] ?? all[0]) : all.length ? `set ${pathOf(path)} to one of those names` : `remove ${pathOf(path)}`);
}

type Def = { type: string; discriminator?: string; getter?: () => z.ZodType; shape?: Record<string, z.ZodType>; innerType?: z.ZodType; element?: z.ZodType; options?: z.ZodType[]; valueType?: z.ZodType; keyType?: { options?: string[] }; items?: z.ZodType[]; entries?: object; values?: unknown[] };
const defOf = (schema: z.ZodType): Def => schema.def as unknown as Def;
/** What a schema asks for at a place: more than one thing where it leaves a choice. */
function schemasAt(schema: z.ZodType, path: Path, value?: unknown): z.ZodType[] {
  const def = defOf(schema), inner = def.innerType ?? def.getter?.();
  if (inner) return schemasAt(inner, path, value);
  if (def.options && def.type === 'union') {
    const by = def.discriminator, own = by && isObject(value) ? def.options.filter((o) => (defOf(o).shape![by] as z.ZodLiteral).values.has(value[by] as string)) : def.options;
    return own.flatMap((o) => schemasAt(o, path, value));
  }
  const [key, ...rest] = path;
  if (key === undefined) return [schema];
  const next = typeof key === 'number' ? def.items?.[key] ?? def.element : def.shape?.[String(key)] ?? def.valueType;
  return next ? schemasAt(next, rest, (value as Record<PropertyKey, unknown> | undefined)?.[key]) : [];
}
/** The fields a part of a schema knows. */
export const fieldsOf = (schema: z.ZodType, path: Path, value?: unknown): string[] => schemasAt(schema, path, value).flatMap((s) => { const def = defOf(s); return def.shape ? Object.keys(def.shape) : def.keyType?.options ?? []; });

/** Something a schema takes: its own example, or the least that will do. */
function exampleOf(schema: z.ZodType): unknown {
  const own = schema.meta()?.example, def = defOf(schema), inner = def.innerType ?? def.getter?.() ?? def.options?.[0];
  if (own !== undefined) return own;
  if (inner) return exampleOf(inner);
  if (def.shape) return Object.fromEntries(Object.entries(def.shape).filter(([, s]) => !s.safeParse(undefined).success).map(([k, s]) => [k, exampleOf(s)]));
  if (def.items) return def.items.map(exampleOf);
  if (def.element) return [exampleOf(def.element)];
  if (def.valueType) return { name: exampleOf(def.valueType) };
  return def.values?.[0] ?? (def.entries ? Object.values(def.entries)[0] : def.type === 'number' ? Math.max(1, (schema as z.ZodNumber).minValue ?? 1) : def.type === 'boolean' ? true : 'text');
}
/** What it takes, in plain words. */
const wants = (schema: z.ZodType): string => { const { type, items, shape } = defOf(schema); return type === 'pipe' ? kindOf(exampleOf(schema)) : items ? `a list of ${items.length}` : type === 'array' ? 'a list' : shape || type === 'record' ? 'an object' : type === 'boolean' ? 'true or false' : type === 'number' ? 'a number' : 'a text'; };
const kindOf = (v: unknown): string => (Array.isArray(v) ? 'a list' : v === null || typeof v === 'boolean' ? String(v) : typeof v === 'object' ? 'an object' : typeof v === 'string' ? 'a text' : 'a number');
/** What is there, in the form the schema asks for, if that is easily done: `"table"` as `["table"]`. */
function shapedAs(schema: z.ZodType, v: unknown): unknown {
  const { items, element, type } = defOf(schema), other = items && isObject(v) ? Object.values(v) : items && typeof v === 'number' ? items.map(() => v) : element ? [v] : typeof v === 'string' && type === 'number' ? Number(v) : typeof v === 'string' && type === 'boolean' ? v === 'true' : undefined;
  return other !== undefined && schema.safeParse(other).success ? other : exampleOf(schema);
}

function fromIssue(issue: Issue, input: unknown, schema: z.ZodType, at: Path): Finding[] {
  const path = [...at, ...issue.path], where = pathOf(path) || 'scene', value = issue.path.reduce<unknown>((v, k) => (v as Record<PropertyKey, unknown> | undefined)?.[k], input), asked = schemasAt(schema, issue.path, input);
  if (issue.code === 'unrecognized_keys') {
    const taken = new Set(isObject(value) ? Object.keys(value) : []);
    return issue.keys.slice(0, MOST).map((key) => {
      const fields = fieldsOf(schema, issue.path, input), [near] = nearest(key, fields.filter((f) => !taken.has(f)), 1), full = pathOf([...path, key]);
      if (near) taken.add(near);
      return say(full, `there is no field "${key}"${path.length ? ` in ${where}` : ''}; it knows: ${fields.join(', ') || 'none'}`, near ? `rename ${full} to "${near}"` : `remove ${full}`);
    });
  }
  if (where === 'motion' && Array.isArray(value)) return [say(where, 'must be an object, not a list', set(path, { moves: value }))];
  if (issue.code === 'invalid_key') return [say(where, `the name "${String(path.at(-1))}" ${issue.issues[0]?.message ?? 'cannot be used'}`, 'choose another name')];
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
    // One number for three, such as a scale: what is wrong is the number.
    const own = issue.errors.find((e) => e.length && e.every((i) => i.code === 'custom'));
    if (own && typeof value !== 'object') return own.flatMap((i) => fromIssue({ ...i, path: [...issue.path, ...i.path] } as Issue, input, schema, at));
  }
  if (value === undefined && asked[0]) { // what stands in `try` can be copied as it is
    const key = String(path.at(-1)), owner = pathOf(path.slice(0, -1));
    return [say(where, 'is missing', key === 'mascot' ? set(path, 'dev') : `add ${JSON.stringify(key)}: ${json(exampleOf(asked[0]))}${owner ? ` to ${owner}` : ''}`)];
  }
  if (typeof value === 'string' && (issue.code === 'too_big' || issue.code === 'too_small')) return [say(where, `has ${value.length} letters, but takes ${issue.code === 'too_big' ? `at most ${issue.maximum}` : `at least ${issue.minimum}`} letters`, issue.code === 'too_big' ? `use a shorter text for ${where}` : `add a text for ${where}`)];
  if (issue.code === 'too_big' && issue.origin !== 'array') return [say(where, `${String(value)} is too much, at most ${issue.maximum}`, set(path, issue.maximum))];
  if (issue.code === 'too_small' && issue.origin !== 'array') return [say(where, `${String(value)} is too little, ${issue.inclusive ? 'at least' : 'more than'} ${issue.minimum}`, set(path, issue.inclusive ? issue.minimum : 1))];
  if (Array.isArray(value) && (issue.code === 'too_small' || issue.code === 'too_big')) {
    const size = Number(issue.code === 'too_small' ? issue.minimum : issue.maximum), of = asked.map((s) => defOf(s).element).find((e) => e);
    if (of) return [say(where, `has ${value.length} values, but takes ${issue.code === 'too_big' ? 'at most' : 'at least'} ${size}`, issue.code === 'too_big' ? `remove ${value.length - size} of them` : `add ${size - value.length} more to ${where}, such as ${json(exampleOf(of))}`)];
    // Two numbers for a place mean across and ahead.
    return [say(where, `has ${value.length} values, but needs ${size}`, set(path, size === 3 && value.length === 2 ? [value[0], 0, value[1]] : Array.from({ length: size }, (_, i) => value[i] ?? 0)))];
  }
  if ((issue.code === 'invalid_type' || issue.code === 'invalid_union') && asked[0]) return [say(where, `must be ${[...new Set(asked.map(wants))].join(' or ')}, not ${kindOf(value)}`, set(path, shapedAs(asked[0], value)))];
  const right = issue.code === 'custom' ? issue.params?.right : undefined;
  return [say(where, issue.message.replace(/^Invalid (input|option): /, ''), right === undefined ? `correct ${where}` : set(path, right))];
}

/** After so many mistakes the rest is only counted: nobody corrects more at once. */
export const MOST = 30;
export const andMore = (more: number): Finding[] => (more > 0 ? [say('file', `has ${more} more mistakes`, 'correct these first')] : []);

/** Everything a schema has against `input`, which stands at `at` in the scene file. */
export const against = (schema: z.ZodType, input: unknown, at: Path = []): Finding[] => {
  const result = schema.safeParse(input);
  if (result.success) return [];
  const issues = result.error.issues.flatMap((i) => flatten(i as Issue, input)), found = issues.slice(0, MOST).flatMap((i) => fromIssue(i, input, schema, at));
  // A field under another name is not missing too.
  const renamed = new Set(found.map((f) => { const [, place, name] = /^rename (.*?)[^.]* to "(.*)"$/.exec(f.try) ?? []; return `${place}${name}`; }));
  const all = found.filter((f) => (f.problem === 'is missing' ? !renamed.has(f.what) : !/^needs (one of|either)/.test(f.problem) || ![...renamed].some((r) => r.startsWith(`${f.what}.`))));
  return [...all.slice(0, MOST), ...andMore(Math.max(0, all.length - MOST) + Math.max(0, issues.length - MOST))];
};
