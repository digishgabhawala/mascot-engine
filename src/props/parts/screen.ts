import { z } from '../../engine/kit.ts';

/** What screens and boards can do while a scene moves. */
export const screenOptions = {
  /** How far the drawing has drawn itself: 0 = blank, 1 = finished, and on to 2 = wiped off again from where it began. */
  drawn: z.number().min(0).max(2).default(1),
  /** A ring that runs out from a touch, 0 to 1. */
  pulse: z.number().min(0).max(1).default(0),
  /** Where it starts: metres to the right of the middle and up. */
  pulseAt: z.tuple([z.number(), z.number()]).default([0, 0]),
};
export const screenMoves = ['drawn', 'pulse', 'pulseAt'] as const;
