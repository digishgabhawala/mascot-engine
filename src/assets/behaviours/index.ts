import type { Behaviour } from './behaviour.ts';
import drawing from './drawing.ts';
import gear from './gear.ts';
import leaves from './leaves.ts';
import notes from './notes.ts';
import steam from './steam.ts';
import water from './water.ts';
import writing from './writing.ts';

/** What a recipe can ask for with `"kind": "behaviour", "do": ...`. */
export const BEHAVIOURS: Readonly<Record<string, Behaviour>> = { drawing, gear, leaves, notes, steam, water, writing };
