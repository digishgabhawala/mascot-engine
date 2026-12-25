import * as THREE from 'three';
import { set, the, type Finding } from './finding.ts';
import { baseOf, gripAt, moveTo } from './hands.ts';
import { SIDES, SKIN, handOf, touches, wayOut, type Item, type Shot } from './shot.ts';
import { overlap, sheetIn, type Thing } from './solid.ts';

/** Two things that run through each other at one moment. How far they must move apart takes longer to find, so that is asked only once, for the worst moment. */
export interface Cut { what: string; volume: number; a: Thing; item: Item; other?: Item; shot: Shot }

/** All pairs that share more than a touch. */
export function findCuts(shot: Shot): Cut[] {
  const out: Cut[] = [], { items, parts } = shot;
  const pair = (a: Thing, item: Item, other?: Item) => {
    const both = overlap(a, item.thing);
    if (both && both.thick >= SKIN) out.push({ what: `${a.name} and ${item.name}`, volume: both.volume, a, item, ...(other ? { other } : {}), shot });
  };
  for (const item of items) {
    // A cushion gives way under him, and a fist closes round what it holds; `stand` and `reach` look at those.
    for (const part of Object.values(parts)) if (touches(item, part.name) !== 'hand' && !(item.prop.contacts?.seat && /leg|body|arm/.test(part.name))) pair(part, item);
    for (const other of items.slice(0, item.index)) {
      const stands = item.on === other || other.on === item, loose = (i: Item) => i.both && i.on !== undefined; // a cable lies over what is there
      if (!stands && !loose(item) && !loose(other)) pair(other.thing, item, other);
    }
  }
  return out;
}

/** A thin sheet that goes through his head or hair: an umbrella held too low. */
export function checkSheets(shot: Shot): Finding[] {
  const { head } = shot.parts;
  return shot.items.flatMap((item) => {
    const cut = sheetIn(head, item.thing);
    if (!cut || cut.deep < 0.01) return [];
    const cm = Math.round(cut.deep * 100), up = new THREE.Vector3(0, head.box.max.y - cut.low + 0.02, 0);
    const fix = item.held ? set(['reach', `hand${item.held}`], gripAt(shot, item.held).add(up).toArray().map((v) => Math.round(v * 100) / 100)) : moveTo(item, item.thing.box.getCenter(new THREE.Vector3()).sub(head.box.getCenter(new THREE.Vector3())).setY(0).setLength(0.2));
    return [{ level: cut.deep > 0.012 ? 'error' : 'warning', check: 'overlap', what: `head and ${item.name}`, problem: `${the(item.name, 'goes')} through his head or hair, ${cm} cm deep`, amount: cm, unit: 'cm', try: fix } satisfies Finding];
  });
}

/** From this many metres on it is worth a look, and from this many clearly broken. The approved scenes stay below the second. */
const LIMIT = { prop: [0.01, 0.02], hand: [0.03, 0.045], head: [0.03, 0.08], rest: [0.03, 0.1] } as const;

/** One finding for each pair of things. A prop that runs into several parts of him is one fault, told by the worst. */
export function judgeCuts(cuts: readonly Cut[]): { finding: Finding; at: number | undefined }[] {
  const worst = new Map<string, { finding: Finding; at: number | undefined; also: string[] }>();
  const judged = cuts.flatMap((cut) => { const finding = judgeCut(cut); return finding ? [{ cut, finding }] : []; }), isHand = ({ a }: Cut) => /hand/.test(a.name);
  const inBody = new Set(judged.filter(({ cut }) => !cut.other && !isHand(cut)).map(({ cut }) => cut.item.name));
  for (const { cut, finding } of judged) {
    // A hand in a prop is a fault of its own, unless more of him is in there.
    const key = cut.other || (isHand(cut) && !inBody.has(cut.item.name)) ? cut.what : cut.item.name;
    const had = worst.get(key), better = !had || (finding.level === 'error' && had.finding.level !== 'error') || (finding.level === had.finding.level && finding.amount! > had.finding.amount!);
    const also = had ? [...had.also, better ? had.finding.what : finding.what] : [];
    worst.set(key, better ? { finding, at: cut.shot.at, also } : { ...had!, also });
  }
  return [...worst.values()].map(({ finding, at, also }) => ({ finding: also.length ? { ...finding, problem: `${finding.problem}, and into the ${also.map((w) => w.split(' and ')[0]).join(', ')}` } : finding, at }));
}

function judgeCut({ what, a, item, other, shot }: Cut): Finding | undefined {
  const { parts } = shot, side = SIDES.find((s) => parts[handOf(s)] === a), kind = other ? 'prop' : side ? 'hand' : a === parts.head ? 'head' : 'rest', [look, broken] = LIMIT[kind];
  // The one that is free to move moves: not what a hand has fetched, nor what carries it.
  const fixed = (i: Item) => !!i.meet || !!i.held || i.both;
  // A hand moves if it was sent there, or if the prop has its place. It may also go up.
  const handMoves = side && !item.held && (fixed(item) || shot.spec.reach[`hand${side}`]);
  const way = wayOut(a, item.thing, !!handMoves) ?? new THREE.Vector3(), far = way.length();
  if (far < look) return undefined;
  const cm = Math.round(far * 100), away = way.clone().setLength(far + 0.01);
  let fix: string;
  if (shot.at !== undefined && shot.spec.motion?.pose && !other) fix = 'remove motion.pose, or use a pose there that suits what stands around him';
  else if (handMoves) fix = set(['reach', `hand${side}`], gripAt(shot, side).sub(away).toArray().map((v) => Math.round(v * 100) / 100));
  else if (other && fixed(item) && !fixed(other)) fix = moveTo(other, away.negate());
  else if (item.held || item.both) { const s = item.held ?? 'R'; fix = set(['reach', `hand${s}`], gripAt(shot, s).add(away.setLength(far + 0.03)).toArray().map((v) => Math.round(v * 100) / 100)); }
  else if (item.meet) fix = item.meet.side && !other ? `turn it: ${set(['props', item.index, 'rotation'], [0, (item.spec.rotation?.[1] ?? 0) + 25, 0])}` : moveTo(baseOf(item), away);
  else fix = moveTo(item, away);
  const name = other ? `the ${other.name}` : `the ${a.name}`;
  return { level: far >= broken ? 'error' : 'warning', check: 'overlap', what, problem: `${the(item.name, 'runs')} ${cm} cm into ${name}`, amount: cm, unit: 'cm', try: fix };
}
