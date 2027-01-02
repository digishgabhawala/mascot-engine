import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { PARTS, assetSchema, assetSchemaText } from '../src/assets/schema.ts';
import { found, recipe, type Json } from './recipes.ts';

test('the saved contract is up to date: npm run asset -- schema -o asset.schema.json', () => {
  expect(readFileSync('asset.schema.json', 'utf8')).toBe(assetSchemaText());
});

/** As much of JSON Schema as the contract uses. */
const schema = assetSchema(), KNOWN = ['$schema', '$comment', 'title', 'description', 'default', 'examples', 'definitions', 'type', 'properties', 'required', 'additionalProperties', 'propertyNames', 'items', 'additionalItems', 'minItems', 'maxItems', 'minLength', 'maxLength', 'minimum', 'maximum', 'exclusiveMinimum', 'pattern', 'format', 'enum', 'const', '$ref', 'allOf', 'anyOf', 'oneOf'];
function takes(s: Json | boolean, v: unknown): boolean {
  if (typeof s === 'boolean') return s;
  const odd = Object.keys(s).find((k) => !KNOWN.includes(k));
  if (odd) throw new Error(`the contract uses "${odd}", which this test does not know`);
  if (s.$ref) return takes((schema.definitions as Record<string, Json>)[String(s.$ref).slice('#/definitions/'.length)]!, v);
  const all = (k: string): Json[] => s[k] as Json[], is = (type: string): boolean => (type === 'array' ? Array.isArray(v) : type === 'object' ? typeof v === 'object' && v !== null && !Array.isArray(v) : type === 'integer' ? Number.isInteger(v) : typeof v === type);
  if (s.type && !is(String(s.type)) || s.enum && !(s.enum as unknown[]).includes(v) || s.const !== undefined && s.const !== v) return false;
  if (s.allOf && !all('allOf').every((o) => takes(o, v)) || s.anyOf && !all('anyOf').some((o) => takes(o, v)) || s.oneOf && all('oneOf').filter((o) => takes(o, v)).length !== 1) return false;
  const { minimum = -Infinity, maximum = Infinity, exclusiveMinimum = -Infinity, minLength = 0, maxLength = Infinity, minItems = 0, maxItems = Infinity } = s as Record<string, number>;
  if (typeof v === 'number') return v >= minimum && v <= maximum && v > exclusiveMinimum;
  if (typeof v === 'string') return v.length >= minLength && v.length <= maxLength && (!s.pattern || new RegExp(String(s.pattern)).test(v));
  if (Array.isArray(v)) return v.length >= minItems && v.length <= maxItems && (!s.items || v.every((w, i) => takes(Array.isArray(s.items) ? (s.items[i] ?? s.additionalItems ?? true) as Json : s.items as Json, w)));
  if (typeof v !== 'object' || v === null) return true;
  const fields = (s.properties ?? {}) as Record<string, Json>;
  return ((s.required ?? []) as string[]).every((k) => k in v) && Object.entries(v).every(([k, w]) => (!s.propertyNames || takes(s.propertyNames as Json, k)) && takes(fields[k] ?? (s.additionalProperties ?? true) as Json | boolean, w));
}

describe('the contract', () => {
  test.each(readdirSync('assets').filter((f) => f.endsWith('.json')))('takes %s, which points to it', (file) => {
    const asset = JSON.parse(readFileSync(`assets/${file}`, 'utf8')) as Json;
    expect(asset.$schema).toBe('../asset.schema.json');
    expect(takes(schema, asset)).toBe(true);
  });
  test('refuses what the checker refuses', () => {
    const part = (p: Json): Json => recipe({ parts: [p] }), wood = { look: 'wood' };
    expect(takes(schema, recipe())).toBe(true);
    for (const wrong of [
      part({ kind: 'pipe', ...wood, radius: 0.01, path: [[0, 0, 0], [0, 0.1, 0]] }), part({ kind: 'ball', ...wood, radus: 0.1 }), part({ kind: 'ball', ...wood, radius: 40 }), part({ kind: 'ball', ...wood, radius: true }), part({ kind: 'box', ...wood, size: [0.1, 0.1] }),
      part({ kind: 'plate', ...wood, thick: 0.1, shape: { rect: [0.1, 0.1], circle: 0.1 } }), part({ kind: 'behaviour', do: 'fly' }), recipe({ card: { stands: ['roof'] } }), recipe({ looks: { wood: { outline: 0.01 } } }), recipe({ looks: { wood: { tone: 'oak', color: '#ffffff' } } }), recipe({ options: { open: { type: 'number' } } }), recipe({ colour: 'red' }), recipe({ values: { 'two words': 1 } }),
    ]) { expect(takes(schema, wrong), JSON.stringify(wrong)).toBe(false); expect(found(wrong)).toMatch(/^error/); }
  });
  test('explains every field of an asset', () => {
    const silent: string[] = [], open: [string, unknown][] = [['', { ...schema, properties: { ...schema.properties as Json, card: { properties: Object.fromEntries(Object.entries((schema.properties as Record<string, { properties: Json }>).card!.properties).filter(([k]) => k !== 'ways')) } } }]];
    for (let next = open.pop(); next; next = open.pop()) {
      const [at, s] = next;
      if (!s || typeof s !== 'object') continue;
      for (const [k, f] of Object.entries((s as { properties?: Record<string, Json> }).properties ?? {})) if (!f.description && at !== '' && !f.enum) silent.push(`${at}.${k}`);
      for (const [k, v] of Object.entries(s)) if (k !== 'examples') open.push([`${at}/${k}`, v]);
    }
    expect(silent).toEqual([]);
  });
});

describe('the guide to the words, in docs/overview.html', () => {
  const page = readFileSync('docs/overview.html', 'utf8'), plain = (t: string): string => t.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
  test.each(Object.entries(PARTS))('shows the part %s as the contract does', (kind, { example }) => {
    const [, code] = new RegExp(`<h4>${kind} <span>[^]*?<code>([^]*?)</code>`).exec(page) ?? [];
    expect(JSON.parse(plain(code ?? 'null'))).toEqual(example);
  });
  test('its full example has no faults', () => {
    const candle = JSON.parse(plain(/<code id="candle">([^]*?)<\/code>/.exec(page)![1]!)) as Json;
    expect(takes(schema, candle)).toBe(true);
    expect(found(candle)).toBe('');
  });
});
