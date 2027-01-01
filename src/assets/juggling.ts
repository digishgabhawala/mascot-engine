import { curve, wrap, type Side, type Vec3 } from '../engine/kit.ts';

/*
 * The timing of a juggled cascade, shared by the balls (`behaviours/juggling.ts`) and the arms (`moves/juggle.ts`),
 * so that a hand is always where its ball needs it. Time is counted in rounds: after 1, each ball has
 * been in both hands once.
 */

/** Of each half round a ball lies in the hand for this share, and flies for the rest. */
export const HELD = 0.36;
const START = 0.31;
/** Seconds a round takes: a ball thrown a metre high comes down after about 0.8. */
export const ROUND = 2.5;

/** Where ball `i` of `count` is: which hand it is in or comes from, and how far it is, 0 to 1, through lying there or through its flight. */
export function ballAt(round: number, i: number, count: number): { from: Side; flies: boolean; share: number } {
  const at = wrap(round + i / count + START, 1), u = wrap(at, 0.5) * 2;
  return { from: at < 0.5 ? 'R' : 'L', flies: u >= HELD, share: u < HELD ? u / HELD : (u - HELD) / (1 - HELD) };
}

/** How far a hand is through its own circle: 0 = a ball lands in it, below 1 = it still carries it, 1 = it lets go, 2 = the next one lands. */
export function handAt(round: number, side: Side, count: number): number {
  const each = 1 / count, since = wrap(round + START + (side === 'L' ? 0.5 : 0), each), held = Math.min(HELD / 2, each * 0.6);
  return since < held ? since / held : 1 + (since - held) / (each - held);
}

/**
 * The scoop, in metres from the middle of its path: outwards, up, forwards. The ball lands outside, sinks with
 * the hand, swings in and up, and leaves inside; the empty hand follows through and goes back out to meet the next.
 */
const OUT = curve([[-0.30, 0.056], [0, 0.062], [0.18, 0.056], [0.92, -0.052], [1.12, -0.058], [1.70, 0.056], [2, 0.062], [2.18, 0.056]]);
const UP = curve([[-0.30, 0.036], [0, 0.012], [0.42, -0.066], [0.58, -0.062], [1, 0.050], [1.18, 0.074], [1.70, 0.036], [2, 0.012], [2.42, -0.066]]);
export const scoop = (phase: number, side: Side): Vec3 => [(side === 'L' ? 1 : -1) * OUT(phase), UP(phase), 0.012 * UP(phase) / 0.07];
