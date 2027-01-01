import * as THREE from 'three';
import { meeterAt, spotOn, type Meeter } from '../engine/meet.ts';
import type { Side } from '../engine/types.ts';
import { set, the, type Finding } from './finding.ts';
import { EXAMPLES, likeExample } from './examples.ts';
import { SIDES, handOf, type Item, type Shot } from './shot.ts';
import { nearestOn, overlap, type Thing } from './solid.ts';

/** Which way a stick, a handle or a pen runs at `spot`. Undefined for what is round or flat there. */
function stickAt({ faces }: Thing, spot: THREE.Vector3): THREE.Vector3 | undefined {
  const near: THREE.Vector3[] = [], middle = new THREE.Vector3(), p = new THREE.Vector3();
  for (const { points, box } of faces) if (box.distanceToPoint(spot) < 0.01 && box.getSize(p).length() < 0.4) for (let i = 0; i < points.length; i += 3) if (p.fromArray(points, i).distanceTo(spot) < 0.05) { near.push(p.clone()); middle.add(p); }
  if (near.length < 20) return undefined;
  middle.divideScalar(near.length);
  // The line that most points lie along, and how far they lie from it.
  let along = new THREE.Vector3(0.3, 1, 0.2);
  for (let round = 0; round < 12; round++) { const next = new THREE.Vector3(); for (const q of near) next.addScaledVector(p.copy(q).sub(middle), p.dot(along)); along = next.normalize(); }
  let far = 0, wide = 0;
  for (const q of near) { const d = p.copy(q).sub(middle).dot(along); far = Math.max(far, Math.abs(d)); wide = Math.max(wide, Math.sqrt(Math.max(0, p.lengthSq() - d * d))); }
  return far > 1.4 * wide ? along : undefined;
}

const CLOSED = ['grip', 'fist', 'cup', 'pen'];
const cm = (v: number): number => Math.round(v * 100);
export const gripAt = (shot: Shot, side: Side): THREE.Vector3 => shot.stage.character.grips[side].getWorldPosition(new THREE.Vector3());
/** Moves a prop by `by`, in the terms of the scene file: a prop that stands on another is placed from the middle of its top. */
export function moveTo(item: Item, by: THREE.Vector3): string {
  const { parent } = item.place, now = item.place.getWorldPosition(new THREE.Vector3()).add(by);
  return set(['props', item.index, 'position'], (parent ? parent.worldToLocal(now) : now).toArray().map((v) => Math.round(v * 100) / 100));
}
/** Poses that touch something by themselves, with what: an approved scene brings a prop to that hand and changes nothing else. */
const TOUCHING = new Map(Object.values(EXAMPLES).flatMap(({ pose, props = [] }) => props.flatMap(({ meet }) => {
  const to = typeof meet === 'object' ? meet.to : meet;
  return typeof pose === 'string' && to && to !== 'seat' ? [[pose, to] as const] : [];
})));
/** What stands on the ground below a prop: moving that moves both. */
export const baseOf = (item: Item): Item => (item.on ? baseOf(item.on) : item);

/** What has nothing below it needs something to stand on, this much higher than where it stands now. */
export const onDesk = (item: Item, way: THREE.Vector3): string => {
  const at = item.place.getWorldPosition(new THREE.Vector3()).add(way);
  return `add {"id": "desk", "position": ${JSON.stringify([at.x, 0, at.z].map((v) => Math.round(v * 100) / 100))}, "options": {"height": ${Math.max(0.4, Math.min(1.1, Math.round(way.y * 100) / 100))}}} to props, before the others, and give the ${item.name} "on": "desk" and "position": [0, 0, 0]`;
};

/** The angle, seen from above, between a direction and the part of a thing that lies nearest to it. */
function turnTo({ faces }: Thing, from: THREE.Vector3, along: THREE.Vector3): number {
  const p = new THREE.Vector3();
  let least = Math.PI;
  for (const { points } of faces) for (let i = 0; i < points.length; i += 9) least = Math.min(least, along.angleTo(p.fromArray(points, i).sub(from).setY(0)));
  return least * 180 / Math.PI;
}

/** The shortest way from a hand to a thing: only some points of the hand are measured, that is close enough. */
function wayTo(hand: Thing, thing: Thing): THREE.Vector3 {
  let best = new THREE.Vector3(9, 0, 0);
  const p = new THREE.Vector3();
  for (const { points } of hand.faces) for (let i = 0; i < points.length; i += 9 * 40) {
    p.fromArray(points, i);
    if (thing.box.distanceToPoint(p) >= best.length()) continue;
    const way = nearestOn(thing, p).sub(p);
    if (way.lengthSq() < best.lengthSq()) best = way;
  }
  return best;
}

/** Hands that hold or touch: do they get there, and are they shaped for it? For the still scene. */
export function checkHands(shot: Shot): Finding[] {
  const { spec, stage, items, parts, hands } = shot, out: Finding[] = [], { character } = stage;
  const short = (what: string, problem: string, far: number, fix: string) => out.push({ level: far > 0.04 ? 'error' : 'warning', check: 'reach', what, problem, amount: cm(far), unit: 'cm', try: fix });
  // Another pose helps only if the other hand is free for it.
  const shown = (item: Item, otherwise: string) => (items.some((i) => i !== item && (i.held || i.both || i.meet?.side)) ? `remove props[${item.index}], because the other hand is busy and no pose does both` : likeExample(item, shot) ?? otherwise);
  const loose = (side: Side, item: Item) => {
    const shape = hands[side] ?? 'relaxed', ok = CLOSED.includes(shape);
    if (!ok) out.push({ level: 'error', check: 'reach', what: `${handOf(side)} and ${item.name}`, problem: `the ${handOf(side)} should hold the ${item.name}, but its shape is "${shape}"`, try: shown(item, set(['hands', side], 'grip')) });
    return !ok;
  };
  /** Degrees between his palm and straight up. */
  const palmOff = (side: Side): number => Math.round(Math.acos(Math.max(-1, Math.min(1, new THREE.Vector3(side === 'L' ? -1 : 1, 0, 0).transformDirection(character.grips[side].matrixWorld).y))) * 180 / Math.PI);

  for (const item of items) {
    const { held, meet } = item, { scale = 1 } = item.spec;
    if (held && scale > 1.25) out.push({ level: scale > 1.5 ? 'error' : 'warning', check: 'reach', what: item.name, problem: `${the(item.name, 'is')} enlarged to ${Math.round(scale * 100)}%, too large for the hand that holds it`, amount: Math.round(scale * 100), unit: '%', try: `remove props[${item.index}].scale` });
    if (held) {
      // Something flat and broad may also lie on an open hand, and anything may stand on a palm that faces up.
      if (hands[held] !== 'open' || (!item.prop.top && palmOff(held) > 40)) loose(held, item);
      const into = overlap(item.thing, parts[handOf(held)]);
      if (into && into.thick > 0.028) out.push({ level: 'error', check: 'reach', what: `${handOf(held)} and ${item.name}`, problem: `the hand that holds the ${item.name} is ${(into.thick * 100).toFixed(1)} cm inside it`, amount: Math.round(into.thick * 1000) / 10, unit: 'cm', try: shown(item, set(['props', item.index, 'rotation'], [0, 0, -90])) });
      const up = new THREE.Vector3(0, 1, 0).transformDirection(item.place.children[0]!.matrixWorld), tip = Math.acos(Math.min(1, Math.max(-1, up.y))) * 180 / Math.PI;
      if (item.spec.id === 'mug' && tip > 30) out.push({ level: tip > 45 ? 'error' : 'warning', check: 'reach', what: item.name, problem: `${the(item.name, 'is')} tipped by ${Math.round(tip)} degrees, it would spill`, amount: Math.round(tip), unit: 'degrees', try: shown(item, set(['pose'], 'holdMug')) });
    } else if (item.both) {
      for (const side of SIDES) {
        const name = handOf(side), far = wayTo(parts[name], item.thing).length();
        if (item.spec.options.state === 'juggled') {
          // Balls are thrown from hand to hand, so they need not be in it now, but they must be able to lie there.
          const turned = palmOff(side);
          if (turned > 60) out.push({ level: 'error', check: 'reach', what: `${name} and ${item.name}`, problem: `the palm of the ${name} is turned ${turned} degrees away from up, so no ball can lie in it`, amount: turned, unit: 'degrees', try: shown(item, set(['pose'], 'juggle')) });
        } else if (far > 0.02) short(`${name} and ${item.name}`, `the ${name} is ${cm(far)} cm away from the ${item.name} it should hold`, far, shown(item, set(['pose'], 'holdCable')));
        else loose(side, item);
      }
    } else if (meet?.side) {
      const from = meeterAt(character, meet.to as Meeter), goal = spotOn(meet.contact, from, meet.spot), way = from.clone().sub(goal), far = way.length();
      if (!meet.contact.area && meet.to.startsWith('hand') && !loose(meet.side, item)) {
        // A fist closes round a stick: its thumb side points along it.
        const stick = stickAt(item.thing, goal), thumb = new THREE.Vector3(0, 1, 0).transformDirection(character.grips[meet.side].matrixWorld);
        const across = stick && Math.round(Math.acos(Math.min(1, Math.abs(stick.dot(thumb)))) * 180 / Math.PI);
        if (across && across > 50) out.push({ level: across > 65 ? 'error' : 'warning', check: 'reach', what: `${handOf(meet.side)} and ${item.name}`, problem: `the ${handOf(meet.side)} lies across what it should close round (${across} degrees)`, amount: across, unit: 'degrees', try: shown(item, set(['pose'], 'adjust')) });
      }
      if (far > 0.02) short(`${handOf(meet.side)} and ${item.name}`, `the ${handOf(meet.side)} is ${cm(far)} cm short of the ${item.name}`, far, !item.on && way.y > 0.25 ? onDesk(item, way) : moveTo(baseOf(item), way));
    }
  }
  for (const side of SIDES) {
    const who = `hand${side}` as const, goal = spec.reach[who];
    if (!goal) continue;
    const now = gripAt(shot, side), far = now.distanceTo(new THREE.Vector3(...goal)), name = handOf(side);
    if (far > 0.02 && !items.some((i) => i.meet?.side === side)) { short(name, `the ${name} is ${cm(far)} cm short of reach.${who}: the arm is not that long`, far, set(['reach', who], now.toArray().map((v) => Math.round(v * 100) / 100))); continue; }
    if (items.some((i) => i.held === side || i.meet?.side === side || i.both)) continue;
    // Sent somewhere by hand: then it should touch what is there, not stop a little before it.
    const near = items.map((item) => ({ item, way: wayTo(parts[name], item.thing) })).sort((a, b) => a.way.length() - b.way.length())[0], left = near?.way.length() ?? 0;
    if (near && left > 0.02 && left < 0.15) short(`${name} and ${near.item.name}`, `the ${name} stops ${cm(left)} cm before the ${near.item.name} and touches nothing`, left, set(['reach', who], near.way.add(new THREE.Vector3(...goal)).toArray().map((v) => Math.round(v * 100) / 100)));
  }
  const pose = typeof spec.pose === 'string' ? spec.pose : spec.pose.name ?? '', { joints } = character, free = (side: Side) => !spec.reach[`hand${side}`] && !items.some((i) => i.held === side || i.meet?.side === side || i.both);
  // The pose touches something, but nothing was brought there.
  const to = TOUCHING.get(pose), side = to?.endsWith('L') ? 'L' : 'R';
  if (to && free(side)) {
    const from = meeterAt(character, to), near = items.filter((i) => i.prop.contacts && !i.held && !items.some((o) => o.on === i)).map((item) => ({ item, far: nearestOn(item.thing, from).distanceTo(from) })).sort((a, b) => a.far - b.far)[0];
    if (near && near.far > 0.02) short(`${handOf(side)} and ${near.item.name}`, `with the pose "${pose}" his ${handOf(side)} should touch something, but it is ${cm(near.far)} cm away from the ${near.item.name}`, near.far, set(['props', near.item.index, 'meet'], { to }));
  }
  // An arm that shows something must not show the other way.
  for (const side of SIDES) if (free(side) && hands[side] === { point: 'point', present: 'open' }[pose]) {
    const shoulder = joints[`shoulder${side}`].getWorldPosition(new THREE.Vector3()), arm = gripAt(shot, side).sub(shoulder).setY(0), shownTo = items.filter((i) => !i.held && !i.both && !i.on).map((item) => ({ item, turned: Math.round(turnTo(item.thing, shoulder, arm)) })).sort((a, b) => a.turned - b.turned)[0];
    if (!shownTo || arm.length() < 0.15 || shownTo.turned < 100) continue;
    const { item, turned } = shownTo, [x, y, z] = item.spec.position ?? [0, 0, 0], way = Math.sign(arm.x), aside = Math.max(Math.abs(x), 0.95), [across, up] = spec.camera.shift;
    out.push({ level: 'error', check: 'reach', what: `${handOf(side)} and ${item.name}`, problem: `the ${handOf(side)} shows the other way: ${the(item.name, 'is')} ${turned} degrees away from where the arm points`, amount: turned, unit: 'degrees', try: `${set(['props', item.index, 'position'], [way * aside, y, z])} and ${set(['camera', 'shift'], [-way * Math.max(Math.abs(across), 0.2), up])}` });
  }
  // Typing means the keys, wherever they are.
  const keys = items.find((i) => i.prop.contacts?.keys), types = pose === 'typing' || spec.motion?.moves.some((m) => (typeof m === 'string' ? m : m.do) === 'typing');
  if (keys && types) {
    const { at, area = [0, 0] } = keys.prop.contacts!.keys!, off = SIDES.map((side) => { const p = at.worldToLocal(gripAt(shot, side)); return { side, x: p.x, y: p.y, far: Math.hypot(Math.max(0, Math.abs(p.x) - area[0]), Math.max(0, Math.abs(p.y) - area[1])) }; });
    const far = Math.max(...off.map((o) => o.far)), middle = SIDES.reduce((v, side) => v.add(gripAt(shot, side)), new THREE.Vector3()).multiplyScalar(0.5).sub(at.getWorldPosition(new THREE.Vector3())).setY(0);
    if (far > 0.06) short(`hands and ${keys.name}`, `he types ${cm(far)} cm beside the keys of the ${keys.name}`, far, moveTo(keys, middle));
  }
  for (const who of ['footL', 'footR'] as const) {
    const goal = spec.reach[who];
    if (!goal) continue;
    const ankle = character.joints[who === 'footL' ? 'ankleL' : 'ankleR'].getWorldPosition(new THREE.Vector3()), hip = character.joints[who === 'footL' ? 'hipL' : 'hipR'].getWorldPosition(new THREE.Vector3()), far = new THREE.Vector3(...goal).distanceTo(hip) - ankle.distanceTo(hip) - 0.1;
    if (far > 0.02) short(who, `the foot is ${cm(far)} cm short of reach.${who}: the leg is not that long`, far, `remove reach.${who}`);
  }
  return out;
}
