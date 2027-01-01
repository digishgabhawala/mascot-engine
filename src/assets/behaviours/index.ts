import type { Behaviour } from './behaviour.ts';
import balls from './balls.ts';
import blanket from './blanket.ts';
import blocks from './blocks.ts';
import cable from './cable.ts';
import confetti from './confetti.ts';
import dominoes from './dominoes.ts';
import drawing from './drawing.ts';
import gear from './gear.ts';
import leaves from './leaves.ts';
import net from './net.ts';
import notes from './notes.ts';
import openBook from './openBook.ts';
import pad from './pad.ts';
import steam from './steam.ts';
import water from './water.ts';
import writing from './writing.ts';

/** What a recipe can ask for with `"kind": "behaviour", "do": ...`. */
export const BEHAVIOURS: Readonly<Record<string, Behaviour>> = { balls, blanket, blocks, cable, confetti, dominoes, drawing, gear, leaves, net, notes, openBook, pad, steam, water, writing };
