import { assets } from '../assets/index.ts';
import type { BackdropDef, CharacterDef, FaceDef, MoveDef, PoseDef, PropDef } from './define.ts';

type Files = Record<string, unknown>;

function collect<T extends { kind: string; id: string }>(kind: T['kind'], files: Files): Map<string, T> {
  const found = new Map<string, T>();
  const from = new Map<string, string>();
  for (const [file, exported] of Object.entries(files).sort(([a], [b]) => (a < b ? -1 : 1))) {
    for (const def of (Array.isArray(exported) ? exported : [exported]) as T[]) {
      if (!def || def.kind !== kind) throw new Error(`${file} must default-export a ${kind} definition (or a list of them)`);
      if (found.has(def.id)) throw new Error(`Two ${kind}s are called "${def.id}": ${from.get(def.id)} and ${file}`);
      found.set(def.id, def);
      from.set(def.id, file);
    }
  }
  return found;
}

export const registry = {
  characters: collect<CharacterDef>('character', import.meta.glob('../characters/*/index.ts', { eager: true, import: 'default' })),
  poses: collect<PoseDef>('pose', import.meta.glob('../poses/**/*.ts', { eager: true, import: 'default' })),
  faces: collect<FaceDef>('face', import.meta.glob('../faces/**/*.ts', { eager: true, import: 'default' })),
  moves: collect<MoveDef>('move', import.meta.glob('../moves/**/*.ts', { eager: true, import: 'default' })),
  props: new Map([...collect<PropDef>('prop', import.meta.glob(['../props/*.ts'], { eager: true, import: 'default' })), ...assets]),
  backdrops: collect<BackdropDef>('backdrop', import.meta.glob(['../backdrops/*.ts', '../backdrops/*/index.ts'], { eager: true, import: 'default' })),
};

/** Finds an entry or explains what is available. */
export function pick<T>(kind: string, from: ReadonlyMap<string, T>, id: string): T {
  const found = from.get(id);
  if (!found) throw new Error(`Unknown ${kind} "${id}". Available: ${[...from.keys()].sort().join(', ') || 'none'}`);
  return found;
}
