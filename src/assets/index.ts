import { z } from 'zod';
import type { PropDef } from '../engine/define.ts';
import { propOf } from './build.ts';

const FILES = import.meta.glob<unknown>('../../assets/*.json', { eager: true, import: 'default' });

/** Every recipe in `assets`, found by its file name. One with mistakes says so, and fails when it is used; the others still work. */
export const assets: ReadonlyMap<string, PropDef> = new Map(Object.entries(FILES).map(([file, input]): [string, PropDef] => {
  const id = file.slice(file.lastIndexOf('/') + 1, -'.json'.length);
  try { return [id, propOf(id, input)]; } catch (e) {
    console.error((e as Error).message);
    return [id, { kind: 'prop', id, options: z.looseObject({}), create() { throw e; } }];
  }
}));

/** A prop for a place, by name. */
export function asset(id: string): PropDef {
  const found = assets.get(id);
  if (!found) throw new Error(`There is no asset "${id}". Available: ${[...assets.keys()].join(', ')}`);
  return found;
}
