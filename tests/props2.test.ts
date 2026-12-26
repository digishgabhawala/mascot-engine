import { describe } from 'vitest';
import { checkMoves, checkStands } from './made.ts';

// The second batch of props. See docs/NEW-PROP.md: a new prop gets one line in each list.
const VARIANTS: Record<string, object[]> = {
  book: [{}, { turn: 0.5 }, { state: 'closed' }, { state: 'closed', pile: 4 }, { state: 'notebook' }, { state: 'notebook', pen: 'writing', drawn: 0.4 }],
  scales: [{}, { tip: 1, left: 'coins', right: 'ball' }, { tip: 0, left: 'none' }],
  dominoes: [{}, { fall: 0.4 }, { fall: 1, raised: 1.5 }, { row: 'straight', count: 12, color: 'mixed' }],
  gear: [{}, { size: 0.12 }, { turn: 0.3 }, { wheels: 2 }, { wheels: 3, turn: 1.7 }],
  blocks: [{}, { sway: 1, wobble: 1 }, { build: 'pyramid', lift: 0.1 }, { count: 1 }],
  net: [{}, { caught: false, pieces: 0 }],
  balls: [{}, { count: 1 }, { count: 5 }],
  armchair: [{}, { blanket: false }],
  compass: [{}, { state: 'held' }, { size: 0.5, needle: -90 }],
  pipe: [{}, { patch: 1 }, { leak: 0, height: 1.1 }],
  robot: [{}, { holds: 'none', color: 'yellow', mood: 'unsure' }, { marked: 1, pen: true }],
};
/** Options that move, from one look to another. */
const MOVING: Record<string, [object, object][]> = {
  book: [[{}, { turn: 0.6 }], [{ state: 'notebook', pen: 'writing' }, { drawn: 0.35 }]],
  scales: [[{}, { tip: 0.8 }]],
  dominoes: [[{}, { fall: 0.55 }], [{ fall: 1, raised: 1.2 }, { raised: 1.8 }]],
  gear: [[{}, { turn: 0.4 }], [{ wheels: 3 }, { turn: 0.4 }]],
  blocks: [[{}, { sway: -0.7 }], [{ build: 'pyramid' }, { lift: 0.2 }]],
  net: [[{}, { fall: 0.4, swing: -0.5 }], [{ held: true }, { fall: 0.4, swing: 0.5 }]],
  balls: [[{ state: 'juggled' }, { round: 0.3, slip: 1 }]],
  compass: [[{}, { needle: 140 }]],
  pipe: [[{}, { flow: 0.4, valve: 0.3 }], [{}, { patch: 1 }], [{ patch: 0.5 }, { leak: 0.3 }]],
  robot: [[{ pen: true }, { marked: 0.6 }]],
};

describe('second batch of props', () => {
  for (const [id, variants] of Object.entries(VARIANTS)) checkStands(id, variants);
  for (const [id, pairs] of Object.entries(MOVING)) checkMoves(id, pairs);
});
